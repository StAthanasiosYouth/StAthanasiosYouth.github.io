/*
 * The host's console (docs/PHASE10-PLAN.md): a servant's own account on the site, or a username and a
 * password the admin made; never an admin's own sign-in.
 * A host plays published versions only and changes nothing in the library.
 *
 *   GET  /v1/games/host/me                              → { servant, name }   what /games/ offers a signed-in account
 *   POST /v1/games/host/signin { username, password }   → { token, host }
 *   POST /v1/games/host/signout
 *   GET  /v1/games/host/library                         → { host, games, sessions }
 *   GET  /v1/games/host/games/:id                       → the published version, whole (the preview)
 *   POST /v1/games/host/sessions { gameId, mode }       → { session: { id, code } }
 *   POST /v1/games/host/sessions/:id/ticket { role: 'host' | 'display' }   → { token, code }
 *   POST /v1/games/host/sessions/:id/pin                → { pin }   typed on the projector's computer, once, within 10 minutes
 */

import { ApiError } from '../lib/http.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { retry } from '../lib/db.js';
import { looksOf } from './looks.js';
import { sha256, randomId } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { passwordHash, sameHex } from '../account/secret.js';
import { kindOf } from './kinds/index.js';
import { gate } from '../account/routes.js';
import { requireAccount } from '../account/session.js';
import { requireGames, requireHost, newToken, digits, callRoom, hostView, hostScope, HOST_SESSION_MS } from './access.js';

const FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const OPEN_MAX = 5;             // sessions one host may have open
const wrong = () => new ApiError('password', 'host', { message: 'اسم المستخدم أو الباسورد مش صحيح.' });

const say = (ctx, h, action, entityId, title, summary) => activityStmt(ctx.env.DB, {
  actor: 'host:' + (h.participant_id || h.username), actorName: h.name, action, entityType: 'livegame', entityId, entityTitle: title, summary
});

export async function hostSignin(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.signin', clientIp(ctx.request), 30, 600);
  const db = ctx.env.DB, now = Date.now();
  const username = String(ctx.body.username || '').trim().toLowerCase().slice(0, 40);
  const h = await retry(() => db.prepare('SELECT * FROM game_hosts WHERE username = ? AND participant_id IS NULL').bind(username).first());
  const given = await passwordHash(ctx.env, ctx.body.password);
  if (!h) throw wrong();
  if (h.locked_ms > now) throw new ApiError('rate', 'host locked', { message: 'محاولات كتير غلط. جرّب تاني بعد ربع ساعة.', retryAfter: Math.ceil((h.locked_ms - now) / 1000) });
  if (!sameHex(given, h.pw_hash)) {
    // counted in the database, so attempts sent together are all counted
    await db.prepare('UPDATE game_hosts SET locked_ms = CASE WHEN fails + 1 >= ? THEN ? ELSE locked_ms END, fails = CASE WHEN fails + 1 >= ? THEN 0 ELSE fails + 1 END WHERE id = ?')
      .bind(FAILS, now + LOCK_MS, FAILS, h.id).run();
    throw wrong();
  }
  if (!h.active || (h.expires_ms && h.expires_ms <= now)) throw new ApiError('blocked', 'host', { message: 'الحساب ده موقوف. كلّم الأدمن.' });
  const token = newToken('gh1');
  await db.batch([
    db.prepare('DELETE FROM game_host_sessions WHERE expires_ms <= ?').bind(now),
    db.prepare('INSERT INTO game_host_sessions (token_hash, host_id, created_ms, expires_ms) VALUES (?, ?, ?, ?)').bind(await sha256(token), h.id, now, now + HOST_SESSION_MS),
    db.prepare('UPDATE game_hosts SET fails = 0, locked_ms = 0, last_ms = ? WHERE id = ?').bind(now, h.id),
    say(ctx, h, 'livegame.signin', h.id, h.name, 'دخل لوحة إدارة الألعاب')
  ]);
  return { token, host: hostView(h) };
}

export async function hostMe(ctx) {
  await requireGames(ctx);
  const { account } = await requireAccount(ctx, await gate(ctx));
  return { servant: !!account.is_servant, name: account.name };
}

export async function hostSignout(ctx) {
  const h = await requireHost(ctx);
  if (h.tokenHash) await ctx.env.DB.prepare('DELETE FROM game_host_sessions WHERE token_hash = ?').bind(h.tokenHash).run();
  return {};
}

async function published(env, h, id = null) {
  const rows = (await retry(() => env.DB.prepare(
    'SELECT g.id, s.id AS snapshot_id, s.kind, s.title, s.content, s.created_ms FROM games g JOIN game_snapshots s ON s.id = g.snapshot_id WHERE g.archived = 0' + (id ? ' AND g.id = ?' : '') + ' ORDER BY s.created_ms DESC LIMIT 200'
  ).bind(...(id ? [id] : [])).all())).results;
  const scope = hostScope(h);
  return rows.filter(r => (!scope || scope.includes(r.id)) && kindOf(r.kind));
}

