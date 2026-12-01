/*
 * «خبزنا اليومي» P5b — «التعليقات» in the admin (docs/daily-bread/saints/P5b-PLAN.md §5). Permission bread.comments.
 *
 *   GET  /v1/admin/bread/talk?filter=all|today|deleted&before=   the comments (full names), the cards, the days ahead
 *   POST /v1/admin/bread/talk/delete { id, why }                 one comment (gone for everyone at once)
 *   POST /v1/admin/bread/talk/clear  { key }                     every comment of a card whose time is over
 *   POST /v1/admin/bread/talk/lock   { key, locked }             no new comments on a card shown now
 *   POST /v1/admin/bread/talk/stay   { key, days }               how long a card stays after its day (0/1/3/7/14)
 *
 * Every change is a line in «سجل النشاط» (who, when, how many; never the words). The tab's first read is one too,
 * like the reflections.
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { limit } from '../lib/ratelimit.js';
import { activityStmt } from '../lib/activity.js';
import { cairoDay, dayAdd } from './model.js';
import { talkSettings, publishedOccasions, cardsBetween, postsOf, countsOf, stayOf, postStmt, shownToday, KEY, STAYS, MAX_STAY } from './talk.js';

const bad = message => new ApiError('invalid', 'bread talk', { message });
const WHY = ['unsuitable', 'spam', 'private', 'other'];
const COMMENT_ID = /^tc-[0-9a-f]{12}$/;
const AHEAD = 180;
const act = (ctx, action, entityId, summary, extra = {}) => activityStmt(ctx.env.DB, {
  actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'bread', entityId, entityTitle: '', summary, ...extra
});

/* the cards from MAX_STAY days ago to AHEAD days ahead, with their headline, stay and last day shown */
async function cardsOf(db, s, today) {
  const occ = await publishedOccasions(db);
  const byId = new Map(occ.map(o => [o.id, o]));
  const cards = cardsBetween(occ, dayAdd(today, -MAX_STAY), dayAdd(today, AHEAD));
  const rows = await postsOf(db, cards.map(c => c.key));
  return cards.map(c => {
    const row = rows.get(c.key) || null;
    const stay = stayOf(row, s);
    return { ...c, row, stay, own: !!(row && row.stay_days != null), until: dayAdd(c.day, stay), headline: String((byId.get(c.id) || {}).headline || c.id).replace(/^النهارده /, '') };
  });
}
/* the cards that would be on the page together with this one (its time covers their day): the calm note */
const meetsOf = (card, all) => all.filter(x => x.key !== card.key && x.day > card.day && x.day <= card.until).map(x => ({ key: x.key, day: x.day, headline: x.headline }));

/* GET /v1/admin/bread/talk */
export async function adminTalk(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.talk', ctx.actor.email, 60, 60);
  const s = await talkSettings(db);
  const url = new URL(ctx.request.url);
  const filter = ['today', 'deleted'].includes(url.searchParams.get('filter')) ? url.searchParams.get('filter') : 'all';
  const before = Number(url.searchParams.get('before')) || 0;
  const today = cairoDay();
  const all = await cardsOf(db, s, today);
  const ahead = all.filter(c => c.until >= today).slice(0, 8).map(c => ({
    key: c.key, occasion: c.id, day: c.day, headline: c.headline, stay: c.stay, own: c.own, until: c.until, shown: c.day <= today, meets: meetsOf(c, all)
  }));
  const where = filter === 'deleted' ? 'c.deleted_ms IS NOT NULL' : 'c.deleted_ms IS NULL';
  const startOfDay = Date.parse(today + 'T00:00:00+02:00') - 3600000;   // Cairo, a little wide around summer time
  const binds = [];
  let sql = `SELECT c.id, c.key, c.participant_id, c.shown_name, c.state, c.text, c.created_ms, c.deleted_ms, c.deleted_by, c.deleted_why,
      p.name AS full_name, p.avatar_key, p.avatar_version FROM bread_talk_comments c LEFT JOIN participants p ON p.id = c.participant_id WHERE ${where}`;
  if (filter === 'today') { sql += ' AND c.created_ms >= ?'; binds.push(startOfDay); }
  if (before) { sql += ' AND c.created_ms < ?'; binds.push(before); }
  sql += ' ORDER BY c.created_ms DESC LIMIT 51';
  const [rows, posts] = await retry(() => db.batch([
    db.prepare(sql).bind(...binds),
    db.prepare('SELECT key, occasion_id, day, stay_days, shown_until, r_like, r_love, r_care, r_pray, r_sad, comments, locked_ms, cleared_ms FROM bread_talk_posts ORDER BY day DESC LIMIT 40')
  ]));
  const headline = new Map(all.map(c => [c.key, c.headline]));
  const occ = new Map((await publishedOccasions(db)).map(o => [o.id, o]));
  const titleOf = r => headline.get(r.key) || String((occ.get(r.occasion_id) || {}).headline || r.occasion_id).replace(/^النهارده /, '');
  if (!before) await retry(() => act(ctx, 'bread.talk.view', 'talk', 'فتح تعليقات المناسبات').run());
  return {
    settings: { on: s.talk, stay: s.stay, accountsOnly: s.accountsOnly },
    today,
    ahead,
    posts: posts.results.map(r => ({
      key: r.key, occasion: r.occasion_id, day: r.day, headline: titleOf(r), until: r.shown_until, over: r.shown_until < today,
      locked: !!r.locked_ms, cleared: !!r.cleared_ms, counts: countsOf(r), comments: r.comments
    })),
    comments: rows.results.slice(0, 50).map(r => ({
      id: r.id, key: r.key, name: r.full_name || r.shown_name, shown: r.shown_name, guest: r.state === 'guest', text: r.text, at: r.created_ms,
      ...(r.avatar_key && !r.deleted_ms ? { face: r.avatar_version } : {}),
      ...(r.deleted_ms ? { deleted: { at: r.deleted_ms, by: r.deleted_by, why: r.deleted_why || '' } } : {})
    })),
    more: rows.results.length > 50
  };
}

