/**
 * HOME (site redesign S2, W4): the home page's own arrangement of the live widgets.
 *
 * render.js builds every widget as before (the scenes on تابعنا and صوتك يهمنا, the ringing phone, the support chat,
 * the meeting card and its week, the map, share/QR); this module only places them and adds the new parts:
 *   · Suggestions on top: the featured cards, then the services (content.json featured[], then the «خدماتنا» section,
 *     PLAN §1.5), one slide per view, turning by themselves every 5 s, dots, and the quick links under them
 *   · beside them (desktop) / under them (phone): the guest's account nudge or the member's greeting + the meeting
 *   · «الفعاليات الجاية» and «جديد الأسرة» as rails (only when something is published: an empty section is not built),
 *     «خدماتنا» a rail on the phone, «الكل ‹» on each
 *   · the two people cards as a pair on wider screens
 * The rest keeps the admin's order (layout.js). Nothing here is sample data.
 */

import { h } from './dom.js';
import { iconNode } from './icons.js';
import { go } from './router.js';
import { MONTH_NAMES, arabicDigits, relativeTime, stampDate as parts, eventWhen as whenLine } from './words.js';
import { entryButton, entryHref, typeOf, visibleItems, partnerChip } from './items.js';
import { sectionBanner } from './hub.js';
import { readSession, readFace } from './account/link.js';
import { bookApiUrl } from './page/book-config.js';
import { hasCompetitions } from './comp/listing.js';
import { slideOn, anyChosen, settleSlides, cardOf } from './slide.js';

const ROOT = new URL('../../', import.meta.url);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let slideTimer = 0;


function storage(name) {
  try {
    return globalThis[name] || null;
  }
  catch {
    return null;
  }
}

const signedIn = () => !!readSession(storage('localStorage'), storage('sessionStorage'));


/* ---------- section heads: the live title + «الكل ‹» + arrows (desktop) ---------- */

function allLink(href, count) {
  return h('a', { class: 's2-all', href: new URL(href, ROOT).href }, `الكل${count ? ` (${count})` : ''} ‹`);
}

function arrows(label) {
  return h('span', { class: 's2-arrows' },
    h('button', { type: 'button', 'data-dir': '1', 'aria-label': `${label}: السابق` }, iconNode('chevron')),
    h('button', { type: 'button', 'data-dir': '-1', 'aria-label': `${label}: التالي` }, iconNode('chevron')));
}

function head(icon, title, id, href, count) {
  return h('div', { class: 'section-head s2-head' },
    h('h2', { class: 'widget__title', id }, iconNode(icon), title),
    href ? allLink(href, count) : null,
    arrows(title));
}


/* ---------- Suggestions ---------- */

/* a service as a slide: the same card as «صوتك يهمنا» (the featured card), with its own poster in the same
   banner shape (the slides keep one height) */
function serviceSlide(item, type, shape) {
  const href = entryHref(item);
  const card = h('article', { class: 'widget featured', 'data-slide': 'service', 'data-key': `s.${item.id}` },
    h('div', { class: 'featured__art', 'aria-hidden': 'true' }, iconNode(type.icon || 'theatre')),
    h('div', { class: 'featured__body' },
      h('h2', { class: 'featured__title' }, h('a', { class: 'stretched', href }, item.title)),
      item.subtitle ? h('p', { class: 'featured__text' }, item.subtitle) : null,
      h('span', { class: 'featured__cta', 'aria-hidden': 'true' }, 'ادخل صفحة الفريق', iconNode('arrow'))));
  if (item.image) {
    card.prepend(sectionBanner({ banner: shape ? { ...item.image, w: shape.w, h: shape.h } : item.image }));
    card.classList.add('has-banner');
  }
  return card;
}

