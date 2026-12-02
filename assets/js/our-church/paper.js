/*
 * «حول كنيستنا» P8 — the old prints' sounds (owner 2026-12-03: «يطلع صوت زي تقليب ورق»). Made with Web Audio from
 * noise, no files: a print lifted from the album, a page turned, a print laid back. They share the site's one
 * AudioContext (assets/js/sound.js) and its mute; nothing plays before the visitor's first tap.
 */
import { audio, soundEnabled } from '../sound.js';

let out = null, white = null;
const ctx = () => {
  if (!soundEnabled()) return null;
  const c = audio();
  if (!c) return null;
  if (!out) {
    out = c.createGain(); out.gain.value = 0.5;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    out.connect(comp).connect(c.destination);
    const n = c.sampleRate * 1.2; white = c.createBuffer(1, n, c.sampleRate);
    const d = white.getChannelData(0); let b = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = 0.82 * b + 0.18 * w; d[i] = w * 0.55 + b * 0.9; }   // a little body under the hiss: paper, not radio
  }
  return c;
};

/* one rustle of paper: noise through a band that moves, with a few quick flutters in its loudness */
function rustle(c, t, { dur = 0.22, from = 1600, to = 4200, gain = 0.5, flutters = 4, q = 0.9, low = 700 } = {}) {
  const src = c.createBufferSource(); src.buffer = white; src.playbackRate.value = 0.9 + Math.random() * 0.25;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = low;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
  bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
  const env = c.createGain(); const g = env.gain;
  g.setValueAtTime(0.0001, t);
  for (let i = 0; i < flutters; i++) {
    const at = t + (dur * i) / flutters, k = 1 - i / (flutters + 1) * 0.5;
    g.exponentialRampToValueAtTime(gain * k * (0.7 + Math.random() * 0.3), at + dur / flutters * 0.35);
    g.exponentialRampToValueAtTime(gain * k * 0.25, at + dur / flutters * 0.95);
  }
  g.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
  src.connect(hp).connect(bp).connect(env).connect(out);
  src.start(t, Math.random() * 0.6); src.stop(t + dur + 0.08);
}

/* the soft knock of a print laid on paper */
function settle(c, t, gain = 0.35) {
  const src = c.createBufferSource(); src.buffer = white;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + 0.006); env.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  src.connect(lp).connect(env).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + 0.1);
}

export const paper = {
  // a print lifted from the album and brought close
  lift() { const c = ctx(); if (!c) return; const t = c.currentTime; rustle(c, t, { dur: 0.16, from: 900, to: 2600, gain: 0.32, flutters: 2 }); rustle(c, t + 0.1, { dur: 0.3, from: 2200, to: 5200, gain: 0.42, flutters: 5 }); },
  // a page turned (next / previous, or another group of the album)
  turn() { const c = ctx(); if (!c) return; const t = c.currentTime; rustle(c, t, { dur: 0.09, from: 3000, to: 1800, gain: 0.35, flutters: 2, q: 1.4 }); rustle(c, t + 0.06, { dur: 0.26, from: 1400, to: 4800, gain: 0.5, flutters: 6 }); settle(c, t + 0.3, 0.22); },
  // the print laid back in its place
  lay() { const c = ctx(); if (!c) return; const t = c.currentTime; rustle(c, t, { dur: 0.24, from: 4200, to: 1300, gain: 0.36, flutters: 4 }); settle(c, t + 0.28, 0.34); },
  // a light touch (the album's tabs)
  flick() { const c = ctx(); if (!c) return; const t = c.currentTime; rustle(c, t, { dur: 0.14, from: 2400, to: 5000, gain: 0.3, flutters: 3, q: 1.2 }); }
};
