/*
 * What the games' three groups of routes share: the switch, the room (Durable Object), tokens and the hosts' sign-in.
 * settings.GAMES_MODULE: '1' = open; 'admin' = the admin's section alone, while the games are still being built (nobody
 * plays, hosts or opens a screen); anything else or absent = closed.
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { sha256, randomId } from '../lib/hash.js';
import { gate } from '../account/routes.js';
import { requireAccount } from '../account/session.js';

export const HOST_SESSION_MS = 24 * 3600 * 1000;

async function mode(env) {
  if (!env.GAMES) return null;
  const row = await retry(() => env.DB.prepare("SELECT value FROM settings WHERE key = 'GAMES_MODULE'").first());
  return row && row.value;
}

export const gamesOn = async env => await mode(env) === '1';

export async function requireGames(ctx) {
  if (!await gamesOn(ctx.env)) throw new ApiError('disabled', 'games', { message: 'الألعاب لسه مقفولة.' });
}

/* the admin's routes, and the pictures its preview shows. → is the play itself open? */
export async function requireGamesAdmin(ctx) {
  const m = await mode(ctx.env);
  if (m !== '1' && m !== 'admin') throw new ApiError('disabled', 'games', { message: 'الألعاب لسه مقفولة.' });
  return m === '1';
}

/* 256 random bits; whoever keeps it keeps only its SHA-256 */
export function newToken(prefix) {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return prefix + '.' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* n digits, the first one never 0; every number equally likely */
export function digits(n) {
  const low = 10 ** (n - 1), span = 9 * low, top = Math.floor(4294967296 / span) * span;
  for (;;) {
    const [v] = crypto.getRandomValues(new Uint32Array(1));
    if (v < top) return String(low + (v % span));
  }
}

export const stub = (env, sessionId) => env.GAMES.get(env.GAMES.idFromName(sessionId));

/* one call to a session's room; its refusal becomes ours */
export async function callRoom(env, sessionId, path, body) {
  const res = await stub(env, sessionId).fetch('https://room' + path, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) });
  const out = await res.json();
  if (!out.ok) throw new ApiError(out.code, 'room', out.extra);
  return out;
}

const toLatin = v => String(v == null ? '' : v).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0));
export const cleanDigits = v => toLatin(v).replace(/[\s-]/g, '');

export async function openSession(env, rawCode) {
  const code = cleanDigits(rawCode);
  const row = /^[1-9]\d{5}$/.test(code)
    ? await retry(() => env.DB.prepare("SELECT id, code FROM game_sessions WHERE code = ? AND status = 'open'").bind(code).first()) : null;
  if (!row) throw new ApiError('not_found', 'code', { field: 'code', message: 'مفيش لعبة بالكود ده. اتأكد من الأرقام اللي على الشاشة.' });
  return row;
}

/* ---------- the hosts ---------- */

export const hostView = h => ({ id: h.id, username: h.participant_id ? '' : h.username, name: h.name, account: !!h.participant_id });

export function hostScope(h) {
  if (!h.scope) return null;
  try { const s = JSON.parse(h.scope); return Array.isArray(s) ? s : []; } catch { return []; }
}

/*
 * A servant runs a game with their own account on the site (owner, 2027-01-02): the mark the admin puts on the account
 * is the permission, read on every request. Their row among the hosts is made the first time, so the admin can stop
 * them or choose their games like any other.
 */
async function servantHost(ctx) {
  const { account } = await requireAccount(ctx, await gate(ctx));
  if (!account.is_servant) throw new ApiError('denied', 'host', { message: 'إدارة الألعاب للخدام بس.' });
  const db = ctx.env.DB, now = Date.now();
  const find = () => retry(() => db.prepare('SELECT * FROM game_hosts WHERE participant_id = ?').bind(account.id).first());
  let h = await find();
  if (!h) {
    await db.prepare("INSERT OR IGNORE INTO game_hosts (id, username, name, pw_hash, created_ms, participant_id) VALUES (?, ?, 'خادم', '-', ?, ?)").bind(randomId('hst-'), 'account:' + account.id, now, account.id).run();
    h = await find();
  }
  if (!h.active || (h.expires_ms && h.expires_ms <= now)) throw new ApiError('denied', 'host stopped', { message: 'إدارة الألعاب موقوفة لحسابك. كلّم الأدمن.' });
  return { ...h, name: account.name };
}

/* the signed-in host, read from D1 on every request: a stopped or expired account is out at once */
export async function requireHost(ctx) {
  await requireGames(ctx);
  if (/^Bearer as1\./.test(ctx.request.headers.get('authorization') || '')) return servantHost(ctx);
  const m = /^Bearer (gh1\.[A-Za-z0-9_-]{43})$/.exec(ctx.request.headers.get('authorization') || '');
  if (!m) throw new ApiError('session');
  const hash = await sha256(m[1]);
  const now = Date.now();
  const h = await retry(() => ctx.env.DB.prepare(
    'SELECT h.* FROM game_host_sessions s JOIN game_hosts h ON h.id = s.host_id WHERE s.token_hash = ? AND s.expires_ms > ? AND h.active = 1 AND (h.expires_ms IS NULL OR h.expires_ms > ?)'
  ).bind(hash, now, now).first());
  if (!h) throw new ApiError('session');
  return { ...h, tokenHash: hash };
}

/* the account is no servant's any more: what it runs closes */
export async function dropServant(env, participantId) {
  if (!await gamesOn(env)) return;
  const h = await retry(() => env.DB.prepare('SELECT id FROM game_hosts WHERE participant_id = ?').bind(participantId).first());
  if (h) await dropHost(env, h.id);
}

/* every console of this host closes, and every sign-in ends */
export async function dropHost(env, hostId) {
  const [, open] = await retry(() => env.DB.batch([
    env.DB.prepare('DELETE FROM game_host_sessions WHERE host_id = ?').bind(hostId),
    env.DB.prepare("SELECT id FROM game_sessions WHERE host_id = ? AND status = 'open'").bind(hostId)
  ]));
  for (const s of open.results) await callRoom(env, s.id, '/drop-host', {});
}
