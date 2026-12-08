/*
 * USER GUIDES — the scene kit (Stage 02): the small parts every guide's scenes are built of, so each guide can look
 * like its own section (guides/<key>.js) while the parts stay one set. Every scene is drawn in its FINAL state by
 * its classes; the motion is CSS animation from a start state (assets/css/guide.css), so with reduced motion
 * (animations off) each scene simply stands there, complete and readable.
 *
 * The site's CSP refuses style attributes: per-element timing and placement go through the CSSOM (st()).
 */

import { h } from '../dom.js';

const ROOT = new URL('../../../', import.meta.url);
export const asset = path => (/^(https?:|data:|blob:)/.test(path) ? path : new URL(path, ROOT).href);
const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = n => String(n).replace(/\d/g, d => AR[d]);

/* custom properties through the CSSOM (allowed by the CSP): st(el, { '--i': 3 }) */
export function st(el, vars) {
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, String(v));
  return el;
}
/* children numbered for staggered motion: --i 0, 1, 2… */
export function seq(el, from = 0) {
  [...el.children].forEach((c, i) => st(c, { '--i': i + from }));
  return el;
}

const PATHS = {
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20',
  theatre: 'M4 4h16v6a8 8 0 0 1-16 0zM8.5 9h.01M15.5 9h.01M9 13.5c1.6 1.2 4.4 1.2 6 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  home: 'M3 11l9-7 9 7M5 9.5V20h14V9.5',
  voice: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
  ticket: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chat: 'M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z',
  gift: 'M4 10h16v4H4zM6 14h12v7H6zM12 10v11M12 10S10.5 5 8 5.5 7.5 9 12 10zM12 10s1.5-5 4-4.5.5 3.5-4 4.5',
  bus: 'M5 4h14v13H5zM5 11h14M8 17v3M16 17v3M8 14h.01M16 14h.01',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  camera: 'M4 8h4l1.5-2h5L16 8h4v11H4zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  play: 'M8 5.5v13l10-6.5z',
  share: 'M16 6l-4-3-4 3M12 3v12M6 11H5v9h14v-9h-1',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  text: 'M5 6h14M12 6v13M9 19h6',
  church: 'M12 2v4M10 4h4M7 21V11l5-4 5 4v10M4 21h16M10 21v-4h4v4',
  wallet: 'M4 7h15v12H4zM4 7l11-3v3M15 13h.01',
  send: 'M4 12 20 4l-6 16-3-7z',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z',
  whatsapp: 'M4.5 19.5 6 15.8A8 8 0 1 1 9 18.6zM9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.6-2-.9-.9.9a5 5 0 0 1-3-3l.9-.9-.9-2z',
  game: 'M6 9h12a3 3 0 0 1 3 3v2a3 3 0 0 1-5.2 2L14 14h-4l-1.8 2A3 3 0 0 1 3 14v-2a3 3 0 0 1 3-3zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01',
  key: 'M14.5 10a4.5 4.5 0 1 0-3.9 4.46L9 16H7v2H5v2H3v-3.2l6.04-6.04A4.5 4.5 0 0 1 14.5 10zM16 8h.01',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  desktop: 'M3 5h18v11H3zM9 20h6M12 16v4',
  mobile: 'M7 3h10v18H7zM11 18h2',
  bag: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.6M12 16.6h.01',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6'
};

export function ic(name, cls = 'gd-ic') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name] || PATHS.star);
  svg.append(path);
  return svg;
}

export const img = (src, cls = '', alt = '') => h('img', { class: cls, src: asset(src), alt, decoding: 'async', draggable: 'false' });
/* an archive picture is labelled as one, never shown as something coming up */
export const past = (word = 'من اللي فات') => h('span', { class: 'gd-past' }, ic('clock'), word);
export const eg = (word = 'مثال') => h('span', { class: 'gd-eg' }, word);
export const tap = () => h('span', { class: 'gd-tap', 'aria-hidden': 'true' });
export const chip = (icon, word, cls = '') => h('span', { class: 'gd-chip ' + cls }, icon ? ic(icon) : null, word);
export const btn = (word, cls = '', icon = null) => h('span', { class: 'gd-b ' + cls }, icon ? ic(icon) : null, word);

/* the daily bread's logo, drawn inline so its words get the site's own fonts (an <img> SVG can't load fonts) */
export function inlineSvg(src, cls) {
  const box = h('span', { class: cls });
  fetch(asset(src))
    .then(r => (r.ok ? r.text() : Promise.reject(r.status)))
    .then(text => {
      const doc = new DOMParser().parseFromString(text.replace(/\.\.\/fonts\//g, asset('assets/fonts/')), 'image/svg+xml');
      const svg = doc.documentElement;
      if (svg.nodeName !== 'svg') return;
      svg.querySelector('title')?.remove();
      svg.setAttribute('aria-hidden', 'true');
      svg.removeAttribute('width');
      svg.removeAttribute('height');
      box.append(document.importNode(svg, true));
    })
    .catch(() => {});
  return box;
}

export const kit = { h, st, seq, ic, img, past, eg, tap, chip, btn, ar, asset, inlineSvg };
