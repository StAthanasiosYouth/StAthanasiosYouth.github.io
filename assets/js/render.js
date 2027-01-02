/**
 * RENDER
 *
 * Builds the widgets from sanitized content, in the order of the page
 * layout (layout.js): the sections the admin switched on, each showing
 * only inside its own time window (Cairo). The footer is always last.
 * Default order (older content):
 *   meeting → banner → featured → news → games → location
 *   → link sections → service contact → technical support → share → footer
 * home.js then places them (S2): Suggestions and the meeting on top.
 */

import { h, external } from './dom.js';
import { go } from './router.js';
import { iconNode, isBrandIcon } from './icons.js';
import { meetingStatus, meetingJourney, fromDayNumber, isWithinWindow, calendarDates } from './schedule.js';
import { journeyElement } from './journey.js';
import { describeMeeting, formatDate, DAY_SHORT } from './words.js';
import { bannerWidget, newsSection, gamesSection, liveGameWidget, meetingTopic, visibleNews, gameStates, sectionBanner, sharpenVisibleBanners } from './hub.js';
import { updateBell, visibleNotifications } from './bell.js';
import { liveSections, pageLayout } from './layout.js';
import { itemsSection, visibleItems } from './items.js';
import { wake } from './motion.js';
import { choreograph, motionTier } from './feel.js';
import { hasScene } from './xp.js';
import { play } from './sound.js';
import { pageUrl } from './share.js';
import { platformOf } from './push-env.js';
import { arrangeHome, startHome } from './home.js';
import { setSlides } from './slide.js';


/* =========================================================
   THE NAME (the big hero left the home in the redesign, S2: the logo
   and the name live in the top bar; the page's h1 is for readers)
========================================================= */

export function updateHero(site) {

  if (!site.name) return;

  const words = site.name.split(/\s+/);
  // the page's <h1> and tab title stay index.html's own: the one site name Google reads
  // (WebSite.name = og:site_name = <h1> = the title's start), 2026-12-09

  // the top bar's name: the name's lead words
  const compact = document.querySelector('.topbar__name');
  if (compact) compact.textContent = words.length > 5 ? words.slice(0, 3).join(' ') : site.name;

}


/* =========================================================
   MEETING
========================================================= */

/* sessions-only setups (no weekly rule) still get a meeting widget */
const NO_WEEKLY = { title: 'الاجتماع', day: null, time: '', durationMinutes: null, note: '', skipDates: [], ics: '' };

function meetingWidget(content, now, layoutSection = {}) {

  const meeting = content.meeting || NO_WEEKLY;

  const headline = h('p', { class: 'meeting__headline' });
  const detail = h('p', { class: 'meeting__detail' });
  const journey = journeyElement();
  // the countdown, spoken once in a while (not every tick) for screen readers
  const spoken = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const note = meeting.note ? h('p', { class: 'meeting__note' }, meeting.note) : null;
  const skipNote = h('p', { class: 'meeting__note meeting__note--skip', hidden: true });
  const topicSlot = h('div', { class: 'meeting__topic' });
  // the program while it runs (program.js, loaded only when there is one)
  const programSlot = h('div', { class: 'meeting__program' });
  let lastState = null;
  let lastTopicKey = null;

  const googleLink = h('a', { class: 'btn btn--small', ...external('https://calendar.google.com/') },
    iconNode('calendar'),
    'Google Calendar'
  );

  const calendarMenu = h('div', { class: 'cal-menu', id: 'cal-menu', hidden: true },
    googleLink,
    meeting.ics
      ? h('a', { class: 'btn btn--small', href: meeting.ics, type: 'text/calendar' },
        iconNode('download'),
        'iPhone / Outlook / تقويم تاني'
      )
      : null
  );

  const calendarToggle = h('button', {
    class: 'btn btn--small',
    type: 'button',
    'aria-expanded': 'false',
    'aria-controls': 'cal-menu',
    onclick: () => {
      const open = calendarMenu.hidden;
      calendarMenu.hidden = !open;
      calendarToggle.setAttribute('aria-expanded', String(open));
    }
  },
  iconNode('calendar-plus'),
  'أضف للتقويم'
  );

  const section = h('section', { class: 'widget meeting', 'data-area': 'meeting', 'data-theme': layoutSection.theme || null, 'aria-labelledby': 'meeting-title' },
    h('div', { class: 'meeting__top' },
      h('h2', { class: 'widget__title', id: 'meeting-title' }, iconNode('clock'), meeting.title),
      meeting.day !== null ? h('span', { class: 'meeting__repeat' }, `كل ${DAY_SHORT[meeting.day]}`) : null
    ),
    headline,
    detail,
    programSlot,
    note,
    skipNote,
    topicSlot,
    journey.el,
    spoken,
    h('div', { class: 'meeting__actions' }, calendarToggle, calendarMenu)
  );

  function update(currentNow) {

    const status = meetingStatus(content.meeting, currentNow, content.sessions);

    if (!status) {
      section.hidden = true;
      return;
    }

    section.hidden = false;

    const cancelledDates = (content.sessions || []).filter(s => s.status === 'cancelled').map(s => s.date).concat(meeting.skipDates);
    const trip = meetingJourney(status, currentNow, cancelledDates);
    const words = describeMeeting(status, trip.remaining);
    const live = status.state === 'live';

    headline.replaceChildren(
      live ? h('span', { class: 'live-dot', 'aria-hidden': 'true' }) : '',
      words.headline
    );

    detail.textContent = words.detail;
    section.classList.toggle('meeting--live', live);
    section.classList.toggle('meeting--off', status.skipped.length > 0 && !status.endedToday);

    // went live while someone was looking
    if (live && lastState && lastState !== 'live') wake(section);
    lastState = status.state;

    if (status.skipped.length) {
      const first = status.skipped[0];
      const cancelled = (content.sessions || []).find(s => s.date === first && s.status === 'cancelled');
      skipNote.replaceChildren(iconNode('alert'), (cancelled && cancelled.note) || `مفيش اجتماع ${formatDate(fromDayNumber(dayNumberOf(first)))}`);
      skipNote.hidden = false;
    }
    else {
      skipNote.hidden = true;
    }

    // the topic block appears when its session becomes visible
    const session = status.session;
    const topicKey = session ? `${session.date}|${session.topic}|${session.speaker}` : '';
    if (topicKey !== lastTopicKey) {
      topicSlot.replaceChildren(meetingTopic(session) || '');
      lastTopicKey = topicKey;
    }

    currentStatus = status;

    if (programSlot.firstChild || (status.session && status.session.program)) {
      program().then(m => m.paint(programSlot, status, currentNow));
    }

    journey.update(trip);
    section.dataset.phase = trip.phase;
    section.style.setProperty('--energy', trip.energy.toFixed(3));

    // the live region speaks when the wording changes, not every 15 seconds
    const sentence = `${words.headline}. ${words.detail}`;
    if (spoken.dataset.said !== words.headline) {
      spoken.dataset.said = words.headline;
      spoken.textContent = sentence;
    }

    const place = content.location ? [content.location.name, content.location.address].filter(Boolean).join('، ') : '';
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${meeting.title} — ${content.site.name}`,
      dates: calendarDates(status),
      ctz: content.timezone,
      details: [meeting.note, content.site.name, pageUrl()].filter(Boolean).join('\n')
    });
    if (meeting.day !== null) params.set('recur', `RRULE:FREQ=WEEKLY;BYDAY=${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][meeting.day]}`);
    if (place) params.set('location', place);

    googleLink.href = `https://calendar.google.com/calendar/render?${params}`;

  }

  update(now);

  return { el: section, update };

}