function suggestions(featured, services, servicesSection, chips, acts = [], actsSection = {}) {
  const track = h('div', { class: 's2-sugg__track' });
  const tag = (icon, word) => h('span', { class: 's2-slide__tag', 'aria-hidden': 'true' }, iconNode(icon), word);

  featured.forEach(el => track.append(el));
  services.forEach(el => track.append(el));
  acts.forEach(el => track.append(el));
  [...track.children].forEach((slide, i) => {
    slide.classList.add('s2-slide');
    slide.dataset.kind = i < featured.length ? 'featured' : 'service';   // «خبزنا اليومي» can stand after the featured ones
    slide.prepend(i < featured.length ? tag('star', 'مميز') : acts.includes(slide) ? tag(actsSection.icon || 'ticket', actsSection.title || 'الفعاليات') : tag(servicesSection.icon || 'theatre', servicesSection.title || 'خدماتنا'));
  });

  const n = track.children.length;
  const dots = h('div', { class: 's2-sugg__dots', hidden: n < 2 },
    [...track.children].map((s, i) => h('button', { type: 'button', class: i ? null : 'on', 'aria-label': `شريحة ${arabicDigits(i + 1)} من ${arabicDigits(n)}` }, h('i'))));

  // what the admin turned off is out at once; the cards the site fills itself join in startHome()
  [...track.children].filter(s => slideOn(s.dataset.key) === false).forEach(s => s.remove());

  return h('section', { class: 's2-sugg', 'data-area': 's2-sugg', 'aria-label': 'مقترحات' }, track, dots,
    h('nav', { class: 's2-chips', 'aria-label': 'اختصارات' }, chips));
}

/* one slide per view, turning by itself every 5 s; a touch, a dot or the keyboard inside restarts the wait */
function turnSlides(section) {
  clearInterval(slideTimer);
  const track = section.querySelector('.s2-sugg__track');
  const dots = section.querySelector('.s2-sugg__dots');
  const n = track.children.length;
  let cur = 0;

  const mark = () => [...dots.children].forEach((d, i) => {
    d.classList.toggle('on', i === cur);
    d.setAttribute('aria-current', i === cur ? 'true' : 'false');
  });
  const goTo = (i, smooth = true) => {
    cur = (i + n) % n;
    const s = track.children[cur];
    track.scrollTo({ left: s.offsetLeft - track.offsetLeft - (track.clientWidth - s.clientWidth) / 2, behavior: smooth && !reduced.matches ? 'smooth' : 'auto' });
    mark();
  };
  const arm = () => {
    clearInterval(slideTimer);
    // still slides: reduced motion, a hidden page (no turning nobody sees), one slide
    if (n > 1 && !reduced.matches) slideTimer = setInterval(() => { if (!document.hidden && section.isConnected) goTo(cur + 1); }, 5000);
    // the bar under the current dot fills again from the start
    // (a fresh bar, not a class toggle: the dot keeps its width, nothing moves)
    const bar = dots.querySelector('.on i');
    if (bar) bar.replaceWith(h('i'));
  };

  track.addEventListener('scroll', () => {
    const mid = track.getBoundingClientRect().left + track.clientWidth / 2;
    let best = 0, bd = 1e9;
    [...track.children].forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bd) { bd = d; best = i; }
    });
    if (best !== cur) { cur = best; mark(); }
  }, { passive: true });
  ['pointerdown', 'touchstart', 'focusin'].forEach(t => track.addEventListener(t, arm, { passive: true }));
  [...dots.children].forEach((d, i) => d.addEventListener('click', () => { goTo(i); arm(); }));
  // the spotlight tour (tour/) shows one slide and holds it while it is lit; -1 lets the slides turn again
  section.addEventListener('spot:slide', event => {
    if (event.detail >= 0) { clearInterval(slideTimer); goTo(event.detail, false); }
    else arm();
  });
  mark();
  arm();
}


/* ---------- quick links ---------- */

function chip(icon, word, target) {
  const attrs = typeof target === 'string'
    ? { href: target }
    : {
      href: `#${target.id}`,
      onclick: event => {
        event.preventDefault();
        target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
      }
    };
  return h('a', { class: 's2-chip', ...attrs }, iconNode(icon), h('span', {}, word));
}


