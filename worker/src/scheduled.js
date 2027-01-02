/*
 * Daily housekeeping (cron, wrangler.jsonc). Short, I/O-bound statements:
 * the Free plan gives cron handlers 10 ms CPU.
 */

import { logLine } from './lib/log.js';
import { sweepProofs } from './lib/proofs.js';
import { sweepAvatars } from './account/avatar.js';
import { sweepPics } from './games/pics.js';
import { activityStmt } from './lib/activity.js';
import { notifyTick } from './notify/tick.js';
import { shadowCheck, SHADOW_EVERY_MIN } from './publish-shadow.js';
import { mirrorDue, mirrorPending, mirrorAccess, ACCESS_MINUTE } from './publish-mirror.js';
import { sessionSweepStmts } from './admin/session.js';
import { accountSweepStmts, pendingSweepStmt } from './account/session.js';
import { bookingReminders } from './book/account.js';
import { compReleaseTick } from './comp/runtime.js';
import { compImportTick } from './content/compdrafts.js';
import { pushImportTick } from './push/devices.js';
import { ageOutNotices } from './account/age-out.js';
import { staleDevicesStmt } from './push/send.js';
import { reachTick, reachSweepStmt } from './push/reach.js';
import { routeSweepStmt } from './route.js';
import { scheduleTick } from './push/schedule.js';
import { autoBellTick } from './push/autobell.js';
import { remindTick, oldRemindersStmt } from './push/remind.js';
import { breadTick } from './bread/tick.js';
import { breadDaily } from './bread/alerts.js';
import { talkSweep } from './bread/talk.js';
import { notesTick } from './bread/notes.js';
import { greetTick } from './greet/greet.js';
import { freshTick } from './ordis/fresh.js';
import { talkSweepStmt } from './ordis/talk.js';

const DAY = 24 * 3600 * 1000;
export const RETENTION = {
  rateLimitsS: 2 * 24 * 3600,
  idempotencyMs: 3 * DAY,
  apiLogMs: 30 * DAY,
  activityMs: 365 * DAY,
  activityRows: 5250,
  phoneMs: 365 * DAY,           // EVENTS.md §10: phones blanked 12 months after the event ends
  locksMs: DAY,                 // edit locks long expired (book/locks.js)
  outboxMs: 30 * DAY,           // §4.4: the outbox is kept 30 days (a critical row never expires unsent)
  shadowMs: 60 * DAY            // Phase 2 shadow comparison runs (the gate looks back 1–2 weeks)
};

export async function housekeeping(env, now = Date.now()) {
  const nowS = Math.floor(now / 1000);
  const r = await env.DB.batch([
    env.DB.prepare('DELETE FROM rate_limits WHERE window < ?').bind(nowS - RETENTION.rateLimitsS),
    env.DB.prepare('DELETE FROM idempotency WHERE created_at < ?').bind(now - RETENTION.idempotencyMs),
    env.DB.prepare('DELETE FROM api_log WHERE at < ?').bind(now - RETENTION.apiLogMs),
    env.DB.prepare('DELETE FROM activity WHERE at < ?').bind(now - RETENTION.activityMs),
    env.DB.prepare('DELETE FROM activity WHERE id IN (SELECT id FROM activity ORDER BY at DESC LIMIT -1 OFFSET ?)').bind(RETENTION.activityRows),
    env.DB.prepare("DELETE FROM notify_outbox WHERE created_ms < ? AND (status IN ('sent', 'dead', 'dismissed') OR level <> 'critical')").bind(now - RETENTION.outboxMs),
    // email counters: hour buckets older than 2 days (and the old per-day rows) are no longer in any window
    env.DB.prepare('DELETE FROM notify_quota WHERE day < ?').bind('h:' + new Date(now - 2 * DAY).toISOString().slice(0, 13)),
    env.DB.prepare('DELETE FROM shadow_checks WHERE at < ?').bind(now - RETENTION.shadowMs),
    // Phase 3: forgotten admin sessions, old replaced sids, used device nonces
    ...sessionSweepStmts(env.DB, now),
    // Phase 5: account sessions, codes, the member outbox, registration IP hashes
    ...accountSweepStmts(env.DB, now),
    // Phase 6: a visitor's device not seen for 270 days
    staleDevicesStmt(env.DB, now),
    reachSweepStmt(env.DB, now),
    oldRemindersStmt(env.DB, now),
    // Phase 6 Step 5: routes past their 6 hours
    routeSweepStmt(env.DB, now),
    // P6: a day's notes and their waiting devices after 60 days; a gone device's two switches
    env.DB.prepare('DELETE FROM bread_note_waits WHERE note_id IN (SELECT id FROM bread_notes WHERE day < ?)').bind(new Date(now - 60 * DAY).toISOString().slice(0, 10)),
    env.DB.prepare('DELETE FROM bread_notes WHERE day < ?').bind(new Date(now - 60 * DAY).toISOString().slice(0, 10)),
    env.DB.prepare('DELETE FROM bread_note_optout WHERE device_id NOT IN (SELECT id FROM push_devices)'),
    // the live games: a host's sign-in that ran out (a session's results stay)
    env.DB.prepare('DELETE FROM game_host_sessions WHERE expires_ms < ?').bind(now)
  ]);
  const removed = r.map(x => x.meta.changes);
  logLine({ kind: 'cron', job: 'housekeeping', removed });
  return removed;
}