let programModule = null;

const program = () => (programModule ||= import('./program.js').then(m => m.styles().then(() => m)));


function dayNumberOf(iso) {

  const [y, m, d] = iso.split('-').map(Number);

  return Math.round(Date.UTC(y, m - 1, d) / 86400000);

}


/* =========================================================
   ANNOUNCEMENT
========================================================= */

const ANNOUNCEMENT_LOOK = {
  info: { icon: 'megaphone', label: 'إعلان' },
  alert: { icon: 'alert', label: 'تنبيه' },
  celebrate: { icon: 'sparkle', label: 'مناسبة' }
};

function announcementWidget(announcement) {

  const look = ANNOUNCEMENT_LOOK[announcement.tone];

  return h('section', { class: `widget announcement announcement--${announcement.tone}`, 'data-area': 'announcement', 'aria-label': look.label },
    h('span', { class: 'announcement__icon', 'aria-hidden': 'true' }, iconNode(look.icon)),
    h('div', { class: 'announcement__body' },
      h('span', { class: 'announcement__label' }, look.label),
      h('p', { class: 'announcement__text' }, announcement.text)
    ),
    announcement.link
      ? h('a', { class: 'btn btn--small', ...external(announcement.link.url) },
        announcement.link.label,
        iconNode('arrow')
      )
      : null
  );

}


/* =========================================================
   FEATURED SERVICE
========================================================= */

function featuredWidget(link) {

  return h('article', { class: 'widget featured', 'data-area': 'featured', 'data-key': `l.${link.id}` },
    h('div', { class: 'featured__art', 'aria-hidden': 'true' }, iconNode(link.icon)),
    h('div', { class: 'featured__body' },
      h('h2', { class: 'featured__title' },
        // the same link behaviour as tiles: its experience opens on the first tap
        h('a', { class: 'stretched', ...linkAttrs(link) }, link.title),
        link.badge ? h('span', { class: 'badge' }, link.badge) : null
      ),
      link.subtitle ? h('p', { class: 'featured__text' }, link.subtitle) : null,
      h('span', { class: 'featured__cta', 'aria-hidden': 'true' }, link.cta || 'افتح', iconNode('arrow'))
    )
  );

}


/* =========================================================
   LOCATION
========================================================= */

/* A stylized, not-to-scale map in a modern dark-map style (owner 2026-12-10): the town's blocks around the
   church, the coast road and the road in, the Red Sea to the east with its depth lines, a round pin.
   Static, trusted markup; colours from main.css (.mapart__*), so the pin takes the member's site colour. */
