/*
 * «الأعياد» (docs/GREETINGS.md, owner 2026-12-25): a greeting on every big feast, by itself, and a message the admin
 * writes and sends at once. To every phone with the site's notifications on, and to the site's bell.
 *
 * - The feasts and their first words: greet/feasts.js. What the admin changed: greet_rules. What went out: greet_notes.
 * - The minute cron (greetTick) asks D1 only on a feast's day. The row greet:<feast>:<day> is claimed before the send and
 *   the send has its own key, so a greeting goes once.
 * - GREET_NOTIFY = '1' opens the automatic greetings (the Primary Admin's). A message by hand does not need it. Both need
 *   PUSH_SENDER = 'worker' and the FCM key. Nothing here depends on «خبزنا اليومي».
 *
 * - Email (owner 2026-12-31): off unless the admin chooses it, per feast (greet_rules.email) and per message. One
 *   member_outbox row per member with a confirmed address (notify/member.js), each email in the member's own name.
 *
 * Public:  GET  /v1/greet/recent                      the greetings of the last 3 days (the site's bell)
 * Admin:   GET  /v1/admin/greet                       the switch, the coming feasts, what was sent
 *          POST /v1/admin/greet { on }                the main switch
 *          POST /v1/admin/greet/feast { feast, on?, title?, body?, time?, email? } | { feast, reset: true }
 *          POST /v1/admin/greet/test { title, body, email? }  to the admin's own devices (and address)
 *          POST /v1/admin/greet/preview { title, body, words, own }  the email as it will arrive, sent to nobody
 *          (words: the email's other lines; {الاسم} in any text is the reader's name, taken out of a notification)
 *          POST /v1/admin/greet/send { key, title, body, site?, email? }  a message by hand, to everyone, now
 *          (site: the notification and the bell, on unless false; email; at least one of the two.
 *          to: [member ids] = these only: in their own bell (member_messages), never a push or the public bell)
 *          GET  /v1/admin/greet/people                who can be chosen: { id, name, first, kind, mail } (participants.view too)
 */
import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { logLine } from '../lib/log.js';
import { limit } from '../lib/ratelimit.js';
import { activityStmt } from '../lib/activity.js';
import { greetMailStmt, greetMailCount, greetMailIds, memberMailReady } from '../notify/member.js';
import { greetEmail, mailWords, cleanWords, wordsOf, fillName } from '../notify/templates.js';
import { sendMail, gmailConfigured } from '../notify/gmail.js';
import { memberKick } from '../notify/tick.js';
import { firstName, eligibility, rulesFrom } from '../account/model.js';
import { heldScope } from '../lib/perms.js';
import { randomId } from '../lib/hash.js';
import { startSend } from '../push/send.js';
import { serviceAccount, model } from '../push/fcm.js';
import { cairoDay, dayAdd } from '../bread/model.js';
import { settingStmt } from '../bread/store.js';
import { toCoptic, MONTHS } from '../bread/coptic.js';
import { FEASTS, DEFAULT_TIME, feastById, feastsOn, nextDay, notKept } from './feasts.js';

export const TITLE_MAX = 60;
export const BODY_MAX = 200;
export const OWN_PER_DAY = 5;
const CHOSEN_MAX = 500;
const OWN_GAP_MS = 60 * 1000;
const LATE_MIN = 60;                     // a greeting this late (the switch opened late, the cron down) is not sent
const STUCK_MS = 3 * 60 * 1000;          // a claim whose send never finished is taken again
const TTL = 12 * 3600;                   // a phone that was off gets the greeting the same day only
const RECENT_DAYS = 3;
const MAX_DEVICES = 5000;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const KEY = /^[a-z0-9]{12,40}$/;
const bad = (message, hint) => new ApiError('invalid', 'greet', { message, ...(hint ? { hint } : {}) });
const minuteOf = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

