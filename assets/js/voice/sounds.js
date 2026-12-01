/**
 * «صوتك يهمنا»: the old app's own sounds (your-voice-matters: playCardSound, playOptionSound,
 * playRemoveSound, playSubmitSound, playSuccessSound, playGentleSound, playIntroSound), played through
 * the site's one AudioContext and its 🔊/🔇 switch (assets/js/sound.js). Soft sine / triangle tones:
 * each card has its own two notes up when chosen, down when let go.
 */

import { audio, soundEnabled } from '../sound.js';

function tone(ctx, frequency, delay, duration, volume, type = 'sine') {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

/* passive: not caused by a tap (needs a context already running) */
function run(notes, { passive = false } = {}) {
  if (!soundEnabled() || document.hidden) return;
  try {
    const ctx = audio();
    if (!ctx || (passive && ctx.state !== 'running')) return;
    notes.forEach(n => tone(ctx, ...n));
  } catch { /* never break the page */ }
}

const CARD = {
  suggestion: [670, 'sine'], complaint: [500, 'triangle'], contact: [610, 'sine'], followup: [560, 'triangle'],
  prayer: [720, 'sine'], positive: [810, 'sine'], participate: [635, 'triangle']
};

export const sounds = {
  intro: () => run([[392, 0, 0.38, 0.042], [523.25, 0.12, 0.46, 0.035], [659.25, 0.25, 0.58, 0.028]], { passive: true }),
  card(type, chosen) {
    const [base, wave] = CARD[type] || [620, 'sine'];
    run(chosen
      ? [[base, 0, 0.11, 0.04, wave], [base * 1.24, 0.047, 0.15, 0.03]]
      : [[base * 0.82, 0, 0.1, 0.03, 'triangle'], [base * 0.68, 0.035, 0.12, 0.02]]);
  },
  option: () => run([[760, 0, 0.065, 0.028], [940, 0.026, 0.075, 0.018]]),
  remove: () => run([[500, 0, 0.1, 0.032, 'triangle'], [370, 0.045, 0.12, 0.024, 'triangle']]),
  submit: () => run([[520, 0, 0.13, 0.04], [660, 0.07, 0.17, 0.035], [830, 0.15, 0.23, 0.03]]),
  joy: () => run([[523.25, 0, 0.16, 0.038], [659.25, 0.1, 0.2, 0.035], [783.99, 0.22, 0.3, 0.031], [1046.5, 0.36, 0.38, 0.023]]),
  gentle: () => run([[293.66, 0, 1.4, 0.03], [440, 0.25, 1.6, 0.022], [587.33, 0.55, 1.8, 0.014]]),
  nope: () => run([[330, 0, 0.16, 0.03, 'triangle'], [262, 0.06, 0.18, 0.022, 'triangle']])
};
