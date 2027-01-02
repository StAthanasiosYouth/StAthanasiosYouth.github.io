/*
 * Admin permissions (Phase 1.5, docs/BOOKING-PHASE1-COMPLETION-PLAN.md §4.3).
 *
 * Explicit grants `module.action` in D1 `admin_grants`, scope 'all' | 'own'
 * (own = the admin's linked servant, admins.servant_id). One route →
 * permission table (ROUTE_PERMS); index.js checks it for every admin route.
 *
 * Switch PERMS_ENFORCE (D1 settings) — '1' enforces the grants. Anything else
 * (the default, and the §8 rollback) keeps today's access: every active admin
 * holds every permission except the Primary-Admin defaults below, which stay
 * Primary-only (or an explicit grant) whatever the switch says.
 * The Primary Admin always holds every permission, scope 'all'.
 */

import { ApiError } from './http.js';
import { retry } from './db.js';

const CATALOG = {
  content: ['view', 'edit', 'delete'],
  publish: ['publish'],
  events: ['view', 'add', 'edit', 'delete'],
  bookings: ['view', 'create_cash', 'edit', 'approve', 'manage'],
  finance: ['view', 'manage'],
  exports: ['export', 'export_pii'],
  competitions: ['view', 'add', 'edit', 'delete', 'approve'],
  store: ['view', 'add', 'edit', 'delete', 'approve'],
  points: ['view', 'edit', 'approve'],
  participants: ['view', 'add', 'edit', 'manage'],
  media: ['view', 'add', 'delete'],
  push: ['view', 'manage'],
  // rename (owner 2026-11-12): rename another admin; the account itself and the Primary Admin always may
  accounts: ['view', 'manage', 'rename'],
  activity: ['view', 'manage'],
  notifications: ['view', 'manage'],
  system: ['view', 'manage'],
  // «خبزنا اليومي» (docs/daily-bread/PLAN.md W3): the programs, the numbers, the members' reflections (sensitive)
  // saints (P3, 2026-11-24): the saints and church people registry — edit and publish
  // comments (P5b, 2026-12-01): the comments on «مناسبات كنيستنا» — read with full names, delete, lock, how long a card stays
  bread: ['content', 'stats', 'reflections', 'saints', 'comments'],
  // «صوتك يهمنا» (docs/VOICE-MOVE-PLAN.md): read, handle; private = complaint + prayer (a Primary default)
  voice: ['view', 'manage', 'private'],
  // P7 (2026-12-02): «الأفلام» — publish / unpublish, the files, today's views
  films: ['manage'],
  // Phase 10 (2027-01-01): the live games — the library, giving a version out to the hosts, the hosts' accounts and sessions
  games: ['view', 'edit', 'publish', 'hosts']
};

export const PERMS = Object.freeze(Object.entries(CATALOG).flatMap(([m, actions]) => actions.map(a => m + '.' + a)));
const KNOWN = new Set(PERMS);

/* Never granted by default: the Primary Admin's, until they grant them (§4.3; YOUTH-ACCOUNTS-PLAN §12.2). */
// bread.reflections: decision 10 (2026-11-14) — the reflections are the Primary Admin's until they grant them
export const PRIMARY_DEFAULT = Object.freeze(['accounts.manage', 'notifications.manage', 'participants.manage', 'activity.manage', 'accounts.rename', 'bread.reflections', 'voice.private', 'games.hosts']);

