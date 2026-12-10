/*
 * THE HOME PAGE'S SPOTLIGHT TOUR — the player (Stage 02, final addition, owner 2026-12-08).
 *
 * The guides (guide/) show pictures of the site in a dialog. This tour shows the home page ITSELF: the screen dims,
 * one real part of the page stays lit inside a gold ring, and a small card beside it says what it is and where it
 * leads. «التالي» glides the light to the next part, scrolling the page there; «السابق», «تخطّي» (any time), and
 * the last «تمام». Its steps are tour/steps.js; its version plan.js; its device state guide/state.js (spot*).
 *
 *   autoTour(ctx)    the home page asks once it is drawn: the tour opens by itself after the home's first guide
 *                    (once, never again after it is finished or skipped), after a refresh in the middle of it (same
 *                    step), or with only the new steps of a newer version (plan.js news).
 *   openTour(o)      open it now («خد جولة في الصفحة», «المزيد»): always all of it, from the start.
 *
 * One at a time (a second call joins the first). It waits for anything over the page (the opening, a guide, a
 * sheet, the notifications card). While it is on: nothing under it can be tapped (its own veil takes every tap),
 * the page doesn't scroll by hand, no text gets selected or tap-highlighted, and a section with nothing to show
 * (a competition, a trip, the games) gets a stand-in, labelled and inert, that leaves with its step. The light and
 * the card follow the page when it moves on its own: a turned phone, a resized window, pictures that load late, a
 * new revision drawn under it. At the end the page is exactly as it was. Reduced motion: no glide, no scroll motion.
 * Never opens by itself for an automated browser (tests) unless the address carries ?gd=1.
 *
 * More than one page has a tour (owner 2026-12-09: the account too). A tour is { key, steps, plan, label, root };
 * the home's is HOME below, the account's tour/account.js. Each keeps its own state (guide/state.js, by key), and
 * only one plays at a time.
 */

import { h } from '../dom.js';
import { iconNode } from '../icons.js';
import { cue } from '../ui-sound.js';
import { readSession } from '../account/link.js';
import { pageBusy } from '../guide/engine.js';
import { spotState, spotSeen, spotAt, setSpotAt } from '../guide/state.js';
import { TOUR } from './plan.js';
import { STEPS, shown } from './steps.js';

const ROOT = new URL('../../../', import.meta.url);
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = n => String(n).replace(/\d/g, d => AR[d]);
const still = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const automated = () => !!navigator.webdriver && !/[?&]gd=1/.test(location.search);
const framed = () => { try { return window.top !== window.self; } catch { return true; } };
const store = name => { try { return window[name] || null; } catch { return null; } };
const ease = t => 1 - Math.pow(1 - t, 3);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let active = null;

/* the home page's tour (the default) */
export const HOME = { key: 'home', steps: STEPS, plan: TOUR, label: 'جولة في الصفحة', news: 'جديد في الصفحة', root: 'main' };
const rootOf = tour => document.getElementById(tour.root || 'main');

/* the next frame; a page the browser draws rarely (a background pane, a weak phone) still moves on */
function frame(cb) {
  let done = false;
  const id = requestAnimationFrame(t => { if (!done) { done = true; cb(t); } });
  setTimeout(() => { if (!done) { done = true; cancelAnimationFrame(id); cb(performance.now()); } }, 64);
}

function loadCss() {
  if (document.querySelector('link[data-spot-css]')) return Promise.resolve();
  return new Promise(resolve => {
    const link = h('link', { rel: 'stylesheet', href: new URL('assets/css/spot.css', ROOT).href, 'data-spot-css': '' });
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.append(link);
    setTimeout(resolve, 4000);
  });
}

export function tourOpen() { return !!active; }

