/*
 * «صوتك يهمنا» in the admin (docs/VOICE-MOVE-PLAN.md; the panel: apps-script/AdminVoice.html).
 *
 *   GET  /v1/admin/voice/messages?status=&type=&before=   voice.view   the list (newest first) + the counts
 *   POST /v1/admin/voice/messages/:id   { status?, note? } voice.manage
 *   POST /v1/admin/voice/messages/:id/delete               voice.manage
 *   GET  /v1/admin/voice/settings                          voice.view   { module }
 *   POST /v1/admin/voice/settings  { module }              voice.manage + the Primary Admin (production)
 *
 * complaint and prayer need voice.private as well (the Primary Admin's by default, lib/perms.js PRIMARY_DEFAULT):
 * without it they are left out of the list and the counts, and cannot be changed or deleted.
 */

import { ApiError } from '../lib/http.js';
import { limit } from '../lib/ratelimit.js';
import { retry } from '../lib/db.js';
import { activityStmt } from '../lib/activity.js';
import { heldScope } from '../lib/perms.js';
import { TYPES, PRIVATE_TYPES, STATUSES, TYPE_LABELS, messageView, cleanText } from './model.js';
import { forgetVoiceModule } from './public.js';

const ID = /^vm-[0-9a-f]{8,32}$/;
const PAGE = 50;

const bad = message => new ApiError('invalid', 'voice', { message });
const marks = list => list.map(() => '?').join(',');

async function seesPrivate(ctx) {
  return (await heldScope(ctx, 'voice.private')) !== '';
}

function act(ctx, action, m, summary, changes) {
  return activityStmt(ctx.env.DB, {
    actor: ctx.actor.email, actorName: ctx.actor.name, action, entityType: 'voice', entityId: m.id, entityTitle: (TYPE_LABELS[m.type] || '') + ' · ' + m.ref,
    summary, changes, severity: 'routine'
  });
}

/* GET /v1/admin/voice/messages */
export async function adminVoiceList(ctx) {
  await limit(ctx, 'voice.admin.read', ctx.actor.email, 120, 60);
  const db = ctx.env.DB;
  const url = new URL(ctx.request.url);
  const priv = await seesPrivate(ctx);
  const types = TYPES.filter(t => priv || !PRIVATE_TYPES.includes(t));
  const type = url.searchParams.get('type') || '';
  const status = url.searchParams.get('status') || '';
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;

  const where = ['type IN (' + marks(types) + ')', 'created_ms < ?'];
  const args = [...types, before];
  if (type) {
    if (!types.includes(type)) throw bad('النوع ده مش متاح.');
    where.push('type = ?'); args.push(type);
  }
  // «open» = everything not archived (the default view); a status = that status only
  if (status === 'open' || !status) where.push("status <> 'archived'");
  else if (STATUSES.includes(status)) { where.push('status = ?'); args.push(status); }
  else if (status !== 'all') throw bad('الحالة دي مش مفهومة.');

  const [rows, counts] = await retry(() => db.batch([
    db.prepare(`SELECT * FROM voice_messages WHERE ${where.join(' AND ')} ORDER BY created_ms DESC LIMIT ?`).bind(...args, PAGE),
    db.prepare(`SELECT type, status, COUNT(*) AS n FROM voice_messages WHERE type IN (${marks(types)}) GROUP BY type, status`).bind(...types)
  ]));
  const byStatus = { new: 0, seen: 0, done: 0, archived: 0 };
  const byType = {};
  for (const c of counts.results) {
    byStatus[c.status] = (byStatus[c.status] || 0) + c.n;
    if (c.status !== 'archived') byType[c.type] = (byType[c.type] || 0) + c.n;
  }
  const list = rows.results;
  return {
    messages: list.map(messageView),
    more: list.length === PAGE ? list[list.length - 1].created_ms : null,
    counts: { status: byStatus, type: byType },
    types, private: priv
  };
}

