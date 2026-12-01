// P6: the preview's screenshots, desktop 1440 and phone 390, from the clickable preview served by the study server
// (docs/daily-bread/tools/static.mjs). Full-page shots. Fails if any screen scrolls sideways or throws.
// Usage: node docs/daily-bread/saints/p6/tools/shoot.mjs [port=4341]   → p6/shots/<id>-d.webp, <id>-m.webp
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
const BASE = `http://localhost:${PORT}/docs/daily-bread/saints/p6/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [id, page, full page?]
export const SHOTS = [
  ['01-occ-day', 'phone.html?d=occ', true],
  ['02-feast-day', 'phone.html?d=feast', true],
  ['03-gap', 'phone.html?d=gap', true],
  ['04-bell', 'phone.html?d=bell', false],
  ['05-member', 'member.html', true],
  ['06-member-off', 'member.html?off=1', true],
  ['10-admin-tab', 'admin.html', true],
  ['11-admin-occ', 'admin.html?f=occ', true],
  ['12-admin-time', 'admin.html?m=time', false],
  ['13-admin-stop', 'admin.html?m=stop', false],
  ['14-admin-test', 'admin.html?m=test', false],
  ['15-admin-off', 'admin.html?m=off', true],
  ['16-admin-settings', 'admin.html?m=settings', true],
  ['17-admin-occasion', 'admin.html?m=occasion', true]
];

const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
const bad = [];
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  for (const [id, url, full] of SHOTS) {
    if (only && !only.has(id)) continue;
    const page = await browser.newPage();
    await page.setViewport(vp);
    page.on('pageerror', e => bad.push(id + '-' + k + ': ' + e.message));
    await page.goto(BASE + url + (url.includes('?') ? '&' : '?') + 'w=' + (k === 'd' ? 'desktop' : 'phone'), { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', { timeout: 15000 }).catch(() => bad.push(id + '-' + k + ': not ready'));
    await sleep(900);
    const side = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (side > 0) bad.push(`${id}-${k}: scrolls sideways ${side}px`);
    await page.screenshot({ path: join(OUT, `${id}-${k}.webp`), type: 'webp', quality: 84, fullPage: full });
    await page.close();
  }
}
await browser.close();
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('ok', SHOTS.length * 2);
