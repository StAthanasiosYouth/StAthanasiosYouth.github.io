/**
 * Boot: show the cached copy instantly (returning visitors), fetch the
 * published content.json, keep time-based states current, and wire the
 * top bar (bell, sound), the sheets and deep links.
 */

import { fetchContent, readCached } from './content.js';
import { renderPage, renderError, tickPage, visibilityKey, meetingSnapshot } from './render.js';
import { zonedNow, stamp, meetingStatus } from './schedule.js';
import { shareLink, openQr, shareRow, getApp, shareApp } from './share.js';
import { startRouter, resolveRoute, go, leave, parseHash, followPageHash } from './router.js';
import { openSheet, closeSheet, sheetStyles } from './sheet.js';
import { openBell, refreshOpenBell } from './bell.js';
import { gameStates, visibleNews } from './hub.js';
import { itemSheetContent, typeOf, visibleItems } from './items.js';
import { isSectionLive, liveSections } from './layout.js';
import { openExperience, prepareExperience, hasScene } from './xp.js';
import { iconNode } from './icons.js';
import { startFeel } from './feel.js';
import { play, soundEnabled, setSoundEnabled } from './sound.js';
import { accountBadge, readPass } from './account/link.js';
import { mountNav } from './nav.js';
import { playGameIntro } from './game-intro.js';
import { watchInstall } from './install.js';
import { isEntryPath } from './page/model.js';

let current = null;
let shownKey = '';
let sheetCards = [];

const actions = {
  share: () => shareLink(current.site),
  qr: () => openQr(current.site),
  app: () => getApp(),
  shareApp: () => shareApp(current.site)
};


function clock() {

  const now = zonedNow(current ? current.timezone : 'Africa/Cairo');

  return { now, stamp: stamp(now) };

}


function show(content, animate) {

  current = content;

  const time = clock();

  renderPage(content, time, actions, { animate });
  shownKey = visibilityKey(content, time.stamp);
  // the bell opened from an older copy (a tapped push): it shows what just arrived
  refreshOpenBell(content, time.stamp);

}


async function load() {

  const cached = readCached();

  if (cached && !current) {
    show(cached, true);
    resolveRoute();
  }

  try {
    // the Worker's newer file, when it comes after the page is drawn (content-source.js)
    const fresh = await fetchContent({
      onNewer: later => {
        if (current && JSON.stringify(later) !== JSON.stringify(current)) show(later, false);
      }
    });
    // compare the content itself, not just the revision label of the cached copy
    if (!current || JSON.stringify(fresh) !== JSON.stringify(current)) {
      const first = !current;
      show(fresh, first);
      if (first) resolveRoute();
    }
    else {
      // same content, but the server's clock is known now: apply it at once
      // (the cached render used the device clock, which may be wrong)
      tick();
    }
  }
  catch (error) {
    console.warn(error);
    if (!current) {
      renderError(load);
    }
  }

}


/* Countdowns tick; scheduled things appear, open and expire on time. */
function tick() {

  if (!current || document.hidden) {
    return;
  }

  const time = clock();

  if (visibilityKey(current, time.stamp) !== shownKey) {
    show(current, false);
  }
  else {
    tickPage(current, time);
  }

  for (const card of sheetCards) {
    const entry = gameStates(current, time.stamp).find(g => g.game.id === card.id);
    if (entry) card.update(entry);
  }

}


/* =========================================================
   SHEETS (deep links)
========================================================= */

