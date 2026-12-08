// The home page's spotlight tour (Stage 02, final addition: assets/js/tour/), in headless Chrome against the
// repo's content.json (and copies of it with nothing open):
//   - it follows the home's first guide, once; never over the guide; skipped or finished = never again by itself
//   - a refresh in the middle returns to the same step, with one tour only
//   - every step lights a real part of the page, the card never covers the light and stays on the screen
//     (phone, phone turned, tablet, desktop), also after the window changes size in the middle of a step
//   - competitions / trips / games with nothing open get a labelled, inert stand-in that leaves with its step;
//     real ones are lit as they are; the games say «قريبًا» only while the corner has no game
//   - a tap on the dim reaches nothing; the end leaves the page whole (no stand-in, scroll and taps back)
//   - the two guides at the end of the page open separately; «المزيد» has the tour too
//
// Run: cd tools && node --test --test-concurrency=1 ../tests/tour.e2e.mjs

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');

const PORT = 4523;
const BASE = `http://localhost:${PORT}/`;
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const TURNED = { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const TABLET = { width: 820, height: 1180, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1 };

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'
].find(existsSync);

const REAL = JSON.parse(readFileSync(`${ROOT}content.json`, 'utf8'));
/* nothing open: no competition, no trip or conference, no game */
const EMPTY = (() => {
  const c = structuredClone(REAL);
  c.activities = (c.activities || []).filter(a => a.section !== 'competitions' && a.section !== 'activities');
  c.competitions = [];
  c.games = [];
  c.events = [];
  return c;
})();

let server;
let browser;

test.before(async () => {
  server = spawn(process.execPath, [`${ROOT}tools/serve.mjs`, String(PORT)], { stdio: 'pipe' });
  await new Promise(resolve => server.stdout.once('data', resolve));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});

test.after(async () => {
  await browser?.close();
  server?.kill();
});

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* a device that has done the first visit: onboard done; `guides` / `spot` as given */
async function open({ viewport = PHONE, guides = { home: 1 }, spot = null, content = null, query = '?gd=1' } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error' && !/Failed to load resource|net::ERR/.test(msg.text())) problems.push(msg.text()); });
  await page.setViewport(viewport);
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = request.url();
    if (/workers\.dev|tile\.openstreetmap|google/.test(url)) return request.abort();
    if (content && /\/content\.json/.test(url)) return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(content) });
    return request.continue();
  });
  await page.evaluateOnNewDocument((guides, spot) => {
    if (sessionStorage.getItem('__set')) return;
    sessionStorage.setItem('__set', '1');
    localStorage.setItem('athanasios.onboard.v1', '1');
    localStorage.setItem('athanasios.guides.v1', JSON.stringify(guides));
    if (spot) localStorage.setItem('athanasios.spot.v1', JSON.stringify(spot));
    // the notifications card is not part of this test
    localStorage.setItem('athanasios.push.v1', JSON.stringify({ visits: 1 }));
  }, guides, spot);
  await page.goto(BASE + query, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#main[data-state="ready"]');
  return { page, context, problems };
}

/* the tour's step is on and still */
async function settled(page, timeout = 8000) {
  await page.waitForSelector('dialog.spot[data-settled="1"]', { timeout });
  await wait(120);
  return page.evaluate(() => {
    const d = document.querySelector('dialog.spot');
    const c = d.querySelector('.spot__card').getBoundingClientRect();
    const hole = d.querySelector('.spot__hole').getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const overlap = !(c.bottom <= hole.top + 1 || c.top >= hole.bottom - 1 || c.right <= hole.left + 1 || c.left >= hole.right - 1);
    return {
      key: d.dataset.step,
      count: d.querySelector('.spot__count').textContent,
      title: d.querySelector('.spot__t').textContent,
      text: d.querySelector('.spot__p').textContent,
      note: d.querySelector('.spot__note').hidden ? '' : d.querySelector('.spot__note').textContent,
      overlap: hole.height > 4 && overlap,
      cardIn: c.left >= -1 && c.top >= -1 && c.right <= vw + 1 && c.bottom <= vh + 1,
      lit: hole.width > 8 && hole.height > 8,
      demo: !!document.querySelector('.spot-demo'),
      demoText: document.querySelector('.spot-demo')?.textContent || '',
      demoInert: document.querySelector('.spot-demo')?.hasAttribute('inert') ?? null,
      tours: document.querySelectorAll('dialog.spot').length
    };
  });
}

async function nextStep(page) {
  await page.click('dialog.spot .spot__btn--next');
  await wait(60);
}

