/*
 * «السبيشال»: the cards that turn by themselves on top of the home (the Suggestions). Which ones and in what order is the
 * admin's («الصفحة ← ترتيب الصفحة», content.slides: [{ key, on }]); nothing chosen = each part's own first place.
 * keys: 'l.<featured link>', 's.<service or activity>', 'bread', 'church', 'app'. A card the list does not name (added since) comes last.
 * The cards the site fills itself (bread/home-slide.js, our-church/home.js, app/home-slide.js) are made here, each with
 * the picture and the words the admin gave it (content.cards), else its own.
 */
import { h } from './dom.js';
import { iconNode } from './icons.js';
import { sectionBanner } from './hub.js';
import { arabicDigits } from './words.js';

let chosen = null;
let cards = {};
export function setSlides(content) { chosen = content.slides || null; cards = content.cards || {}; }

/** the admin's word on a card: true / false, or undefined when it was not named */
export const slideOn = key => chosen?.find(s => s.key === key)?.on;
export const anyChosen = () => !!chosen;
export const cardOf = key => cards[key] || {};

/** own: { key, cls, title, text, cta, href, img, srcset, alt, art (a node), tag (a node or null) } */
export function ownSlide(own) {
  const mine = cardOf(own.key);
  const banner = mine.image
    ? sectionBanner({ banner: mine.image })
    : h('div', { class: 'section-banner' }, h('img', { class: 'section-banner__img', src: own.img, srcset: own.srcset || null, sizes: own.srcset ? '(max-width: 760px) 100vw, 640px' : null, alt: own.alt, decoding: 'async' }));
  if (!mine.image) banner.style.setProperty('--banner-ar', '1.7778');
  return h('article', { class: `widget featured s2-slide has-banner ${own.cls}`, 'data-area': 'featured', 'data-kind': own.key, 'data-key': own.key },
    own.tag || null, banner,
    h('div', { class: 'featured__art', 'aria-hidden': 'true' }, own.art),
    h('div', { class: 'featured__body' },
      h('h2', { class: 'featured__title' }, h('a', { class: 'stretched', href: own.href }, mine.title || own.title)),
      h('p', { class: 'featured__text' }, mine.text || own.text),
      h('span', { class: 'featured__cta', 'aria-hidden': 'true' }, own.cta, iconNode('arrow'))));
}

/** puts the cards in the admin's order and leaves out what was turned off; then one dot for each */
export function settleSlides(main) {
  const section = main.querySelector('.s2-sugg');
  const track = section?.querySelector('.s2-sugg__track');
  if (!track) return 0;
  if (chosen) {
    const at = s => { const i = chosen.findIndex(c => c.key === s.dataset.key); return i < 0 ? chosen.length : i; };
    const all = [...track.children];
    all.filter(s => slideOn(s.dataset.key) === false).forEach(s => s.remove());
    const now = [...track.children], next = [...now].sort((a, b) => at(a) - at(b));
    if (next.some((s, i) => s !== now[i])) track.append(...next);
  }
  const n = track.children.length;
  const box = section.querySelector('.s2-sugg__dots');
  box.replaceChildren(...Array.from({ length: n }, (_, i) => h('button', { type: 'button', class: i ? null : 'on', 'aria-label': `شريحة ${arabicDigits(i + 1)} من ${arabicDigits(n)}` }, h('i'))));
  box.hidden = n < 2;
  track.hidden = !n;
  return n;
}
