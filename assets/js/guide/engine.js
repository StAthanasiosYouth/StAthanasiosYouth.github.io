/*
 * USER GUIDES — the player (Stage 02, owner 2026-12-08). One system for every section's guide:
 *
 *   autoGuide(key, o)   a section's page calls it once its content is on screen: the replay button goes at the end
 *                       of the page, and the guide opens by itself the first time (or shows only what is new, see
 *                       registry.js), once nothing else is open over the page.
 *   openGuide(key, o)   open it now (the replay button, «المزيد», the welcome's two buttons). Always the newest
 *                       version, all of it, even if it was skipped before.
 *   mountReplay(key, host)   the replay button alone.
 *
 * The guide is a modal <dialog> (focus stays inside, Esc = skip), one at a time; it never navigates, so the person
 * stays where they were and gets the focus back where it was. Each step is a small moving scene built of the
 * service's real pictures and the site's own parts (guides/<key>.js), the words under it in plain Egyptian Arabic.
 * Swipe, arrows (RTL: ← next), «التالي / السابق», «تخطّي». Reduced motion: the scenes stand still, the steps cross-fade.
 * Weak devices: no blur. Pictures load only when a guide opens (the next step's while you read this one).
 * Never opens by itself for an automated browser (tests, audits) unless the address carries ?gd=1.
 */

import { h } from '../dom.js';
import { cue } from '../ui-sound.js';
import { GUIDES } from './registry.js';
import { seenVersion, markSeen, spotDue } from './state.js';
import { kit, asset, ar } from './kit.js';

let active = null;
const queued = new Set();

function loadCss() {
  if (document.querySelector('link[data-guide-css]')) return Promise.resolve();
  return new Promise(resolve => {
    const link = h('link', { rel: 'stylesheet', href: asset('assets/css/guide.css'), 'data-guide-css': '' });
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.append(link);
    setTimeout(resolve, 4000);
  });
}

const automated = () => !!navigator.webdriver && !/[?&]gd=1/.test(location.search);
const framed = () => { try { return window.top !== window.self; } catch { return true; } };
const still = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const lite = () => { const c = navigator.hardwareConcurrency || 8, m = navigator.deviceMemory || 8; return (c <= 4 && m <= 4) || m <= 2; };

/* something else is over the page: an opening, a sheet, another dialog — a guide waits for it (the intro is
   body > .ic: pages use .ic for their icons). `within`: the one
   dialog the guide belongs to (a sheet that has its own guide), not counted */
export function pageBusy(within = null) {
  const html = document.documentElement;
  if (active || html.hasAttribute('data-intro') || ['ak-gated', 'br-intro-on', 'ch-entering', 'spot-on'].some(c => html.classList.contains(c))) return true;
  if (document.querySelector('body > .ic, .ak-gate, .br-intro, .ch-in, .gintro, #vm-intro, .ak-lb')) return true;
  return [...document.querySelectorAll('dialog[open]')].some(d => d !== within);
}

/* runs once the page has been calm for two checks in a row (gives up after a minute, or if the page moved on).
   from: where the guide was asked for (taken when it was asked, not after the delay: a member who moved on to
   another section in the meantime must not get this one's guide over it). alive: false once its screen is gone.
   quick: the first check at once and one calm check enough (a screen whose guide should come before it is read). */
const whereNow = hash => location.pathname + location.search + (hash ? location.hash : '');
function whenQuiet(run, within = null, giveUp = null, hash = false, { from = whereNow(hash), alive = null, quick = false } = {}) {
  let calm = 0, tries = 0, timer = 0;
  const check = () => {
    tries++;
    const gone = (within && (!within.isConnected || !within.open)) || (alive && !alive());
    if (gone || whereNow(hash) !== from || tries > 150) { clearInterval(timer); if (giveUp) giveUp(); return; }
    calm = pageBusy(within) || document.hidden ? 0 : calm + 1;
    if (calm >= (quick ? 1 : 2)) { clearInterval(timer); run(); }
  };
  timer = setInterval(check, quick ? 150 : 400);
  if (quick) check();
}

