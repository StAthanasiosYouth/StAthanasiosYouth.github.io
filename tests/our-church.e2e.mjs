// P7 — «حول كنيستنا» (/our-church/) and the film «حكاية أب» (docs/daily-bread/saints/P7-PLAN.md, step B): the page in
// Chrome with its real CSP, against the REAL Worker code on SQLite (tests/bread-world.mjs) and an R2 in memory holding
// the P1 two-minute HLS test (docs/daily-bread/saints/p7/local/hls, 360p only) and the teaser.
//   OUR_CHURCH = 0 → «قريبًا», noindex · OUR_CHURCH = 1, FILMS = 0 → the page, the film's cover says «قريبًا», no teaser,
//   no request for a film file · FILMS = 1 + published → the teaser from the Worker, a tap plays the film (hls.js in
//   Chrome, from the Worker), one view counted · no sideways scroll, no errors, no CSP refusals.
// Run: cd tools && node --experimental-sqlite --no-warnings --test --test-concurrency=1 ../tests/our-church.e2e.mjs
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { startWorld, prime, CHROME } from './bread-world.mjs';
import { fakeR2 } from '../worker/test/helpers.mjs';
import { forgetFilmsState } from '../worker/src/films/films.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const PROD = 'https://athanasios-api.menazak-lab.workers.dev';
const LOCAL_MEDIA = join(ROOT, 'docs/daily-bread/saints/p7/local');
const HAVE_MEDIA = existsSync(join(LOCAL_MEDIA, 'hls/v360/index.m3u8')) && existsSync(join(LOCAL_MEDIA, 'teaser-480.mp4'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let w, browser;
test.before(async () => {
  // the page's own Worker address is let into media-src as well (the teaser and the film come from it)
  w = await startWorld({ sitePort: 4796, apiPort: 4797, siteFixups: (file, body) => (file.endsWith('.html') ? body.toString().replace("media-src 'self'", "media-src 'self' http://localhost:4797") : body) });
  w.h.env.FILMS = fakeR2();
  // «مناسبات كنيستنا» as published (the page counts the days to them)
  await w.h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-oc', 'bread', 'occasions', 1, 'x', ?, 1, 'p', 0)")
    .bind(readFileSync(join(ROOT, 'daily-bread/data/occasions.json'), 'utf8')).run();
  if (HAVE_MEDIA) {
    // a copy: a small Buffer is a view on Node's shared pool, and the fake R2 keeps its .buffer
    const put = (key, file) => w.h.env.FILMS.put('films/hekayet-ab/v1/' + key, new Uint8Array(readFileSync(file)));
    await w.h.env.FILMS.put('films/hekayet-ab/v1/master.m3u8', new TextEncoder().encode('#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-STREAM-INF:BANDWIDTH=750000,RESOLUTION=640x360,CODECS="avc1.640028,mp4a.40.2"\nv360/index.m3u8\n'));
    for (const f of readdirSync(join(LOCAL_MEDIA, 'hls/v360'))) await put('v360/' + f, join(LOCAL_MEDIA, 'hls/v360', f));
    await put('teaser-480.mp4', join(LOCAL_MEDIA, 'teaser-480.mp4'));
    await put('teaser-720.mp4', join(LOCAL_MEDIA, 'teaser-480.mp4'));
  }
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
});
test.after(async () => { await browser?.close(); await w?.close(); });

async function sw({ church, films, published }) {
  await w.setting('OUR_CHURCH', church ? '1' : '0');
  await w.setting('FILMS', films ? '1' : '0');
  await w.h.db.prepare("UPDATE films SET status = ?, files = 30 WHERE slug = 'hekayet-ab'").bind(published ? 'published' : 'draft').run();
  forgetFilmsState();
}
async function open(path, { width = 390, height = 844, fontMode = '' } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
  await page.setRequestInterception(true);
  page.on('request', r => {
    if (r.url().startsWith(PROD)) return r.abort();
    if (fontMode && /\.woff2(?:\?|$)/.test(r.url())) {
      if (fontMode === 'fail') return r.abort();
      setTimeout(() => r.abort().catch(() => {}), 9000);
      return;
    }
    return r.continue();
  });
  await prime(page, w.API);
  w.calls.length = 0;
  await page.goto(w.LOCAL + path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1' || document.querySelector('.ak-sec'), { timeout: 20000 });
  await sleep(500);
  return { page, ctx, errors };
}
const noScroll = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('OUR_CHURCH = 0: «قريبًا», not indexed, nothing else', async () => {
  await sw({ church: false, films: false });
  const { page, ctx, errors } = await open('/our-church/');
  await page.waitForSelector('.ak-soon');
  assert.match(await page.$eval('.ak-soon', n => n.textContent), /قريبًا/);
  assert.equal(await page.$eval('meta[name=robots]', m => m.content), 'noindex');
  assert.equal(await page.$('.ak-sec'), null);
  assert.equal(await noScroll(page), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('OUR_CHURCH = 1, FILMS = 0: the whole page; the film says «قريبًا»; no teaser, no film file asked for', async () => {
  await sw({ church: true, films: false });
  for (const width of [390, 1280]) {
    const { page, ctx, errors } = await open('/our-church/?gate=0', { width, height: width < 700 ? 844 : 900 });
    for (const id of ['patrons', 'story', 'shepherds', 'father', 'years', 'film']) assert.ok(await page.$('#' + id), id);
    const fonts = await page.evaluate(() => ({
      statuses: [...document.fonts].filter(f => ['Cairo', 'Aref Ruqaa', 'Amiri'].includes(f.family)).map(f => f.status),
      verse: getComputedStyle(document.querySelector('.ak-fr__verse p')).fontFamily,
      heading: getComputedStyle(document.querySelector('#father .ak-h')).fontFamily
    }));
    assert.ok(fonts.statuses.length >= 6 && fonts.statuses.every(s => s === 'loaded'), 'all page font subsets loaded before the sections render');
    assert.match(fonts.verse, /^Amiri/);
    assert.match(fonts.heading, /Aref Ruqaa/);
    assert.equal(await page.$('meta[name=robots]'), null);
    assert.ok(await page.$('.fp-soon'));
    assert.equal(await page.$('.fp-big'), null);
    assert.equal(await page.$('.ak-tz'), null);
    // the CSSOM stand-in for inline styles: the chapter ticks are placed
    assert.match(await page.$eval('.fp-track__tick:nth-of-type(3)', n => n.style.getPropertyValue('--x')), /%$/);
    await page.$eval('#film', n => n.scrollIntoView());
    await page.click('.ak-ch[data-ch="3"]');
    await sleep(400);
    assert.match(await page.$eval('[data-toast]', n => n.textContent), /قريبًا/);
    assert.ok(!w.calls.some(c => c.path.startsWith('/films/')), 'no film file');
    assert.equal(await noScroll(page), 0, 'width ' + width);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('a stalled or failed font never leaves the church page blank', async () => {
  await sw({ church: true, films: false });
  for (const fontMode of ['stall', 'fail']) {
    const start = Date.now();
    const { page, ctx, errors } = await open('/our-church/?gate=0', { fontMode });
    assert.ok(Date.now() - start < 6000, fontMode + ': bounded time to content');
    assert.equal(await page.$eval('#ak', n => n.querySelectorAll('.ak-sec').length), 6);
    if (fontMode === 'stall') {
      assert.equal(await page.$eval('.ak-fr__verse p', n => getComputedStyle(n).fontFamily), '"Traditional Arabic", serif');
      assert.ok(await page.evaluate(() => document.documentElement.classList.contains('ak-font-fallback-amiri')));
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('the entrance still opens the page (every visit)', async () => {
  await sw({ church: true, films: false });
  const { page, ctx, errors } = await open('/our-church/');
  await page.waitForSelector('.ak-gate button', { visible: true, timeout: 15000 });
  await page.click('.ak-gate button');
  await page.waitForFunction(() => document.documentElement.classList.contains('ak-risen'), { timeout: 20000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the entrance waits for audible playback and a double tap reveals the page', async () => {
  await sw({ church: true, films: false });
  const { page, ctx, errors } = await open('/our-church/');
  await page.waitForSelector('.ak-gate__go', { visible: true });
  await page.evaluate(() => {
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      if (this.tagName === 'AUDIO') window.__gateAudio = this;
      return original.apply(this, args);
    };
  });
  await page.click('.ak-gate__go');
  await page.waitForFunction(() => document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 12000 });
  await page.waitForFunction(() => window.__gateAudio && !window.__gateAudio.paused && window.__gateAudio.currentTime > 0.1, { timeout: 5000 });
  await page.mouse.click(190, 350);
  await sleep(90);
  await page.mouse.click(190, 350);
  await page.waitForFunction(() => !document.querySelector('.ak-gate'), { timeout: 3000 });
  assert.equal(await page.$eval('.ak-hero__art', n => getComputedStyle(n).opacity), '1');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('ak-gated')), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the first sung word of the hymn is gold at its actual onset', async () => {
  await sw({ church: true, films: false });
  const { page, ctx, errors } = await open('/our-church/?gate=0&hymn=mercurius&ht=4.1');
  await page.waitForSelector('.ak-hymn[open] .ak-st span.is-now');
  await sleep(150);
  const word = await page.$eval('.ak-st span', n => ({ text: n.textContent, time: Number(n.dataset.s), color: getComputedStyle(n).color }));
  assert.equal(word.text, 'تعالوا');
  assert.equal(word.time, 4.05);
  assert.equal(word.color, 'rgb(255, 225, 149)');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('FILMS = 1 and published: the teaser from the Worker; a tap plays the film through hls.js; one view', { skip: !HAVE_MEDIA && 'the P1 sample is not on this machine' }, async () => {
  await sw({ church: true, films: true, published: true });
  const { page, ctx, errors } = await open('/our-church/?gate=0');
  assert.ok(await page.$('.fp-big'));
  assert.equal(await page.$eval('.ak-tz__v', v => v.getAttribute('src')), w.API + '/films/hekayet-ab/v1/teaser-480.mp4');
  await page.$eval('#film', n => n.scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => document.querySelector('.fp').classList.contains('is-tz'), { timeout: 15000 });
  assert.ok(w.calls.some(c => c.path === '/films/hekayet-ab/v1/teaser-480.mp4'));
  // skip it, then play the film
  await page.click('[data-tz-skip]');
  await sleep(1200);
  await page.click('.fp-big');
  await page.waitForFunction(() => { const v = document.querySelector('.fp-video'); return v && v.currentTime > 1; }, { timeout: 25000 });
  assert.equal(await page.evaluate(() => typeof window.Hls), 'function', 'hls.js in Chrome');
  assert.ok(w.calls.some(c => c.path === '/films/hekayet-ab/v1/v360/init.mp4' || /\/v360\/init(_\d)?\.mp4$/.test(c.path)));
  await sleep(500);
  const views = await w.h.db.prepare("SELECT SUM(n) AS n FROM film_views WHERE slug = 'hekayet-ab'").first();
  assert.equal(views.n, 1);
  // pause and play again: still one
  await page.click('.fp-btn--main'); await sleep(300); await page.click('.fp-btn--main'); await sleep(800);
  assert.equal((await w.h.db.prepare("SELECT SUM(n) AS n FROM film_views WHERE slug = 'hekayet-ab'").first()).n, 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// the home page (approved shots 50/51): the first slide, the chip, the section under «خدماتنا»; nothing while closed
test('the home page: the church slide first, the chip, its section; none of it while OUR_CHURCH = 0', async () => {
  for (const church of [false, true]) {
    await sw({ church, films: false });
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.setRequestInterception(true);
    page.on('request', r => (r.url().startsWith(PROD) ? r.abort() : r.continue()));
    await prime(page, w.API, { extra: church ? {} : { 'church.on': '0' } });
    await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('athanasios:intro', '1'); } catch { /* fine */ } });
    await page.goto(w.LOCAL + '/index.html', { waitUntil: 'networkidle0' });
    await sleep(1500);
    if (!church) {
      assert.equal(await page.$('#p7c'), null);
      assert.equal(await page.$('.p7-slide'), null);
    }
    else {
      await page.waitForSelector('#p7c', { timeout: 10000 });
      // «خبزنا اليومي» goes first by default (bread_slide); the church's is the first after it
      const first = await page.$eval('.s2-sugg__track', t => [...t.children].find(s => !s.classList.contains('br-slide')).className);
      assert.match(first, /p7-slide/);
      assert.match(await page.$eval('.p7-slide .featured__title a', a => a.getAttribute('href')), /our-church\/$/);
      assert.match(await page.$eval('.s2-chips', c => c.firstElementChild.textContent), /كنيستنا/);
      assert.equal(await page.$$eval('#p7c .p7c__doors a', l => l.length), 4);
      assert.match(await page.$eval('#p7c .p7c__next', n => n.textContent), /أبي سيفين/);
      if (process.env.CHURCH_SHOTS) await page.screenshot({ path: '../docs/daily-bread/saints/p7/shots/home-built-m.png', fullPage: true });
    }
    assert.equal(await noScroll(page), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

// the «كنيستنا» tab of «خبزنا اليومي» (approved shot 08-tab): «اعرف أكتر عن كنيستنا» under «مناسباتنا الجاية»
test('the «كنيستنا» tab: the card to the page, only while OUR_CHURCH = 1', async () => {
  await w.setting('BREAD_MODULE', '1');
  await w.setting('BREAD_OCCASIONS', '1');
  for (const church of [false, true]) {
    await sw({ church, films: false });
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.setRequestInterception(true);
    page.on('request', r => (r.url().startsWith(PROD) ? r.abort() : r.continue()));
    await prime(page, w.API, { extra: { 'bread.fx': 'off', ...(church ? {} : { 'church.on': '0' }) } });
    await page.goto(w.LOCAL + '/daily-bread/?s=church&from=signin', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('.br-intro'), { timeout: 15000 });
    await page.waitForSelector('main.ch', { timeout: 20000 });
    await sleep(1200);
    if (!church) assert.equal(await page.$('.oc-more'), null);
    else {
      await page.waitForSelector('.oc-more', { timeout: 8000 });
      assert.match(await page.$eval('.oc-more', a => a.getAttribute('href')), /our-church\/$/);
      assert.match(await page.$eval('.oc-more', a => a.textContent), /تاريخ وحكاية كنيستنا/);
      if (process.env.CHURCH_SHOTS) { await page.$eval('.oc-more', n => n.scrollIntoView({ block: 'center' })); await sleep(300); await page.screenshot({ path: '../docs/daily-bread/saints/p7/shots/tab-built-m.png' }); }
    }
    assert.equal(await noScroll(page), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('gate audio plays on first tap after visiting other pages with active sw.js and HTTP 206 range responses', async () => {
  await w.setting('BREAD_MODULE', '1');
  await sw({ church: true, films: false });
  for (const width of [390, 1280]) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const errors = [];
    const mediaResponses = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
    page.on('response', res => {
      if (res.url().includes('mercurius-open.')) mediaResponses.push({ url: res.url(), status: res.status() });
    });
    await page.setViewport({ width, height: width < 700 ? 844 : 900, isMobile: width < 700, hasTouch: width < 700 });
    await page.setRequestInterception(true);
    page.on('request', r => (r.url().startsWith(PROD) ? r.abort() : r.continue()));
    await prime(page, w.API, { extra: { 'bread.fx': 'off' } });

    // 1) Visit daily-bread first so /sw.js is registered and controlling the scope
    await page.goto(w.LOCAL + '/daily-bread/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => navigator.serviceWorker.controller != null, { timeout: 15000 });

    // 2) Navigate to /our-church/ and verify first-tap playback under active SW + 206
    await page.evaluateOnNewDocument(() => {
      const original = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) {
        if (this.tagName === 'AUDIO') window.__gateAudio = this;
        return original.apply(this, args);
      };
    });
    await page.goto(w.LOCAL + '/our-church/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ak-gate__go', { visible: true, timeout: 15000 });
    await sleep(500);
    await page.click('.ak-gate__go');
    await page.waitForFunction(() => document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 10000 });
    await page.waitForFunction(() => window.__gateAudio && !window.__gateAudio.paused && window.__gateAudio.currentTime > 0.1, { timeout: 5000 });
    assert.ok(w.requests.some(p => p.includes('mercurius-open.m4a')) || mediaResponses.some(r => r.url.includes('mercurius-open.m4a') && (r.status === 200 || r.status === 206)), 'm4a loaded');

    // 3) Leave /our-church/ and go back (browser back), then forward -> first-tap still works
    await page.goto(w.LOCAL + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ak-gate__go', { visible: true, timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 5000 });
    await sleep(400);
    await page.click('.ak-gate__go');
    await page.waitForFunction(() => document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 10000 });
    await page.waitForFunction(() => window.__gateAudio && !window.__gateAudio.paused && window.__gateAudio.currentTime > 0.1, { timeout: 5000 });

    await page.goForward({ waitUntil: 'domcontentloaded' });
    await sleep(300);
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ak-gate__go', { visible: true, timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 5000 });
    await sleep(500);
    await page.click('.ak-gate__go');
    await page.waitForFunction(() => document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 10000 });
    await page.waitForFunction(() => window.__gateAudio && !window.__gateAudio.paused && window.__gateAudio.currentTime > 0.1, { timeout: 5000 });

    // 4) Reload /our-church/ -> first-tap still works
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ak-gate__go', { visible: true, timeout: 15000 });
    await sleep(500);
    await page.click('.ak-gate__go');
    await page.waitForFunction(() => document.querySelector('.ak-gate')?.classList.contains('is-playing'), { timeout: 10000 });
    await page.waitForFunction(() => window.__gateAudio && !window.__gateAudio.paused && window.__gateAudio.currentTime > 0.1, { timeout: 5000 });

    assert.deepEqual(errors, [], `width ${width}: ${errors.join('; ')}`);
    await ctx.close();
  }
});