const MAP_ART = `
<svg class="mapart" viewBox="0 0 320 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
<defs>
<pattern id="mapart-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" class="mapart__dot"/></pattern>
<pattern id="mapart-blocks" width="10" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-8 200 84)"><rect x="1.2" y="1.2" width="7.6" height="5.6" rx="1.2" class="mapart__block"/></pattern>
<radialGradient id="mapart-town-g" cx="196" cy="86" r="88" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<mask id="mapart-town"><rect width="320" height="150" fill="url(#mapart-town-g)"/></mask>
<clipPath id="mapart-land"><path d="M-5-5H236C226 30 242 56 230 86S218 128 226 160H-5Z"/></clipPath>
<linearGradient id="mapart-sea" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#0d4a5a"/><stop offset=".45" stop-color="#0a3a4b"/><stop offset="1" stop-color="#072b3c"/></linearGradient>
<radialGradient id="mapart-glow" cx=".5" cy=".5" r=".5"><stop offset="0" class="mapart__glow" stop-opacity=".45"/><stop offset="1" class="mapart__glow" stop-opacity="0"/></radialGradient>
</defs>
<rect class="mapart__land" width="320" height="150"/>
<rect width="320" height="150" fill="url(#mapart-dots)" clip-path="url(#mapart-land)"/>
<g clip-path="url(#mapart-land)"><rect width="320" height="150" fill="url(#mapart-blocks)" mask="url(#mapart-town)"/></g>
<path d="M236-5C226 30 242 56 230 86S218 128 226 160H330V-5Z" fill="url(#mapart-sea)"/>
<g class="mapart__depth" fill="none">
<path d="M248-5C238 30 254 56 242 86S230 128 238 160"/>
<path d="M264-5C254 30 270 56 258 86S246 128 254 160"/>
<path d="M284-5C274 30 290 56 278 86S266 128 274 160"/>
</g>
<path class="mapart__coast" d="M236-5C226 30 242 56 230 86S218 128 226 160" fill="none"/>
<text class="mapart__label" x="286" y="82" text-anchor="middle" direction="rtl">البحر الأحمر</text>
<g class="mapart__roads" fill="none" stroke-linecap="round">
<path class="mapart__road mapart__road--minor" d="M110-5C122 36 150 66 200 84"/>
<path class="mapart__road mapart__road--minor" d="M150 160C160 132 176 112 200 84"/>
<path class="mapart__road" d="M218-5C210 30 222 58 212 86S200 128 206 160"/>
<path class="mapart__road" d="M-5 102C60 98 130 90 200 84"/>
</g>
<text class="mapart__town" x="132" y="124" text-anchor="middle" direction="rtl">سفاجا</text>
<g class="mapart__compass" transform="translate(20 22)"><circle r="10"/><path d="M0-6.5 2.6 1.5H-2.6Z"/><text y="-12.5" text-anchor="middle">N</text></g>
<circle cx="200" cy="72" r="38" fill="url(#mapart-glow)"/>
<g transform="translate(200 84)">
<circle class="mapart__ring" r="11"/>
<circle class="mapart__ring mapart__ring--late" r="11"/>
<ellipse cx="0" cy="1" rx="6.5" ry="2.2" fill="#000" fill-opacity=".45"/>
<circle r="2.4" class="mapart__spot"/>
<path class="mapart__pin" d="M0-3 7.5-12A12.5 12.5 0 1 0-7.5-12Z"/>
<circle cy="-22" r="9.5" class="mapart__pin-in"/>
<g class="mapart__church" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M-4.4-16v-3.9a4.4 4.4 0 0 1 8.8 0V-16Z"/>
<path d="M0-28.6v3.8M-1.8-27h3.6"/>
</g>
</g>
</svg>`;

function locationWidget(location) {

  const art = () => {
    const t = document.createElement('template');
    t.innerHTML = MAP_ART.trim();
    return t.content.firstElementChild;
  };

  const map = h('div', { class: 'location__map', id: 'location-map' }, art());

  // the real map (map.js, Leaflet) loads on demand; closing destroys it
  let live = null;
  const show = (on, route) => {
    if (on !== !!live) {
      map.classList.toggle('is-live', on);
      toggle.setAttribute('aria-expanded', String(on));
      if (on) {
        const stop = new AbortController();
        const mine = live = { stop, ready: import('./map.js').then(m => m.mount(map, location, stop.signal)) };
        mine.ready.catch(() => live === mine && show(false));
      }
      else {
        live.stop.abort();
        live = null;
        map.replaceChildren(art());
      }
    }
    if (route) live.ready.then(c => c?.directions(), () => {});
  };

  // one toggle; both labels share one cell (CSS shows one): its size never changes
  const toggle = h('button', {
    class: 'btn location__toggle',
    type: 'button',
    'aria-expanded': 'false',
    'aria-controls': 'location-map',
    onclick: () => show(!live)
  },
  iconNode('map-view'),
  h('span', { class: 'location__toggle-label' }, h('span', {}, 'عرض الخريطة'), h('span', {}, 'اخفي الخريطة'))
  );

  // «الاتجاهات»: a route in the card if map-config.js has a routeUrl
  let url;
  const warm = () => (url ??= import('./map-config.js').then(m => (url = m.MAP_CONFIG.routeUrl || ''), () => (url = '')));
  const directions = e => {
    if (location.lat === null || url === '' || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const href = e.currentTarget.href;
    Promise.resolve(warm()).then(u => (u ? show(true, true) : open(href, '_blank', 'noopener')));
  };

  const maps = location.mapsUrl || location.directionsUrl;

  return h('section', { class: 'widget location', 'data-area': 'location', 'aria-labelledby': 'location-title' },
    map,
    h('div', { class: 'location__body' },
      h('h2', { class: 'widget__title', id: 'location-title' }, iconNode('map', 'icon--sea'), 'مكان الاجتماع'),
      h('p', { class: 'location__name' }, location.name),
      location.address ? h('p', { class: 'location__address' }, location.address) : null,
      location.note ? h('p', { class: 'location__note' }, location.note) : null,
      h('div', { class: 'location__actions' },
        maps
          ? h('a', { class: 'btn btn--primary', ...external(maps) }, iconNode('map'), 'فتح في خرائط جوجل')
          : null,
        location.directionsUrl
          ? h('a', { class: 'btn', ...external(location.directionsUrl), onclick: directions, onpointerdown: warm, onfocus: warm }, iconNode('directions'), 'الاتجاهات')
          : null,
        toggle
      )
    )
  );

}


/* =========================================================
   LINK SECTIONS
========================================================= */

function appIcon(name) {

  return h('span', { class: `app-icon${isBrandIcon(name) ? ` app-icon--${name}` : ''}`, 'aria-hidden': 'true' }, iconNode(name));

}


/*
 * A social link opens its mini-experience on a plain tap/click/Enter. It
 * stays a real link: ctrl/cmd/middle-click and "open in new tab" still go
 * straight to the platform, and without JavaScript it is a normal link.
 */
function linkAttrs(link) {

  if (!hasScene(link.experience)) return external(link.url);

  return {
    ...external(link.url),
    'aria-haspopup': 'dialog',
    'data-experience': link.experience,
    onclick: event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go('follow', link.id);
    }
  };

}


