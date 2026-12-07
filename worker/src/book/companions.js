/*
 * Stage 01 (owner): a companion in a group booking may follow the booking from their own account.
 *
 *   booker types the companion's email (optional, per person after the booker)
 *     → only an EXISTING account (active, verified email, not the booker's) is matched; nothing else happens
 *       otherwise, and the reply never says which (no account lookup through the booking form)
 *     → booking_companions row 'invited' + a member email to that account, in the booking's own batch
 *   the email's one-time link (bc1 token, signed, expires) → /account/#me/companion/<token>
 *     → the signed-in owner of THAT account confirms → 'linked' (a second use answers "already linked")
 *   linked companions: the booking shows in their «حجوزاتي», and the booking's important updates (confirmed, rejected,
 *     cancelled, the event's changes) reach them by email like the booker. Payments stay the booker's.
 *
 * No account is ever created or linked without its owner's click.
 */
import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { randomId } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { canonEmail, validEmail } from '../account/model.js';
import { memberEmailStmt } from '../notify/member.js';
import { readCompanionToken } from './token.js';

const DAY = 24 * 3600 * 1000;
export const INVITE_MS = 14 * DAY;
export const MAX_EMAIL = 120;
/* the booking emails a linked companion gets too (book/account.js bookMailStmts) */
export const COMPANION_KINDS = ['book.confirmed', 'book.rejected', 'book.cancelled', 'book.eventCancelled', 'book.eventChange'];

/* the emails typed for people after the booker → [{ idx, email }] (bad or repeated ones dropped silently) */
export function companionEmails(input) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(input)) return out;
  input.forEach((p, i) => {
    if (i === 0 || !p || typeof p.email !== 'string') return;
    const email = p.email.trim().slice(0, MAX_EMAIL);
    if (!email || !validEmail(email)) return;
    const canon = canonEmail(email);
    if (seen.has(canon)) return;
    seen.add(canon);
    out.push({ idx: i, canon });
  });
  return out.slice(0, 20);
}

/* the existing accounts behind those emails (never the booker's own) → [{ idx, participantId }] */
export async function companionAccounts(db, emails, bookerId) {
  if (!emails.length) return [];
  const { results } = await retry(() => db.prepare(`SELECT id, email_canon FROM participants WHERE status = 'active' AND email_verified_at IS NOT NULL
    AND email_canon IN (${emails.map(() => '?').join(',')})`).bind(...emails.map(e => e.canon)).all());
  return emails.map(e => ({ idx: e.idx, participantId: (results.find(r => r.email_canon === e.canon) || {}).id }))
    .filter(x => x.participantId && x.participantId !== bookerId);
}

/* the invite rows and their emails, for the booking's own batch (guarded: only if the booking row went in) */
export function inviteStmts(db, { bookingId, list, matches, endMs, now = Date.now() }) {
  const stmts = [];
  for (const m of matches) {
    const id = randomId('bc-', 8);
    const name = String((list && list[m.idx] && list[m.idx].name) || '').slice(0, 60);
    const expires = Math.min(now + INVITE_MS, Math.max(now + DAY, Number(endMs) || now + INVITE_MS));
    stmts.push(db.prepare(`INSERT INTO booking_companions (id, booking_id, idx, name, participant_id, status, expires_ms, created_ms)
      SELECT ?, ?, ?, ?, ?, 'invited', ?, ? WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ?) ON CONFLICT(booking_id, participant_id) DO NOTHING`)
      .bind(id, bookingId, m.idx, name, m.participantId, expires, now, bookingId));
    stmts.push(memberEmailStmt(db, { kind: 'book.companionInvite', participantId: m.participantId, entityType: 'companion', entityId: id,
      dedupeKey: 'book:companion:' + id, now, guard: 'EXISTS (SELECT 1 FROM booking_companions WHERE id = ?)', guardBinds: [id], expires }));
  }
  return stmts;
}

/*
 * A booking email to every linked companion: one outbox row each, same kind and guard as the booker's.
 * (bookMailStmts adds this beside the booker's own row for the kinds in COMPANION_KINDS.)
 */
export function companionMailStmt(db, { kind, bookingId, entityType, entityId, entityVersion, dedupe, now, guard, guardBinds, expires, ttl }) {
  return db.prepare(`INSERT OR IGNORE INTO member_outbox (id, participant_id, kind, entity_type, entity_id, entity_version, tier, class, dedupe_key, status, next_ms, expires_ms, created_ms, to_email)
    SELECT ? || c.id, c.participant_id, ?, ?, ?, ?, 1, 'member_tx', ? || ':' || c.id, 'queued', ?, ?, ?, NULL
    FROM booking_companions c WHERE c.booking_id = ? AND c.status = 'linked'${guard ? ' AND ' + guard : ''}`)
    .bind(randomId('mo-', 6) + '-', kind, entityType, entityId, entityVersion, dedupe, now, expires || now + ttl, now, bookingId, ...guardBinds);
}

/* is this account a linked companion of that booking? (the member email's send-time check) */
export async function isLinkedCompanion(db, bookingId, participantId) {
  return !!(await retry(() => db.prepare("SELECT 1 AS x FROM booking_companions WHERE booking_id = ? AND participant_id = ? AND status = 'linked'").bind(bookingId, participantId).first('x')));
}

/*
 * POST /v1/account/companions/confirm { token }: the signed-in owner of the invited account links the booking.
 * Another account's link, an expired link or a cancelled booking is refused with words that say what to do.
 */
export async function companionConfirm(ctx, account) {
  await limit(ctx, 'book.companion', clientIp(ctx.request), 30, 3600);
  const db = ctx.env.DB;
  const now = Date.now();
  let id;
  try { id = await readCompanionToken(ctx.env, (ctx.body || {}).token, now); }
  catch { throw new ApiError('expired', 'link', { message: 'الرابط ده انتهى أو مش صحيح. لو الحجز يخصك، اطلب من صاحب الحجز يكلّم الخادم المسؤول.' }); }
  const c = await retry(() => db.prepare(`SELECT c.*, b.ref, b.status AS booking_status, e.title FROM booking_companions c
    JOIN bookings b ON b.id = c.booking_id LEFT JOIN event_cfg e ON e.id = b.event_id WHERE c.id = ?`).bind(id).first());
  if (!c) throw new ApiError('expired', 'gone', { message: 'الرابط ده مبقاش شغال.' });
  if (c.participant_id !== account.id) throw new ApiError('final', 'other account', { message: 'الرابط ده لحساب تاني. ادخل بالحساب اللي وصله الإيميل.' });
  if (c.status === 'linked') return { linked: true, already: true, ref: c.ref, event: c.title || '' };
  if (c.status !== 'invited' || c.expires_ms < now) throw new ApiError('expired', 'expired', { message: 'الرابط ده انتهى. لو الحجز يخصك، اطلب من صاحب الحجز يكلّم الخادم المسؤول.' });
  if (['cancelled', 'rejected'].includes(c.booking_status)) throw new ApiError('final', 'booking closed', { message: 'الحجز ده اتلغى أو اترفض، فمفيش حاجة تتربط.' });
  const r = await retry(() => db.batch([
    db.prepare("UPDATE booking_companions SET status = 'linked', linked_ms = ? WHERE id = ? AND status = 'invited'").bind(now, c.id),
    activityStmt(db, { at: now, actor: 'account', action: 'booking.companionLink', entityType: 'booking', entityId: c.booking_id, entityTitle: c.ref, summary: 'مرافق ربط الحجز بحسابه من رابط الإيميل' })
  ]));
  return { linked: true, already: r[0].meta.changes !== 1, ref: c.ref, event: c.title || '' };
}
