/*
 * «وصلت لمين» (owner 2027-01-02, docs/GREETINGS.md): who each message reached, and the rest without bothering the others.
 *
 * - push_reached holds a row per device for a bell item and for «الأعياد» messages (runPart writes it). «خبزنا اليومي» and
 *   the one-person reminders are not kept.
 * - reachTick (the minute cron): a device never tried for a message that still holds gets it once by itself: the app
 *   installed today, notifications turned on today. Email the same way for a new account. settings.PUSH_CATCHUP = '0' stops it.
 * - A message holds: a feast on its own day; one by hand three days, or until its `until_day`; a bell item three days from
 *   its first send, while it is live on the site.
 * - Somebody whose other phone got it is not told again on the new one.
 * - A second send of the same message (the button, or the same words sent again) goes to those it did not reach only.
 *
 * Admin:   GET  /v1/admin/push/reach              the numbers, the last messages and who they reached
 *          POST /v1/admin/push/reach { on }       new subscribers get what still holds, by itself
 *          POST /v1/admin/push/reach/send { ref } the rest of one message
 */
import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { limit } from '../lib/ratelimit.js';
import { logLine } from '../lib/log.js';
import { activityStmt } from '../lib/activity.js';
import { randomId } from '../lib/hash.js';
import { serviceAccount } from './fcm.js';
import { startSend } from './send.js';
import { liveContent, itemState, itemTtl } from './screen.js';
import { wallNow } from './schedule.js';
import { cairoDay, dayAdd } from '../bread/model.js';
import { settingStmt } from '../bread/store.js';
import { activeCards } from '../account/admin.js';
import { firstName } from '../account/model.js';
import { greetMailStmt, greetMailIds, memberMailReady } from '../notify/member.js';
import { memberKick } from '../notify/tick.js';
import { fillName } from '../notify/templates.js';
import { greetModel } from '../greet/greet.js';

export const HOLD_DAYS = 3;
export const GROUPS = ['eligible', 'guest', 'servant'];
const MORE = 'more:';                    // a later send's ref: out of the bell's own daily cap (push/send.js counts refs with no ':')
const BUSY_MS = 10 * 60000;
const AGAIN_MS = 2 * 60000;              // a device tried a moment ago may still be on its way
const NEWEST = 3;                        // one who just joined hears the last three at most
const LIST = 15;
const DAY = 86400000;
const GREET_TTL = 12 * 3600;
const no = (message, hint, code = 'invalid') => new ApiError(code, 'push', { message, ...(hint ? { hint } : {}) });

/* ?1, ?2 … may stand more than once in a statement */
const q = (db, sql, ...args) => {
  const list = [];
  const text = sql.replace(/\?(\d)/g, (m, i) => { list.push(args[i - 1]); return '?'; });
  return db.prepare(text).bind(...list);
};

export const reachRef = ref => {
  const r = String(ref || '').startsWith(MORE) ? String(ref).slice(MORE.length) : String(ref || '');
  return !r.includes(':') || r.startsWith('greet:') ? r : null;
};
/* what one part's answers write. A device that got it once stays so */
export function reachStmts(db, send, devices, out, now) {
  const ref = send.audience === 'public' ? reachRef(send.ref) : null;
  if (!ref) return [];
  const of = (ids, ok) => {
    const set = new Set(ids);
    const list = devices.filter(d => set.has(d.id)).map(d => ({ i: d.id, p: d.platform }));
    return list.length ? [db.prepare(`INSERT INTO push_reached (ref, device_id, ok, platform, at_ms) SELECT ?, json_extract(value, '$.i'), ${ok}, json_extract(value, '$.p'), ? FROM json_each(?) WHERE true
      ON CONFLICT(ref, device_id) DO UPDATE SET ok = MAX(ok, excluded.ok), at_ms = excluded.at_ms`).bind(ref, now, JSON.stringify(list))] : [];
  };
  return [...of(out.ok, 1), ...of(out.failed, 0)];
}
/* a new token of the same phone keeps what the old one got */
export const reachMoveStmt = (db, from, to) => db.prepare('INSERT OR IGNORE INTO push_reached (ref, device_id, ok, platform, at_ms) SELECT ref, ?, ok, platform, at_ms FROM push_reached WHERE device_id = ?').bind(to, from);
export const reachSweepStmt = (db, now) => db.prepare('DELETE FROM push_reached WHERE at_ms < ?').bind(now - 60 * DAY);

/* ---------- who ---------- */

