/*
 * «الألعاب» in the admin (docs/PHASE10-PLAN.md; the panel: apps-script/AdminGames.html).
 *
 *   GET  /v1/admin/games                         games.view      the library, the kinds, the hosts, the last sessions
 *   GET  /v1/admin/games/:id                     games.view      one game with its draft
 *   POST /v1/admin/games { kind, title }         games.edit
 *   POST /v1/admin/games/:id { rev, title, draft }   games.edit  a save on an old rev is refused (stale)
 *   POST /v1/admin/games/:id/publish { rev }     games.publish   a new frozen version; open sessions keep theirs
 *   POST /v1/admin/games/:id/archive { on }      games.edit
 *   POST /v1/admin/games/hosts { username, name, scope?, expiresMs? }   games.hosts   → the password, this once
 *   POST /v1/admin/games/hosts/:id { name?, active?, scope?, expiresMs? }   games.hosts
 *   POST /v1/admin/games/hosts/:id/reset         games.hosts     → a new password, this once; the old sign-ins end
 *   POST /v1/admin/games/sessions/:id/end        games.hosts
 *   a finished session's people and points: rewards.js
 */

import { ApiError } from '../lib/http.js';
import { limit } from '../lib/ratelimit.js';
import { retry } from '../lib/db.js';
import { sha256, randomId } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { heldScope } from '../lib/perms.js';
import { cleanName } from '../admin/me.js';
import { generatePassword, passwordHash } from '../account/secret.js';
import { kindOf, kindsFor } from './kinds/index.js';
import { requireGamesAdmin, callRoom, dropHost, hostScope } from './access.js';

export const DRAFT_MAX_BYTES = 256 * 1024;
const TITLE_MAX = 80;
const bad = (message, field) => new ApiError('invalid', field || 'games', { message, field });

async function gate(ctx, bucket = 'games.admin', max = 120) {
  const open = await requireGamesAdmin(ctx);
  await limit(ctx, bucket, ctx.actor.email, max, 60);
  return open;
}

const say = (ctx, action, id, title, summary, severity) => activityStmt(ctx.env.DB, {
  actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'livegame', entityId: id, entityTitle: title, summary, severity
});

function gameRow(g) {
  const k = kindOf(g.kind);
  return {
    id: g.id, kind: g.kind, kindLabel: k ? k.label : g.kind, title: g.title, rev: g.rev, archived: !!g.archived,
    published: !!g.snapshot_id, publishedMs: g.published_ms || null, changed: !!g.snapshot_id && g.updated_ms > g.published_ms, updatedMs: g.updated_ms, updatedBy: g.updated_by
  };
}

const hostRow = h => ({
  id: h.id, username: h.participant_id ? '' : h.username, name: h.person || h.name, account: !!h.participant_id, active: !!h.active, scope: hostScope(h), expiresMs: h.expires_ms, lastMs: h.last_ms, locked: h.locked_ms > Date.now()
});

const HOST = 'SELECT h.*, p.name AS person FROM game_hosts h LEFT JOIN participants p ON p.id = h.participant_id';
const GAME = 'SELECT g.*, s.created_ms AS published_ms FROM games g LEFT JOIN game_snapshots s ON s.id = g.snapshot_id';

async function gameOf(ctx) {
  const g = await retry(() => ctx.env.DB.prepare(GAME + ' WHERE g.id = ?').bind(ctx.params.id).first());
  if (!g || !kindOf(g.kind)) throw new ApiError('not_found', 'game', { message: 'اللعبة دي مش موجودة.' });
  return g;
}

export async function adminGames(ctx) {
  const open = await gate(ctx);
  const db = ctx.env.DB;
  const hosts = (await heldScope(ctx, 'games.hosts')) === 'all';
  const [games, people, sessions, given] = await retry(() => db.batch([
    db.prepare(GAME + ' ORDER BY g.updated_ms DESC LIMIT 300'),
    db.prepare(HOST + ' ORDER BY h.created_ms DESC LIMIT 200'),
    db.prepare('SELECT s.*, COALESCE(p.name, h.name) AS host_name FROM game_sessions s LEFT JOIN game_hosts h ON h.id = s.host_id LEFT JOIN participants p ON p.id = h.participant_id ORDER BY s.created_ms DESC LIMIT 60'),
    db.prepare("SELECT g.session_id AS id, COUNT(*) AS n FROM game_people g JOIN points_ledger l ON l.idem_key = 'game:' || g.session_id || ':' || g.participant_id WHERE g.session_id IN (SELECT id FROM game_sessions ORDER BY created_ms DESC LIMIT 60) GROUP BY g.session_id")
  ]));
  return {
    open,
    kinds: kindsFor(ctx.env).map(k => ({ kind: k.kind, label: k.label, teams: !!k.teams, phones: !!k.phones })),
    games: games.results.map(gameRow),
    hosts: hosts ? people.results.map(hostRow) : null,
    sessions: sessions.results.map(s => ({
      id: s.id, code: s.status === 'open' ? s.code : null, title: s.title, kind: s.kind, host: s.host_name, mode: JSON.parse(s.settings).mode, status: s.status,
      createdMs: s.created_ms, startedMs: s.started_ms, endedMs: s.ended_ms, players: s.players, given: (given.results.find(x => x.id === s.id) || { n: 0 }).n, result: s.result ? JSON.parse(s.result) : null
    }))
  };
}