function openRoute(route) {

  if (!current) {
    return;
  }

  const time = clock();
  const onClose = ({ fromRoute }) => {
    sheetCards = [];
    leave({ fromRoute });
  };

  sheetCards = [];

  // a deep link never opens something whose section isn't showing
  const live = section => isSectionLive(current, time.stamp, section);
  const share = (hash, title) => shareRow(current.site, hash, title);

  if (route.name === 'notifications') {
    openBell(current, time.stamp);
    return;
  }

  if (route.name === 'news') {
    const item = live('news') && visibleNews(current, time.stamp).find(n => n.id === route.id);
    if (!item) return missing();
    withDetail(d => openSheet({ title: item.title, content: d.newsSheetContent(item, time.stamp, share), onClose }));
    return;
  }

  if (route.name === 'activity') {
    const item = (current.activities || []).find(a => a.id === route.id);
    const section = item && liveSections(current, time.stamp).find(s => s.key === item.section);
    if (!item || !section || !visibleItems(current, item.section, time.stamp).includes(item)) return missing();
    withDetail(d => openSheet({ title: item.title, content: itemSheetContent(item, typeOf(current, item), section, time.stamp, share, d.mediaHero), onClose }));
    return;
  }

  if (route.name === 'follow') {
    const link = followableLink(route.id, time.stamp);
    if (!link) return missing();
    openExperience(link, { content: current }, onClose);
    return;
  }

  if (route.name === 'game') {
    const entry = live('games') && gameStates(current, time.stamp).find(g => g.game.id === route.id);
    if (!entry) return missing();
    withDetail(d => {
      const { node, card } = d.gameSheetContent(entry, share);
      sheetCards = [card];
      const dialog = openSheet({ title: entry.game.title, content: node, onClose });
      // into a game: its own short welcome, once per visit (game-intro.js); with a partner, both marks
      const partners = current.partners || {};
      const partner = entry.game.partner && Object.prototype.hasOwnProperty.call(partners, entry.game.partner) ? partners[entry.game.partner] : null;
      playGameIntro(node, { key: 'game:' + entry.game.id, kind: 'game', partner });
      sheetGuide('games', dialog, node);
    });
    return;
  }

  if (route.name === 'meeting') {
    if (!live('meeting')) return missing();
    const status = meetingSnapshot() || meetingStatus(current.meeting, time.now, current.sessions);
    const title = status && status.state === 'live' ? 'الاجتماع دلوقتي'
      : status && status.session && status.session.topic ? 'الاجتماع الجاي' : (current.meeting ? current.meeting.title : 'الاجتماع');
    withDetail(d => {
      const node = d.meetingSheetContent(current, status, time.stamp);
      sheetGuide('meeting', openSheet({ title, content: node, onClose }), node);
    });
  }

}


/* USER GUIDES (Stage 02): a sheet with its own guide (the meeting, a game) shows it the first time it opens, over
   the sheet, and keeps «شرح …» at the sheet's end */
function sheetGuide(key, dialog, node) {
  import('./guide/engine.js').then(m => m.autoGuide(key, { within: dialog, replay: node, tone: 'sheet', delay: 900, hint: 'الشرح ده هتلاقيه دايمًا في آخر الشاشة دي.' })).catch(() => {});
}

/* the home's own guide, for whoever reaches the home without the first visit's path (a member, a deep link, someone
   from before Stage 02): once, when nothing else is open. The path itself marks it seen. */
function homeGuide() {
  const run = () => import('./guide/engine.js').then(m => m.autoGuide('home', { replay: false, delay: 1500, hint: m.HINT_MORE, ctx: () => ({ content: current || {} }) })).catch(() => {});
  (window.requestIdleCallback || (fn => setTimeout(fn, 1200)))(run);
}

/* the home page's spotlight tour (tour/): right after the home's first guide, once; after a refresh in the middle of
   it, the same step. Only a few bytes decide; the tour itself loads only when it is due. */
function homeTour() {
  const ask = () => Promise.all([import('./guide/state.js'), import('./tour/plan.js')]).then(([state, plan]) => {
    const s = state.spotState();
    const at = state.spotAt();
    const due = (at && Number.isInteger(at.i)) || (!s.v && s.due) || (s.v && s.v < plan.TOUR.v);
    if (due) return import('./tour/spotlight.js').then(m => m.autoTour(() => ({ content: current || {} })));
    return null;
  }).catch(error => console.warn(error));
  (window.requestIdleCallback || (fn => setTimeout(fn, 1200)))(ask);
  addEventListener('athanasios:guide-done', event => { if (event.detail && event.detail.key === 'home') ask(); });
}

/* the sheets' content (detail.js) is not part of the first visit: it comes
   with the sheets' stylesheet (the first touch, or a deep link). A route
   that changed meanwhile is not opened late. */
let detailModule = null;

const detail = () => (detailModule ||= import('./detail.js'));

function withDetail(open) {

  const hash = location.hash;

  detail().then(module => {
    if (location.hash === hash) open(module);
  }).catch(error => console.warn(error));

}


/* a link with a mini-experience that is showing right now */
function followableLink(id, nowStamp) {

  const live = new Set(liveSections(current, nowStamp).map(s => s.key));
  const candidates = [
    ...(live.has('featured') ? current.featured : []),
    ...current.sections.filter(s => live.has(s.key)).flatMap(s => s.links)
  ];

  return candidates.find(link => link.id === id && hasScene(link.experience)) || null;

}


/* a shared link to something that already expired */
function missing() {

  history.replaceState(history.state, '', location.href.split('#')[0]);
  closeSheet({ silent: true });

}


/* =========================================================
   TOP BAR
========================================================= */