async function readSettings(db) {
  const { results } = await retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('GREET_NOTIFY', 'PUSH_SENDER')").all());
  const s = Object.fromEntries(results.map(r => [r.key, r.value]));
  return { on: s.GREET_NOTIFY === '1', sender: s.PUSH_SENDER === 'worker' };
}

/* a feast as it will go: the admin's words over the first ones */
export function applied(f, r) {
  return {
    id: f.id, name: f.name, title: (r && r.title) || f.title, body: (r && r.body) || f.body, time: r && TIME.test(r.time || '') ? r.time : DEFAULT_TIME,
    on: r && r.is_on !== null && r.is_on !== undefined ? r.is_on === 1 : f.on, email: !!(r && r.email === 1), words: (r && r.words) || null, changed: !!(r && (r.title || r.body || r.time || r.words))
  };
}
export const greetModel = n => model({ kind: 'public', id: n.id, title: fillName(n.title, ''), body: fillName(n.body, ''), url: '/#notifications', tag: n.id.replace(/:/g, '-').slice(0, 80), group: 'greet' });

/*
 * Claims the row, then sends. → null (already sent, or being sent) | { targets }
 * A failed send is written on its row, and thrown for a message by hand (the admin sees it).
 */
async function deliver(env, n, now, doFetch) {
  const db = env.DB;
  const message = greetModel(n);
  if (!message) return null;
  const claimed = await retry(() => db.prepare(`INSERT INTO greet_notes (id, kind, feast, day, title, body, status, by, claimed_ms, email, words, site) VALUES (?, ?, ?, ?, ?, ?, 'sending', ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET claimed_ms = excluded.claimed_ms WHERE greet_notes.status = 'sending' AND greet_notes.claimed_ms < ?`)
    .bind(n.id, n.kind, n.feast || null, n.day, n.title, n.body, n.by || null, now, n.email ? 1 : 0, n.words || null, n.site === false ? 0 : 1, now - STUCK_MS).run());
  if (!claimed.meta.changes) return null;
  try {
    const { results } = n.site === false ? { results: [] } : await retry(() => db.prepare("SELECT id FROM push_devices WHERE audience = 'public' LIMIT ?").bind(MAX_DEVICES).all());
    let r = { id: null, targets: 0 };
    if (results.length) {
      r = await startSend(env, { audience: 'public', ref: n.id, sendKey: n.id.replace(/:/g, '-'), by: n.by || '', message, ttl: TTL, devices: results.map(d => d.id), now, doFetch });
      if (r.replay) r = { id: r.replay.id, targets: r.replay.targets };
    }
    // with no phone to reach it still shows in the site's bell
    const done = await retry(() => db.batch([
      ...(n.email ? [greetMailStmt(db, { noteId: n.id, own: n.kind === 'own', now })] : []),
      db.prepare("UPDATE greet_notes SET status = 'sent', targets = ?, send_id = ?, sent_ms = ?, mails = (SELECT COUNT(*) FROM member_outbox WHERE entity_type = 'greet' AND entity_id = ?) WHERE id = ? RETURNING mails").bind(r.targets, r.id || null, now, n.id, n.id)
    ]));
    const mails = done[done.length - 1].results[0].mails;
    logLine({ kind: 'push', job: 'greet', note: n.id, devices: r.targets, mails });
    return { targets: r.targets, ...(n.email ? { mails } : {}) };
  } catch (err) {
    await retry(() => db.batch([
      db.prepare("UPDATE greet_notes SET status = 'failed', why = ? WHERE id = ?").bind('الإرسال وقف في النص', n.id),
      // by itself, nobody is looking: the admins are told
      ...(n.by ? [] : [activityStmt(db, { at: now, actor: 'system', action: 'push', entityType: 'notifications', entityId: 'greet', entityTitle: n.title, summary: 'تهنئة العيد ما اتبعتش: ' + n.title, severity: 'important' })])
    ])).catch(() => {});
    throw err;
  }
}

