// «خبزنا اليومي» on the home page (owner 2026-12-03, preview docs/daily-bread/home-slide/): its slide among the
// Suggestions where «خبزنا اليومي ← الإعدادات» puts it (first / after the featured ones / last / off), the card beside
// the greeting on or off, the words on a day with no program, nothing at all while BREAD_MODULE = 0. In Chrome with the
// site's real CSP, against the REAL Worker code on SQLite (tests/bread-world.mjs).
// Run: cd tools && node --experimental-sqlite --no-warnings --test --test-concurrency=1 ../tests/bread-home-slide.e2e.mjs
//   SLIDE_SHOTS=1 also saves docs/daily-bread/home-slide/built-{m,d}.png
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { startWorld, prime, CHROME } from './bread-world.mjs';
import { forgetFilmsState } from '../worker/src/films/films.js';
import { cairoDay, dayAdd } from '../assets/js/bread/model.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const PROD = 'https://athanasios-api.menazak-lab.workers.dev';
const SLOGAN = 'كلمة تحيينا... وكنيسة تجمعنا';
const sleep = ms => new Promise(r => setTimeout(r, ms));

let w, browser, prog;
// «ترتيب الصفحة» (owner 2026-12-03): the published content as the admin would publish it after moving the two sections
let layoutPatch = null;
const patchContent = (file, body) => {
  if (!layoutPatch || !/[\\/]content\.json$/.test(file)) return body;
  const c = JSON.parse(body.toString());
  layoutPatch(c);
  return Buffer.from(JSON.stringify(c));
};
const entry = (key) => ({ key, kind: key, title: key === 'bread' ? 'خبزنا اليومي' : 'حول كنيستنا', subtitle: '', icon: '', theme: '', banner: null, visibleFrom: '', visibleUntil: '' });
test.before(async () => {
  w = await startWorld({ sitePort: 4798, apiPort: 4799, siteFixups: patchContent });
  await w.h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-oc', 'bread', 'occasions', 1, 'x', ?, 1, 'p', 0)")
    .bind(readFileSync(join(ROOT, 'daily-bread/data/occasions.json'), 'utf8')).run();
  await w.setting('BREAD_OCCASIONS', '1');
  prog = await w.program({ days: 30, dayNo: 3 });
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
test.after(async () => { await browser?.close(); await w?.close(); });

async function set({ module = '1', church = '0', slide = null, card = null } = {}) {
  await w.setting('BREAD_MODULE', module);
  await w.setting('OUR_CHURCH', church);
  for (const [key, v] of [['bread_slide', slide], ['bread_home_card', card]]) {
    await w.h.db.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
    if (v !== null) await w.h.db.prepare('INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, 0, ?)').bind(key, v, 't').run();
  }
  forgetFilmsState();
}
async function home({ width = 390, height = 844 } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  await page.setRequestInterception(true);
  page.on('request', r => (r.url().startsWith(PROD) ? r.abort() : r.continue()));
  await prime(page, w.API);
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('athanasios:intro', '1'); } catch { /* fine */ } });
  await page.goto(w.LOCAL + '/index.html', { waitUntil: 'networkidle0' });
  await sleep(1500);
  const slides = await page.$$eval('.s2-sugg__track > *', l => l.map(s => (s.classList.contains('br-slide') ? 'bread' : s.dataset.kind || '?')));
  const dots = await page.$$eval('.s2-sugg__dots > *', l => l.length);
  return { page, ctx, errors, slides, dots };
}
// the shots show the bread slide itself (the slides turn every 5 s)
const toSlide = async page => { await page.evaluate(() => { const t = document.querySelector('.s2-sugg__track'); const s = t.querySelector('.br-slide'); t.scrollTo({ left: s.offsetLeft - t.offsetLeft - (t.clientWidth - s.clientWidth) / 2, behavior: 'instant' }); }); await sleep(400); };
// the top-level blocks of the page, in order: «خدماتنا», the map, the two sections
const blocks = page => page.evaluate(() => {
  const main = document.getElementById('main');
  const top = el => { while (el && el.parentElement !== main) el = el.parentElement; return el; };
  const at = el => (el ? [...main.children].indexOf(top(el)) : -1);
  return { services: at(document.querySelector('.s2-rail--sv')), map: at(document.querySelector('#location-map')), news: at(document.querySelector('[data-area="s2-sugg"]')), bread: at(document.querySelector('#brs')), church: at(document.querySelector('#p7c')) };
});
const done = async (r) => {
  assert.ok(await r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll');
  assert.deepEqual(r.errors, []);
  await r.ctx.close();
};

test('BREAD_MODULE = 0: no slide, no card', async () => {
  await set({ module: '0' });
  const r = await home();
  assert.ok(!r.slides.includes('bread'));
  assert.equal(await r.page.$('.br-home'), null);
  await done(r);
});

test('open, the defaults: the slide first (before the church\'s), the cover, the slogan, the card beside the greeting', async () => {
  await set({ church: '1' });
  const r = await home();
  assert.equal(r.slides[0], 'bread', JSON.stringify(r.slides));
  assert.equal(r.slides[1], 'church');
  assert.equal(r.dots, r.slides.length);
  assert.match(await r.page.$eval('.br-slide .featured__title a', a => a.getAttribute('href')), /daily-bread\/$/);
  assert.equal(await r.page.$eval('.br-slide .featured__text', t => t.textContent), SLOGAN);
  assert.match(await r.page.$eval('.br-slide .section-banner img', i => i.currentSrc || i.src), /home-slide-\d+\.webp$/);
  assert.ok(await r.page.$eval('.br-slide .section-banner img', i => i.complete && i.naturalWidth > 0), 'the cover loads');
  assert.equal(await r.page.$('.br-slide .s2-slide__tag'), null, 'no tag over the cover');
  assert.match(await r.page.$eval('.br-slide .featured__cta', c => c.textContent), /ادخل خبزنا اليومي/);
  await r.page.waitForSelector('.br-home', { timeout: 8000 });
  // content older than the two sections: «خبزنا اليومي» right above «خدماتنا», «حول كنيستنا» right under it
  await r.page.waitForSelector('#brs', { timeout: 8000 });
  let b = await blocks(r.page);
  assert.equal(b.bread, b.services - 1, JSON.stringify(b));
  assert.equal(b.church, b.services + 1, JSON.stringify(b));
  assert.match(await r.page.$eval('#brs .p7c__btn', a => a.getAttribute('href')), /daily-bread\/$/);
  assert.equal(await r.page.$$eval('#brs .p7c__doors a', l => l.length), 4);
  if (process.env.SLIDE_SHOTS) { await r.page.$eval('#brs', n => n.scrollIntoView({ block: 'start' })); await sleep(600); await r.page.screenshot({ path: '../docs/daily-bread/home-slide/section-m.png' }); }
  if (process.env.SLIDE_SHOTS) { await toSlide(r.page); await r.page.screenshot({ path: '../docs/daily-bread/home-slide/built-m.png' }); }
  await done(r);
  if (process.env.SLIDE_SHOTS) {
    const d = await home({ width: 1280, height: 860 });
    await toSlide(d.page);
    await d.page.screenshot({ path: '../docs/daily-bread/home-slide/built-d.png' });
    await done(d);
  }
});

test('the admin\'s place: last; after the featured slides; off. The card off', async () => {
  await set({ slide: 'last', card: '0' });
  let r = await home();
  assert.equal(r.slides[r.slides.length - 1], 'bread', JSON.stringify(r.slides));
  assert.equal(await r.page.$('.br-home'), null, 'the card turned off');
  await done(r);

  await set({ slide: 'after', church: '1' });
  r = await home();
  const i = r.slides.indexOf('bread');
  const lastFeatured = r.slides.lastIndexOf('featured');
  assert.ok(lastFeatured >= 0 ? i === lastFeatured + 1 : i === 0, JSON.stringify(r.slides));
  assert.equal(r.dots, r.slides.length);
  await r.page.waitForSelector('.br-home', { timeout: 8000 });
  await done(r);

  await set({ slide: 'off' });
  r = await home();
  assert.ok(!r.slides.includes('bread'));
  await r.page.waitForSelector('.br-home', { timeout: 8000 });
  await done(r);
});

test('«ترتيب الصفحة»: both sections where the admin put them; switched off there: none', async () => {
  await set({ church: '1' });
  // moved: «حول كنيستنا» above «خدماتنا», «خبزنا اليومي» under the map
  layoutPatch = c => {
    c.layout = c.layout.filter(s => s.key !== 'bread' && s.key !== 'church');   // the published content may have them already
    const at = k => c.layout.findIndex(s => s.key === k);
    c.layout.splice(at('services'), 0, entry('church'));
    c.layout.splice(at('location') + 1, 0, entry('bread'));
  };
  let r = await home();
  await r.page.waitForSelector('#brs', { timeout: 8000 });
  await r.page.waitForSelector('#p7c', { timeout: 8000 });
  let b = await blocks(r.page);
  assert.equal(b.church, b.services - 1, JSON.stringify(b));
  assert.equal(b.bread, b.map + 1, JSON.stringify(b));
  assert.equal(await r.page.$('.home-slot'), null, 'no place holder left');
  await done(r);
  // switched off in «ترتيب الصفحة»: not in the layout, named in homeOff → no section (the slide stays: its own setting)
  layoutPatch = c => { c.layout = c.layout.filter(s => s.key !== 'bread' && s.key !== 'church'); c.layout.splice(c.layout.findIndex(s => s.key === 'services'), 0, entry('church')); c.homeOff = ['bread']; };
  r = await home();
  await r.page.waitForSelector('#p7c', { timeout: 8000 });
  await sleep(1000);
  assert.equal(await r.page.$('#brs'), null, JSON.stringify(await r.page.evaluate(() => [document.getElementById('main').dataset.homeKeys, !!document.querySelector('[data-slot]')])));
  assert.equal(r.slides[0], 'bread');
  await done(r);
  layoutPatch = null;
});

test('«السبيشال» (owner 2027-01-01): the admin\'s own list: which cards, in what order, with the picture and words he gave; the app\'s card moves in the page', async () => {
  await set({ church: '1' });
  let want = null;
  layoutPatch = c => {
    const link = 'l.' + c.featured[0].id;
    want = [link, 'app', 'bread'];
    c.slides = [{ key: link, on: true }, { key: 'app', on: true }, { key: 'church', on: false }, { key: 'bread', on: true }];
    for (const a of c.activities || []) c.slides.push({ key: 's.' + a.id, on: false });
    for (const l of c.featured.slice(1)) c.slides.push({ key: 'l.' + l.id, on: false });
    c.cards = { bread: { title: 'خبز النهارده', text: 'سطر من الأدمن', image: c.media?.[0] || { type: 'image', src: 'assets/img/og-image.png', thumb: 'assets/img/og-image.png', w: 1200, h: 630, alt: 'x' } } };
    c.layout = c.layout.filter(s => s.key !== 'app');
    c.layout.splice(c.layout.findIndex(s => s.key === 'location') + 1, 0, entry('app'));
  };
  let r = await home();
  assert.deepEqual(await r.page.$$eval('.s2-sugg__track > *', l => l.map(s => s.dataset.key)), want);
  assert.equal(r.dots, want.length);
  assert.deepEqual(await r.page.$eval('.br-slide', s => [s.querySelector('a').textContent, s.querySelector('.featured__text').textContent]), ['خبز النهارده', 'سطر من الأدمن']);
  assert.equal(await r.page.$$eval('.appdoor', l => l.length), 1);
  assert.ok(await r.page.evaluate(() => { const main = [...document.getElementById('main').children]; return main.indexOf(document.querySelector('.appdoor')) > main.findIndex(x => x.querySelector('#location-map')); }), 'the card stands where the admin put it');
  await done(r);
  // everything off, but one of the site's own: it stands alone
  const all = layoutPatch;
  layoutPatch = c => { all(c); c.slides.forEach(s => { s.on = s.key === 'app'; }); c.homeOff = ['app']; c.layout = c.layout.filter(s => s.key !== 'app'); };
  r = await home();
  assert.deepEqual(await r.page.$$eval('.s2-sugg__track > *', l => l.map(s => s.dataset.key)), ['app']);
  assert.equal(await r.page.$('.appdoor'), null, 'its card in the page is off');
  await done(r);
  layoutPatch = null;
});

test('a day with no program: the next occasion within two weeks («نحب نفكّرك»), else the slogan', async () => {
  await w.startOn(prog.id, dayAdd(cairoDay(), 5));   // starts in five days: published, not running
  await set({});
  const r = await home();
  assert.equal(r.slides[0], 'bread');
  const text = await r.page.$eval('.br-slide .featured__text', t => t.textContent);
  assert.ok(text === SLOGAN || (/^نحب نفكّرك: .+ (النهارده|بكره|بعد )/.test(text) && !/: النهارده/.test(text)), text);
  console.log('     no program: ' + text);
  assert.equal(await r.page.$('.br-home'), null, 'no program: the card has no topic to show');
  await done(r);
  await w.startOn(prog.id, dayAdd(cairoDay(), -2));
});

test('no program published at all (the files empty): the slide still shows while the section is open; no card', async () => {
  await set({});
  w.staticOff = true;   // the static index missing → gate.js says closed (no card, no menu link)
  const r = await home();
  w.staticOff = false;
  assert.equal(r.slides[0], 'bread', JSON.stringify(r.slides));
  assert.equal(await r.page.$('.br-home'), null);
  await done(r);
});