/* the page is drawn and nothing is over it, twice in a row (gives up after a while: the next visit tries again) */
function whenQuiet(run, wait = 900, tour = HOME) {
  let calm = 0, tries = 0;
  setTimeout(() => {
    const timer = setInterval(() => {
      tries++;
      if (tries > 120 || active) { clearInterval(timer); return; }
      const ready = rootOf(tour)?.dataset.state === 'ready';
      const busy = !ready || (tour.ready && !tour.ready()) || pageBusy() || document.hidden || document.querySelector('.push-nudge, .nav-more');
      calm = busy ? 0 : calm + 1;
      if (calm >= 2) { clearInterval(timer); run(); }
    }, 400);
  }, wait);
}

/* the home page asks; the tour decides */
export function autoTour(ctx, tour = HOME) {
  if (active || automated() || framed() || document.documentElement.hasAttribute('data-preview')) return;
  const TOUR = tour.plan;
  const s = spotState(tour.key);
  const at = spotAt(tour.key);
  let o = null;
  if (at && Number.isInteger(at.i)) o = { from: at.i, only: at.only || null, manual: !!at.manual, back: at.back || 0 };
  else if (!s.v && s.due) o = {};
  else if (s.v && s.v < TOUR.v) {
    if (TOUR.news.some(v => v > s.v)) o = { only: s.v };
    else { spotSeen(TOUR.v, tour.key); return; }
  }
  if (!o) return;
  whenQuiet(() => openTour({ ...o, ctx, tour, auto: true }), at ? 400 : 900, tour);
}

export function openTour(o = {}) {
  if (active) return active.promise;
  const me = {};
  active = me;
  me.promise = loadCss().then(() => run(o)).catch(error => {
    console.warn(error);
    document.documentElement.classList.remove('spot-on');
    active = null;
    return 'busy';
  });
  return me.promise;
}

/* ---------- which steps, in which order ---------- */