/* to chosen members: each one's own bell and email, in their own name; nobody else sees it */
async function deliverTo(env, n, now) {
  const db = env.DB;
  const ids = JSON.stringify(n.to);
  const { results: who } = await retry(() => db.prepare("SELECT id, name FROM participants WHERE status = 'active' AND id IN (SELECT value FROM json_each(?))").bind(ids).all());
  if (!who.length) throw bad('مفيش حد من اللي اخترتهم حسابه شغال.');
  // one batch: all of it, or none of it
  const done = await retry(() => db.batch([
    db.prepare(`INSERT OR IGNORE INTO greet_notes (id, kind, day, title, body, status, by, claimed_ms, sent_ms, email, words, site, chosen) VALUES (?, 'own', ?, ?, ?, 'sent', ?, ?, ?, ?, ?, ?, ?)`)
      .bind(n.id, n.day, n.title, n.body, n.by, now, now, n.email ? 1 : 0, n.words || null, n.site ? 1 : 0, who.length),
    ...(n.site ? who.map(p => db.prepare('INSERT OR IGNORE INTO member_messages (id, participant_id, title, body, site, email, by, by_name, at_ms, idem_key) VALUES (?, ?, ?, ?, 1, 0, ?, ?, ?, ?)')
      .bind(randomId('msg-', 10), p.id, fillName(n.title, firstName(p.name)), fillName(n.body, firstName(p.name)), n.by, n.byName || null, now, n.id + ':' + p.id)) : []),
    ...(n.email ? [greetMailStmt(db, { noteId: n.id, own: true, ids: who.map(p => p.id), now })] : []),
    db.prepare("UPDATE greet_notes SET mails = (SELECT COUNT(*) FROM member_outbox WHERE entity_type = 'greet' AND entity_id = ?) WHERE id = ? RETURNING mails").bind(n.id, n.id)
  ]));
  logLine({ kind: 'greet', job: 'chosen', note: n.id, people: who.length, mails: done[done.length - 1].results[0].mails });
  return { targets: 0, people: who.length, mails: done[done.length - 1].results[0].mails };
}

/* the minute cron's step → null (off, no feast today, not its minute) | [{ id, targets }] */
export async function greetTick(env, now = Date.now(), doFetch) {
  const wall = cairoText(now);
  const day = wall.slice(0, 10);
  const todays = feastsOn(day).filter(f => !notKept(f, day));
  if (!todays.length) return null;
  const db = env.DB;
  const s = await readSettings(db);
  if (!s.on || !s.sender || !serviceAccount(env)) return null;
  const minute = minuteOf(wall.slice(11, 16));
  const { results } = await retry(() => db.prepare('SELECT * FROM greet_rules').all());
  const rules = new Map(results.map(r => [r.feast, r]));
  const out = [];
  for (const f of todays) {
    const g = applied(f, rules.get(f.id));
    const at = minuteOf(g.time);
    if (!g.on || minute < at || minute > at + LATE_MIN) continue;
    const r = await deliver(env, { id: `greet:${f.id}:${day}`, kind: 'feast', feast: f.id, day, title: g.title, body: g.body, email: g.email, words: g.words }, now, doFetch);
    if (r) out.push({ id: f.id, ...r });
  }
  return out.length ? out : null;
}

/* ---------- public ---------- */
/* GET /v1/greet/recent → { notes: [{ id, title, body, stamp }] } (the bell; the full words) */
export async function greetRecent(ctx) {
  const { results } = await retry(() => ctx.env.DB.prepare("SELECT id, title, body, sent_ms FROM greet_notes WHERE day >= ? AND status = 'sent' AND site = 1 AND chosen IS NULL ORDER BY sent_ms DESC LIMIT 8")
    .bind(dayAdd(cairoDay(), -(RECENT_DAYS - 1))).all());
  return { notes: results.map(r => ({ id: r.id.replace(/:/g, '-'), title: fillName(r.title, ''), body: fillName(r.body, ''), stamp: cairoText(r.sent_ms).slice(0, 16).replace(' ', 'T') })), __cache: 'public, max-age=30' };
}