export async function hostLibrary(ctx) {
  const h = await requireHost(ctx), now = Date.now();
  if (h.participant_id && !(h.last_ms > now - 3600e3)) await ctx.env.DB.batch([ctx.env.DB.prepare('UPDATE game_hosts SET last_ms = ? WHERE id = ?').bind(now, h.id), say(ctx, h, 'livegame.signin', h.id, h.name, 'دخل لوحة إدارة الألعاب')]);
  const [games, sessions] = await Promise.all([
    published(ctx.env, h),
    retry(() => ctx.env.DB.prepare("SELECT id, code, title, kind, created_ms FROM game_sessions WHERE host_id = ? AND status = 'open' ORDER BY created_ms DESC").bind(h.id).all())
  ]);
  return {
    host: hostView(h),
    games: games.map(r => { const k = kindOf(r.kind), content = JSON.parse(r.content); return { id: r.id, kind: r.kind, kindLabel: k.label, title: r.title, teams: !!k.teams, phones: !!k.phones, facts: k.facts(content), ...(k.looks ? looksOf(content) : {}) }; }),
    sessions: sessions.results.map(s => ({ id: s.id, code: s.code, title: s.title, kind: s.kind, createdMs: s.created_ms }))
  };
}

async function one(ctx, h, id) {
  const [r] = await published(ctx.env, h, String(id || ''));
  if (!r) throw new ApiError('not_found', 'game', { message: 'اللعبة دي مش متاحة لحسابك.' });
  return r;
}

export async function hostGame(ctx) {
  const h = await requireHost(ctx);
  const r = await one(ctx, h, ctx.params.id);
  return { game: { id: r.id, kind: r.kind, kindLabel: kindOf(r.kind).label, title: r.title, content: JSON.parse(r.content) } };
}

export async function hostCreate(ctx) {
  const h = await requireHost(ctx);
  await limit(ctx, 'games.create', h.id, 20, 600);
  const r = await one(ctx, h, ctx.body.gameId);
  const module = kindOf(r.kind);
  const mode = ctx.body.mode === 'team' ? 'team' : 'solo';
  if (mode === 'team' && !module.teams) throw new ApiError('invalid', 'mode', { message: 'اللعبة دي مش بالفرق.' });
  const db = ctx.env.DB, now = Date.now(), content = JSON.parse(r.content);
  const open = await db.prepare("SELECT COUNT(*) AS n FROM game_sessions WHERE host_id = ? AND status = 'open'").bind(h.id).first();
  if (open.n >= OPEN_MAX) throw new ApiError('limit', 'sessions', { message: 'عندك ٥ جلسات مفتوحة. اقفل واحدة الأول.' });
  const id = randomId('ses-', 8), settings = { mode, phone: module.phones && ctx.body.phone === 'full' ? 'full' : 'signs', ...(module.looks ? looksOf(ctx.body, content) : {}) };
  let code = '';
  for (let i = 0; !code; i++) {
    const tryCode = digits(6);
    const made = await db.prepare(
      "INSERT OR IGNORE INTO game_sessions (id, code, game_id, snapshot_id, kind, title, host_id, settings, status, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)"
    ).bind(id, tryCode, r.id, r.snapshot_id, r.kind, r.title, h.id, JSON.stringify(settings), now).run();
    if (made.meta.changes) code = tryCode;
    else if (i >= 8) throw new ApiError('busy');
  }
  try {
    await callRoom(ctx.env, id, '/create', { session: { id, code, kind: r.kind, title: r.title, settings, hostId: h.id }, content });
  } catch (err) {
    await db.prepare('DELETE FROM game_sessions WHERE id = ?').bind(id).run();   // no room behind it: the code goes back
    throw err;
  }
  await say(ctx, h, 'livegame.open', id, r.title, 'فتح جلسة «' + r.title + '»').run();
  return { session: { id, code, title: r.title, kind: r.kind, mode } };
}

async function mine(ctx, h) {
  const s = await retry(() => ctx.env.DB.prepare("SELECT id, code FROM game_sessions WHERE id = ? AND host_id = ? AND status = 'open'").bind(ctx.params.id, h.id).first());
  if (!s) throw new ApiError('not_found', 'session', { message: 'الجلسة دي خلصت أو مش بتاعتك.' });
  return s;
}

export async function hostTicket(ctx) {
  const h = await requireHost(ctx);
  const s = await mine(ctx, h);
  const role = ctx.body.role === 'display' ? 'display' : 'host';
  const token = newToken(role === 'display' ? 'gd1' : 'gc1');
  await callRoom(ctx.env, s.id, '/ticket', { role, hash: await sha256(token) });
  return { token, code: s.code };
}

export async function hostPin(ctx) {
  const h = await requireHost(ctx);
  const s = await mine(ctx, h);
  const pin = digits(6);
  await callRoom(ctx.env, s.id, '/ticket', { pinHash: await sha256(s.id + '|' + pin) });
  return { pin, code: s.code };
}
