/*
 * «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا» (docs/daily-bread/saints/P5b-PLAN.md, rev. 2 approved 2026-12-01).
 * Every route answers `disabled` while BREAD_MODULE, BREAD_OCCASIONS or BREAD_TALK ≠ '1'.
 *
 *   GET  /v1/bread/talk/feed                    the cards shown today (today's + the ones still staying), each with its
 *                                               counts and latest two comments. One request for the page.
 *   GET  /v1/bread/talk/:key/comments?before=   20 at a time, the newest first
 *   GET  /v1/bread/talk/face/:id                the photo of a live comment's author (the private avatar bucket)
 *   POST /v1/bread/talk/react   { key, seed, kind|null }   ONE reaction a person (account) or device a card
 *   POST /v1/bread/talk/mine    { seed }                     my reactions and my comments on the cards shown today
 *   POST /v1/bread/talk/comment { key, text }                signed in (eligible or guest)
 *   POST /v1/bread/talk/comment/delete { id }                the author, any time
 *
 * A card = the occasions of one Cairo day (the first leads, P5); its key is P5's occ:<id>:<year>. A card can be
 * reacted to and commented on from its day until its last day shown (day + stay); the default stay is
 * bread_talk_stay (1 = 24 hours after its day), an admin can set one occasion's own (talk-admin.js).
 * The comments show the first name and the father's name, and the account's photo when it has one; never the
 * account's id, its full name or its state. Reactions hold a salted hash of who, never the id.
 */

import { ApiError, corsHeaders } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { randomId, pseudonym } from '../lib/hash.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { bucket } from '../lib/proofs.js';
import { requireAccount } from '../account/session.js';
import { gate } from '../account/routes.js';
import { eligibility, rulesFrom } from '../account/model.js';
import { cairoDay, dayAdd, SEED } from './model.js';
import { toCoptic, monthDays } from './coptic.js';

export const KINDS = ['like', 'love', 'care', 'pray', 'sad'];
export const STAYS = [0, 1, 3, 7, 14];
export const MAX_STAY = 14;
export const TEXT_MAX = 300;
export const PER_CARD = 3;
export const PAGE = 20;
export const KEY = /^occ:([a-z0-9]{1,48}):(20\d\d)$/;
const COMMENT_ID = /^tc-[0-9a-f]{12}$/;
const bad = message => new ApiError('invalid', 'bread talk', { message });

/* ---------- switches and settings: one read ---------- */

const TALK_KEYS = ['BREAD_MODULE', 'BREAD_OCCASIONS', 'BREAD_TALK', 'bread_talk_stay', 'bread_talk_accounts_only'];
export async function talkSettings(db) {
  const { results } = await retry(() => db.prepare(`SELECT key, value FROM settings WHERE key IN (${TALK_KEYS.map(() => '?').join(',')})`).bind(...TALK_KEYS).all());
  const s = Object.fromEntries(results.map(r => [r.key, r.value]));
  const stay = Number(s.bread_talk_stay);
  return {
    on: s.BREAD_MODULE === '1' && s.BREAD_OCCASIONS === '1' && s.BREAD_TALK === '1',
    talk: s.BREAD_TALK === '1',
    stay: STAYS.includes(stay) ? stay : 1,
    accountsOnly: s.bread_talk_accounts_only === '1'
  };
}
async function requireTalk(db) {
  const s = await talkSettings(db);
  if (!s.on) throw new ApiError('disabled', 'BREAD_TALK');
  return s;
}

/* ---------- the published occasions file (kept per isolate by its hash) ---------- */