function tile(link) {

  return h('li', {},
    h('a', { class: 'tile', ...linkAttrs(link) },
      link.badge ? h('span', { class: 'badge' }, link.badge) : null,
      appIcon(link.icon),
      h('span', { class: 'tile__title' }, link.title),
      link.subtitle ? h('span', { class: 'tile__sub' }, link.subtitle) : null
    )
  );

}


function row(link) {

  return h('li', {},
    h('a', { class: 'row-link', ...linkAttrs(link) },
      appIcon(link.icon),
      h('span', { class: 'row-link__text' },
        h('span', { class: 'row-link__title' }, link.title, link.badge ? h('span', { class: 'badge' }, link.badge) : null),
        link.subtitle ? h('span', { class: 'row-link__sub' }, link.subtitle) : null
      ),
      iconNode('arrow', 'row-link__go')
    )
  );

}


function sectionWidget(section, links) {

  const id = `section-${section.key}`;
  const tiles = links.filter(link => link.style === 'tile');
  const rows = links.filter(link => link.style !== 'tile');

  return h('section', { class: `widget links-section${rows.length ? '' : ' links-section--icons'}`, 'data-area': 'section', 'data-theme': section.theme || null, 'aria-labelledby': id },
    h('h2', { class: 'widget__title', id }, section.title),
    section.subtitle ? h('p', { class: 'section-head__sub' }, section.subtitle) : null,
    tiles.length ? h('ul', { class: 'tiles' }, tiles.map(tile)) : null,
    rows.length ? h('ul', { class: 'rows' }, rows.map(row)) : null
  );

}


/* =========================================================
   CONTACTS
========================================================= */

/*
 * The service leader and the technical support are one matched pair:
 *   head (avatar or arch monogram, name, role)
 *   → a "stage" of the same height (a ringing phone / a short WhatsApp chat)
 *   → the action, aligned at the bottom.
 * The stage is decoration around real words (contact.intro / reply); the
 * button never waits for it.
 */
const SERVICE_INTRO = 'عندك سؤال أو محتاج تتكلم؟';
const SUPPORT_INTRO = 'معايا مشكلة';
const SUPPORT_REPLY = 'أهلاً بيك 👋 ابعتلي المشكلة أو التفاصيل وأنا هساعدك إن شاء الله.';

function contactButton(contact) {

  if (contact.action.type === 'call') {
    return h('a', {
      class: 'btn btn--call btn--primary',
      href: contact.action.href,
      'aria-label': `اتصال بـ${contact.name} على ${contact.phoneDisplay}`
    },
    h('span', { class: 'btn__label' }, iconNode('phone'), 'اتصال'),
    h('span', { class: 'phone-number ltr' }, contact.phoneDisplay)
    );
  }

  return h('a', {
    class: 'btn btn--whatsapp',
    ...external(contact.action.href),
    'aria-label': `تواصل مع ${contact.name} على واتساب`
  },
  iconNode('whatsapp'),
  'تواصل على واتساب'
  );

}


/* a small picture of the person, else the arch with their initial */
function avatar(contact, className = 'person__avatar') {

  if (contact.image) {
    return h('span', { class: `${className} ${className}--photo`, 'aria-hidden': 'true' },
      h('img', { src: contact.image.thumb, width: 52, height: 52, alt: '', decoding: 'async', loading: 'lazy' }));
  }

  return h('span', { class: className, 'aria-hidden': 'true' }, Array.from(contact.name)[0]);

}


function personHead(contact, titleId) {

  return h('div', { class: 'person__head' },
    avatar(contact),
    h('div', { class: 'person__who' },
      h('h2', { class: 'person__name', id: titleId }, contact.name),
      contact.role ? h('p', { class: 'person__role' }, contact.role) : null
    )
  );

}


/* more than one person of a kind: the others in a compact row each */
function morePeople(contacts) {

  return contacts.slice(1).map(contact => h('div', { class: 'person person--more' },
    personHead(contact, null),
    contactButton(contact)
  ));

}


