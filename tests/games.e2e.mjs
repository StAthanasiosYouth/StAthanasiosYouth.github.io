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
import { FRAMES, LOOKS } from '../worker/src/games/looks.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const N = Number(process.env.GAMES_PORT || 0);      // parts of this file can run side by side, each on its own ports
const SITE = 'http://localhost:' + (4787 + N), SHOTS = `${ROOT}tools/.cache/games/`;
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, WALL = { width: 1920, height: 1080 }, LAPTOP = { width: 1280, height: 860 };
let api, site, browser;
const problems = [], sleep = ms => new Promise(r => setTimeout(r, ms));

test.before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  api = await start({ port: 8793 + N, origins: SITE });
  site = createServer(async (req, res) => {
    const path = new URL(req.url, SITE).pathname, file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
  }).listen(4787 + N);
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
  await host.click('[name=look][value=ark]');       // (the host's own two choices for tonight)
  await host.click('[name=frame][value=neon]');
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
  for (const page of [host, wall, a]) await page.waitForFunction(() => document.documentElement.dataset.look === 'ark' && document.documentElement.dataset.frame === 'neon', { timeout: 6000 });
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
  // the church's laptop: 1366 wide, with the browser's bars taken from its height
  await host.setViewport({ width: 1366, height: 641 });
  await check(host, 'size-host-1366x641');
  assert.deepEqual(await host.evaluate(() => [...document.querySelectorAll('.hc-peek, .hc-bar, .hc-bar button')].filter(n => { const r = n.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth; }).map(n => n.className)), [], 'the copy and every button are in sight without scrolling');
  await host.setViewport(LAPTOP);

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
    // the code, large: from the copy in the console, from the projector itself, and with Q
    const big = on => wall.waitForFunction(x => !!document.querySelector('.gm-big') === x, { timeout: 5000 }, on), copyClick = async sel => { const at = await page.evaluate(s => { const f = document.querySelector('.hc-peek iframe'), r = f.getBoundingClientRect(), q = f.contentDocument.querySelector(s).getBoundingClientRect(), k = r.width / f.contentWindow.innerWidth; return [r.left + (q.left + q.width / 2) * k, r.top + (q.top + q.height / 2) * k]; }, sel); await page.mouse.click(...at); };
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => document.querySelector('.hc-peek iframe').contentDocument.querySelector('.gm-door'));
    await copyClick('.gm-door'); await big(true); await see(page, 'صغّره'); await sleep(900);
    await check(page, 'host-13-code-large'); await wall.screenshot({ path: SHOTS + 'wall-9-code-large.png' });
    assert.ok(await page.evaluate(() => { const r = [...document.querySelectorAll('.hc-people li')].find(l => l.textContent.includes('مريم')).getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'who came in is in sight');
    const wide = () => wall.$eval('.gm-big__qr', n => n.getBoundingClientRect().width), full = await wide();
    await copyClick('.gm-big');
    await wall.waitForFunction(w => { const n = document.querySelector('.gm-big__qr'); const r = n && n.getBoundingClientRect().width; return r && r < w * .95; }, { timeout: 3000, polling: 'raf' }, full);      // it goes back in movement
    await big(false);
    await wall.evaluate(() => document.querySelector('.gm-door').click()); await big(true);
    await wall.evaluate(() => document.querySelector('.gm-big').click()); await big(false);
    await page.keyboard.press('KeyQ'); await big(true); await page.keyboard.press('KeyQ'); await big(false);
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

test('long words stay inside the drawing made for them: questions, choices and the title, with and without a picture', async () => {
  const words = (n, one = 'المسيحية') => (one + ' ').repeat(Math.ceil(n / (one.length + 1))).slice(0, n).trim();
  const p = await device('/games/', WALL);
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/games/screen/#preview'; Object.assign(f.style, { position: 'fixed', inset: 0, zIndex: 999, width: '1920px', height: '1080px', border: 0 }); document.body.replaceChildren(f); });
  const frame = await (await p.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('.gm-bar');
  await sleep(1200);
  const draw = (view, name) => p.evaluate(v => { const f = document.querySelector('iframe'); f.contentWindow.postMessage({ games: 'preview', view: v }, location.origin); }, view).then(() => sleep(900)).then(async () => {
    if (name) await p.screenshot({ path: SHOTS + name + '.png' }).catch(() => sleep(1500).then(() => p.screenshot({ path: SHOTS + name + '.png' })));   // a busy computer may drop one
    return frame.evaluate(() => {
      const out = [];
      for (const [box, text, side] of [['.qz-tile', '.qz-tile__t', .06], ['.qz-ask', '.qz-ask__t', .04]]) for (const b of document.querySelectorAll(box)) {
        const B = b.getBoundingClientRect(), range = document.createRange();
        range.selectNodeContents(b.querySelector(text));
        const T = range.getBoundingClientRect();
        if (T.top < B.top + B.height * .05 || T.bottom > B.bottom - B.height * .05 || T.left < B.left + B.width * side || T.right > B.right - B.width * side) out.push([box, b.textContent.slice(0, 30), [B.top, T.top, T.bottom, B.bottom].map(Math.round), [B.left, T.left, T.right, B.right].map(Math.round)]);
      }
      for (const n of document.querySelectorAll('.qz-tile, .qz-ask, .qz-pic, .qz-only, .gm-lobby__n, .gm-title')) { const r = n.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0) out.push(['off the wall', n.className, Math.round(r.top), Math.round(r.bottom)]); }
      return out;
    });
  });
  const pic = api.pic, bad = [];
  let at = 0;
  for (const [name, text, choice] of [['long', words(220), words(80)], ['mid', words(120), words(45)], ['one-word', 'م'.repeat(60), 'ن'.repeat(40)], ['two-lines', 'مين أول شهيد في المسيحية؟', 'القديس استفانوس'], ['pic-alone', '', 'القديس استفانوس']]) for (const step of ['read', 'ask', 'shown']) for (const with_ of text ? [null, pic] : [pic]) {
    const view = { kind: 'quiz', phase: 'live', title: 'لعبة', players: 3, seats: [], timer: { leftMs: 20000 }, game: { step, at: at++, of: 99, text: with_ ? text.slice(0, 120) : text, choices: step === 'read' && !with_ ? null : [choice, choice, choice, choice], pic: with_, total: 20000, answered: 1, right: 1, counts: [1, 20, 3, 4], board: [] } };
    bad.push(...(await draw(view, name === 'long' || name === 'pic-alone' || (name === 'two-lines' && !with_) ? `fit-${name}-${step}${with_ ? '-pic' : ''}` : '')).map(x => [name, step, !!with_, ...x]));
  }
  bad.push(...await draw({ kind: 'quiz', phase: 'lobby', code: '123456', title: words(80), mode: 'solo', players: 0, seats: [] }, 'fit-title'));
  assert.deepEqual(bad, []);
});

test('every screen of the game stays inside the glass, whatever the size of the projector, the laptop or the television', async () => {
  const p = await device('/games/', WALL);
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/games/screen/#preview'; Object.assign(f.style, { position: 'fixed', top: 0, left: 0, zIndex: 999, border: 0 }); document.body.replaceChildren(f); });
  const frame = await (await p.waitForSelector('iframe')).contentFrame();
  const fill = (w, h) => p.evaluate((a, b) => { const s = document.querySelector('iframe').style; s.width = a + 'px'; s.height = b + 'px'; }, w, h);
  await fill(1366, 768);
  await frame.waitForSelector('.gm-bar');
  await frame.evaluate(() => { const s = new CSSStyleSheet(); s.replaceSync('*, *::before, *::after { transition: none !important; animation: none !important; }'); document.adoptedStyleSheets = [s]; });
  await sleep(1000);
  const seats = Array.from({ length: 40 }, (_, i) => ({ id: 'p' + i, n: i + 1, name: i % 3 ? 'أبانوب سمير' : 'مارينا جرجس عبد المسيح' }));
  const board = seats.map((s, i) => ({ ...s, place: i + 1, was: 40 - i, score: 40000 - i * 900, gain: 1000 - i }));
  const text = 'مين القديس اللي قعد خمسة وأربعين سنة بطريرك واتنفى خمس مرات عشان الإيمان المستقيم؟', choices = ['القديس أثناسيوس الرسولي بابا الإسكندرية العشرين', 'القديس كيرلس عمود الدين', 'البابا ديسقورس', 'نوح'];
  const live = (step, more = {}) => ({ kind: 'quiz', phase: 'live', title: 'لعبة', players: 40, seats, timer: { leftMs: 20000 }, game: { step, at: 3, of: 20, text, choices, pic: null, total: 20000, answered: 12, right: 0, counts: [31, 4, 3, 2], board, ...more } });
  const scenes = {
    lobby: { kind: 'quiz', phase: 'lobby', code: '123456', title: 'ليلة في إسكندرية', mode: 'solo', players: 40, seats },
    large: { kind: 'quiz', phase: 'lobby', code: '123456', title: 'ليلة في إسكندرية', mode: 'solo', players: 40, seats, qr: true },
    read: live('read', { choices: null }), ask: live('ask'), pic: live('ask', { pic: api.pic }), only: live('ask', { pic: api.pic, text: '' }), shown: live('shown'), board: live('board'), podium: live('podium'),
    paused: { ...live('ask'), paused: true }, ended: { kind: 'quiz', phase: 'ended', title: 'لعبة', players: 40, seats: [], game: null }
  };
  const sizes = [[1366, 768], [1366, 641], [1336, 768], [1280, 720], [1280, 800], [1024, 768], [800, 600], [1920, 1080], [2560, 1080], [3840, 2160], [1080, 1920]], bad = [];
  for (const [name, view] of Object.entries(scenes)) {
    await p.evaluate(v => document.querySelector('iframe').contentWindow.postMessage({ games: 'preview', view: v }, location.origin), view);
    await sleep(name === 'board' ? 2300 : 700);
    for (const [w, h] of sizes) {
      await fill(w, h);
      await sleep(130);
      if (w === 1366 && h === 768 || w === 1024) await p.screenshot({ path: SHOTS + `glass-${name}-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
      bad.push(...(await frame.evaluate(() => [...document.querySelectorAll('.gm-bar *, #gm *, .gw-ship *, .gm-big *')].filter(n => !n.closest('[aria-hidden], .gm-bar__off') && (/^(IMG|svg)$/.test(n.tagName) || [...n.childNodes].some(c => c.nodeType === 3 && c.data.trim())) && n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).filter(n => { const r = n.getBoundingClientRect(); return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).slice(0, 3).map(n => { const r = n.getBoundingClientRect(); return (n.className.baseVal ?? n.className) + ' <' + (n.parentElement.className || '') + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round); }))).map(x => `${name} ${w}x${h}: ${x}`));
    }
  }
  assert.deepEqual(bad, []);
});

test('a phone that carries the question, its picture and the answers: all of it seen at once, whatever the phone', async () => {
  const p = await device('/games/', { width: 500, height: 950 }), bad = [];
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/games/#preview'; Object.assign(f.style, { position: 'fixed', top: 0, left: 0, zIndex: 999, border: 0 }); document.body.replaceChildren(f); });
  const frame = await (await p.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('.gm-bar');
  await sleep(1000);
  const short = ['نوح', 'موسى', 'إبراهيم', 'داود'], long = ['القديس أثناسيوس الرسولي', 'القديس كيرلس عمود الدين', 'البابا ديسقوروس', 'القديس أنطونيوس الكبير'];
  const views = { plain: ['مين أول شهيد في المسيحية؟', null, short], pic: ['مين أول شهيد في المسيحية؟', api.pic, short], longer: ['مين القديس اللي قعد خمسة وأربعين سنة بطريرك واتنفى خمس مرات؟', api.pic, long], only: ['', api.pic, long], two: ['يونان قعد في بطن الحوت تلات أيام', api.pic, ['صح', 'غلط']], signs: null };
  for (const [name, v] of Object.entries(views)) for (const [w, h] of [[390, 800], [390, 664], [360, 640], [412, 915], [375, 553]]) {
    await p.evaluate((w, h) => { const s = document.querySelector('iframe').style; s.width = w + 'px'; s.height = h + 'px'; }, w, h);
    await p.evaluate(view => document.querySelector('iframe').contentWindow.postMessage({ games: 'preview', view }, location.origin), { kind: 'quiz', look: 'manara', phase: 'live', me: { n: 1, name: 'مارينا', members: [] }, timer: { leftMs: 20000 }, game: { step: 'ask', at: 0, of: 8, n: 4, mine: null, score: 0, total: 20000, ...(v ? { text: v[0], pic: v[1], choices: v[2] } : {}) } });
    await sleep(450);
    if (process.env.SHOOT) await p.screenshot({ path: SHOTS + `hand-${name}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } });
    bad.push(...(await frame.evaluate(() => {
      const out = [], all = [...document.querySelectorAll('.gm-bar, #gm > *, .qz-tile, .qz-sign')].map(n => [n.className, n.getBoundingClientRect()]);
      for (const [c, r] of all) if (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) out.push(c + ' ' + Math.round(r.bottom) + ' of ' + innerHeight);
      const parts = [...document.querySelectorAll('.gm-bar, #gm > *')].map(n => n.getBoundingClientRect());
      parts.forEach((r, i) => parts.slice(0, i).forEach(q => { if (r.top < q.bottom - 1 && r.bottom > q.top + 1 && r.left < q.right - 1 && r.right > q.left + 1) out.push('over another: part ' + i); }));
      for (const n of document.querySelectorAll('.qz-tile')) { const r = n.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(n.querySelector('.qz-tile__t')); const t = g.getBoundingClientRect(); if (r.height < 44) out.push('small to press ' + Math.round(r.height)); if (t.top < r.top || t.bottom > r.bottom || t.left < r.left || t.right > r.right) out.push('words outside ' + n.textContent); }
      return out;
    })).map(x => `${name} ${w}x${h} ${x}`));
  }
  assert.deepEqual(bad, []);
});

test('every look: its own pictures and sky, and the two marks of the family seen whole on every screen, under nothing', async () => {
  const p = await device('/games/', WALL);
  await p.setViewport({ width: 1366, height: 768 });
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/games/screen/#preview'; Object.assign(f.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 999, border: 0 }); document.body.replaceChildren(f); });
  const frame = await (await p.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('.gm-bar');
  const seats = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, n: i + 1, name: i % 3 ? 'أبانوب سمير' : 'مارينا جرجس' })), board = seats.map((s, i) => ({ ...s, place: i + 1, was: i + 1, score: 9000 - i * 600, gain: i % 2 ? 0 : 700 - i }));
  const live = (step, more = {}) => ({ phase: 'live', game: { step, at: 3, of: 8, text: 'مين اللي بنى الفلك بأمر ربنا؟', choices: ['نوح', 'موسى', 'إبراهيم', 'داود'], pic: null, total: 20000, answered: 5, right: 0, counts: [6, 2, 3, 1], board, ...more } });
  const scenes = { lobby: { phase: 'lobby', code: '123456', mode: 'solo' }, ask: live('ask'), pic: live('ask', { pic: api.pic }), shown: live('shown'), board: live('board'), podium: live('podium') }, bad = [];
  for (const look of process.env.LOOKS ? process.env.LOOKS.split(',') : LOOKS) for (const [name, view] of Object.entries(scenes)) {
    await p.evaluate(v => document.querySelector('iframe').contentWindow.postMessage({ games: 'preview', view: v }, location.origin), { kind: 'quiz', title: 'ليلة التحدي', players: 12, seats, timer: { leftMs: 15000 }, look, ...view });
    if (name === 'lobby') await frame.waitForFunction(id => document.documentElement.dataset.look === id && [...document.images].every(i => i.complete && i.naturalWidth), { timeout: 8000 }, look);
    await sleep(name === 'lobby' ? 1500 : name === 'board' ? 900 : 650);
    if (process.env.SHOOT) await p.screenshot({ path: SHOTS + `look-${look}-${name}.png` });
    bad.push(...(await frame.evaluate(() => {
      const out = [], marks = [...document.querySelectorAll('.gm-bar img')].map(n => n.getBoundingClientRect());
      if (marks.length !== 2) out.push('marks: ' + marks.length);
      if (document.querySelector('.gw').classList.contains('is-flat')) out.push('no sky');
      for (const r of marks) {
        if (r.width < 50 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('mark outside');
        for (const n of document.querySelectorAll('#gm *')) { const q = n.getBoundingClientRect(); if ((n.tagName === 'IMG' || [...n.childNodes].some(c => c.nodeType === 3 && c.data.trim())) && q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) out.push('mark under ' + n.className + ' ' + n.textContent.slice(0, 20)); }
      }
      return out;
    })).map(x => look + ' ' + name + ': ' + x));
  }
  assert.deepEqual(bad, []);
});

test('every frame: its own pictures on the wall and on a phone, its words whole in it and clear on it', async () => {
  const game = (text, choices, more = {}) => ({ step: 'ask', at: 3, of: 8, text, choices, n: 4, mine: null, pic: null, total: 20000, answered: 5, right: 0, counts: [6, 2, 3, 1], board: [], ...more });
  const long = 'مين الملك اللي أمر ببناء الهيكل الأول في أورشليم بعد ما أبوه جمع الدهب والفضة والخشب، وكان معروف بحكمته؟', seats = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, n: i + 1, name: i % 3 ? 'أبانوب سمير' : 'مارينا جرجس' }));
  const board = seats.map((s, i) => ({ ...s, place: i + 1, was: i + 1, score: 9000 - i * 600, gain: i % 2 ? 0 : 700 - i }));
  const wall = { ask: game('مين اللي بنى الفلك بأمر ربنا؟', ['نوح', 'موسى', 'إبراهيم', 'داود']), long: game(long, ['سليمان الحكيم ابن داود النبي', 'رحبعام ابن سليمان الملك', 'شاول أول ملك على بني إسرائيل كلها', 'حزقيا الملك الصالح']), board: { ...game('', []), step: 'board', board } };
  const phone = { signs: game('', null), full: game('مين اللي بنى الفلك بأمر ربنا؟', ['نوح', 'موسى', 'سليمان الحكيم ابن داود النبي', 'داود']) };
  /* (how far each word is from what is behind it: the page drawn without its words, then the light of every spot under them) */
  const clear = async (p, where) => {
    const words = await where.evaluate(() => [...document.querySelectorAll('.qz-ask__t, .qz-tile__t, .qz-row__t, .qz-row__s')].flatMap(n => { const g = document.createRange(); g.selectNodeContents(n); const box = n.closest('.qz-ask, .qz-tile, .qz-row').getBoundingClientRect(), c = getComputedStyle(n).color.match(/\d+/g).map(Number); n.style.webkitTextFillColor = 'transparent'; return [...g.getClientRects()].map(r => ({ x: r.left, y: r.top, w: r.width, h: r.height, c, t: n.textContent.slice(0, 20), out: r.left < box.left + box.height * .1 || r.right > box.right - box.height * .1 || r.top < box.top || r.bottom > box.bottom })); }).filter(r => r.w > 2));
    const shot = await p.screenshot({ encoding: 'base64' });
    return p.evaluate(async (shot, words) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + shot; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }), k = i.width / innerWidth; x.drawImage(i, 0, 0);
      const lum = (r, g, b) => [r, g, b].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, j) => s + v * [.2126, .7152, .0722][j], 0), bad = [];
      for (const w of words) {
        if (w.out) bad.push('outside: ' + w.t);
        const d = x.getImageData(w.x * k, (w.y + w.h * .2) * k, Math.max(1, w.w * k), Math.max(1, w.h * .6 * k)).data, ink = lum(...w.c), all = [];
        for (let j = 0; j < d.length; j += 28) { const l = lum(d[j], d[j + 1], d[j + 2]); all.push((Math.max(l, ink) + .05) / (Math.min(l, ink) + .05)); }
        const low = all.sort((a, b) => a - b)[Math.floor(all.length * .1)];
        if (low < 3) bad.push('faint (' + low.toFixed(1) + '): ' + w.t);
      }
      return bad;
    }, shot, words);
  };
  const p = await device('/games/', { width: 1366, height: 768 }), hand = await device('/games/', PHONE), bad = [];
  await p.evaluate(() => { const f = document.createElement('iframe'); f.src = '/games/screen/#preview'; Object.assign(f.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 999, border: 0 }); document.body.replaceChildren(f); });
  const frame = await (await p.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('.gm-bar');
  await hand.evaluate(async () => { const [{ world }, { default: quiz }] = await Promise.all([import('/assets/js/games/world.js'), import('/assets/js/games/kinds/quiz.js')]); document.querySelector('.gw')?.remove(); window.place = world({ horizon: .3, fleet: false, look: 'manara' }); window.quiz = quiz; });
  for (const id of process.env.FRAMES ? process.env.FRAMES.split(',') : FRAMES) {
    const onWall = async () => { for (const [name, g] of Object.entries(wall)) {
      await p.evaluate(v => document.querySelector('iframe').contentWindow.postMessage({ games: 'preview', view: v }, location.origin), { kind: 'quiz', title: 'ليلة التحدي', players: 12, seats, timer: { leftMs: 15000 }, look: 'manara', frame: id, phase: 'live', game: { ...g, at: g.at + (name === 'long') } });
      await frame.waitForFunction(id => document.documentElement.dataset.frame === id, { timeout: 8000 }, id);
      await frame.waitForFunction(words => (words ? document.querySelector('.qz-ask__t')?.textContent === words : document.querySelector('.qz-row')), { timeout: 8000 }, g.text);
      await sleep(name === 'board' ? 2600 : 1000);
      if (process.env.SHOOT) await p.screenshot({ path: SHOTS + `frame-${id}-${name}.png` });
      bad.push(...(await clear(p, frame)).map(x => `${id} ${name} ${x}`));
    } };
    const onPhone = async () => { for (const [name, g] of Object.entries(phone)) {
      await hand.evaluate((g, id) => { place.look('manara', id); document.querySelector('#gm').replaceChildren(...quiz.player({ me: { n: 1, name: 'مارينا' }, timer: { leftMs: 15000, until: Date.now() + 15000 }, game: g }, () => {}, place).nodes.filter(Boolean)); }, g, id);
      await hand.waitForFunction(id => document.documentElement.dataset.frame === id, { timeout: 8000 }, id);
      await sleep(900);
      if (process.env.SHOOT) await hand.screenshot({ path: SHOTS + `frame-${id}-phone-${name}.png` });
      bad.push(...(await clear(hand, hand)).map(x => `${id} phone ${name} ${x}`));
    } };
    await Promise.all([onWall(), onPhone()]);
  }
  assert.deepEqual(bad, []);
});