function setupTopbar() {

  const bell = document.getElementById('bell');
  const sound = document.getElementById('sound-toggle');
  const bar = document.getElementById('topbar');

  bell.addEventListener('click', () => {
    if (current) go('notifications');
  });

  const paintSound = () => {
    const on = soundEnabled();
    sound.replaceChildren(iconNode(on ? 'sound-on' : 'sound-off'));
    sound.setAttribute('aria-pressed', String(on));
    sound.setAttribute('aria-label', on ? 'أصوات الواجهة: شغالة' : 'أصوات الواجهة: مقفولة');
  };

  sound.addEventListener('click', () => {
    const on = !soundEnabled();
    setSoundEnabled(on);
    paintSound();
    if (on) play('success');
  });

  paintSound();

  accountBadge(bar.querySelector('.topbar__actions'), new URL('../../', import.meta.url), { cls: 'topbar__btn', before: sound });
  mountNav();

  // a soft tap sound on buttons and cards (only when enabled)
  document.addEventListener('click', event => {
    if (event.target.closest('#sound-toggle, .sheet__close')) return;
    if (event.target.closest('button, a.btn, .tile, .row-link, .note-item, .news-card, .news-lead, .s2-ev, .s2-nw, .s2-chip, .s2-all')) play('tap');
  });

  // a social link: its scene starts loading as the finger lands (or the mouse arrives)
  const prepare = event => {
    const link = event.target.closest && event.target.closest('[data-experience]');
    if (link) prepareExperience(link.dataset.experience);
  };
  document.addEventListener('pointerdown', prepare, { passive: true });
  document.addEventListener('pointerover', prepare, { passive: true });

  // the sheets' stylesheet: on the first touch, click or key, before any
  // sheet can open (a deep link loads it itself)
  const warm = () => {
    sheetStyles();
    detail();
    for (const type of ['pointerdown', 'keydown']) document.removeEventListener(type, warm, true);
  };
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, warm, { capture: true, passive: true });

}


/* =========================================================
   PUSH NOTIFICATIONS
   push.js (and Firebase) load only when something needs doing; this
   reads the device's memo (push-env.js MEMO_KEY) to decide.
========================================================= */

const PUSH_MEMO = 'athanasios.push.v1';
// the token refresh and the invitation's gap (push-env.js REFRESH_MS, NUDGE_GAP_MS)
const PUSH_WEEK_MS = 7 * 86400000;

function startPush() {

  const nav = navigator;
  const supported = 'serviceWorker' in nav && 'PushManager' in window && 'Notification' in window;

  // a notification tapped while the site is open: sw.js asks us to open its item
  if ('serviceWorker' in nav) {
    nav.serviceWorker.addEventListener('message', event => {
      const data = event.data;
      if (!data || data.type !== 'athanasios:open' || typeof data.url !== 'string') return;
      const url = new URL(data.url, location.href);
      if (url.origin !== location.origin) return;
      // a competition / «نقاطي» / a service page / an event: its own page, in this tab
      if (/^\/(competition\/[a-z0-9-]{2,40}|points)\/$/.test(url.pathname) || isEntryPath(url.pathname)) {
        location.assign(url.href);
        return;
      }
      const route = parseHash(url.hash);
      if (route) go(route.name, route.id);
      else followPageHash(url.hash);
    });
  }

  let memo = {};
  try {
    memo = JSON.parse(localStorage.getItem(PUSH_MEMO) || 'null') || {};
    // one visit per browser session (for the invitation, from the second visit)
    if (!sessionStorage.getItem(PUSH_MEMO)) {
      sessionStorage.setItem(PUSH_MEMO, '1');
      memo.visits = (Number(memo.visits) || 0) + 1;
      localStorage.setItem(PUSH_MEMO, JSON.stringify(memo));
    }
  }
  catch {
    return;   // no storage: nothing to remember, nothing to refresh
  }

  const later = (run, delay) => setTimeout(() => {
    const idle = window.requestIdleCallback || (fn => fn());
    idle(() => import('./push.js').then(run).catch(error => console.warn(error)));
  }, delay);

  if (memo.token) {
    // subscribed: confirm the token weekly, or tidy up if it was turned off in the browser
    if (!supported || Notification.permission !== 'granted' || !(Date.now() - (Number(memo.at) || 0) < PUSH_WEEK_MS)) {
      later(push => push.refresh(), 6000);
    }
    if (supported && Notification.permission === 'granted') return;
  }

  // push is off here but could be turned on (an iPhone Safari tab: via the Home Screen):
  // the bell's hint, and the invitation card when it's due (push.js invite)
  const appleTouch = /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (supported ? Notification.permission !== 'denied' : appleTouch) {
    later(push => push.invite(), 2500);
  }

}


/* =========================================================
   START
========================================================= */

