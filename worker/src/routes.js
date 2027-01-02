/*
 * Route table. Each route: method, path (":id" params), auth ('public' |
 * 'admin' | 'sync'), raw (an upload body, with maxBytes) — everything else is
 * JSON. Booking routes join here in the pilot, behind the BOOKING_MODULE
 * switch (settings table).
 */

import { ApiError, fileResponse } from './lib/http.js';
import { queryActivity, activityStmt, forwardedStmt } from './lib/activity.js';
import { begin, finishStmt, abandon, idempotencyKey } from './lib/idempotency.js';
import { limit, clientIp } from './lib/ratelimit.js';
import { retry } from './lib/db.js';
import { sha256Bytes } from './lib/hash.js';
import { putProof, readProof, deleteProof, sweepProofs } from './lib/proofs.js';
import { PROOF_MAX_BYTES } from './lib/image.js';
import { verifySync, syncStampStmt } from './lib/sync.js';
import { grantsSnapshot } from './lib/perms.js';
import { accountsList, accountAdd, accountUpdate, accountRemove, accountSignOut, accountPrimary, accountServant, accountsEnforce } from './lib/accounts.js';
import { sessionStart, sessionResume, sessionRenew, sessionEnd, sessionPark, sessionHeartbeat, syncSession } from './admin/session.js';
import { deviceTrust, deviceForget, deviceSignIn } from './admin/devices.js';
import { adminMe, adminRename, adminAskAccess } from './admin/me.js';
import { adminPrefsSave } from './admin/prefs.js';
import { adminAvatars, adminAvatarSave, adminAvatarDelete } from './admin/avatar.js';
import { activityManage, activityManagePreview, activityManageArchive, activityManageArchiveRead, activityManageDelete } from './admin/activity-manage.js';
import { notifyClaim } from './notify/claim.js';
import { tokenHealth } from './notify/email.js';
import { diagMailSample } from './notify/samples.js';
import { bookPayRequest, bookPayRequestWithdraw, adminClaimReject } from './book/claims.js';
import { notifySettingsGet, notifySettingsSave, notifyMeGet, notifyMeSave, notifyStatus, notifyDismiss } from './notify/settings.js';
import { housekeeping, blankPhones } from './scheduled.js';
import { makeJob } from './jobs.js';
import { bookState, bookProof, bookSubmit, bookStatus, bookWithdraw } from './book/public.js';
import {
  adminModule, adminModuleSet, adminEvents, adminEventRefresh, adminBookings, adminBooking, adminCreate, adminConfirm,
  adminReject, adminCancel, adminReopen, adminUpdate, adminPaymentAdd, adminPaymentVoid, adminCancelAll, adminSummary, adminExport, adminReport, adminLock, adminUnlock, proofTarget, adminHandovers, adminHandoverAdd, adminHandoverVoid, adminFinance, adminReminders, adminReminderAdd, adminNotifyBookers, adminEventPurge, adminServantPurge
} from './book/admin.js';
import { rowFromJson, saveRow } from './book/event.js';
import { syncBookNews, diagNews } from './book/news.js';
import { syncPayDest, bookPay } from './book/pay.js';
import { syncPublish, publicContent, publicPage, publicEvent, publicComp, publicIcs, PUBLISH_MAX_BYTES } from './publish.js';
import { shadowCheck, shadowStatus } from './publish-shadow.js';
import { mirrorStatus } from './publish-mirror.js';
import { publishRevisions, publishRestore } from './publish-restore.js';
import { syncContentImport, syncContentExport, syncContentNotify, adminDrafts, adminDraftsExport, adminDraftsStatus, adminReviewInput, IMPORT_MAX_BYTES } from './content/routes.js';
import { adminContentCall, adminMediaUpload, MEDIA_UPLOAD_MAX_BYTES } from './content/runtime.js';
import { syncCompSig } from './content/comps.js';
import { syncMediaCopy, adminMediaStatus, adminMediaFile } from './content/media.js';
import {
  adminParticipants, adminParticipantsReview, adminParticipantsExport, adminParticipantCreate, adminParticipant, adminParticipantProfile, adminParticipantEmail, adminParticipantPhone,
  adminParticipantDob, adminParticipantEligibility, adminParticipantRole, adminParticipantViewPassword, adminParticipantResetPassword, adminParticipantBlock, adminParticipantUnblock, adminParticipantRevoke, adminParticipantAvatarDelete,
  adminParticipantResend, adminParticipantSettings, adminParticipantSettingsSave
} from './account/admin.js';
import { adminSeasonDetails, adminSeasonPart } from './points/season.js';
import { adminPointsAdjust, adminPointsLog, adminPointsTransfer, adminSeasons, adminSeasonSave, adminSeasonPreview, adminSeasonClose } from './points/ledger.js';
import { adminBookingLink } from './book/account.js';
import { compStart, compSubmit, compResult, compMe, syncCompLive } from './comp/runtime.js';
import { pushSubscribe, pushUnsubscribe, adminPushSubscribe, adminPushUnsubscribe, adminPushDevices, adminPushRemove } from './push/devices.js';
import { adminPushCheck, adminPushTest } from './push/send.js';
import { publicRoute } from './route.js';
import { pushReceipt } from './push/receipt.js';
import { pushRemind } from './push/remind.js';
import { breadFileIndex, breadFileDay, breadFileFeasts, breadFileOccasions, breadFilePraises, breadToday, breadOpen, breadSlots, breadMe, breadReflect, breadReflectEdit, breadReflectDelete } from './bread/public.js';
import {
  adminBreadPrograms, adminBreadCreate, adminBreadTopics, adminBreadTopicList, adminBreadActivate, adminBreadStop, adminBreadDelete, adminBreadStats, adminBreadReflections,
  adminBreadSettings, adminBreadSettingsSave, adminBreadSuggest, adminBreadFeasts, adminBreadFeastsGet, UPLOAD_MAX_BYTES as BREAD_UPLOAD_MAX_BYTES
} from './bread/admin.js';
import { talkFeed, talkComments, talkFace, talkReact, talkMine, talkComment, talkCommentDelete } from './bread/talk.js';
import { adminTalk, adminTalkDelete, adminTalkClear, adminTalkLock, adminTalkStay } from './bread/talk-admin.js';
import { breadDaily } from './bread/alerts.js';
import { filmFile, filmsPublicState, filmView } from './films/films.js';
import { appLatest, appFile, adminApp } from './app/android.js';
import { gamesPeek, gamesJoin, gamesWith, gamesScreen, gamesSocket } from './games/public.js';
import { PIC_MAX_BYTES, adminGamePic, gamesPic } from './games/pics.js';
import { hostMe, hostSignin, hostSignout, hostLibrary, hostGame, hostCreate, hostTicket, hostPin } from './games/host.js';
import {
  adminGames, adminGame, adminGameCreate, adminGameSave, adminGamePublish, adminGameArchive, adminHostAdd, adminHostSave, adminHostReset, adminSessionEnd, DRAFT_MAX_BYTES
} from './games/admin.js';
import { adminSession, adminSessionPeople, adminSessionPoints } from './games/rewards.js';
import { adminTutorials, tutorialFile } from './tutorials/tutorials.js';
import { adminFilms, adminFilmSave, adminFilmUpload, adminFilmFiles, FILM_UPLOAD_MAX_BYTES } from './films/admin.js';
import { notesRecent, notesOptout, adminNotify, adminNotifySave, adminNotifyRule, adminNotifyTest } from './bread/notes.js';
import { voiceState, voiceSubmit } from './voice/public.js';
import { ordisState, ordisHello, ordisChat } from './ordis/public.js';
import { ordisLines } from './ordis/fresh.js';
import { adminOrdis, adminOrdisSave, adminOrdisTest } from './ordis/admin.js';
import { adminOrdisTalks, adminOrdisTalk, adminOrdisTalksSave } from './ordis/talk.js';
import { adminVoiceList, adminVoiceUpdate, adminVoiceDelete, adminVoiceSettings, adminVoiceSettingsSave } from './voice/admin.js';
import {
  adminSaintsList, adminSaintsSave, adminSaintsDelete, adminSaintsRestoreItem, adminSaintsRevert, adminSaintsReview, adminSaintsPublish,
  adminSaintsHistory, adminSaintsRestore, adminSaintsFeasts, SAINTS_ITEM_MAX_BYTES
} from './bread/saints-admin.js';
import { greetRecent, adminGreet, adminGreetSave, adminGreetFeast, adminGreetTest, adminGreetPreview, adminGreetPeople, adminGreetSend } from './greet/greet.js';
import { adminPushState, adminPushSend } from './push/screen.js';
import { adminReach, adminReachSave, adminReachSend } from './push/reach.js';
import { adminToolGithub, adminToolMedia, adminToolMaps, adminToolFetchMedia, adminToolLiveStage, adminToolMigration, adminToolMigrate, adminToolAdmins } from './admin/tools.js';
import { adminPushAuto, adminPushSchedule, adminPushScheduleCancel } from './push/schedule.js';
import { adminComps, adminCompBadges, adminCompSubmissions, adminCompSubmission, adminCompGrade, adminCompVoid, adminCompRegrade } from './comp/admin.js';
import { shopRedeem, shopCancel, adminStoreItems, adminStoreItemSave, adminStoreItemDelete, adminRedemptions, adminRedemptionStatus, adminStoreSchedule, adminStoreScheduleSave, syncStoreImport } from './store/shop.js';
import { accountSummary } from './account/summary.js';
import { adminParticipantMessage, adminMessagePreview, accountMessages, accountMessagesSeen } from './account/messages.js';
import { appCode, appRedeem } from './account/handoff.js';
import { accountGoogle } from './account/google.js';
import {
  accountAttendance, attendanceLook, attendanceRecord, attendanceUndo, attendancePeople, attendanceFace,
  adminAttendance, adminAttendanceAdd, adminAttendanceRemove, adminAttendancePoints, adminAttendanceSettings
} from './account/attendance.js';
import { AVATAR_MAX_BYTES, accountAvatarSave, accountAvatarRead, accountAvatarDelete, adminAvatarRead } from './account/avatar.js';
import { accountOnboarded, accountConfig, accountSignin, accountRegisterStart, accountRegisterVerify, accountMe, accountBookingsList, accountBookingsLink, accountCompanionConfirm, accountPoints, accountSecurity, accountPrefs, accountPrefsSave, accountLogout, accountForgot, accountForgotVerify } from './account/routes.js';