const signed = async (who, path, view = PHONE) => {
  const p = await (await browser.createBrowserContext()).newPage();
  await p.setViewport(view);
  p.on('pageerror', e => problems.push(path + ' ' + e.message));
  await p.evaluateOnNewDocument((url, v) => { localStorage.setItem('athanasios.book.api', url); localStorage.setItem('athanasios.account.v1', v); }, api.url.replace('127.0.0.1', 'localhost'), JSON.stringify({ token: api.tokens[who], email: who + '@example.com' }));
  await p.goto(SITE + path);
  return p;
};

test('a signed-in member gets the code box at once; a servant chooses, and runs a game without another sign-in', async () => {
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

test('a team: one phone writes its name, the others press it with their own account; the projector is heard and the host silences it', async () => {
  const host = await signed('servant', '/games/host/', LAPTOP);
  await see(host, 'الألعاب الجاهزة');
  await host.evaluate(() => [...document.querySelectorAll('#gm button')].filter(b => b.textContent.trim() === 'افتح').find(b => b.parentElement.textContent.includes('إسكندرية') || b.closest('li, article')?.textContent.includes('إسكندرية')).click());
  await see(host, 'هنلعب إزاي؟');
  await host.click('[name=mode][value=team]');
  await press(host, 'افتح الجلسة');
  await host.waitForSelector('.hc-code bdi');
  const code = (await host.$eval('.hc-code bdi', n => n.textContent)).trim().replace(/\D/g, '');
  const wall = await (await browser.createBrowserContext()).newPage();
  await wall.setViewport(WALL);
  await wall.evaluateOnNewDocument(url => {
    localStorage.setItem('athanasios.book.api', url);
    window.heard = [];
    const names = new WeakMap(), get = window.fetch, decode = AudioContext.prototype.decodeAudioData, start = AudioBufferSourceNode.prototype.start;
    window.fetch = async (...a) => { const r = await get(...a), m = String(a[0]).match(/games\/(\w+)\.mp3/); if (m) { const b = await r.arrayBuffer(); names.set(b, m[1]); r.arrayBuffer = async () => b; } return r; };
    AudioContext.prototype.decodeAudioData = async function (b) { const n = names.get(b), out = await decode.call(this, b); names.set(out, n); return out; };
    AudioBufferSourceNode.prototype.start = function (...a) { window.heard.push(names.get(this.buffer)); return start.apply(this, a); };
  }, api.url.replace('127.0.0.1', 'localhost'));
  await wall.goto(SITE + '/games/screen/');
  await press(host, 'على جهاز تاني');
  await host.waitForSelector('.gm-pin');
  await wall.waitForSelector('[name=code]');
  await wall.type('[name=code]', code);
  await wall.type('[name=pin]', (await host.$eval('.gm-pin', n => n.textContent)).trim());
  await wall.click('#gm button[type=submit]');
  await wall.waitForFunction(() => window.heard.includes('lobby'), { timeout: 8000 });

  const team = await device('/games/?c=' + code, PHONE);
  await team.waitForSelector('[name=name]');
  assert.equal(await team.$('[name=members]'), null, 'nobody writes names');
  await team.type('[name=name]', 'القديسين');
  await team.click('#gm button[type=submit]');
  await see(team, 'باقي الفريق؟');
  await wall.waitForFunction(() => window.heard.includes('join'), { timeout: 8000 });
  const mate = await signed('member', '/games/?c=' + code);
  await see(mate, 'فريقك دخل قبلك؟');
  await check(mate, 'team-1-press');
  await press(mate, 'القديسين');
  await see(mate, 'اتسجلت مع القديسين');
  await see(team, 'اتسجل معاك ١');
  await check(team, 'team-2-phone');
  await see(host, 'معاه ١ بحسابهم');
  await check(host, 'team-3-host');

  await press(host, 'ابدأ');
  await wall.waitForFunction(() => ['start', 'ask', 'think'].every(x => window.heard.includes(x)), { timeout: 9000 });
  await press(host, 'اقفل الصوت');
  await see(host, 'الصوت مقفول');
  const before = await wall.evaluate(() => window.heard.length);
  await team.waitForSelector('#gm [data-choice], #gm .qz-pick, #gm .qz-choices button', { timeout: 9000 }).catch(() => {});
  await sleep(6500);
  await team.evaluate(() => [...document.querySelectorAll('#gm button')].filter(b => !b.disabled)[0]?.click());
  await sleep(1500);
  assert.deepEqual((await wall.evaluate(() => window.heard)).slice(before).filter(x => x !== 'think'), [], 'silent');
  const ses = await api.db.prepare('SELECT id FROM game_sessions WHERE code = ?').bind(code).first();
  const late = await signed('member', '/games/?c=' + code);        // the game has begun: a member may still say so
  await see(late, 'فريقك دخل قبلك؟');
  await check(late, 'team-4-late');
  await press(host, 'اقفل الجلسة'); await press(host, 'متأكد؟ اقفلها');
  for (let i = 0; i < 20 && !(await api.db.prepare('SELECT 1 FROM game_people WHERE session_id = ?').bind(ses.id).first()); i++) await sleep(250);
  assert.deepEqual(await api.db.prepare('SELECT participant_id, seat, via FROM game_people WHERE session_id = ?').bind(ses.id).first(), { participant_id: 'p-member', seat: 'p1', via: 'phone' });
  assert.deepEqual(problems, []);
});