let FILE = { hash: '', occasions: [] };
export function forgetOccasions() { FILE = { hash: '', occasions: [] }; }
export async function publishedOccasions(db) {
  const row = await retry(() => db.prepare("SELECT body, hash FROM published_revisions WHERE kind = 'bread' AND key = 'occasions' AND live = 1").first());
  if (!row) return [];
  if (row.hash !== FILE.hash) {
    let list = [];
    try { const f = JSON.parse(row.body); list = Array.isArray(f.occasions) ? f.occasions : []; } catch { list = []; }
    FILE = { hash: row.hash, occasions: list.filter(o => o && typeof o.id === 'string') };
  }
  return FILE.occasions;
}

/* the same day rule as P5 (saints.js isOn / assets/js/bread/occasions.js isOn), on the published shape */
export function isOn(o, iso, c = null) {
  if (o.repeat === 'once') return o.date === iso;
  if (typeof o.gregorian === 'string') return o.gregorian === iso.slice(5);
  if (typeof o.coptic !== 'string') return false;
  const [m, d] = o.coptic.split('-').map(Number);
  c ||= toCoptic(iso);
  return c.m === m && (c.d === d || (m === 13 && d === 6 && c.d === 5 && monthDays(c.y, 13) === 5));
}

/* the cards from `from` to `to` (Cairo days, inclusive): [{ key, id, day }], one a day (the first occasion leads) */
export function cardsBetween(occasions, from, to) {
  const out = [];
  for (let day = from; day <= to; day = dayAdd(day, 1)) {
    const c = toCoptic(day);
    const lead = occasions.find(o => isOn(o, day, c));
    if (lead) out.push({ key: `occ:${lead.id}:${day.slice(0, 4)}`, id: lead.id, day });
  }
  return out;
}
/* the cards of the last MAX_STAY days and today */
export const cardsAround = (occasions, today) => cardsBetween(occasions, dayAdd(today, -MAX_STAY), today);

export const COLS = 'key, occasion_id, day, stay_days, shown_until, r_like, r_love, r_care, r_pray, r_sad, comments, locked_ms, cleared_ms';
export async function postsOf(db, keys) {
  if (!keys.length) return new Map();
  const { results } = await retry(() => db.prepare(`SELECT ${COLS} FROM bread_talk_posts WHERE key IN (${keys.map(() => '?').join(',')})`).bind(...keys).all());
  return new Map(results.map(r => [r.key, r]));
}
export const countsOf = r => Object.fromEntries(KINDS.map(k => [k, r ? r['r_' + k] || 0 : 0]));
export const stayOf = (row, s) => (row && row.stay_days != null ? row.stay_days : s.stay);

/* the cards shown today, the newest on top → [{ key, id, day, until, past, open, locked, row }] */
export async function shownToday(db, s, today = cairoDay()) {
  const cards = cardsAround(await publishedOccasions(db), today);
  const rows = await postsOf(db, cards.map(c => c.key));
  return cards.map(c => {
    const row = rows.get(c.key) || null;
    const until = dayAdd(c.day, stayOf(row, s));
    return { ...c, until, past: c.day < today, row, locked: !!(row && row.locked_ms), open: today <= until };
  }).filter(c => c.open).reverse();
}

/* the card a write is for: shown today, else refused (before its day, after its time, not an occasion) */
async function openCard(db, s, key) {
  if (typeof key !== 'string' || !KEY.test(key)) throw bad('الكارت ده مش معروف.');
  const card = (await shownToday(db, s)).find(c => c.key === key);
  if (!card) throw new ApiError('closed', 'bread talk', { message: 'المناسبة دي خلصت، والتفاعل اتقفل.' });
  return card;
}
/* the post row of a card that is shown, made on its first use */
export const postStmt = (db, card, s, now) => db.prepare(
  'INSERT INTO bread_talk_posts (key, occasion_id, day, shown_until, created_ms) VALUES (?, ?, ?, ?, ?) ON CONFLICT(key) DO NOTHING'
).bind(card.key, card.id, card.day, dayAdd(card.day, s.stay), now);

/* ---------- people ---------- */

