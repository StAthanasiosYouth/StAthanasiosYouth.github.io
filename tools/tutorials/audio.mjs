// Stage 03 — the tutorials' music and sound effects, made here by code (no recording, no sample, no third-party asset):
// an original calm piece (warm pad, soft electric-piano arpeggio, round bass, a whisper of shaker) and the small sounds of the
// films (click, tap, swoosh, chime…). Every film gets the same musical identity; a seed varies the arpeggio a little.
// Licence: original work of the project (docs/stage03/AUDIO-SOURCES.md). No voice, no singing, ever.
//
//   mixFilm({ duration, sounds, seed, mood }) → Float32Array[2]  (44.1 kHz stereo, before loudness normalisation)
//   writeWav(path, [L, R])
import { writeFileSync } from 'node:fs';

export const RATE = 44100;
const TAU = Math.PI * 2;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* ---------- the music ---------- */
// D major, 80 bpm, a four-bar loop: Dmaj9 – Bm7 – Gmaj7 – A6sus (warm, open, never sad)
const BPM = 80;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const CHORDS = [
  { root: 38, pad: [50, 57, 61, 64, 66], arp: [62, 66, 69, 73, 76, 73, 69, 66] },
  { root: 35, pad: [47, 54, 57, 62, 66], arp: [59, 62, 66, 69, 74, 69, 66, 62] },
  { root: 31, pad: [43, 50, 54, 59, 62], arp: [55, 59, 62, 66, 71, 66, 62, 59] },
  { root: 33, pad: [45, 52, 57, 59, 64], arp: [57, 61, 64, 69, 71, 69, 64, 61] }
];

function addPad(L, R, t0, dur, notes, gain) {
  const n0 = Math.floor(t0 * RATE), n1 = Math.min(L.length, Math.floor((t0 + dur + 1.6) * RATE));
  const att = 0.9, rel = 1.6;
  notes.forEach((m, i) => {
    const f = mtof(m);
    const det = [0.997, 1.0, 1.0035];
    const pan = 0.5 + (i - 2) * 0.12;
    for (let k = n0; k < n1; k++) {
      const t = (k - n0) / RATE;
      let env = t < att ? t / att : 1;
      if (t > dur) env *= Math.max(0, 1 - (t - dur) / rel);
      if (env <= 0) continue;
      let v = 0;
      for (const d of det) {
        const ph = TAU * f * d * t;
        // a soft saw: few harmonics, falling fast (warm, not buzzy)
        v += Math.sin(ph) + 0.32 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph) + 0.05 * Math.sin(4 * ph);
      }
      v *= env * gain / det.length;
      // slow breathing
      v *= 0.85 + 0.15 * Math.sin(TAU * 0.11 * (k / RATE) + i);
      L[k] += v * (1 - pan); R[k] += v * pan;
    }
  });
}

function addKeys(L, R, t0, m, gain, pan, len = 1.3) {
  const f = mtof(m);
  const n0 = Math.floor(t0 * RATE), n1 = Math.min(L.length, n0 + Math.floor(len * RATE));
  for (let k = n0; k < n1; k++) {
    const t = (k - n0) / RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 3.1);
    const ph = TAU * f * t;
    // an electric-piano-like tone: a sine, its bell partial fading faster, a little tine
    const v = (Math.sin(ph + 0.6 * Math.sin(2 * ph) * Math.exp(-t * 7)) + 0.18 * Math.sin(4 * ph) * Math.exp(-t * 9)) * env * gain;
    L[k] += v * (1 - pan); R[k] += v * pan;
  }
}

function addBass(L, R, t0, m, gain, len) {
  const f = mtof(m);
  const n0 = Math.floor(t0 * RATE), n1 = Math.min(L.length, n0 + Math.floor((len + 0.3) * RATE));
  for (let k = n0; k < n1; k++) {
    const t = (k - n0) / RATE;
    let env = Math.min(1, t / 0.02);
    if (t > len) env *= Math.max(0, 1 - (t - len) / 0.3);
    env *= 0.7 + 0.3 * Math.exp(-t * 2);
    const v = (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * 2 * f * t)) * env * gain;
    L[k] += v; R[k] += v;
  }
}

function addShaker(L, R, t0, gain, pan, rand) {
  const n0 = Math.floor(t0 * RATE), n1 = Math.min(L.length, n0 + Math.floor(0.09 * RATE));
  let hp = 0, prev = 0;
  for (let k = n0; k < n1; k++) {
    const t = (k - n0) / RATE;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 45);
    const x = rand() * 2 - 1;
    hp = 0.86 * (hp + x - prev); prev = x;
    const v = hp * env * gain;
    L[k] += v * (1 - pan); R[k] += v * pan;
  }
}

