// The live games in headless Chrome (docs/PHASE10-PLAN.md, step 1): the real pages with their real CSP, the real Worker
// and its Durable Object on workerd (worker/scripts/games-local.mjs). A host on a laptop, the projector, two phones.
// Run: cd tools && node --no-warnings --test ../tests/games.e2e.mjs        pictures: tools/.cache/games/
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { start } from '../worker/scripts/games-local.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = 'http://localhost:4787', SHOTS = `${ROOT}tools/.cache/games/`;
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, WALL = { width: 1920, height: 1080 }, LAPTOP = { width: 1280, height: 860 };
let api, site, browser;
const problems = [], sleep = ms => new Promise(r => setTimeout(r, ms));

test.before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  api = await start({ port: 8793, origins: SITE });
  site = createServer(async (req, res) => {
    const path = new URL(req.url, SITE).pathname, file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
  }).listen(4787);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
test.after(async () => { await browser?.close(); site?.close(); await api?.stop(); });

async function device(path, viewport) {
  const context = await browser.createBrowserContext(), page = await context.newPage();
  await page.setViewport(viewport);
  page.on('pageerror', e => problems.push(path + ' ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push(path + ' ' + m.text()); });
  await page.evaluateOnNewDocument(url => localStorage.setItem('athanasios.book.api', url), api.url.replace('127.0.0.1', 'localhost'));
  await page.goto(SITE + path);
  return page;
}
const see = (p, words) => p.waitForFunction(w => document.body.textContent.includes(w), { timeout: 8000 }, words).catch(async () => { throw new Error(`never saw «${words}» in: ` + await p.$eval('#gm', n => n.textContent)); });
const press = (p, words) => p.evaluate(w => { const b = [...document.querySelectorAll('#gm button')].find(x => x.textContent.trim().includes(w)); if (!b) throw new Error('no button ' + w); b.click(); }, words);
async function check(p, name) {
  await sleep(700);
  await p.screenshot({ path: `${SHOTS}${name}.png` });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': no sideways scroll');
  await p.evaluate(AXE);
  const bad = await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.filter(x => ['serious', 'critical'].includes(x.impact)).map(x => x.id + ' ' + x.nodes.map(n => n.target.join(' ') + ' ' + n.failureSummary).join(' | '))));
  assert.deepEqual(bad, [], name);
}

test('a whole game: the host opens it, the projector shows the way in, phones join, answer, drop and come back', async () => {
  const host = await device('/games/host/', LAPTOP);
  await see(host, 'إدارة الألعاب');
  await check(host, 'host-1-signin');
  await host.type('[name=username]', api.username);
  await host.type('[name=password]', api.password);
  await press(host, 'ادخل');
  await see(host, 'الألعاب الجاهزة');
  await check(host, 'host-2-library');
  await press(host, 'افتح');
  await see(host, 'هنلعب إزاي؟');
  await check(host, 'host-3-setup');
  await press(host, 'افتح الجلسة');
  await see(host, 'لسه محدش دخل');
  const code = (await host.$eval('.gm-code', n => n.textContent)).trim();
  await press(host, 'على جهاز تاني');
  await host.waitForSelector('.gm-pin');

  const wall = await device('/games/screen/', WALL);
  await wall.type('[name=code]', code);
  await wall.type('[name=pin]', await host.$eval('.gm-pin', n => n.textContent));
  await press(wall, 'اعرض');
  await see(wall, 'مستنيين أول واحد يدخل');

  const a = await device('/games/?c=' + code, PHONE);
  await see(a, 'الاسم ده هيظهر على الشاشة');
  await check(a, 'phone-1-name');
  await a.type('[name=name]', 'مريم');
  await press(a, 'دخّلني');
  await see(a, 'إنت جوه');
  await check(a, 'phone-2-wait');

  const b = await device('/games/', PHONE);
  await see(b, 'اكتب الكود');
  await check(b, 'phone-0-code');
  await b.type('[name=code]', '111111' === code ? '222222' : '111111');
  await press(b, 'ادخل');
  await see(b, 'مفيش لعبة بالكود ده');
  await b.$eval('[name=code]', n => { n.value = ''; });
  await b.type('[name=code]', code);
  await press(b, 'ادخل');
  await see(b, 'الاسم ده هيظهر');
  await b.type('[name=name]', 'مريم');
  await press(b, 'دخّلني');
  await see(b, 'الاسم ده موجود');
  await b.$eval('[name=name]', n => { n.value = ''; });
  await b.type('[name=name]', 'كيرلس');
  await press(b, 'دخّلني');
  await see(wall, 'كيرلس');
  await check(wall, 'wall-1-lobby');
  await check(host, 'host-4-lobby');

  await press(host, 'ابدأ اللعبة');
  await see(wall, 'مين أول شهيد');
  await a.waitForSelector('button.qz-sign');
  assert.ok(!(await a.$eval('#gm', n => n.textContent)).includes('استفانوس'), 'the words are on the screen only');
  await check(a, 'phone-3-ask');
  await check(wall, 'wall-2-ask');
  await a.click('button.qz-sign--0');
  await see(a, 'إجابتك وصلت');
  assert.ok(!(await b.$eval('#gm', n => n.innerHTML)).includes('is-right'));

  await b.reload();                                        // the phone slept and the page was thrown away
  await b.waitForSelector('button.qz-sign:not(:disabled)');
  await b.click('button.qz-sign--1');
  await see(a, 'صح!');
  await check(a, 'phone-4-right');
  await check(b, 'phone-5-wrong');
  await check(wall, 'wall-3-shown');
  await check(host, 'host-5-shown');

  await see(wall, 'جاوب صح: ١ من ٢');
  await press(host, 'اعرض النقط');
  await see(wall, 'النقط دلوقتي');
  await sleep(2600);
  await check(wall, 'wall-4-board');
  await press(host, 'السؤال اللي بعده');
  await see(wall, 'البطريرك رقم كام');
  await press(host, 'وقفة');
  await see(wall, 'وقفة صغيرة');
  await see(a, 'وقفة صغيرة');
  await press(host, 'اقفل الجلسة');
  await press(host, 'متأكد؟');
  await see(a, 'خلصت اللعبة');
  await see(wall, 'خلصت اللعبة');
  assert.deepEqual(problems.filter(x => !/404|status of 4/.test(x)), []);
});