export function autoGuide(key, o = {}) {
  const g = GUIDES[key];
  if (!g) return;
  if (o.replay !== false) mountReplay(key, o.replay, o);
  if (automated() || framed() || document.documentElement.hasAttribute('data-preview')) return;
  const seen = seenVersion(key);
  if (seen >= g.v) return;
  const fresh = seen === 0;
  const news = fresh ? [] : g.news.filter(v => v > seen);
  if (!fresh && !news.length) { markSeen(key, g.v); return; }
  if (queued.has(key)) return;                // a page that draws itself again: once
  queued.add(key);
  const from = whereNow(!!o.hash);
  const screen = o.replay && typeof o.replay === 'object' ? o.replay : null;
  const alive = screen ? () => screen.isConnected : null;
  setTimeout(() => whenQuiet(() => {
    queued.delete(key);
    if (seenVersion(key) >= g.v) return;      // opened by hand meanwhile
    openGuide(key, {
      only: fresh ? null : seen, ctx: typeof o.ctx === 'function' ? o.ctx() : o.ctx, hint: o.hint ?? (o.replay !== false ? HINT : ''),
      stale: o.hash ? () => whereNow(true) !== from : null
    });
  }, o.within || null, () => queued.delete(key), !!o.hash, { from, alive, quick: !!o.quick }), o.delay ?? 700);
}

/* the last step of a guide that opened by itself says where to find it again */
export const HINT = 'الشرح ده هتلاقيه دايمًا في آخر الصفحة، تتفرّج عليه تاني وقت ما تحب.';
export const HINT_MORE = 'تقدر تتفرّج على الشرح ده تاني في أي وقت من «المزيد» ← «شرح الموقع».';

const ICON = 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6ZM9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.7-.9 1.3v.6M12 16.6h.01';

export function mountReplay(key, host, o = {}) {
  const g = GUIDES[key];
  const place = typeof host === 'string' ? document.querySelector(host) : host || document.querySelector('main') || document.body;
  if (!g || !place || place.querySelector(`[data-gd-again="${key}"]`)) return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICON);
  svg.append(path);
  const box = h('aside', { class: 'gd-again' + (o.tone ? ' gd-again--' + o.tone : ''), 'data-gd-again': key, 'aria-label': 'شرح القسم' },
    h('button', { type: 'button', class: 'gd-again__btn', 'data-quiet': '', onclick: () => openGuide(key, { manual: true, ctx: typeof o.ctx === 'function' ? o.ctx() : o.ctx }) },
      svg, h('span', {}, h('b', {}, `شرح «${g.title}»`), h('small', {}, o.line || 'اتفرّج على دليل القسم تاني'))));
  // its look comes with the guide's stylesheet (small, and needed anyway when the guide opens)
  loadCss();
  place.append(box);
  return box;
}

/* the same replay button for a walkthrough that isn't in the registry (the account's own) */
export function replayButton(host, title, line, onclick, tone = '') {
  if (!host || host.querySelector('[data-gd-again]')) return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICON);
  svg.append(path);
  const box = h('aside', { class: 'gd-again' + (tone ? ' gd-again--' + tone : ''), 'data-gd-again': 'own', 'aria-label': 'شرح القسم' },
    h('button', { type: 'button', class: 'gd-again__btn', 'data-quiet': '', onclick }, svg, h('span', {}, h('b', {}, title), h('small', {}, line))));
  loadCss();
  host.append(box);
  return box;
}

export function guideOpen() { return !!active; }

/*
 * o: manual (opened by the person: «اقفل», never auto-marks anything extra) · only (a version: just its new steps)
 *    · from (step to start at, a refresh) · ctx (whatever the guide's scenes read: the content, guest…)
 *    · doneLabel (the last button) · over (shown over the welcome: its night stays behind)
 *    · onStep(i) · onDone(how) → may return a promise (the caller's own exit), before the guide leaves.
 * Resolves 'done' | 'skip' | 'busy'.
 */
