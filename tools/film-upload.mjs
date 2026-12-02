// P7 — a film's HLS files (tools/film-encode.mjs) and its teasers into the films bucket (R2), then the film's row
// (files, bytes) in D1. The file names are the Worker's: films/<slug>/<ver>/master.m3u8, …/v360/seg_000.m4s,
// …/teaser-720.mp4 (served by worker/src/films/films.js only while FILMS = 1 and the film is published).
// Straight into R2 with `wrangler r2 bulk put` (the owner's wrangler sign-in): the admin's own upload route needs a
// panel session, which a tool in Production has no way to get. Never touches the film's status or the switches.
// Resumable: what went up is kept in <folder>/.uploaded-<env>.json (key → size); a file of the same size is not sent
// again. --dry lists what would go.
//   node tools/film-upload.mjs <slug> <hls folder> --env=staging|production [--teasers=<folder>] [--ver=v1] [--dry]
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from './lib/gs.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const a = args.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const [slug, folderArg] = args.filter(a => !a.startsWith('--'));
const env = flag('env', '');
const ver = flag('ver', 'v1');
const teasers = flag('teasers', join(ROOT, 'docs/daily-bread/saints/p7/local'));
const dry = args.includes('--dry');
if (!slug || !folderArg || !['staging', 'production'].includes(env) || !/^[a-z0-9-]+$/.test(slug) || !/^v\d+$/.test(ver)) {
  console.error('usage: node tools/film-upload.mjs <slug> <hls folder> --env=staging|production [--teasers=<folder>] [--ver=v1] [--dry]');
  process.exit(2);
}
const folder = resolve(folderArg);
const BUCKET = env === 'production' ? 'athanasios-films-prod' : 'athanasios-films-staging';
const DB = env === 'production' ? 'athanasios-prod' : 'athanasios-staging';
const WORKER = join(ROOT, 'worker');
const OK = /\.(m3u8|m4s|mp4|jpg|webp|vtt)$/;

/* 1. the files: the master list, each quality's folder, the two teasers */
const files = [];
const add = (key, file) => files.push({ key: `films/${slug}/${ver}/${key}`, file, size: statSync(file).size });
if (!existsSync(join(folder, 'master.m3u8'))) { console.error('no master.m3u8 in ' + folder); process.exit(2); }
add('master.m3u8', join(folder, 'master.m3u8'));
for (const q of readdirSync(folder).filter(d => /^v\d+$/.test(d)).sort()) {
  for (const f of readdirSync(join(folder, q)).filter(f => OK.test(f)).sort()) add(`${q}/${f}`, join(folder, q, f));
}
for (const t of ['teaser-720.mp4', 'teaser-480.mp4']) {
  if (existsSync(join(teasers, t))) add(t, join(teasers, t));
  else console.warn('no ' + t + ' in ' + teasers + ' (the page plays no teaser without it)');
}
// every quality's list names its own files: all of them must be here
for (const q of new Set(files.map(f => f.key.split('/')[3]).filter(x => /^v\d+$/.test(x || '')))) {
  const list = readFileSync(join(folder, q, 'index.m3u8'), 'utf8');
  const need = [...list.matchAll(/^(?!#)(\S+)$/gm)].map(m => m[1]).concat([...list.matchAll(/URI="([^"]+)"/g)].map(m => m[1]));
  const missing = need.filter(n => !existsSync(join(folder, q, n)));
  if (missing.length) { console.error(`${q}: missing ${missing.slice(0, 5).join(', ')}`); process.exit(1); }
}

/* 2. what went up before */
const logFile = join(folder, `.uploaded-${env}.json`);
const done = existsSync(logFile) ? JSON.parse(readFileSync(logFile, 'utf8')) : {};
const todo = files.filter(f => done[f.key] !== f.size);
const total = files.reduce((n, f) => n + f.size, 0);
console.log(`${env}: ${files.length} files, ${(total / 1e9).toFixed(2)} GB → r2://${BUCKET}/films/${slug}/${ver}/; ${todo.length} to send`);
if (dry) { for (const f of todo.slice(0, 20)) console.log('  ' + f.key + '  ' + f.size); process.exit(0); }

/* 3. in batches, each written to the log once it is in */
const run = (cmd, a) => spawnSync('npx', ['wrangler', ...a], { shell: true, encoding: 'utf8', cwd: WORKER, maxBuffer: 64 << 20 });
const BATCH = 15;   // small: wrangler's sign-in can expire inside a long call (401), and a failed batch is sent again whole
let sent = 0, bytes = 0;
const t0 = Date.now();
for (let i = 0; i < todo.length; i += BATCH) {
  const part = todo.slice(i, i + BATCH);
  const pairs = join(tmpdir(), `film-upload-${process.pid}.json`);
  writeFileSync(pairs, JSON.stringify(part.map(f => ({ key: f.key, file: f.file }))));
  let r;
  for (let attempt = 0; attempt < 4; attempt++) {
    r = run('r2', ['r2', 'bulk', 'put', BUCKET, '--filename', `"${pairs}"`, '--remote', '--concurrency', '4', '--force']);
    if (r.status === 0) break;
    console.warn(`  batch ${i / BATCH + 1}: try ${attempt + 1} failed: ${String(r.stderr || r.stdout).trim().split('\n').slice(-2).join(' ')}`);
  }
  if (r.status !== 0) { console.error('stopped; run again to resume'); process.exit(1); }
  for (const f of part) { done[f.key] = f.size; sent++; bytes += f.size; }
  writeFileSync(logFile, JSON.stringify(done));
  const s = (Date.now() - t0) / 1000;
  console.log(`  ${sent}/${todo.length} files, ${(bytes / 1e9).toFixed(2)} GB, ${(bytes / 1e6 / s).toFixed(1)} MB/s`);
}

/* 4. the film's row: how many files, how many bytes (what the admin shows; «انشر» needs files > 0) */
const n = files.length;
const sql = `UPDATE films SET files = ${n}, bytes = ${total}, updated_at = ${Date.now()}, updated_by = 'film-upload' WHERE slug = '${slug}'`;
const d1 = run('d1', ['d1', 'execute', DB, '--remote', ...(env === 'staging' ? ['--env', 'staging'] : []), '--command', `"${sql}"`]);
if (d1.status !== 0) { console.error('D1: ' + String(d1.stderr).slice(0, 400)); process.exit(1); }
console.log(`done: films.${slug} files = ${n}, bytes = ${total}. The film stays as it was (draft / published); FILMS untouched.`);
