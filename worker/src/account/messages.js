/*
 * «ابعت رسالة»: a private message from the servants to one member (owner 2026-12-31), from their account in the panel.
 * In the site's bell while they are signed in, by email in their own name, or both. Only that member's session reads it.
 *
 * Member: GET  /v1/account/messages               the last 60 days
 *         POST /v1/account/messages/seen { ids }  the bell was opened with them in
 * Admin:  POST /v1/admin/participants/:id/message { key, title?, body, site, email } (participants.edit)
 *         POST /v1/admin/participants/:id/message/preview { title, body, words, site }  the email as it will arrive
 *         words: the email's other lines (notify/templates.js mailWords); {الاسم} in any text is this member's name.
 *
 * The activity log says that a message went, never its words.
 */
import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { limit } from '../lib/ratelimit.js';
import { randomId } from '../lib/hash.js';
import { memberEmailStmt, memberMailReady } from '../notify/member.js';
import { greetEmail, cleanWords, fillName } from '../notify/templates.js';
import { firstName } from './model.js';
import { gate } from './routes.js';
import { requireAccount } from './session.js';

export const MESSAGE_TITLE_MAX = 60;
export const MESSAGE_BODY_MAX = 1000;
export const MESSAGE_KEEP_MS = 365 * 24 * 3600000;
const SHOWN_MS = 60 * 24 * 3600000;
const DEFAULT_TITLE = 'رسالة ليك من خدام الأسرة';
const PID = /^p-[a-z0-9-]{1,40}$/;
const KEY = /^[A-Za-z0-9_-]{8,64}$/;
const invalid = (field, message) => new ApiError('invalid', field, { field, message });
const lines = v => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export async function adminParticipantMessage(ctx) {
  const db = ctx.env.DB;
  const b = ctx.body || {};
  const id = String(ctx.params.id);
  const p = PID.test(id) ? await retry(() => db.prepare('SELECT id, name, status, email, email_verified_at FROM participants WHERE id = ?').bind(id).first()) : null;
  if (!p || p.status === 'deleted') throw new ApiError('not_found', 'participant');
  const key = String(b.key || '');
  if (!KEY.test(key)) throw invalid('key', 'الطلب مش مفهوم.');
  const named = text => fillName(text, firstName(p.name));
  const title = lines(b.title).replace(/\n/g, ' ') || DEFAULT_TITLE;
  const body = lines(b.body);
  if (!body) throw invalid('body', 'اكتب الرسالة الأول.');
  if (title.length > MESSAGE_TITLE_MAX) throw invalid('title', 'العنوان طويل: أقصى حاجة ' + MESSAGE_TITLE_MAX + ' حرف.');
  if (body.length > MESSAGE_BODY_MAX) throw invalid('body', 'الرسالة طويلة: أقصى حاجة ' + MESSAGE_BODY_MAX + ' حرف.');
  const site = b.site === true;
  const email = b.email === true;
  if (!site && !email) throw invalid('site', 'اختار توصل منين: الموقع أو البريد أو الاتنين.');
  if (p.status !== 'active') throw invalid('status', 'الحساب ده موقوف، فالرسالة مش هتوصل.');
  if (email && !(p.email && p.email_verified_at)) throw invalid('email', 'بريده لسه مش متأكد. ابعتها على الموقع.');
  if (email && !(await memberMailReady(ctx.env))) throw new ApiError('disabled', 'mail', { message: 'البريد مش شغال دلوقتي. ابعتها على الموقع، أو استنى شوية.' });
  await limit(ctx, 'participants.message', ctx.actor.email, 40, 600);
  const now = Date.now();
  const msg = randomId('msg-', 10);
  const made = 'EXISTS (SELECT 1 FROM member_messages WHERE id = ?)';
  const r = await retry(() => db.batch([
    db.prepare('INSERT OR IGNORE INTO member_messages (id, participant_id, title, body, site, email, by, by_name, at_ms, words, idem_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(msg, id, named(title), named(body), site ? 1 : 0, email ? 1 : 0, ctx.actor.email, ctx.actor.name || null, now, email ? cleanWords(b.words, 'personal') : null, id + ':' + key),
    db.prepare(`INSERT INTO activity (id, at, cairo, actor, actor_name, action, entity_type, entity_id, summary)
      SELECT ?, ?, ?, ?, ?, 'participant.message', 'participant', ?, 'بعت رسالة خاصة لحساب' WHERE ${made}`).bind(randomId('act-'), now, cairoText(now), ctx.actor.email, ctx.actor.name || null, id, msg),
    ...(email ? [memberEmailStmt(db, { kind: 'msg.own', participantId: id, entityType: 'message', entityId: msg, dedupeKey: 'msg:' + msg, now, guard: made, guardBinds: [msg] })] : [])
  ]));
  return { sent: true, site, email, already: r[0].meta.changes !== 1 };
}

export async function adminMessagePreview(ctx) {
  await limit(ctx, 'participants.message.preview', ctx.actor.email, 120, 60);
  const id = String(ctx.params.id);
  const p = PID.test(id) ? await retry(() => ctx.env.DB.prepare("SELECT name FROM participants WHERE id = ? AND status <> 'deleted'").bind(id).first()) : null;
  if (!p) throw new ApiError('not_found', 'participant');
  const b = ctx.body || {};
  const m = greetEmail({ name: firstName(p.name), words: cleanWords(b.words, 'personal'), title: lines(b.title).slice(0, MESSAGE_TITLE_MAX) || DEFAULT_TITLE, body: lines(b.body).slice(0, MESSAGE_BODY_MAX) || 'الكلام بيظهر هنا', own: true, personal: true, bell: b.site === true });
  return { subject: m.subject, html: m.html };
}

/* the panel's list for one person: what was sent, and whether they saw it on the site */
export const messagesStmt = (db, id) => db.prepare(`SELECT m.*, (SELECT o.status FROM member_outbox o WHERE o.dedupe_key = 'msg:' || m.id) AS mail FROM member_messages m WHERE m.participant_id = ? ORDER BY m.at_ms DESC LIMIT 50`).bind(id);
export const messageView = m => ({ id: m.id, title: m.title, body: m.body, site: !!m.site, email: !!m.email, mail: m.mail || null, by: m.by_name || m.by, at: m.at_ms, seenAt: m.seen_ms });

export async function accountMessages(ctx) {
  const { account } = await requireAccount(ctx, await gate(ctx));
  const { results } = await retry(() => ctx.env.DB.prepare('SELECT id, title, body, at_ms, seen_ms FROM member_messages WHERE participant_id = ? AND site = 1 AND at_ms > ? ORDER BY at_ms DESC LIMIT 20').bind(account.id, Date.now() - SHOWN_MS).all());
  return { messages: results.map(m => ({ id: m.id, title: m.title, body: m.body, stamp: cairoText(m.at_ms).slice(0, 16).replace(' ', 'T'), seen: !!m.seen_ms })) };
}

export async function accountMessagesSeen(ctx) {
  const { account } = await requireAccount(ctx, await gate(ctx));
  const ids = (Array.isArray((ctx.body || {}).ids) ? ctx.body.ids : []).map(String).filter(x => /^msg-[a-z0-9]{4,40}$/.test(x)).slice(0, 20);
  if (ids.length) await retry(() => ctx.env.DB.prepare(`UPDATE member_messages SET seen_ms = ? WHERE participant_id = ? AND seen_ms IS NULL AND id IN (${ids.map(() => '?').join(',')})`).bind(Date.now(), account.id, ...ids).run());
  return { seen: true };
}
