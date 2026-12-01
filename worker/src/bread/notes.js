/*
 * «خبزنا اليومي» P6 — the automatic notifications «نحب نفكّرك» and «مناسبات كنيستنا» (docs/daily-bread/saints/P6-PLAN.md,
 * approved by the owner 2026-12-01; the occasions' default time 09:00). «خبزنا اليومي» itself stays bread/tick.js.
 *
 * - The day is PLANNED once (planDay): from the PUBLISHED files (occasions.json, feasts/<month>) and the admin's rules,
 *   one row per kind in bread_notes. The minute cron plans when the day changes (settings.bread_note_planned) and an
 *   admin change asks for it again (the setting emptied). Every year by itself: the days come from the published files.
 * - A note goes at its minute (notesTick, one step of the EXISTING minute cron; no cron of its own) through startSend:
 *   one push_sends row (ref 'note:<kind>:<day>', never counted by publicSend's cap) + queue messages of ≤ 45 devices.
 * - The gap (decision 9): «نحب نفكّرك» never goes on a verse day, so it never meets «خبزنا اليومي». An occasion on a
 *   verse day waits, on each device whose own bread time is too close, until the gap is over (bread_note_waits); if the
 *   default bread time itself is too close, the whole note moves (no row per device). Nothing is ever dropped.
 * - Nothing goes unless BREAD_NOTIFY = '1', BREAD_MODULE = '1', PUSH_SENDER = 'worker' and the FCM key is set; an
 *   occasion also needs BREAD_OCCASIONS = '1'. Off = the cron skips this step before asking D1 (scheduled.js).
 *
 * Public:  GET  /v1/bread/notes/recent                      the notes sent in the last 3 days (the site's bell)
 *          POST /v1/bread/notes/optout { token, kind?, on? } a device's two switches («إعداداتي»)
 * Admin:   GET  /v1/admin/bread/notify                      settings, «الإشعارات الجاية», what was sent
 *          POST /v1/admin/bread/notify { on?, occOn?, feastOn?, occTime?, feastTime?, gap? }
 *          POST /v1/admin/bread/notify/rule { occasion, time|null, off: null|'always'|'year' }
 *          POST /v1/admin/bread/notify/test { kind }        to the admin's own devices
 */

import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { logLine } from '../lib/log.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { activityStmt } from '../lib/activity.js';
import { startSend } from '../push/send.js';
import { serviceAccount, model } from '../push/fcm.js';
import { pushHash } from '../push/devices.js';
import { cairoDay, dayAdd } from './model.js';
import { toCoptic } from './coptic.js';
import { isOn, publishedOccasions } from './talk.js';
import { settingStmt } from './store.js';

export const KINDS = ['occ', 'feast'];
export const GAPS = [15, 30, 45, 60];
export const TTL = 6 * 3600;
export const RECENT_DAYS = 3;
const MAX_DEVICES = 5000;
const LATE_MIN = 30;                     // a note planned after its minute by more than this is not sent that day
const TOKEN = /^(?:[\w:-]{100,400}|[\w-]{22})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MEDIA = /^\/media\/[\w./-]{1,200}\.(?:webp|jpe?g|png)$/;
const NOTE_ID = /^note:(occ|feast):(\d{4}-\d{2}-\d{2})$/;
const OCC_ID = /^[a-z0-9]{1,48}$/;
const bad = message => new ApiError('invalid', 'bread notify', { message });

export const NOTE_KEYS = ['BREAD_NOTIFY', 'BREAD_MODULE', 'BREAD_OCCASIONS', 'BREAD_PUSH', 'PUSH_SENDER', 'bread_default_time',
  'bread_note_occ_on', 'bread_note_feast_on', 'bread_note_occ_time', 'bread_note_feast_time', 'bread_note_gap', 'bread_note_planned'];