function plan(tour, ctx, only) {
  const list = tour.steps
    .filter(s => !only || (s.since || 1) > only)
    .map(s => ({ s, el: s.find(ctx) }))
    .filter(x => x.el || x.s.demo);
  const at = x => x.el || (x.s.anchor ? x.s.anchor(ctx).before : null);
  const top = list.filter(x => x.s.group === 'top');
  const end = list.filter(x => x.s.group === 'end');
  const page = list.filter(x => x.s.group === 'page');
  // the page's own order (the admin's «ترتيب الصفحة»): the tour only ever moves down
  const order = new Map(page.map((x, i) => [x, i]));
  page.sort((a, b) => {
    const A = at(a), B = at(b);
    if (A && B && A !== B) {
      const p = A.compareDocumentPosition(B);
      if (p & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (p & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    }
    return order.get(a) - order.get(b);
  });
  return [...top, ...page, ...end].map(x => x.s);
}

/* ---------- the player ---------- */

function run(o) {
  const tour = o.tour || HOME;
  const TOUR = tour.plan;
  const ctx = { ...(typeof o.ctx === 'function' ? o.ctx() : o.ctx || {}) };
  ctx.content = ctx.content || {};
  ctx.member = !!readSession(store('localStorage'), store('sessionStorage'));
  const steps = plan(tour, ctx, o.only);
  if (!steps.length) { spotSeen(TOUR.v, tour.key); active = null; return Promise.resolve('done'); }

  return new Promise(resolve => {
    const html = document.documentElement;
    const quiet = still();
    const opener = document.activeElement;
    const startY = o.back || scrollY;
    const fresh = !o.only;

    const word = (v, demo) => (typeof v === 'function' ? v(ctx, demo) : v) || '';
    const hole = h('div', { class: 'spot__hole', 'aria-hidden': 'true' });
    const ring = h('div', { class: 'spot__ring', 'aria-hidden': 'true' });
    const veil = h('div', { class: 'spot__veil', 'aria-hidden': 'true' });
    const kicker = h('p', { class: 'spot__kicker' });
    const title = h('h2', { class: 'spot__t', id: 'spot-t', tabindex: '-1' });
    const text = h('p', { class: 'spot__p', id: 'spot-p' });
    const goes = h('p', { class: 'spot__go' });
    const note = h('p', { class: 'spot__note' });
    const fill = h('i');
    const skip = h('button', { type: 'button', class: 'spot__skip', 'data-quiet': '' }, o.manual ? 'اقفل' : 'تخطّي الجولة');
    const back = h('button', { type: 'button', class: 'spot__btn spot__btn--back', 'data-quiet': '' }, 'السابق');
    const count = h('span', { class: 'spot__count' });
    const next = h('button', { type: 'button', class: 'spot__btn spot__btn--next', 'data-quiet': '' });
    const arrow = h('span', { class: 'spot__arrow', 'aria-hidden': 'true' });
    const card = h('section', { class: 'spot__card is-out' },
      h('div', { class: 'spot__bar', 'aria-hidden': 'true' }, fill),
      h('header', { class: 'spot__top' }, h('span', { class: 'spot__label' }, fresh ? tour.label : tour.news), skip),
      h('div', { class: 'spot__copy', 'aria-live': 'polite' }, kicker, title, text, goes, note),
      h('footer', { class: 'spot__nav' }, back, count, next),
      arrow);
    const d = h('dialog', { class: 'spot' + (quiet ? ' spot--still' : ''), 'aria-labelledby': 'spot-t', 'aria-describedby': 'spot-p', 'data-spot': tour.key },
      veil, hole, ring, card);

    let at = -1, token = 0, ended = false, moving = false;
    let target = null, demo = null, step = null, held = false;
    let box = null;               // the hole as drawn now { x, y, w, h, r }
    let mode = '';                // where the card sits: below / above / over / left / right

    /* --- measuring --- */

    const topbar = () => document.getElementById('topbar') || document.querySelector('header.cbar');
    const tabbar = () => { const t = document.querySelector('nav.tabbar'); return t && t.isConnected && shown(t) ? t : null; };
    function band(fixed) {
      const vh = innerHeight;
      if (fixed) return { T: 10, B: vh - 10 };
      const tb = topbar(), bb = tabbar();
      const T = Math.max(10, tb ? tb.getBoundingClientRect().bottom + 6 : 10);
      const B = Math.min(vh - 10, bb ? bb.getBoundingClientRect().top - 6 : vh - 10);
      return { T, B: Math.max(B, T + 120) };
    }
    const PAD = () => (step && step.fixed ? 5 : 8);
    const GAP = 14, M = 12;
    function radius(el) {
      const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      return Math.min(r + PAD(), 40);
    }

    /* the hole and the card for the element's box as it is now */
    function layout(r) {
      const vw = document.documentElement.clientWidth, vh = innerHeight;
      const { T, B } = band(step.fixed);
      const pad = PAD();
      const cw = card.offsetWidth, ch = card.offsetHeight;
      let x = r.left - pad, y = r.top - pad, w = r.width + 2 * pad, hh = r.height + 2 * pad;
      // the part of it that can be seen
      const y2 = Math.min(y + hh, B), y1 = Math.max(y, T);
      if (!step.fixed) { y = y1; hh = Math.max(0, y2 - y1); }
      const x1 = Math.max(x, 4), x2 = Math.min(x + w, vw - 4);
      x = x1; w = Math.max(0, x2 - x1);
      let cx, cy, side;
      const roomR = vw - (x + w) - M, roomL = x - M;
      if (vw >= 900 && !step.fixed && Math.max(roomR, roomL) >= cw + GAP) {
        side = roomL >= roomR ? 'left' : 'right';
        cx = side === 'left' ? x - GAP - cw : x + w + GAP;
        cy = clamp(y + hh / 2 - ch / 2, T, Math.max(T, B - ch));
      }
      else {
        if (B - (y + hh) >= ch + GAP) { side = 'below'; cy = y + hh + GAP; }
        else if (y - T >= ch + GAP) { side = 'above'; cy = y - GAP - ch; }
        else {
          // no room on either side: the card at the bottom, the light on what stays above it
          side = 'over';
          cy = Math.max(T, B - ch);
          const cut = cy - GAP;
          if (y + hh > cut) hh = Math.max(0, cut - y);
        }
        cx = clamp(x + w / 2 - cw / 2, M, Math.max(M, vw - M - cw));
      }
      cy = clamp(cy, M, Math.max(M, vh - M - ch));
      return { hole: { x, y, w, h: hh, r: radius(target) }, card: { x: cx, y: cy, w: cw, h: ch }, side };
    }

    /* where the page should be for this element (null: it doesn't move) */
    function scrollFor(el) {
      if (step.fixed) return null;
      const r = el.getBoundingClientRect();
      const { T, B } = band(false);
      const vw = document.documentElement.clientWidth;
      const pad = PAD(), H = r.height + 2 * pad, room = B - T;
      const cw = card.offsetWidth, ch = card.offsetHeight;
      const beside = vw >= 900 && Math.max(r.left - pad - M, vw - r.right - pad - M) >= cw + GAP;
      const need = beside ? H : H + GAP + ch;
      const top = need <= room ? T + (room - need) / 2 : T + 2;
      const max = document.documentElement.scrollHeight - innerHeight;
      return clamp(Math.round(scrollY + r.top - pad - top), 0, Math.max(0, max));
    }

    /* --- drawing --- */

    function put(L) {
      box = L.hole;
      for (const n of [hole, ring]) {
        n.style.setProperty('transform', `translate(${L.hole.x.toFixed(1)}px, ${L.hole.y.toFixed(1)}px)`);
        n.style.setProperty('width', L.hole.w.toFixed(1) + 'px');
        n.style.setProperty('height', L.hole.h.toFixed(1) + 'px');
        n.style.setProperty('border-radius', L.hole.r.toFixed(1) + 'px');
      }
      ring.classList.toggle('is-gone', L.hole.h < 2 || L.hole.w < 2);
      card.style.setProperty('translate', `${L.card.x.toFixed(1)}px ${L.card.y.toFixed(1)}px`);
      card.dataset.side = L.side;
      mode = L.side;
      // the arrow points at the light
      const cxh = L.hole.x + L.hole.w / 2, cyh = L.hole.y + L.hole.h / 2;
      if (L.side === 'left' || L.side === 'right') arrow.style.setProperty('--ay', clamp(cyh - L.card.y, 22, L.card.h - 22).toFixed(1) + 'px');
      else arrow.style.setProperty('--ax', clamp(cxh - L.card.x, 22, L.card.w - 22).toFixed(1) + 'px');
    }

    const lerp = (a, b, t) => a + (b - a) * t;
    function mix(A, B, t) {
      if (!A) return B;
      return { ...B, hole: { x: lerp(A.x, B.hole.x, t), y: lerp(A.y, B.hole.y, t), w: lerp(A.w, B.hole.w, t), h: lerp(A.h, B.hole.h, t), r: lerp(A.r, B.hole.r, t) } };
    }

    /* follows the element while the page moves (a scroll, a resize, a picture that loaded, a new revision) */
    let queued = false;
    function follow(rescroll = false) {
      if (ended || moving || !step) return;
      if (queued) return;
      queued = true;
      frame(() => {
        queued = false;
        if (ended || moving || !step) return;
        if (!target || !target.isConnected) {
          // the page was drawn again (a new revision): find it again, and put the stand-in back
          resolveTarget();
          if (!target) { go(at + 1, 1); return; }
          rescroll = true;
        }
        if (rescroll) { const y = scrollFor(target); if (y !== null && Math.abs(y - scrollY) > 2) scrollTo({ top: y, behavior: 'instant' }); }
        put(layout(target.getBoundingClientRect()));
      });
    }

    /* --- a step --- */

    function placeDemo() {
      if (!step.demo) return null;
      if (demo && demo.isConnected) return demo;
      const spot = step.anchor ? step.anchor(ctx) : null;
      if (!spot || !spot.parent) return null;
      demo = demo || step.demo(ctx);
      spot.parent.insertBefore(demo, spot.before && spot.before.parentElement === spot.parent ? spot.before : null);
      return demo;
    }
    function resolveTarget() {
      const real = step.find(ctx);
      if (real) { dropDemo(); target = real; return; }
      target = placeDemo();
    }
    function dropDemo() {
      if (!demo) return;
      const old = demo;
      demo = null;
      old.remove();
    }
    function holdSlide(on) {
      const sugg = document.querySelector('#main > .s2-sugg');
      if (!sugg) return;
      if (on && step.slide) {
        const i = step.slide();
        if (i >= 0) { sugg.dispatchEvent(new CustomEvent('spot:slide', { detail: i })); held = true; }
      }
      else if (held) { held = false; sugg.dispatchEvent(new CustomEvent('spot:slide', { detail: -1 })); }
    }

    function paint(i) {
      const s = steps[i];
      const isDemo = !!demo && target === demo;
      kicker.replaceChildren(iconNode(s.icon || 'sparkle'), word(s.kicker, isDemo));
      title.textContent = word(s.title, isDemo);
      text.textContent = word(s.text, isDemo);
      const g = word(s.go, isDemo);
      goes.replaceChildren(...(g ? [h('span', {}, 'بيوديك على'), h('b', {}, g), iconNode('arrow')] : []));
      goes.hidden = !g;
      const n = word(s.note, isDemo);
      note.replaceChildren(...(n ? [iconNode('info'), n] : []));
      note.hidden = !n;
      count.textContent = ar(i + 1) + ' من ' + ar(steps.length);
      fill.style.setProperty('width', ((i + 1) / steps.length * 100).toFixed(2) + '%');
      back.disabled = i === 0;
      back.classList.toggle('is-off', i === 0);
      const last = i === steps.length - 1;
      next.textContent = last ? (s.next || 'تمام، خلصنا') : (i === 0 && s.next) || 'التالي';
      next.classList.toggle('is-last', last);
      skip.hidden = last;
    }

    async function go(i, dir = 1) {
      if (ended) return;
      if (i >= steps.length) { finish('done'); return; }
      if (i < 0) return;
      const my = ++token;
      const first = at < 0;
      // the old step leaves: its words fade, its stand-in and its held slide go
      card.classList.add('is-out');
      ring.classList.remove('is-on');
      delete d.dataset.settled;
      if (!first && !quiet) await new Promise(r => setTimeout(r, 150));
      if (my !== token || ended) return;
      holdSlide(false);
      if (step && step !== steps[i]) dropDemo();
      at = i;
      step = steps[i];
      setSpotAt({ i, only: o.only || 0, manual: !!o.manual, back: startY }, tour.key);
      resolveTarget();
      if (!target) { go(i + dir, dir); return; }
      holdSlide(true);
      paint(i);
      if (getSelection) getSelection().removeAllRanges();
      // the slide or the stand-in settles first (a frame), then the page glides there and the light follows
      await new Promise(r => frame(() => frame(r)));
      if (my !== token || ended) return;
      const from = box;
      const y0 = scrollY, y1 = scrollFor(target) ?? y0;
      const dist = Math.abs(y1 - y0);
      const dur = quiet ? 0 : first && !from ? 420 : clamp(360 + dist * 0.28, 420, 820);
      moving = true;
      const t0 = performance.now();
      await new Promise(done => {
        const step1 = now => {
          if (my !== token || ended) { done(); return; }
          const t = dur ? clamp((now - t0) / dur, 0, 1) : 1;
          const e = ease(t);
          if (y1 !== y0) scrollTo({ top: y0 + (y1 - y0) * e, behavior: 'instant' });
          const L = layout(target.getBoundingClientRect());
          put(from ? mix(from, L, e) : L);
          if (t < 1) frame(step1);
          else done();
        };
        frame(step1);
      });
      moving = false;
      if (my !== token || ended) return;
      put(layout(target.getBoundingClientRect()));
      card.classList.remove('is-out');
      ring.classList.add('is-on');
      d.dataset.step = step.key;
      d.dataset.settled = '1';
      watch();
      next.focus({ preventScroll: true });
    }

    /* --- the page moving under it --- */

    let ro = null, mo = null, rt = 0;
    function watch() {
      if (!ro && typeof ResizeObserver === 'function') ro = new ResizeObserver(() => follow());
      if (ro) {
        ro.disconnect();
        if (target) ro.observe(target);
        const m = rootOf(tour);
        if (m) ro.observe(m);
      }
    }
    const onScroll = () => follow();
    // Ordis (assets/ordis/) flies around on his own: when he stops, the light finds him again (his step)
    const onOrdis = () => follow();
    // a tour of one screen (the account's #me) ends when the person goes to another (the back button)
    const onHash = () => { if (tour.hash) finish('away'); };
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => follow(true), 140); };
    const m0 = rootOf(tour);
    if (m0 && typeof MutationObserver === 'function') {
      mo = new MutationObserver(() => { if (!ended && !moving && target && !target.isConnected) follow(true); });
      mo.observe(m0, { childList: true, subtree: true });
    }

    /* --- the way out --- */

    async function finish(how) {
      if (ended) return;
      ended = true;
      token++;
      spotSeen(TOUR.v, tour.key);
      if (tour.onEnd) tour.onEnd(how);
      cue(how === 'done' ? 'success' : 'close');
      d.classList.add('is-leaving');
      delete d.dataset.settled;
      holdSlide(false);
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onResize);
      document.removeEventListener('ordis:moved', onOrdis);
      removeEventListener('hashchange', onHash);
      if (ro) ro.disconnect();
      if (mo) mo.disconnect();
      await new Promise(r => setTimeout(r, quiet ? 0 : 420));
      dropDemo();
      if (d.open) d.close();
      d.remove();
      html.classList.remove('spot-on');
      active = null;
      // the page as it was: opened by hand, back where it was opened; at the end of the first tour, the top
      const y = how === 'away' ? null : o.manual ? startY : how === 'done' ? 0 : null;
      if (y !== null && Math.abs(scrollY - y) > 2) scrollTo({ top: y, behavior: quiet ? 'instant' : 'smooth' });
      if (opener && opener.isConnected && opener.focus && o.manual) opener.focus({ preventScroll: true });
      resolve(how);
    }

    /* --- controls --- */

    next.addEventListener('click', () => { cue('page'); go(at + 1, 1); });
    back.addEventListener('click', () => { if (at > 0) { cue('page'); go(at - 1, -1); } });
    skip.addEventListener('click', () => finish(o.manual ? 'done' : 'skip'));
    d.addEventListener('cancel', event => { event.preventDefault(); finish(o.manual ? 'done' : 'skip'); });
    d.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); next.click(); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); back.click(); }
    });
    // a tap on the dimmed page never reaches what is under it: the card nods instead
    veil.addEventListener('click', () => {
      if (quiet || moving) return;
      card.classList.remove('is-nudge');
      void card.offsetWidth;
      card.classList.add('is-nudge');
    });
    // no scrolling or zooming the page by hand while the tour holds it (it moves the page itself)
    for (const type of ['wheel', 'touchmove']) d.addEventListener(type, event => { if (event.cancelable) event.preventDefault(); }, { passive: false });
    d.addEventListener('dblclick', event => event.preventDefault());
    d.addEventListener('selectstart', event => event.preventDefault());

    document.body.append(d);
    html.classList.add('spot-on');
    d.showModal();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize);
    document.addEventListener('ordis:moved', onOrdis);
    addEventListener('hashchange', onHash);
    cue('open', { passive: true });
    go(clamp(o.from || 0, 0, steps.length - 1), 1);
  });
}