function contactsWidget(contacts) {

  const lead = contacts[0];

  // the phone rings softly: waves around a phone, the invitation beside it
  const stage = h('div', { class: 'person__stage ring' },
    h('span', { class: 'ring__phone', 'aria-hidden': 'true' },
      h('span', { class: 'ring__wave' }),
      h('span', { class: 'ring__wave' }),
      h('span', { class: 'ring__wave' }),
      h('span', { class: 'ring__glyph' }, iconNode('phone'))
    ),
    h('div', { class: 'ring__copy' },
      h('p', { class: 'ring__intro' }, lead.intro || SERVICE_INTRO),
      lead.description ? h('p', { class: 'ring__desc' }, lead.description) : null
    )
  );

  liveWhileVisible(stage, 'ring');

  return h('section', { class: 'widget person-card contact', 'data-area': 'contacts', 'aria-labelledby': 'contacts-title' },
    personHead(lead, 'contacts-title'),
    stage,
    h('div', { class: 'person__actions' }, contactButton(lead)),
    morePeople(contacts)
  );

}


const cards = (el, kind) => import('./xp/cards.js').then(m => m.enhance(el, kind), () => {});

/* the waves move only while the card is on screen (full tier: CSS); there,
   the cards' extra life and sounds load (xp/cards.js) */
function liveWhileVisible(el, kind) {

  if (!('IntersectionObserver' in window)) return;

  new IntersectionObserver(entries => {
    for (const entry of entries) {
      el.classList.toggle('is-live', entry.isIntersecting);
      if (entry.isIntersecting && kind && motionTier() !== 'reduced') {
        cards(el, kind);
        kind = '';
      }
    }
  }, { threshold: 0.3 }).observe(el);

}


function supportWidget(contacts) {

  const lead = contacts[0];
  const reply = lead.reply || SUPPORT_REPLY;

  // a short WhatsApp-like conversation: real words, read as a list
  const chat = h('div', { class: 'person__stage chat' },
    lead.description ? h('p', { class: 'chat__chip' }, lead.description) : null,
    h('ol', { class: 'chat__log', 'aria-label': `محادثة مع ${lead.name}` },
      h('li', { class: 'chat__msg chat__msg--out' },
        h('span', { class: 'visually-hidden' }, 'إنت: '),
        h('span', { class: 'chat__text' }, lead.intro || SUPPORT_INTRO),
        h('span', { class: 'chat__meta', 'aria-hidden': 'true' }, tickMarks(''), tickMarks(' chat__ticks--seen')),
        h('span', { class: 'chat__reaction', 'aria-hidden': 'true' }, '❤️')
      ),
      h('li', { class: 'chat__msg chat__msg--in' },
        avatar(lead, 'chat__avatar'),
        h('span', { class: 'chat__typing', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
        h('span', { class: 'chat__bubble' },
          h('span', { class: 'chat__from' }, lead.name, h('span', { class: 'visually-hidden' }, ': ')),
          h('span', { class: 'chat__text' }, reply)
        )
      )
    )
  );

  const section = h('section', { class: 'widget person-card support', 'data-area': 'support', 'aria-labelledby': 'support-title' },
    personHead(lead, 'support-title'),
    chat,
    h('div', { class: 'person__actions' }, contactButton(lead)),
    morePeople(contacts)
  );

  liveChat(chat);

  return section;

}


/* two read ticks (they turn blue once "seen") */
function tickMarks(extra) {

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 18 12');
  svg.setAttribute('class', `chat__ticks${extra}`);
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'm1 6.5 3.2 3.2L11 2.5M7.4 9.2l.5.5L14.7 2.5');
  svg.append(path);

  return svg;

}


/*
 * The conversation: full tier, a 4.4 s CSS loop while on screen (paused off
 * screen / hidden tab; settles if the tier drops); lite, once per visit;
 * reduced motion, the final frame. The words never change.
 */
let chatPlayed = false;

function liveChat(stage) {

  const tier = motionTier();
  const once = tier === 'lite';

  if (tier === 'reduced' || (once && chatPlayed) || !('IntersectionObserver' in window)) return;

  stage.classList.add('is-armed');
  stage.dataset.cycle = '0';

  let visible = false;

  const settle = () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', pauseIfHidden);
    stage.classList.remove('is-armed', 'is-looping', 'is-once', 'is-paused');
  };

  const pauseIfHidden = () => {
    if (!stage.isConnected) { settle(); return; }
    stage.classList.toggle('is-paused', !visible || document.hidden);
  };

  const observer = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible) cards(stage, 'chat');
    if (visible && !stage.classList.contains('is-looping')) {
      stage.classList.add('is-looping');
      stage.classList.toggle('is-once', once);
      chatPlayed = true;
    }
    pauseIfHidden();
  }, { threshold: once ? 0.6 : 0.35 });

  // one cycle done (the visitor's message starts the next one)
  stage.addEventListener('animationiteration', event => {
    if (!event.target.classList.contains('chat__msg--out') || !event.animationName.startsWith('loop-')) return;
    stage.dataset.cycle = String(Number(stage.dataset.cycle) + 1);
    if (motionTier() !== 'full') settle();
  });
  // the single play ended (lite), or reduced motion cut it short: rest
  stage.addEventListener('animationend', event => {
    if (event.target.classList.contains('chat__msg--out') && event.animationName.startsWith('loop-')) settle();
  });

  observer.observe(stage);
  document.addEventListener('visibilitychange', pauseIfHidden);

}