/* ---------- admin ---------- */
const act = (ctx, action, summary, extra = {}) => activityStmt(ctx.env.DB, {
  actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'notifications', entityId: 'greet', entityTitle: '', summary, ...extra
});
const copticText = day => { const c = toCoptic(day); return c.d + ' ' + MONTHS[c.m - 1]; };
const clean = (value, max, what) => {
  const t = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  if (!fillName(t, '')) throw bad(what + (t ? ' محتاج كلام جنب الاسم: الإشعار بيتبعت من غير اسم.' : ' فاضي.'));
  if (t.length > max) throw bad(what + ' طويل: أقصى حاجة ' + max + ' حرف.');
  return t;
};

async function view(ctx) {
  const db = ctx.env.DB;
  const now = Date.now();
  const wall = cairoText(now);
  const today = wall.slice(0, 10);
  const minute = minuteOf(wall.slice(11, 16));
  const [s, rules, devices, sent, members, mailOn, mailed] = await Promise.all([
    readSettings(db),
    retry(() => db.prepare('SELECT * FROM greet_rules').all()),
    retry(() => db.prepare("SELECT COUNT(*) AS n FROM push_devices WHERE audience = 'public'").first('n')),
    retry(() => db.prepare("SELECT id, kind, feast, day, title, body, status, why, targets, by, sent_ms, claimed_ms, email, mails, site, chosen, (SELECT COUNT(*) FROM member_messages m WHERE m.idem_key >= greet_notes.id || ':' AND m.idem_key < greet_notes.id || ';' AND m.seen_ms IS NOT NULL) AS seen FROM greet_notes ORDER BY claimed_ms DESC LIMIT 30").all()),
    greetMailCount(db),
    memberMailReady(ctx.env),
    retry(() => db.prepare("SELECT entity_id AS id, SUM(status = 'sent') AS sent, SUM(status IN ('queued', 'sending', 'failed', 'deferred')) AS waiting FROM member_outbox WHERE entity_type = 'greet' GROUP BY entity_id").all())
  ]);
  const mailOf = new Map(mailed.results.map(r => [r.id, r]));
  const byFeast = new Map(rules.results.map(r => [r.feast, r]));
  const done = new Map(sent.results.filter(n => n.kind === 'feast').map(n => [n.feast + ':' + n.day, n]));
  const feasts = FEASTS.map(f => {
    const g = applied(f, byFeast.get(f.id));
    let day = nextDay(f, today);
    let n = done.get(f.id + ':' + day);
    // today's, already gone or its time over: the next one is a year away
    let missed = false;
    if (day === today && ((n && n.status !== 'sending') || (!n && minute > minuteOf(g.time) + LATE_MIN))) { missed = !n && g.on; day = nextDay(f, dayAdd(today, 1)); n = null; }
    return { ...g, words: wordsOf(g.words, 'feast'), day, coptic: copticText(day), notKept: notKept(f, day), missedToday: missed, first: { title: f.title, body: f.body, time: DEFAULT_TIME } };
  }).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return {
    on: s.on, sender: s.sender && !!serviceAccount(ctx.env), today, devices: devices || 0, mail: { on: mailOn, members, words: { feast: mailWords('feast'), own: mailWords('own') } }, feasts,
    sent: sent.results.map(n => ({ id: n.id, kind: n.kind, name: n.feast ? (feastById(n.feast) || {}).name || '' : '', title: n.title, body: n.body, status: n.status, why: n.why, targets: n.targets, site: n.site === 1, chosen: n.chosen, seen: n.seen, mail: n.email ? { all: n.mails, sent: (mailOf.get(n.id) || {}).sent ?? null, waiting: (mailOf.get(n.id) || {}).waiting || 0 } : null, byHand: n.kind === 'own', by: n.by || '', at: cairoText(n.sent_ms || n.claimed_ms).slice(0, 16) })),
    limits: { title: TITLE_MAX, body: BODY_MAX, perDay: OWN_PER_DAY, today: sent.results.filter(n => n.kind === 'own' && n.chosen === null && n.day === today && n.status !== 'failed').length }
  };
}