/* ---------- the guest's nudge / the member's greeting ---------- */

const NUDGE_KEY = 'athanasios.home.nudge.v1';

function nudge() {
  try {
    if (storage('sessionStorage')?.getItem(NUDGE_KEY) === 'off') return null;
  }
  catch { /* it shows */ }
  const card = h('div', { class: 'widget s2-join', 'data-area': 's2-join' },
    h('span', { class: 's2-join__ic', 'aria-hidden': 'true' }, iconNode('user')),
    h('div', {}, h('b', {}, 'اعمل حسابك في دقيقة'), h('small', {}, 'علشان تحجز في الفعاليات، وتتابع نقطك والمسابقات')),
    h('a', { class: 'btn btn--primary btn--small', href: new URL('account/', ROOT).href }, 'اعمل حساب'),
    h('button', {
      class: 's2-join__x', type: 'button', 'aria-label': 'مش دلوقتي',
      onclick: () => {
        try { storage('sessionStorage')?.setItem(NUDGE_KEY, 'off'); } catch { /* gone for this page */ }
        const next = card.nextElementSibling;
        card.remove();
        next?.querySelector('a, button')?.focus({ preventScroll: true });
      }
    }, '×'));
  return card;
}

let summaryAsked = null;

/* «نقطك ٠ · مفيش حجوزات مستنية»: the account's summary, asked once per page */
function fillSummary(line) {
  const session = readSession(storage('localStorage'), storage('sessionStorage'));
  if (!session) return;
  summaryAsked ||= fetch(`${bookApiUrl()}/v1/account/summary`, { headers: { authorization: `Bearer ${session.token}` } })
    .then(res => res.json())
    .then(reply => (reply && reply.ok ? reply : null))
    .catch(() => null);
  summaryAsked.then(reply => {
    if (!reply || !line.isConnected) return;
    const balance = Number(reply.points && reply.points.balance) || 0;
    const coming = (reply.bookings && reply.bookings.coming) || [];
    const waiting = coming.filter(b => b.status === 'pending' || Number(b.left) > 0).length;
    const pts = document.querySelector('.s2-chip[href$="points/"] span');
    if (pts) pts.textContent = `نقاطي: ${arabicDigits(balance)}`;
    line.textContent = `نقطك ${arabicDigits(balance)} · ${waiting ? `${arabicDigits(waiting)} ${waiting === 1 ? 'حجز مستني' : 'حجوزات مستنية'}` : 'مفيش حجوزات مستنية'}`;
  });
}

async function openLook() {
  const session = readSession(storage('localStorage'), storage('sessionStorage'));
  const { openTint } = await import('./tint.js');
  const { toast } = await import('./share.js');
  openTint({
    save: async tint => {
      const res = await fetch(`${bookApiUrl()}/v1/account/prefs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${session ? session.token : ''}` },
        body: JSON.stringify({ prefs: { tint } })
      });
      const reply = await res.json().catch(() => ({}));
      if (!reply.ok || reply.tint !== tint) throw new Error(reply.code || 'tint');
    },
    onSaved: tint => toast(`اتحفظ اللون: ${window.SiteLook.tints[tint].name}`)
  });
}

function greeting() {
  const face = readFace(storage('localStorage'), storage('sessionStorage')) || {};
  const name = String(face.firstName || '').trim();
  const line = h('small', {}, ' ');
  const avatar = face.photo && /^data:image\/(?:webp|jpeg);base64,/.test(face.photo)
    ? h('span', { class: 's2-join__av', 'aria-hidden': 'true' }, h('img', { src: face.photo, alt: '' }))
    : h('span', { class: 's2-join__av', 'aria-hidden': 'true' }, name ? Array.from(name)[0] : iconNode('user'));
  const card = h('div', { class: 'widget s2-join s2-join--member', 'data-area': 's2-join' },
    avatar,
    h('div', {}, h('b', {}, name ? `أهلًا يا ${name} 👋` : 'أهلًا بيك 👋'), line),
    window.SiteLook ? h('button', { class: 's2-join__tint', type: 'button', onclick: openLook }, h('i', { 'aria-hidden': 'true' }), 'لون الموقع') : null);
  fillSummary(line);
  return card;
}