/* «الصلاحيات» presets: they only pre-fill the checkboxes (§4.3). perm → scope. */
const views = PERMS.filter(p => p.endsWith('.view') && p !== 'accounts.view' && p !== 'notifications.view');
const allOf = list => Object.fromEntries(list.map(p => [p, 'all']));
export const PRESETS = Object.freeze({
  treasurer: { label: 'أمين الصندوق', grants: allOf(['bookings.view', 'events.view', 'finance.view', 'finance.manage', 'exports.export', 'activity.view']) },
  servant_bookings: { label: 'خادم – حجوزات', grants: { 'bookings.view': 'all', 'events.view': 'all', 'bookings.create_cash': 'own' } },
  content_editor: { label: 'محرر المحتوى', grants: allOf(['content.view', 'content.edit', 'content.delete', 'publish.publish', 'events.view', 'events.add', 'events.edit', 'media.view', 'media.add', 'media.delete', 'push.view']) },
  viewer: { label: 'مشاهد', grants: allOf(views) },
  // owner 2026-11-12: two competition roles (a grading-only one was dropped: grading is part of running a competition)
  // builds and runs competitions (questions, images, settings) and grades them; deletes nothing
  comp_servant: { label: 'خادم مسابقات', grants: allOf(['competitions.view', 'competitions.add', 'competitions.edit', 'competitions.approve', 'participants.view', 'points.view', 'media.view', 'media.add']) },
  // the whole competitions side: delete too, the points (adjust, transfer, seasons), the store (items, orders, opening
  // and closing it), the youth accounts (not their reset: participants.manage stays the Primary Admin's), the export
  // owner 2026-11-19: the one who runs «خبزنا اليومي»: programs (St-Takla's month, Excel), the feasts, the numbers.
  // The youth's reflections (bread.reflections) stay a Primary default (decision 10): ticked by hand if wanted.
  // P3 (2026-11-24): and the saints registry (people, days, albums, occasions, publish)
  bread: { label: 'مسؤول خبزنا اليومي', grants: allOf(['bread.content', 'bread.stats', 'bread.saints', 'bread.comments']) },
  // «صوتك يهمنا»: the servants who answer the messages (the private ones are ticked by hand)
  voice: { label: 'مسؤول صوتك يهمنا', grants: allOf(['voice.view', 'voice.manage']) },
  comp_full: { label: 'خادم مسابقات شاملة', grants: allOf(['competitions.view', 'competitions.add', 'competitions.edit', 'competitions.delete', 'competitions.approve', 'points.view', 'points.edit', 'points.approve', 'store.view', 'store.add', 'store.edit', 'store.delete', 'store.approve', 'participants.view', 'participants.add', 'participants.edit', 'media.view', 'media.add', 'exports.export', 'activity.view']) }
});

/* Any active admin, no grant needed. */
export const ANY_ADMIN = '*';

/*
 * 'METHOD /path' → the permission (or all of a list) the route needs.
 * Every admin route in routes.js must be here (perms.test.mjs); an unmapped
 * one is denied while PERMS_ENFORCE is on.
 */
