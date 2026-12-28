/*
 * Meeting attendance by QR. The member's QR holds one fixed random code; a servant's signed-in account turns it into
 * a row in `attendance`. One row per person per meeting day, whatever is sent twice. A scan made without a connection
 * arrives later with its own time, and counts on the day it was made. Points are never automatic: an admin gives them.
 *
 * When it opens (owner 2026-12-24): by itself on the day of the published meeting (its weekday, a session on another
 * date, a cancelled one), until 5 in the morning: a meeting that ends after midnight is still its own day. An admin's
 * switch wins over that until the same 5 o'clock, so nobody has to remember to put it back.
 *
 * Outside the service's age (owner 2026-12-28; model.js ageLock) there is no code, no scan and no points. A scan is
 * judged by the age on the day it was made. An admin can still note by hand that they came: that never gives points.
 */

import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { randomId, base32Id } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { heldScope } from '../lib/perms.js';
import { limit } from '../lib/ratelimit.js';
import { activeSeason, ledgerStmt } from '../points/ledger.js';
import { model, serviceAccount } from '../push/fcm.js';
import { startSend } from '../push/send.js';
import { normName, eligibility, ageLock, rulesFrom, OVER_TEXT } from './model.js';
import { gate } from './routes.js';
import { requireAccount } from './session.js';
import { sendAvatar } from './avatar.js';

const PID = /^p-[a-z2-7]{8}$/;
const CODE = /^[a-z2-7]{16}$/;
const ATT = /^att-[A-Za-z0-9_-]{6,60}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const LATE_MS = 7 * 86400000;        // how old a scan kept on the servant's phone may be
const SYNCED_LATE_MS = 2 * 60000;    // from here the admin sees «اتسجل من غير نت»
const MAX_POINTS = 1000;
const DAYS_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

const invalid = (field, message) => new ApiError('invalid', field, { field, message });
const NIGHT_MS = 5 * 3600000;
const dayOf = ms => cairoText(ms - NIGHT_MS).slice(0, 10);   // 1:00 on Monday still belongs to Sunday's meeting
const weekdayOf = day => new Date(day + 'T12:00:00Z').getUTCDay();
const realDay = day => DAY_RE.test(day) && !Number.isNaN(Date.parse(day + 'T12:00:00Z')) && new Date(day + 'T12:00:00Z').toISOString().slice(0, 10) === day;

const parsed = text => { try { return JSON.parse(text); } catch { return null; } };

/* → { weekday, planned(day), openAt(ms), switchedAt(ms) }. attendance_weekday counts only while nothing is published */
async function hours(db) {
  const { results } = await retry(() => db.prepare(`SELECT 'meeting' AS k, json_extract(body, '$.meeting') AS v FROM published_revisions WHERE kind = 'content' AND key = 'site' AND live = 1 AND json_valid(body)
    UNION ALL SELECT 'sessions', json_extract(body, '$.sessions') FROM published_revisions WHERE kind = 'content' AND key = 'site' AND live = 1 AND json_valid(body)
    UNION ALL SELECT key, value FROM settings WHERE key IN ('attendance_weekday', 'attendance_switch')`).all());
  const of = k => (results.find(r => r.k === k) || {}).v;
  const meeting = parsed(of('meeting')) || {};
  const spare = Number(of('attendance_weekday'));
  const weekday = Number.isInteger(meeting.day) && meeting.day >= 0 && meeting.day <= 6 ? meeting.day : spare >= 0 && spare <= 6 ? spare : 0;
  const list = v => (Array.isArray(v) ? v : []);
  const sessions = list(parsed(of('sessions')));
  const switches = list(parsed(of('attendance_switch')));
  const planned = day => {
    const session = sessions.find(s => s && s.date === day);
    if ((session && session.status === 'cancelled') || list(meeting.skipDates).includes(day)) return false;
    return !!session || weekdayOf(day) === weekday;
  };
  // the last switch of that same day, as it stood at that moment (a scan sent later is judged by when it was made)
  const switchedAt = ms => switches.filter(s => s && s.at <= ms && dayOf(s.at) === dayOf(ms)).pop() || null;
  const openAt = ms => { const s = switchedAt(ms); return s ? !!s.open : planned(dayOf(ms)); };
  return { weekday, planned, switchedAt, openAt };
}
const closedText = (when, ms) => (when.switchedAt(ms) ? 'المسؤول قفل تسجيل الحضور.' : 'التسجيل بيشتغل يوم الاجتماع بس، يوم ' + DAYS_AR[when.weekday] + '.');

/* ---------- the member ---------- */