/* GET /v1/admin/greet */
export async function adminGreet(ctx) {
  await limit(ctx, 'greet', ctx.actor.email, 60, 60);
  return view(ctx);
}

/* GET /v1/admin/greet/people: the active accounts, by kind; names need the accounts' own permission too */
const mayName = async ctx => { if ((await heldScope(ctx, 'participants.view')) === '') throw new ApiError('denied', 'participants.view', { perm: 'participants.view' }); };
export async function adminGreetPeople(ctx) {
  await limit(ctx, 'greet.people', ctx.actor.email, 60, 60);
  await mayName(ctx);
  const db = ctx.env.DB;
  const [people, settings, mailed] = await Promise.all([
    retry(() => db.prepare("SELECT id, name, status, birth_date, eligibility_override, is_servant, email, email_verified_at FROM participants WHERE status = 'active' ORDER BY name").all()),
    retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('age_min', 'age_max', 'age_warn_days')").all()),
    greetMailIds(db)
  ]);
  const rules = rulesFrom(Object.fromEntries(settings.results.map(r => [r.key, r.value])));
  return { people: people.results.map(p => ({ id: p.id, name: p.name, first: firstName(p.name), kind: p.is_servant ? 'servant' : eligibility(p, rules).state, mail: mailed.has(p.id) ? 'ok' : p.email && p.email_verified_at ? 'off' : 'none' })) };
}

/* POST /v1/admin/greet { on } */
export async function adminGreetSave(ctx) {
  const on = (ctx.body || {}).on;
  if (typeof on !== 'boolean') throw bad('الطلب مش مفهوم.');
  if (ctx.env.ENVIRONMENT !== 'staging' && ctx.env.ENVIRONMENT !== 'test' && ctx.actor.role !== 'primary') throw new ApiError('denied', 'primary only', { perm: 'primary' });
  await retry(() => ctx.env.DB.batch([
    settingStmt(ctx.env.DB, 'GREET_NOTIFY', on ? '1' : '0', ctx.actor.email, Date.now()),
    act(ctx, 'greet.settings', on ? 'فتح تهاني الأعياد التلقائية' : 'قفل تهاني الأعياد التلقائية')
  ]));
  return view(ctx);
}

/* POST /v1/admin/greet/feast */
export async function adminGreetFeast(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const f = feastById(String(b.feast || ''));
  if (!f) throw bad('العيد ده مش موجود.');
  const cur = await retry(() => db.prepare('SELECT * FROM greet_rules WHERE feast = ?').bind(f.id).first()) || {};
  const next = { title: cur.title || null, body: cur.body || null, time: cur.time || null, is_on: cur.is_on ?? null, email: cur.email ?? null, words: cur.words || null };
  const changed = [];
  if (b.reset === true) { next.title = next.body = next.time = next.words = null; changed.push('رجّع الكلام الأصلي'); }
  if (b.title !== undefined) { const t = clean(b.title, TITLE_MAX, 'العنوان'); next.title = t === f.title ? null : t; changed.push('العنوان'); }
  if (b.body !== undefined) { const t = clean(b.body, BODY_MAX, 'الكلام'); next.body = t === f.body ? null : t; changed.push('الكلام'); }
  if (b.time !== undefined) { if (!TIME.test(String(b.time))) throw bad('الميعاد مش مفهوم.'); next.time = b.time === DEFAULT_TIME ? null : b.time; changed.push('الميعاد'); }
  if (b.on !== undefined) { if (typeof b.on !== 'boolean') throw bad('الطلب مش مفهوم.'); next.is_on = b.on === f.on ? null : b.on ? 1 : 0; changed.push(b.on ? 'شغّل' : 'وقّف'); }
  if (b.email !== undefined) { if (typeof b.email !== 'boolean') throw bad('الطلب مش مفهوم.'); if (b.email !== (next.email === 1)) changed.push(b.email ? 'بالبريد كمان' : 'إشعار بس'); next.email = b.email ? 1 : null; }
  if (b.words !== undefined) { const t = cleanWords(b.words, 'feast'); if (t !== next.words) changed.push('كلام البريد'); next.words = t; }
  if (!changed.length) throw bad('مفيش تغيير.');
  await retry(() => db.batch([
    db.prepare(`INSERT INTO greet_rules (feast, title, body, time, is_on, email, words, by, at_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(feast) DO UPDATE SET title = excluded.title, body = excluded.body, time = excluded.time, is_on = excluded.is_on, email = excluded.email, words = excluded.words, by = excluded.by, at_ms = excluded.at_ms`)
      .bind(f.id, next.title, next.body, next.time, next.is_on, next.email, next.words, ctx.actor.email, Date.now()),
    act(ctx, 'greet.feast', 'تهنئة ' + f.name + ': ' + changed.join('، '))
  ]));
  return view(ctx);
}