/* a servant's phone camera opened a member's attendance code (/#att/<code>): the ordinary home page, no opening or
   guides, and the person's card over it (attendance/card.js) */
const ATT = /^#att\/([a-z2-7]{16})$/;

function attendanceLink() {

  const code = (ATT.exec(location.hash) || [])[1];
  if (!code) return false;
  import('./attendance/card.js').then(m => m.openCard({ code }))
    .then(() => { if (ATT.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); })
    .catch(error => console.warn(error));
  return true;

}


function startSite() {

  // #competition/<slug> and #points are other pages: go there before anything loads
  if (followPageHash()) return;

  const scanned = attendanceLink();
  window.addEventListener('hashchange', attendanceLink);

  setInterval(tick, 15000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      tick();
      // pick up a publish that happened while the tab was in the background
      if (current) load();
    }
  });

  /* This page is never meant to be embedded by another site (clickjacking).
     GitHub Pages can't send frame headers, so leave the frame instead. */
  if (window.top !== window.self) {
    try {
      window.top.location.replace(window.location.href);
    }
    catch {
      // sandboxed frame: nothing more we can do
    }
  }

  // the installed site app lives at /index.html (its manifest scope; /admin/ is another
  // app): "/" is the same page. Inside the app say /index.html, so it stays in its own
  // scope; in a browser tab the address stays the clean family domain (owner,
  // 2026-11-24: "/index.html" looks like a file on a computer, not the family's site).
  // Shared links say "/" too (share.js).
  if (location.pathname === '/' && window.top === window.self && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true)) {
    history.replaceState(history.state, '', `/index.html${location.search}${location.hash}`);
  }

  watchInstall();
  startFeel();
  setupTopbar();
  startRouter(openRoute);
  // the card opening covers the page: build it once the gate has come in, not during its entrance (a phone's
  // processor does one thing at a time); with no opening, or the member's welcome, at once as before
  if (document.documentElement.getAttribute('data-intro') === 'card') setTimeout(load, 1300);
  else load();
  startIntro();
  if (!scanned) {
    startPush();
    homeGuide();
    homeTour();
  }
  // the code and the site with no connection, and a servant's waiting scans (attendance/keep.js: signed in only)
  setTimeout(() => import('./attendance/keep.js').then(m => m.keepForOffline()).catch(() => {}), scanned ? 1500 : 5000);
  offlineStrip();

}


/* the opening (intro.js decided before the first paint): the card intro for someone with no account yet, the
   member's welcome once the page is drawn (it measures the top bar's logo and tells the next meeting) */
function startIntro() {
  const html = document.documentElement;
  const kind = html.getAttribute('data-intro');
  const failed = error => { console.warn(error); html.removeAttribute('data-intro'); };
  if (kind === 'card') {
    // the welcome's two buttons open their own short guide (Stage 02: intro-card.js, guide/)
    import('./intro-card.js').then(m => m.playCardIntro()).catch(failed);
  }
  else if (kind === 'member') {
    const since = performance.now();
    const wait = () => {
      if (current && document.querySelector('#main [data-area="meeting"]:not(.skeleton), #main section.meeting, #main footer')) {
        import('./intro-member.js').then(m => m.playMemberIntro({ status: meetingSnapshot(), now: new Date() })).catch(failed);
      }
      else if (performance.now() - since > 4000) html.removeAttribute('data-intro');
      else requestAnimationFrame(wait);
    };
    wait();
  }
}


/* no connection: a strip that says so, with the way to the attendance code (approved: docs/attendance/shots/7-offline) */
function offlineStrip() {

  let strip = null;
  const paint = () => {
    const off = navigator.onLine === false && !!readPass();
    if (off && !strip) {
      strip = document.createElement('a');
      strip.className = 'offline-strip';
      strip.href = new URL('../../account/#me/attendance', import.meta.url).href;
      strip.textContent = 'إنت من غير نت. كود حضورك شغال، دوس تفتحه.';
      document.body.prepend(strip);
    }
    else if (!off && strip) {
      strip.remove();
      strip = null;
    }
  };
  addEventListener('online', paint);
  addEventListener('offline', paint);
  paint();

}


/* the admin's preview (preview.js): same page, the draft instead of content.json */
function startPreview() {

  startFeel();
  setupTopbar();
  startRouter(openRoute);
  setInterval(tick, 15000);

  import('./preview.js').then(({ listen }) => listen(content => {
    const first = !current;
    closeSheet({ silent: true });
    show(content, true);
    if (first) resolveRoute();
  }));

}


if (document.documentElement.hasAttribute('data-preview')) {
  startPreview();
}
else {
  startSite();
}