/* ---------- «الفعاليات الجاية» ---------- */

function eventCard(item, nowStamp, partners) {
  const entry = entryButton(item, nowStamp);
  const href = entry ? entry.href : `#activity/${item.id}`;
  const open = entry ? null : event => { event.preventDefault(); go('activity', item.id); };
  const when = item.startAt ? parts(item.startAt) : null;
  const tag = (entry && (entry.chip || entry.label)) || '';
  return h('a', { class: 's2-ev', href, onclick: open, 'data-entry': entry ? entry.kind : null },
    item.image ? h('img', { src: item.image.thumb || item.image.src, alt: '', loading: 'lazy', decoding: 'async' }) : null,
    h('div', { class: 's2-ev__body' },
      when ? h('span', { class: 's2-ev__date' }, h('b', {}, arabicDigits(when.d)), h('small', {}, MONTH_NAMES[when.m - 1])) : null,
      h('h3', {}, item.title),
      partnerChip(item, partners),
      when ? h('p', {}, whenLine(item)) : item.subtitle ? h('p', {}, item.subtitle) : null,
      tag ? h('span', { class: 's2-ev__tag' }, tag) : null));
}

/* the rail keeps its section's place on the page: its area (the bottom bar, #to-… links), the admin's banner,
   theme, surface and line under the title */
function adopt(rail, from) {
  for (const key of ['theme', 'surface']) if (from.dataset[key]) rail.dataset[key] = from.dataset[key];
  const banner = from.querySelector(':scope > .section-banner');
  if (banner) {
    rail.prepend(banner);
    rail.classList.add('has-banner');
  }
  const sub = from.querySelector('.section-head__sub');
  if (sub) rail.querySelector('.s2-head').after(sub);
  return rail;
}

function eventsSection(section, items, nowStamp, partners) {
  return h('section', { class: 'widget s2-sec', 'data-area': 'items', 'data-key': section.key, 'aria-labelledby': 's2-events-title' },
    head(section.icon || 'calendar', section.title === 'الفعاليات' || !section.title ? 'الفعاليات الجاية' : section.title, 's2-events-title', 'events/', items.length),
    h('div', { class: 's2-rail s2-rail--ev' }, items.map(item => eventCard(item, nowStamp, partners))));
}


/* ---------- «جديد الأسرة» ---------- */

function newsCard(item, nowStamp) {
  const fresh = item.publishAt && item.publishAt.slice(0, 10) === nowStamp.slice(0, 10);
  return h('a', { class: 's2-nw', href: `#news/${item.id}`, onclick: event => { event.preventDefault(); go('news', item.id); } },
    h('span', { class: 's2-nw__ic', 'aria-hidden': 'true' }, iconNode(item.icon || 'megaphone')),
    h('div', {}, h('b', {}, item.title), item.publishAt ? h('small', {}, relativeTime(item.publishAt, nowStamp)) : null),
    fresh ? h('span', { class: 's2-nw__new' }, 'جديد') : null);
}

function newsRail(section, items, nowStamp) {
  return h('section', { class: 'widget s2-sec', 'data-area': 'news', 'aria-labelledby': 's2-news-title' },
    head(section.icon || 'megaphone', section.title || 'جديد الأسرة', 's2-news-title', 'news/', items.length),
    h('div', { class: 's2-rail s2-rail--nw' }, items.map(item => newsCard(item, nowStamp))));
}