/* =========================================================
   «نقاطي» (content.points, docs/COMPETITIONS.md §18.4): the top bar's
   star opens points/ in this tab. Since Phase 8 track P (owner,
   2026-11-04) the home page has no «نقاطي والمتجر» card.
========================================================= */

/* a small «نقاطي» button in the top bar, only when the page has `points` */
function topbarPoints(points) {

  const actions = document.querySelector('.topbar__actions');
  let link = document.getElementById('points-link');

  if (!actions) return;

  if (!points) {
    if (link) link.hidden = true;
    return;
  }

  if (!link) {
    link = h('a', { class: 'topbar__btn topbar__points', id: 'points-link', href: points.url, 'aria-label': 'نقاطي' }, iconNode('star'));
    // a link of the site's own: in a small navigation landmark
    actions.prepend(h('nav', { class: 'topbar__nav', 'aria-label': 'نقاطي' }, link));
  }

  link.hidden = false;

}


/* =========================================================
   SHARE + FOOTER
========================================================= */

function shareWidget(actions) {

  return h('section', { class: 'widget share', 'data-area': 'share', 'aria-labelledby': 'share-title' },
    h('div', {},
      h('h2', { class: 'share__title', id: 'share-title' }, 'شارك الصفحة'),
      h('p', { class: 'share__text' }, 'ابعت اللينك لصحابك، أو خلّيهم يصوّروا الكود. وحمّل التطبيق، وابعت لينك تحميله عشان صحابك يحمّلوه زيك.')
    ),
    h('div', { class: 'share__actions' },
      h('button', { class: 'btn btn--primary', type: 'button', onclick: actions.share }, iconNode('share'), 'شارك اللينك'),
      h('button', { class: 'btn', type: 'button', onclick: actions.qr }, iconNode('qr'), 'اعرض QR'),
      // Android has an app of its own: its page (nav.js opens it with the entrance). Elsewhere the site itself goes on the screen
      platformOf() === 'android'
        ? h('a', { class: 'btn', href: 'app/', 'data-app': 'get' }, iconNode('download'), 'حمّل التطبيق')
        : h('button', { class: 'btn', type: 'button', 'data-app': 'get', onclick: actions.app }, iconNode('download'), 'حمّل التطبيق'),
      h('button', { class: 'btn', type: 'button', 'data-app': 'share', onclick: actions.shareApp }, iconNode('share'), 'شارك لينك التحميل')
      // the home's two guides (the picture guide, the spotlight tour) have their own place at the end (home.js guideDoors)
    )
  );

}


function footer(content) {

  return h('footer', { class: 'footer', 'data-area': 'footer' },
    iconNode('cross', 'footer__cross'),
    h('p', { class: 'footer__name' }, content.site.name),
    content.location ? h('p', {}, content.location.name) : null,
    // the legal pages (Google sign-in / Gmail need the privacy policy linked from the home page)
    h('p', { class: 'footer__links' },
      h('a', { href: 'about/' }, 'عن الأسرة'),
      ' · ',
      h('a', { href: 'privacy/' }, 'سياسة الخصوصية'),
      ' · ',
      h('a', { href: 'terms/' }, 'شروط الاستخدام')
    ),
    // who built the site and where technical problems go: quiet, for whoever looks for it (site wave 3)
    h('p', { class: 'footer__credit' },
      h('a', { href: 'about-site/' }, 'تصميم الموقع وتطويره والدعم الفني: مينا زكريا')
    )
  );

}


/* =========================================================
   PAGE
========================================================= */

let meetingHandle = null;
let currentStatus = null;
let gameCards = [];
let previousGameStates = new Map();


/** The meeting status the widget last showed (for the meeting sheet). */
export function meetingSnapshot() {

  return currentStatus;

}


/** Visible parts right now (dates are Cairo wall time). */
function visibleParts(content, nowStamp) {

  const sections = liveSections(content, nowStamp);
  const live = new Set(sections.map(s => s.key));

  const news = live.has('news') ? visibleNews(content, nowStamp) : [];
  const pinned = news.find(item => item.pinned) || null;

  // a pinned news item replaces the legacy announcement (both belong to news)
  const announcement = live.has('news') && !pinned && content.announcement && (!content.announcement.expiresAt || nowStamp <= content.announcement.expiresAt)
    ? content.announcement
    : null;

  const featured = live.has('featured') ? content.featured.filter(link => isWithinWindow(link, nowStamp)) : [];

  const linkGroups = new Map(content.sections
    .map(section => [section.key, { section, links: section.links.filter(link => isWithinWindow(link, nowStamp)) }])
    .filter(([, item]) => item.links.length));

  const games = live.has('games') ? gameStates(content, nowStamp) : [];

  return {
    sections,
    live,
    announcement,
    pinned,
    news: news.filter(item => item !== pinned),
    liveGames: games.filter(g => g.state === 'open'),
    // upcoming first, finished last
    otherGames: games.filter(g => g.state === 'soon').concat(games.filter(g => g.state === 'ended')),
    featured,
    linkGroups
  };

}