/* GET /v1/admin/publish/status — the last publishes + the shadow gate (docs/PUBLISH-SEPARATION-PLAN.md P2-2) */
async function publishStatus(ctx) {
  return { ...(await shadowStatus(ctx.env.DB)), mirror: await mirrorStatus(ctx.env) };
}

/* POST /v1/admin/publish/shadow-check { seed } — one comparison now (seed: copy files D1 lacks from the site) */
async function publishShadowCheck(ctx) {
  await limit(ctx, 'publish.shadow', ctx.actor.email, 6, 60);
  return shadowCheck(ctx.env, { fetchImpl: ctx.fetch, seed: ctx.body && ctx.body.seed === true, settle: false });
}

export const VERSION = '0.3.0';

async function health(ctx) {
  return { service: 'athanasios-api', env: ctx.env.ENVIRONMENT || 'unknown', version: VERSION, colo: ctx.colo, time: Date.now() };
}

async function healthDeep(ctx) {
  await limit(ctx, 'health', clientIp(ctx.request), 30, 60);
  const t0 = Date.now();
  const db = await retry(() => ctx.env.DB.prepare(
    "SELECT (SELECT COUNT(*) FROM d1_migrations) AS migrations, (SELECT COUNT(*) FROM admins WHERE active = 1) AS admins, (SELECT value FROM settings WHERE key = 'SYNC_TS_admins') AS adminsSync"
  ).first()).catch(() => null);
  const dbMs = Date.now() - t0;
  let storage = 'not-configured';
  if (ctx.env.PROOFS) {
    // a read of a key that never exists: proves the binding and permission, writes nothing
    try { await ctx.env.PROOFS.head('health/never-exists'); storage = 'ok'; } catch { storage = 'error'; }
  }
  return {
    db: db ? { ok: true, ms: dbMs, migrations: db.migrations } : { ok: false },
    admins: db ? { active: db.admins, syncedAt: db.adminsSync ? Number(db.adminsSync) : null } : null,
    storage,
    queue: ctx.env.JOBS ? 'bound' : 'not-configured',
    googleClient: !!ctx.env.GOOGLE_CLIENT_ID,
    version: VERSION
  };
}

async function whoami(ctx) {
  return { email: ctx.actor.email, name: ctx.actor.name, role: ctx.actor.role };
}

/* GET /v1/admin/activity?limit&before&actor&family&section&from&to&id&view=log — the unified «سجل النشاط» (lib/activity.js) */
async function activity(ctx) {
  const q = Object.fromEntries(['limit', 'before', 'actor', 'family', 'section', 'from', 'to', 'id', 'view'].map(k => [k, ctx.url.searchParams.get(k) || '']));
  return retry(() => queryActivity(ctx.env.DB, q));
}

/*
 * Diagnostics for the foundation (admin only): one idempotent write — an
 * activity row + a background job — exactly once per Idempotency-Key.
 */
async function diagEcho(ctx) {
  const key = idempotencyKey(ctx.request);
  const scope = 'diag.echo:' + ctx.actor.email;
  const started = await begin(ctx.env.DB, scope, key, ctx.body);
  if (started.replay) return { __replay: started.replay };
  try {
    const ref = key.slice(0, 40);
    const body = { echo: String(ctx.body.note || '').slice(0, 80), ref };
    await retry(() => ctx.env.DB.batch([
      activityStmt(ctx.env.DB, { id: 'act-e' + ref.replace(/[^A-Za-z0-9]/g, '').slice(0, 30), orIgnore: true, actor: ctx.actor.email, actorName: ctx.actor.name, action: 'diag.echo', summary: 'foundation check' }),
      finishStmt(ctx.env.DB, started.claim, 200, { ok: true, ...body })
    ]));
    if (ctx.env.JOBS) ctx.defer(ctx.env.JOBS.send(makeJob('diag.ping', { ref })));
    return body;
  } catch (err) {
    await abandon(ctx.env.DB, started.claim).catch(() => {});
    throw err;
  }
}

/* ---------------- private proofs (R2) ---------------- */

const TEST_RETENTION_MAX_MS = 24 * 3600 * 1000;

/*
 * POST /v1/admin/proofs?purpose=test   body: the image bytes (webp/jpeg)
 * Until the booking pilot, only `test` proofs can be uploaded here; the
 * booking routes will call putProof() themselves with a booking/payment id.
 */
async function proofUpload(ctx) {
  await limit(ctx, 'proof.upload', ctx.actor.email, 60, 60);
  const key = idempotencyKey(ctx.request);
  const purpose = ctx.url.searchParams.get('purpose') || '';
  if (!['test', 'booking', 'payment'].includes(purpose)) throw new ApiError('bad', 'purpose');
  // a booking's proof: kept until the event's end + 60 days (EVENTS.md §10)
  const target = purpose === 'test' ? null : await proofTarget(ctx, ctx.url.searchParams.get('bookingId'));

  // staging only: a short retention so the cleanup can be tested
  let deleteAfterMs = target ? target.deleteAfterMs : null;
  const testRetention = Number(ctx.request.headers.get('x-test-retention-ms') || 0);
  if (testRetention) {
    if (ctx.env.ENVIRONMENT !== 'staging' || testRetention < 0 || testRetention > TEST_RETENTION_MAX_MS) throw new ApiError('bad', 'x-test-retention-ms');
    deleteAfterMs = Date.now() + testRetention;
  }

  const started = await begin(ctx.env.DB, 'proof.upload:' + ctx.actor.email, key, { sha: await sha256Bytes(ctx.raw), purpose, testRetention, bookingId: target ? target.bookingId : null });
  if (started.replay) return { __replay: started.replay };
  try {
    const out = await putProof(ctx.env, {
      bytes: ctx.raw, purpose, bookingId: target ? target.bookingId : null, by: ctx.actor.email, deleteAfterMs,
      extra: ({ proof, duplicates }) => [
        activityStmt(ctx.env.DB, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'proof.upload', entityType: 'proof', entityId: proof.id, summary: purpose + ' · ' + proof.bytes + ' bytes' }),
        finishStmt(ctx.env.DB, started.claim, 200, { ok: true, proof, duplicates })
      ]
    });
    return out;
  } catch (err) {
    await abandon(ctx.env.DB, started.claim).catch(() => {});
    throw err;
  }
}

/* GET /v1/admin/proofs/:id → the bytes, streamed; no public URL ever exists */
async function proofRead(ctx) {
  await limit(ctx, 'proof.read', ctx.actor.email, 300, 60);
  const { row, obj } = await readProof(ctx.env, ctx.params.id);
  return { __response: fileResponse(ctx, obj.body, { contentType: row.mime, length: row.bytes, filename: row.id + (row.mime === 'image/webp' ? '.webp' : '.jpg') }) };
}

/* DELETE /v1/admin/proofs/:id → file gone, row kept with deleted_at */
async function proofDelete(ctx) {
  const out = await deleteProof(ctx.env, ctx.params.id, ctx.actor.email);
  if (out.deleted) {
    await retry(() => activityStmt(ctx.env.DB, { actor: ctx.actor.email, actorName: ctx.actor.name, action: 'proof.delete', entityType: 'proof', entityId: out.proof.id, summary: out.proof.purpose }).run());
  }
  return out;
}

/* POST /v1/admin/diag/housekeeping → what the daily cron does, now */
async function diagHousekeeping(ctx) {
  await limit(ctx, 'housekeeping', ctx.actor.email, 6, 60);
  const opts = {};
  if (ctx.env.ENVIRONMENT === 'staging' && ctx.body && Number.isFinite(ctx.body.orphanAgeMs)) opts.orphanAgeMs = Math.max(0, ctx.body.orphanAgeMs);
  const removed = await housekeeping(ctx.env);
  const proofs = await sweepProofs(ctx.env, opts);
  // «خبزنا اليومي»'s daily part (alerts + retention), as the daily cron runs it
  const bread = await breadDaily(ctx.env);
  return { removed, proofs, bread };
}