/* the account when the request carries a session, else null */
async function maybeAccount(ctx) {
  if (!/^Bearer\s/i.test(ctx.request.headers.get('authorization') || '')) return null;
  const settings = await gate(ctx);
  const { account } = await requireAccount(ctx, settings);
  return { account, settings };
}
async function signedIn(ctx) {
  const who = await maybeAccount(ctx);
  if (!who) throw new ApiError('session');
  const e = eligibility(who.account, rulesFrom(who.settings));
  if (e.state === 'blocked') throw new ApiError('blocked', 'bread talk');
  return { ...who, state: e.state };
}
/* who reacts: the account if signed in, else the device's seed; a salted hash either way */
async function actorOf(ctx, s) {
  const who = await maybeAccount(ctx);
  if (who) return { who, actor: (await pseudonym(ctx.env, 'talk:a:' + who.account.id)).slice(0, 32) };
  if (s.accountsOnly) throw new ApiError('session');
  const seed = ctx.body && ctx.body.seed;
  if (typeof seed !== 'string' || !SEED.test(seed)) throw bad('الجهاز مش معروف. حدّث الصفحة.');
  return { who: null, actor: (await pseudonym(ctx.env, 'talk:d:' + seed)).slice(0, 32) };
}

/* «مارك سامي»: the first name and the father's name (owner 2026-12-01), never the family name */
export const shownName = full => String(full || '').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 60) || 'من غير اسم';

/* the text: trimmed, at most one empty line in a row, no control characters; no links, no phone numbers */
const LINK = /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|me|ly|io|co|info|link|xyz|eg|app|site|online)\b)/i;
const PHONE = /(?:[0-9٠-٩][\s\-.]?){8,}/;
export function cleanText(v) {
  if (typeof v !== 'string') throw bad('اكتب تعليقك.');
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!s) throw bad('اكتب تعليقك.');
  if (s.length > TEXT_MAX) throw bad('التعليق أطول من ' + TEXT_MAX + ' حرف.');
  if (LINK.test(s)) throw new ApiError('invalid', 'link', { message: 'مينفعش روابط في التعليق. اكتب كلامك بس.', reason: 'link' });
  if (PHONE.test(s)) throw new ApiError('invalid', 'phone', { message: 'مينفعش أرقام تليفونات في التعليق، علشان خصوصيتك.', reason: 'phone' });
  return s;
}

/* ---------- reading ---------- */

const commentView = r => ({ id: r.id, name: r.shown_name, text: r.text, at: r.created_ms, ...(r.avatar_key ? { face: r.avatar_version } : {}) });
const LIST_COLS = 'c.id, c.key, c.shown_name, c.text, c.created_ms, p.avatar_key, p.avatar_version';

/* GET /v1/bread/talk/feed */
export async function talkFeed(ctx) {
  const db = ctx.env.DB;
  const s = await requireTalk(db);
  await limit(ctx, 'talk.read', clientIp(ctx.request), 120, 60);
  const today = cairoDay();
  const cards = await shownToday(db, s, today);
  const keys = cards.map(c => c.key);
  const latest = new Map(keys.map(k => [k, []]));
  if (keys.length) {
    const { results } = await retry(() => db.prepare(`SELECT * FROM (SELECT ${LIST_COLS}, ROW_NUMBER() OVER (PARTITION BY c.key ORDER BY c.created_ms DESC) AS rn
      FROM bread_talk_comments c LEFT JOIN participants p ON p.id = c.participant_id WHERE c.key IN (${keys.map(() => '?').join(',')}) AND c.deleted_ms IS NULL) WHERE rn <= 2`).bind(...keys).all());
    for (const r of results) latest.get(r.key).push(commentView(r));
  }
  return {
    __cache: 'public, max-age=15',
    today,
    cards: cards.map(c => ({
      key: c.key, occasion: c.id, day: c.day, until: c.until, past: c.past, locked: c.locked,
      counts: countsOf(c.row), comments: c.row ? c.row.comments : 0,
      latest: latest.get(c.key).sort((a, b) => b.at - a.at)
    }))
  };
}

