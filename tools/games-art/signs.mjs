// The four answers' signs (assets/js/games/ui.js) as outlines for plaques.py: node tools/games-art/signs.mjs <out.json>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const p = createRequire(new URL('../package.json', import.meta.url))('puppeteer-core');
const src = readFileSync(new URL('../../assets/js/games/ui.js', import.meta.url), 'utf8');
const signs = [...src.matchAll(/\{ name: '[^']+', body: '(.+?)' \}/g)].map(m => [...m[1].matchAll(/ d="([^"]+)"/g)].map(x => x[1])[0]);
const b = await p.launch({ executablePath: ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync), headless: true });
const g = await b.newPage();
const out = await g.evaluate(ds => ds.map(d => {
  // one walk along the whole path; a jump between two samples is where the next outline starts
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); const L = e.getTotalLength(), rings = [[]], step = .5; let last = null;
  for (let s = 0; s < L; s += step) { const q = e.getPointAtLength(s); if (last && Math.hypot(q.x - last.x, q.y - last.y) > step * 2) rings.push([]); rings.at(-1).push([q.x, q.y]); last = q; }
  return rings.filter(r => r.length > 4);
}), signs);
await b.close();
writeFileSync(process.argv[2], JSON.stringify(out)); console.log(out.map(s => s.length));