const minuteOfTime = t => { const m = TIME.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const timeOfMinute = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

/* the settings as one object (from a settings row list or the minute's switches) */
export function noteSettings(s) {
  const breadTime = TIME.test(s.bread_default_time || '') ? s.bread_default_time : '08:00';
  const gap = Number(s.bread_note_gap);
  return {
    on: s.BREAD_NOTIFY === '1',
    module: s.BREAD_MODULE === '1',
    occasions: s.BREAD_OCCASIONS === '1',
    breadPush: s.BREAD_PUSH === '1',
    sender: s.PUSH_SENDER === 'worker',
    occOn: s.bread_note_occ_on !== '0',
    feastOn: s.bread_note_feast_on !== '0',
    breadTime,
    occTime: TIME.test(s.bread_note_occ_time || '') ? s.bread_note_occ_time : '09:00',
    // «نحب نفكّرك»: empty = the bread default (decision 7)
    feastTime: TIME.test(s.bread_note_feast_time || '') ? s.bread_note_feast_time : breadTime,
    feastOwn: TIME.test(s.bread_note_feast_time || ''),
    gap: GAPS.includes(gap) ? gap : 30,
    planned: s.bread_note_planned || ''
  };
}
async function readSettings(db) {
  const { results } = await retry(() => db.prepare(`SELECT key, value FROM settings WHERE key IN (${NOTE_KEYS.map(() => '?').join(',')})`).bind(...NOTE_KEYS).all());
  return noteSettings(Object.fromEntries(results.map(r => [r.key, r.value])));
}

/* ---------- the words (decisions 2–3) ---------- */
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
};
const sentence = s => String(s || '').split(/(?<=[.!؟])\s/)[0];
const noLead = s => String(s || '').replace(/^في مثل هذا اليوم،? (?:الموافق [^،]+، )?/, '');
const paragraphs = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const mediaOf = p => (typeof p === 'string' && MEDIA.test(p) ? p : null);

export function occMessage(o, more, day) {
  const lead = noLead(sentence(paragraphs(o.lead)[0] || ''));
  const body = [o.who, lead].filter(Boolean).join(' · ') + (more ? ' · ومعاها مناسبة تانية النهارده' : '');
  const pic = (Array.isArray(o.pictures) ? o.pictures : []).map(p => mediaOf(p && p.img)).find(Boolean) || null;
  return {
    title: clip(o.headline || o.who || 'مناسبات كنيستنا', 80), body: clip(body, 120),
    url: `/daily-bread/?s=church&o=${o.id}&y=${day.slice(0, 4)}&from=push`, image: pic
  };
}
export function feastMessage(f) {
  const p = paragraphs(f.word);
  const meaning = sentence(p[1] || '') || noLead(sentence(p[0] || ''));
  const body = 'النهارده تذكار ' + String(f.name || '').trim() + (f.kind ? ' (' + f.kind + ')' : '') + '.' + (meaning ? ' ' + meaning : '');
  return { title: 'نحب نفكّرك 🤍', body: clip(body, 120), url: '/daily-bread/?from=push', image: mediaOf(f.img) };
}
/* the push model of a note (fcm.js model): its own tag and group, so no kind ever replaces another (decision 5) */
export const noteModel = n => model({
  kind: 'public', id: n.id, title: n.title, body: n.body, url: n.url, image: n.image || undefined,
  // «نحب نفكّرك»: the saint's small copy (the media library keeps a 480 one beside each picture) as the icon
  icon: n.kind === 'feast' && n.image && /\.webp$/.test(n.image) ? n.image.replace(/\.webp$/, '-480.webp') : undefined,
  tag: n.kind + '-' + n.day.replace(/-/g, ''), group: n.kind
});

/* «نحب نفكّرك» never on a day an occasion stands for (the page's rule, assets/js/bread/occasions.js feastHidden) */
function hidden(f, list) {
  const hides = list.flatMap(o => (Array.isArray(o.hides) ? o.hides : []));
  return hides.some(([p, k, name]) => (f.person ? f.person === p && (!f.kind || f.kind === k) : !!name && f.name === name));
}

/*
 * One day's notes, pure: { occasions (published), feasts (that month's published list, or null), rules (Map),
 * verseDay, s (noteSettings) } → [{ id, kind, ref, minute, title, body, url, image, more, breadDay, status, why }].
 * status 'due' or 'skipped' (with why); the admin's list reads the same function.
 */
