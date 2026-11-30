/*
 * «صوتك يهمنا» — the public routes (docs/VOICE-MOVE-PLAN.md). The page /your-voice-matters/ sends here.
 *
 *   GET  /v1/voice/state    → { on, turnstile }  (the switch VOICE_MODULE and the Turnstile site key)
 *   POST /v1/voice/submit   { requestKey, turnstile, type, profile: { name, phone }, … } → { ref }
 *
 * Order for a send (like the booking): switch → IP budget → shape → requestKey replay → validation →
 * Turnstile → one batch (the message + its activity row, which the notification router sends on).
 * The IP is only used for the budget (hashed in rate_limits), never stored with the message.
 * The activity row holds the type only: never the text, a name or a phone.
 */

import { ApiError } from '../lib/http.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { retry } from '../lib/db.js';
import { activityStmt } from '../lib/activity.js';
import { randomId } from '../lib/hash.js';
import { checkTurnstile, turnstileSiteKey } from '../book/turnstile.js';
import { checkItem, newRef, PRIVATE_TYPES, TYPE_LABELS } from './model.js';

const KEY = /^[A-Za-z0-9_.:-]{8,100}$/;

let moduleCache = { at: 0, on: false };

export async function voiceOn(env, now = Date.now()) {
  if (now - moduleCache.at < 10_000) return moduleCache.on;
  const row = await retry(() => env.DB.prepare("SELECT value FROM settings WHERE key = 'VOICE_MODULE'").first());
  moduleCache = { at: now, on: !!row && row.value === '1' };
  return moduleCache.on;
}
export function forgetVoiceModule() { moduleCache = { at: 0, on: false }; }

/* GET /v1/voice/state */
export async function voiceState(ctx) {
  return { on: await voiceOn(ctx.env), turnstile: turnstileSiteKey(ctx.env) };
}

/* the activity row the router turns into the servants' notification (worker/src/notify/catalog.js «voice.*») */
export function voiceActivity(db, row, at) {
  return activityStmt(db, {
    at, actor: 'visitor', actorName: 'زائر', action: PRIVATE_TYPES.includes(row.type) ? 'voice.private' : 'voice.new',
    // one entity for every message: the router groups a burst into one notification (catalog group)
    entityType: 'voice', entityId: 'voice', entityTitle: TYPE_LABELS[row.type], summary: 'رسالة جديدة في صوتك يهمنا: ' + TYPE_LABELS[row.type],
    changes: { type: row.type }, ref: row.id, severity: 'important'
  });
}

/* POST /v1/voice/submit */
export async function voiceSubmit(ctx) {
  if (!(await voiceOn(ctx.env))) throw new ApiError('disabled', 'voice off', { message: 'صوتك يهمنا مقفول دلوقتي. جرّب تاني بعد شوية.' });
  const ip = clientIp(ctx.request);
  await limit(ctx, 'voice.submit', ip, 6, 60);
  await limit(ctx, 'voice.submit.day', ip, 40, 86400);
  const body = ctx.body || {};
  if (!KEY.test(String(body.requestKey || ''))) throw new ApiError('bad', 'requestKey');
  const db = ctx.env.DB;

  const existing = await retry(() => db.prepare('SELECT ref FROM voice_messages WHERE request_key = ?').bind(body.requestKey).first());
  if (existing) return { ref: existing.ref, replay: true };

  const row = checkItem(body);
  await checkTurnstile(ctx, body.turnstile, ip);

  const now = Date.now();
  const id = randomId('vm-', 8);
  const ref = newRef(now, id.slice(3));
  const r = await retry(() => db.batch([
    db.prepare(`INSERT INTO voice_messages (id, ref, request_key, type, created_ms, identity, sender_name, sender_phone, wants_contact, contact_method,
        contact_address, person_name, person_phone, person_area, person_details, person_consent, participation_area, message, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'site') ON CONFLICT(request_key) DO NOTHING`).bind(
      id, ref, body.requestKey, row.type, now, row.identity, row.sender_name, row.sender_phone, row.wants_contact, row.contact_method,
      row.contact_address, row.person_name, row.person_phone, row.person_area, row.person_details, row.person_consent, row.participation_area, row.message),
    voiceActivity(db, { ...row, id }, now)
  ]));
  // a twin request won the race: its reply (the activity row above stays: a harmless extra line)
  if (r[0].meta.changes !== 1) {
    const twin = await retry(() => db.prepare('SELECT ref FROM voice_messages WHERE request_key = ?').bind(body.requestKey).first());
    return { ref: twin ? twin.ref : ref, replay: true };
  }
  return { ref };
}