/*
 * GET /v1/account/attendance → { code, lock, closes, name, servant, weekday, meetingDay (open now), today: { at } | null }
 * lock: { why, text }, and then no code. closes: { on, text }: the day the code stops, so a phone with no connection
 * stops showing it by itself.
 */
export async function accountAttendance(ctx) {
  const settings = await gate(ctx);
  const { account } = await requireAccount(ctx, settings);
  await limit(ctx, 'att.mine', account.id, 120, 60);
  const db = ctx.env.DB;
  const now = Date.now();
  const rules = rulesFrom(settings);
  const lock = ageLock(account, rules, now);
  let code = lock ? null : account.att_code;
  // COALESCE: two first openings at once still end with one code
  if (!code && !lock) code = await retry(() => db.prepare('UPDATE participants SET att_code = COALESCE(att_code, ?) WHERE id = ? RETURNING att_code').bind(base32Id('', 16), account.id).first('att_code'));
  const [when, row] = await Promise.all([
    hours(db),
    retry(() => db.prepare('SELECT scanned_ms FROM attendance WHERE participant_id = ? AND day = ?').bind(account.id, dayOf(now)).first())
  ]);
  const { leavesAt } = eligibility(account, rules, now);
  return { code, lock, closes: leavesAt ? { on: leavesAt, text: OVER_TEXT } : null, name: account.name, servant: !!account.is_servant, weekday: when.weekday, meetingDay: when.openAt(now), today: row ? { at: row.scanned_ms } : null };
}

/* ---------- the servant ---------- */

async function requireServant(ctx) {
  const settings = await gate(ctx);
  const { account } = await requireAccount(ctx, settings);
  if (!account.is_servant) throw new ApiError('denied', 'servant', { message: 'تسجيل الحضور للخدام بس.', hint: '' });
  await limit(ctx, 'att.servant', account.id, 240, 60);
  return { servant: account, rules: rulesFrom(settings) };
}

const arabic = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
/* why this person's attendance isn't recorded, in the servant's words; '' when it can be */
function lockedText(person, rules, at) {
  const lock = ageLock(person, rules, at);
  if (!lock) return '';
  if (lock.why === 'held') return 'الحضور والنقط متوقفين للحساب ده، فالحضور مش بيتسجل. لو في غلطة، كلّم الأدمن.';
  return `السن ${arabic(eligibility(person, rules, at).age)}، وكود الحضور والنقط من سن ${arabic(rules.min)} لحد ${arabic(rules.max)}، فالحضور مش بيتسجل.`;
}

async function personBy(db, body) {
  const code = String(body.code || '');
  const id = String(body.id || '');
  const found = CODE.test(code)
    ? await retry(() => db.prepare("SELECT * FROM participants WHERE att_code = ? AND status = 'active'").bind(code).first())
    : PID.test(id) ? await retry(() => db.prepare("SELECT * FROM participants WHERE id = ? AND status = 'active'").bind(id).first()) : null;
  if (!found) throw new ApiError('not_found', 'participant', { message: 'الكود ده مش لحساب عندنا.', hint: '' });
  return found;
}

/* what the servant's card shows (owner 2026-12-24): never a password, a session, a note or points */
const cardOf = p => ({ id: p.id, name: p.name, phone: p.phone, email: p.email, birthDate: p.birth_date, avatar: p.avatar_key ? p.avatar_version : null });
const rowOf = r => (r ? { id: r.id, at: r.scanned_ms, day: r.day } : null);
const onDay = (db, pid, day) => retry(() => db.prepare('SELECT * FROM attendance WHERE participant_id = ? AND day = ?').bind(pid, day).first());

/*
 * POST /v1/account/attendance/look { code | id } → the person, and today's row when there is one. Writes nothing.
 * meetingDay: false = it can't be recorded now, and closed says why. locked: because of the person's age.
 */
export async function attendanceLook(ctx) {
  const { rules } = await requireServant(ctx);
  const db = ctx.env.DB;
  const person = await personBy(db, ctx.body || {});
  const now = Date.now();
  const [when, row] = await Promise.all([hours(db), onDay(db, person.id, dayOf(now))]);
  const open = when.openAt(now);
  const locked = lockedText(person, rules, now);
  return { person: cardOf(person), meetingDay: open && !locked, meetingName: DAYS_AR[when.weekday], locked: !!locked, closed: locked || (open ? '' : closedText(when, now)), record: rowOf(row) };
}

/*
 * POST /v1/account/attendance/record { code | id, at? } → { person, record, already }
 * at: when it was scanned (ms), for one kept on the phone without a connection.
 */
