/**
 * BELL: the in-site notification center.
 *
 * Notifications come from content.json and appear on their publishAt (Cairo
 * time) without a new publish. Read state is per browser (inbox.js).
 * The badge counts what arrived since the bell was last opened; each item
 * keeps its own "new" dot until tapped.
 */

import { h } from './dom.js';
import { iconNode } from './icons.js';
import { isPublished } from './schedule.js';
import { liveSections } from './layout.js';
import { dayGroup, relativeTime, arabicDigits } from './words.js';
import { loadInbox, saveInbox, unreadCount, isNew, markOpened, markRead, pruneInbox } from './inbox.js';
import { openSheet } from './sheet.js';
import { go, leave } from './router.js';
import { swingBell, pop } from './motion.js';
import { play } from './sound.js';
import { picture } from './hub.js';
import { pageHref, eventHref } from './page/model.js';
import { readSession } from './account/link.js';

const TYPE = {
  general: { icon: 'info', label: 'إشعار' },
  meeting: { icon: 'church', label: 'الاجتماع' },
  news: { icon: 'megaphone', label: 'خبر' },
  game: { icon: 'star', label: 'تحدي' },
  important: { icon: 'alert', label: 'مهم' },
  // P6: «خبزنا اليومي»'s automatic notifications, from the Worker (not content.json)
  occasion: { icon: 'church', label: 'مناسبات كنيستنا' },
  feast: { icon: 'sparkle', label: 'نحب نفكّرك' },
  // «الأعياد» (docs/GREETINGS.md): a big feast's greeting, or a message the servants wrote, from the Worker
  greeting: { icon: 'gift', label: 'من أسرتنا' },
  // a private message from the servants, to the signed-in member alone (worker/src/account/messages.js)
  private: { icon: 'mail', label: 'رسالة خاصة ليك' },
  competition: { icon: 'trophy', label: 'مسابقة' },
  activity: { icon: 'calendar', label: 'فعالية' }
};

let inbox = null;

/* P6 (docs/daily-bread/saints/P6-PLAN.md): «مناسبات كنيستنا» and «نحب نفكّرك» sent in the last 3 days, asked once a page */
let notes = [];
let notesAsked = false;
const MEDIA = /^\/media\/[\w./-]{1,200}\.webp$/;
const SAFE_LINK = /^\/daily-bread\/(?:\?(?:s|o|y|from)=[\w-]{1,60}(?:&(?:s|o|y|from)=[\w-]{1,60}){0,3})?$/;
function noteItem(n) {
  if (!n || typeof n.id !== 'string' || typeof n.title !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(n.stamp || '')) return null;
  const img = MEDIA.test(n.image || '') ? n.image : '';
  return {
    id: n.id.slice(0, 80), type: n.kind === 'occ' ? 'occasion' : 'feast', title: n.title.slice(0, 120), message: String(n.body || '').slice(0, 200),
    publishAt: n.stamp, link: SAFE_LINK.test(n.url || '') ? n.url : '/daily-bread/',
    image: img ? { src: img, thumb: img.replace(/\.webp$/, '-480.webp'), w: 480, h: 600, alt: '' } : null
  };
}
/* a greeting is its own words: nothing to open */
function greetItem(n) {
  if (!n || !/^greet-[\w-]{1,74}$/.test(n.id || '') || typeof n.title !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(n.stamp || '')) return null;
  return { id: n.id, type: 'greeting', title: n.title.slice(0, 120), message: String(n.body || '').slice(0, 300), publishAt: n.stamp };
}
function askNotes(content, nowStamp) {
  if (notesAsked || document.documentElement.hasAttribute('data-preview')) return;
  notesAsked = true;
  // after the page has loaded (never in the way of the first paint), the Worker's address as the site's other calls
  // have it (page/book-config.js)
  new Promise(resolve => (document.readyState === 'complete' ? setTimeout(resolve, 1500) : addEventListener('load', () => setTimeout(resolve, 1500), { once: true })))
    .then(() => import('./page/book-config.js'))
    .then(({ bookApiUrl }) => {
      const api = bookApiUrl();
      if (!api) return [];
      const ask = path => fetch(api + path, { credentials: 'omit' }).then(r => (r.ok ? r.json() : null)).then(body => (body && Array.isArray(body.notes) ? body.notes : [])).catch(() => []);
      return Promise.all([
        ask('/v1/greet/recent').then(list => list.map(greetItem)),
        // only while «خبزنا اليومي» is open on the site (the home card's own answer, cached for the tab: bread/gate.js)
        import('./bread/gate.js').then(({ breadGate }) => breadGate()).then(gate => (gate && gate.on ? ask('/v1/bread/notes/recent') : [])).then(list => list.map(noteItem)).catch(() => [])
      ]);
    })
    .then(lists => {
      notes = lists.flat().filter(Boolean);
      if (!notes.length) return;
      updateBell(content, nowStamp);
      refreshOpenBell(content, nowStamp);
    })
    .catch(() => { /* the bell stays as content.json has it */ });
}
/*
 * The signed-in member's private messages: asked once per session token, so signing in or out changes the list, and
 * never drawn for anyone else on this device. Opening the bell tells the servants they were seen.
 */