/* Changes whenever something appears, disappears or changes state. */
export function visibilityKey(content, nowStamp) {

  const parts = visibleParts(content, nowStamp);

  return [
    parts.sections.map(s => s.key).join(','),
    parts.announcement ? 'a' : '',
    parts.pinned ? parts.pinned.id : '',
    parts.news.map(item => item.id).join(','),
    gameStates(content, nowStamp).map(g => `${g.game.id}:${g.state}`).join(','),
    visibleNotifications(content, nowStamp).map(n => n.id).join(','),
    parts.featured.map(link => link.id).join(','),
    parts.sections.filter(s => s.kind === 'items').map(s => visibleItems(content, s.key, nowStamp).map(i => i.id).join(',')).join('|'),
    [...parts.linkGroups.values()].map(item => item.links.map(link => link.id).join(',')).join('|')
  ].join('#');

}


/*
 * Desktop pairs two widgets side by side when they fit together at both
 * breakpoints: hero + meeting (5 + 7), featured + location (7 + 5), or the
 * two people, service + support (6 + 6, a matched pair). Anything else
 * takes the full row.
 */
const WIDE_SPAN = { featured: 7, location: 5, contacts: 6, support: 6 };

function pairsWith(a, b) {

  // two short lists of activities (two cards or fewer each) share a row
  if (a.kind === 'items' && b.kind === 'items') return shortList(a.el) && shortList(b.el);
  return !!WIDE_SPAN[a.kind] && !!WIDE_SPAN[b.kind] && WIDE_SPAN[a.kind] + WIDE_SPAN[b.kind] === 12;

}

const shortList = el => el.querySelectorAll('.items__list > li').length <= 2;

function pairUp(flow) {

  for (let i = 0; i < flow.length; i++) {
    const a = flow[i];
    const b = flow[i + 1];
    if (b && pairsWith(a, b)) {
      a.el.removeAttribute('data-wide');
      b.el.removeAttribute('data-wide');
      a.partner = b;
      if (a.kind !== 'hero') matchBanners(a, b);
      i++;
    }
    else {
      a.el.setAttribute('data-wide', '');
    }
  }

}


/*
 * Two partners side by side: one banner height for both. Each slot gets
 * the shape that makes it as tall as the shorter of the two banners would
 * naturally be (desktop: their 12-column spans; tablet: equal halves), so
 * neither is cropped and the pair stays balanced. A partner without a
 * banner leaves the other one its own shape.
 */
function matchBanners(a, b) {

  const banners = [a, b].map(item => item.el.querySelector(':scope > .section-banner'));
  if (!banners[0] || !banners[1]) return;

  const ratios = banners.map(el => Number(el.dataset.ar) || 16 / 6);
  const spans = [WIDE_SPAN[a.kind] || 6, WIDE_SPAN[b.kind] || 6];

  // height ∝ width / ratio; the shorter one sets the pair's height
  const desktop = Math.min(spans[0] / ratios[0], spans[1] / ratios[1]);
  const tablet = Math.min(1 / ratios[0], 1 / ratios[1]);

  banners.forEach((el, i) => {
    el.style.setProperty('--pair-ar-d', (spans[i] / desktop).toFixed(4));
    el.style.setProperty('--pair-ar-t', (1 / tablet).toFixed(4));
  });

}


/*
 * A section's own look, applied in one place for every kind (the meeting,
 * links, contacts, share, a kind added later...): the banner the admin
 * chose goes on top of the section's first widget; the theme tints it;
 * its surface («شكل الخلفية») goes on each of its widgets (the phone's own
 * choice below 640px).
 */
const PHONE = matchMedia('(max-width: 639px)');
let surfaced = [];

function dressSection(el, section, first) {

  if (first && section.banner && !el.querySelector(':scope > .section-banner')) {
    el.prepend(sectionBanner(section));
    el.classList.add('has-banner');
  }

  if (first && section.theme && !el.hasAttribute('data-theme')) {
    el.dataset.theme = section.theme;
  }

  if (section.surface || section.surfaceMobile) {
    surfaced.push([el, section]);
    paintSurface(el, section);
  }

}

function paintSurface(el, section) {

  const surface = (PHONE.matches && section.surfaceMobile) || section.surface;

  if (surface) el.dataset.surface = surface;
  else el.removeAttribute('data-surface');

}

PHONE.addEventListener('change', () => surfaced.forEach(([el, section]) => paintSurface(el, section)));