/* ---------- the Android app's door (owner, 2027-01-01) ----------
   For everyone already inside (the welcome's link is only for who comes in the first time): a card where «ترتيب الصفحة»
   puts «تطبيق الأندرويد» (content older than it: under the meeting), a slide among the Suggestions (app/home-slide.js),
   a quick link, and a place in «المزيد» (nav.js). All of them open /app/. */

const APP_PAGE = new URL('app/', ROOT).href;

function appDoor() {
  const shot = name => h('span', { class: 'appdoor__ph' }, h('img', { src: new URL(`assets/img/app/${name}-s.webp`, ROOT).href, width: 360, height: 800, alt: '', loading: 'lazy', decoding: 'async' }));
  const mine = cardOf('app');   // the admin's own picture and words
  return h('section', { class: `widget appdoor${mine.image ? ' appdoor--own' : ''}`, 'data-area': 'app-door', 'data-wide': '', 'aria-labelledby': 'appdoor-t' },
    mine.image ? sectionBanner({ banner: mine.image }) : null,
    h('div', { class: 'appdoor__txt' },
      h('h2', { class: 'appdoor__t', id: 'appdoor-t' }, mine.title || 'أسرتك بقت تطبيق'),
      h('p', {}, mine.text || 'إشعارات وهو مقفول، وكود حضورك من غير نت، والأسرة على شاشة موبايلك.'),
      h('a', { class: 'btn btn--primary stretched', href: APP_PAGE }, iconNode('download'), 'شوف التطبيق وحمّله'),
      h('small', {}, 'للأندرويد، ومجاني')),
    mine.image ? null : h('div', { class: 'appdoor__art', 'aria-hidden': 'true' }, shot('events'), shot('home'), shot('bread')));
}


/* ---------- the two guides, at the end of the page (Stage 02) ----------
   «اتعرّف على موقع الأسرة»: the home's picture guide (guide/guides/home.js), the whole site in posters and logos.
   «خد جولة في الصفحة»: the spotlight tour (tour/), on this page itself. Both any time, never instead of each other. */