export function openGuide(key, o = {}) {
  if (active) return active.key === key ? active.promise : Promise.resolve('busy');
  const g = GUIDES[key];
  if (!g) return Promise.resolve('busy');
  const me = { key };
  active = me;
  me.promise = Promise.all([g.load(), loadCss()]).then(([mod]) => run(key, g, mod.default, o)).catch(error => {
    console.warn(error);
    active = null;
    return 'busy';
  });
  return me.promise;
}

function preload(list) {
  return Promise.all((list || []).map(src => new Promise(resolve => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = im.onerror = resolve;
    im.src = asset(src);
  })));
}

function run(key, g, def, o) {
  const ctx = o.ctx || {};
  let steps = (typeof def.steps === 'function' ? def.steps(ctx) : def.steps).filter(Boolean);
  if (o.only) steps = steps.filter(s => (s.since || 1) > o.only);
  if (!steps.length) { markSeen(key, g.v); active = null; return Promise.resolve('done'); }

  return new Promise(resolve => {
    const opener = document.activeElement;
    const quiet = still();
    const d = h('dialog', {
      class: `gd gd--${def.theme || 'night'}` + (o.over ? ' gd--over' : '') + (quiet ? ' gd--still' : '') + (lite() ? ' gd--lite' : ''),
      'aria-labelledby': 'gd-t', 'aria-describedby': 'gd-p', 'data-guide': key
    });
    const fresh = !o.only;
    const bars = h('ol', { class: 'gd__bars', 'aria-hidden': 'true' }, steps.map(() => h('li', {}, h('i', {}))));
    const mark = def.mark ? h('img', { class: 'gd__mark', src: asset(def.mark), alt: '', width: 28, height: 28, decoding: 'async' }) : null;
    const name = h('p', { class: 'gd__name' }, mark, h('span', {}, fresh ? (def.label || 'شرح ' + g.title) : 'جديد في «' + g.title + '»'));
    const skip = h('button', { type: 'button', class: 'gd__skip', 'data-quiet': '' }, o.manual ? 'اقفل' : 'تخطّي');
    const stage = h('div', { class: 'gd__stage', 'aria-hidden': 'true' });
    const kicker = h('p', { class: 'gd__kicker' });
    const title = h('h2', { class: 'gd__t', id: 'gd-t', tabindex: '-1' });
    const text = h('p', { class: 'gd__p', id: 'gd-p' });
    const note = h('p', { class: 'gd__note' });
    const copy = h('div', { class: 'gd__copy', 'aria-live': 'polite' }, kicker, title, text, note);
    const back = h('button', { type: 'button', class: 'gd__btn gd__btn--back', 'data-quiet': '' }, 'السابق');
    const count = h('span', { class: 'gd__count' });
    const next = h('button', { type: 'button', class: 'gd__btn gd__btn--next', 'data-quiet': '' });
    d.append(
      h('div', { class: 'gd__sky', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})),
      h('div', { class: 'gd__frame' },
        h('header', { class: 'gd__top' }, name, skip),
        bars,
        h('div', { class: 'gd__body' }, stage, copy),
        h('footer', { class: 'gd__nav' }, back, count, next)));

    let at = -1, token = 0, ended = false;

    function paintCopy(s) {
      kicker.textContent = s.kicker || '';
      kicker.hidden = !s.kicker;
      title.textContent = s.title;
      text.textContent = s.text;
      note.replaceChildren(...(s.note ? [s.note] : []));
      note.hidden = !s.note;
      copy.classList.remove('is-new');
      void copy.offsetWidth;
      copy.classList.add('is-new');
    }

    async function show(i, dir = 1) {
      if (ended || i < 0 || i >= steps.length || i === at) return;
      const my = ++token;
      const s = steps[i];
      const first = at < 0;
      at = i;
      [...bars.children].forEach((li, j) => { li.classList.toggle('is-done', j < i); li.classList.toggle('is-on', j === i); });
      count.textContent = ar(i + 1) + ' من ' + ar(steps.length);
      back.classList.toggle('is-off', i === 0); back.disabled = i === 0;
      const last = i === steps.length - 1;
      next.textContent = last ? (o.doneLabel || def.doneLabel || 'تمام، فهمت') : 'التالي';
      next.classList.toggle('is-last', last);
      skip.hidden = last && !o.manual;
      paintCopy(last && o.hint && !s.note ? { ...s, note: o.hint } : s);
      if (o.onStep) o.onStep(i);
      // the scene: its pictures first (a short wait at most), so it never builds on empty frames
      await Promise.race([preload(s.pre), new Promise(r => setTimeout(r, first ? 1400 : 700))]);
      if (my !== token || ended) return;
      const scene = h('div', { class: 'gd-scene gd-measure gd-scene--' + (s.look || 'rise') + (dir < 0 ? ' is-back' : '') }, h('div', { class: 'gd-fit' }, s.art(kit, ctx)));
      stage.append(scene);
      // its pictures sized before it is measured (a short wait at most)
      await Promise.race([Promise.all([...scene.querySelectorAll('img')].map(im => (im.complete ? null : im.decode().catch(() => {})))), new Promise(r => setTimeout(r, 600))]);
      if (my !== token || ended) { scene.remove(); return; }
      fit(scene, true);
      for (const old of [...stage.children]) {
        if (old === scene) continue;
        if (old.classList.contains('is-out')) { old.remove(); continue; }
        old.classList.add('is-out');
        if (dir < 0) old.classList.add('is-back');
        setTimeout(() => old.remove(), quiet ? 0 : 560);
      }
      requestAnimationFrame(() => requestAnimationFrame(() => scene.classList.add('is-in')));
      if (steps[i + 1]) preload(steps[i + 1].pre);
    }

    /*
     * Every scene fits its stage, on any screen and after a turn of the phone: the scene's words and pictures, as
     * they rest (no motion), are measured; if they spill out of the stage the scene is scaled down (never up) and
     * centred. measure: the scene isn't shown yet (else its motion restarts, which a resize allows).
     */
    function fit(scene, first) {
      const box = scene.firstElementChild;
      if (!box) return;
      box.style.removeProperty('transform');
      scene.classList.add('gd-measure');
      const sr = scene.getBoundingClientRect(), pad = 10;
      let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
      for (const n of box.querySelectorAll('*')) {
        const own = n.tagName === 'IMG' || n.tagName === 'svg' || n.hasAttribute('data-fit') || [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
        if (!own || n.closest('[data-bleed]')) continue;
        let r = n.getBoundingClientRect();
        let l = r.left, t = r.top, rr = r.right, b = r.bottom;
        // what a clipping box around it hides doesn't count
        for (let a = n.parentElement; a && a !== box; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
          const ar2 = a.getBoundingClientRect();
          l = Math.max(l, ar2.left); t = Math.max(t, ar2.top); rr = Math.min(rr, ar2.right); b = Math.min(b, ar2.bottom);
        }
        if (rr - l < 1 || b - t < 1) continue;
        L = Math.min(L, l); T = Math.min(T, t); R = Math.max(R, rr); B = Math.max(B, b);
      }
      scene.style.setProperty('transition', 'none');
      scene.classList.remove('gd-measure');
      void scene.offsetWidth;
      scene.style.removeProperty('transition');
      if (!first) scene.classList.add('is-in');
      if (R < L || !sr.width) return;
      const inside = L >= sr.left + pad - 1 && R <= sr.right - pad + 1 && T >= sr.top + pad - 1 && B <= sr.bottom - pad + 1;
      if (inside) return;
      const k = Math.min(1, (sr.width - 2 * pad) / (R - L), (sr.height - 2 * pad) / (B - T));
      const cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
      const tx = k * (cx - (L + R) / 2), ty = k * (cy - (T + B) / 2);
      box.style.setProperty('transform', `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${k.toFixed(3)})`);
    }
    let fitTimer = 0, lastSize = '';
    const ro = new ResizeObserver(() => {
      const size = stage.clientWidth + 'x' + stage.clientHeight;
      if (size === lastSize) return;
      const was = lastSize;
      lastSize = size;
      if (!was) return;
      clearTimeout(fitTimer);
      fitTimer = setTimeout(() => { const on = [...stage.children].find(n => !n.classList.contains('is-out')); if (on && !ended) fit(on, false); }, 160);
    });
    ro.observe(stage);
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { const on = [...stage.children].find(n => !n.classList.contains('is-out')); if (on && !ended) fit(on, false); });

    // a guide that opened by itself for one screen leaves with it (the back button, a quick move): not seen, so it
    // comes again when that screen does, and the next screen's guide is the one shown
    const away = () => {
      if (ended || !o.stale || !o.stale()) return;
      ended = true;
      removeEventListener('hashchange', away);
      removeEventListener('popstate', away);
      ro.disconnect();
      if (d.open) d.close();
      d.remove();
      document.documentElement.classList.remove('gd-on');
      active = null;
      resolve('gone');
    };
    if (o.stale) { addEventListener('hashchange', away); addEventListener('popstate', away); }

    function move(step) {
      const to = at + step;
      if (to < 0) return;
      if (to >= steps.length) { finish('done'); return; }
      cue('page');
      show(to, step);
    }

    async function finish(how) {
      if (ended) return;
      ended = true;
      if (o.stale) { removeEventListener('hashchange', away); removeEventListener('popstate', away); }
      markSeen(key, g.v);
      cue(how === 'done' ? 'success' : 'close');
      const after = o.onDone ? o.onDone(how) : null;
      d.classList.add('is-leaving');
      await Promise.all([after, new Promise(r => setTimeout(r, quiet ? 0 : 560))]);
      ro.disconnect();
      if (d.open) d.close();
      d.remove();
      document.documentElement.classList.remove('gd-on');
      active = null;
      if (!o.over && opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
      // the home's first guide (the welcome's, or the home's own) is followed by the page's spotlight tour, once
      if (key === 'home' && !o.manual) {
        spotDue();
        dispatchEvent(new CustomEvent('athanasios:guide-done', { detail: { key, how } }));
      }
      resolve(how);
    }

    next.addEventListener('click', () => move(1));
    back.addEventListener('click', () => move(-1));
    skip.addEventListener('click', () => finish(o.manual ? 'done' : 'skip'));
    d.addEventListener('cancel', event => { event.preventDefault(); finish(o.manual ? 'done' : 'skip'); });
    d.addEventListener('keydown', event => {
      if (event.target.closest && event.target.closest('input, textarea')) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); move(1); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); move(-1); }
    });
    // a swipe on the scene or the words: to the right goes forward (the next step comes from the left, RTL)
    let x0 = null, y0 = 0;
    for (const zone of [stage, copy]) {
      zone.addEventListener('pointerdown', e => { if (e.isPrimary) { x0 = e.clientX; y0 = e.clientY; } });
      zone.addEventListener('pointerup', e => {
        if (x0 === null) return;
        const dx = e.clientX - x0, dy = Math.abs(e.clientY - y0);
        x0 = null;
        if (Math.abs(dx) > 48 && dy < 60) move(dx > 0 ? 1 : -1);
      });
    }
    // the stage has no taps of its own: nothing under it is ever reached through it
    d.addEventListener('dblclick', e => e.preventDefault());

    document.body.append(d);
    document.documentElement.classList.add('gd-on');
    d.showModal();
    cue('open', { passive: true });
    const start = Math.max(0, Math.min(steps.length - 1, o.from || 0));
    show(start, 1);
    next.focus({ preventScroll: true });
  });
}