/* walk the whole tour, checking every step */
async function walk(page, label) {
  const seen = [];
  for (let i = 0; i < 30; i++) {
    const on = await page.waitForFunction(() => !document.querySelector('dialog.spot') ? 'gone' : document.querySelector('dialog.spot[data-settled="1"]:not(.is-leaving)') ? 'on' : null, { timeout: 8000 }).then(h => h.jsonValue());
    if (on === 'gone') break;
    const s = await settled(page);
    seen.push(s);
    assert.equal(s.tours, 1, `${label} ${s.key}: one tour`);
    assert.ok(s.lit, `${label} ${s.key}: something is lit`);
    assert.ok(!s.overlap, `${label} ${s.key}: the card never covers the light`);
    assert.ok(s.cardIn, `${label} ${s.key}: the card stays on the screen`);
    await nextStep(page);
    await wait(250);
  }
  await page.waitForFunction(() => !document.querySelector('dialog.spot'), { timeout: 4000 });
  return seen;
}

async function startByHand(page) {
  await page.evaluate(() => document.querySelector('[data-area="tour-doors"] .tdoor--tour').click());
  return settled(page);
}

test('after the home guide, once: never over the guide; skipped = never again by itself', async () => {
  const { page, context, problems } = await open({ guides: {} });
  // the home's own guide comes first
  await page.waitForSelector('dialog.gd[data-guide="home"]', { timeout: 15000 });
  await wait(1500);
  assert.equal(await page.$('dialog.spot'), null, 'no tour while the guide is open');
  await page.click('dialog.gd .gd__skip');
  const first = await settled(page, 15000);
  assert.equal(first.key, 'hello');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('athanasios.spot.v1'))), { due: 1 });
  await page.click('dialog.spot .spot__skip');
  await page.waitForFunction(() => !document.querySelector('dialog.spot') && !document.documentElement.classList.contains('spot-on'));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('athanasios.spot.v1')).v), 1);
  await page.reload({ waitUntil: 'networkidle0' });
  await wait(5000);
  assert.equal(await page.$('dialog.spot'), null, 'never again by itself');
  assert.deepEqual(problems, []);
  await context.close();
});

test('a refresh in the middle returns to the same step, one tour only', async () => {
  const { page, context, problems } = await open({ spot: { due: 1 } });
  await settled(page, 15000);
  for (let i = 0; i < 4; i++) { await nextStep(page); await settled(page); }
  const before = await settled(page);
  await page.reload({ waitUntil: 'networkidle0' });
  const after = await settled(page, 15000);
  assert.equal(after.key, before.key);
  assert.equal(after.count, before.count);
  assert.equal(after.tours, 1);
  assert.deepEqual(problems, []);
  await context.close();
});

for (const [name, viewport] of [['phone', PHONE], ['phone turned', TURNED], ['tablet', TABLET], ['desktop', DESKTOP]]) {
  test(`every step on the ${name}: real parts lit, the card beside them, the page whole after`, async () => {
    const { page, context, problems } = await open({ viewport });
    await startByHand(page);
    const seen = await walk(page, name);
    const keys = seen.map(s => s.key);
    for (const key of ['hello', 'sugg', 'meeting', 'services', 'church', 'contact', 'doors']) assert.ok(keys.includes(key), `${name}: ${key} in ${keys}`);
    assert.ok(keys.includes('account'), `${name}: the account`);
    if (viewport.width < 768) assert.ok(keys.includes('tabbar'), 'the bottom bar on a phone');
    // the page is whole again
    const after = await page.evaluate(() => ({
      demo: !!document.querySelector('.spot-demo'),
      on: document.documentElement.classList.contains('spot-on'),
      inert: [...document.querySelectorAll('#main, #topbar')].some(n => n.inert),
      select: getComputedStyle(document.body).userSelect
    }));
    assert.deepEqual(after, { demo: false, on: false, inert: false, select: 'auto' });
    // opened by hand from the top of the page: it ends back there
    await wait(1500);
    const y0 = await page.evaluate(() => scrollY);
    assert.ok(y0 < 40, 'back where it was opened: ' + y0);
    await page.evaluate(() => scrollBy(0, 300));
    await wait(100);
    assert.notEqual(await page.evaluate(() => scrollY), y0, 'the page scrolls again');
    assert.deepEqual(problems, []);
    await context.close();
  });
}