/* Schroeder reverb, per channel */
function reverb(x, mix, seedOff) {
  const combs = [1557, 1617, 1491, 1422].map(n => n + seedOff);
  const aps = [225, 556].map(n => n + Math.floor(seedOff / 2));
  const out = new Float32Array(x.length);
  const bufs = combs.map(n => ({ b: new Float32Array(n), i: 0, f: 0 }));
  for (let k = 0; k < x.length; k++) {
    let s = 0;
    for (const c of bufs) {
      const y = c.b[c.i];
      c.f = y * 0.8 + c.f * 0.2;
      c.b[c.i] = x[k] + c.f * 0.84;
      c.i = (c.i + 1) % c.b.length;
      s += y;
    }
    out[k] = s / bufs.length;
  }
  for (const n of aps) {
    const b = new Float32Array(n);
    let i = 0;
    for (let k = 0; k < out.length; k++) {
      const y = b[i];
      const v = out[k] + y * -0.5;
      b[i] = v;
      out[k] = y + v * 0.5;
      i = (i + 1) % n;
    }
  }
  const r = new Float32Array(x.length);
  for (let k = 0; k < x.length; k++) r[k] = x[k] * (1 - mix) + out[k] * mix * 1.4;
  return r;
}

function lowpass(x, cut) {
  const a = Math.exp(-TAU * cut / RATE);
  let y = 0;
  for (let k = 0; k < x.length; k++) { y = (1 - a) * x[k] + a * y; x[k] = y; }
}

export function music(duration, { seed = 1, mood = 'calm' } = {}) {
  const n = Math.ceil((duration + 2) * RATE);
  const L = new Float32Array(n), R = new Float32Array(n);
  const rand = rng(seed * 7919 + 17);
  const bars = Math.ceil(duration / BAR) + 1;
  // the arpeggio's rhythm: eighths with a few rests chosen per film (always the same family)
  const pattern = [1, 0, 1, 1, 0, 1, 1, rand() < 0.5 ? 1 : 0];
  for (let b = 0; b < bars; b++) {
    const c = CHORDS[b % 4];
    const t0 = b * BAR;
    addPad(L, R, t0, BAR, c.pad, 0.028);
    addBass(L, R, t0, c.root, 0.09, BEAT * 1.6);
    addBass(L, R, t0 + BEAT * 2.5, c.root + (b % 2 ? 7 : 12), 0.05, BEAT * 1.2);
    // the first bar lets the pad breathe alone
    if (b > 0) for (let i = 0; i < 8; i++) {
      if (!pattern[i]) continue;
      const m = c.arp[(i + b) % 8] + (mood === 'welcome' && i % 4 === 0 ? 12 : 0);
      addKeys(L, R, t0 + i * BEAT / 2 + (rand() - 0.5) * 0.008, m, 0.045 * (i % 2 ? 0.75 : 1), i % 2 ? 0.35 : 0.65);
    }
    if (b > 1) for (let i = 0; i < 8; i++) if (i % 2) addShaker(L, R, t0 + i * BEAT / 2, 0.035, 0.7, rand);
  }
  lowpass(L, 5200); lowpass(R, 5200);
  return [reverb(L, 0.32, 0), reverb(R, 0.32, 23)];
}

/* ---------- the sound effects ---------- */
function burst(L, R, t0, len, fn, gain = 1, pan = 0.5) {
  const n0 = Math.max(0, Math.floor(t0 * RATE)), n1 = Math.min(L.length, n0 + Math.floor(len * RATE));
  for (let k = n0; k < n1; k++) {
    const v = fn((k - n0) / RATE) * gain;
    L[k] += v * (1 - pan) * 2 * 0.5; R[k] += v * pan * 2 * 0.5;
  }
}
function noiseBand(rand, center) {
  // a resonant band-pass on white noise (state-variable filter)
  let low = 0, band = 0;
  return (t, c) => {
    const f = 2 * Math.sin(Math.PI * Math.min(0.45, (c || center) / RATE));
    const x = rand() * 2 - 1;
    low += f * band; const high = x - low - 0.6 * band; band += f * high;
    return band;
  };
}

