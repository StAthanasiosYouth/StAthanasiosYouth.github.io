// Stage 03 — a take (director.mjs) → the finished film: every frame drawn by film/film.js in Chrome, encoded by FFmpeg
// (H.264 High, yuv420p, faststart: plays everywhere — Chrome, Safari/iPhone, Android, the installed PWA), the music and the
// sounds mixed by audio.mjs and normalised to one loudness (−18 LUFS, peaks under −1.5 dBTP) for every film. And a light poster.
//
//   import { renderTake } from './render.mjs'
//   await renderTake(takeDir, outBase, { seed, mood, posterAt })  → { mp4, poster, duration, bytes }
import { readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { ROOT } from '../lib/gs.mjs';
import { mixFilm, writeWav } from './audio.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const sharp = require('sharp');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const FILM = pathToFileURL(fileURLToPath(new URL('./film/film.html', import.meta.url))).href;
const LOGO = pathToFileURL(join(ROOT, 'assets/img/intro/logo-848.webp')).href;

// the encoding: one setting for all the films (docs/stage03/STAGE03.md «الجودة والحجم»)
export const ENCODE = { crf: { d: 25, m: 25 }, preset: 'slow', audio: '112k', fps: 30 };

function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => code === 0 ? resolve() : reject(new Error('ffmpeg ' + code + ': ' + err.slice(-800))));
    if (input) input(p.stdin);
  });
}

export async function openRenderer() {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files', '--font-render-hinting=none', '--force-color-profile=srgb', '--hide-scrollbars'] });
  return browser;
}

export async function renderTake(takeDir, outBase, { browser, seed = 1, mood = 'calm', posterAt = null, log = () => {}, maxSeconds = null } = {}) {
  const take = JSON.parse(readFileSync(join(takeDir, 'take.json'), 'utf8'));
  const own = !browser;
  browser = browser || await openRenderer();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: take.W, height: take.H, deviceScaleFactor: 1 });
    await page.goto(FILM, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const shots = Object.fromEntries(Object.entries(take.shots).map(([k, f]) => [k, pathToFileURL(join(takeDir, f)).href]));
    const info = await page.evaluate(t => window.load(t), { ...take, shots, logo: LOGO });
    const duration = maxSeconds ? Math.min(info.duration, maxSeconds) : info.duration;
    const fps = ENCODE.fps;
    const frames = Math.ceil(duration * fps);
    const silent = outBase + '.video.mp4';
    const crf = ENCODE.crf[take.dev];
    const t0 = Date.now();
    await ffmpeg(['-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', ENCODE.preset, '-crf', String(crf), '-profile:v', 'high', '-level', '4.1', '-pix_fmt', 'yuv420p',
      '-x264-params', 'keyint=60:min-keyint=30:aq-mode=3', '-movflags', '+faststart', silent], async stdin => {
      for (let f = 0; f < frames; f++) {
        await page.evaluate(t => window.renderAt(t), f / fps);
        const jpg = await page.screenshot({ type: 'jpeg', quality: 93, optimizeForSpeed: true });
        if (!stdin.write(jpg)) await new Promise(r => stdin.once('drain', r));
        if (f % 150 === 0) log(`  ${take.id}/${take.dev} frame ${f}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      }
      stdin.end();
    });
    // the poster: a calm frame (the first explained screen, by default)
    const pt = posterAt != null ? posterAt : Math.min(duration - 1, firstSayAfterTitle(take, info) ?? 4.2);
    await page.evaluate(t => window.renderAt(t), pt);
    const png = await page.screenshot({ type: 'png' });
    const poster = outBase + '.webp';
    await sharp(png).resize(take.dev === 'd' ? 640 : 360).webp({ quality: 72 }).toFile(poster);
    // the sound
    const wav = outBase + '.wav';
    writeWav(wav, mixFilm({ duration, sounds: info.sounds, seed, mood }));
    const mp4 = outBase + '.mp4';
    await ffmpeg(['-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
      '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', ENCODE.audio, '-movflags', '+faststart', '-shortest', mp4]);
    rmSync(silent, { force: true });
    rmSync(wav, { force: true });
    const bytes = statSync(mp4).size;
    return { mp4, poster, duration: Math.round(duration * 10) / 10, bytes, frames, ms: Date.now() - t0 };
  }
  finally {
    await page.close().catch(() => {});
    if (own) await browser.close();
  }
}

function firstSayAfterTitle(take, info) {
  // roughly: after the title card (≈ 4.3 s) plus a moment
  return take.beats.some(b => b.t === 'title') ? 5.6 : 1.5;
}

/* one frame as a PNG (for checking a take by eye) */
export async function stillOf(takeDir, t, out) {
  const take = JSON.parse(readFileSync(join(takeDir, 'take.json'), 'utf8'));
  const browser = await openRenderer();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: take.W, height: take.H, deviceScaleFactor: 1 });
    await page.goto(FILM, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const shots = Object.fromEntries(Object.entries(take.shots).map(([k, f]) => [k, pathToFileURL(join(takeDir, f)).href]));
    const info = await page.evaluate(tk => window.load(tk), { ...take, shots, logo: LOGO });
    for (const [i, time] of (Array.isArray(t) ? t : [t]).entries()) {
      await page.evaluate(x => window.renderAt(x), time);
      await page.screenshot({ path: Array.isArray(t) ? out.replace('.png', `-${i}.png`) : out });
    }
    return info;
  }
  finally { await browser.close(); }
}