export function renderPage(content, clock, actions, { animate = false } = {}) {

  const main = document.getElementById('main');

  updateHero(content.site);

  const parts = visibleParts(content, clock.stamp);
  const flow = [];
  // owner: the layout section a widget belongs to (its banner and theme)
  let owner = null;
  const add = (el, kind, by = owner) => { if (el) flow.push({ el, kind, section: by }); };

  meetingHandle = null;
  gameCards = [];
  // «خبزنا اليومي» / «حول كنيستنا» (owner 2026-12-03): every key the admin's order knows (shown now or not) and the ones
  // switched off; the two modules use it to tell «not here now» from content older than them (their old places)
  main.dataset.homeKeys = [...pageLayout(content).map(s => s.key), ...(Array.isArray(content.homeOff) ? content.homeOff : [])].join(' ');

  setSlides(content);

  const banner = parts.pinned ? bannerWidget(parts.pinned) : parts.announcement ? announcementWidget(parts.announcement) : null;
  const gamesLayout = parts.sections.find(s => s.key === 'games') || {};
  const liveGames = parts.liveGames.map(entry => liveGameWidget(entry, gamesLayout));
  let bannerPlaced = false;

  const placeBanner = () => {
    if (banner && !bannerPlaced) add(banner, 'banner', null);
    bannerPlaced = true;
  };

  // (a live game sits under the meeting, outside its own section's place)
  const placeLiveGames = () => {
    liveGames.splice(0).forEach(item => { add(item.el, 'live-game', null); gameCards.push(...item.cards); });
  };

  // the top banner sits right under the meeting when the meeting comes first
  if (!parts.sections.length || parts.sections[0].kind !== 'meeting') placeBanner();

  for (const section of parts.sections) {

    owner = section;

    switch (section.kind) {

      case 'meeting':
        if (content.meeting || content.sessions.length) {
          meetingHandle = meetingWidget(content, clock.now, section);
          add(meetingHandle.el, 'meeting');
          // a game that is open right now goes straight under the meeting
          placeLiveGames();
        }
        placeBanner();
        break;

      case 'featured':
        parts.featured.forEach(link => add(featuredWidget(link), 'featured'));
        break;

      case 'news':
        if (parts.news.length) add(newsSection(parts.news, clock.stamp, section), 'news');
        break;

      case 'games': {
        placeLiveGames();
        if (parts.otherGames.length) {
          const games = gamesSection(parts.otherGames, section);
          add(games.el, 'games');
          gameCards.push(...games.cards);
        }
        break;
      }

      case 'location':
        if (content.location) add(locationWidget(content.location), 'location');
        break;

      case 'links': {
        const group = parts.linkGroups.get(section.key);
        if (group) add(sectionWidget({ ...group.section, title: section.title || group.section.title, subtitle: section.subtitle, theme: section.theme, banner: section.banner }, group.links), 'links');
        break;
      }

      case 'contacts': {
        const service = content.contacts.filter(c => c.kind === 'service');
        if (service.length) add(contactsWidget(service), 'contacts');
        break;
      }

      case 'support': {
        const support = content.contacts.filter(c => c.kind === 'support');
        if (support.length) add(supportWidget(support), 'support');
        break;
      }

      case 'share':
        add(shareWidget(actions), 'share');
        break;

      // filled by the site itself while their own switches are on: a place holder where the admin put them
      case 'bread':
      case 'church':
      case 'app':
        add(h('div', { class: 'home-slot', 'data-slot': section.kind, hidden: true }), section.kind, null);
        break;

      case 'items': {
        const items = visibleItems(content, section.key, clock.stamp);
        if (items.length) add(itemsSection(section, items, content, clock.stamp), 'items');
        break;
      }

      default:
        break;

    }

  }

  owner = null;

  // live games whose section comes after everything else
  placeLiveGames();

  // every section, whatever its kind: its banner and theme once, on its
  // first widget; its surface on each of its widgets
  const dressed = new Set();
  surfaced = [];
  for (const item of flow) {
    if (!item.section) continue;
    dressSection(item.el, item.section, !dressed.has(item.section));
    dressed.add(item.section);
  }

  pairUp(flow);

  // «نقاطي / المتجر» is no longer a section of the home page (owner, Phase 8 track P, 2026-11-04): the top
  // bar's star keeps the way in, and «المزيد» lists the page

  topbarPoints(content.points);

  // the home's own arrangement (S2): Suggestions, the greeting + the meeting, the rails (home.js)
  const widgets = arrangeHome(flow, footer(content), { content, nowStamp: clock.stamp, news: parts.news });

  main.querySelectorAll('[data-dynamic]').forEach(el => el.remove());

  widgets.forEach(el => el.setAttribute('data-dynamic', ''));
  main.append(...widgets);
  main.dataset.state = 'ready';
  startHome(main);
  sharpenVisibleBanners(main);

  // on screen: a staggered entrance; further down: rise in when scrolled to
  if (animate) choreograph(widgets);

  // a game opened while the visitor was here: wake its card up
  const states = new Map(gameStates(content, clock.stamp).map(g => [g.game.id, g.state]));
  if (!animate && !document.hidden) {
    for (const item of parts.liveGames) {
      if (previousGameStates.get(item.game.id) === 'soon') {
        const card = main.querySelector('.live-game .game');
        if (card) wake(card, 'is-waking', 2200);
        play('ready', { passive: true });
      }
    }
  }
  previousGameStates = states;

  updateBell(content, clock.stamp);

}


/* Every tick: meeting wording and game countdowns, without rebuilding. */
export function tickPage(content, clock) {

  meetingHandle?.update(clock.now);

  const states = new Map(gameStates(content, clock.stamp).map(g => [g.game.id, g]));

  for (const card of gameCards) {
    const entry = states.get(card.id);
    if (entry) card.update(entry);
  }

}


export function renderError(retry) {

  const main = document.getElementById('main');

  main.querySelectorAll('[data-dynamic]').forEach(el => el.remove());

  main.append(h('section', { class: 'widget state-message', 'data-dynamic': '', 'data-area': 'error', role: 'alert' },
    h('p', {}, 'مش قادرين نحمّل البيانات دلوقتي. اتأكد من النت وجرّب تاني.'),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: retry }, iconNode('retry'), 'جرّب تاني')
  ));

  main.dataset.state = 'error';

}
