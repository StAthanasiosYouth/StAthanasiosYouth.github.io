// Each look as the wall shows it, and each frame with words in it, small, for choosing between them:
// assets/img/games/<look>/thumb.webp and frames/<frame>/thumb.webp, from the real page code.
//   cd tools && node games-art/thumbs.mjs [look or frame …]
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { ROOT } from '../lib/gs.mjs';
import { FRAMES, LOOKS } from '../../worker/src/games/looks.js';

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.webp': 'image/webp' };
const PAGE = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="/assets/css/games.css"><style>.gm-sample { --u: .435vw !important; top: 15vh !important; right: 2.5vw !important; width: 70vw !important; }.gm-hand { position: absolute; left: 3vw; top: 9vh; width: 21.5vw; height: 82vh; padding: 26vh 1.3vw 0; border: .7vw solid #14121f; border-radius: 3.4vw; background: linear-gradient(#2a1f5c, #120c2e); box-shadow: 0 2vh 5vh #0009; box-sizing: border-box; } .gm-hand .qz-signs { gap: 1.2vw; }</style><body class="gm-body gm-body--screen"><script type="module">
import { world } from '/assets/js/games/world.js';
const [id, frame] = location.hash.slice(1).split('.'), w = world({ look: id, frame, moving: !frame, tower: !frame }); w.dawn(.3);
if (frame) {
  const { default: quiz } = await import('/assets/js/games/kinds/quiz.js'), v = { players: 1, timer: null, game: { step: 'ask', at: 0, of: 1, text: 'شكل السؤال', choices: ['الأول', 'التاني', 'التالت', 'الرابع'], pic: null, total: 1, answered: 0, board: [] } };
  const s = quiz.screen(v, { dawn() {}, fleet() {}, light() {} }).nodes[0]; s.className += ' gm-sample'; document.body.append(s); s.querySelector('.qz-ask__at').textContent = ''; document.body.insertAdjacentHTML('beforeend', '<div class="gm-hand"><div class="qz-signs">' + [0, 1, 2, 3].map(i => '<div class="qz-sign qz-sign--' + i + '"></div>').join('') + '</div></div>');
} else w.fleet([.95, .72, .5, .3, .1].map((at, i) => ({ id: i + 1, n: i + 1, name: '', at, row: i % 2 })));
</script>`;
const site = createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (path === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  try { const b = await readFile(join(ROOT, path)); r.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
}).listen(0);
const asked = process.argv.slice(2), all = [...LOOKS.map(id => [id, id, '']), ...FRAMES.map(id => ['frames/' + id, 'manara', '.' + id])].filter(([dir]) => !asked.length || asked.includes(dir.split('/').pop()));
const draw = async (browser, [dir, id, part]) => {
  const page = await browser.newPage();
  page.on('console', m => console.log(id, m.text()));
  page.on('pageerror', e => console.log(id, e.message));
  await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${site.address().port}/#${id}${part}`, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, part ? 800 : 3500));
  await writeFile(join(ROOT, `assets/img/games/${dir}/thumb.webp`), await page.screenshot({ type: 'webp', quality: 84 }));
  await page.close();
};
// (a browser for each, one page at a time: a page behind another is not always painted)
await Promise.all([0, 1, 2].map(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  while (all.length) await draw(browser, all.shift());
  await browser.close();
}));
site.close();
