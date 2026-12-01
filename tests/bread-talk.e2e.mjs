// «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا» (docs/daily-bread/saints/P5b-PLAN.md, rev. 2): the member page in
// Chrome, its real CSP, against the REAL Worker code on SQLite (tests/bread-world.mjs), the registry published by the
// real admin routes. Both clocks (the page's and the Worker's) are moved to the occasion's day.
//   off: the cards exactly as P5 · the bar, a tap = 👍, the five by a long press, ❤️ kept after a reload · comments:
//   signed out → the sign-in sheet, signed in → write, the shown name, delete · a card that stays («خلصت»), two cards
//   the newest on top · a shared link after its time: read only · the admin's «التعليقات» · no sideways scroll, no errors
// Run: cd tools && node --experimental-sqlite --no-warnings --test --test-concurrency=1 ../tests/bread-talk.e2e.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { startWorld, seedFor, prime, CHROME } from './bread-world.mjs';
import { dayAdd } from '../worker/src/bread/model.js';
import { forgetOccasions } from '../worker/src/bread/talk.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const PROD = 'https://athanasios-api.menazak-lab.workers.dev';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ABU = 'occ:abusefeinmartyrdom:2026';

let w, browser, prog, seed;
const realNow = Date.now.bind(Date);
/* the Worker's clock (this process) on a Cairo day, 11:00 */
const serverAt = day => { const shift = Date.parse(day + 'T09:00:00Z') - realNow(); Date.now = () => realNow() + shift; };

