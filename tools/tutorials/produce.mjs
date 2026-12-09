// Stage 03 — make the admin tutorial films: capture (the real panel, demo data) → render (frames, music, sounds) → the files.
//
//   cd tools
//   node --experimental-sqlite --no-warnings tutorials/produce.mjs                     every film, computer + phone
//   node --experimental-sqlite --no-warnings tutorials/produce.mjs news-write welcome  only these
//   … --dev d | --dev m        one device          … --capture  only the takes     … --render  only render existing takes
//   … --still 3,7.5,12         a few frames as PNG (checking a take by eye), nothing encoded
//   … --jobs 3                 renders at once (default 3)
//
// Big files stay OUT of git: takes (the real pictures + take.json) and the films go to TUT_OUT
// (default D:\private_projects\athanasios-tutorials). The catalog the Worker serves is written by tutorials/publish.mjs.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { CATALOG } from './catalog.mjs';

export const OUT = process.env.TUT_OUT || 'D:/private_projects/athanasios-tutorials';
const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const ids = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && ['dev', 'still', 'jobs'].includes(args[i - 1].slice(2))));
const devs = opt('dev') ? [opt('dev')] : ['d', 'm'];
const list = (ids.length ? ids.map(id => { const v = CATALOG.find(x => x.id === id); if (!v) throw new Error('no video ' + id); return v; }) : CATALOG);

async function capture(video, dev) {
  const { openStudio } = await import('./world.mjs');
  const { Director } = await import('./director.mjs');
  const { makeAssets } = await import('./make-assets.mjs');
  await makeAssets();
  const mod = await import(pathToFileURL(fileURLToPath(new URL(`./scenes/${video.id}.mjs`, import.meta.url))).href);
  const studio = await openStudio({ port: 4630 + Math.floor(Math.random() * 300) });
  const dir = join(OUT, 'takes', `${video.id}-${dev}`);
  const s = new Director(studio, dev, dir);
  const t0 = Date.now();
  try {
    if (mod.before) await mod.before(studio, dev);
    await s.init();
    await mod.scene(s, studio);
    s.save({ id: video.id, labels: mod.labels });
    if (studio.errors.length) console.log(`  ! page errors ${video.id}/${dev}:`, studio.errors.slice(0, 5));
    console.log(`captured ${video.id}/${dev}: ${Object.keys(s.shots).length} pictures, ${s.beats.length} beats, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  finally { await studio.close(); }
}

/* each capture in its own process: a fresh demo world, nothing left from the film before */
function captureProc(video, dev) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--experimental-sqlite', '--no-warnings', fileURLToPath(import.meta.url), '--one-capture', video.id, '--dev', dev], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', d => String(d).split('\n').filter(l => l && !l.startsWith('{"t"')).forEach(l => console.log(l)));
    p.on('close', code => code === 0 ? resolve() : reject(new Error(`capture ${video.id}/${dev} failed (${code})`)));
  });
}

async function renderOne(video, dev, browser) {
  const { renderTake } = await import('./render.mjs');
  const dir = join(OUT, 'takes', `${video.id}-${dev}`);
  mkdirSync(join(OUT, 'films'), { recursive: true });
  const base = join(OUT, 'films', `${video.id}-${dev}`);
  const seed = [...video.id].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  const r = await renderTake(dir, base, { browser, seed, mood: video.id === 'welcome' ? 'welcome' : 'calm', log: console.log });
  const hash = createHash('sha256').update(readFileSync(r.mp4)).digest('hex').slice(0, 12);
  console.log(`rendered ${video.id}/${dev}: ${r.duration}s, ${(r.bytes / 1048576).toFixed(2)} MB, ${(r.ms / 1000).toFixed(0)} s`);
  return { duration: r.duration, bytes: r.bytes, hash, posterBytes: readFileSync(r.poster).length };
}

async function main() {
  if (flag('one-capture')) {
    const id = args[args.indexOf('--one-capture') + 1];
    await capture(CATALOG.find(v => v.id === id), opt('dev'));
    return;
  }
  mkdirSync(OUT, { recursive: true });
  const jobs = Number(opt('jobs') || 3);
  const work = list.flatMap(v => devs.filter(d => !v.devices || v.devices.includes(d)).map(d => ({ v, d })));
  if (!flag('render') && !opt('still')) {
    // captures: two at a time (each its own Chrome and demo world)
    const queue = [...work];
    const failures = [];
    await Promise.all([0, 1].map(async () => {
      while (queue.length) { const w = queue.shift(); await captureProc(w.v, w.d).catch(e => { failures.push(e.message); console.log('  ✗ ' + e.message); }); }
    }));
    if (failures.length) { console.log('capture failures:', failures); process.exitCode = 1; }
  }
  if (opt('still')) {
    const { stillOf } = await import('./render.mjs');
    const times = opt('still').split(',').map(Number);
    for (const w of work) {
      mkdirSync(join(OUT, 'stills'), { recursive: true });
      const info = await stillOf(join(OUT, 'takes', `${w.v.id}-${w.d}`), times, join(OUT, 'stills', `${w.v.id}-${w.d}.png`));
      console.log(`stills ${w.v.id}/${w.d}: duration ${info.duration.toFixed(1)} s`);
    }
    return;
  }
  if (flag('capture')) return;
  const { openRenderer } = await import('./render.mjs');
  const manifestPath = join(OUT, 'films', 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const queue = work.filter(w => existsSync(join(OUT, 'takes', `${w.v.id}-${w.d}`, 'take.json')));
  const browsers = await Promise.all(Array.from({ length: Math.min(jobs, queue.length || 1) }, () => openRenderer()));
  try {
    await Promise.all(browsers.map(async b => {
      while (queue.length) {
        const w = queue.shift();
        try {
          const r = await renderOne(w.v, w.d, b);
          manifest[w.v.id] = { ...(manifest[w.v.id] || {}), [w.d]: r };
          writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
        }
        catch (e) { console.log(`  ✗ render ${w.v.id}/${w.d}: ${e.message}`); process.exitCode = 1; }
      }
    }));
  }
  finally { await Promise.all(browsers.map(b => b.close())); }
}

await main();
