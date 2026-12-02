// P7 — «الصور والملفات ← الأفلام» and the two switches in «خبزنا اليومي ← الإعدادات» (apps-script/AdminFilms.html,
// AdminBread.html → admin/; the approved preview docs/daily-bread/saints/p7/admin.js m=list, m=files): the real admin in
// Chrome (its CSP), the Worker faked (tests/fakes/bread-worker.mjs + the films routes here, as worker/src/films/admin.js).
//   the tab beside «مكتبة الصور» · the film: state, files, views; publish, and «وقف النشر» after a question · the FILMS
//   switch (the same as in the settings) · the files by quality · the settings' «حول كنيستنا» and «الأفلام» rows ·
//   phone and desktop, no sideways scroll, no CSP refusals
// Run: cd tools && node --test --test-concurrency=1 ../tests/films-admin.e2e.mjs
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { createSiteServer, interceptGoogle, TEST_API, TEST_CLIENT, TEST_FALLBACK } from '../tools/lib/admin-server.mjs';
import { createWorld } from './fakes/gas.mjs';
import { createBreadWorker, WORKER_URL } from './fakes/bread-worker.mjs';
import { cairoDay } from '../worker/src/bread/model.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const PORT = 4759;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SITE = 'https://stathanasiosyouth.github.io';
const ADMIN = 'mina.servant@example.com';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TIMING = { gisSlow: 700, gisFail: 2500, button: 3000, silent: 1500, slow: 900, fail: 4000, render: 8000, beat: 900, beatFail: 2500 };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let world, server, browser, fake, films;
function freshWorld() {
  world = createWorld({ owner: ADMIN, executeAs: 'USER_DEPLOYING' });
  world.as(ADMIN).gs.setup();
  world.properties.set('GITHUB_TOKEN', 'test-token');
  world.properties.set('GITHUB_REPO', 'StAthanasiosYouth/StAthanasiosYouth.github.io');
  world.properties.set('SITE_URL', `${SITE}/`);
  world.properties.set('ADMIN_CLIENT_ID', TEST_CLIENT);
  world.properties.set('ADMIN_EMAILS', ADMIN);
  world.properties.set('WORKER_SYNC_SECRET', 's'.repeat(48));
  world.properties.set('ADMIN_NAMES', JSON.stringify({ [ADMIN]: 'مينا' }));
  world.gs.SESSION_STALE_SECONDS = 0;
  world.as('');
}
const FILES = [['master.m3u8', 420], ['teaser-720.mp4', 17.6e6], ['teaser-480.mp4', 7.2e6]];
for (const [q, seg] of [['v1080', 4.1e6], ['v720', 2.4e6], ['v540', 1.4e6], ['v360', 0.7e6]]) {
  FILES.push([q + '/index.m3u8', 30000], [q + '/init_0.mp4', 900]);
  for (let i = 0; i < 590; i++) FILES.push([`${q}/seg_${String(i).padStart(3, '0')}.m4s`, seg]);
}
function freshWorker() {
  fake = createBreadWorker({ origin: LOCAL, today: cairoDay(), admin: ADMIN });
  films = { status: 'draft', calls: [] };
  return fake;
}
const cors = { 'access-control-allow-origin': LOCAL, 'content-type': 'application/json' };
function filmsReply() {
  const bytes = FILES.reduce((n, f) => n + f[1], 0);
  return { films: [{ slug: 'hekayet-ab', title: 'حكاية أب', ver: 'v1', status: films.status, duration: 3536, files: FILES.length, bytes, updated_at: 0, updated_by: ADMIN, today: 23, total: 140 }],
    switches: { films: !!fake.state.settings.films, church: !!fake.state.settings.church }, watch: 80, day: cairoDay() };
}
async function handle(request) {
  const url = request.url();
  if (fake && url.startsWith(WORKER_URL + '/v1/admin/bread/')) return fake.handle(request);
  if (url.startsWith(WORKER_URL + '/v1/admin/films')) {
    if (request.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-origin': LOCAL, 'access-control-allow-headers': 'authorization, content-type, idempotency-key, accept, x-edit-session', 'access-control-allow-methods': 'GET, POST' }, body: '' };
    const path = new URL(url).pathname;
    films.calls.push(request.method() + ' ' + path);
    if (request.method() === 'GET' && path === '/v1/admin/films') return { status: 200, headers: cors, body: JSON.stringify({ ok: true, ...filmsReply() }) };
    if (request.method() === 'GET' && path === '/v1/admin/films/hekayet-ab/files') return { status: 200, headers: cors, body: JSON.stringify({ ok: true, prefix: 'films/hekayet-ab/v1/', files: FILES }) };
    if (request.method() === 'POST' && path === '/v1/admin/films/hekayet-ab') { films.status = JSON.parse(request.postData()).status; return { status: 200, headers: cors, body: JSON.stringify({ ok: true, ...filmsReply() }) }; }
  }
  if (url.startsWith(WORKER_URL)) {
    if (request.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-origin': LOCAL, 'access-control-allow-headers': 'authorization, content-type, idempotency-key, accept, x-edit-session', 'access-control-allow-methods': 'GET, POST' }, body: '' };
    return { status: 404, headers: cors, body: JSON.stringify({ ok: false, code: 'not_found', message: 'x' }) };
  }
  return null;
}

test.before(async () => {
  freshWorld();
  server = createSiteServer({
    world: { issueToken: c => world.issueToken(c), get github() { return world.github; } },
    config: () => ({ apiUrl: TEST_API, clientId: TEST_CLIENT, fallbackUrl: TEST_FALLBACK, timing: TIMING, workerUrl: WORKER_URL }),
    claims: () => ({ email: ADMIN })
  });
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
test.after(async () => {
  await browser?.close();
  await new Promise(resolve => (server ? server.close(resolve) : resolve()));
});

async function open({ viewport = DESKTOP } = {}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('console', m => console.log('CON', m.type(), m.text().slice(0, 200)));
  page.on('console', message => { if (/Content Security Policy|Refused to/i.test(message.text())) problems.push(`csp: ${message.text()}`); });
  page.on('dialog', async dialog => { problems.push(`native ${dialog.type()}`); await dialog.dismiss(); });
  await page.setViewport(viewport);
  await interceptGoogle(page, { post: body => world.post(body) }, { handle });
  await page.goto(`${LOCAL}/admin/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.gis-stub');
  await page.click('.gis-stub');
  await page.waitForFunction(() => window.A && A.state && !document.getElementById('shell').hidden, { timeout: 15000 });
  await page.waitForFunction(() => A.AREAS.some(a => a.key === 'media' && a.subs && a.subs.some(s => s.key === 'films')), { timeout: 8000 });
  return { context, page, problems };
}
async function goFilms(page) {
  await page.evaluate(() => A.go('media', 'films'));
  await page.waitForSelector('.fm-admin .fm-film', { timeout: 8000 });
  await sleep(300);
}
const tabs = page => page.$$eval('#subtabs .tab', nodes => nodes.map(n => n.textContent.trim()));
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

test('«الأفلام» beside «مكتبة الصور»: the film, publish, «وقف النشر» after a question, the FILMS switch', async () => {
  freshWorker();
  const d = await open();
  await goFilms(d.page);
  assert.deepEqual(await tabs(d.page), ['مكتبة الصور', 'الأفلام']);
  const row = await text(d.page, '.fm-film');
  assert.match(row, /حكاية أب/);
  assert.match(row, /الملفات كاملة ✓/);
  assert.match(row, /58:56 · ١٨ فصل · ٤ جودات/);
  assert.match(row, /مسودة/);
  assert.match(row, /مقفول: المفتاح FILMS/);
  assert.match(await text(d.page, '.fm-meter'), /٢٣ من ٨٠/);
  if (process.env.FILMS_SHOTS) { await sleep(2500); await d.page.screenshot({ path: process.env.FILMS_SHOTS + '/admin-films.png' }); }
  // publish: from the film's own screen («افتح»)
  await d.page.click('[data-act="film-open"]');
  await d.page.waitForSelector('[data-act="film-publish"]', { timeout: 8000 });
  await d.page.$eval('[data-act="film-publish"]', b => b.click());   // the screen draws again when its files come in: the button there now
  await d.page.waitForFunction(() => /^منشور/.test(document.querySelector('.fm-head .card__hint').textContent), { timeout: 8000 });
  assert.ok(films.calls.includes('POST /v1/admin/films/hekayet-ab'));
  // unpublish asks first
  await d.page.$eval('[data-act="film-publish"]', b => b.click());   // the screen draws again when its files come in: the button there now
  await d.page.waitForSelector('dialog[open] .modal__actions .btn', { timeout: 5000 });
  assert.match(await text(d.page, 'dialog[open]'), /توقف نشر «حكاية أب»/);
  await d.page.click('dialog[open] .modal__actions .btn');
  await d.page.waitForFunction(() => /^مسودة/.test(document.querySelector('.fm-head .card__hint').textContent), { timeout: 8000 });
  assert.equal(films.status, 'draft');
  await d.page.click('.fm-head .btn--ghost');
  await d.page.waitForSelector('.fm-film', { timeout: 8000 });
  // the switch: the same setting as «خبزنا اليومي ← الإعدادات»
  await d.page.click('[data-act="films-switch"]');
  await d.page.waitForFunction(() => /شغال على الموقع/.test(document.querySelector('.fm-film').textContent), { timeout: 8000 });
  assert.equal(fake.state.settings.films, true);
  assert.equal(await sideScroll(d.page), false);
  assert.deepEqual(d.problems, []);
  await d.context.close();
});

test('the files: by quality, the list and the promo; how to upload', async () => {
  freshWorker();
  for (const vp of [DESKTOP, PHONE]) {
    const d = await open({ viewport: vp });
    await goFilms(d.page);
    await d.page.click('[data-act="film-open"]');
    await d.page.waitForFunction(() => document.querySelectorAll('.fm-admin .p8-list .p8-item').length >= 7, { timeout: 8000 });
    const items = await d.page.$$eval('.fm-admin .p8-list .p8-item b', n => n.map(x => x.textContent.trim()));
    assert.deepEqual(items.slice(0, 4), ['1080p', '720p', '540p', '360p']);
    assert.ok(items.includes('القايمة الرئيسية') && items.includes('البرومو ٧٢٠p'), JSON.stringify(items.slice(4)));
    assert.match(await text(d.page, '.fm-steps'), /film-upload\.mjs hekayet-ab/);
    assert.equal(await sideScroll(d.page), false);
    assert.deepEqual(d.problems, []);
    await d.context.close();
  }
});

test('«خبزنا اليومي ← الإعدادات»: «حول كنيستنا» and «الأفلام» rows (the Primary Admin\'s switches)', async () => {
  freshWorker();
  const d = await open();
  await d.page.evaluate(() => A.go('bread', 'breadsettings'));
  await d.page.waitForFunction(() => A.bread && A.bread.programs, { timeout: 8000 });
  await d.page.evaluate(() => A.render());
  await d.page.waitForSelector('[data-act="bread-church-switch"]', { timeout: 8000 });
  // the switches are the Primary Admin's: off for anyone else
  assert.equal(await d.page.$eval('[data-act="bread-church-switch"] input', i => i.disabled), !(await d.page.evaluate(() => !!(A.access && A.access.primary))));
  await d.page.evaluate(() => { A.access = Object.assign({}, A.access || {}, { primary: true }); A.render(); });
  await d.page.waitForFunction(() => !document.querySelector('[data-act="bread-church-switch"] input').disabled, { timeout: 4000 });
  assert.ok(await d.page.$('[data-act="bread-films-switch"]'));
  await d.page.$eval('[data-act="bread-church-switch"] input', i => i.click());
  await d.page.waitForFunction(() => /مفتوحة: الصفحة/.test(document.querySelector('[data-act="bread-church-switch"]').textContent), { timeout: 8000 });
  assert.equal(fake.state.settings.church, true);
  // the section itself is a switch too (owner 2026-12-03), and the home slide's place and card rows are there
  assert.ok(await d.page.$('[data-act="bread-slide-place"]'));
  assert.ok(await d.page.$('[data-act="bread-home-card"]'));
  await d.page.$eval('[data-act="bread-module-switch"] input', i => i.click());
  await d.page.waitForFunction(() => /مفتوح للشباب/.test(document.querySelector('[data-act="bread-module-switch"]').textContent), { timeout: 8000 });
  assert.equal(fake.state.settings.module, true);
  assert.deepEqual(d.problems, []);
  await d.context.close();
});