/* GET /v1/bread/talk/:key/comments?before= (any card that had comments: a shared link opens it later, read only) */
export async function talkComments(ctx) {
  const db = ctx.env.DB;
  const s = await requireTalk(db);
  await limit(ctx, 'talk.read', clientIp(ctx.request), 120, 60);
  const key = decodeURIComponent(String(ctx.params.key || ''));
  if (!KEY.test(key)) throw new ApiError('not_found', 'bread talk');
  const before = Number(new URL(ctx.request.url).searchParams.get('before')) || 0;
  const [rows, post] = await retry(() => db.batch([
    db.prepare(`SELECT ${LIST_COLS} FROM bread_talk_comments c LEFT JOIN participants p ON p.id = c.participant_id
      WHERE c.key = ? AND c.deleted_ms IS NULL ${before ? 'AND c.created_ms < ?' : ''} ORDER BY c.created_ms DESC LIMIT ${PAGE + 1}`).bind(...(before ? [key, before] : [key])),
    db.prepare(`SELECT ${COLS} FROM bread_talk_posts WHERE key = ?`).bind(key)
  ]));
  const list = rows.results;
  const row = post.results[0] || null;
  const card = (await shownToday(db, s)).find(c => c.key === key);
  return {
    __cache: 'public, max-age=15',
    key, open: !!card, locked: !!(row && row.locked_ms), until: card ? card.until : row ? row.shown_until : null,
    counts: countsOf(row), total: row ? row.comments : 0,
    comments: list.slice(0, PAGE).map(commentView), more: list.length > PAGE
  };
}

/* GET /v1/bread/talk/face/:id → the author's photo, only while the comment is there */
export async function talkFace(ctx) {
  const db = ctx.env.DB;
  await requireTalk(db);
  await limit(ctx, 'talk.face', clientIp(ctx.request), 300, 60);
  const id = String(ctx.params.id || '');
  if (!COMMENT_ID.test(id)) throw new ApiError('not_found', 'face');
  const p = await retry(() => db.prepare(`SELECT p.avatar_key, p.avatar_version FROM bread_talk_comments c JOIN participants p ON p.id = c.participant_id
    WHERE c.id = ? AND c.deleted_ms IS NULL AND p.avatar_key IS NOT NULL`).bind(id).first());
  if (!p) throw new ApiError('not_found', 'face');
  const etag = `"tf${p.avatar_version}"`;
  const headers = {
    ...corsHeaders(ctx.request, ctx.env),
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'cross-origin', 'cache-control': 'public, max-age=86400', etag, 'x-request-id': ctx.rid
  };
  if (ctx.request.headers.get('if-none-match') === etag) return { __response: new Response(null, { status: 304, headers }) };
  const obj = await bucket(ctx.env).get(p.avatar_key);
  if (!obj) throw new ApiError('not_found', 'face object');
  const mime = obj.httpMetadata && obj.httpMetadata.contentType === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  return { __response: new Response(obj.body, { status: 200, headers: { ...headers, 'content-type': mime } }) };
}

/* ---------- writing ---------- */

