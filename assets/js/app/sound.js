/*
 * The sound of the app's page: one piece of music in three layers that come in as the visitor goes on, and the app's own
 * effects on what moves. Files: tools/app-page-sound.mjs.
 *
 * It is on by itself: it starts with the page wherever the browser lets it (someone who came from a page of the site, or
 * who often plays sound here). Elsewhere a browser holds all sound until the first tap, click or key (a scroll is not
 * one), so everything is made ready and that first touch, anywhere, starts it at once. The choice is the site's own
 * (athanasios.sound), and off stays off.
 */

import { LOOP, SFX } from './sfx.js';

const KEY = 'athanasios.sound', DIR = '../assets/media/app/', LAYERS = ['calm', 'drive', 'lift'];
const read = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

let on = read(), ctx = null, out, music, fx, gains = [], effects = null, beds = null, next = 0, want = [1, 0, 0], loading = false;
const last = {}, FIRST = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

const get = async name => ctx.decodeAudioData(await (await fetch(`${DIR}${name}.m4a`)).arrayBuffer());

async function load() {
  if (loading) return;
  loading = true;
  try {
    effects = await get('sfx');
    beds = await Promise.all(LAYERS.map(n => get(`music-${n}`)));
    next = ctx.currentTime + .1;
    round();
    setInterval(round, 4000);
  } catch { loading = false; }
}

// each round starts exactly LOOP seconds after the one before, over its ringing tail
function round() {
  while (beds && ctx.state === 'running' && next < ctx.currentTime + 9) {
    const at = Math.max(next, ctx.currentTime);
    beds.forEach((b, i) => { const n = ctx.createBufferSource(); n.buffer = b; n.connect(gains[i]); n.start(at); });
    next = at + LOOP;
  }
}

function open() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    out = ctx.createDynamicsCompressor(); out.threshold.value = -8; out.ratio.value = 6; out.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0; music.connect(out);
    fx = ctx.createGain(); fx.gain.value = .75; fx.connect(out);
    gains = LAYERS.map((_, i) => { const g = ctx.createGain(); g.gain.value = want[i]; g.connect(music); return g; });
  }
  load();
  ctx.resume().then(() => { if (!on) return; round(); music.gain.setTargetAtTime(.8, ctx.currentTime, 1.200); shown(); }).catch(() => {});
}

export const awake = () => !!ctx && ctx.state === 'running' && on;

/* how much of each layer: calm, drive, lift */
export function layers(...v) {
  if (v.every((x, i) => Math.abs(x - want[i]) < .02)) return;
  want = v;
  if (ctx) v.forEach((x, i) => gains[i].gain.setTargetAtTime(x, ctx.currentTime, .700));
}

export function play(name, { vol = 1, pan = 0, rate = 1, gap = 90 } = {}) {
  if (!awake() || !effects) return;
  const now = performance.now();
  if (now - (last[name] || -1e9) < gap) return;
  last[name] = now;
  const n = ctx.createBufferSource(), g = ctx.createGain(), [at, dur] = SFX[name];
  n.buffer = effects; n.playbackRate.value = rate; g.gain.value = vol;
  n.connect(g);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(fx); } else g.connect(fx);
  n.start(ctx.currentTime, at, dur + .05);
}

/* the music steps back for a moment, so that a big sound has the room */
export function hush(to = .3, sec = 1.200) {
  if (!awake()) return;
  const g = music.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .12); g.setTargetAtTime(.8, t + sec, .800);
}

let button;
function shown() {
  if (!button) return;
  const live = awake();
  button.classList.toggle('on', live); button.setAttribute('aria-pressed', live);
  button.querySelector('span').textContent = live ? 'الصوت شغال' : 'شغّل الصوت';
}

export function sound(el) {
  button = el;
  button.hidden = !(window.AudioContext || window.webkitAudioContext);
  const wake = e => { if (on && !awake() && !button.contains(e.target)) open(); if (awake()) for (const k of FIRST) removeEventListener(k, wake, true); };
  for (const k of FIRST) addEventListener(k, wake, true);
  if (on) { if (document.readyState === 'complete') open(); else addEventListener('load', open, { once: true }); }
  button.addEventListener('click', () => {
    on = !awake();
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* this visit's choice */ }
    if (on) { open(); return; }
    music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(0, ctx.currentTime, .150);
    shown();
    setTimeout(() => { if (!on) ctx.suspend(); }, 700);
  });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume().then(round); });
  shown();
}
