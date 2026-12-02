// P8: the preview's screenshots, desktop 1440 and phone 390, of the real page /our-church/ served by tools/serve.mjs
// (launch config «portal», port 4321). The page is opened as on the site after OUR_CHURCH = 1 (church.on), the film
// as «soon» (no Worker from here). Fails if any screen scrolls sideways or throws.
// Usage: node docs/daily-bread/saints/p8/tools/shoot.mjs [port=4321] [ids,comma,separated]   → p8/shots/<id>-d.webp, <id>-m.webp
import { mkdirSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'shots');
mkdirSync(OUT, { recursive: true });
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');
const PORT = process.argv[2] || '4321';
const BASE = `http://localhost:${PORT}/our-church/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [id, query, full page?, element to shoot (selector), theme]
const SHOTS = [
  ['01-father', '?at=father', false, '.ak-fr', 'light'],
  ['02-begin', '?at=father', false, '.ak-begin', 'light'],
  ['03-album-past', '?at=father&alb=past', false, '.ak-alb', 'light'],
  ['04-album-altar', '?at=father&alb=altar', false, '.ak-alb', 'light'],
  ['05-album-sons', '?at=father&alb=sons', false, '.ak-alb', 'light'],
  ['06-album-faces', '?at=father&alb=faces', false, '.ak-alb', 'light'],
  ['07-photo', '?at=father&lb=begin:1', false, null, 'light'],
  ['08-story', '?at=story', false, '.ak-wins', 'light'],
  ['09-weddings', '?at=story', false, '.ak-mem--wed', 'light'],
  ['10-people', '?at=story', false, '.ak-mem--people', 'light'],
  ['11-bishops', '?at=shepherds', false, '.ak-bmem', 'light'],
  ['12-priests', '?at=shepherds', false, '.ak-mem--priests', 'light'],
  ['13-close', '?gate=0', false, '.ak-end', 'light'],
  ['14-dark-begin', '?at=father&theme=dark', false, '.ak-begin', 'dark'],
  ['15-dark-bishops', '?at=shepherds&theme=dark', false, '.ak-bmem', 'dark'],
  ['16-dark-album', '?at=father&alb=faces&theme=dark', false, '.ak-alb', 'dark'],
  ['17-dark-photo', '?at=father&lb=makarios:0&theme=dark', false, null, 'dark']
];
const only = process.argv[3] ? process.argv[3].split(',') : null;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--hide-scrollbars'] });
let bad = 0;
for (const [w, h, sfx, mobile] of [[1440, 900, 'd', false], [390, 844, 'm', true]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '?gate=0', { waitUntil: 'domcontentloaded' });
  for (const [id, query, full, sel, theme] of SHOTS) {
    if (only && !only.includes(id)) continue;
    await page.evaluate(t => { localStorage.setItem('church.on', '1'); localStorage.setItem('ak:theme', t); }, theme);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
    await page.goto(BASE + query + (query.includes('theme') ? '' : '&theme=' + theme), { waitUntil: 'networkidle0', timeout: 60000 });
    await sleep(3200);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) { console.log('FAIL sideways', id, sfx, wide); bad++; }
    const png = join(OUT, `${id}-${sfx}.png`);
    if (sel) { const el = await page.$(sel); await el.scrollIntoView(); await sleep(600); await el.screenshot({ path: png }); }
    else await page.screenshot({ path: png, fullPage: full });
    const webp = png.replace(/\.png$/, '.webp');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '82', webp]);
    unlinkSync(png);
    console.log('ok', id, sfx);
  }
  if (errs.length) { console.log('FAIL errors', sfx, errs.join(' | ')); bad++; }
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