/* POST /v1/bread/talk/react { key, seed, kind|null } → { key, counts, mine } */
export async function talkReact(ctx) {
  const db = ctx.env.DB;
  const s = await requireTalk(db);
  await limit(ctx, 'talk.react', clientIp(ctx.request), 30, 60);
  const b = ctx.body || {};
  const kind = b.kind === null ? null : KINDS.includes(b.kind) ? b.kind : undefined;
  if (kind === undefined) throw bad('الطلب مش مفهوم.');
  const card = await openCard(db, s, b.key);
  const { actor } = await actorOf(ctx, s);
  await limit(ctx, 'talk.react.who', actor, 20, 60);
  const now = Date.now();
  const was = await retry(() => db.prepare('SELECT kind FROM bread_talk_reactions WHERE key = ? AND actor = ?').bind(card.key, actor).first('kind'));
  const stmts = [postStmt(db, card, s, now)];
  if (was && was !== kind) stmts.push(db.prepare(`UPDATE bread_talk_posts SET r_${was} = MAX(0, r_${was} - 1) WHERE key = ?`).bind(card.key));
  if (!kind) stmts.push(db.prepare('DELETE FROM bread_talk_reactions WHERE key = ? AND actor = ?').bind(card.key, actor));
  else if (was !== kind) {
    stmts.push(db.prepare('INSERT INTO bread_talk_reactions (key, actor, kind, created_ms) VALUES (?, ?, ?, ?) ON CONFLICT(key, actor) DO UPDATE SET kind = excluded.kind, created_ms = excluded.created_ms').bind(card.key, actor, kind, now));
    stmts.push(db.prepare(`UPDATE bread_talk_posts SET r_${kind} = r_${kind} + 1 WHERE key = ?`).bind(card.key));
  }
  stmts.push(db.prepare(`SELECT ${COLS} FROM bread_talk_posts WHERE key = ?`).bind(card.key));
  const r = await retry(() => db.batch(stmts));
  return { key: card.key, counts: countsOf(r[r.length - 1].results[0]), mine: kind };
}

/* POST /v1/bread/talk/mine { seed } → { mine: { key: { kind, comments: [id…] } } } */
export async function talkMine(ctx) {
  const db = ctx.env.DB;
  const s = await requireTalk(db);
  await limit(ctx, 'talk.mine', clientIp(ctx.request), 60, 60);
  const keys = (await shownToday(db, s)).map(c => c.key);
  if (!keys.length) return { mine: {} };
  let actor = null, who = null;
  try { ({ actor, who } = await actorOf(ctx, { ...s, accountsOnly: false })); } catch (err) { if (!(err instanceof ApiError) || err.code !== 'invalid') throw err; }
  const q = keys.map(() => '?').join(',');
  const [re, co] = await retry(() => db.batch([
    db.prepare(`SELECT key, kind FROM bread_talk_reactions WHERE actor = ? AND key IN (${q})`).bind(actor || '-', ...keys),
    db.prepare(`SELECT id, key FROM bread_talk_comments WHERE participant_id = ? AND deleted_ms IS NULL AND key IN (${q})`).bind(who ? who.account.id : '-', ...keys)
  ]));
  const mine = {};
  for (const r of re.results) (mine[r.key] ||= { kind: null, comments: [] }).kind = r.kind;
  for (const r of co.results) (mine[r.key] ||= { kind: null, comments: [] }).comments.push(r.id);
  return { mine, signedIn: !!who };
}