/* the email as it arrives, with the admin's own name in it; nothing is sent or kept */
export async function adminGreetPreview(ctx) {
  await limit(ctx, 'greet.preview', ctx.actor.email, 120, 60);
  const b = ctx.body || {};
  const own = b.own === true;
  const m = greetEmail({ name: firstName(ctx.actor.name || ''), words: cleanWords(b.words, own ? 'own' : 'feast'), title: String(b.title || '').slice(0, TITLE_MAX) || 'العنوان', body: String(b.body || '').slice(0, BODY_MAX) || 'الكلام بيظهر هنا', own, prefs: true });
  return { subject: m.subject, html: m.html };
}

/* POST /v1/admin/greet/test { title, body, site?, email? } → { devices, mailed } */
export async function adminGreetTest(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const title = clean(b.title, TITLE_MAX, 'العنوان');
  const body = clean(b.body, BODY_MAX, 'الكلام');
  await limit(ctx, 'greet.test', ctx.actor.email, 10, 600);
  const site = b.site !== false;
  if (site && !serviceAccount(ctx.env)) throw new ApiError('disabled', 'push', { message: 'إشعارات الموبايل لسه مش متظبطة.' });
  const { results } = !site ? { results: [] } : await retry(() => db.prepare("SELECT id FROM push_devices WHERE audience = 'admin' AND email = ?").bind(ctx.actor.email).all());
  const mail = b.email === true && gmailConfigured(ctx.env);
  if (!site && !mail) throw bad('البريد مش شغال دلوقتي.');
  if (!results.length && !mail) throw bad('مفيش أجهزة متسجلة باسمك.', 'فعّل إشعارات الأدمن على جهازك من «إشعارات الموبايل» الأول.');
  if (mail) await sendMail(ctx.env, { to: ctx.actor.email, ...greetEmail({ name: firstName(ctx.actor.name || ''), words: cleanWords(b.words, b.own === false ? 'feast' : 'own'), own: b.own !== false, title, body, test: true }), now: Date.now() });
  if (results.length) await startSend(ctx.env, { audience: 'admin', ref: 'test:greet', by: ctx.actor.email, message: model({ kind: 'public', id: 'greet-test', title: '[تجربة] ' + fillName(title, ''), body: fillName(body, ''), url: '/#notifications', tag: 'greet-test', group: 'greet' }), ttl: 600, devices: results.map(r => r.id), now: Date.now(), doFetch: ctx.fetch });
  return { devices: results.length, mailed: mail };
}