let letters = [];
let lettersOf = '';
const tokenNow = () => {
  const session = readSession(store('localStorage'), store('sessionStorage'));
  return session ? session.token : '';
};
function store(name) {
  try { return globalThis[name] || null; }
  catch { return null; }
}
function letterItem(m) {
  if (!m || !/^msg-[a-z0-9]{4,40}$/.test(m.id || '') || typeof m.title !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(m.stamp || '')) return null;
  return { id: m.id, type: 'private', title: m.title.slice(0, 120), message: String(m.body || '').slice(0, 1000), publishAt: m.stamp, seen: !!m.seen };
}
async function callLetters(path, token, body) {
  const { bookApiUrl } = await import('./page/book-config.js');
  const api = bookApiUrl();
  if (!api) return null;
  const res = await fetch(api + '/v1/account/messages' + path, {
    method: body ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store',
    headers: { authorization: 'Bearer ' + token, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined
  });
  return res.ok ? res.json() : null;
}
function askLetters(content, nowStamp) {
  if (document.documentElement.hasAttribute('data-preview')) return;
  const token = tokenNow();
  if (token === lettersOf) return;
  lettersOf = token;
  letters = [];
  if (!token) return;
  callLetters('', token).then(reply => {
    if (tokenNow() !== token || !reply || !Array.isArray(reply.messages)) return;
    letters = reply.messages.map(letterItem).filter(Boolean);
    if (!letters.length) return;
    inbox = inbox || loadInbox(nowStamp);
    for (const m of letters) if (m.seen) inbox = markRead(inbox, m.id);
    updateBell(content, nowStamp);
    refreshOpenBell(content, nowStamp);
  }).catch(() => { /* offline: the bell stays as it is */ });
}
function lettersSeen() {
  const fresh = letters.filter(m => !m.seen);
  const token = tokenNow();
  if (!fresh.length || !token || token !== lettersOf) return;
  fresh.forEach(m => { m.seen = true; });
  callLetters('/seen', token, { ids: fresh.map(m => m.id) }).catch(() => { /* told at the next visit */ });
}
/* the bell's list: content.json's notifications and the Worker's notes, newest first */
function allNotifications(content, nowStamp) {
  const items = visibleNotifications(content, nowStamp);
  const mine = tokenNow() === lettersOf ? letters : [];
  if (!notes.length && !mine.length) return items;
  return items.concat(notes.concat(mine).filter(n => n.publishAt <= nowStamp)).sort((a, b) => (a.publishAt < b.publishAt ? 1 : a.publishAt > b.publishAt ? -1 : 0));
}
let lastCount = -1;
let seenIds = null;


/* a notification about the meeting, news or games shows only while that
   section is showing (section visibility always wins) */
const SECTION_OF_TYPE = { meeting: 'meeting', news: 'news', game: 'games', competition: 'competitions' };
const SECTION_OF_TARGET = { meeting: 'meeting', news: 'news', game: 'games' };

export function visibleNotifications(content, nowStamp) {

  const live = new Set(liveSections(content, nowStamp).map(s => s.key));

  return content.notifications.filter(item => {
    if (!isPublished(item, nowStamp)) return false;
    const byType = SECTION_OF_TYPE[item.type];
    let byTarget = item.target && SECTION_OF_TARGET[item.target.kind];
    // an activity lives in its own section (المسابقات, الفعاليات...)
    if (item.target && item.target.kind === 'activity') {
      const activity = (content.activities || []).find(a => a.id === item.target.id);
      byTarget = activity ? activity.section : '__missing';
    }
    return (!byType || live.has(byType)) && (!byTarget || live.has(byTarget));
  });

}


function bellButton() {

  return document.getElementById('bell');

}


export function updateBell(content, nowStamp) {

  const button = bellButton();

  if (!button) return;

  askNotes(content, nowStamp);
  askLetters(content, nowStamp);
  const items = allNotifications(content, nowStamp);

  inbox = pruneInbox(inbox || loadInbox(nowStamp), content.notifications.concat(notes, letters));

  const count = unreadCount(inbox, items);
  const badge = button.querySelector('.bell__badge');

  badge.textContent = count > 9 ? '+٩' : arabicDigits(count);
  badge.hidden = count === 0;
  button.disabled = false;
  button.setAttribute('aria-label', count ? `الإشعارات، ${arabicDigits(count)} ${count === 1 ? 'جديد' : 'جديدة'}` : 'الإشعارات');

  // something arrived while the page was open (or on load with news waiting)
  const fresh = seenIds ? items.filter(item => !seenIds.has(item.id) && isNew(inbox, item)) : [];

  if (count > 0 && (lastCount === -1 || count > lastCount)) {
    swingBell(button.querySelector('.icon'));
    pop(badge);
    if (fresh.some(item => item.type === 'important')) {
      play('important', { passive: true });
    }
  }

  lastCount = count;
  seenIds = new Set(items.map(item => item.id));

}


/* the open sheet's list: a newer content.json (a publish, the Worker's file after the cached one) redraws it */
let openList = null;

function inboxList(content, nowStamp) {

  const items = allNotifications(content, nowStamp);
  const groups = [];

  for (const item of items) {
    const label = dayGroup(item.publishAt, nowStamp);
    let group = groups.find(g => g.label === label);
    if (!group) groups.push(group = { label, items: [] });
    group.items.push(item);
  }

  const list = items.length
    ? h('div', { class: 'inbox' }, groups.map(group => h('section', { class: 'inbox__group' },
      h('h3', { class: 'inbox__day' }, group.label),
      h('ul', { class: 'inbox__list' }, group.items.map(item => h('li', {}, notificationRow(item, nowStamp))))
    )))
    : h('div', { class: 'inbox__empty' },
      iconNode('bell', 'inbox__empty-icon'),
      h('p', {}, 'مفيش إشعارات دلوقتي'),
      h('p', { class: 'inbox__hint' }, 'أي جديد في الأسرة هيظهر هنا.')
    );

  return list;

}


export function openBell(content, nowStamp) {

  inbox = inbox || loadInbox(nowStamp);

  const list = inboxList(content, nowStamp);
  openList = list;

  // notifications on this phone (push.js, loaded only now; never in the admin's preview)
  const pushSlot = h('div', { class: 'push-slot' });

  if (!document.documentElement.hasAttribute('data-preview')) {
    import('./push.js').then(push => push.fillPushSlot(pushSlot)).catch(error => console.warn(error));
  }

  lettersSeen();
  openSheet({
    title: 'الإشعارات',
    variant: 'panel',
    content: [pushSlot, list],
    onClose: ({ fromRoute }) => leave({ fromRoute })
  });

  inbox = markOpened(inbox, nowStamp);
  saveInbox(inbox);
  updateBell(content, nowStamp);

}


/**
 * The bell is open and newer content arrived (main.js show()): a tap on a push opens the bell at once, from the
 * page's cached copy or a tab opened before the publish, and the fresh content.json comes a moment later.
 * Without this the open list stayed as it was, empty of what the push was about.
 */
export function refreshOpenBell(content, nowStamp) {

  if (!openList || !openList.isConnected) return;

  const list = inboxList(content, nowStamp);
  lettersSeen();
  openList.replaceWith(list);
  openList = list;
  inbox = markOpened(inbox || loadInbox(nowStamp), nowStamp);
  saveInbox(inbox);
  updateBell(content, nowStamp);

}


export function competitionPage(slug) {

  return typeof slug === 'string' && /^[a-z0-9-]{2,40}$/.test(slug) ? `competition/${slug}/` : '';

}


function notificationRow(item, nowStamp) {

  const type = TYPE[item.type] || TYPE.general;
  const unread = isNew(inbox, item);
  const target = item.target;
  const external = target && target.kind === 'url';
  // a competition: the engine's own page; «نقاطي»: points/; a service page / an event:
  // <slug>/ / events/<slug>/ (same tab, relative to the site root)
  // P6: a note of «خبزنا اليومي» opens its own page (same tab)
  const page = item.link ? item.link.replace(/^\//, '') : target && target.kind === 'competition' ? competitionPage(target.slug)
    : target && target.kind === 'points' ? 'points/'
      : target && target.kind === 'page' ? pageHref(target.slug)
        : target && target.kind === 'event' ? eventHref(target.slug) : '';

  const row = h(external || page ? 'a' : 'button', {
    class: `note-item note-item--${item.type}${unread ? ' is-new' : ''}`,
    type: external || page ? null : 'button',
    href: external ? target.url : page || null,
    target: external ? '_blank' : null,
    rel: external ? 'noopener' : null,
    'data-competition': page && target && target.kind === 'competition' ? target.slug : null,
    'data-points': page && target && target.kind === 'points' ? '' : null,
    onclick: event => {
      inbox = markRead(inbox, item.id);
      saveInbox(inbox);
      row.classList.remove('is-new');
      if (!target || external || page) return;
      event.preventDefault();
      if (target.kind === 'meeting') go('meeting');
      else go(target.kind, target.id);
    }
  },
  h('span', { class: 'note-item__icon', 'aria-hidden': 'true' }, item.type === 'occasion' ? h('img', { class: 'note-item__logo', src: 'assets/img/bread/church-logo-128.webp', alt: '', width: 30, height: 30 }) : iconNode(type.icon)),
  h('span', { class: 'note-item__text' },
    h('span', { class: 'note-item__title' }, item.title),
    item.message ? h('span', { class: 'note-item__message' }, item.message) : null,
    h('span', { class: 'note-item__time' },
      unread ? h('span', { class: 'visually-hidden' }, 'جديد، ') : null,
      `${type.label} · ${relativeTime(item.publishAt, nowStamp)}`
    )
  ),
  item.image ? h('span', { class: 'note-item__thumb' }, picture(item.image, { sizes: '56px' })) : null
  );

  return row;

}