/* ---------------- Apps Script → Worker sync ---------------- */

const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/;

/*
 * POST /v1/sync/admins  (signed by Apps Script, lib/sync.js)
 * body: { admins: [{ email, name, primary }] }
 * Phase 1.5: D1 owns admins + grants («الصلاحيات», lib/accounts.js) and Apps
 * Script mirrors D1 (apps-script/Grants.gs). An older Apps Script still pushing
 * here only refreshes the names of existing rows (and, on a D1 without any
 * Primary Admin yet, marks the listed primary): it never adds, removes,
 * re-activates or demotes anyone.
 */
async function syncAdmins(ctx) {
  await limit(ctx, 'sync', clientIp(ctx.request), 30, 60);
  const raw = new TextDecoder().decode(ctx.raw);
  const { body, ts } = await verifySync(ctx.env, ctx.request, raw, 'admins');
  const list = Array.isArray(body.admins) ? body.admins : null;
  if (!list || !list.length || list.length > 50) throw new ApiError('bad', 'admins');
  const admins = list.map(a => ({ email: String(a.email || '').trim().toLowerCase(), name: String(a.name || '').slice(0, 80), primary: a.primary === true }));
  if (admins.some(a => !EMAIL_RE.test(a.email))) throw new ApiError('bad', 'email');
  if (admins.filter(a => a.primary).length > 1) throw new ApiError('bad', 'primary');

  const db = ctx.env.DB;
  const stmts = admins.filter(a => a.name).map(a => db.prepare('UPDATE admins SET name = ? WHERE email = ?').bind(a.name, a.email));
  const primary = admins.find(a => a.primary);
  if (primary) stmts.push(db.prepare("UPDATE admins SET role = 'primary' WHERE email = ? AND active = 1 AND NOT EXISTS (SELECT 1 FROM admins WHERE role = 'primary')").bind(primary.email));
  stmts.push(syncStampStmt(db, 'admins', ts));
  stmts.push(activityStmt(db, { actor: 'apps-script', action: 'admins.sync', entityType: 'admins', summary: admins.length + ' listed (names only)', source: 'apps-script' }));
  await retry(() => db.batch(stmts));
  return { active: await retry(() => db.prepare('SELECT COUNT(*) AS n FROM admins WHERE active = 1').first('n')) };
}

/*
 * POST /v1/sync/grants  (signed by Apps Script, lib/sync.js) → the grants snapshot
 * D1 owns admins + grants from Phase 1.5 (BOOKING-PHASE1-COMPLETION-PLAN §4.3): Apps
 * Script pulls this, caches it 60 s, keeps a last-good copy (apps-script/Grants.gs).
 */
async function syncGrants(ctx) {
  await limit(ctx, 'sync.grants', clientIp(ctx.request), 120, 60);
  const raw = new TextDecoder().decode(ctx.raw);
  const { ts } = await verifySync(ctx.env, ctx.request, raw, 'grants');
  await retry(() => syncStampStmt(ctx.env.DB, 'grants', ts).run());
  return grantsSnapshot(ctx.env.DB);
}

/*
 * POST /v1/sync/activity  (signed by Apps Script; apps-script/WorkerSync.gs activityForward_)
 * body: { rows: [{ id, at, cairo, actor, actorName, action, type, entityId, title, summary, changes, ref, count, device, severity }] }
 * Upserts by id (lib/activity.js forwardedStmt): resends and merged rows never duplicate.
 */
const ACT_ID = /^act-[0-9a-f]{12}$/;
const ACT_NAME = /^[a-z][a-zA-Z._]{1,59}$/;
async function syncActivity(ctx) {
  await limit(ctx, 'sync.activity', clientIp(ctx.request), 60, 60);
  const raw = new TextDecoder().decode(ctx.raw);
  const { body, ts } = await verifySync(ctx.env, ctx.request, raw, 'activity');
  const rows = Array.isArray(body.rows) ? body.rows : null;
  if (!rows || rows.length > 250) throw new ApiError('bad', 'rows');
  for (const r of rows) {
    if (!r || !ACT_ID.test(String(r.id)) || !Number.isFinite(Number(r.at)) || Number(r.at) <= 0 || !ACT_NAME.test(String(r.action)) || !r.actor) throw new ApiError('bad', 'row');
    r.at = Number(r.at);
  }
  const db = ctx.env.DB;
  await retry(() => db.batch([...rows.map(r => forwardedStmt(db, r)), syncStampStmt(db, 'activity', ts)]));
  return { stored: rows.length };
}

/*
 * STAGING ONLY: the hourly Gmail token check, now. simulate: 'revoked' runs it with a
 * refresh token Google refuses (as after a password change) — the real secret is
 * never touched; the next plain call (or the next hour) restores the health.
 */
async function diagGmailHealth(ctx) {
  if (ctx.env.ENVIRONMENT !== 'staging') throw new ApiError('notfound');
  const simulate = ctx.body && ctx.body.simulate === 'revoked';
  return { simulated: simulate, health: await tokenHealth(simulate ? { ...ctx.env, GMAIL_REFRESH_TOKEN: 'revoked-rehearsal' } : ctx.env) };
}

/* STAGING ONLY: store an event definition directly (tests own it; the site is never read for it) */
async function diagEventFixture(ctx) {
  if (ctx.env.ENVIRONMENT !== 'staging') throw new ApiError('notfound');
  const row = rowFromJson(ctx.body, 'fixture');
  if (row.withdrawn) throw new ApiError('bad', 'withdrawn');
  await saveRow(ctx.env, row);
  return { id: row.id, slug: row.slug, online: !!row.online };
}

/*
 * STAGING ONLY: the phone retention (scheduled.js blankPhones) for ONE event,
 * as if run at `atMs` — so the 12-month rule is checked without waiting.
 */
async function diagRetention(ctx) {
  if (ctx.env.ENVIRONMENT !== 'staging') throw new ApiError('notfound');
  const eventId = String(ctx.body.eventId || '');
  if (!/^evt-[a-z0-9-]{2,60}$/.test(eventId)) throw new ApiError('bad', 'eventId');
  const at = Number(ctx.body.atMs);
  if (!Number.isFinite(at)) throw new ApiError('bad', 'atMs');
  return { blanked: await blankPhones(ctx.env, at, { eventId }) };
}

