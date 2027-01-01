/** THE LIVE GAMES' shared pieces: the four signs, the clock, the code, the notes. */

import { h } from '../dom.js';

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

/** An answer is a colour AND a sign, so nobody needs to tell the colours apart. The signs are the early church's own. */
export const SIGNS = [
  { name: 'السمكة', body: '<path d="M4 24C11 11 27 9 36 22l8-8c-2 7-2 13 0 20l-8-8C27 39 11 37 4 24Z"/><circle class="hole" cx="14.500" cy="21.500" r="2.300"/>' },
  { name: 'التاج', body: '<path d="M6 37h36v5H6zM6 33 4 13l11 9 9-15 9 15 11-9-2 20z"/>' },
  { name: 'المرساة', body: '<path d="M24 4a6 6 0 0 0-2.500 11.450V19H14v5h7.500v14.600C15.600 37.700 11.300 33.600 10.300 28.300L14 31l1-7-10-3c0 13 7.500 22 19 23 11.500-1 19-10 19-23l-10 3 1 7 3.700-2.700c-1 5.300-5.300 9.400-11.200 10.300V24H34v-5h-7.500v-3.550A6 6 0 0 0 24 4Zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/>' },
  { name: 'السراج', body: '<path d="M24 3c5 6 7 9 7 13a7 7 0 0 1-14 0c0-4 2-7 7-13ZM5 27h32c1-3 3-5 7-5-1 10-6 16-14 17v3h4v3H14v-3h4v-3C10 38 5 34 5 27Z"/>' }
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