test.before(async () => {
  w = await startWorld({ sitePort: 4786, apiPort: 4787 });
  prog = await w.program({ dayNo: 5 });
  seed = seedFor(prog.id, 30, 4, 0);
  await w.setting('BREAD_SAINTS', '1');
  await w.setting('BREAD_OCCASIONS', '1');
  forgetOccasions();
  const rv = await w.admin('GET', 'bread/saints/review');
  assert.equal((await w.admin('POST', 'bread/saints/publish', { expect: rv.body.expect })).status, 200);
  const feast = (date, name, person, kind, word) => ({ date, name, word, url: 'https://st-takla.org/zJ/example.html', person, kind });
  assert.equal((await w.admin('POST', 'bread/feasts', { month: '2026-12', feasts: [feast('2026-12-04', 'الشهيد العظيم أبي سيفين (فيلوباتير مرقوريوس)', 'mercurius', 'استشهاده', 'كلمة السنكسار عن أبي سيفين.')] })).status, 200);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
test.after(async () => {
  Date.now = realNow;
  await browser?.close();
  await w?.close();
});

async function open(day, { width = 390, height = 844, path = '/daily-bread/?from=signin', member = null } = {}) {
  serverAt(day);
  await w.startOn(prog.id, dayAdd(day, -4));
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  await page.setRequestInterception(true);
  page.on('request', r => (r.url().startsWith(PROD) ? r.abort() : r.continue()));
  await prime(page, w.API, { seed, member, extra: { ['bread.joined.' + prog.id]: dayAdd(day, -4), 'bread.fx': 'off' } });
  const at = Date.parse(day + 'T09:00:00Z');
  await page.evaluateOnNewDocument(at => { const shift = at - Date.now(); const now = Date.now.bind(Date); Date.now = () => now() + shift; }, at);
  await page.goto(w.LOCAL + path, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc, .ch-empty', { timeout: 20000 });
  await sleep(700);
  return { page, ctx, errors };
}
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const noScroll = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('off (BREAD_TALK = 0): the card exactly as P5, no bar', async () => {
  await w.setting('BREAD_TALK', '0');
  const { page, ctx, errors } = await open('2026-12-04');
  assert.ok(await page.$('.oc--patron'));
  assert.equal(await page.$('.ot'), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the bar: a tap = 👍, a long press = the five, ❤️ kept after a reload; the counts line', async () => {
  await w.setting('BREAD_TALK', '1');
  const { page, ctx, errors } = await open('2026-12-04');
  await page.waitForSelector('.oc--patron .ot');
  assert.match(await text(page, '.ot__acts'), /أعجبني.*علّق.*شارك/);
  await page.click('[data-ot-like]');
  await page.waitForFunction(() => document.querySelector('[data-ot-like]').getAttribute('aria-pressed') === 'true');
  assert.match(await text(page, '.ot__sum'), /انت/);
  // long press → the picker, five kinds, no angry/haha/wow
  const b = await page.$('[data-ot-like]');
  const box = await b.boundingBox();
  await page.touchscreen.touchStart(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(600);
  await page.touchscreen.touchEnd();
  await page.waitForSelector('.ot-pick');
  assert.deepEqual(await page.$$eval('.ot-pick__b', n => n.map(x => x.dataset.otKind)), ['like', 'love', 'care', 'pray', 'sad']);
  await page.click('[data-ot-kind="love"]');
  await page.waitForFunction(() => /أحببته/.test(document.querySelector('[data-ot-like]').textContent));
  await sleep(400);
  const row = await w.h.db.prepare('SELECT r_like, r_love FROM bread_talk_posts WHERE key = ?').bind(ABU).first();
  assert.deepEqual(row, { r_like: 0, r_love: 1 }, 'one reaction a device, changed');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.oc--patron .ot');
  await page.waitForFunction(() => /أحببته/.test(document.querySelector('[data-ot-like]').textContent));
  assert.ok(await noScroll(page) <= 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('comments: signed out → the sign-in sheet; signed in → write (the shown name), the bar shows it, delete', async () => {
  await w.setting('BREAD_TALK', '1');
  const out = await open('2026-12-04');
  await out.page.waitForSelector('.ot-write');
  await out.page.click('.ot-write');
  await out.page.waitForSelector('.ot-sheet .ot-compose--out');
  await out.page.click('[data-ot-open="signin"]');
  await out.page.waitForSelector('[data-ot-signin]');
  assert.match(await text(out.page, '#ot-sheets .br-sheet'), /اسمك واسم والدك/);
  await out.ctx.close();

  const m = await w.member();
  const { page, ctx, errors } = await open('2026-12-04', { member: m });
  await page.waitForSelector('.ot-write');
  await page.click('.ot-write');
  await page.waitForSelector('#ot-text');
  await page.type('#ot-text', 'شوفوا www.example.com');
  await page.click('[data-ot-send]');
  await page.waitForSelector('.ot-compose__err');
  assert.match(await text(page, '.ot-compose__err'), /روابط/);
  await page.$eval('#ot-text', t => { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.type('#ot-text', 'كل سنة وكنيستنا طيبة 🙏');
  await page.click('[data-ot-send]');
  await page.waitForFunction(() => /كل سنة وكنيستنا طيبة/.test(document.querySelector('.ot-sheet__list').textContent));
  assert.match(await text(page, '.ot-sheet__list .ot-c'), /مارك سامي.*انت/);
  await page.click('[data-ot-close]');
  assert.match(await text(page, '.oc--patron .ot-list'), /مارك سامي/);
  assert.match(await text(page, '.ot__sum'), /تعليق واحد/);
  // DOM clicks: the page draws again once the account answers, and a click by coordinates may land beside
  await page.$eval('.ot-list [data-ot-ask]', b => b.click());
  await page.waitForSelector('.ot-list [data-ot-del]');
  await page.$eval('.ot-list [data-ot-del]', b => b.click());
  await page.waitForFunction(() => !document.querySelector('.oc--patron .ot-list'));
  assert.equal(await w.h.db.prepare("SELECT COUNT(*) AS n FROM bread_talk_comments WHERE text != ''").first('n'), 0);
  assert.ok(await noScroll(page) <= 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a card that stays after its day: «خلصت امبارح», still open; two cards the newest on top (desktop too)', async () => {
  await w.setting('BREAD_TALK', '1');
  const { page, ctx, errors } = await open('2026-12-05');
  await page.waitForSelector('.ot-was .ot');
  assert.match(await text(page, '.ot-was .ot-past'), /خلصت امبارح/);
  assert.doesNotMatch(await text(page, '.ot-was .oc__title'), /^النهارده/);
  await ctx.close();
  // Ilarion (9 June) kept a week: on 14 June under the diocese's card
  serverAt('2027-06-01');
  const ah = (await w.admin('GET', 'bread/talk')).body.ahead;
  const il = ah.find(x => x.occasion === 'ilarionordination');
  const st = await w.admin('POST', 'bread/talk/stay', { key: il.key, days: 7 });
  assert.equal(st.body.meets[0].key, 'occ:redseadiocese:2027');
  for (const width of [390, 1440]) {
    const o = await open('2027-06-14', { width, height: width < 700 ? 844 : 900 });
    await o.page.waitForSelector('.ot-was .ot');
    assert.deepEqual(await o.page.$$eval('.oc[data-key]', n => n.map(x => x.dataset.key)), ['occ:redseadiocese:2027', il.key]);
    assert.match(await text(o.page, '.ot-was .ot-past'), /خلصت من ٥ أيام/);
    assert.ok(await noScroll(o.page) <= 0);
    assert.deepEqual(o.errors, []);
    await o.ctx.close();
  }
  assert.deepEqual(errors, []);
});

test('a shared link after its time: the card opens, its reactions and comments read only', async () => {
  await w.setting('BREAD_TALK', '1');
  const { page, ctx, errors } = await open('2026-12-10', { path: '/daily-bread/?s=church&o=abusefeinmartyrdom&y=2026' });
  await page.waitForSelector('dialog.ch-sheet .oc[data-key="' + ABU + '"]');
  await page.waitForSelector('dialog.ch-sheet .ot');
  assert.ok(await page.$eval('dialog.ch-sheet [data-ot-like]', b => b.disabled));
  assert.match(await text(page, 'dialog.ch-sheet .ot__closed'), /المناسبة خلصت/);
  assert.deepEqual(errors, []);
  await ctx.close();
});