/* POST /v1/admin/greet/send { key, title, body, site?, email? }: the key comes from the open form, so a second press sends nothing more */
export async function adminGreetSend(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const key = String(b.key || '');
  if (!KEY.test(key)) throw bad('الطلب مش مفهوم.');
  const title = clean(b.title, TITLE_MAX, 'العنوان');
  const body = clean(b.body, BODY_MAX, 'الكلام');
  const email = b.email === true;
  const site = b.site !== false;
  if (!site && !email) throw bad('اختار توصل منين: الموقع أو البريد أو الاتنين.');
  if (email && !(await memberMailReady(ctx.env))) throw new ApiError('disabled', 'mail', { message: 'البريد مش شغال دلوقتي. ابعتها على الموقع بس، أو استنى شوية.' });
  let to = null;
  if (b.to !== undefined) {
    to = Array.isArray(b.to) ? [...new Set(b.to.map(String))] : [];
    if (!to.length || to.some(x => !/^p-[a-z0-9-]{1,40}$/.test(x))) throw bad('حدد هتوصل لمين الأول.');
    if (to.length > CHOSEN_MAX) throw bad('أقصى حاجة ' + CHOSEN_MAX + ' شخص في المرة. لو عايزها للكل اختار «الكل».');
    await mayName(ctx);
  }
  if (!site && !(await greetMailCount(ctx.env.DB, to))) throw bad('مفيش حد بريده متأكد علشان توصله.');
  const now = Date.now();
  const day = cairoDay(now);
  const id = 'greet:own:' + key;
  const s = await readSettings(db);
  if (site && !to && (!s.sender || !serviceAccount(ctx.env))) throw new ApiError('disabled', 'push', { message: 'إشعارات الموبايل لسه مش متظبطة.' });
  const same = () => retry(() => db.prepare('SELECT status, targets, mails, why, chosen FROM greet_notes WHERE id = ?').bind(id).first());
  const before = await same();
  if (to) await limit(ctx, 'greet.chosen', ctx.actor.email, 30, 600);
  // the day's limit guards everyone's notifications; chosen people get none
  if (!before && !to) {
    const last = await retry(() => db.prepare("SELECT COUNT(*) AS n, MAX(claimed_ms) AS at FROM greet_notes WHERE kind = 'own' AND day = ? AND status <> 'failed' AND chosen IS NULL").bind(day).first());
    if (last.n >= OWN_PER_DAY) throw bad('بعتّ ' + OWN_PER_DAY + ' رسايل النهارده، وده أقصى حاجة في اليوم.', 'علشان الناس متقفلش الإشعارات. كمّل بكرة.');
    if (last.at && now - last.at < OWN_GAP_MS) throw bad('لسه باعت رسالة من شوية.', 'استنى دقيقة وابعت تاني.');
  }
  const note = { id, kind: 'own', day, title, body, by: ctx.actor.email, byName: ctx.actor.name, site, email, words: email ? cleanWords(b.words, 'own') : null };
  const r = !to ? await deliver(ctx.env, note, now, ctx.fetch) : before ? null : await deliverTo(ctx.env, { ...note, to }, now);
  if (!r) {
    const row = await same();
    if (row && row.status === 'failed') throw bad('الإرسال ده وقف في النص.', 'حدّث الصفحة، واكتب الرسالة وابعتها من جديد.');
    return { ...(await view(ctx)), result: { targets: row ? row.targets : 0, mails: row ? row.mails : 0, ...(row && row.chosen ? { people: row.chosen } : {}), already: true } };
  }
  await retry(() => act(ctx, 'push', 'بعت رسالة ' + (to ? 'لـ' + r.people + ' شخص محددين' : 'للكل') + (email && site ? ' (إشعار وبريد): ' : email ? ' (بريد بس): ' : ': ') + title).run());
  // the emails start at once; the cron takes the rest
  if (r.mails) ctx.defer(memberKick(ctx.env));
  return { ...(await view(ctx)), result: { targets: r.targets, mails: r.mails || 0, ...(to ? { people: r.people } : {}), already: false } };
}
