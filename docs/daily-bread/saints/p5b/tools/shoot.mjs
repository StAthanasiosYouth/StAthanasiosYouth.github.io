// P5b: the preview's screenshots, desktop 1440 and phone 390, from the clickable preview served by the study server
// (docs/daily-bread/tools/static.mjs). Fails if any screen scrolls sideways.
// Usage: node docs/daily-bread/saints/p5b/tools/shoot.mjs [port=4341]   → p5b/shots/<id>-d.webp, <id>-m.webp
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..', '..');
const OUT = join(HERE, '..', 'shots');
mkdirSync(OUT, { recursive: true });
const { CHROME } = await import(pathToFileURL(join(ROOT, 'tests', 'bread-world.mjs')).href);
const puppeteer = createRequire(join(ROOT, 'tools', 'package.json'))('puppeteer-core');
const PORT = process.argv[2] || '4341';
const BASE = `http://localhost:${PORT}/docs/daily-bread/saints/p5b/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [id, page, focus]: focus = what is scrolled into view (null = the top; 'sheet' = a sheet is open)
export const SHOTS = [
  ['01-bar', 'member.html?s=patron', '.ot'],
  ['02-mine', 'member.html?s=patron&mine=1', '.ot'],
  ['03-pick', 'member.html?s=patron&pick=1', '.ot'],
  ['04-comments', 'member.html?s=patron&me=1&sheet=comments', 'sheet'],
  ['05-comments-out', 'member.html?s=patron&sheet=comments', 'sheet'],
  ['06-signin', 'member.html?s=patron&sheet=signin', 'sheet'],
  ['07-share', 'member.html?s=patron&sheet=share', 'sheet'],
  ['08-refused', 'member.html?s=patron&me=1&sheet=comments&err=link', 'sheet'],
  ['09-empty', 'member.html?s=patron&me=1&empty=1', '.ot'],
  ['10-both', 'member.html?s=both', '.ot-was .oc__kicker'],
  ['11-closed', 'member.html?s=patron&closed=1', '.ot'],
  ['12-church-tab', 'member.html?s=church', '.ot'],
  ['20-admin-list', 'admin.html', null],
  ['21-admin-stay', 'admin.html?stay=makarios', null],
  ['22-admin-confirm', 'admin.html?m=confirm', null],
  ['23-admin-clear', 'admin.html?m=clear', null],
  ['24-admin-deleted', 'admin.html?f=deleted', null],
  ['25-admin-settings', 'admin.html?m=settings', null],
  ['26-admin-denied', 'admin.html?m=denied', null]
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
const bad = [];
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  for (const [id, url, focus] of SHOTS) {
    const page = await browser.newPage();
    await page.setViewport(vp);
    page.on('pageerror', e => bad.push(id + '-' + k + ': ' + e.message));
    await page.goto(BASE + url + (url.includes('?') ? '&' : '?') + 'w=' + (k === 'd' ? 'desktop' : 'phone'), { waitUntil: 'networkidle0' });
    await sleep(500);
    if (focus && focus !== 'sheet') await page.evaluate(sel => { const n = document.querySelector(sel); const r = n.getBoundingClientRect(); scrollBy(0, r.top + r.height / 2 - innerHeight / 2 + 40); }, focus);
    await sleep(350);
    const side = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (side > 0) bad.push(`${id}-${k}: scrolls sideways ${side}px`);
    await page.screenshot({ path: join(OUT, `${id}-${k}.webp`), type: 'webp', quality: 86 });
    await page.close();
  }
}
await browser.close();
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('shots:', SHOTS.length * 2);
