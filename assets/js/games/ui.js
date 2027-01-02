/** THE LIVE GAMES' shared pieces: the four signs, the clock, the code, the notes. */

import { h } from '../dom.js';
import { qrSvg } from '../attendance/qr.js';

export const ar = v => String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? ar(n) + ' ' + few : ar(n) + ' ' + many);
export const questionsText = n => count(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال');
export const playersText = (n, team) => (team
  ? count(n, 'فريق واحد', 'فريقين', 'فرق', 'فريق')
  : count(n, 'لاعب واحد', 'لاعبين', 'لاعبين', 'لاعب'));

const svg = (body, cls, box = '0 0 48 48') => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;
  return t.content.firstElementChild;
};

/** An answer is a colour AND a plain shape (owner 2027-01-01: shapes everyone can name), so nobody needs to tell the colours apart. */
export const SIGNS = [
  { name: 'الدايرة', body: '<path d="M24 6a18 18 0 1 1 0 36a18 18 0 0 1 0-36Z"/>' },
  { name: 'المربع', body: '<path d="M8.500 8.500h31v31h-31Z"/>' },
  { name: 'المعين', body: '<path d="M24 3.500 44.500 24 24 44.500 3.500 24Z"/>' },
  { name: 'المثلث', body: '<path d="M24 5 44 40.500H4Z"/>' }
];
export const sign = i => svg(SIGNS[i].body, 'gm-sign');

/** the clock: a ring that empties. One loop paints every [data-clock] on the page from the server's time. */
export function clock(timer, total) {
  const ring = svg('<circle class="gm-clock__track" cx="24" cy="24" r="21"/><circle class="gm-clock__run" cx="24" cy="24" r="21" pathLength="100"/>', 'gm-clock__ring');
  const el = h('div', { class: 'gm-clock', role: 'timer', 'data-clock': '', 'aria-label': 'الوقت' }, ring, h('b', { class: 'gm-clock__n' }));
  el._timer = timer;
  el._total = total;
  return el;
}

/**
 * fit(box, text, room) → box: words never leave the drawing made for them (owner, 2027-01-02). The text keeps its own
 * size, and gets smaller only as far as it takes to stand inside room(box) pixels. Measured again when the box changes
 * its width and when the font arrives.
 */
const boxes = new ResizeObserver(list => list.forEach(e => shrink(e.target)));
function shrink(box, again = false) {
  const f = box._fit, w = box.clientWidth;
  if (!w || (w === f.w && !again)) return;
  f.w = w;
  f.text.style.fontSize = '';
  const size = parseFloat(getComputedStyle(f.text).fontSize), room = f.room(box);
  for (let k = 1; k > .3 && (f.text.offsetHeight > room || f.text.scrollWidth > f.text.clientWidth + 1); k -= .04) f.text.style.fontSize = size * k + 'px';
}
document.fonts.addEventListener('loadingdone', () => document.querySelectorAll('[data-fit]').forEach(b => shrink(b, true)));
export function fit(box, text, room) {
  box._fit = { text, room, w: 0 };
  box.dataset.fit = '';
  boxes.observe(box);
  return box;
}

export function runClocks(now) {
  const paint = () => {
    for (const el of document.querySelectorAll('[data-clock]')) {
      const t = el._timer, left = Math.max(0, t.leftMs || t.endsMs - now());
      const s = ar(Math.ceil(left / 1000)), n = el.lastChild;
      if (n.textContent !== s) { n.textContent = s; el.classList.toggle('is-near', left <= 5000); }
      el.style.setProperty('--left', String(Math.min(100, left / el._total * 100)));
    }
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
}

export const digitsRow = code => h('bdi', { class: 'gm-code', dir: 'ltr', role: 'img', 'aria-label': 'كود اللعبة ' + String(code).split('').join(' ') },
  String(code).split('').map(d => h('span', { class: 'gm-code__d', 'aria-hidden': 'true' }, d)));

/** the way in: the QR on its arch. Called from games/screen/ and games/host/ alike. */
export function door(code) {
  const url = new URL('../', location.href);
  url.hash = '';
  url.search = '?c=' + code;
  const t = document.createElement('template');
  t.innerHTML = qrSvg(url.href, { logo: '../../assets/img/logo-128.webp' });
  return { url, node: h('div', { class: 'gm-door', role: 'img', 'aria-label': 'كود QR للدخول' }, t.content.firstElementChild) };
}

export function button(label, kind, onclick, attrs = {}) {
  const b = h('button', { class: 'gm-btn' + (kind ? ' gm-btn--' + kind : ''), type: 'button', ...attrs }, label);
  b.addEventListener('click', async () => {
    if (b.disabled) return;
    b.disabled = true;
    try { await onclick(b); } catch (err) { note(err.message || 'حصلت مشكلة. جرّب تاني.', true); }
    b.disabled = false;
  });
  return b;
}

let noteTimer = 0;
export function note(text, bad = false) {
  let el = document.getElementById('gm-note');
  if (!el) { el = h('p', { id: 'gm-note', class: 'gm-note', role: 'status' }); document.body.append(el); }
  el.textContent = text;
  el.classList.toggle('is-bad', bad);
  el.classList.add('is-on');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => el.classList.remove('is-on'), 4200);
}

export const link = state => document.documentElement.classList.toggle('gm-offline', state === 'off');

/** draws a scene; it comes in with movement only when it is a new one (key), never on a small change */
export function scene(root, key, ...nodes) {
  const fresh = root.dataset.scene !== key;
  root.dataset.scene = key;
  root.classList.toggle('is-in', fresh);
  root.replaceChildren(...nodes.flat().filter(Boolean));
  if (fresh) { root.getAnimations?.({ subtree: true }); scrollTo(0, 0); }
}

export const message = (title, text, ...more) => h('section', { class: 'gm-card gm-card--say' }, h('h1', { class: 'gm-h' }, title), text ? h('p', { class: 'gm-p' }, text) : null, more);
