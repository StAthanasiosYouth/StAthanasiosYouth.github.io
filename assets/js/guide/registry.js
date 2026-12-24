/*
 * USER GUIDES — the list (Stage 02). One entry per guide; its steps live in guides/<key>.js and load only when shown.
 *
 *   v      the guide's version. Raise it whenever its steps change, so a manual replay (always the newest) and the
 *          device's record stay right. A raise alone shows nothing to someone who saw an older version.
 *   news   the versions that ADDED something worth telling people who already saw the guide: on their next visit to
 *          the section they get only the steps marked `since: <that version>` («جديد هنا»), once. Leave it empty for
 *          wording fixes. Never list a version for a removal: removed steps simply go.
 *   title  the section's name, as the page calls it (the replay button says «شرح <title>»).
 *
 * «حسابي»: its first page has its walkthrough (guides/account.js, opened by account/onboard.js; seen-state on the
 * server, every device);
 * each of its sections has a guide here (my-*), shown the first time that section opens.
 * A list and the pages it opens are separate guides (events / event, services / service): every new page explains
 * itself the first time it is opened.
 *
 * Adding a section: write guides/<key>.js (see guides/news.js, the smallest), add it here, call autoGuide('<key>')
 * from the section's page once its content is on screen. Rule: docs/USER-GUIDES.md (the Definition of Done).
 */

export const GUIDES = {
  join: { v: 2, news: [], title: 'مميزات الحساب', load: () => import('./guides/join.js') },
  home: { v: 1, news: [], title: 'الرئيسية', load: () => import('./guides/home.js') },
  meeting: { v: 1, news: [], title: 'الاجتماع', load: () => import('./guides/meeting.js') },
  events: { v: 2, news: [], title: 'الفعاليات والحجز', load: () => import('./guides/events.js') },
  event: { v: 1, news: [], title: 'صفحة الفعالية', load: () => import('./guides/event.js') },
  competitions: { v: 2, news: [], title: 'المسابقات', load: () => import('./guides/competitions.js') },
  competition: { v: 1, news: [], title: 'صفحة المسابقة', load: () => import('./guides/competition.js') },
  points: { v: 1, news: [], title: 'نقاطي والمتجر', load: () => import('./guides/points.js') },
  bread: { v: 1, news: [], title: 'خبزنا اليومي', load: () => import('./guides/bread.js') },
  church: { v: 1, news: [], title: 'حول كنيستنا', load: () => import('./guides/church.js') },
  services: { v: 2, news: [], title: 'خدماتنا', load: () => import('./guides/services.js') },
  service: { v: 2, news: [], title: 'صفحة الخدمة', load: () => import('./guides/service.js') },
  voice: { v: 1, news: [], title: 'صوتك يهمنا', load: () => import('./guides/voice.js') },
  games: { v: 1, news: [], title: 'التحديات والألعاب', load: () => import('./guides/games.js') },
  news: { v: 1, news: [], title: 'جديد الأسرة', load: () => import('./guides/news.js') },
  account: { v: 2, news: [], title: 'حسابك', load: () => import('./guides/account.js') },
  'my-attendance': { v: 1, news: [], title: 'كود حضوري', load: () => import('./guides/my-attendance.js') },
  'my-scanner': { v: 1, news: [], title: 'سكانر الحضور', load: () => import('./guides/my-scanner.js') },
  'my-bookings': { v: 1, news: [], title: 'حجوزاتي', load: () => import('./guides/my-bookings.js') },
  'my-results': { v: 1, news: [], title: 'مسابقاتي ونتايجي', load: () => import('./guides/my-results.js') },
  'my-points': { v: 1, news: [], title: 'نقاطي والمتجر', load: () => import('./guides/my-points.js') },
  'my-orders': { v: 1, news: [], title: 'طلباتي', load: () => import('./guides/my-orders.js') },
  'my-profile': { v: 1, news: [], title: 'بياناتي', load: () => import('./guides/my-profile.js') },
  'my-notify': { v: 1, news: [], title: 'الإشعارات', load: () => import('./guides/my-notify.js') },
  'my-security': { v: 1, news: [], title: 'أمان الحساب', load: () => import('./guides/my-security.js') },
  'my-support': { v: 1, news: [], title: 'الدعم الفني', load: () => import('./guides/my-support.js') }
};