export const kindOf = card => (card.isServant ? 'servant' : card.eligibility.state);
export const groupsOf = text => String(text || '').split(',').filter(g => GROUPS.includes(g));
/* the members a message is for → null (everyone) | [{ id, name }] */
export async function membersOf(db, note) {
  if (note.groups) {
    const want = groupsOf(note.groups);
    return (await activeCards(db)).filter(p => want.includes(kindOf(p))).map(p => ({ id: p.id, name: p.name }));
  }
  if (note.chosen === null || note.chosen === undefined) return null;
  // chosen by name: who already has it, in their bell or by email
  return (await retry(() => q(db, `SELECT id, name FROM participants WHERE status = 'active' AND id IN (
    SELECT participant_id FROM member_messages WHERE idem_key >= ?1 || ':' AND idem_key < ?1 || ';'
    UNION SELECT participant_id FROM member_outbox WHERE entity_type = 'greet' AND entity_id = ?1)`, note.id).all())).results;
}
const MINE = " AND d.account_id IN (SELECT value FROM json_each(?2))";
const GOT = `EXISTS (SELECT 1 FROM push_reached r WHERE r.ref = ?1 AND r.device_id = d.id AND r.ok = 1)
  OR (d.account_id IS NOT NULL AND EXISTS (SELECT 1 FROM push_devices x JOIN push_reached r ON r.ref = ?1 AND r.device_id = x.id AND r.ok = 1 WHERE x.account_id = d.account_id))`;
const TRIED = 'EXISTS (SELECT 1 FROM push_reached r WHERE r.ref = ?1 AND r.device_id = d.id)';
const among = (ref, ids) => (ids ? [ref, JSON.stringify(ids)] : [ref]);
/* the devices it did not reach: fresh = never tried (they came after it) */
const leftStmt = (db, ref, ids) => q(db, `SELECT d.id, d.platform, NOT ${TRIED} AS fresh, (SELECT r.at_ms FROM push_reached r WHERE r.ref = ?1 AND r.device_id = d.id) AS tried_ms
  FROM push_devices d WHERE d.audience = 'public'${ids ? MINE : ''} AND NOT (${GOT})`, ...among(ref, ids));

/* ---------- the messages that still hold ---------- */

const noteHolds = (n, today) => (n.kind === 'feast' ? n.day === today : n.day >= dayAdd(today, 1 - HOLD_DAYS) && (!n.until_day || n.until_day >= today));
const noteUntil = n => (n.kind === 'feast' ? n.day : [dayAdd(n.day, HOLD_DAYS - 1), n.until_day].filter(Boolean).sort()[0]);

const bellSends = (db, since, max) => retry(() => db.prepare(`SELECT ref, MIN(started_ms) AS at, MAX(CASE WHEN status = 'sent' THEN message END) AS message, MAX(by) AS by, MAX(status = 'sending') AS going, MAX(status = 'sent') AS ok
  FROM push_sends WHERE audience = 'public' AND instr(ref, ':') = 0 AND started_ms >= ? GROUP BY ref ORDER BY at DESC LIMIT ?`).bind(since, max).all()).then(r => r.results);

export async function busy(db, ref, now) {
  return !!(await retry(() => db.prepare("SELECT 1 AS y FROM push_sends WHERE ref IN (?, ?) AND status = 'sending' AND started_ms > ?").bind(ref, MORE + ref, now - BUSY_MS).first('y')));
}

/* { ref, note?, message, ttl } that a send of the rest needs, or null when it no longer holds */
async function find(db, ref, now, content) {
  if (ref.startsWith('greet:')) {
    const note = await retry(() => db.prepare("SELECT * FROM greet_notes WHERE id = ? AND status = 'sent'").bind(ref).first());
    return note && noteHolds(note, cairoDay(now)) ? { ref, note, message: greetModel(note), ttl: GREET_TTL } : null;
  }
  const row = await retry(() => db.prepare("SELECT message FROM push_sends WHERE audience = 'public' AND ref = ? AND status = 'sent' ORDER BY started_ms LIMIT 1").bind(ref).first());
  const live = content === undefined ? await liveContent(db) : content;
  const item = row && live && live.notifications.find(n => n && n.id === ref);
  if (!item || itemState(live, item, wallNow(now)) !== 'live') return null;
  return { ref, message: JSON.parse(row.message), ttl: itemTtl(item, now) };
}

/*
 * The rest of one message. fresh: only devices never tried (by itself); else also those a send failed for, and the
 * emails that did not go. → { phones, mails, people }
 */