export function buildDay(day, { occasions, feasts, rules, verseDay, s }) {
  const out = [];
  const c = toCoptic(day);
  const todays = (occasions || []).filter(o => o && isOn(o, day, c));
  const breadDay = verseDay && s.breadPush;
  let feastMinute = null;
  // «نحب نفكّرك»: only a day with no verse, and a saint's day in the published month the occasions do not cover
  if (!verseDay && feasts) {
    const f = feasts.find(x => x && x.date === day && !hidden(x, todays));
    if (f) {
      const m = feastMessage(f);
      feastMinute = minuteOfTime(s.feastTime);
      out.push({ id: `note:feast:${day}`, kind: 'feast', ref: String(f.person || f.name || '').slice(0, 120), minute: feastMinute, ...m, more: 0, breadDay: 0,
        status: s.feastOn ? 'due' : 'skipped', why: s.feastOn ? null : 'النوع ده مقفول' });
      if (!s.feastOn) feastMinute = null;
    }
  }
  // «مناسبات كنيستنا»: one a day, the one the page leads with (decision 10)
  if (todays.length) {
    const o = todays[0];
    const rule = rules.get(o.id) || {};
    let minute = minuteOfTime(rule.time) ?? minuteOfTime(s.occTime);
    // the whole note moves when the default bread time or today's «نحب نفكّرك» is too close (bread first, always)
    for (let k = 0; k < 3; k++) {
      const near = [breadDay ? minuteOfTime(s.breadTime) : null, feastMinute].filter(x => x !== null && Math.abs(x - minute) < s.gap);
      if (!near.length) break;
      minute = Math.max(...near) + s.gap;
    }
    minute = Math.min(minute, 23 * 60 + 59);
    const stopped = rule.off === 'always' || rule.off === day.slice(0, 4);
    const why = !s.occOn ? 'النوع ده مقفول' : stopped ? (rule.off === 'always' ? 'موقوف على طول' : 'موقوف السنة دي') : !s.occasions ? '«مناسبات كنيستنا» مقفولة على الموقع' : null;
    out.push({ id: `note:occ:${day}`, kind: 'occ', ref: o.id, minute, ...occMessage(o, todays.length - 1, day), more: todays.length - 1, breadDay: breadDay ? 1 : 0,
      status: why ? 'skipped' : 'due', why, own: !!rule.time });
  }
  return out;
}

/* ---------- reading the published files ---------- */
let FEASTS = { key: '', hash: '', list: null };
async function feastsOf(db, month) {
  const row = await retry(() => db.prepare("SELECT body, hash FROM published_revisions WHERE kind = 'bread' AND key = ? AND live = 1").bind('feasts/' + month).first());
  if (!row) return null;
  if (FEASTS.key !== month || FEASTS.hash !== row.hash) {
    let list = [];
    try { const f = JSON.parse(row.body); list = Array.isArray(f.feasts) ? f.feasts : []; } catch { list = []; }
    FEASTS = { key: month, hash: row.hash, list };
  }
  return FEASTS.list;
}
const rulesOf = rows => new Map(rows.map(r => [r.occasion_id, { time: r.time, off: r.off }]));
const programSql = "SELECT id FROM bread_programs WHERE status IN ('scheduled', 'stopped') AND starts_on <= ? AND ends_on >= ? AND purged_ms IS NULL LIMIT 1";