/*
 * EVENTS.md §10: a booking's phone number is blanked ('') 12 months after
 * its event ends (event_cfg.end_ms; a booking whose event row is gone counts
 * from its own creation). Names, counts, payments stay for accounting.
 * Idempotent; one audit row (a count, never a number) when something was
 * blanked. `eventId` limits it to one event (the staging check, which runs
 * it "in the future": then long-dead edit locks are left alone). → how many.
 */
export async function blankPhones(env, now = Date.now(), { eventId = null } = {}) {
  const cutoff = now - RETENTION.phoneMs;
  const db = env.DB;
  const only = eventId ? ' AND event_id = ?' : '';
  const args = eventId ? [eventId] : [];
  const stmts = [
    db.prepare(`UPDATE bookings SET phone = '', booker_dob = NULL, phone_blanked_ms = ?
      WHERE phone <> ''${only} AND (
        event_id IN (SELECT id FROM event_cfg WHERE end_ms < ?)
        OR (event_id NOT IN (SELECT id FROM event_cfg) AND created_ms < ?))`).bind(now, ...args, cutoff, cutoff)
  ];
  if (!eventId) stmts.push(db.prepare('DELETE FROM edit_locks WHERE expires_ms < ?').bind(now - RETENTION.locksMs));
  const r = await db.batch(stmts);
  const blanked = r[0].meta.changes;
  if (blanked) {
    await activityStmt(db, { at: now, actor: 'system', action: 'booking.retention', entityType: 'bookings', entityId: eventId || '', summary: 'phones blanked: ' + blanked }).run();
  }
  logLine({ kind: 'cron', job: 'phones', blanked, locks: r[1] ? r[1].meta.changes : 0 });
  return blanked;
}

/*
 * W6: the minute's switches in one read. Each D1 call costs the cron about 1 ms of CPU (Staging, 2026-11-18),
 * and most steps used to read their own switch only to find it off. A step skipped here would have returned at
 * once anyway: each still checks its switch itself, so a switch turned on between the two reads waits a minute.
 */
const MINUTE_KEYS = ['NOTIFY_ROUTER', 'NOTIFY_EMAIL', 'PUSH_SENDER', 'PUSH_AUTO_BELL', 'COMP_IMPORT', 'PUSH_IMPORT', 'BREAD_MODULE', 'BREAD_PUSH', 'accounts_mode', 'BREAD_NOTIFY', 'bread_note_planned', 'GREET_NOTIFY', 'PUSH_CATCHUP'];
export const MINUTE_KEYS_FOR_TEST = MINUTE_KEYS;
export async function minuteSwitches(db) {
  const rows = (await db.prepare(`SELECT key, value FROM settings WHERE key IN (${MINUTE_KEYS.map(() => '?').join(',')})`).bind(...MINUTE_KEYS).all()).results;
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}
const importAsked = v => v === 'dry' || v === 'apply';

