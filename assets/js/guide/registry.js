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
 * «حسابي» keeps its own walkthrough (account/onboard.js): its seen-state is the account's (server, every device).
 *
 * Adding a section: write guides/<key>.js (see guides/news.js, the smallest), add it here, call autoGuide('<key>')
 * from the section's page once its content is on screen. Rule: docs/USER-GUIDES.md (the Definition of Done).
 */

export const GUIDES = {
  join: { v: 1, news: [], title: 'مميزات الحساب', load: () => import('./guides/join.js') },
  home: { v: 1, news: [], title: 'الرئيسية', load: () => import('./guides/home.js') },
  meeting: { v: 1, news: [], title: 'الاجتماع', load: () => import('./guides/meeting.js') },
  events: { v: 1, news: [], title: 'الفعاليات والحجز', load: () => import('./guides/events.js') },
  competitions: { v: 1, news: [], title: 'المسابقات', load: () => import('./guides/competitions.js') },
  points: { v: 1, news: [], title: 'نقاطي والمتجر', load: () => import('./guides/points.js') },
  bread: { v: 1, news: [], title: 'خبزنا اليومي', load: () => import('./guides/bread.js') },
  church: { v: 1, news: [], title: 'حول كنيستنا', load: () => import('./guides/church.js') },
  services: { v: 1, news: [], title: 'خدماتنا', load: () => import('./guides/services.js') },
  voice: { v: 1, news: [], title: 'صوتك يهمنا', load: () => import('./guides/voice.js') },
  games: { v: 1, news: [], title: 'التحديات والألعاب', load: () => import('./guides/games.js') },
  news: { v: 1, news: [], title: 'جديد الأسرة', load: () => import('./guides/news.js') }
};
