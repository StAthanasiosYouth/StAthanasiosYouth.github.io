// P7 — how far the film's upload has got (tools/film-upload.mjs keeps <folder>/.uploaded-<env>.json).
//   node tools/film-progress.mjs [folder] [--env=production|staging]
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const folder = args.find(a => !a.startsWith('--')) || 'D:/private_projects/khobzna-work/film-hekayet-ab/hls';
const env = (args.find(a => a.startsWith('--env=')) || '--env=production').slice(6);
let total = 0, files = 0;
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else if (/\.(m3u8|m4s|mp4)$/.test(f)) { total += s.size; files++; } } };
walk(folder);
// the two teasers go up with the film (film-upload.mjs --teasers, the P7 folder by default)
for (const t of ['teaser-720.mp4', 'teaser-480.mp4']) { const p = join(process.cwd().replace(/[/]tools$/, ''), 'docs/daily-bread/saints/p7/local', t); if (existsSync(p)) { total += statSync(p).size; files++; } }
const log = join(folder, `.uploaded-${env}.json`);
const done = existsSync(log) ? JSON.parse(readFileSync(log, 'utf8')) : {};
const sent = Object.values(done).reduce((n, x) => n + x, 0);
const pct = total ? Math.min(100, sent / total * 100) : 0;
const bar = '█'.repeat(Math.round(pct / 4)).padEnd(25, '░');
console.log(`${bar} ${pct.toFixed(1)}%  —  ${Object.keys(done).length} / ${files} files, ${(sent / 1e9).toFixed(2)} / ${(total / 1e9).toFixed(2)} GB (${env})`);
if (existsSync(log)) {
  const age = (Date.now() - statSync(log).mtimeMs) / 60000;
  console.log(`last batch saved ${age.toFixed(0)} min ago (a batch is 15 files, ~${(sent && Object.keys(done).length ? 15 * sent / Object.keys(done).length / 1e6 : 0).toFixed(0)} MB)`);
} else console.log('no batch finished yet (the first one takes a while)');