test('nothing open: competitions, trips and games get a labelled, inert stand-in that leaves with its step', async () => {
  const { page, context, problems } = await open({ content: EMPTY });
  await startByHand(page);
  const seen = await walk(page, 'empty');
  const by = Object.fromEntries(seen.map(s => [s.key, s]));
  for (const key of ['competitions', 'events', 'games']) {
    assert.ok(by[key], `${key} is explained`);
    assert.ok(by[key].demo, `${key}: a stand-in`);
    assert.equal(by[key].demoInert, true, `${key}: it can't be used`);
    assert.match(by[key].demoText, /مثال توضيحي/, `${key}: labelled`);
    assert.match(by[key].note, /مثال توضيحي/, `${key}: the card says so`);
  }
  assert.match(by.competitions.note, /مش مسابقة شغالة/);
  assert.match(by.events.note, /مش حجز مفتوح/);
  assert.match(by.games.text, /قريبًا/);
  for (const s of seen.filter(s => !['competitions', 'events', 'games'].includes(s.key))) assert.ok(!s.demo, `${s.key}: no stand-in left over`);
  assert.equal(await page.$('.spot-demo'), null);
  assert.deepEqual(problems, []);
  await context.close();
});

test('real content is lit as it is (no stand-in for a real competition or trip)', async () => {
  const { page, context } = await open();
  const hasComp = await page.$('[data-area="items"][data-key="competitions"]');
  const hasEv = await page.$('[data-area="items"][data-key="activities"]');
  await startByHand(page);
  const seen = await walk(page, 'real');
  const by = Object.fromEntries(seen.map(s => [s.key, s]));
  if (hasComp) assert.equal(by.competitions.demo, false);
  if (hasEv) assert.equal(by.events.demo, false);
  await context.close();
});

test('a tap on the dim reaches nothing; a resize in the middle keeps the light on its part', async () => {
  const { page, context } = await open();
  await startByHand(page);
  for (let i = 0; i < 6; i++) { await nextStep(page); await settled(page); }
  const url = page.url();
  const before = await settled(page);
  // taps all over the dimmed page
  for (const [x, y] of [[20, 300], [200, 500], [370, 800], [195, 120]]) await page.mouse.click(x, y);
  await wait(400);
  assert.equal(page.url(), url, 'no link was followed');
  assert.equal(await page.$$eval('dialog[open]', ds => ds.length), 1, 'nothing else opened');
  const still = await settled(page);
  assert.equal(still.key, before.key);
  // the phone turns
  await page.setViewport(TURNED);
  await wait(900);
  const turned = await settled(page);
  assert.equal(turned.key, before.key);
  assert.ok(!turned.overlap && turned.cardIn && turned.lit, 'turned: the light and the card fit again');
  await page.setViewport(PHONE);
  await wait(900);
  const back = await settled(page);
  assert.ok(!back.overlap && back.cardIn && back.lit, 'turned back');
  await context.close();
});

test('the two guides at the end open separately; «السابق» goes back; «المزيد» has the tour', async () => {
  const { page, context } = await open();
  const doors = await page.$$eval('[data-area="tour-doors"] .tdoor b', bs => bs.map(b => b.textContent));
  assert.deepEqual(doors, ['اتعرّف على موقع الأسرة', 'خد جولة في الصفحة']);
  assert.equal(await page.$$eval('.share__actions button', bs => bs.some(b => /شرح الموقع/.test(b.textContent))), false, 'one place for the guides');
  // the picture guide
  await page.evaluate(() => document.querySelector('.tdoor--guide').click());
  await page.waitForSelector('dialog.gd[data-guide="home"]');
  assert.equal(await page.$('dialog.spot'), null);
  await page.click('dialog.gd .gd__skip');
  await page.waitForFunction(() => !document.querySelector('dialog.gd'));
  // the tour
  const one = await startByHand(page);
  assert.equal(one.key, 'hello');
  await nextStep(page);
  const two = await settled(page);
  await page.click('dialog.spot .spot__btn--back');
  const again = await settled(page);
  assert.equal(again.key, 'hello');
  assert.notEqual(two.key, 'hello');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.spot'));
  // «المزيد» (the phone's bottom bar)
  await page.click('.tabbar [data-tab="more"]');
  await page.waitForSelector('dialog.nav-more');
  const tiles = await page.$$eval('dialog.nav-more .nav-more__word', ws => ws.map(w => w.textContent));
  assert.ok(tiles.includes('جولة في الصفحة'), tiles.join(' · '));
  await page.evaluate(() => [...document.querySelectorAll('dialog.nav-more .nav-more__tile')].find(t => t.textContent.includes('جولة في الصفحة')).click());
  const viaMore = await settled(page);
  assert.equal(viaMore.key, 'hello');
  await context.close();
});

test('reduced motion: the steps change without gliding', async () => {
  const { page, context } = await open();
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await startByHand(page);
  assert.ok(await page.$('dialog.spot.spot--still'));
  await nextStep(page);
  const s = await settled(page, 3000);
  assert.ok(s.lit && !s.overlap);
  await context.close();
});