export async function sendRest(env, m, { fresh = false, mail = true, by = '', now = Date.now(), doFetch } = {}) {
  const db = env.DB;
  const note = m.note || null;
  const who = note ? await membersOf(db, note) : null;
  const ids = who && who.map(p => p.id);
  const out = { phones: 0, mails: 0, people: 0 };

  // members: their own bell first, so the notification never opens on nothing
  if (note && who && note.site && note.groups) {
    const have = new Set((await retry(() => q(db, "SELECT participant_id AS id FROM member_messages WHERE idem_key >= ?1 || ':' AND idem_key < ?1 || ';'", note.id).all())).results.map(r => r.id));
    const late = who.filter(p => !have.has(p.id));
    if (late.length) await retry(() => db.batch(late.map(p => messageStmt(db, note, p, note.by || by, null, now))));
    out.people = late.length;
  }
  if ((!note || note.site) && serviceAccount(env)) {
    let left = (await retry(() => leftStmt(db, m.ref, ids).all())).results;
    left = left.filter(d => d.fresh || (!fresh && d.tried_ms < now - AGAIN_MS));
    if (left.length) {
      // claimed before the send: the next minute finds them tried
      await retry(() => reachClaim(db, m.ref, left, now).run());
      const r = await startSend(env, { audience: 'public', ref: MORE + m.ref, sendKey: randomId('more-'), by, message: m.message, ttl: m.ttl, devices: left.map(d => d.id), now, doFetch });
      out.phones = r.targets;
    }
  }
  if (note && note.email && mail && await memberMailReady(env)) {
    const r = await retry(() => db.batch([
      ...(fresh ? [] : [db.prepare("UPDATE member_outbox SET status = 'queued', attempts = 0, error = NULL, next_ms = ?, expires_ms = ? WHERE entity_type = 'greet' AND entity_id = ? AND status IN ('dead', 'expired')").bind(now, now + DAY, note.id)]),
      greetMailStmt(db, { noteId: note.id, own: note.kind === 'own', ids, now })
    ]));
    out.mails = r.reduce((n, x) => n + x.meta.changes, 0);
  }
  if (note && (out.mails || out.people)) {
    await retry(() => q(db, "UPDATE greet_notes SET mails = (SELECT COUNT(*) FROM member_outbox WHERE entity_type = 'greet' AND entity_id = ?1), chosen = CASE WHEN chosen IS NULL THEN NULL ELSE MAX(chosen, ?2) END WHERE id = ?1", note.id, ids ? ids.length : 0).run());
  }
  if (out.phones || out.mails || out.people) logLine({ kind: 'push', job: 'reach', ref: m.ref, fresh, ...out });
  return out;
}
const reachClaim = (db, ref, list, now) => db.prepare(`INSERT INTO push_reached (ref, device_id, ok, platform, at_ms) SELECT ?, json_extract(value, '$.i'), 0, json_extract(value, '$.p'), ? FROM json_each(?) WHERE true
  ON CONFLICT(ref, device_id) DO UPDATE SET at_ms = excluded.at_ms`).bind(ref, now, JSON.stringify(list.map(d => ({ i: d.id, p: d.platform }))));
/* one member's copy in their own bell, in their own name; the key makes a second one nothing */
export const messageStmt = (db, n, p, by, byName, now) => db.prepare('INSERT OR IGNORE INTO member_messages (id, participant_id, title, body, site, email, by, by_name, at_ms, idem_key) VALUES (?, ?, ?, ?, 1, 0, ?, ?, ?, ?)')
  .bind(randomId('msg-', 10), p.id, fillName(n.title, firstName(p.name)), fillName(n.body, firstName(p.name)), by || '', byName || null, now, n.id + ':' + p.id);

/* ---------- by itself ---------- */

/* the minute cron → null | [{ ref, phones, mails, people }] */
export async function reachTick(env, now = Date.now(), doFetch) {
  const db = env.DB;
  const today = cairoDay(now);
  const since = now - HOLD_DAYS * DAY;
  const [set, notes, bells] = (await retry(() => db.batch([
    db.prepare("SELECT key, value FROM settings WHERE key IN ('PUSH_CATCHUP', 'PUSH_SENDER')"),
    db.prepare("SELECT id, kind, day, until_day, sent_ms AS at FROM greet_notes WHERE day >= ? AND status = 'sent'").bind(dayAdd(today, 1 - HOLD_DAYS)),
    db.prepare("SELECT ref AS id, MIN(started_ms) AS at FROM push_sends WHERE started_ms >= ? AND audience = 'public' AND instr(ref, ':') = 0 AND status = 'sent' GROUP BY ref").bind(since)
  ]))).map(r => r.results);
  const s = Object.fromEntries(set.map(r => [r.key, r.value]));
  if (s.PUSH_CATCHUP === '0' || s.PUSH_SENDER !== 'worker' || !serviceAccount(env)) return null;
  const list = [...notes.filter(n => noteHolds(n, today)), ...bells].sort((a, b) => b.at - a.at).slice(0, NEWEST);
  if (!list.length) return null;
  const content = list.some(x => !x.id.startsWith('greet:')) ? await liveContent(db) : null;
  // new accounts every five minutes: the phones can't wait, an email can
  const mail = new Date(now).getUTCMinutes() % 5 === 0;
  const out = [];
  for (const x of list) {
    if (await busy(db, x.id, now)) continue;
    const m = await find(db, x.id, now, content);
    if (!m) continue;
    const r = await sendRest(env, m, { fresh: true, mail, now, doFetch });
    if (r.phones || r.mails || r.people) out.push({ ref: x.id, ...r });
  }
  return out.length ? out : null;
}

