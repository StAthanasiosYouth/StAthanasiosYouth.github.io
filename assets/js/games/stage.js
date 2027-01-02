/**
 * The projector's window and the host's console on one computer, like a presentation and its presenter view
 * (docs/PHASE10-PLAN.md). The two pages talk inside the browser (BroadcastChannel); the server is not asked and no
 * secret passes: what the next button is called, and the presses of the projector's own keys.
 * The same for every game.
 */
import { h } from '../dom.js';

export const talk = (code, on) => {
  const c = new BroadcastChannel('games-' + code);
  c.onmessage = e => on(e.data);
  return { say: m => c.postMessage(m), close: () => c.close() };
};

/* ---------- the keys, the same on both screens ---------- */

/** a button's keys: the first is written on it. codes, not letters, so an Arabic keyboard is the same */
export const keyed = (shown, ...codes) => ({ 'data-key': shown, 'data-codes': codes.join(' ') });
const KEYS = ['Space', 'Enter', 'PageDown', 'KeyS', 'KeyT', 'KeyP', 'KeyQ', 'KeyM'];

/** tells which of our keys was pressed; a field, or a button reached with Tab, keeps its own keys */
export function onKeys(f) {
  const hear = e => {
    const code = { ArrowLeft: 'PageDown', NumpadEnter: 'Enter' }[e.code || e.key] || e.code || e.key;
    if (!KEYS.includes(code) || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input, select, textarea, summary, a') || e.target.matches?.('button:focus-visible')) return;
    e.preventDefault();
    if (!e.repeat) f(code);
  };
  // Firefox presses a button that was clicked before when the space bar comes up
  const up = e => { if (e.code === 'Space' && e.target.matches?.('button:not(:focus-visible)')) e.preventDefault(); };
  addEventListener('keydown', hear);
  addEventListener('keyup', up);
  return () => { removeEventListener('keydown', hear); removeEventListener('keyup', up); };
}

/* ---------- on the projector ---------- */

const full = () => !!document.fullscreenElement;
const fill = () => document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});

/** the projector's side: says it is here, fills its screen, takes the remote's keys, shows the buttons when the mouse moves */
export function onWall(code) {
  const hint = h('p', { class: 'st-hint' }, 'دوس في أي حتة عشان تملى الشاشة');
  const main = h('button', { type: 'button', class: 'gm-btn gm-btn--main' }), hold = h('button', { type: 'button', class: 'gm-btn' });
  const back = h('button', { type: 'button', class: 'gm-btn' }, 'لوحة التحكم');
  const bar = h('div', { class: 'st-bar' }, main, hold, back);
  let quiet = 0, known = false, heard = false;
  const here = () => { hint.hidden = full() || !known; line.say({ t: 'here', w: innerWidth, h: innerHeight, full: full(), heard }); };
  const line = talk(code, m => {
    if (m.t === 'who') { known = true; here(); }
    else if (m.t === 'bar') { main.textContent = m.main || ''; main.hidden = !m.main; hold.textContent = m.paused ? 'كمّل' : 'وقفة'; hold.hidden = !m.live || m.paused; }
    else if (m.t === 'swap') { line.say({ t: 'bye' }); location.replace(new URL('../host/#s=' + m.id, location.href).href); }
    else if (m.t === 'close') { if (opener) close(); else location.replace(new URL('../screen/', location.href).href); }
  });
  const press = what => line.say({ t: 'press', what });
  main.addEventListener('click', e => { e.stopPropagation(); press('main'); });
  hold.addEventListener('click', e => { e.stopPropagation(); press('pause'); });
  back.addEventListener('click', e => { e.stopPropagation(); if (full()) document.exitFullscreen(); press('front'); if (opener) { opener.focus(); } });
  document.body.append(hint, bar);
  addEventListener('click', () => { if (known && !full()) fill(); });
  addEventListener('mousemove', () => { if (!known) return; bar.classList.add('is-on'); document.body.classList.remove('is-calm'); clearTimeout(quiet); quiet = setTimeout(() => { bar.classList.remove('is-on'); document.body.classList.add('is-calm'); }, 2500); });
  onKeys(code => { if (known) line.say({ t: 'press', what: 'key', code }); });
  addEventListener('message', e => { if (e.origin === location.origin && e.data === 'games-full' && !full()) fill(); });     // the console lent its click
  document.addEventListener('fullscreenchange', here);
  addEventListener('resize', here);
  addEventListener('pagehide', () => line.say({ t: 'bye' }));
  if (opener) opener.postMessage('games-wall', location.origin);
  line.say({ t: 'hello' });
  return { sound: yes => { heard = yes; here(); } };      // the browser lets the page be heard, or waits for a press on it
}

/* ---------- in the console ---------- */

/** how many screens the computer has: 1, 2 (= two or more), or 0 when the browser cannot tell */
export const screensNow = () => (typeof screen.isExtended === 'boolean' ? (screen.isExtended ? 2 : 1) : 0);
export const onScreens = f => screen.addEventListener?.('change', f);

/** the screens by name, asking the browser's leave the first time. → { here, others } or null when it was refused */
export async function screens() {
  if (!window.getScreenDetails) return null;
  try { const d = await window.getScreenDetails(); return { here: d.currentScreen, others: d.screens.filter(s => s !== d.currentScreen) }; } catch { return null; }
}

/** a window of its own on that screen; null = the browser stopped it */
export const openOn = (url, s) => window.open(url, '_blank', 'popup' + (s ? `,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}` : `,width=${Math.round(screen.availWidth * .8)},height=${Math.round(screen.availHeight * .8)}`));