function guideDoors(content) {
  const art = (cls, n) => h('span', { class: 'tdoor__art ' + cls, 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i')));
  const door = (cls, artNode, title, line, open) => h('button', { type: 'button', class: 'tdoor ' + cls, onclick: open },
    artNode,
    h('span', { class: 'tdoor__txt' }, h('b', {}, title), h('small', {}, line)),
    h('span', { class: 'tdoor__go', 'aria-hidden': 'true' }, iconNode('arrow')));
  return h('section', { class: 'widget tdoors', 'data-area': 'tour-doors', 'data-wide': '', 'aria-labelledby': 'tdoors-t' },
    h('div', { class: 'tdoors__head' },
      h('h2', { class: 'widget__title', id: 'tdoors-t' }, iconNode('info'), 'تتعرّف على الموقع إزاي؟'),
      h('p', {}, 'شرحين مختلفين… اختار اللي يناسبك، وارجع لهم في أي وقت.')),
    h('div', { class: 'tdoors__grid' },
      door('tdoor--guide', art('tdoor__art--film', 3), 'اتعرّف على موقع الأسرة', 'عرض قصير بالصور والبوسترات: كل اللي في الموقع وبيفيدك في إيه.',
        () => import('./guide/engine.js').then(m => m.openGuide('home', { manual: true })).catch(error => console.warn(error))),
      door('tdoor--tour', art('tdoor__art--spot', 4), 'خد جولة في الصفحة', 'على الصفحة دي نفسها: هننوّر لك كل جزء ونقولك بيعمل إيه وبيوديك فين.',
        () => import('./tour/spotlight.js').then(m => m.openTour({ manual: true, ctx: { content } })).catch(error => console.warn(error)))));
}


/* ---------- the arrangement ---------- */

/* the phone's bottom bar shows this icon for the section (nav.js placeTab): the one chosen in the admin */
function tabIcon(el, name) {
  if (el && name) el.dataset.tabIcon = name;
  return el;
}

/**
 * flow: render.js's widgets in the admin's order ({ el, kind, section }); returns the page's top-level elements.
 * extra: { content, nowStamp, news (the visible news, the pinned one left out), points (content.points) }
 */
export function arrangeHome(flow, footer, { content, nowStamp, news }) {

  const out = [];
  const featured = flow.filter(f => f.kind === 'featured').map(f => f.el);
  const featuredBanner = (flow.find(f => f.kind === 'featured') || {}).section?.banner;
  const featuredShape = featuredBanner && featuredBanner.w && featuredBanner.h ? featuredBanner : null;
  const meeting = flow.find(f => f.kind === 'meeting');
  const servicesItem = flow.find(f => f.kind === 'items' && f.section && f.section.key === 'services');
  const contact = flow.find(f => f.kind === 'contacts');
  const support = flow.find(f => f.kind === 'support');
  const location = flow.find(f => f.kind === 'location');

  /* Suggestions: the featured cards, then the services that have their own page */
  const servicesSection = servicesItem ? servicesItem.section : {};
  const serviceSlides = servicesItem
    ? visibleItems(content, 'services', nowStamp).filter(item => entryHref(item)).map(item => serviceSlide(item, typeOf(content, item), featuredShape))
    : [];
  // an activity with its own page: only when the admin put it there
  const actsSection = flow.find(f => f.kind === 'items' && f.section && f.section.key === 'activities')?.section;
  const actSlides = !actsSection ? [] : visibleItems(content, 'activities', nowStamp).filter(item => entryHref(item) && slideOn(`s.${item.id}`)).map(item => serviceSlide(item, typeOf(content, item), featuredShape));

  if (meeting) meeting.el.id = 's2-meet';
  if (contact) contact.el.id = 's2-contact';
  const mapEl = location && location.el.querySelector('#location-map');
  const member = signedIn();
  const chips = [
    chip('download', 'تطبيق الأسرة', APP_PAGE),
    meeting ? chip('calendar', 'الاجتماع الجاي', meeting.el) : null,
    mapEl ? chip('map', 'مكان الاجتماع', location.el) : null,
    // site redesign W5: «المسابقات» opens /competitions/ while it has a competition (open, coming or just ended)
    hasCompetitions(content.competitions, nowStamp) ? chip('trophy', 'المسابقات', new URL('competitions/', ROOT).href) : null,
    content.points ? chip('star', 'نقاطي', new URL(content.points.url, ROOT).href) : null,
    contact ? chip('phone', 'كلّم الخدمة', contact.el) : null
  ];

  let sugg = null;
  if (featured.length || serviceSlides.length || actSlides.length || anyChosen()) {
    sugg = suggestions(featured, serviceSlides, servicesSection, chips, actSlides, actsSection || {});
    // the bottom bar's icon for it: the admin's choice for the section, else the first featured link's own icon
    tabIcon(sugg, (flow.find(f => f.kind === 'featured') || {}).section?.icon || ((content.featured || [])[0] || {}).icon);
    out.push(sugg);
  }

  /* beside it: the nudge / greeting, then the meeting */
  const side = h('div', { class: 's2-side', 'data-area': 's2-side' }, member ? greeting() : nudge(), meeting ? meeting.el : null);
  if (meeting) tabIcon(side, meeting.section?.icon);
  // The card follows the session, not the moment the page was drawn: back from the account page (the browser's
  // back-forward cache keeps this page as it was), or a sign-in / sign-out in another tab, must not leave
  // «اعمل حساب» to someone signed in, nor the greeting to someone who left (owner, 2026-12-09).
  let shownMember = member;
  const resync = () => {
    const now = signedIn();
    if (now === shownMember || !side.isConnected) return;
    shownMember = now;
    summaryAsked = null;
    const old = side.querySelector('[data-area="s2-join"]');
    const fresh = now ? greeting() : nudge();
    if (old && fresh) old.replaceWith(fresh);
    else if (old) old.remove();
    else if (fresh) side.prepend(fresh);
  };
  addEventListener('pageshow', resync);
  addEventListener('storage', resync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });
  if (side.children.length) out.push(side);
  // content from before «تطبيق الأندرويد» was in the admin's order
  if (!flow.some(f => f.kind === 'app') && !(content.homeOff || []).includes('app') && !(content.layout || []).some(s => s.key === 'app')) out.push(appDoor());
  // no Suggestions: the quick links still lead the page
  if (!sugg && chips.some(Boolean)) out.unshift(h('nav', { class: 's2-chips s2-chips--alone', 'aria-label': 'اختصارات' }, chips));

  /* the rest in the admin's order */
  let people = null;
  for (const item of flow) {
    if (item.kind === 'featured' || item.kind === 'meeting') continue;
    if (item.kind === 'app') { out.push(appDoor()); continue; }
    if (item.kind === 'items' && item.section && item.section.key === 'activities') {
      const list = visibleItems(content, 'activities', nowStamp);
      out.push(tabIcon(list.length ? adopt(eventsSection(item.section, list, nowStamp, content.partners), item.el) : item.el, item.section?.icon));
      continue;
    }
    if (item.kind === 'news') {
      out.push(tabIcon(news.length ? adopt(newsRail(item.section || {}, news, nowStamp), item.el) : item.el, item.section?.icon));
      continue;
    }
    if (item === servicesItem) {
      const sh = item.el.querySelector('.section-head');
      if (sh) {
        sh.classList.add('s2-head');
        sh.append(allLink('services/', item.el.querySelectorAll('.items__list > li').length));
      }
      item.el.querySelector('.items__list')?.classList.add('s2-rail', 's2-rail--sv');
      out.push(tabIcon(item.el, item.section?.icon));
      continue;
    }
    if (item.kind === 'contacts' || item.kind === 'support') {
      if (!people) {
        people = h('div', { class: 's2-people', 'data-area': 's2-people' });
        tabIcon(people, item.section?.icon);
        out.push(people);
      }
      people.append(item.el);
      continue;
    }
    out.push(tabIcon(item.el, item.section?.icon));
  }

  out.push(guideDoors(content), footer);

  return out;

}


/* after the page is in the DOM: the slides turn, the arrows move their rail */
export function startHome(main) {

  const sugg = main.querySelector('.s2-sugg');
  // «حول كنيستنا» (P7): its slide, chip and section, only while OUR_CHURCH = 1; the slides start turning once it is in
  const church = import('./our-church/home.js').then(m => m.placeChurch(main)).catch(error => console.warn(error));
  // «خبزنا اليومي»: its slide where the admin put it (after the church's), only while the section is open (bread/gate.js)
  // and its own section where «ترتيب الصفحة» put it (bread/home-slide.js), with or without the Suggestions
  const bread = import('./bread/home-slide.js').then(m => m.placeSlide(main, church)).catch(error => console.warn(error));
  // the Android app's slide, after those two are in
  const app = Promise.allSettled([church, bread]).then(() => import('./app/home-slide.js')).then(m => m.placeSlide(main)).catch(error => console.warn(error));
  if (sugg) app.then(() => { if (!sugg.isConnected) return; if (settleSlides(main)) turnSlides(sugg); else clearInterval(slideTimer); });
  else clearInterval(slideTimer);

  // «خبزنا اليومي»: its card beside the greeting, unless the admin turned it off (bread/gate.js, bread.card)
  import('./bread/home-card.js').then(m => m.placeCard(main)).catch(error => console.warn(error));

  main.querySelectorAll('.s2-head .s2-arrows button').forEach(b => {
    b.addEventListener('click', () => {
      const rail = b.closest('.widget').querySelector('.s2-rail');
      rail.scrollBy({ left: Number(b.dataset.dir) * rail.clientWidth * 0.8, behavior: reduced.matches ? 'auto' : 'smooth' });
    });
  });

}