export const ROUTE_PERMS = Object.freeze({
  'GET /v1/admin/whoami': ANY_ADMIN,
  // Stage 03: every admin may ask; the list itself is filtered per film by its permissions (tutorials/tutorials.js)
  'GET /v1/admin/tutorials': ANY_ADMIN,
  'GET /v1/admin/me': ANY_ADMIN,
  // Phase 8 A1: the admin's own look of the panel (admin/prefs.js)
  'POST /v1/admin/me/prefs': ANY_ADMIN,
  // Phase 8B W6: «اطلب الصلاحية» (a notification to the account managers)
  'POST /v1/admin/me/ask-access': ANY_ADMIN,
  // Phase 8B W6 (B12): each admin's own photo (admin/avatar.js)
  'GET /v1/admin/avatars': ANY_ADMIN,
  'POST /v1/admin/me/avatar': ANY_ADMIN,
  'POST /v1/admin/me/avatar/delete': ANY_ADMIN,
  'POST /v1/admin/accounts/:email/name': ANY_ADMIN,
  'POST /v1/admin/session/start': ANY_ADMIN,
  'POST /v1/admin/session/resume': ANY_ADMIN,
  'POST /v1/admin/session/heartbeat': ANY_ADMIN,
  'POST /v1/admin/session/end': ANY_ADMIN,
  'POST /v1/admin/session/renew': ANY_ADMIN,
  'POST /v1/admin/devices/trust': ANY_ADMIN,
  'POST /v1/admin/devices/forget': ANY_ADMIN,
  'GET /v1/admin/activity': 'activity.view',
  // Phase 8 A6: «إدارة السجل» (admin/activity-manage.js)
  'GET /v1/admin/activity/manage': 'activity.manage',
  'POST /v1/admin/activity/manage/preview': 'activity.manage',
  'POST /v1/admin/activity/manage/archive': 'activity.manage',
  'GET /v1/admin/activity/manage/archive/:id': 'activity.manage',
  'POST /v1/admin/activity/manage/delete': 'activity.manage',
  'GET /v1/admin/accounts': 'accounts.view',
  'POST /v1/admin/accounts': 'accounts.manage',
  'POST /v1/admin/accounts/:email': 'accounts.manage',
  'POST /v1/admin/accounts/:email/remove': 'accounts.manage',
  'POST /v1/admin/accounts/:email/signout': 'accounts.manage',
  'POST /v1/admin/accounts/:email/servant': 'accounts.manage',
  // Primary Admin only, checked inside
  'POST /v1/admin/accounts/:email/primary': 'accounts.manage',
  'POST /v1/admin/accounts/enforce': 'accounts.manage',
  'GET /v1/admin/notify/settings': 'notifications.view',
  'POST /v1/admin/notify/settings': 'notifications.manage',
  'GET /v1/admin/notify/me': ANY_ADMIN,
  'POST /v1/admin/notify/me': ANY_ADMIN,
  'GET /v1/admin/notify/status': 'notifications.view',
  'POST /v1/admin/notify/outbox/:id/dismiss': 'notifications.manage',
  'POST /v1/admin/diag/echo': 'system.manage',
  'POST /v1/admin/diag/housekeeping': 'system.manage',
  'POST /v1/admin/diag/event-fixture': 'system.manage',
  'POST /v1/admin/diag/retention': 'system.manage',
  'POST /v1/admin/diag/gmail-health': 'system.manage',
  'POST /v1/admin/diag/mail-sample': 'system.manage',
  'GET /v1/admin/diag/book-news': 'system.view',
  'GET /v1/admin/publish/status': 'system.view',
  'POST /v1/admin/publish/shadow-check': 'system.manage',
  'GET /v1/admin/publish/revisions': 'publish.publish',
  'POST /v1/admin/publish/restore': 'publish.publish',
  'GET /v1/admin/content/drafts': 'content.view',
  'GET /v1/admin/content/export': 'system.manage',
  'GET /v1/admin/content/status': 'system.view',
  // each call is checked inside against Grants.gs API_PERMS (content/runtime.js), the same table doPost uses
  'POST /v1/admin/content/call': ANY_ADMIN,
  'POST /v1/admin/media/upload': ANY_ADMIN,
  'GET /v1/admin/content/media-status': 'system.view',
  'GET /v1/admin/content/media/:id/file': 'media.view',
  'GET /v1/admin/content/review-input': 'content.view',
  'POST /v1/admin/proofs': 'bookings.edit',
  'GET /v1/admin/proofs/:id': 'bookings.view',
  'DELETE /v1/admin/proofs/:id': 'bookings.manage',

  'GET /v1/admin/participants': 'participants.view',
  'POST /v1/admin/participants': 'participants.add',
  'GET /v1/admin/participants/review': 'participants.view',
  'GET /v1/admin/participants/export': ['participants.view', 'exports.export_pii'],
  'GET /v1/admin/participants/settings': 'participants.view',
  'POST /v1/admin/participants/settings': 'participants.manage',
  'GET /v1/admin/participants/:id': 'participants.view',
  'POST /v1/admin/participants/:id/profile': 'participants.edit',
  'POST /v1/admin/participants/:id/message': 'participants.edit',
  'POST /v1/admin/participants/:id/message/preview': 'participants.edit',
  'POST /v1/admin/participants/:id/email': 'participants.manage',
  'POST /v1/admin/participants/:id/phone': 'participants.manage',
  'POST /v1/admin/participants/:id/dob': 'participants.manage',
  'POST /v1/admin/participants/:id/eligibility': 'participants.manage',
  // Primary Admin only, checked inside (§12.3)
  'POST /v1/admin/participants/:id/role': 'participants.manage',
  'GET /v1/admin/attendance': 'participants.view',
  'POST /v1/admin/attendance/add': 'participants.edit',
  'POST /v1/admin/attendance/remove': 'participants.edit',
  'POST /v1/admin/attendance/points': 'points.edit',
  'POST /v1/admin/attendance/settings': 'participants.manage',
  'POST /v1/admin/participants/:id/view-password': 'participants.view',
  'POST /v1/admin/participants/:id/reset-password': 'participants.manage',
  'GET /v1/admin/participants/:id/avatar': 'participants.view',
  'POST /v1/admin/participants/:id/avatar/delete': 'participants.edit',
  'POST /v1/admin/participants/:id/block': 'participants.edit',
  'POST /v1/admin/participants/:id/unblock': 'participants.manage',
  'POST /v1/admin/participants/:id/sessions/revoke': 'participants.manage',
  // participants.manage or bookings.manage, checked inside
  'POST /v1/admin/participants/:id/resend': 'participants.view',
  'GET /v1/admin/participants/:id/points': 'participants.view',
  'POST /v1/admin/participants/:id/points': 'points.edit',
  'POST /v1/admin/participants/:id/transfer': 'points.approve',
  'GET /v1/admin/points/seasons': 'points.view',
  'POST /v1/admin/points/seasons': 'points.approve',
  'GET /v1/admin/points/seasons/:id': 'points.view',
  'GET /v1/admin/points/seasons/:id/part/:part': 'points.view',
  'GET /v1/admin/points/seasons/:id/preview': 'points.view',
  'POST /v1/admin/points/seasons/:id/close': 'points.approve',
  'GET /v1/admin/comp': 'competitions.view',
  'GET /v1/admin/comp/badges': ANY_ADMIN,
  // an admin's own devices: the email is always the session's
  'POST /v1/admin/push/subscribe': ANY_ADMIN,
  'POST /v1/admin/push/unsubscribe': ANY_ADMIN,
  'POST /v1/admin/push/devices': ANY_ADMIN,
  'POST /v1/admin/push/remove': ANY_ADMIN,
  'POST /v1/admin/push/test': ANY_ADMIN,
  'POST /v1/admin/push/check': 'push.view',
  'POST /v1/admin/push/state': 'push.view',
  'POST /v1/admin/push/auto': 'push.view',
  'POST /v1/admin/push/schedule': 'push.view',
  'POST /v1/admin/push/send': 'push.manage',
  'GET /v1/admin/push/reach': 'push.view',
  'POST /v1/admin/push/reach': 'push.manage',
  'POST /v1/admin/push/reach/send': 'push.manage',
  'POST /v1/admin/push/schedule/cancel': 'push.manage',
  // «الأعياد» (greet/greet.js)
  'GET /v1/admin/greet': 'push.view',
  'GET /v1/admin/greet/people': 'push.manage',
  'POST /v1/admin/greet': 'push.manage',
  'POST /v1/admin/greet/feast': 'push.manage',
  'POST /v1/admin/greet/preview': 'push.manage',
  'POST /v1/admin/greet/test': 'push.manage',
  'POST /v1/admin/greet/send': 'push.manage',
  // Step 5: the same permissions Apps Script asked (Grants.gs API_PERMS)
  'POST /v1/admin/tools/github': 'system.view',
  'POST /v1/admin/tools/media': 'media.view',
  'POST /v1/admin/tools/maps': 'content.edit',
  'POST /v1/admin/tools/fetch-media': 'media.add',
  'POST /v1/admin/tools/live-stage': 'content.edit',
  'POST /v1/admin/tools/migration': 'system.manage',
  'POST /v1/admin/tools/migrate': 'system.manage',
  'POST /v1/admin/tools/admins': 'accounts.view',
  // «خبزنا اليومي» (bread/admin.js); the module / push switches inside the settings are the Primary Admin's
  // how many downloaded the Android app (app/android.js): numbers only
  'GET /v1/admin/app': ANY_ADMIN,
  'GET /v1/admin/films': 'films.manage',
  'POST /v1/admin/films/:slug': 'films.manage',
  'GET /v1/admin/films/:slug/files': 'films.manage',
  'POST /v1/admin/films/:slug/file': 'films.manage',
  'GET /v1/admin/bread/programs': 'bread.content',
  'POST /v1/admin/bread/programs': 'bread.content',
  'POST /v1/admin/bread/programs/:id/topics': 'bread.content',
  'GET /v1/admin/bread/programs/:id/topics': 'bread.content',
  'POST /v1/admin/bread/programs/:id/activate': 'bread.content',
  'POST /v1/admin/bread/programs/:id/stop': 'bread.content',
  'POST /v1/admin/bread/programs/:id/delete': 'bread.content',
  'GET /v1/admin/bread/stats': 'bread.stats',
  'GET /v1/admin/bread/reflections': 'bread.reflections',
  'GET /v1/admin/bread/talk': 'bread.comments',
  'POST /v1/admin/bread/talk/delete': 'bread.comments',
  'POST /v1/admin/bread/talk/clear': 'bread.comments',
  'POST /v1/admin/bread/talk/lock': 'bread.comments',
  'POST /v1/admin/bread/talk/stay': 'bread.comments',
  'GET /v1/admin/games': 'games.view',
  'GET /v1/admin/games/:id': 'games.view',
  'POST /v1/admin/games': 'games.edit',
  'POST /v1/admin/games/pics': 'games.edit',
  'POST /v1/admin/games/:id': 'games.edit',
  'POST /v1/admin/games/:id/archive': 'games.edit',
  'POST /v1/admin/games/:id/publish': 'games.publish',
  'POST /v1/admin/games/hosts': 'games.hosts',
  'POST /v1/admin/games/hosts/:id': 'games.hosts',
  'POST /v1/admin/games/hosts/:id/reset': 'games.hosts',
  'POST /v1/admin/games/sessions/:id/end': 'games.hosts',
  'GET /v1/admin/games/sessions/:id': 'games.view',
  'POST /v1/admin/games/sessions/:id/people': 'points.edit',
  'POST /v1/admin/games/sessions/:id/points': 'points.edit',
  'GET /v1/admin/voice/messages': 'voice.view',
  'POST /v1/admin/voice/messages/:id': 'voice.manage',
  'POST /v1/admin/voice/messages/:id/delete': 'voice.manage',
  'GET /v1/admin/voice/settings': 'voice.view',
  'POST /v1/admin/voice/settings': 'voice.manage',
  // Ordis's brain (ordis/admin.js): any admin sees the day's numbers; saving and testing are the primary admin's
  'GET /v1/admin/ordis': ANY_ADMIN,
  'POST /v1/admin/ordis': 'system.manage',
  'POST /v1/admin/ordis/test': 'system.manage',
  'GET /v1/admin/ordis/talks': 'system.manage',
  'POST /v1/admin/ordis/talks': 'system.manage',
  'GET /v1/admin/ordis/talk': 'system.manage',
  'GET /v1/admin/bread/notify': 'bread.content',
  'POST /v1/admin/bread/notify': 'bread.content',
  'POST /v1/admin/bread/notify/rule': 'bread.content',
  'POST /v1/admin/bread/notify/test': 'bread.content',
  'GET /v1/admin/bread/suggest': 'bread.content',
  'GET /v1/admin/bread/feasts': 'bread.content',
  'POST /v1/admin/bread/feasts': 'bread.content',
  'GET /v1/admin/bread/settings': 'bread.content',
  'POST /v1/admin/bread/settings': 'bread.content',
  // the saints registry (P3, bread/saints-admin.js)
  'GET /v1/admin/bread/saints': 'bread.saints',
  'POST /v1/admin/bread/saints/item': 'bread.saints',
  'POST /v1/admin/bread/saints/item/delete': 'bread.saints',
  'POST /v1/admin/bread/saints/item/restore': 'bread.saints',
  'POST /v1/admin/bread/saints/item/revert': 'bread.saints',
  'GET /v1/admin/bread/saints/review': 'bread.saints',
  'POST /v1/admin/bread/saints/publish': 'bread.saints',
  'GET /v1/admin/bread/saints/history': 'bread.saints',
  'POST /v1/admin/bread/saints/restore': 'bread.saints',
  'GET /v1/admin/bread/saints/feasts': 'bread.content',
  'GET /v1/admin/comp/seasons': 'competitions.view',
  'GET /v1/admin/comp/:id/submissions': 'competitions.view',
  'GET /v1/admin/comp/submissions/:id': 'competitions.view',
  'POST /v1/admin/comp/submissions/:id/grade': 'competitions.edit',
  'POST /v1/admin/comp/submissions/:id/void': 'competitions.approve',
  'POST /v1/admin/comp/:id/regrade': 'competitions.approve',
  'GET /v1/admin/store/items': 'store.view',
  'POST /v1/admin/store/items': 'store.edit',
  'POST /v1/admin/store/items/:id/delete': 'store.delete',
  'GET /v1/admin/store/redemptions': 'store.view',
  'POST /v1/admin/store/redemptions/:id/status': 'store.approve',
  'GET /v1/admin/store/schedule': 'store.view',
  'POST /v1/admin/store/schedule': 'store.edit',
  'POST /v1/admin/book/bookings/:id/link': 'bookings.manage',
  'POST /v1/admin/book/events/:id/notify': 'bookings.manage',

  'GET /v1/admin/book/module': 'bookings.view',
  'POST /v1/admin/book/module': 'bookings.manage',
  'GET /v1/admin/book/events': 'bookings.view',
  'POST /v1/admin/book/events/:slug/refresh': 'bookings.edit',
  'POST /v1/admin/book/events/:id/cancel-all': 'bookings.manage',
  'POST /v1/admin/book/events/:id/purge': 'bookings.manage',
  'POST /v1/admin/book/servants/:id/purge': 'bookings.manage',
  'GET /v1/admin/book/bookings': 'bookings.view',
  'POST /v1/admin/book/bookings': 'bookings.create_cash',
  'GET /v1/admin/book/bookings/:id': 'bookings.view',
  'POST /v1/admin/book/bookings/:id/lock': 'bookings.edit',
  'DELETE /v1/admin/book/bookings/:id/lock': 'bookings.edit',
  'POST /v1/admin/book/bookings/:id/confirm': 'bookings.approve',
  'POST /v1/admin/book/bookings/:id/reject': 'bookings.approve',
  'POST /v1/admin/book/bookings/:id/cancel': 'bookings.manage',
  'POST /v1/admin/book/bookings/:id/reopen': 'bookings.manage',
  'POST /v1/admin/book/bookings/:id/update': 'bookings.edit',
  'POST /v1/admin/book/bookings/:id/payments': ['bookings.approve', 'finance.manage'],
  'POST /v1/admin/book/payments/:id/void': 'finance.manage',
  'POST /v1/admin/book/claims/:id/reject': ['bookings.approve', 'finance.manage'],
  'GET /v1/admin/book/summary': 'bookings.view',
  'GET /v1/admin/book/export': 'exports.export',
  'GET /v1/admin/book/report': 'exports.export',
  'GET /v1/admin/book/events/:id/handovers': 'finance.view',
  'GET /v1/admin/book/finance': 'finance.view',
  'GET /v1/admin/book/events/:id/reminders': 'bookings.view',
  'POST /v1/admin/book/events/:id/reminders': 'bookings.edit',
  'POST /v1/admin/book/events/:id/handovers': 'finance.manage',
  'POST /v1/admin/book/handovers/:id/void': 'finance.manage'
});

