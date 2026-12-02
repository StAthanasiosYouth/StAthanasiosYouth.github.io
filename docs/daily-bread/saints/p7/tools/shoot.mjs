// P7: the preview's screenshots, desktop 1440 and phone 390, from the clickable preview served by the study server
// (docs/daily-bread/tools/static.mjs, launch config «bread-docs»). Fails if any screen scrolls sideways or throws.
// The pictures and film frames come from p7/local/ (git-ignored): run tools/local-assets.mjs first.
// Usage: node docs/daily-bread/saints/p7/tools/shoot.mjs [port=4341] [ids,comma,separated]   → p7/shots/<id>-d.webp, <id>-m.webp
import { mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..', '..');
const OUT = join(HERE, '..', 'shots');
mkdirSync(OUT, { recursive: true });
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);   // as tests/bread-world.mjs
// the worktree has no node_modules of its own: the main checkout's tools (never a junction here)
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');
const PORT = process.argv[2] || '4341';
const BASE = `http://localhost:${PORT}/docs/daily-bread/saints/p7/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [id, page, full page?, scroll to (selector)]
export const SHOTS = [
  ['00-gate', 'church.html', false],
  ['00-gate-hymn', 'church.html?gate=hold&gt=9.5', false],
  ['00-gate-saint', 'church.html?gate=hold&gt=16.2', false],
  ['00-gate-cover', 'church.html?gate=hold&gt=17.4', false],
  ['40-dark', 'church.html?gate=0&theme=dark', true],
  ['41-dark-patrons', 'church.html?at=patrons&theme=dark', false],
  ['42-dark-film', 'church.html?at=film&theme=dark', false],
  ['01-church', 'church.html?gate=0', true],
  ['02-church-top', 'church.html?gate=0', false],
  ['03-patrons', 'church.html?at=patrons', false],
  ['04-hymn', 'church.html?hymn=mercurius&ht=95', false],
  ['05-hymn-athanasius', 'church.html?hymn=athanasius&ht=40', false],
  ['06-story', 'church.html?at=story', false],
  ['07-shepherds', 'church.html?at=shepherds', false],
  ['08-bio', 'church.html?bio=theophilus', false],
  ['09-years', 'church.html?at=years', false],
  ['09-years-qena', 'church.html?at=years&era=qena', false],
  ['10-film', 'church.html?at=film', false],
  ['11-film-resume', 'church.html?film=resume&at=film', false],
  ['12-film-playing', 'church.html?film=playing&t=1477&at=film', false],
  ['13-film-quality', 'church.html?film=quality&t=1477&at=film', false],
  ['15-film-full', 'church.html?film=full&t=1477', false],
  ['16-film-chapters', 'church.html?film=playing&t=1477&at=film', false, '.ak-strip'],
  ['08-tab', 'tab.html', true],
  ['20-admin-films', 'admin.html', true],
  ['21-admin-film', 'admin.html?m=film', true],
  ['22-admin-chapters', 'admin.html?m=chapters', true],
  ['23-admin-files', 'admin.html?m=files', true],
  ['24-admin-where', 'admin.html?m=where', true],
  ['25-admin-page', 'admin.html?m=page', true],
  ['26-admin-launch', 'admin.html?m=launch', true],
  ['30-launch', 'launch.html', true]
];

const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
const bad = [];
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  for (const [id, url, full, at] of SHOTS) {
    if (only && !only.has(id)) continue;
    const page = await browser.newPage();
    await page.setViewport(id === '15-film-full' && k === 'm' ? { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : full && k === 'm' ? { ...vp, deviceScaleFactor: 1 } : vp);
    page.on('pageerror', e => bad.push(id + '-' + k + ': ' + e.message));
    await page.goto(BASE + url + (url.includes('?') ? '&' : '?') + 'w=' + (k === 'd' ? 'desktop' : 'phone') + (url.startsWith('church.html') && !url.includes('theme=') ? '&theme=light' : ''), { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', { timeout: 15000 }).catch(() => bad.push(id + '-' + k + ': not ready'));
    if (id.startsWith('00-gate')) await page.evaluate(() => { try { localStorage.removeItem('ak:gate'); } catch {} });
    if (at) await page.evaluate(sel => { const el = document.querySelector(sel); if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); }, at);
    await sleep(url.startsWith('church.html') ? 3600 : 900);
    const side = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (side > 0) bad.push(`${id}-${k}: scrolls sideways ${side}px`);
    // a full page only when it is taller than the screen (a full shot of a short admin page loses the rail)
    const tall = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 4);
    await page.screenshot({ path: join(OUT, `${id}-${k}.webp`), type: 'webp', quality: 84, fullPage: full && tall });
    await page.close();
  }
}
await browser.close();
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('ok');