export const ROUTES = [
  { method: 'GET', path: '/v1/health', auth: 'public', handler: health },
  { method: 'GET', path: '/v1/health/deep', auth: 'public', handler: healthDeep },
  { method: 'GET', path: '/v1/admin/whoami', auth: 'admin', handler: whoami },
  { method: 'GET', path: '/v1/admin/activity', auth: 'admin', handler: activity },
  // Phase 8 A6: «إدارة السجل» (activity.manage)
  { method: 'GET', path: '/v1/admin/activity/manage', auth: 'admin', handler: activityManage },
  { method: 'POST', path: '/v1/admin/activity/manage/preview', auth: 'admin', maxBytes: 1024, handler: activityManagePreview },
  { method: 'POST', path: '/v1/admin/activity/manage/archive', auth: 'admin', maxBytes: 1024, handler: activityManageArchive },
  { method: 'GET', path: '/v1/admin/activity/manage/archive/:id', auth: 'admin', handler: activityManageArchiveRead },
  { method: 'POST', path: '/v1/admin/activity/manage/delete', auth: 'admin', maxBytes: 1024, handler: activityManageDelete },
  { method: 'POST', path: '/v1/admin/diag/echo', auth: 'admin', handler: diagEcho },
  { method: 'POST', path: '/v1/admin/diag/housekeeping', auth: 'admin', handler: diagHousekeeping },
  { method: 'POST', path: '/v1/admin/proofs', auth: 'admin', raw: true, maxBytes: PROOF_MAX_BYTES, handler: proofUpload },
  { method: 'GET', path: '/v1/admin/proofs/:id', auth: 'admin', handler: proofRead },
  { method: 'DELETE', path: '/v1/admin/proofs/:id', auth: 'admin', handler: proofDelete },
  { method: 'GET', path: '/v1/admin/accounts', auth: 'admin', handler: accountsList },
  { method: 'POST', path: '/v1/admin/accounts', auth: 'admin', maxBytes: 8 * 1024, handler: accountAdd },
  { method: 'POST', path: '/v1/admin/accounts/enforce', auth: 'admin', maxBytes: 256, handler: accountsEnforce },
  { method: 'POST', path: '/v1/admin/accounts/:email', auth: 'admin', maxBytes: 8 * 1024, handler: accountUpdate },
  { method: 'POST', path: '/v1/admin/accounts/:email/remove', auth: 'admin', handler: accountRemove },
  { method: 'POST', path: '/v1/admin/accounts/:email/name', auth: 'admin', maxBytes: 1024, handler: adminRename },
  { method: 'POST', path: '/v1/admin/me/ask-access', auth: 'admin', maxBytes: 512, handler: adminAskAccess },
  { method: 'GET', path: '/v1/admin/avatars', auth: 'admin', handler: adminAvatars },
  { method: 'POST', path: '/v1/admin/me/avatar', auth: 'admin', maxBytes: 300 * 1024, handler: adminAvatarSave },
  { method: 'POST', path: '/v1/admin/me/avatar/delete', auth: 'admin', maxBytes: 256, handler: adminAvatarDelete },
  { method: 'POST', path: '/v1/admin/accounts/:email/signout', auth: 'admin', maxBytes: 256, handler: accountSignOut },
  // owner 2026-12-24: another Primary Admin; the linked servant (a Primary Admin links themself)
  { method: 'POST', path: '/v1/admin/accounts/:email/primary', auth: 'admin', maxBytes: 256, handler: accountPrimary },
  { method: 'POST', path: '/v1/admin/accounts/:email/servant', auth: 'admin', maxBytes: 256, handler: accountServant },
  { method: 'GET', path: '/v1/admin/me', auth: 'admin', handler: adminMe },
  // Phase 8 A1: the admin's own look of the panel (admin/prefs.js)
  { method: 'POST', path: '/v1/admin/me/prefs', auth: 'admin', maxBytes: 1024, handler: adminPrefsSave },

  // Phase 3 admin platform (admin/session.js, docs/ADMIN-PLATFORM-PLAN.md): off until ADMIN_PLATFORM = '1'
  { method: 'POST', path: '/v1/admin/session/start', auth: 'admin', anySession: true, maxBytes: 2048, handler: sessionStart },
  { method: 'POST', path: '/v1/admin/session/resume', auth: 'admin', anySession: true, maxBytes: 2048, handler: sessionResume },
  { method: 'POST', path: '/v1/admin/session/heartbeat', auth: 'admin', needSession: true, maxBytes: 4096, handler: sessionHeartbeat },
  { method: 'POST', path: '/v1/admin/session/renew', auth: 'admin', anySession: true, maxBytes: 1024, handler: sessionRenew },
  { method: 'POST', path: '/v1/admin/session/end', auth: 'admin', anySession: true, handler: sessionEnd },
  { method: 'POST', path: '/v1/admin/devices/trust', auth: 'admin', anySession: true, maxBytes: 1024, handler: deviceTrust },
  { method: 'POST', path: '/v1/admin/devices/forget', auth: 'admin', anySession: true, maxBytes: 1024, handler: deviceForget },
  { method: 'POST', path: '/v1/public/device/sign-in', auth: 'public', maxBytes: 2048, handler: deviceSignIn },
  { method: 'POST', path: '/v1/admin/session/park', auth: 'public', raw: true, maxBytes: 4096, handler: sessionPark },
  { method: 'POST', path: '/v1/sync/session', auth: 'sync', raw: true, maxBytes: 4096, handler: syncSession },
  { method: 'GET', path: '/v1/admin/notify/settings', auth: 'admin', handler: notifySettingsGet },
  { method: 'POST', path: '/v1/admin/notify/settings', auth: 'admin', maxBytes: 64 * 1024, handler: notifySettingsSave },
  { method: 'GET', path: '/v1/admin/notify/me', auth: 'admin', handler: notifyMeGet },
  { method: 'POST', path: '/v1/admin/notify/me', auth: 'admin', maxBytes: 32 * 1024, handler: notifyMeSave },
  { method: 'GET', path: '/v1/admin/notify/status', auth: 'admin', handler: notifyStatus },
  { method: 'POST', path: '/v1/admin/notify/outbox/:id/dismiss', auth: 'admin', handler: notifyDismiss },
  { method: 'POST', path: '/v1/sync/admins', auth: 'sync', raw: true, maxBytes: 16 * 1024, handler: syncAdmins },
  { method: 'POST', path: '/v1/admin/diag/event-fixture', auth: 'admin', handler: diagEventFixture },
  { method: 'POST', path: '/v1/admin/diag/gmail-health', auth: 'admin', handler: diagGmailHealth },
  { method: 'POST', path: '/v1/admin/diag/mail-sample', auth: 'admin', handler: diagMailSample },
  { method: 'POST', path: '/v1/admin/diag/retention', auth: 'admin', handler: diagRetention },
  { method: 'GET', path: '/v1/admin/diag/book-news', auth: 'admin', handler: diagNews },
  { method: 'POST', path: '/v1/sync/book-news', auth: 'sync', raw: true, maxBytes: 4 * 1024, handler: syncBookNews },
  { method: 'POST', path: '/v1/sync/notify-claim', auth: 'sync', raw: true, maxBytes: 32 * 1024, handler: notifyClaim },
  { method: 'POST', path: '/v1/sync/activity', auth: 'sync', raw: true, maxBytes: 512 * 1024, handler: syncActivity },
  { method: 'POST', path: '/v1/sync/grants', auth: 'sync', raw: true, maxBytes: 1024, handler: syncGrants },
  { method: 'POST', path: '/v1/sync/pay-dest', auth: 'sync', raw: true, maxBytes: 64 * 1024, handler: syncPayDest },

  // published content (Phase 2, docs/PUBLISH-SEPARATION-PLAN.md §5)
  { method: 'POST', path: '/v1/sync/publish', auth: 'sync', raw: true, maxBytes: PUBLISH_MAX_BYTES, handler: syncPublish },
  { method: 'GET', path: '/v1/public/content', auth: 'public', handler: publicContent },
  { method: 'GET', path: '/v1/public/page/:slug', auth: 'public', handler: publicPage },
  { method: 'GET', path: '/v1/public/event/:slug', auth: 'public', handler: publicEvent },
  { method: 'GET', path: '/v1/public/comp/:slug', auth: 'public', handler: publicComp },
  { method: 'GET', path: '/v1/public/ics', auth: 'public', handler: publicIcs },
  { method: 'GET', path: '/v1/admin/publish/status', auth: 'admin', handler: publishStatus },
  { method: 'POST', path: '/v1/admin/publish/shadow-check', auth: 'admin', handler: publishShadowCheck },
  { method: 'GET', path: '/v1/admin/publish/revisions', auth: 'admin', handler: publishRevisions },
  { method: 'POST', path: '/v1/admin/publish/restore', auth: 'admin', maxBytes: 1024, handler: publishRestore },

  // Phase 4 — content drafts in D1 (docs/CONTENT-MIGRATION-PLAN.md)
  { method: 'POST', path: '/v1/sync/content-import', auth: 'sync', raw: true, maxBytes: IMPORT_MAX_BYTES, handler: syncContentImport },
  { method: 'POST', path: '/v1/sync/content-export', auth: 'sync', raw: true, maxBytes: 1024, handler: syncContentExport },
  { method: 'POST', path: '/v1/sync/content-notify', auth: 'sync', raw: true, maxBytes: 1024, handler: syncContentNotify },
  { method: 'GET', path: '/v1/admin/content/drafts', auth: 'admin', handler: adminDrafts },
  { method: 'GET', path: '/v1/admin/content/export', auth: 'admin', handler: adminDraftsExport },
  { method: 'GET', path: '/v1/admin/content/status', auth: 'admin', handler: adminDraftsStatus },
  { method: 'POST', path: '/v1/admin/content/call', auth: 'admin', needSession: true, maxBytes: 256 * 1024, handler: adminContentCall },
  { method: 'POST', path: '/v1/sync/comp-sig', auth: 'sync', raw: true, maxBytes: 512 * 1024, handler: syncCompSig },
  { method: 'POST', path: '/v1/admin/media/upload', auth: 'admin', needSession: true, maxBytes: MEDIA_UPLOAD_MAX_BYTES, handler: adminMediaUpload },
  { method: 'POST', path: '/v1/sync/media-copy', auth: 'sync', raw: true, maxBytes: MEDIA_UPLOAD_MAX_BYTES, handler: syncMediaCopy },
  { method: 'GET', path: '/v1/admin/content/media-status', auth: 'admin', handler: adminMediaStatus },
  { method: 'GET', path: '/v1/admin/content/media/:id/file', auth: 'admin', handler: adminMediaFile },
  { method: 'GET', path: '/v1/admin/content/review-input', auth: 'admin', handler: adminReviewInput },

  // Phase 5 — youth accounts (account/routes.js, docs/YOUTH-ACCOUNTS-PLAN.md): off until accounts_mode = 'on'
  { method: 'GET', path: '/v1/account/config', auth: 'public', handler: accountConfig },
  { method: 'POST', path: '/v1/account/signin', auth: 'public', maxBytes: 8 * 1024, handler: accountSignin },
  { method: 'POST', path: '/v1/account/google', auth: 'public', maxBytes: 8 * 1024, handler: accountGoogle },
  // the Android app's sign-in from the site's (account/handoff.js)
  { method: 'POST', path: '/v1/account/app/code', auth: 'public', maxBytes: 1024, handler: appCode },
  { method: 'POST', path: '/v1/account/app/redeem', auth: 'public', maxBytes: 1024, handler: appRedeem },
  { method: 'POST', path: '/v1/account/register/start', auth: 'public', maxBytes: 8 * 1024, handler: accountRegisterStart },
  { method: 'POST', path: '/v1/account/register/verify', auth: 'public', maxBytes: 1024, handler: accountRegisterVerify },
  { method: 'GET', path: '/v1/account/me', auth: 'public', handler: accountMe },
  { method: 'GET', path: '/v1/account/summary', auth: 'public', handler: accountSummary },
  { method: 'POST', path: '/v1/account/onboarded', auth: 'public', maxBytes: 1024, handler: accountOnboarded },
  { method: 'GET', path: '/v1/account/avatar', auth: 'public', handler: accountAvatarRead },
  { method: 'POST', path: '/v1/account/avatar', auth: 'public', raw: true, maxBytes: AVATAR_MAX_BYTES, handler: accountAvatarSave },
  { method: 'POST', path: '/v1/account/avatar/delete', auth: 'public', maxBytes: 1024, handler: accountAvatarDelete },
  { method: 'GET', path: '/v1/account/bookings', auth: 'public', handler: accountBookingsList },
  { method: 'POST', path: '/v1/account/bookings/link', auth: 'public', maxBytes: 4 * 1024, handler: accountBookingsLink },
  { method: 'POST', path: '/v1/account/companions/confirm', auth: 'public', maxBytes: 4 * 1024, handler: accountCompanionConfirm },
  { method: 'GET', path: '/v1/account/points', auth: 'public', handler: accountPoints },
  { method: 'GET', path: '/v1/account/security', auth: 'public', handler: accountSecurity },
  { method: 'GET', path: '/v1/account/prefs', auth: 'public', handler: accountPrefs },
  { method: 'POST', path: '/v1/account/prefs', auth: 'public', maxBytes: 1024, handler: accountPrefsSave },
  { method: 'GET', path: '/v1/account/messages', auth: 'public', handler: accountMessages },
  { method: 'POST', path: '/v1/account/messages/seen', auth: 'public', maxBytes: 2048, handler: accountMessagesSeen },
  { method: 'POST', path: '/v1/account/logout', auth: 'public', maxBytes: 1024, handler: accountLogout },
  { method: 'POST', path: '/v1/account/forgot', auth: 'public', maxBytes: 4 * 1024, handler: accountForgot },
  { method: 'POST', path: '/v1/account/forgot/verify', auth: 'public', maxBytes: 1024, handler: accountForgotVerify },

  // meeting attendance by QR (account/attendance.js): the member's code, and what a servant's account may do
  { method: 'GET', path: '/v1/account/attendance', auth: 'public', handler: accountAttendance },
  { method: 'POST', path: '/v1/account/attendance/look', auth: 'public', maxBytes: 1024, handler: attendanceLook },
  { method: 'POST', path: '/v1/account/attendance/record', auth: 'public', maxBytes: 1024, handler: attendanceRecord },
  { method: 'POST', path: '/v1/account/attendance/undo', auth: 'public', maxBytes: 1024, handler: attendanceUndo },
  { method: 'GET', path: '/v1/account/attendance/people', auth: 'public', handler: attendancePeople },
  { method: 'GET', path: '/v1/account/attendance/face/:id', auth: 'public', handler: attendanceFace },
  { method: 'GET', path: '/v1/admin/attendance', auth: 'admin', handler: adminAttendance },
  { method: 'POST', path: '/v1/admin/attendance/add', auth: 'admin', maxBytes: 1024, handler: adminAttendanceAdd },
  { method: 'POST', path: '/v1/admin/attendance/remove', auth: 'admin', maxBytes: 1024, handler: adminAttendanceRemove },
  { method: 'POST', path: '/v1/admin/attendance/points', auth: 'admin', maxBytes: 64 * 1024, handler: adminAttendancePoints },
  { method: 'POST', path: '/v1/admin/attendance/settings', auth: 'admin', maxBytes: 1024, handler: adminAttendanceSettings },
  { method: 'POST', path: '/v1/admin/participants/:id/role', auth: 'admin', maxBytes: 1024, handler: adminParticipantRole },

  // Phase 5 — accounts in the admin (account/admin.js), points and seasons (points/ledger.js)
  { method: 'GET', path: '/v1/admin/participants', auth: 'admin', handler: adminParticipants },
  { method: 'POST', path: '/v1/admin/participants', auth: 'admin', maxBytes: 8 * 1024, handler: adminParticipantCreate },
  { method: 'GET', path: '/v1/admin/participants/review', auth: 'admin', handler: adminParticipantsReview },
  { method: 'GET', path: '/v1/admin/participants/export', auth: 'admin', handler: adminParticipantsExport },
  { method: 'GET', path: '/v1/admin/participants/settings', auth: 'admin', handler: adminParticipantSettings },
  { method: 'POST', path: '/v1/admin/participants/settings', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantSettingsSave },
  { method: 'GET', path: '/v1/admin/participants/:id', auth: 'admin', handler: adminParticipant },
  { method: 'POST', path: '/v1/admin/participants/:id/profile', auth: 'admin', maxBytes: 8 * 1024, handler: adminParticipantProfile },
  { method: 'POST', path: '/v1/admin/participants/:id/email', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantEmail },
  { method: 'POST', path: '/v1/admin/participants/:id/phone', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantPhone },
  { method: 'POST', path: '/v1/admin/participants/:id/dob', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantDob },
  { method: 'POST', path: '/v1/admin/participants/:id/eligibility', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantEligibility },
  { method: 'POST', path: '/v1/admin/participants/:id/view-password', auth: 'admin', maxBytes: 1024, handler: adminParticipantViewPassword },
  { method: 'POST', path: '/v1/admin/participants/:id/reset-password', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantResetPassword },
  { method: 'GET', path: '/v1/admin/participants/:id/avatar', auth: 'admin', handler: adminAvatarRead },
  { method: 'POST', path: '/v1/admin/participants/:id/avatar/delete', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantAvatarDelete },
  { method: 'POST', path: '/v1/admin/participants/:id/block', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantBlock },
  { method: 'POST', path: '/v1/admin/participants/:id/unblock', auth: 'admin', maxBytes: 4 * 1024, handler: adminParticipantUnblock },
  { method: 'POST', path: '/v1/admin/participants/:id/sessions/revoke', auth: 'admin', maxBytes: 1024, handler: adminParticipantRevoke },
  { method: 'POST', path: '/v1/admin/participants/:id/resend', auth: 'admin', maxBytes: 1024, handler: adminParticipantResend },
  { method: 'GET', path: '/v1/admin/participants/:id/points', auth: 'admin', handler: adminPointsLog },
  { method: 'POST', path: '/v1/admin/participants/:id/points', auth: 'admin', maxBytes: 4 * 1024, handler: adminPointsAdjust },
  { method: 'POST', path: '/v1/admin/participants/:id/message', auth: 'admin', maxBytes: 8 * 1024, handler: adminParticipantMessage },
  { method: 'POST', path: '/v1/admin/participants/:id/message/preview', auth: 'admin', maxBytes: 8 * 1024, handler: adminMessagePreview },
  { method: 'POST', path: '/v1/admin/participants/:id/transfer', auth: 'admin', maxBytes: 4 * 1024, handler: adminPointsTransfer },
  { method: 'GET', path: '/v1/admin/points/seasons', auth: 'admin', handler: adminSeasons },
  { method: 'POST', path: '/v1/admin/points/seasons', auth: 'admin', maxBytes: 4 * 1024, handler: adminSeasonSave },
  { method: 'GET', path: '/v1/admin/points/seasons/:id', auth: 'admin', handler: adminSeasonDetails },
  { method: 'GET', path: '/v1/admin/points/seasons/:id/part/:part', auth: 'admin', handler: adminSeasonPart },
  { method: 'GET', path: '/v1/admin/points/seasons/:id/preview', auth: 'admin', handler: adminSeasonPreview },
  { method: 'POST', path: '/v1/admin/points/seasons/:id/close', auth: 'admin', maxBytes: 4 * 1024, handler: adminSeasonClose },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/link', auth: 'admin', maxBytes: 1024, handler: adminBookingLink },
  { method: 'POST', path: '/v1/admin/book/events/:id/notify', auth: 'admin', maxBytes: 8 * 1024, handler: adminNotifyBookers },

  // Phase 5B — competitions and the store: signed-in members (comp/runtime.js, store/shop.js)
  { method: 'POST', path: '/v1/comp/start', auth: 'public', maxBytes: 4 * 1024, handler: compStart },
  { method: 'POST', path: '/v1/comp/submit', auth: 'public', maxBytes: 64 * 1024, handler: compSubmit },
  { method: 'POST', path: '/v1/comp/result', auth: 'public', maxBytes: 1024, handler: compResult },
  { method: 'POST', path: '/v1/comp/me', auth: 'public', maxBytes: 1024, handler: compMe },
  { method: 'POST', path: '/v1/shop/redeem', auth: 'public', maxBytes: 1024, handler: shopRedeem },
  { method: 'POST', path: '/v1/shop/cancel', auth: 'public', maxBytes: 1024, handler: shopCancel },
  { method: 'POST', path: '/v1/sync/comp-live', auth: 'sync', raw: true, maxBytes: 2 * 1024 * 1024, handler: syncCompLive },
  { method: 'POST', path: '/v1/sync/store-import', auth: 'sync', raw: true, maxBytes: 512 * 1024, handler: syncStoreImport },
  // Phase 6 Step 4a — the devices that get push (push/devices.js)
  { method: 'POST', path: '/v1/push/subscribe', auth: 'public', maxBytes: 2048, handler: pushSubscribe },
  { method: 'POST', path: '/v1/push/unsubscribe', auth: 'public', maxBytes: 1024, handler: pushUnsubscribe },
  { method: 'POST', path: '/v1/push/remind', auth: 'public', maxBytes: 1024, handler: pushRemind },
  // Ordis's brain (ordis/*.js; docs/ordis/04B-PLAN.md): off until ORDIS_AI = '1' (or the owner's preview code)
  { method: 'GET', path: '/v1/ordis/state', auth: 'public', handler: ordisState },
  { method: 'GET', path: '/v1/ordis/lines', auth: 'public', handler: ordisLines },
  { method: 'GET', path: '/v1/ordis/hello', auth: 'public', handler: ordisHello },
  { method: 'POST', path: '/v1/ordis/chat', auth: 'public', maxBytes: 16 * 1024, handler: ordisChat },
  { method: 'GET', path: '/v1/admin/ordis', auth: 'admin', handler: adminOrdis },
  { method: 'POST', path: '/v1/admin/ordis', auth: 'admin', maxBytes: 4 * 1024, handler: adminOrdisSave },
  { method: 'GET', path: '/v1/admin/ordis/talks', auth: 'admin', handler: adminOrdisTalks },
  { method: 'POST', path: '/v1/admin/ordis/talks', auth: 'admin', maxBytes: 512, handler: adminOrdisTalksSave },
  { method: 'GET', path: '/v1/admin/ordis/talk', auth: 'admin', handler: adminOrdisTalk },
  { method: 'POST', path: '/v1/admin/ordis/test', auth: 'admin', maxBytes: 256, handler: adminOrdisTest },
  // «صوتك يهمنا» (voice/public.js; docs/VOICE-MOVE-PLAN.md): off until VOICE_MODULE = '1'
  { method: 'GET', path: '/v1/voice/state', auth: 'public', handler: voiceState },
  { method: 'POST', path: '/v1/voice/submit', auth: 'public', maxBytes: 24 * 1024, handler: voiceSubmit },
  // «صوتك يهمنا» in the admin (voice/admin.js; permissions in lib/perms.js)
  { method: 'GET', path: '/v1/admin/voice/messages', auth: 'admin', handler: adminVoiceList },
  { method: 'POST', path: '/v1/admin/voice/messages/:id', auth: 'admin', maxBytes: 4 * 1024, handler: adminVoiceUpdate },
  { method: 'POST', path: '/v1/admin/voice/messages/:id/delete', auth: 'admin', maxBytes: 256, handler: adminVoiceDelete },
  { method: 'GET', path: '/v1/admin/voice/settings', auth: 'admin', handler: adminVoiceSettings },
  { method: 'POST', path: '/v1/admin/voice/settings', auth: 'admin', maxBytes: 256, handler: adminVoiceSettingsSave },
  // «خبزنا اليومي» (bread/public.js): off until BREAD_MODULE = '1'
  { method: 'GET', path: '/v1/bread/file/index', auth: 'public', handler: breadFileIndex },
  { method: 'GET', path: '/v1/bread/file/feasts/:month', auth: 'public', handler: breadFileFeasts },
  { method: 'GET', path: '/v1/bread/file/occasions', auth: 'public', handler: breadFileOccasions },
  { method: 'GET', path: '/v1/bread/file/praises', auth: 'public', handler: breadFilePraises },
  { method: 'GET', path: '/v1/bread/file/:program/:n', auth: 'public', handler: breadFileDay },
  { method: 'POST', path: '/v1/bread/today', auth: 'public', maxBytes: 1024, handler: breadToday },
  { method: 'POST', path: '/v1/bread/open', auth: 'public', maxBytes: 512, handler: breadOpen },
  { method: 'POST', path: '/v1/bread/slots', auth: 'public', maxBytes: 2048, handler: breadSlots },
  { method: 'POST', path: '/v1/bread/me', auth: 'public', maxBytes: 1024, handler: breadMe },
  { method: 'POST', path: '/v1/bread/reflection', auth: 'public', maxBytes: 8 * 1024, handler: breadReflect },
  { method: 'POST', path: '/v1/bread/reflection/edit', auth: 'public', maxBytes: 8 * 1024, handler: breadReflectEdit },
  { method: 'POST', path: '/v1/bread/reflection/delete', auth: 'public', maxBytes: 1024, handler: breadReflectDelete },
  // P5b: reactions and comments on «مناسبات كنيستنا» (bread/talk.js): off until BREAD_TALK = '1'
  { method: 'GET', path: '/v1/bread/talk/feed', auth: 'public', handler: talkFeed },
  { method: 'GET', path: '/v1/bread/talk/face/:id', auth: 'public', handler: talkFace },
  { method: 'GET', path: '/v1/bread/talk/:key/comments', auth: 'public', handler: talkComments },
  { method: 'POST', path: '/v1/bread/talk/react', auth: 'public', maxBytes: 512, handler: talkReact },
  { method: 'POST', path: '/v1/bread/talk/mine', auth: 'public', maxBytes: 512, handler: talkMine },
  { method: 'POST', path: '/v1/bread/talk/comment', auth: 'public', maxBytes: 2048, handler: talkComment },
  { method: 'POST', path: '/v1/bread/talk/comment/delete', auth: 'public', maxBytes: 256, handler: talkCommentDelete },
  // P6: «نحب نفكّرك» and «مناسبات كنيستنا» notifications (bread/notes.js): off until BREAD_NOTIFY = '1'
  { method: 'GET', path: '/v1/bread/notes/recent', auth: 'public', handler: notesRecent },
  { method: 'POST', path: '/v1/bread/notes/optout', auth: 'public', maxBytes: 1024, handler: notesOptout },
  // P7: the films (films/films.js) — served from R2 only while FILMS = '1' and the film is published
  { method: 'GET', path: '/films/:slug/:ver/:file', auth: 'public', handler: filmFile },
  { method: 'GET', path: '/films/:slug/:ver/:q/:file', auth: 'public', handler: filmFile },
  { method: 'GET', path: '/v1/films/state', auth: 'public', handler: filmsPublicState },
  { method: 'POST', path: '/v1/films/:slug/view', auth: 'public', maxBytes: 256, handler: filmView },
  // the Android app's own versions (app/android.js)
  { method: 'GET', path: '/v1/app/latest', auth: 'public', handler: appLatest },
  // Phase 10 (docs/PHASE10-PLAN.md): the live games, closed while GAMES_MODULE is not '1' ('admin' = the admin's section alone)
  { method: 'GET', path: '/v1/games/peek', auth: 'public', handler: gamesPeek },
  { method: 'POST', path: '/v1/games/join', auth: 'public', maxBytes: 4 * 1024, handler: gamesJoin },
  { method: 'POST', path: '/v1/games/with', auth: 'public', maxBytes: 1024, handler: gamesWith },
  { method: 'POST', path: '/v1/games/screen', auth: 'public', maxBytes: 512, handler: gamesScreen },
  { method: 'GET', path: '/v1/games/pics/:id', auth: 'public', handler: gamesPic },
  { method: 'GET', path: '/v1/games/ws', auth: 'public', handler: gamesSocket },
  { method: 'GET', path: '/v1/games/host/me', auth: 'public', handler: hostMe },
  { method: 'POST', path: '/v1/games/host/signin', auth: 'public', maxBytes: 1024, handler: hostSignin },
  { method: 'POST', path: '/v1/games/host/signout', auth: 'public', maxBytes: 256, handler: hostSignout },
  { method: 'GET', path: '/v1/games/host/library', auth: 'public', handler: hostLibrary },
  { method: 'GET', path: '/v1/games/host/games/:id', auth: 'public', handler: hostGame },
  { method: 'POST', path: '/v1/games/host/sessions', auth: 'public', maxBytes: 1024, handler: hostCreate },
  { method: 'POST', path: '/v1/games/host/sessions/:id/ticket', auth: 'public', maxBytes: 256, handler: hostTicket },
  { method: 'POST', path: '/v1/games/host/sessions/:id/pin', auth: 'public', maxBytes: 256, handler: hostPin },
  { method: 'GET', path: '/v1/admin/games', auth: 'admin', handler: adminGames },
  { method: 'POST', path: '/v1/admin/games', auth: 'admin', maxBytes: 1024, handler: adminGameCreate },
  // before /:id, which would take «hosts» for a game
  { method: 'POST', path: '/v1/admin/games/pics', auth: 'admin', raw: true, maxBytes: PIC_MAX_BYTES, handler: adminGamePic },
  { method: 'POST', path: '/v1/admin/games/hosts', auth: 'admin', maxBytes: 8 * 1024, handler: adminHostAdd },
  { method: 'POST', path: '/v1/admin/games/hosts/:id', auth: 'admin', maxBytes: 8 * 1024, handler: adminHostSave },
  { method: 'POST', path: '/v1/admin/games/hosts/:id/reset', auth: 'admin', maxBytes: 256, handler: adminHostReset },
  { method: 'POST', path: '/v1/admin/games/sessions/:id/end', auth: 'admin', maxBytes: 256, handler: adminSessionEnd },
  { method: 'GET', path: '/v1/admin/games/sessions/:id', auth: 'admin', handler: adminSession },
  { method: 'POST', path: '/v1/admin/games/sessions/:id/people', auth: 'admin', maxBytes: 8 * 1024, handler: adminSessionPeople },
  { method: 'POST', path: '/v1/admin/games/sessions/:id/points', auth: 'admin', maxBytes: 64 * 1024, handler: adminSessionPoints },
  { method: 'GET', path: '/v1/admin/games/:id', auth: 'admin', handler: adminGame },
  { method: 'POST', path: '/v1/admin/games/:id', auth: 'admin', maxBytes: DRAFT_MAX_BYTES, handler: adminGameSave },
  { method: 'POST', path: '/v1/admin/games/:id/publish', auth: 'admin', maxBytes: 256, handler: adminGamePublish },
  { method: 'POST', path: '/v1/admin/games/:id/archive', auth: 'admin', maxBytes: 256, handler: adminGameArchive },
  { method: 'GET', path: '/app/android/:file', auth: 'public', handler: appFile },
  { method: 'GET', path: '/v1/admin/app', auth: 'admin', handler: adminApp },
  { method: 'GET', path: '/v1/admin/films', auth: 'admin', handler: adminFilms },
  // Stage 03: the admin's tutorial videos (tutorials/tutorials.js) — the list per permissions, the files by signed link
  { method: 'GET', path: '/v1/admin/tutorials', auth: 'admin', handler: adminTutorials },
  { method: 'GET', path: '/tut/:id/:dev/:exp/:sig/:file', auth: 'public', handler: tutorialFile },
  { method: 'POST', path: '/v1/admin/films/:slug', auth: 'admin', maxBytes: 1024, handler: adminFilmSave },
  { method: 'GET', path: '/v1/admin/films/:slug/files', auth: 'admin', handler: adminFilmFiles },
  { method: 'POST', path: '/v1/admin/films/:slug/file', auth: 'admin', raw: true, maxBytes: FILM_UPLOAD_MAX_BYTES, handler: adminFilmUpload },
  // «خبزنا اليومي» in the admin (bread/admin.js; permissions in lib/perms.js)
  { method: 'GET', path: '/v1/admin/bread/programs', auth: 'admin', handler: adminBreadPrograms },
  { method: 'POST', path: '/v1/admin/bread/programs', auth: 'admin', maxBytes: 2048, handler: adminBreadCreate },
  { method: 'POST', path: '/v1/admin/bread/programs/:id/topics', auth: 'admin', maxBytes: BREAD_UPLOAD_MAX_BYTES, handler: adminBreadTopics },
  { method: 'GET', path: '/v1/admin/bread/programs/:id/topics', auth: 'admin', handler: adminBreadTopicList },
  { method: 'POST', path: '/v1/admin/bread/programs/:id/activate', auth: 'admin', maxBytes: 1024, handler: adminBreadActivate },
  { method: 'POST', path: '/v1/admin/bread/programs/:id/stop', auth: 'admin', maxBytes: 1024, handler: adminBreadStop },
  { method: 'POST', path: '/v1/admin/bread/programs/:id/delete', auth: 'admin', maxBytes: 256, handler: adminBreadDelete },
  { method: 'GET', path: '/v1/admin/bread/stats', auth: 'admin', handler: adminBreadStats },
  { method: 'GET', path: '/v1/admin/bread/reflections', auth: 'admin', handler: adminBreadReflections },
  // P5b: «التعليقات» (bread/talk-admin.js)
  { method: 'GET', path: '/v1/admin/bread/talk', auth: 'admin', handler: adminTalk },
  { method: 'POST', path: '/v1/admin/bread/talk/delete', auth: 'admin', maxBytes: 256, handler: adminTalkDelete },
  { method: 'POST', path: '/v1/admin/bread/talk/clear', auth: 'admin', maxBytes: 256, handler: adminTalkClear },
  { method: 'POST', path: '/v1/admin/bread/talk/lock', auth: 'admin', maxBytes: 256, handler: adminTalkLock },
  { method: 'POST', path: '/v1/admin/bread/talk/stay', auth: 'admin', maxBytes: 256, handler: adminTalkStay },
  // «الأعياد»: the big feasts' greetings and a message by hand (greet/greet.js, docs/GREETINGS.md)
  { method: 'GET', path: '/v1/greet/recent', auth: 'public', handler: greetRecent },
  { method: 'GET', path: '/v1/admin/greet', auth: 'admin', handler: adminGreet },
  { method: 'GET', path: '/v1/admin/greet/people', auth: 'admin', handler: adminGreetPeople },
  { method: 'POST', path: '/v1/admin/greet', auth: 'admin', maxBytes: 128, handler: adminGreetSave },
  { method: 'POST', path: '/v1/admin/greet/feast', auth: 'admin', maxBytes: 8192, handler: adminGreetFeast },
  { method: 'POST', path: '/v1/admin/greet/preview', auth: 'admin', maxBytes: 8192, handler: adminGreetPreview },
  { method: 'POST', path: '/v1/admin/greet/test', auth: 'admin', maxBytes: 8192, handler: adminGreetTest },
  { method: 'POST', path: '/v1/admin/greet/send', auth: 'admin', maxBytes: 32 * 1024, handler: adminGreetSend },
  // P6: «الإشعارات» (bread/notes.js)
  { method: 'GET', path: '/v1/admin/bread/notify', auth: 'admin', handler: adminNotify },
  { method: 'POST', path: '/v1/admin/bread/notify', auth: 'admin', maxBytes: 1024, handler: adminNotifySave },
  { method: 'POST', path: '/v1/admin/bread/notify/rule', auth: 'admin', maxBytes: 512, handler: adminNotifyRule },
  { method: 'POST', path: '/v1/admin/bread/notify/test', auth: 'admin', maxBytes: 256, handler: adminNotifyTest },
  { method: 'GET', path: '/v1/admin/bread/suggest', auth: 'admin', handler: adminBreadSuggest },
  { method: 'GET', path: '/v1/admin/bread/feasts', auth: 'admin', handler: adminBreadFeastsGet },
  { method: 'POST', path: '/v1/admin/bread/feasts', auth: 'admin', maxBytes: 96 * 1024, handler: adminBreadFeasts },
  { method: 'GET', path: '/v1/admin/bread/settings', auth: 'admin', handler: adminBreadSettings },
  { method: 'POST', path: '/v1/admin/bread/settings', auth: 'admin', maxBytes: 1024, handler: adminBreadSettingsSave },
  // the saints registry (P3, bread/saints-admin.js; off while BREAD_SAINTS = '0')
  { method: 'GET', path: '/v1/admin/bread/saints', auth: 'admin', handler: adminSaintsList },
  { method: 'POST', path: '/v1/admin/bread/saints/item', auth: 'admin', maxBytes: SAINTS_ITEM_MAX_BYTES + 1024, handler: adminSaintsSave },
  { method: 'POST', path: '/v1/admin/bread/saints/item/delete', auth: 'admin', maxBytes: 512, handler: adminSaintsDelete },
  { method: 'POST', path: '/v1/admin/bread/saints/item/restore', auth: 'admin', maxBytes: 512, handler: adminSaintsRestoreItem },
  { method: 'POST', path: '/v1/admin/bread/saints/item/revert', auth: 'admin', maxBytes: 512, handler: adminSaintsRevert },
  { method: 'GET', path: '/v1/admin/bread/saints/review', auth: 'admin', handler: adminSaintsReview },
  { method: 'POST', path: '/v1/admin/bread/saints/publish', auth: 'admin', maxBytes: 512, handler: adminSaintsPublish },
  { method: 'GET', path: '/v1/admin/bread/saints/history', auth: 'admin', handler: adminSaintsHistory },
  { method: 'POST', path: '/v1/admin/bread/saints/restore', auth: 'admin', maxBytes: 256, handler: adminSaintsRestore },
  { method: 'GET', path: '/v1/admin/bread/saints/feasts', auth: 'admin', handler: adminSaintsFeasts },
  // Phase 6 Step 5 — the map card's routes (route.js; the key is ORS_API_KEY)
  { method: 'POST', path: '/v1/public/route', auth: 'public', maxBytes: 1024, handler: publicRoute },
  // the admin app's service worker: what happened to a push on the device (push/receipt.js)
  { method: 'POST', path: '/v1/push/receipt', auth: 'public', maxBytes: 512, handler: pushReceipt },
  { method: 'POST', path: '/v1/admin/push/subscribe', auth: 'admin', maxBytes: 2048, handler: adminPushSubscribe },
  { method: 'POST', path: '/v1/admin/push/unsubscribe', auth: 'admin', maxBytes: 1024, handler: adminPushUnsubscribe },
  { method: 'POST', path: '/v1/admin/push/devices', auth: 'admin', maxBytes: 1024, handler: adminPushDevices },
  { method: 'POST', path: '/v1/admin/push/remove', auth: 'admin', maxBytes: 256, handler: adminPushRemove },
  // Phase 6 Step 4b — the sender (push/send.js)
  { method: 'POST', path: '/v1/admin/push/check', auth: 'admin', maxBytes: 256, handler: adminPushCheck },
  { method: 'POST', path: '/v1/admin/push/test', auth: 'admin', maxBytes: 256, handler: adminPushTest },
  // Phase 6 Step 4c — «إشعارات الموبايل» and the automatic pushes (push/screen.js, push/schedule.js)
  { method: 'POST', path: '/v1/admin/push/state', auth: 'admin', maxBytes: 256, handler: adminPushState },
  { method: 'POST', path: '/v1/admin/push/send', auth: 'admin', maxBytes: 2048, handler: adminPushSend },
  { method: 'GET', path: '/v1/admin/push/reach', auth: 'admin', handler: adminReach },
  { method: 'POST', path: '/v1/admin/push/reach', auth: 'admin', maxBytes: 128, handler: adminReachSave },
  { method: 'POST', path: '/v1/admin/push/reach/send', auth: 'admin', maxBytes: 256, handler: adminReachSend },
  { method: 'POST', path: '/v1/admin/push/auto', auth: 'admin', maxBytes: 256, handler: adminPushAuto },
  { method: 'POST', path: '/v1/admin/push/schedule', auth: 'admin', maxBytes: 256, handler: adminPushSchedule },
  { method: 'POST', path: '/v1/admin/push/schedule/cancel', auth: 'admin', maxBytes: 256, handler: adminPushScheduleCancel },
  // Phase 6 Step 5 — the settings and tools calls off Apps Script (admin/tools.js)
  { method: 'POST', path: '/v1/admin/tools/github', auth: 'admin', maxBytes: 256, handler: adminToolGithub },
  { method: 'POST', path: '/v1/admin/tools/media', auth: 'admin', maxBytes: 256, handler: adminToolMedia },
  { method: 'POST', path: '/v1/admin/tools/maps', auth: 'admin', maxBytes: 4096, handler: adminToolMaps },
  { method: 'POST', path: '/v1/admin/tools/fetch-media', auth: 'admin', maxBytes: 4096, handler: adminToolFetchMedia },
  { method: 'POST', path: '/v1/admin/tools/live-stage', auth: 'admin', maxBytes: 512, handler: adminToolLiveStage },
  { method: 'POST', path: '/v1/admin/tools/migration', auth: 'admin', maxBytes: 256, handler: adminToolMigration },
  { method: 'POST', path: '/v1/admin/tools/migrate', auth: 'admin', maxBytes: 256, handler: adminToolMigrate },
  { method: 'POST', path: '/v1/admin/tools/admins', auth: 'admin', maxBytes: 256, handler: adminToolAdmins },
  { method: 'GET', path: '/v1/admin/comp', auth: 'admin', handler: adminComps },
  { method: 'GET', path: '/v1/admin/comp/badges', auth: 'admin', handler: adminCompBadges },
  // the competition screen's season picker: the same list, for whoever may see competitions
  { method: 'GET', path: '/v1/admin/comp/seasons', auth: 'admin', handler: adminSeasons },
  { method: 'GET', path: '/v1/admin/comp/submissions/:id', auth: 'admin', handler: adminCompSubmission },
  { method: 'POST', path: '/v1/admin/comp/submissions/:id/grade', auth: 'admin', maxBytes: 16 * 1024, handler: adminCompGrade },
  { method: 'POST', path: '/v1/admin/comp/submissions/:id/void', auth: 'admin', maxBytes: 1024, handler: adminCompVoid },
  { method: 'GET', path: '/v1/admin/comp/:id/submissions', auth: 'admin', handler: adminCompSubmissions },
  { method: 'POST', path: '/v1/admin/comp/:id/regrade', auth: 'admin', maxBytes: 1024, handler: adminCompRegrade },
  { method: 'GET', path: '/v1/admin/store/items', auth: 'admin', handler: adminStoreItems },
  { method: 'POST', path: '/v1/admin/store/items', auth: 'admin', maxBytes: 16 * 1024, handler: adminStoreItemSave },
  { method: 'POST', path: '/v1/admin/store/items/:id/delete', auth: 'admin', maxBytes: 1024, handler: adminStoreItemDelete },
  { method: 'GET', path: '/v1/admin/store/redemptions', auth: 'admin', handler: adminRedemptions },
  { method: 'POST', path: '/v1/admin/store/redemptions/:id/status', auth: 'admin', maxBytes: 1024, handler: adminRedemptionStatus },
  { method: 'GET', path: '/v1/admin/store/schedule', auth: 'admin', handler: adminStoreSchedule },
  { method: 'POST', path: '/v1/admin/store/schedule', auth: 'admin', maxBytes: 1024, handler: adminStoreScheduleSave },

  // booking — public (docs/EVENTS.md §6, worker/BOOKING-API.md)
  { method: 'GET', path: '/v1/book/state', auth: 'public', handler: bookState },
  { method: 'POST', path: '/v1/book/proof', auth: 'public', raw: true, maxBytes: PROOF_MAX_BYTES, handler: bookProof },
  { method: 'POST', path: '/v1/book/submit', auth: 'public', maxBytes: 16 * 1024, handler: bookSubmit },
  { method: 'POST', path: '/v1/book/status', auth: 'public', maxBytes: 4 * 1024, handler: bookStatus },
  { method: 'POST', path: '/v1/book/withdraw', auth: 'public', maxBytes: 4 * 1024, handler: bookWithdraw },
  { method: 'POST', path: '/v1/book/pay', auth: 'public', maxBytes: 4 * 1024, handler: bookPay },
  { method: 'POST', path: '/v1/book/pay-request', auth: 'public', maxBytes: 8 * 1024, handler: bookPayRequest },
  { method: 'POST', path: '/v1/book/pay-request/withdraw', auth: 'public', maxBytes: 4 * 1024, handler: bookPayRequestWithdraw },

  // booking — admin
  { method: 'GET', path: '/v1/admin/book/module', auth: 'admin', handler: adminModule },
  { method: 'POST', path: '/v1/admin/book/module', auth: 'admin', handler: adminModuleSet },
  { method: 'GET', path: '/v1/admin/book/events', auth: 'admin', handler: adminEvents },
  { method: 'POST', path: '/v1/admin/book/events/:slug/refresh', auth: 'admin', handler: adminEventRefresh },
  { method: 'POST', path: '/v1/admin/book/events/:id/cancel-all', auth: 'admin', handler: adminCancelAll },
  { method: 'POST', path: '/v1/admin/book/events/:id/purge', auth: 'admin', maxBytes: 1024, handler: adminEventPurge },
  { method: 'POST', path: '/v1/admin/book/servants/:id/purge', auth: 'admin', maxBytes: 1024, handler: adminServantPurge },
  { method: 'GET', path: '/v1/admin/book/bookings', auth: 'admin', handler: adminBookings },
  { method: 'POST', path: '/v1/admin/book/bookings', auth: 'admin', handler: adminCreate },
  { method: 'GET', path: '/v1/admin/book/bookings/:id', auth: 'admin', handler: adminBooking },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/lock', auth: 'admin', handler: adminLock },
  { method: 'DELETE', path: '/v1/admin/book/bookings/:id/lock', auth: 'admin', handler: adminUnlock },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/confirm', auth: 'admin', handler: adminConfirm },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/reject', auth: 'admin', handler: adminReject },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/cancel', auth: 'admin', handler: adminCancel },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/reopen', auth: 'admin', handler: adminReopen },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/update', auth: 'admin', handler: adminUpdate },
  { method: 'POST', path: '/v1/admin/book/bookings/:id/payments', auth: 'admin', handler: adminPaymentAdd },
  { method: 'POST', path: '/v1/admin/book/claims/:id/reject', auth: 'admin', handler: adminClaimReject },
  { method: 'POST', path: '/v1/admin/book/payments/:id/void', auth: 'admin', handler: adminPaymentVoid },
  { method: 'GET', path: '/v1/admin/book/summary', auth: 'admin', handler: adminSummary },
  { method: 'GET', path: '/v1/admin/book/export', auth: 'admin', handler: adminExport },
  { method: 'GET', path: '/v1/admin/book/report', auth: 'admin', handler: adminReport },
  // per-servant accounting: money handed over to the service (append-only, voidable)
  { method: 'GET', path: '/v1/admin/book/events/:id/handovers', auth: 'admin', handler: adminHandovers },
  { method: 'GET', path: '/v1/admin/book/finance', auth: 'admin', handler: adminFinance },
  { method: 'GET', path: '/v1/admin/book/events/:id/reminders', auth: 'admin', handler: adminReminders },
  { method: 'POST', path: '/v1/admin/book/events/:id/reminders', auth: 'admin', handler: adminReminderAdd },
  { method: 'POST', path: '/v1/admin/book/events/:id/handovers', auth: 'admin', handler: adminHandoverAdd },
  { method: 'POST', path: '/v1/admin/book/handovers/:id/void', auth: 'admin', handler: adminHandoverVoid }
];

const COMPILED = ROUTES.map(r => {
  const names = [];
  const re = new RegExp('^' + r.path.replace(/:([a-z]+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
  return { route: r, re, names };
});

/* { route, params } or throws notfound / method */
export function match(method, path) {
  const hits = COMPILED.map(c => ({ c, m: c.re.exec(path) })).filter(x => x.m);
  if (!hits.length) throw new ApiError('notfound');
  const hit = hits.find(x => x.c.route.method === method);
  if (!hit) throw new ApiError('method');
  const params = {};
  hit.c.names.forEach((n, i) => { params[n] = decodeURIComponent(hit.m[i + 1]); });
  return { route: hit.c.route, params };
}