export const SFX = {
  click(L, R, t, g, rand) {
    const nb = noiseBand(rand, 3800);
    burst(L, R, t, 0.05, x => (Math.sin(TAU * 1750 * x) * Math.exp(-x * 120) * 0.7 + nb(x) * Math.exp(-x * 220) * 0.9), 0.30 * g);
  },
  tap(L, R, t, g, rand) {
    const nb = noiseBand(rand, 1400);
    burst(L, R, t, 0.12, x => (Math.sin(TAU * (560 - 1500 * x) * x) * Math.exp(-x * 40) + nb(x) * Math.exp(-x * 90) * 0.4), 0.30 * g);
  },
  pop(L, R, t, g) {
    burst(L, R, t, 0.12, x => Math.sin(TAU * (720 + 2400 * x) * x) * Math.min(1, x / 0.006) * Math.exp(-x * 34), 0.08 * g);
  },
  chime(L, R, t, g) {
    [[1318.5, 0], [1975.5, 0.09]].forEach(([f, d]) => burst(L, R, t + d, 1.4, x => (Math.sin(TAU * f * x) + 0.3 * Math.sin(TAU * f * 2.76 * x) * Math.exp(-x * 6)) * Math.min(1, x / 0.003) * Math.exp(-x * 3.2), 0.085 * g, d ? 0.62 : 0.4));
  },
  whoosh(L, R, t, g, rand) {
    const nb = noiseBand(rand, 600);
    const len = 0.62;
    burst(L, R, t, len, x => { const p = x / len; return nb(x, 350 + 2600 * p * p) * Math.sin(Math.PI * p) ** 2; }, 0.22 * g, 0.35);
  },
  swoosh(L, R, t, g, rand) {
    const nb = noiseBand(rand, 900);
    const len = 0.36;
    burst(L, R, t, len, x => { const p = x / len; return nb(x, 700 + 1700 * p) * Math.sin(Math.PI * p) ** 2; }, 0.16 * g, 0.6);
  },
  type(L, R, t, g, rand) {
    let x = 0;
    const len = Math.max(0.4, g * 1.0);
    while (x < len) {
      const at = t + x, nb = noiseBand(rand, 2600 + rand() * 1400);
      burst(L, R, at, 0.03, y => nb(y) * Math.exp(-y * 260) + Math.sin(TAU * 2100 * y) * Math.exp(-y * 300) * 0.3, 0.12, 0.4 + rand() * 0.2);
      x += 0.05 + rand() * 0.05;
    }
  },
  scroll(L, R, t, g, rand) {
    for (let i = 0; i < 6; i++) {
      const nb = noiseBand(rand, 2000);
      burst(L, R, t + i * 0.07, 0.025, y => nb(y) * Math.exp(-y * 300), 0.09 * g);
    }
  },
  intro(L, R, t, g, rand) {
    [74, 78, 81, 86].forEach((m, i) => burst(L, R, t + 0.1 + i * 0.11, 2.2, x => (Math.sin(TAU * mtof(m) * x) + 0.25 * Math.sin(TAU * mtof(m) * 3.01 * x) * Math.exp(-x * 4)) * Math.min(1, x / 0.004) * Math.exp(-x * 2.2), 0.06 * g, 0.3 + i * 0.13));
    const nb = noiseBand(rand, 3000);
    burst(L, R, t, 1.4, x => nb(x, 2000 + 3000 * x) * Math.sin(Math.PI * x / 1.4) ** 2, 0.07 * g);
  },
  end(L, R, t, g) {
    [62, 69, 74, 78].forEach((m, i) => burst(L, R, t + i * 0.06, 2.6, x => Math.sin(TAU * mtof(m) * x) * Math.min(1, x / 0.005) * Math.exp(-x * 1.7), 0.055 * g, 0.35 + i * 0.1));
  }
};

export function mixFilm({ duration, sounds, seed = 1, mood = 'calm' }) {
  const [mL, mR] = music(duration, { seed, mood });
  const n = Math.ceil(duration * RATE);
  const L = new Float32Array(n), R = new Float32Array(n);
  const sL = new Float32Array(n), sR = new Float32Array(n);
  const rand = rng(seed * 31 + 5);
  for (const s of sounds) if (SFX[s.kind] && s.t < duration) SFX[s.kind](sL, sR, s.t, s.gain, rand);
  const fadeIn = 1.0, fadeOut = 2.2;
  for (let k = 0; k < n; k++) {
    const t = k / RATE;
    let mg = 0.9;
    if (t < fadeIn) mg *= t / fadeIn;
    if (t > duration - fadeOut) mg *= Math.max(0, (duration - t) / fadeOut);
    L[k] = mL[k] * mg + sL[k];
    R[k] = mR[k] * mg + sR[k];
    // the very end: silence, no click
    const tail = Math.min(1, (duration - t) / 0.05);
    L[k] *= tail; R[k] *= tail;
  }
  return [L, R];
}

export function writeWav(path, [L, R]) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  let peak = 0;
  for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
  const norm = peak > 0.95 ? 0.95 / peak : 1;
  for (let k = 0; k < n; k++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[k] * norm)) * 32767), 44 + k * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[k] * norm)) * 32767), 46 + k * 4);
  }
  writeFileSync(path, buf);
}