/* POST /v1/admin/bread/talk/delete { id, why } */
export async function adminTalkDelete(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.talk.write', ctx.actor.email, 60, 60);
  const b = ctx.body || {};
  if (!COMMENT_ID.test(String(b.id || ''))) throw bad('الطلب مش مفهوم.');
  const why = WHY.includes(b.why) ? b.why : 'unsuitable';
  const row = await retry(() => db.prepare('SELECT key, shown_name FROM bread_talk_comments WHERE id = ? AND deleted_ms IS NULL').bind(b.id).first());
  if (!row) throw new ApiError('not_found', 'bread talk', { message: 'التعليق ده اتمسح خلاص.' });
  const now = Date.now();
  await retry(() => db.batch([
    db.prepare("UPDATE bread_talk_comments SET text = '', deleted_ms = ?, deleted_by = ?, deleted_why = ? WHERE id = ? AND deleted_ms IS NULL").bind(now, ctx.actor.email, why, b.id),
    db.prepare('UPDATE bread_talk_posts SET comments = MAX(0, comments - 1) WHERE key = ? AND changes() = 1').bind(row.key),
    act(ctx, 'bread.talk.delete', row.key, 'مسح تعليق ' + row.shown_name + ' (' + why + ')')
  ]));
  return { deleted: b.id };
}

/* POST /v1/admin/bread/talk/clear { key } — only once the card is no longer shown */
export async function adminTalkClear(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.talk.write', ctx.actor.email, 30, 60);
  const key = String((ctx.body || {}).key || '');
  if (!KEY.test(key)) throw bad('الطلب مش مفهوم.');
  const row = await retry(() => db.prepare('SELECT shown_until FROM bread_talk_posts WHERE key = ?').bind(key).first());
  if (!row) throw new ApiError('not_found', 'bread talk', { message: 'مفيش تعليقات على المناسبة دي.' });
  if (row.shown_until >= cairoDay()) throw new ApiError('closed', 'bread talk shown', { message: 'المناسبة لسه ظاهرة. تقدر تمسحهم كلهم بعد ما تخلص.' });
  const now = Date.now();
  const r = await retry(() => db.batch([
    db.prepare("UPDATE bread_talk_comments SET text = '', deleted_ms = ?, deleted_by = ?, deleted_why = 'cleared' WHERE key = ? AND deleted_ms IS NULL").bind(now, ctx.actor.email, key),
    db.prepare('UPDATE bread_talk_posts SET comments = 0, cleared_ms = ?, cleared_by = ? WHERE key = ?').bind(now, ctx.actor.email, key)
  ]));
  const n = r[0].meta.changes || 0;
  await retry(() => act(ctx, 'bread.talk.clear', key, 'مسح كل التعليقات على المناسبة (' + n + ')').run());
  return { key, cleared: n };
}

/* POST /v1/admin/bread/talk/lock { key, locked } — a card shown now */
export async function adminTalkLock(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.talk.write', ctx.actor.email, 30, 60);
  const b = ctx.body || {};
  if (!KEY.test(String(b.key || '')) || typeof b.locked !== 'boolean') throw bad('الطلب مش مفهوم.');
  const s = await talkSettings(db);
  const card = (await shownToday(db, s)).find(c => c.key === b.key);
  if (!card) throw new ApiError('closed', 'bread talk', { message: 'المناسبة دي مش ظاهرة دلوقتي.' });
  const now = Date.now();
  await retry(() => db.batch([
    postStmt(db, card, s, now),
    db.prepare('UPDATE bread_talk_posts SET locked_ms = ?, locked_by = ? WHERE key = ?').bind(b.locked ? now : null, b.locked ? ctx.actor.email : null, b.key),
    act(ctx, 'bread.talk.lock', b.key, b.locked ? 'قفل التعليقات على المناسبة' : 'فتح التعليقات على المناسبة')
  ]));
  return { key: b.key, locked: b.locked };
}

/* POST /v1/admin/bread/talk/stay { key, days } → { key, stay, until, meets } (a card shown now or ahead) */
export async function adminTalkStay(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.talk.write', ctx.actor.email, 60, 60);
  const b = ctx.body || {};
  if (!KEY.test(String(b.key || '')) || !STAYS.includes(b.days)) throw bad('اختار المدة.');
  const s = await talkSettings(db);
  const today = cairoDay();
  const all = await cardsOf(db, s, today);
  const card = all.find(c => c.key === b.key && c.until >= today);
  if (!card) throw new ApiError('closed', 'bread talk', { message: 'المناسبة دي خلصت.' });
  const now = Date.now();
  const until = dayAdd(card.day, b.days);
  await retry(() => db.batch([
    postStmt(db, card, s, now),
    db.prepare('UPDATE bread_talk_posts SET stay_days = ?, shown_until = ? WHERE key = ?').bind(b.days, until, card.key),
    act(ctx, 'bread.talk.stay', card.key, 'مدة ظهور «' + card.headline + '»: ' + b.days + ' يوم بعدها')
  ]));
  const next = { ...card, stay: b.days, until };
  return { key: card.key, stay: b.days, until, meets: meetsOf(next, all) };
}

/* the settings' default stay changed: the cards that follow it move their last day (talk settings, admin.js) */
export const defaultStayStmt = (db, days) => db.prepare("UPDATE bread_talk_posts SET shown_until = date(day, '+' || ? || ' days') WHERE stay_days IS NULL").bind(days);