/* POST /v1/bread/talk/comment { key, text } → { comment, total } */
export async function talkComment(ctx) {
  const db = ctx.env.DB;
  const s = await requireTalk(db);
  const who = await signedIn(ctx);
  await limit(ctx, 'talk.comment', who.account.id, 5, 60);
  await limit(ctx, 'talk.comment.day', who.account.id, 30, 86400);
  const b = ctx.body || {};
  const card = await openCard(db, s, b.key);
  if (card.locked) throw new ApiError('closed', 'bread talk locked', { message: 'التعليقات على المناسبة دي اتقفلت.' });
  const text = cleanText(b.text);
  const mineCount = await retry(() => db.prepare('SELECT COUNT(*) AS n FROM bread_talk_comments WHERE participant_id = ? AND key = ? AND deleted_ms IS NULL').bind(who.account.id, card.key).first('n'));
  if (mineCount >= PER_CARD) throw new ApiError('limit', 'bread talk per card', { message: `كتبت ${PER_CARD === 3 ? '٣' : PER_CARD} تعليقات على المناسبة دي خلاص.`, reason: 'max' });
  const now = Date.now();
  const id = randomId('tc-', 6);
  const r = await retry(() => db.batch([
    postStmt(db, card, s, now),
    db.prepare('INSERT INTO bread_talk_comments (id, key, participant_id, shown_name, state, text, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, card.key, who.account.id, shownName(who.account.name), who.state, text, now),
    db.prepare('UPDATE bread_talk_posts SET comments = comments + 1 WHERE key = ?').bind(card.key),
    db.prepare('SELECT comments FROM bread_talk_posts WHERE key = ?').bind(card.key)
  ]));
  const a = who.account;
  return { comment: { id, name: shownName(a.name), text, at: now, mine: true, ...(a.avatar_key ? { face: a.avatar_version } : {}) }, total: r[3].results[0].comments };
}

/* POST /v1/bread/talk/comment/delete { id } → { deleted, total } — the author, any time */
export async function talkCommentDelete(ctx) {
  const db = ctx.env.DB;
  await requireTalk(db);
  const who = await signedIn(ctx);
  await limit(ctx, 'talk.comment', who.account.id, 5, 60);
  const id = String(ctx.body && ctx.body.id || '');
  if (!COMMENT_ID.test(id)) throw bad('الطلب مش مفهوم.');
  const now = Date.now();
  const row = await retry(() => db.prepare('SELECT key FROM bread_talk_comments WHERE id = ? AND participant_id = ? AND deleted_ms IS NULL').bind(id, who.account.id).first());
  if (!row) throw new ApiError('not_found', 'bread talk', { message: 'التعليق ده مش موجود.' });
  const r = await retry(() => db.batch([
    db.prepare("UPDATE bread_talk_comments SET text = '', deleted_ms = ?, deleted_by = 'self' WHERE id = ? AND deleted_ms IS NULL").bind(now, id),
    db.prepare('UPDATE bread_talk_posts SET comments = MAX(0, comments - 1) WHERE key = ? AND changes() = 1').bind(row.key),
    db.prepare('SELECT comments FROM bread_talk_posts WHERE key = ?').bind(row.key)
  ]));
  return { deleted: id, key: row.key, total: r[2].results[0] ? r[2].results[0].comments : 0 };
}

/* ---------- the daily housekeeping (scheduled.js) ---------- */

/*
 * The reactions of cards no longer shown go (the counts stay); the words of comments a year after their card's day go
 * (the row stays, emptied, so the counts and the admin's view stay right). Bounded: 500 rows a run.
 */
export async function talkSweep(env, now = Date.now()) {
  const db = env.DB;
  const today = cairoDay(now);
  const yearAgo = dayAdd(today, -365);
  const r = await retry(() => db.batch([
    // (a WITHOUT ROWID table: by card, a few cards a run; a card's reactions are a few hundred rows at most)
    db.prepare(`DELETE FROM bread_talk_reactions WHERE key IN (SELECT p.key FROM bread_talk_posts p WHERE p.shown_until < ?
      AND EXISTS (SELECT 1 FROM bread_talk_reactions r WHERE r.key = p.key) LIMIT 3)`).bind(today),
    db.prepare(`UPDATE bread_talk_comments SET text = '', deleted_ms = ?, deleted_by = 'system', deleted_why = 'expired'
      WHERE id IN (SELECT c.id FROM bread_talk_comments c JOIN bread_talk_posts p ON p.key = c.key WHERE c.deleted_ms IS NULL AND p.day < ? LIMIT 500)`).bind(now, yearAgo),
    db.prepare(`UPDATE bread_talk_posts SET comments = (SELECT COUNT(*) FROM bread_talk_comments c WHERE c.key = bread_talk_posts.key AND c.deleted_ms IS NULL) WHERE day < ? AND comments > 0`).bind(yearAgo)
  ]));
  return { reactions: r[0].meta.changes || 0, comments: r[1].meta.changes || 0 };
}