/*
 * Routes whose handler limits itself to the admin's own servant (ctx.perm.servantId).
 * Every other route needs scope 'all', so an 'own' grant never reaches a handler that ignores it.
 */
export const OWN_SCOPE_ROUTES = Object.freeze(['POST /v1/admin/book/bookings']);

export function routePerm(route) {
  return ROUTE_PERMS[route.method + ' ' + route.path];
}

/* The actor's grants + the switch, read once per request (one D1 round trip). */
async function loadAccess(ctx) {
  if (ctx.access) return ctx.access;
  const email = ctx.actor.email;
  const rows = (await retry(() => ctx.env.DB.prepare(
    "SELECT 'g' AS k, perm, scope FROM admin_grants WHERE email = ? " +
    "UNION ALL SELECT 's' AS k, value AS perm, NULL AS scope FROM settings WHERE key = 'PERMS_ENFORCE' " +
    "UNION ALL SELECT 'a' AS k, servant_id AS perm, NULL AS scope FROM admins WHERE email = ?"
  ).bind(email, email).all())).results;
  const grants = new Map();
  let enforce = false;
  let servantId = null;
  for (const r of rows) {
    if (r.k === 'g') grants.set(r.perm, r.scope === 'own' ? 'own' : 'all');
    else if (r.k === 's') enforce = String(r.perm) === '1';
    else if (r.k === 'a') servantId = r.perm || null;
  }
  ctx.access = { enforce, grants, servantId, primary: ctx.actor.role === 'primary' };
  return ctx.access;
}

