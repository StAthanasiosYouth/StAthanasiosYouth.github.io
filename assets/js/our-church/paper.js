/*
 * «حول كنيستنا» P8 — the old prints' two sounds, the owner's own recordings (2026-12-03, Downloads\1.mp3 and 2.mp3,
 * copied to assets/media/our-church/sfx/): 2 «رايحة» (a photo opened, or the right button), 1 «راجعة» (a photo closed,
 * or the left button). They share the site's one AudioContext (assets/js/sound.js) and its mute; nothing plays
 * before the visitor's first tap. The files are fetched once, when the page is idle.
 */
import { audio, soundEnabled } from '../sound.js';
import { L } from './data.js';

const FILES = { 1: L('sfx/paper-1.mp3'), 2: L('sfx/paper-2.mp3') };
const raw = {}, buf = {};
let out = null;
const load = () => { for (const k in FILES) raw[k] ||= fetch(FILES[k]).then(r => r.arrayBuffer()).catch(() => null); };
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(load);

async function play(k) {
  if (!soundEnabled()) return;
  const c = audio(); if (!c) return;
  load();
  if (!out) { out = c.createGain(); out.gain.value = 0.8; out.connect(c.destination); }
  if (!buf[k]) { const a = await raw[k]; if (!a) return; buf[k] = await c.decodeAudioData(a.slice(0)).catch(() => null); if (!buf[k]) return; }
  const s = c.createBufferSource(); s.buffer = buf[k]; s.connect(out); s.start();
}

export const paper = { go: () => play(2), back: () => play(1) };
