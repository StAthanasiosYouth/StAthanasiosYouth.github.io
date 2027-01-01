/*
 * Ordis: the talks, for the Primary Admin (owner 2026-12-29), so abuse can be dealt with.
 *
 *   keepTalk(ctx, …)                one row per message (public.js); a failure never stops the chat
 *   GET  /v1/admin/ordis/talks[?rude=1][&before=id]   → { keepHours, rows, talks, rudeTalks, more, people: [{ who, accountId, name, count, rude, last, said, id }] }
 *   GET  /v1/admin/ordis/talk?who=…                   → { keepHours, more, lines: [{ at, page, said, reply, rude }] }  oldest first
 *   POST /v1/admin/ordis/talks      { keepHours } | { eraseHours } | { eraseWho } | { eraseAll: true }  → the first list again
 *
 * Kept as long as the Primary Admin chose (KEEP: 7 hours, a day, a week, a month at most); then erased by the cron.
 * Erasing here never touches the person's own device: their copy goes 7 hours after they close the chat, or by 🗑.
 * Signed in: the row carries the account, so the admin sees whose it is. A visitor: only a hash of the talk's random
 * number, never an address. The same talk going on after they sign in moves to their account (claimTalk, owner 2027-01-01). The privacy page (#ordis) says the chat is kept and may
 * be reviewed (there only, owner 2026-12-29), and no line in the chat says the opposite. The nightly backup leaves this table out (scripts/backup.mjs).
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { pseudonym } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { clientIp } from '../lib/ratelimit.js';
import { norm } from './cheat.js';

export const KEEP = [7, 24, 168, 720];      // hours; the privacy page says «شهر بالكتير»
const HOUR = 3600_000;
const PAGE = 50, LINES = 500;
const one = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);   // one line: the backup drops the table by line

/* the cron, every 10 minutes: what is past the chosen time */
const HOURS_SQL = "MIN(720, MAX(1, COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'ORDIS_TALK_HOURS'), 168)))";
export const talkSweepStmt = (db, now) => db.prepare('DELETE FROM ordis_talk WHERE at <= ? - ' + HOURS_SQL + ' * 3600000').bind(now);

const TALK = /^[\w-]{8,40}$/;
const visitorKey = async (env, id) => 'v:' + await pseudonym(env, 'ordis.talk|' + id);

/* a visitor who then signed in: what they said in this same talk is theirs, not «زائر». Only rows without an account */
export async function claimTalk(ctx, who, talk) {
  try {
    if (!who || !TALK.test(String(talk || ''))) return;
    await ctx.env.DB.prepare('UPDATE ordis_talk SET who = ?, account_id = ? WHERE who = ? AND account_id IS NULL')
      .bind('a:' + who.id, who.id, await visitorKey(ctx.env, String(talk))).run();
  } catch { /* they stay a visitor's */ }
}

