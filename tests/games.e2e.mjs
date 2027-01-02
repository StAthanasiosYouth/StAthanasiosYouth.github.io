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
  assert.deepEqual(await p.evaluate(() => (document.documentElement.scrollWidth <= innerWidth ? [] : [document.documentElement.scrollWidth, ...[...document.querySelectorAll('body *')].filter(n => n.getBoundingClientRect().right > innerWidth + 1 || n.getBoundingClientRect().left < -1).map(n => n.className + ' ' + JSON.stringify(n.getBoundingClientRect()))])), [], name + ': no sideways scroll');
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
  await host.click('#gm button[type=submit]');
  await see(host, 'الألعاب الجاهزة');
  await check(host, 'host-2-library');
  await press(host, 'افتح');
  await see(host, 'هنلعب إزاي؟');
  await check(host, 'host-3-setup');
  await press(host, 'افتح الجلسة');
  await see(host, 'لسه محدش دخل');
  const code = (await host.$eval('.hc-code bdi', n => n.textContent)).trim();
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
  await host.waitForFunction(() => document.querySelector('.hc-next .qz-pic img')?.naturalWidth > 100, { timeout: 5000 });
  await check(host, 'host-5-shown');

  await see(wall, 'جاوب صح: ١ من ٢');
  await press(host, 'اعرض الترتيب');
  await see(wall, 'النقط دلوقتي');
  await sleep(2600);
  await check(wall, 'wall-4-board');
  await press(host, 'السؤال اللي بعده');
  await see(wall, 'البطريرك رقم كام');
  const loaded = p => p.waitForFunction(() => document.querySelector('#gm .qz-pic img')?.naturalWidth > 100, { timeout: 5000 });
  await loaded(wall);
  await check(wall, 'wall-5-pic-read');
  await wall.waitForSelector('.qz-tile');
  await loaded(wall);
  await check(wall, 'wall-6-pic-ask');
  assert.ok(!(await a.$eval('#gm', n => n.innerHTML)).includes('/pics/'), 'a phone with the shapes only is not given the picture');
  await host.waitForFunction(() => document.querySelector('.hc-bar').textContent.includes('اقفل التصويت'), { timeout: 8000 });
  await sleep(800);
  await host.keyboard.press('PageDown');
  await see(wall, 'محدش جابها');
  await host.setViewport({ width: 390, height: 844 });
  await check(host, 'host-7-phone');
  await host.setViewport(LAPTOP);
  await press(host, 'السؤال اللي بعده على طول');
  await see(wall, 'نيقية');
  await press(host, 'وقفة');
  await see(wall, 'وقفة صغيرة');
  await see(a, 'وقفة صغيرة');
  await press(host, 'اقفل الجلسة');
  await press(host, 'متأكد؟');
  await see(a, 'خلصت اللعبة');
  await see(wall, 'خلصت اللعبة');
  assert.deepEqual(problems.filter(x => !/404|status of 4/.test(x)), []);
});