async function messageOf(ctx) {
  const id = String(ctx.params.id || '');
  if (!ID.test(id)) throw new ApiError('not_found', 'voice', { message: 'الرسالة دي مش موجودة.' });
  const m = await retry(() => ctx.env.DB.prepare('SELECT * FROM voice_messages WHERE id = ?').bind(id).first());
  if (!m) throw new ApiError('not_found', 'voice', { message: 'الرسالة دي مش موجودة.' });
  if (PRIVATE_TYPES.includes(m.type) && !(await seesPrivate(ctx))) throw new ApiError('denied', 'perm', { perm: 'voice.private' });
  return m;
}

/* POST /v1/admin/voice/messages/:id { status?, note? } */
export async function adminVoiceUpdate(ctx) {
  await limit(ctx, 'voice.admin', ctx.actor.email, 60, 60);
  const b = ctx.body || {};
  const m = await messageOf(ctx);
  const db = ctx.env.DB;
  const now = Date.now();
  const sets = [];
  const args = [];
  const fields = [];
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) throw bad('الحالة دي مش مفهومة.');
    if (b.status !== m.status) {
      sets.push('status = ?'); args.push(b.status); fields.push('status');
      if (b.status === 'done') { sets.push('handled_by = ?', 'handled_ms = ?'); args.push(ctx.actor.email, now); }
    }
  }
  if (b.note !== undefined) {
    const note = cleanText(b.note, 1000) || null;
    if (note !== (m.note || null)) { sets.push('note = ?'); args.push(note); fields.push('note'); }
  }
  if (!sets.length) return { message: messageView(m) };
  const words = { new: 'رجّعها جديدة', seen: 'علّمها اتشافت', done: 'علّمها اتعملت', archived: 'أرشفها' };
  const summary = fields.includes('status') ? words[b.status] : 'كتب ملاحظة';
  const r = await retry(() => db.batch([
    db.prepare(`UPDATE voice_messages SET ${sets.join(', ')} WHERE id = ?`).bind(...args, m.id),
    // seen is routine and frequent: not worth a line in «سجل النشاط»
    ...(fields.length === 1 && b.status === 'seen' ? [] : [act(ctx, 'voice.update', m, summary + ' في صوتك يهمنا', { fields })]),
    db.prepare('SELECT * FROM voice_messages WHERE id = ?').bind(m.id)
  ]));
  return { message: messageView(r[r.length - 1].results[0]) };
}

/* POST /v1/admin/voice/messages/:id/delete */
export async function adminVoiceDelete(ctx) {
  await limit(ctx, 'voice.admin', ctx.actor.email, 60, 60);
  const m = await messageOf(ctx);
  const db = ctx.env.DB;
  await retry(() => db.batch([
    db.prepare('DELETE FROM voice_messages WHERE id = ?').bind(m.id),
    act(ctx, 'voice.delete', m, 'مسح رسالة من صوتك يهمنا', { type: m.type })
  ]));
  return { deleted: m.id };
}

/* GET /v1/admin/voice/settings */
export async function adminVoiceSettings(ctx) {
  const row = await retry(() => ctx.env.DB.prepare("SELECT value FROM settings WHERE key = 'VOICE_MODULE'").first());
  return { module: !!row && row.value === '1' };
}

/* POST /v1/admin/voice/settings { module } — the Primary Admin's switch (staging: any admin, for the checks) */
export async function adminVoiceSettingsSave(ctx) {
  await limit(ctx, 'voice.admin', ctx.actor.email, 30, 60);
  const b = ctx.body || {};
  if (typeof b.module !== 'boolean') throw bad('القيمة مش مفهومة.');
  if (ctx.env.ENVIRONMENT === 'production' && ctx.actor.role !== 'primary') throw new ApiError('denied', 'primary only', { message: 'تشغيل وقفل صوتك يهمنا للأدمن الأساسي بس.' });
  const db = ctx.env.DB;
  const now = Date.now();
  await retry(() => db.batch([
    db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('VOICE_MODULE', ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
      .bind(b.module ? '1' : '0', now, ctx.actor.email),
    activityStmt(db, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'modules.voice', entityType: 'voice', entityId: 'module', entityTitle: 'صوتك يهمنا', summary: b.module ? 'شغّل صوتك يهمنا' : 'قفل صوتك يهمنا', severity: 'important' })
  ]));
  forgetVoiceModule();
  return { module: b.module };
}