/* ---------- the panel ---------- */

const who = n => (n.groups ? groupsOf(n.groups) : n.chosen === null ? 'all' : 'chosen');

async function numbers(db, ref, note, mailIds, cards) {
  const members = note ? await membersOf(db, note) : null;
  const ids = members && members.map(p => p.id);
  const pushed = !note || note.site === 1;
  const none = db.prepare('SELECT 1 AS y WHERE 0');
  const [got, left, mails, seen, accounts, gone] = (await retry(() => db.batch([
    pushed ? db.prepare("SELECT platform, COUNT(*) AS n FROM push_reached WHERE ref = ? AND ok = 1 GROUP BY platform").bind(ref) : none,
    pushed ? leftStmt(db, ref, ids) : none,
    note && note.email ? db.prepare("SELECT participant_id AS id, status FROM member_outbox WHERE entity_type = 'greet' AND entity_id = ?").bind(ref) : none,
    members ? q(db, "SELECT participant_id AS id, seen_ms FROM member_messages WHERE idem_key >= ?1 || ':' AND idem_key < ?1 || ';'", ref) : none,
    db.prepare("SELECT DISTINCT d.account_id AS id FROM push_reached r JOIN push_devices d ON d.id = r.device_id WHERE r.ref = ? AND r.ok = 1 AND d.account_id IS NOT NULL").bind(ref),
    db.prepare('SELECT COALESCE(SUM(removed), 0) AS n, COALESCE(SUM(sent), 0) AS sent FROM push_sends WHERE ref IN (?, ?)').bind(ref, MORE + ref)
  ]))).map(r => r.results);
  const n = k => (got.find(g => g.platform === k) || { n: 0 }).n;
  const total = got.reduce((a, g) => a + g.n, 0);
  const sent = mails.filter(m => m.status === 'sent');
  const tried = new Set(mails.filter(m => !['dead', 'expired'].includes(m.status)).map(m => m.id));
  const within = ids && new Set(ids);
  // an account is reached by any of the ways it was sent
  const reached = new Set([...accounts.map(a => a.id), ...sent.map(m => m.id), ...seen.filter(x => x.seen_ms).map(x => x.id)]);
  return {
    // gone: subscriptions that no longer worked and were taken out. Before push_reached there is only the send's own count
    phones: pushed ? { got: total || gone[0].sent, known: total > 0 || !gone[0].sent, app: n('android') + n('ios'), web: n('web'), gone: gone[0].n, fresh: left.filter(d => d.fresh).length, failed: left.filter(d => !d.fresh).length } : null,
    mail: note && note.email ? { sent: sent.length, waiting: mails.filter(m => ['queued', 'sending', 'failed', 'deferred'].includes(m.status)).length, left: [...mailIds].filter(id => !tried.has(id) && (!within || within.has(id))).length } : null,
    accounts: { got: [...reached].filter(id => cards.has(id) && (!within || within.has(id))).length, all: within ? within.size : cards.size },
    bell: members && pushed ? { all: seen.length, seen: seen.filter(x => x.seen_ms).length } : null
  };
}