export async function adminGame(ctx) {
  await gate(ctx);
  const g = await gameOf(ctx);
  return { game: { ...gameRow(g), draft: JSON.parse(g.draft) } };
}

function titleOf(v) {
  const t = cleanName(v);
  if (t.length < 2 || t.length > TITLE_MAX) throw bad('اكتب اسم للعبة (من حرفين لـ٨٠).', 'title');
  return t;
}

export async function adminGameCreate(ctx) {
  await gate(ctx);
  const k = kindsFor(ctx.env).find(x => x.kind === ctx.body.kind);
  if (!k) throw bad('نوع اللعبة مش معروف.', 'kind');
  const title = titleOf(ctx.body.title), id = randomId('gam-'), now = Date.now();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("INSERT INTO games (id, kind, title, draft, created_ms, updated_ms, updated_by) VALUES (?, ?, ?, '{}', ?, ?, ?)").bind(id, k.kind, title, now, now, ctx.actor.email),
    say(ctx, 'livegame.add', id, title, 'عمل لعبة «' + title + '»')
  ]);
  ctx.params.id = id;
  return adminGame(ctx);
}

export async function adminGameSave(ctx) {
  await gate(ctx);
  const g = await gameOf(ctx);
  const title = titleOf(ctx.body.title);
  const { draft } = ctx.body;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw bad('المحتوى مش مفهوم.', 'draft');
  const r = await ctx.env.DB.prepare('UPDATE games SET title = ?, draft = ?, rev = rev + 1, updated_ms = ?, updated_by = ? WHERE id = ? AND rev = ?')
    .bind(title, JSON.stringify(draft), Date.now(), ctx.actor.email, g.id, Number(ctx.body.rev) || 0).run();
  if (!r.meta.changes) throw new ApiError('stale');
  await say(ctx, 'livegame.edit', g.id, title, 'عدّل لعبة «' + title + '»').run();
  return adminGame(ctx);
}

export async function adminGamePublish(ctx) {
  await gate(ctx, 'games.publish', 20);
  const g = await gameOf(ctx);
  if (g.rev !== Number(ctx.body.rev)) throw new ApiError('stale');
  const content = JSON.parse(g.draft);
  const errors = kindOf(g.kind).check(content);
  if (errors.length) throw new ApiError('invalid', 'content', { message: errors[0], errors: errors.slice(0, 20) });
  const now = Date.now(), body = JSON.stringify(content);
  const id = 'snp-' + await sha256([g.id, g.kind, g.title, body].join('\n'));
  await ctx.env.DB.batch([
    // the same words published again are the same version, given out again now
    ctx.env.DB.prepare('INSERT INTO game_snapshots (id, game_id, kind, title, content, created_ms, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET created_ms = excluded.created_ms')
      .bind(id, g.id, g.kind, g.title, body, now, ctx.actor.email),
    ctx.env.DB.prepare('UPDATE games SET snapshot_id = ?, updated_ms = MIN(updated_ms, ?) WHERE id = ?').bind(id, now, g.id),
    say(ctx, 'livegame.publish', g.id, g.title, 'نشر لعبة «' + g.title + '» للـHost', 'important')
  ]);
  return adminGame(ctx);
}

export async function adminGameArchive(ctx) {
  await gate(ctx);
  const g = await gameOf(ctx);
  const on = ctx.body.on !== false;
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE games SET archived = ? WHERE id = ?').bind(on ? 1 : 0, g.id),
    say(ctx, 'livegame.archive', g.id, g.title, (on ? 'شال لعبة «' : 'رجّع لعبة «') + g.title + '»')
  ]);
  return adminGame(ctx);
}

/* ---------- the hosts ---------- */

async function scopeOf(ctx, v) {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v) || !v.length || v.length > 100 || v.some(x => !/^gam-[0-9a-f]{6,32}$/.test(String(x)))) throw bad('اختار لعبة واحدة على الأقل، أو «كل الألعاب».', 'scope');
  return JSON.stringify([...new Set(v)]);
}