/* wrangler.jsonc: '* * * * *' = the notifications (notify/tick.js); the other cron = the daily housekeeping */
export async function scheduled(controller, env) {
  const now = controller.scheduledTime || Date.now();
  if (controller.cron === '* * * * *') {
    // null (the read failed): every step reads its own switch, as before
    const sw = await minuteSwitches(env.DB).catch(() => null);
    const on = test => !sw || test(sw);
    const sender = s => s.PUSH_SENDER === 'worker';
    await notifyTick(env, now, sw);
    // Phase 5B: results whose release moment has come (COMPETITIONS §20.2)
    if (on(s => importAsked(s.COMP_IMPORT))) await compImportTick(env).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'comp.import', err: String(err && err.message).slice(0, 200) }));
    if (on(s => importAsked(s.PUSH_IMPORT))) await pushImportTick(env).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'push.import', err: String(err && err.message).slice(0, 200) }));
    // Phase 6 Step 4c: the automatic pushes whose moment has come (push/schedule.js)
    if (on(sender)) await scheduleTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'push.schedule', err: String(err && err.message).slice(0, 200) }));
    // a bell item live now goes as a push by itself (push/autobell.js)
    if (on(s => sender(s) && s.PUSH_AUTO_BELL === '1')) await autoBellTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'push.bell', err: String(err && err.message).slice(0, 200) }));
    // «فكّرني» (site wave 5): after the bell, so a competition's own push to everyone covers its reminders
    if (on(sender)) await remindTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'push.remind', err: String(err && err.message).slice(0, 200) }));
    // «خبزنا اليومي»: the devices whose minute it is (one round trip; each device's text is built in the queue)
    if (on(s => sender(s) && s.BREAD_MODULE === '1' && s.BREAD_PUSH === '1')) await breadTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'bread.tick', err: String(err && err.message).slice(0, 200) }));
    // P6: «نحب نفكّرك» and «مناسبات كنيستنا» (bread/notes.js), after «خبزنا اليومي»; off = not one D1 call more
    if (on(s => sender(s) && s.BREAD_MODULE === '1' && s.BREAD_NOTIFY === '1')) await notesTick(env, now, sw).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'bread.notes', err: String(err && err.message).slice(0, 200) }));
    // «الأعياد»: the big feasts' greetings (greet/greet.js); off, or a day with no feast = not one D1 call more
    if (on(s => sender(s) && s.GREET_NOTIFY === '1')) await greetTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'greet', err: String(err && err.message).slice(0, 200) }));
    // who turned notifications on after a message that still holds gets it (push/reach.js)
    if (on(s => sender(s) && s.PUSH_CATCHUP !== '0')) await reachTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'push.reach', err: String(err && err.message).slice(0, 200) }));
    if (on(s => s.accounts_mode === 'on')) await compReleaseTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'comp.release', err: String(err && err.message).slice(0, 200) }));
    // Ordis: his talks past the time the Primary Admin chose (ordis/talk.js)
    if (new Date(now).getUTCMinutes() % 10 === 0) {
      await talkSweepStmt(env.DB, now).run().catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'ordis.talk', err: String(err && err.message).slice(0, 200) }));
    }
    // Phase 2: the shadow comparison every 15 minutes (nothing until a publish was posted)
    if (new Date(now).getUTCMinutes() % SHADOW_EVERY_MIN === 0) {
      await shadowCheck(env, { now }).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'shadow', err: String(err && err.message).slice(0, 200) }));
    }
    // Phase 2 P2-4: the GitHub mirror, while something is pending (with backoff after a failure)
    if (await mirrorDue(env.DB, now).catch(() => false)) {
      await mirrorPending(env, { now }).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'mirror', err: String(err && err.message).slice(0, 200) }));
    }
    // and once an hour: can the token still read and write the branch (changes nothing on GitHub)
    if (new Date(now).getUTCMinutes() === ACCESS_MINUTE) {
      await mirrorAccess(env, { now }).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'access', err: String(err && err.message).slice(0, 200) }));
      // Phase 5: an unconfirmed registration keeps its private data 30 minutes at most
      await pendingSweepStmt(env.DB, now).run().catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'pending', err: String(err && err.message).slice(0, 200) }));
      // Ordis: his fresh bubble lines of the day, once a Cairo day (a failed try waits for the next hour)
      await freshTick(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'ordis.fresh', err: String(err && err.message).slice(0, 200) }));
      // Phase 5: the bookers' deadline reminders, once a day in the Cairo morning (dedupe makes a repeat harmless)
      if (new Date(now).getUTCHours() === 7) {
        await bookingReminders(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'reminders', err: String(err && err.message).slice(0, 200) }));
        await ageOutNotices(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'age-out', err: String(err && err.message).slice(0, 200) }));
      }
    }
    return;
  }
  await housekeeping(env, now);
  // «خبزنا اليومي»: the admin alerts (7/3/1, content finished) and the retention
  await breadDaily(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'bread', err: String(err && err.message).slice(0, 200) }));
  // P5b: reactions of cards no longer shown, comments' words a year on (bread/talk.js)
  await talkSweep(env, now).catch(err => logLine({ lvl: 'warn', kind: 'cron', job: 'bread.talk', err: String(err && err.message).slice(0, 200) }));
  await blankPhones(env, now);
  // proofs past their retention date, and R2 objects no row names (> 24 h)
  const proofs = await sweepProofs(env, { now });
  logLine({ kind: 'cron', job: 'proofs', ...proofs });
  const avatars = await sweepAvatars(env, { now });
  await sweepPics(env, { now });
  logLine({ kind: 'cron', job: 'avatars', ...avatars });
}