/* plan today (again): the rows not sent yet are replaced; a minute long past is skipped (turned on late in the day) */
export async function planDay(env, now = Date.now(), s = null) {
  const db = env.DB;
  s ||= await readSettings(db);
  const wall = cairoText(now);
  const day = wall.slice(0, 10);
  const nowMin = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const [occasions, feasts, ruleRows, prog] = await Promise.all([
    publishedOccasions(db), feastsOf(db, day.slice(0, 7)),
    retry(() => db.prepare('SELECT occasion_id, time, off FROM bread_note_rules').all()),
    retry(() => db.prepare(programSql).bind(day, day).first())
  ]);
  const notes = buildDay(day, { occasions, feasts, rules: rulesOf(ruleRows.results), verseDay: !!prog, s });
  const stmts = [db.prepare("DELETE FROM bread_notes WHERE day = ? AND status IN ('due', 'skipped')").bind(day)];
  for (const n of notes) {
    const late = n.status === 'due' && n.minute < nowMin - LATE_MIN;
    stmts.push(db.prepare(`INSERT OR IGNORE INTO bread_notes (id, day, kind, ref, minute, title, body, url, image, more, bread_day, status, why, planned_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(n.id, day, n.kind, n.ref, n.minute, n.title, n.body, n.url, n.image, n.more, n.breadDay, late ? 'skipped' : n.status, late ? 'الميعاد فات قبل ما الإشعارات تتفتح' : n.why, now));
  }
  stmts.push(settingStmt(db, 'bread_note_planned', day, 'worker', now));
  await retry(() => db.batch(stmts));
  logLine({ kind: 'cron', job: 'bread.notes.plan', day, notes: notes.length });
  return notes;
}

/* ---------- sending ---------- */
/* a device's own minute for a note at `minute`: after every bread time of its own closer than the gap */
export function waitMinute(minute, slots, gap) {
  let t = minute;
  for (let k = 0; k < 4; k++) {
    const near = slots.filter(x => Math.abs(x - t) < gap);
    if (!near.length) break;
    t = Math.max(...near) + gap;
  }
  return Math.min(t, 23 * 60 + 59);
}

async function sendNote(env, n, now, doFetch, s) {
  const db = env.DB;
  const [devs, near] = await retry(() => db.batch([
    db.prepare(`SELECT d.id FROM push_devices d WHERE d.audience = 'public'
      AND NOT EXISTS (SELECT 1 FROM bread_note_optout o WHERE o.device_id = d.id AND o.kind = ?) LIMIT ?`).bind(n.kind, MAX_DEVICES),
    n.bread_day
      ? db.prepare('SELECT device_id, minute FROM bread_slots WHERE device_id IN (SELECT device_id FROM bread_slots WHERE minute > ? AND minute < ?)').bind(n.minute - s.gap, n.minute + s.gap)
      : db.prepare('SELECT NULL AS device_id, NULL AS minute WHERE 0')
  ]));
  const slots = new Map();
  for (const r of near.results) (slots.get(r.device_id) || slots.set(r.device_id, []).get(r.device_id)).push(r.minute);
  const later = new Map();
  for (const [id, list] of slots) { const t = waitMinute(n.minute, list, s.gap); if (t > n.minute) later.set(id, t); }
  const all = devs.results.map(r => r.id);
  const devices = all.filter(id => !later.has(id));
  const waiting = all.filter(id => later.has(id));
  const message = noteModel(n);
  const claimed = await retry(() => db.prepare("UPDATE bread_notes SET status = 'sending' WHERE id = ? AND status = 'due'").bind(n.id).run());
  if (!claimed.meta.changes) return null;
  let r = { id: null, targets: 0 };
  if (devices.length) r = await startSend(env, { audience: 'public', ref: n.id, sendKey: n.id.replace(/:/g, '-'), message, ttl: TTL, devices, now, doFetch });
  await retry(() => db.batch([
    db.prepare("UPDATE bread_notes SET status = ?, why = ?, targets = ?, waits = ?, send_id = ?, sent_ms = ? WHERE id = ?")
      .bind(all.length ? 'sent' : 'skipped', all.length ? null : 'مفيش أجهزة', devices.length, waiting.length, r.id || null, now, n.id),
    ...waiting.map(id => db.prepare('INSERT OR IGNORE INTO bread_note_waits (note_id, device_id, minute) VALUES (?, ?, ?)').bind(n.id, id, later.get(id)))
  ]));
  logLine({ kind: 'cron', job: 'bread.notes.send', note: n.id, devices: devices.length, waits: waiting.length });
  return { note: n.id, devices: devices.length, waits: waiting.length };
}

/*
 * The minute cron's step. `sw`: the minute's switches (scheduled.js minuteSwitches; null = read them here).
 * → null (off / nothing due) | { planned?, sent: [...] }
 */
export async function notesTick(env, now = Date.now(), sw = null, doFetch) {
  const db = env.DB;
  const s = sw ? noteSettings(sw) : await readSettings(db);
  if (!s.on || !s.module || !s.sender || !serviceAccount(env)) return null;
  const wall = cairoText(now);
  const day = wall.slice(0, 10);
  const minute = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const out = { sent: [] };
  // the switches in `sw` lack the kinds' own settings: a plan always reads them itself
  if (s.planned !== day) { await planDay(env, now); out.planned = day; }
  const [due, waits] = await retry(() => db.batch([
    db.prepare("SELECT * FROM bread_notes WHERE day = ? AND status = 'due' AND minute <= ? ORDER BY minute").bind(day, minute),
    db.prepare(`SELECT w.note_id, w.device_id, w.minute FROM bread_note_waits w JOIN bread_notes n ON n.id = w.note_id
      WHERE n.day = ? AND w.minute <= ? AND w.sent_ms IS NULL LIMIT ?`).bind(day, minute, MAX_DEVICES)
  ]));
  if (!due.results.length && !waits.results.length) return out.planned ? out : null;
  const full = due.results.length ? await readSettings(db) : s;
  for (const n of due.results) {
    // an occasion needs its section open on the site at the moment it goes
    if (n.kind === 'occ' && !full.occasions) {
      await retry(() => db.prepare("UPDATE bread_notes SET status = 'skipped', why = ? WHERE id = ? AND status = 'due'").bind('«مناسبات كنيستنا» مقفولة على الموقع', n.id).run());
      continue;
    }
    const r = await sendNote(env, n, now, doFetch, full);
    if (r) out.sent.push(r);
  }
  // the devices whose own minute came after the gap
  const byNote = new Map();
  for (const w of waits.results) (byNote.get(w.note_id) || byNote.set(w.note_id, []).get(w.note_id)).push(w);
  for (const [noteId, list] of byNote) {
    const n = await retry(() => db.prepare('SELECT * FROM bread_notes WHERE id = ?').bind(noteId).first());
    if (!n) continue;
    const at = Math.max(...list.map(w => w.minute));
    const ids = list.map(w => w.device_id);
    await startSend(env, { audience: 'public', ref: n.id, sendKey: (n.id.replace(/:/g, '-') + '-w' + at).slice(0, 64), message: noteModel(n), ttl: TTL, devices: ids, now, doFetch });
    await retry(() => db.batch(ids.map(id => db.prepare('UPDATE bread_note_waits SET sent_ms = ? WHERE note_id = ? AND device_id = ?').bind(now, noteId, id))));
    out.sent.push({ note: noteId, devices: ids.length, after: true });
  }
  return out;
}

/* ---------- public ---------- */
async function requireNotes(db) {
  const s = await readSettings(db);
  if (!s.on || !s.module) throw new ApiError('disabled', 'BREAD_NOTIFY');
  return s;
}

/*
 * GET /v1/bread/notes/recent → { on, notes: [{ id, kind, day, title, body, url, image, at, stamp }] } (the bell).
 * Off → 200 { on: false, notes: [] }, never an error: the home page asks it, and a 4xx is a console error there.
 */
export async function notesRecent(ctx) {
  const db = ctx.env.DB;
  const s = await readSettings(db);
  if (!s.on || !s.module) return { on: false, notes: [] };
  const today = cairoDay();
  const { results } = await retry(() => db.prepare(`SELECT id, kind, day, title, body, url, image, sent_ms FROM bread_notes
    WHERE day >= ? AND status = 'sent' AND targets > 0 ORDER BY sent_ms DESC LIMIT 8`).bind(dayAdd(today, -(RECENT_DAYS - 1))).all());
  return { on: true, notes: results.filter(r => r.kind !== 'occ' || s.occasions).map(r => ({ id: r.id.replace(/:/g, '-'), kind: r.kind, day: r.day, title: r.title, body: r.body, url: r.url, image: r.image, at: r.sent_ms, stamp: cairoText(r.sent_ms).replace(' ', 'T') })) };
}

/* POST /v1/bread/notes/optout { token, kind?, on? } → { occ: bool, feast: bool } (true = this device gets it) */
export async function notesOptout(ctx) {
  const db = ctx.env.DB;
  const s = await requireNotes(db);
  const body = ctx.body || {};
  const token = typeof body.token === 'string' && TOKEN.test(body.token) ? body.token : '';
  if (!token) throw bad('فعّل الإشعارات الأول.');
  await limit(ctx, 'bread.notes', clientIp(ctx.request), 30, 60);
  const id = await pushHash(token);
  if (body.kind !== undefined) {
    if (!KINDS.includes(body.kind) || typeof body.on !== 'boolean') throw bad('الطلب مش مفهوم.');
    const device = await retry(() => db.prepare("SELECT id FROM push_devices WHERE id = ? AND audience = 'public'").bind(id).first());
    if (!device) throw new ApiError('invalid', 'no_device', { message: 'فعّل الإشعارات الأول.', reason: 'no_device' });
    await retry(() => (body.on
      ? db.prepare('DELETE FROM bread_note_optout WHERE device_id = ? AND kind = ?').bind(id, body.kind)
      : db.prepare('INSERT OR REPLACE INTO bread_note_optout (device_id, kind, created_ms) VALUES (?, ?, ?)').bind(id, body.kind, Date.now())).run());
  }
  const { results } = await retry(() => db.prepare('SELECT kind FROM bread_note_optout WHERE device_id = ?').bind(id).all());
  const off = new Set(results.map(r => r.kind));
  return { occ: !off.has('occ'), feast: !off.has('feast'), occTime: s.occTime, feastTime: s.feastTime };
}

/* ---------- admin ---------- */
const AHEAD = 150;
const act = (ctx, action, summary, extra = {}) => activityStmt(ctx.env.DB, {
  actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'bread', entityId: 'notify', entityTitle: '', summary, ...extra
});
const replan = (db, by, now) => settingStmt(db, 'bread_note_planned', '', by, now);

/* the next notes, by the same rules (buildDay) over the published months; today's and the stored ones as they are */
async function upcomingOf(db, s, today) {
  const [occasions, ruleRows, progs, stored] = await Promise.all([
    publishedOccasions(db),
    retry(() => db.prepare('SELECT occasion_id, time, off FROM bread_note_rules').all()),
    retry(() => db.prepare("SELECT starts_on, ends_on FROM bread_programs WHERE status IN ('scheduled', 'stopped') AND ends_on >= ? AND purged_ms IS NULL").bind(today).all()),
    retry(() => db.prepare('SELECT id, kind, day, ref, minute, title, status, why, targets, waits, sent_ms FROM bread_notes WHERE day >= ? ORDER BY day, minute LIMIT 40').bind(dayAdd(today, -RECENT_DAYS)).all())
  ]);
  const rules = rulesOf(ruleRows.results);
  const verse = day => progs.results.some(p => p.starts_on <= day && p.ends_on >= day);
  const months = new Map();
  const out = [];
  for (let k = 0; k <= AHEAD; k++) {
    const day = dayAdd(today, k);
    const month = day.slice(0, 7);
    if (!months.has(month)) months.set(month, await feastsOf(db, month));
    for (const n of buildDay(day, { occasions, feasts: months.get(month), rules, verseDay: verse(day), s })) {
      out.push({ id: n.id, kind: n.kind, day, ref: n.ref, time: timeOfMinute(n.minute), own: !!n.own, title: n.kind === 'feast' ? n.body.replace(/\..*$/, '') : n.title, push: { title: n.title, body: n.body, image: n.image }, more: n.more, state: n.status, why: n.why });
    }
  }
  // what the Worker already did (today and the last days) wins over the computed line
  const done = new Map(stored.results.map(r => [r.id, r]));
  const list = out.map(n => {
    const r = done.get(n.id);
    return r && r.status !== 'due' ? { ...n, time: timeOfMinute(r.minute), state: r.status, why: r.why, targets: r.targets, waits: r.waits, sentMs: r.sent_ms } : n;
  });
  const sent = stored.results.filter(r => r.day < today || (r.status !== 'due' && r.status !== 'skipped')).filter(r => r.status === 'sent')
    .map(r => ({ id: r.id, kind: r.kind, day: r.day, time: timeOfMinute(r.minute), title: r.title, state: 'sent', targets: r.targets, waits: r.waits, sentMs: r.sent_ms }));
  const missing = [...months.entries()].filter(([, f]) => !f).map(([m]) => m);
  return { list, sent, missing };
}

const settingsView = s => ({ on: s.on, module: s.module, occasions: s.occasions, sender: s.sender, occOn: s.occOn, feastOn: s.feastOn,
  breadTime: s.breadTime, occTime: s.occTime, feastTime: s.feastTime, feastOwn: s.feastOwn, gap: s.gap });

/* GET /v1/admin/bread/notify */
export async function adminNotify(ctx) {
  const db = ctx.env.DB;
  await limit(ctx, 'bread.notify', ctx.actor.email, 60, 60);
  const s = await readSettings(db);
  const today = cairoDay();
  const [u, devices, incomplete] = await Promise.all([
    upcomingOf(db, s, today),
    retry(() => db.prepare("SELECT COUNT(*) AS n FROM push_devices WHERE audience = 'public'").first('n')),
    retry(() => db.prepare("SELECT json_extract(data, '$.name') AS name FROM saints_items WHERE kind = 'person' AND deleted_ms IS NULL AND json_extract(data, '$.status') = 'incomplete' ORDER BY ord LIMIT 12").all())
  ]);
  return { settings: settingsView(s), today, devices: devices || 0, upcoming: u.list, sent: u.sent, missingMonths: u.missing, incomplete: incomplete.results.map(r => r.name).filter(Boolean) };
}

/* POST /v1/admin/bread/notify { on?, occOn?, feastOn?, occTime?, feastTime?, gap? } */
export async function adminNotifySave(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const by = ctx.actor.email;
  const now = Date.now();
  const stmts = [];
  const changed = [];
  const flag = (k, key) => { if (b[k] === undefined) return; if (typeof b[k] !== 'boolean') throw bad('الطلب مش مفهوم.'); stmts.push(settingStmt(db, key, b[k] ? '1' : '0', by, now)); changed.push(k); };
  if (b.on !== undefined) {
    // the main switch is the Primary Admin's (like the section's other switches)
    if (ctx.env.ENVIRONMENT !== 'staging' && ctx.env.ENVIRONMENT !== 'test' && ctx.actor.role !== 'primary') throw new ApiError('denied', 'primary only', { perm: 'primary' });
    flag('on', 'BREAD_NOTIFY');
  }
  flag('occOn', 'bread_note_occ_on');
  flag('feastOn', 'bread_note_feast_on');
  if (b.occTime !== undefined) { if (!TIME.test(String(b.occTime))) throw bad('الميعاد مش مفهوم.'); stmts.push(settingStmt(db, 'bread_note_occ_time', b.occTime, by, now)); changed.push('occTime'); }
  if (b.feastTime !== undefined) { if (b.feastTime !== '' && !TIME.test(String(b.feastTime))) throw bad('الميعاد مش مفهوم.'); stmts.push(settingStmt(db, 'bread_note_feast_time', b.feastTime, by, now)); changed.push('feastTime'); }
  if (b.gap !== undefined) { if (!GAPS.includes(b.gap)) throw bad('الفاصل: ١٥ أو ٣٠ أو ٤٥ أو ٦٠ دقيقة.'); stmts.push(settingStmt(db, 'bread_note_gap', String(b.gap), by, now)); changed.push('gap'); }
  if (!stmts.length) throw bad('مفيش تغيير.');
  stmts.push(replan(db, by, now));
  stmts.push(act(ctx, 'bread.notify.settings', 'الإشعارات التلقائية: ' + changed.join('، '), { changes: { fields: changed } }));
  await retry(() => db.batch(stmts));
  return { settings: settingsView(await readSettings(db)) };
}

/* POST /v1/admin/bread/notify/rule { occasion, time|null, off: null|'always'|'year' } */
export async function adminNotifyRule(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const id = String(b.occasion || '');
  if (!OCC_ID.test(id)) throw bad('المناسبة مش موجودة.');
  if (!(await publishedOccasions(db)).some(o => o.id === id)) throw bad('المناسبة دي مش منشورة.');
  if (b.time !== null && b.time !== undefined && !TIME.test(String(b.time))) throw bad('الميعاد مش مفهوم.');
  if (![null, undefined, 'always', 'year'].includes(b.off)) throw bad('الطلب مش مفهوم.');
  const now = Date.now();
  const cur = await retry(() => db.prepare('SELECT time, off FROM bread_note_rules WHERE occasion_id = ?').bind(id).first()) || {};
  const time = b.time === undefined ? cur.time || null : b.time;
  const off = b.off === undefined ? cur.off || null : b.off === 'year' ? cairoDay().slice(0, 4) : b.off;
  // a year's stop on a day already past this year means next year's day: the next one ahead
  const summary = (off ? 'وقّف إشعار مناسبة' : time ? 'ميعاد خاص لإشعار مناسبة' : 'رجّع إشعار مناسبة للافتراضي') + ': ' + id;
  await retry(() => db.batch([
    time || off
      ? db.prepare('INSERT INTO bread_note_rules (occasion_id, time, off, by, at_ms) VALUES (?, ?, ?, ?, ?) ON CONFLICT(occasion_id) DO UPDATE SET time = excluded.time, off = excluded.off, by = excluded.by, at_ms = excluded.at_ms')
        .bind(id, time, off, ctx.actor.email, now)
      : db.prepare('DELETE FROM bread_note_rules WHERE occasion_id = ?').bind(id),
    replan(db, ctx.actor.email, now),
    act(ctx, 'bread.notify.rule', summary)
  ]));
  return { occasion: id, time, off };
}

/* POST /v1/admin/bread/notify/test { kind } → to the admin's own devices, now */
export async function adminNotifyTest(ctx) {
  const db = ctx.env.DB;
  const kind = String((ctx.body || {}).kind || '');
  if (!KINDS.includes(kind)) throw bad('النوع مش مفهوم.');
  await limit(ctx, 'bread.notify.test', ctx.actor.email, 5, 600);
  if (!serviceAccount(ctx.env)) throw new ApiError('disabled', 'push', { message: 'إشعارات الموبايل لسه مش متظبطة.' });
  const today = cairoDay();
  let sample = null;
  if (kind === 'occ') {
    const occasions = await publishedOccasions(db);
    for (let k = 0; k < 400 && !sample; k++) { const day = dayAdd(today, k); const o = occasions.find(x => isOn(x, day)); if (o) sample = { day, ...occMessage(o, 0, day) }; }
  } else {
    for (let k = 0; k < 2 && !sample; k++) {
      const month = dayAdd(today.slice(0, 8) + '01', k * 31).slice(0, 7);
      const f = ((await feastsOf(db, month)) || []).find(x => x.date >= today);
      if (f) sample = { day: f.date, ...feastMessage(f) };
    }
  }
  if (!sample) throw bad(kind === 'occ' ? 'مفيش مناسبات منشورة.' : 'مفيش تذكارات منشورة للشهر ده.');
  const devices = (await retry(() => db.prepare("SELECT id FROM push_devices WHERE audience = 'admin' AND email = ?").bind(ctx.actor.email).all())).results.map(r => r.id);
  if (!devices.length) throw bad('مفيش أجهزة متسجلة باسمك. فعّل إشعارات الأدمن من «إشعارات الموبايل» الأول.');
  const message = noteModel({ id: `note:${kind}:${sample.day}`, kind, day: sample.day, title: '[تجربة] ' + sample.title, body: sample.body, url: sample.url, image: sample.image });
  const r = await startSend(ctx.env, { audience: 'admin', ref: 'test:notify:' + kind, by: ctx.actor.email, message, ttl: 600, devices, now: Date.now(), doFetch: ctx.fetch });
  await retry(() => act(ctx, 'bread.notify.test', 'تجربة إشعار ' + (kind === 'occ' ? 'مناسبات كنيستنا' : 'نحب نفكّرك')).run());
  return { devices: devices.length, send: r.id || null };
}