function expiryOf(v) {
  if (v === null || v === undefined || v === '') return null;
  const ms = Number(v);
  if (!Number.isInteger(ms) || ms <= Date.now()) throw bad('ميعاد الانتهاء لازم يكون جاي.', 'expiresMs');
  return ms;
}

function personName(v) {
  const n = cleanName(v);
  if (n.length < 2 || n.length > 40) throw bad('اكتب اسم الخادم.', 'name');
  return n;
}

async function hostOf(ctx) {
  const h = await retry(() => ctx.env.DB.prepare(HOST + ' WHERE h.id = ?').bind(ctx.params.id).first());
  if (!h) throw new ApiError('not_found', 'host', { message: 'الحساب ده مش موجود.' });
  return h;
}

export async function adminHostAdd(ctx) {
  await gate(ctx, 'games.hosts', 30);
  const username = String(ctx.body.username || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) throw bad('اسم المستخدم: من ٣ لـ٢٤ حرف إنجليزي أو رقم، من غير مسافات.', 'username');
  const name = personName(ctx.body.name), scope = await scopeOf(ctx, ctx.body.scope), expires = expiryOf(ctx.body.expiresMs);
  const password = generatePassword(), id = randomId('hst-');
  const db = ctx.env.DB;
  const made = await db.prepare('INSERT OR IGNORE INTO game_hosts (id, username, name, pw_hash, scope, expires_ms, created_ms, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, username, name, await passwordHash(ctx.env, password), scope, expires, Date.now(), ctx.actor.email).run();
  if (!made.meta.changes) throw new ApiError('conflict', 'username', { field: 'username', message: 'اسم المستخدم ده موجود. اختار اسم تاني.' });
  await say(ctx, 'livegame.host.add', id, name, 'عمل حساب Host لـ«' + name + '»', 'important').run();
  ctx.params.id = id;
  return { host: hostRow(await hostOf(ctx)), password };
}

export async function adminHostSave(ctx) {
  await gate(ctx, 'games.hosts', 30);
  const h = await hostOf(ctx), b = ctx.body;
  const has = k => Object.prototype.hasOwnProperty.call(b, k);
  const name = has('name') && !h.participant_id ? personName(b.name) : h.name, shown = h.person || name;
  const active = has('active') ? (b.active ? 1 : 0) : h.active;
  const scope = has('scope') ? await scopeOf(ctx, b.scope) : h.scope;
  const expires = has('expiresMs') ? expiryOf(b.expiresMs) : h.expires_ms;
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE game_hosts SET name = ?, active = ?, scope = ?, expires_ms = ? WHERE id = ?').bind(name, active, scope, expires, h.id),
    say(ctx, 'livegame.host.edit', h.id, shown, active === h.active ? 'عدّل حساب Host «' + shown + '»' : (active ? 'شغّل' : 'وقّف') + ' حساب Host «' + shown + '»', 'important')
  ]);
  if (h.active && !active) await dropHost(ctx.env, h.id);
  return { host: hostRow(await hostOf(ctx)) };
}

export async function adminHostReset(ctx) {
  await gate(ctx, 'games.hosts', 30);
  const h = await hostOf(ctx);
  if (h.participant_id) throw bad('الخادم ده بيدخل بحسابه في الموقع. الباسورد بيتغيّر من «حسابات الشباب».');
  const password = generatePassword();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE game_hosts SET pw_hash = ?, fails = 0, locked_ms = 0 WHERE id = ?').bind(await passwordHash(ctx.env, password), h.id),
    say(ctx, 'livegame.host.reset', h.id, h.name, 'غيّر باسورد حساب Host «' + h.name + '»', 'important')
  ]);
  await dropHost(ctx.env, h.id);
  return { host: hostRow(await hostOf(ctx)), password };
}

export async function adminSessionEnd(ctx) {
  await gate(ctx, 'games.hosts', 30);
  const db = ctx.env.DB;
  const s = await db.prepare("SELECT id, title FROM game_sessions WHERE id = ? AND status = 'open'").bind(ctx.params.id).first();
  if (!s) throw new ApiError('not_found', 'session', { message: 'الجلسة دي خلصت خلاص.' });
  try { await callRoom(ctx.env, s.id, '/end', {}); } catch (err) {
    if (err.code !== 'not_found') throw err;      // the room is gone: only its row is left to close
    await db.prepare("UPDATE game_sessions SET status = 'ended', ended_ms = ? WHERE id = ?").bind(Date.now(), s.id).run();
  }
  await say(ctx, 'livegame.end', s.id, s.title, 'قفل جلسة «' + s.title + '»').run();
  return {};
}