export async function attendanceRecord(ctx) {
  const { servant, rules } = await requireServant(ctx);
  const db = ctx.env.DB;
  const body = ctx.body || {};
  const now = Date.now();
  let at = body.at == null ? now : Number(body.at);
  if (!Number.isInteger(at)) throw new ApiError('bad', 'at');
  at = Math.min(at, now);   // a phone clock that runs ahead
  if (now - at > LATE_MS) throw new ApiError('not_allowed', 'late', { message: 'التسجيل ده قديم، عدّى عليه أكتر من أسبوع.', hint: 'خلّي الأدمن يسجّله.' });
  const day = dayOf(at);
  const when = await hours(db);
  if (!when.openAt(at)) throw new ApiError('not_allowed', 'day', { message: closedText(when, at), hint: '' });
  const person = await personBy(db, body);
  // the age on the day of the scan. The name goes with it: a scan sent later is refused with no card on the screen
  const locked = lockedText(person, rules, at);
  if (locked) throw new ApiError('not_allowed', 'age', { message: person.name + ': ' + locked, hint: '' });
  const id = randomId('att-');
  const made = await retry(() => db.prepare(`INSERT INTO attendance (id, day, participant_id, by_id, via, scanned_ms, received_ms) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(day, participant_id) DO NOTHING`).bind(id, day, person.id, servant.id, body.code ? 'scan' : 'name', at, now).run());
  const record = await onDay(db, person.id, day);
  if (made.meta.changes === 1) ctx.defer(tell(ctx.env, record, now).catch(() => 0));
  return { person: cardOf(person), record: rowOf(record), already: made.meta.changes !== 1 };
}

/* «تم تسجيل حضورك»: to the devices linked to the member's account. The key is the row, so once */
async function tell(env, record, now) {
  if (!record || !serviceAccount(env)) return 0;
  const devices = (await retry(() => env.DB.prepare("SELECT id FROM push_devices WHERE audience = 'public' AND account_id = ? AND EXISTS (SELECT 1 FROM json_each(push_devices.topics) WHERE value = 'reminders')").bind(record.participant_id).all())).results.map(d => d.id);
  if (!devices.length) return 0;
  const today = record.day === dayOf(now);
  const message = model({
    kind: 'public', id: record.id, title: 'تم تسجيل حضورك ✓', url: '/', tag: 'attendance', group: 'reminders',
    body: today ? 'تم تسجيل حضورك في الاجتماع اليوم.' : 'تم تسجيل حضورك في اجتماع ' + DAYS_AR[weekdayOf(record.day)] + '.'
  });
  await startSend(env, { audience: 'public', ref: 'att:' + record.id, sendKey: record.id.slice(0, 64), message, ttl: 6 * 3600, devices, now });
  return devices.length;
}

const pointsKey = (day, pid) => 'att:' + day + ':' + pid;

/* a row goes only while no points were given for it (decided inside the delete) */
async function removeRow(db, row) {
  const r = await retry(() => db.prepare('DELETE FROM attendance WHERE id = ? AND NOT EXISTS (SELECT 1 FROM points_ledger WHERE idem_key = ?)').bind(row.id, pointsKey(row.day, row.participant_id)).run());
  if (!r.meta.changes) throw new ApiError('not_allowed', 'points', { message: 'اتضافت نقط على الحضور ده، فمينفعش يتلغي.', hint: '' });
}

/* POST /v1/account/attendance/undo { id }: the servant's own row, on the day it was made */
export async function attendanceUndo(ctx) {
  const { servant } = await requireServant(ctx);
  const db = ctx.env.DB;
  const id = String((ctx.body || {}).id || '');
  const row = ATT.test(id) ? await retry(() => db.prepare('SELECT * FROM attendance WHERE id = ?').bind(id).first()) : null;
  if (!row) return { removed: false };
  if (row.by_id !== servant.id || row.day !== dayOf(Date.now())) throw new ApiError('not_allowed', 'undo', { message: 'التراجع للي سجّلته إنت النهارده بس. كلّم الأدمن.', hint: '' });
  await removeRow(db, row);
  return { removed: true };
}

/* GET /v1/account/attendance/people?q= → names only: the contacts show on the card, after one is chosen */
export async function attendancePeople(ctx) {
  await requireServant(ctx);
  const q = normName(String(ctx.url.searchParams.get('q') || '').slice(0, 60)).replace(/[%_]/g, '');
  if (q.length < 2) return { people: [] };
  const { results } = await retry(() => ctx.env.DB.prepare("SELECT id, name FROM participants WHERE status = 'active' AND name_norm LIKE ? ORDER BY name_norm LIMIT 12").bind('%' + q + '%').all());
  return { people: results };
}

