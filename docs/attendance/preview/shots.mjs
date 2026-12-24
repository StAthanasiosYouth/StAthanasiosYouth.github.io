// Screenshots of the attendance preview, plus one sheet with all of them.
// Usage: node shots.mjs <folder that has puppeteer-core in node_modules> [guides]   («guides»: only the guides' own sheet)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join, resolve, sep } from 'node:path';

const puppeteer = createRequire(join(process.argv[2], 'package.json'))('puppeteer-core');
const OUT = fileURLToPath(new URL('../shots/', import.meta.url));
const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
mkdirSync(OUT, { recursive: true });

// this computer only: the site's own preview server hides docs/
const server = createServer((req, res) => {
  try {
    const file = resolve(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(ROOT + sep)) throw new Error('outside');
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/docs/attendance/preview/`;
const wait = ms => new Promise(r => setTimeout(r, ms));

const GUIDES = process.argv[3] === 'guides';
const LIST = GUIDES ? [
  ['g1-join', 'guide.html?g=join&n=3', 'الجديد: ليه تعمل حساب؟'],
  ['g2-account', 'guide.html?g=account&n=1', 'أول دخول: شرح حسابك'],
  ['g3-account-end', 'guide.html?g=account&n=5', 'آخر خطوة في شرح حسابك'],
  ['g4-code', 'guide.html?g=my-attendance', 'شرح كود حضوري ١'],
  ['g5-offline', 'guide.html?g=my-attendance&n=1', 'شرح كود حضوري ٢'],
  ['g6-done', 'guide.html?g=my-attendance&n=2', 'شرح كود حضوري ٣'],
  ['g7-servant', 'guide.html?g=my-attendance&servant=1', 'الخادم ١'],
  ['g8-servant', 'guide.html?g=my-attendance&servant=1&n=1', 'الخادم ٢'],
  ['g9-servant', 'guide.html?g=my-attendance&servant=1&n=2', 'الخادم ٣']
] : [
  ['1-confirm', 'screen.html?s=confirm', 'الخادم: أول scan'],
  ['2-auto', 'screen.html?s=auto', 'الخادم: التسجيل التلقائي'],
  ['3-scanner', 'screen.html?s=scanner', 'الخادم: السكانر جوه الموقع'],
  ['4-account', 'screen.html?s=account', 'المخدوم: حسابي'],
  ['5-pass', 'screen.html?s=pass', 'المخدوم: كود حضوري'],
  ['6-done', 'screen.html?s=done', 'المخدوم: بعد التسجيل'],
  ['7-offline', 'screen.html?s=offline', 'المخدوم: من غير نت'],
  ['9-admin-servant', 'admin.html?s=servant', 'الأدمن: تحديد الخادم']
];

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  // the ordinary home page, past its intro: what the servant's card opens over (the page refuses frames)
  if (!GUIDES) {
  const home = await (await browser.createBrowserContext()).newPage();
  await home.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await home.goto(BASE + '../../../index.html', { waitUntil: 'load', timeout: 30000 });
  await wait(2500);
  await home.evaluate(() => { const skip = [...document.querySelectorAll('button')].find(b => b.textContent.includes('تخطّي')); if (skip) skip.click(); });
  await wait(2500);
  await home.screenshot({ path: OUT + '0-home.png' });
  }

  await Promise.all(LIST.map(async ([name, path]) => {
    const page = await (await browser.createBrowserContext()).newPage();
    page.on('pageerror', e => console.log(name, 'page error:', e.message));
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    const reply = await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 });
    if (!reply.ok()) throw new Error(name + ' answered ' + reply.status());
    if (GUIDES) await page.waitForSelector('body[data-ready]', { timeout: 15000 });
    await wait(GUIDES ? 2500 : 1500);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    if (wide > 390) console.log(name, 'overflows:', wide);
    await page.screenshot({ path: OUT + name + '.png' });
  }));
  const page = await browser.newPage();
  const img = n => 'data:image/png;base64,' + readFileSync(OUT + n + '.png').toString('base64');
  await page.setViewport({ width: 1290, height: 900, deviceScaleFactor: 1.5 });
  await page.setContent(`<html dir="rtl"><style>body{margin:0;padding:36px;background:#0b1626;color:#fff;font:700 22px Cairo,Tahoma,sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:36px}figure{margin:0}figcaption{margin-bottom:12px}img{width:100%;border-radius:22px;display:block}</style>${LIST.map(([n, , t]) => `<figure><figcaption>${t}</figcaption><img src="${img(n)}"></figure>`).join('')}</html>`);
  await page.screenshot({ path: OUT + (GUIDES ? 'guides.png' : 'all.png'), fullPage: true });
} finally {
  await browser.close();
  server.close();
}