async function view(ctx) {
  const db = ctx.env.DB;
  const now = Date.now();
  const today = cairoDay(now);
  const [set, devices, notes, bells, people, mailIds, content, mailOn] = await Promise.all([
    retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('PUSH_CATCHUP', 'PUSH_SENDER')").all()),
    retry(() => db.prepare("SELECT platform, COUNT(*) AS n, SUM(created_ms >= ?) AS fresh, COUNT(DISTINCT account_id) AS accounts FROM push_devices WHERE audience = 'public' GROUP BY platform").bind(now - 7 * DAY).all()),
    retry(() => db.prepare("SELECT * FROM greet_notes ORDER BY claimed_ms DESC LIMIT ?").bind(LIST).all()),
    bellSends(db, now - 30 * DAY, LIST),
    activeCards(db), greetMailIds(db), liveContent(db), memberMailReady(ctx.env)
  ]);
  const s = Object.fromEntries(set.results.map(r => [r.key, r.value]));
  const d = k => devices.results.find(x => x.platform === k) || { n: 0, fresh: 0 };
  const cards = new Set(people.map(p => p.id));
  const all = [
    ...notes.results.map(n => ({ ref: n.id, note: n, at: n.sent_ms || n.claimed_ms })),
    ...bells.map(b => ({ ref: b.ref, bell: b, at: b.at }))
  ].sort((a, b) => b.at - a.at).slice(0, LIST);
  const items = await Promise.all(all.map(async x => {
    const n = x.note;
    const item = !n && content && content.notifications.find(i => i && i.id === x.ref);
    let msg = {};
    if (!n) { try { msg = JSON.parse(x.bell.message) || {}; } catch { msg = {}; } }
    const status = n ? n.status : x.bell.going ? 'sending' : x.bell.ok ? 'sent' : 'failed';
    const holds = status === 'sent' && (n ? noteHolds(n, today) : !!item && itemState(content, item, wallNow(now)) === 'live');
    return {
      ref: x.ref, kind: n ? n.kind : 'bell', title: n ? n.title : msg.title || (item && item.title) || '', body: n ? n.body : msg.body || '', status, by: (n ? n.by : x.bell.by) || '',
      at: cairoText(x.at).slice(0, 16), who: n ? who(n) : 'all', holds, until: n ? noteUntil(n) : item && item.expireAt ? String(item.expireAt).slice(0, 10) : '',
      // by itself: a bell item's first three days only
      auto: holds && (!!n || x.at > now - HOLD_DAYS * DAY), ...await numbers(db, x.ref, n, mailIds, cards)
    };
  }));
  const by = Object.fromEntries(GROUPS.map(g => [g, people.filter(p => kindOf(p) === g).length]));
  return {
    on: s.PUSH_CATCHUP !== '0', sender: s.PUSH_SENDER === 'worker' && !!serviceAccount(ctx.env), today,
    phones: { all: devices.results.reduce((a, x) => a + x.n, 0), app: d('android').n + d('ios').n, web: d('web').n, fresh: devices.results.reduce((a, x) => a + (x.fresh || 0), 0) },
    accounts: { all: people.length, ...by }, mail: { on: mailOn, n: mailIds.size }, items
  };
}

export async function adminReach(ctx) {
  await limit(ctx, 'push.reach', ctx.actor.email, 60, 60);
  return view(ctx);
}
export async function adminReachSave(ctx) {
  const on = (ctx.body || {}).on;
  if (typeof on !== 'boolean') throw no('الطلب مش مفهوم.');
  await retry(() => ctx.env.DB.batch([
    settingStmt(ctx.env.DB, 'PUSH_CATCHUP', on ? '1' : '0', ctx.actor.email, Date.now()),
    activityStmt(ctx.env.DB, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'greet.settings', entityType: 'notifications', entityId: 'reach', entityTitle: '', summary: on ? 'الرسايل بقت توصل للجداد لوحدها' : 'وقّف وصول الرسايل للجداد لوحدها' })
  ]));
  return view(ctx);
}
export async function adminReachSend(ctx) {
  const db = ctx.env.DB;
  const ref = String((ctx.body || {}).ref || '');
  if (!/^[\w:-]{1,90}$/.test(ref) || reachRef(ref) !== ref) throw no('الطلب مش مفهوم.');
  await limit(ctx, 'push.reach.send', ctx.actor.email, 10, 600);
  const now = Date.now();
  const m = await find(db, ref, now);
  if (!m) throw no('الرسالة دي ميعادها خلص.', 'اكتب رسالة جديدة لو لسه محتاجها.');
  if (await busy(db, ref, now)) throw no('الرسالة دي بتتبعت دلوقتي.', 'استنى دقيقة وحدّث الصفحة.', 'busy');
  const r = await sendRest(ctx.env, m, { by: ctx.actor.email, now, doFetch: ctx.fetch });
  if (r.phones || r.mails || r.people) {
    await retry(() => activityStmt(db, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'push', entityType: 'notifications', entityId: ref.slice(0, 80), entityTitle: m.message.title, summary: 'بعت للي ما وصلهمش: ' + m.message.title }).run());
    if (r.mails) ctx.defer(memberKick(ctx.env));
  }
  return { ...(await view(ctx)), result: r };
}