/* talk: the device's own random number for this conversation (an older page sends none: the address, hashed) */
export async function keepTalk(ctx, { who, talk, page, said, reply, now }) {
  try {
    const id = TALK.test(String(talk || '')) ? String(talk) : 'ip|' + clientIp(ctx.request);
    const key = who ? 'a:' + who.id : await visitorKey(ctx.env, id);
    await claimTalk(ctx, who, talk);
    await ctx.env.DB.prepare('INSERT INTO ordis_talk (at, who, account_id, page, said, reply, rude) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(now, key, who ? who.id : null, page, one(said, 500), one(reply, 900), rude(said) ? 1 : 0).run();
  } catch { /* the chat goes on */ }
}

/* a hint for the eye, not a verdict: common rude words, matched as whole words on normalised text */
const RUDE = new Set(('احا كس كسم كسمك كسمكم كسمين كسختك زب زبي زبك طيز طيزك نيك انيك بنيك هنيك ينيك تنيك نيكك منيوك متناك متناكه شرموط شرموطه شراميط شرمطه '
  + 'عرص معرص عرصه خول خولات لبوه قحبه عاهره وسخ وسخه وساخه خرا خره قذر قذره زباله حقير حيوان حمار غبي متخلف سكس سكسي اباحي بورن '
  + 'fuck fucking fucker shit bitch asshole dick pussy sex porn nude').split(' '));
const RUDE_PHRASES = ['ابن الكلب', 'بنت الكلب', 'ولاد الكلب', 'يا كلب', 'ابن الوسخه', 'ابن المتناكه', 'ابن الشرموطه', 'يلعن', 'دين امك', 'كس ام'];
export function rude(text) {
  const m = ' ' + norm(text) + ' ';
  if (RUDE_PHRASES.some(p => m.includes(' ' + p))) return true;
  return m.trim().split(' ').some(w => RUDE.has(w) || RUDE.has(w.replace(/^[وفي]?(?:ال|يا)?/, '')));
}

/* the Primary Admin's only, in every environment */
function primaryOnly(ctx) {
  if (ctx.actor.role !== 'primary') throw new ApiError('denied', 'primary only', { message: 'دردشات أورديس للأدمن الأساسي بس.' });
}
async function keepHours(db) {
  const r = await retry(() => db.prepare('SELECT ' + HOURS_SQL + ' AS h').first());
  return r.h;
}

/* GET /v1/admin/ordis/talks */
export async function adminOrdisTalks(ctx) {
  primaryOnly(ctx);
  const db = ctx.env.DB, q = ctx.url.searchParams;
  const hours = await keepHours(db), since = Date.now() - hours * HOUR;
  const before = Number(q.get('before')) || Number.MAX_SAFE_INTEGER;
  const [all, list] = await retry(() => db.batch([
    db.prepare('SELECT COUNT(*) AS rows, COUNT(DISTINCT who) AS talks, COUNT(DISTINCT CASE WHEN rude = 1 THEN who END) AS rude FROM ordis_talk WHERE at > ?').bind(since),
    db.prepare(`SELECT g.*, t.at AS last, t.said, t.account_id, p.name FROM (
        SELECT who, MAX(id) AS id, COUNT(*) AS count, SUM(rude) AS rude FROM ordis_talk WHERE at > ? GROUP BY who
        HAVING MAX(id) < ?${q.get('rude') === '1' ? ' AND SUM(rude) > 0' : ''} ORDER BY MAX(id) DESC LIMIT ${PAGE + 1}
      ) g JOIN ordis_talk t ON t.id = g.id LEFT JOIN participants p ON p.id = t.account_id ORDER BY g.id DESC`).bind(since, before)
  ]));
  const sum = all.results[0];
  return {
    keepHours: hours, rows: sum.rows, talks: sum.talks, rudeTalks: sum.rude, more: list.results.length > PAGE,
    people: list.results.slice(0, PAGE).map(r => ({ who: r.who, accountId: r.account_id || null, name: r.name || '', count: r.count, rude: r.rude, last: r.last, said: r.said, id: r.id }))
  };
}

/* GET /v1/admin/ordis/talk */
export async function adminOrdisTalk(ctx) {
  primaryOnly(ctx);
  const who = String(ctx.url.searchParams.get('who') || '').slice(0, 100);
  if (!/^[av]:./.test(who)) throw new ApiError('bad', 'who');
  const hours = await keepHours(ctx.env.DB);
  const rows = (await retry(() => ctx.env.DB.prepare(`SELECT at, page, said, reply, rude FROM ordis_talk WHERE who = ? AND at > ? ORDER BY id DESC LIMIT ${LINES + 1}`)
    .bind(who, Date.now() - hours * HOUR).all())).results;
  return { keepHours: hours, more: rows.length > LINES, lines: rows.slice(0, LINES).reverse().map(r => ({ ...r, rude: !!r.rude })) };
}

/* POST /v1/admin/ordis/talks */
export async function adminOrdisTalksSave(ctx) {
  primaryOnly(ctx);
  const db = ctx.env.DB, b = ctx.body || {}, now = Date.now();
  const stmts = [];
  let summary;
  if (b.keepHours != null) {
    if (!KEEP.includes(b.keepHours)) throw new ApiError('bad', 'keepHours', { field: 'keepHours' });
    stmts.push(db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('ORDIS_TALK_HOURS', ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
      .bind(String(b.keepHours), now, ctx.actor.email), talkSweepStmt(db, now));
    summary = 'أورديس: مدة حفظ الدردشات';
  } else if (b.eraseHours != null) {
    if (!KEEP.includes(b.eraseHours)) throw new ApiError('bad', 'eraseHours', { field: 'eraseHours' });
    stmts.push(db.prepare('DELETE FROM ordis_talk WHERE at <= ?').bind(now - b.eraseHours * HOUR));
    summary = 'أورديس: مسح الدردشات القديمة';
  } else if (typeof b.eraseWho === 'string' && /^[av]:./.test(b.eraseWho)) {
    stmts.push(db.prepare('DELETE FROM ordis_talk WHERE who = ?').bind(b.eraseWho.slice(0, 100)));
    summary = 'أورديس: مسح دردشة';
  } else if (b.eraseAll === true) {
    stmts.push(db.prepare('DELETE FROM ordis_talk'));
    summary = 'أورديس: مسح كل الدردشات';
  } else throw new ApiError('bad', 'nothing');
  stmts.push(activityStmt(db, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'ordis.talks', entityType: 'settings', entityId: 'ORDIS', entityTitle: 'أورديس', summary }));
  await retry(() => db.batch(stmts));
  return adminOrdisTalks(ctx);
}