/* the computer with the projector plugged in: Chrome pretends to have two screens */
test('two screens: the console and the projector talk, the two swap; one screen: the projector runs the game', async () => {
  const two = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--screen-info={1366x768}{1366,0 1920x1080}'] });
  try {
    const wire = await two.target().createCDPSession();
    await wire.send('Browser.grantPermissions', { origin: SITE, permissions: ['windowManagement'] });
    const fix = p => p.evaluateOnNewDocument(url => localStorage.setItem('athanasios.book.api', url), api.url.replace('127.0.0.1', 'localhost'));
    const page = await two.newPage();
    page.on('pageerror', e => problems.push('two ' + e.message)); page.on('console', m => { if (m.type() === 'error') problems.push('two ' + m.text()); });
    await page.setViewport(LAPTOP); await fix(page); await page.goto(SITE + '/games/host/');
    await page.evaluate(url => localStorage.setItem('athanasios.book.api', url), api.url.replace('127.0.0.1', 'localhost'));
    await page.reload();
    await see(page, 'إدارة الألعاب');
    await page.type('[name=username]', api.username); await page.type('[name=password]', api.password);
    await page.click('#gm button[type=submit]');
    await see(page, 'الألعاب الجاهزة');

    // a game without a projector: one screen, with what only the host may know beside each name
    await page.evaluate(() => [...document.querySelectorAll('.hc-game')].find(g => g.textContent.includes('تجربة')).querySelector('button').click());
    await see(page, 'افتح الجلسة'); await press(page, 'افتح الجلسة');
    await see(page, 'خليهم يصوّروا الكود');
    assert.equal(await page.$('.hc iframe'), null);
    assert.ok(!(await page.$eval('#gm', n => n.textContent)).includes('شاشة المخدومين'));
    const solo = await device('/games/?c=' + (await page.$eval('.hc-code bdi', n => n.textContent)).trim(), PHONE);
    await solo.waitForSelector('[name=name]'); await solo.type('[name=name]', 'بيشوي'); await press(solo, 'دخّلني');
    const more = await device('/games/?c=' + (await page.$eval('.hc-code bdi', n => n.textContent)).trim(), PHONE);
    await more.waitForSelector('[name=name]'); await more.type('[name=name]', 'مارينا'); await press(more, 'دخّلني');
    await see(page, 'اللاعبين: ٢');
    await check(page, 'host-8-alone-lobby');
    await press(page, 'ابدأ اللعبة');
    await solo.waitForSelector('button.gm-choice'); await solo.click('button.gm-choice');
    await page.waitForSelector('.hc-tag', { timeout: 8000 });
    await check(page, 'host-9-alone');
    await press(page, 'كل الألعاب');
    await see(page, 'الألعاب الجاهزة');

    await page.evaluate(() => [...document.querySelectorAll('.hc-game')].find(g => g.textContent.includes('إسكندرية')).querySelector('button').click());
    await see(page, 'افتح الجلسة'); await press(page, 'افتح الجلسة');
    await see(page, 'تعرض على أنهي واحدة؟');
    await check(page, 'host-10-two-screens');
    const born = new Promise(r => two.on('targetcreated', async t => { if (t.type() === 'page') r(await t.page()); }));
    await (await page.evaluateHandle(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'الشاشة التانية'))).click();
    const wall = await born;
    await see(wall, 'مستنيين أول واحد يدخل');
    await see(page, 'بدّل الشاشتين');
    assert.ok(await wall.evaluate(() => screenX >= 1366), 'it opened on the other screen');

    const phone = await device('/games/?c=' + (await page.$eval('.hc-code bdi', n => n.textContent)).trim(), PHONE);
    await phone.waitForSelector('[name=name]'); await phone.type('[name=name]', 'مريم'); await press(phone, 'دخّلني');
    await see(page, 'مريم');
    await page.waitForFunction(() => document.querySelector('.hc-bar .gm-btn--main').textContent === 'ابدأ اللعبة');
    await (await page.$('.hc-bar .gm-btn--main')).click();                       // this click also fills the projector's screen
    await wall.waitForFunction(() => !!document.fullscreenElement, { timeout: 8000 });
    await see(wall, 'مين أول شهيد');

    await see(page, 'القديس استفانوس');
    assert.ok(!(await wall.evaluate(() => document.body.textContent)).includes('ليك إنت بس'));
    await sleep(3200);
    await check(page, 'host-11-presenter');

    await wall.keyboard.press('PageDown');                                      // the remote, while the projector has the focus
    await see(wall, 'محدش جابها');
    // the keys: the space bar goes straight on, P holds, the space bar closes the voting (from the projector too), Enter is the big button
    const main = () => page.$eval('.hc-bar', n => n.textContent), until = w => page.waitForFunction(x => document.querySelector('.hc-bar').textContent.includes(x), { timeout: 9000 }, w);
    await until('اعرض الترتيب'); await sleep(800); await check(page, 'host-12-keys');
    await page.keyboard.press('Space'); await see(wall, 'هو البطريرك رقم كام');
    assert.ok(!(await main()).includes('اعرض الترتيب'));
    await until('اقفل التصويت'); await sleep(800);
    await page.keyboard.press('KeyP'); await until('كمّل اللعبة'); await sleep(800);
    await page.keyboard.press('Space'); await until('اقفل التصويت');
    await page.keyboard.press('Space'); await sleep(300); assert.ok((await main()).includes('اقفل التصويت'), 'a press right after a change is not taken');
    await sleep(700); await wall.keyboard.press('Space'); await until('اعرض الترتيب'); await sleep(800);
    await page.keyboard.press('Enter'); await see(wall, 'النقط دلوقتي'); await sleep(800);
    await page.keyboard.press('Space'); await see(wall, 'مجمع نيقية'); await until('اقفل التصويت'); await sleep(800);
    await page.keyboard.press('Space'); await until('اعرض الفايزين'); await sleep(800);
    await press(page, 'بدّل الشاشتين');
    await see(wall, 'ليك إنت بس');
    await see(page, 'محدش جابها');
    await see(wall, 'شاشة المخدومين');
    assert.equal(await page.$('.hc'), null);
    await sleep(800); await wall.keyboard.press('Space');                         // the console is this window now
    await see(page, 'وصلوا المينا'); await sleep(800);
    await wall.keyboard.press('Space'); await wall.keyboard.press('Enter'); await sleep(600);
    assert.ok((await wall.$eval('.hc-bar', n => n.textContent)).includes('خلّص اللعبة'), 'no key ends the game');
    assert.deepEqual(problems.filter(x => !/404|status of 4/.test(x)), []);
  } catch (e) { e.message += ' ' + problems.join(' · '); throw e; } finally { await two.close(); }
});

test('a signed-in member gets the code box at once; a servant chooses, and runs a game without another sign-in', async () => {
  const signed = async (who, path) => {
    const p = await (await browser.createBrowserContext()).newPage();
    await p.setViewport(PHONE);
    await p.evaluateOnNewDocument((url, v) => { localStorage.setItem('athanasios.book.api', url); localStorage.setItem('athanasios.account.v1', v); }, api.url.replace('127.0.0.1', 'localhost'), JSON.stringify({ token: api.tokens[who], email: who + '@example.com' }));
    await p.goto(SITE + path);
    return p;
  };
  const [m, s, no] = await Promise.all([signed('member', '/games/'), signed('servant', '/games/'), signed('member', '/games/host/')]);
  await m.waitForSelector('[name=code]');
  assert.ok(!(await m.$eval('#gm', n => n.textContent)).includes('خادم'));
  await see(no, 'إدارة الألعاب للخدام بس');
  await see(s, 'هتعمل إيه النهارده؟');
  await check(s, 'servant-1-choose');
  await press(s, 'ادخل بالكود'); await s.waitForSelector('[name=code]'); await sleep(500);
  await check(s, 'servant-2-code');
  await press(s, 'رجوع'); await see(s, 'هتعمل إيه النهارده؟');
  await Promise.all([s.waitForNavigation(), s.click('a.gm-way')]);
  await see(s, 'أهلًا أبانوب سمير'); await see(s, 'الألعاب الجاهزة');
});