/* GET /v1/account/attendance/face/:id → the photo on the card */
export async function attendanceFace(ctx) {
  await requireServant(ctx);
  const person = await personBy(ctx.env.DB, { id: ctx.params.id });
  return { __response: await sendAvatar(ctx, person, true) };
}

/* ---------- the admin ---------- */

/* the service's age rules, and whether this attendance can earn: judged on the day it was recorded for */
const ageRules = async db => rulesFrom(Object.fromEntries((await retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('age_min', 'age_max', 'age_warn_days')").all())).results.map(r => [r.key, r.value])));
const lockOfRow = (r, rules) => ageLock({ ...r, status: 'active' }, rules, r.via === 'admin' ? Date.parse(r.day + 'T12:00:00Z') : r.scanned_ms);

/* GET /v1/admin/attendance?day= → the day's people with who recorded each, the days, and whether it is open now */
export async function adminAttendance(ctx) {
  const db = ctx.env.DB;
  const asked = String(ctx.url.searchParams.get('day') || '');
  if (asked && !realDay(asked)) throw new ApiError('bad', 'day');
  const now = Date.now();
  const [when, rules, days] = await Promise.all([
    hours(db),
    ageRules(db),
    retry(() => db.prepare('SELECT day, COUNT(*) AS n FROM attendance GROUP BY day ORDER BY day DESC LIMIT 60').all())
  ]);
  const today = dayOf(now);
  const open = when.openAt(now);
  const day = asked || (open || when.planned(today) || !days.results.length ? today : days.results[0].day);
  const { results } = await retry(() => db.prepare(`SELECT a.*, p.name, p.phone, p.email, p.birth_date, p.is_servant, p.status, p.eligibility_override, p.avatar_key, p.avatar_version, s.name AS servant_name, ad.name AS admin_name, l.amount AS points
    FROM attendance a JOIN participants p ON p.id = a.participant_id
    LEFT JOIN participants s ON s.id = a.by_id LEFT JOIN admins ad ON ad.email = a.by_admin
    LEFT JOIN points_ledger l ON l.idem_key = 'att:' || a.day || ':' || a.participant_id
    WHERE a.day = ? ORDER BY a.scanned_ms, a.id`).bind(day).all());
  return {
    day, weekday: when.weekday, meeting: when.planned(day), open, today, plannedToday: when.planned(today), switched: !!when.switchedAt(now), days: days.results,
    people: results.map(r => ({
      id: r.id, personId: r.participant_id, name: r.name, phone: r.phone, email: r.email, birthDate: r.birth_date, servant: !!r.is_servant, locked: (lockOfRow(r, rules) || { why: null }).why, avatar: r.avatar_key ? r.avatar_version : null, at: r.scanned_ms, via: r.via,
      by: r.by_id ? r.servant_name || 'خادم' : r.admin_name || 'أدمن', byId: r.by_id, late: r.via !== 'admin' && r.received_ms - r.scanned_ms > SYNCED_LATE_MS,
      points: r.points == null ? null : r.points
    })),
    can: { edit: (await heldScope(ctx, 'participants.edit')) === 'all', points: (await heldScope(ctx, 'points.edit')) === 'all', settings: (await heldScope(ctx, 'participants.manage')) === 'all' }
  };
}

const act = (ctx, at, action, summary, entityId, changes) => activityStmt(ctx.env.DB, { at, actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'attendance', entityId, summary, changes });

/* POST /v1/admin/attendance/add { personId, day } (participants.edit). Anyone who came, whatever their age: a note, never points */
export async function adminAttendanceAdd(ctx) {
  const db = ctx.env.DB;
  const body = ctx.body || {};
  const now = Date.now();
  const day = String(body.day || '');
  if (!realDay(day) || day > dayOf(now)) throw invalid('day', 'اختار يوم صح، مش في المستقبل.');
  const person = await personBy(db, { id: body.personId });
  const r = await retry(() => db.prepare(`INSERT INTO attendance (id, day, participant_id, by_admin, via, scanned_ms, received_ms) VALUES (?, ?, ?, ?, 'admin', ?, ?)
    ON CONFLICT(day, participant_id) DO NOTHING`).bind(randomId('att-'), day, person.id, ctx.actor.email, now, now).run());
  if (r.meta.changes === 1) await retry(() => act(ctx, now, 'attendance.add', 'سجّل حضور مشترك', person.id, { day }).run());
  return { already: r.meta.changes !== 1 };
}

/* POST /v1/admin/attendance/remove { id } (participants.edit) */
export async function adminAttendanceRemove(ctx) {
  const db = ctx.env.DB;
  const id = String((ctx.body || {}).id || '');
  const row = ATT.test(id) ? await retry(() => db.prepare('SELECT * FROM attendance WHERE id = ?').bind(id).first()) : null;
  if (!row) return { removed: false };
  await removeRow(db, row);
  await retry(() => act(ctx, Date.now(), 'attendance.remove', 'شال حضور مشترك', row.participant_id, { day: row.day }).run());
  return { removed: true };
}

/*
 * POST /v1/admin/attendance/points { day, items: [{ personId, amount }] } (points.edit)
 * Once per person per day, whoever presses and however often. Only people who attended that day; never a servant, and
 * never someone who was outside the service's age that day.
 */
export async function adminAttendancePoints(ctx) {
  const db = ctx.env.DB;
  const body = ctx.body || {};
  const day = String(body.day || '');
  if (!realDay(day)) throw new ApiError('bad', 'day');
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 500) throw invalid('items', 'مفيش حد تضيفله نقط.');
  for (const x of items) {
    if (!x || !PID.test(String(x.personId)) || !Number.isInteger(x.amount) || x.amount < 1 || x.amount > MAX_POINTS) throw invalid('items', 'النقط لازم تبقى رقم من ١ لـ ١٠٠٠.');
  }
  if (new Set(items.map(x => x.personId)).size !== items.length) throw new ApiError('bad', 'twice');
  const season = await activeSeason(db);
  if (!season) throw new ApiError('final', 'no active season', { message: 'مفيش موسم نقط شغال دلوقتي.', hint: 'افتح موسم من «المواسم» وجرّب تاني.' });
  const rules = await ageRules(db);
  const came = (await retry(() => db.prepare('SELECT a.day, a.via, a.scanned_ms, p.id, p.birth_date, p.status, p.eligibility_override, p.is_servant FROM attendance a JOIN participants p ON p.id = a.participant_id WHERE a.day = ?').bind(day).all())).results;
  const outside = new Set(came.filter(r => lockOfRow(r, rules)).map(r => r.id));
  const giving = items.filter(x => !outside.has(x.personId));
  if (!giving.length) throw new ApiError('not_allowed', 'age', { message: `النقط لسن الخدمة بس، من ${arabic(rules.min)} لحد ${arabic(rules.max)}.`, hint: '' });
  const now = Date.now();
  const note = 'حضور اجتماع ' + DAYS_AR[weekdayOf(day)] + ' ' + day;
  const guard = 'EXISTS (SELECT 1 FROM attendance a JOIN participants p ON p.id = a.participant_id WHERE a.day = ? AND a.participant_id = ? AND p.is_servant = 0)';
  let given = 0;
  for (let i = 0; i < giving.length; i += 40) {
    const done = await retry(() => db.batch(giving.slice(i, i + 40).map(x => ledgerStmt(db, {
      participantId: x.personId, seasonId: season.id, amount: x.amount, kind: 'manual', note, notePublic: true, ref: 'attendance:' + day,
      idemKey: pointsKey(day, x.personId), actor: ctx.actor.email, now, guard, guardBinds: [day, x.personId]
    }))));
    given += done.reduce((n, r) => n + r.meta.changes, 0);
  }
  if (given) await retry(() => act(ctx, now, 'points.adjust', 'ضاف نقط حضور', day, { day, people: given }).run());
  return { given, skipped: items.length - given };
}

/* POST /v1/admin/attendance/settings { open } (participants.manage): open or close it now; until 5 in the morning */
export async function adminAttendanceSettings(ctx) {
  const open = (ctx.body || {}).open;
  if (typeof open !== 'boolean') throw new ApiError('bad', 'open');
  const db = ctx.env.DB;
  const now = Date.now();
  // the last forty are kept: a scan sent days later is judged by the switch of its own evening
  await retry(() => db.batch([
    db.prepare(`INSERT INTO settings (key, value, updated_at) VALUES ('attendance_switch', json_array(json(?)), ?) ON CONFLICT(key) DO UPDATE SET
      value = json_insert(CASE WHEN json_array_length(value) >= 40 THEN json_remove(value, '$[0]') ELSE value END, '$[#]', json_extract(excluded.value, '$[0]')), updated_at = excluded.updated_at`).bind(JSON.stringify({ at: now, open }), now),
    act(ctx, now, 'settings', open ? 'فتح تسجيل الحضور' : 'قفل تسجيل الحضور', 'switch', { open, day: dayOf(now) })
  ]));
  return { open };
}