/*
 * requirePerm(ctx, perm, { scope }) → { perm, scope, servantId }, or throws denied.
 * `perm`: a catalog key, a list (all of them), or ANY_ADMIN.
 * `scope`: what the request needs — 'own' (default: any grant does) or 'all'.
 * The returned scope is what the admin holds ('own' → the handler limits
 * itself to `servantId`; an 'own' grant without a linked servant is refused).
 */
export async function requirePerm(ctx, perm, { scope = 'own' } = {}) {
  if (!ctx.actor) throw new ApiError('auth', 'no actor');
  if (perm === ANY_ADMIN) return { perm, scope: 'all', servantId: null };
  const list = Array.isArray(perm) ? perm : [perm];
  if (!list.length || list.some(p => !KNOWN.has(p))) throw new ApiError('denied', 'perm unknown', { perm: list.join(',') || null });
  const a = await loadAccess(ctx);
  let held = 'all';
  for (const p of list) {
    let s;
    if (a.primary) s = 'all';
    else if (a.grants.has(p)) s = a.grants.get(p);
    else if (!a.enforce && !PRIMARY_DEFAULT.includes(p)) s = 'all';
    if (!s) throw new ApiError('denied', 'perm', { perm: p });
    if (s === 'own') {
      if (scope === 'all' || !a.servantId) throw new ApiError('denied', 'scope', { perm: p });
      held = 'own';
    }
  }
  return { perm, scope: held, servantId: held === 'own' ? a.servantId : null };
}

/* 'all' | 'own' | '' — what the signed-in admin holds of `perm` (never throws denied) */
export async function heldScope(ctx, perm) {
  const a = await loadAccess(ctx);
  if (a.primary) return 'all';
  if (a.grants.has(perm)) return a.grants.get(perm);
  return !a.enforce && !PRIMARY_DEFAULT.includes(perm) ? 'all' : '';
}

/* The route-level check (index.js): an unmapped admin route is denied while enforcing. */
export async function requireRoutePerm(ctx, route) {
  const key = route.method + ' ' + route.path;
  const perm = ROUTE_PERMS[key];
  if (perm !== undefined) return requirePerm(ctx, perm, { scope: OWN_SCOPE_ROUTES.includes(key) ? 'own' : 'all' });
  const a = await loadAccess(ctx);
  if (a.enforce && !a.primary) throw new ApiError('denied', 'route unmapped');
  return null;
}

/*
 * The grants as Apps Script reads them (POST /v1/sync/grants; apps-script/Grants.gs):
 * active admins only, each admin's grants as one letter per catalog entry
 * ('A' all, 'O' own, '-' none) so the last-good copy fits one Script Property.
 * `adminsSyncTs`: the last allowlist push from Apps Script D1 accepted (the mirror's guard).
 */
export async function grantsSnapshot(db) {
  const [admins, grants, settings] = await retry(() => db.batch([
    db.prepare('SELECT email, name, role, servant_id FROM admins WHERE active = 1 ORDER BY email'),
    db.prepare('SELECT g.email, g.perm, g.scope FROM admin_grants g JOIN admins a ON a.email = g.email AND a.active = 1'),
    db.prepare("SELECT key, value FROM settings WHERE key IN ('PERMS_ENFORCE', 'SYNC_TS_admins')")
  ]));
  const by = new Map();
  for (const g of grants.results) {
    if (!by.has(g.email)) by.set(g.email, new Map());
    by.get(g.email).set(g.perm, g.scope === 'own' ? 'O' : 'A');
  }
  const set = Object.fromEntries(settings.results.map(r => [r.key, r.value]));
  return {
    v: 1,
    enforce: set.PERMS_ENFORCE === '1',
    adminsSyncTs: Number(set.SYNC_TS_admins) || 0,
    perms: PERMS,
    primaryDefault: PRIMARY_DEFAULT,
    admins: admins.results.map(a => {
      const mine = by.get(a.email) || new Map();
      return { email: a.email, name: a.name || '', primary: a.role === 'primary', servantId: a.servant_id || null, g: PERMS.map(p => mine.get(p) || '-').join('') };
    })
  };
}
