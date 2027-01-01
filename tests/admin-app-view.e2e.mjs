// «أندرويد» in the admin: every preview is the app itself (admin/app-view/, the app built for the browser) with the draft in it
// (apps-script/AdminAppView.html). Two worlds: the demo studio on the real Worker with the admin's own CSP (home, the whole
// draft, a card being written, a competition tried to its marked end, the bell), and the fake Apps Script world with the mocked
// bread routes (a service page, an event, an occasion, a feast, a day of a new file).
//
// Run: cd tools && node --experimental-sqlite --test --test-concurrency=1 ../tests/admin-app-view.e2e.mjs
// Pictures to look at: APP_SHOTS=1 → tools/.cache/admin-app-view/

import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { createSiteServer, interceptGoogle, TEST_API, TEST_CLIENT, TEST_FALLBACK } from '../tools/lib/admin-server.mjs';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';
import { compWorld, adminApi, wallAt, webp } from './fakes/comp.mjs';
import { createBreadWorker, WORKER_URL } from './fakes/bread-worker.mjs';
import { cairoDay } from '../worker/src/bread/model.js';

const puppeteer = createRequire(`${ROOT}tools/package.json`)('puppeteer-core');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const SHOTS = `${ROOT}tools/.cache/admin-app-view/`;
const PORT = 4771;
const LOCAL = `http://127.0.0.1:${PORT}`;
const TODAY = cairoDay();
if (process.env.APP_SHOTS) mkdirSync(SHOTS, { recursive: true });

/* what the app told the admin it shows, and what it asked for */
const hear = page => page.evaluate(() => {
  window.heard = { shown: [], asked: [] };
  addEventListener('message', e => {
    if (e.data && e.data.type === 'athanasios:app-shown') heard.shown.push(e.data.route);
    if (e.data && e.data.type === 'athanasios:app-ask') heard.asked.push(`${e.data.method} ${e.data.path}`);
  });
  A.setPlace('android');
});
async function shown(page, route, name, scope = '') {
  const before = await page.evaluate(() => heard.at || 0);
  const ok = await page.waitForFunction((r, n, s) => {
    const all = document.querySelectorAll(s + ' .app-view__status');
    const said = all[all.length - 1];
    return said && /--error/.test(said.className) ? 'error: ' + said.textContent : heard.shown.slice(n).some(x => x === r) && said && /--ok/.test(said.className) ? 'ok' : null;
  }, { timeout: 60000, polling: 100 }, route, before, scope).then(h => h.jsonValue());
  assert.equal(ok, 'ok');
  await page.evaluate(() => { heard.at = heard.shown.length; });
  if (process.env.APP_SHOTS) { await page.evaluate(() => { const all = document.querySelectorAll('.app-view'); all[all.length - 1].scrollIntoView({ block: 'center' }); }); await sleep(1800); await page.screenshot({ path: `${SHOTS}${name}.png` }); }
}
const asked = page => page.evaluate(() => heard.asked);
const inApp = page => page.frames().filter(f => f.url().includes('/app-view/')).pop();

test('the demo studio under the real rules: home, the draft, a card being written, a competition to its mark, the bell', async () => {
  const studio = await openStudio({ port: 4772 });
  try {
    const page = await studio.adminPage('d');
    const refused = [];
    page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) refused.push(m.text()); });
    await hear(page);

    await page.evaluate(() => A.go('home'));
    await shown(page, '/', 'home');
    await page.evaluate(() => A.openPreview());
    await shown(page, '/', 'sheet', '.sheet');
    assert.equal(await page.$eval('.sheet .preview-site', n => n.hidden), true, 'the site waits for its own button');
    await page.evaluate(() => A.closeSheet());

    await page.evaluate(() => A.go('content', 'news'));
    await sleep(500);
    await page.evaluate(() => A.editors.news(A.state.draft.news[0]));
    await shown(page, '/news', 'news', '.sheet');
    await page.evaluate(() => {
      const i = [...document.querySelectorAll('.sheet input')].find(x => x.value.includes('مثال'));
      i.value = 'عنوان بيتكتب دلوقتي';
      i.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await shown(page, '/news', 'news-typed', '.sheet');
    await page.evaluate(() => { A.dirty = false; A.closeSheet(); });

    const comp = await page.evaluate(async () => (await A.call('apiComps')).comps[0]);
    await page.evaluate(id => A.compOpen(id, 'preview'), comp.id);
    await shown(page, `/comps/${comp.slug}`, 'comp');
    assert.ok(!(await asked(page)).some(a => /^POST .*(talk|book|comp\/submit)/.test(a)), 'nothing is sent by looking');
    // tried to its end, through the questions the app itself asks
    const graded = await inApp(page).evaluate(async id => {
      const ask = (path, body) => new Promise(done => {
        const key = 'test' + Math.random();
        addEventListener('message', function got(e) { if (e.data && e.data.id === key) { removeEventListener('message', got); done({ status: e.data.data.status, ...JSON.parse(e.data.data.json) }); } });
        parent.postMessage({ type: 'athanasios:app-ask', id: key, method: 'POST', path, body: JSON.stringify(body) }, location.origin);
      });
      const start = await ask('/v1/comp/start', { compId: id, clientKey: 'k' });
      const end = await ask('/v1/comp/submit', { compId: id, answers: {} });
      const other = await ask('/v1/book/submit', {});
      return { start, end, other };
    }, comp.id);
    assert.equal(graded.start.questions.length > 0, true);
    assert.equal(graded.end.ok, true);
    assert.equal(typeof graded.end.receipt, 'string');
    assert.equal(graded.other.status, 403, 'a booking is not taken in a preview');
    for (const state of ['scheduled', 'closed']) {
      await page.evaluate(s => document.querySelector(`.comp-preview__tools input[value="${s}"]`).click(), state);
      await shown(page, `/comps/${comp.slug}`, `comp-${state}`);
    }

    await page.evaluate(() => A.openPreview()).then(() => shown(page, '/', 'sheet-again', '.sheet'));
    await page.evaluate(() => [...document.querySelectorAll('.sheet .app-view .segment')].pop().click());
    await sleep(600);
    if (process.env.APP_SHOTS) await page.screenshot({ path: `${SHOTS}sheet-light.png` });
    await page.evaluate(() => { [...document.querySelectorAll('.sheet .segment')].find(b => b.textContent.includes('موبايل')).click(); });
    await page.waitForFunction(() => /--ok/.test(document.querySelector('.preview-site .preview-status').className), { timeout: 20000 });
    await page.evaluate(() => A.closeSheet());

    // a message written by hand, as the app's own bell will hold it
    await page.evaluate(() => A.go('greetings', 'greetwrite'));
    await page.waitForSelector('.greet-compose');
    await page.$eval('.greet-compose input[type="text"]', n => { n.value = 'رسالة من الخدام'; n.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.$eval('.greet-compose textarea', n => { n.value = 'كل سنة وانتوا طيبين.'; n.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.$eval('[data-act="app-bell"]', n => n.click());
    await shown(page, '/notes', 'bell', 'dialog');
    await page.evaluate(() => document.querySelector('dialog[open] .btn--primary').click());

    // on the site's side nothing of it is there
    await page.evaluate(async () => { A.dirty = false; await A.setPlace('site'); await A.go('home'); });
    await sleep(400);
    assert.equal(await page.$('#view .app-view'), null);
    assert.deepEqual(refused, [], 'the admin\'s rules let the app run');
  }
  finally { await studio.close(); }
});

test('the other places: a service page, an event, an occasion, a feast, a day of a new file, a notification', async () => {
  const world = compWorld();
  const call = adminApi(world);
  const admin = world.gs.adminEmails_ ? world.gs.adminEmails_()[0] : 'mina.servant@example.com';
  world.gs.SESSION_STALE_SECONDS = 0;
  const cover = call('apiUploadMedia', { full: webp(7).toString('base64'), thumb: webp(7).toString('base64'), mime: 'image/webp', width: 1280, height: 720, alt: 'صورة' }).media;
  const made = call('apiPageSave', null, { slug: 'black-theatre', title: 'المسرح الأسود', tagline: 'عروض بالنور والضلمة', description: 'فريق المسرح الأسود في الأسرة.', cover: cover.id, cardType: 'black-theatre', teamMessage: 'عايز انضم', home: { show: true } });
  const trip = call('apiEventSave', null, { slug: 'alex-trip', kind: 'trip', title: 'رحلة إسكندرية', summary: 'يوم على البحر', body: 'التفاصيل كلها هنا.', cover: cover.id,
    startAt: wallAt(world, 4320), endAt: wallAt(world, 4920), locationName: 'إسكندرية', booking: { opensAt: wallAt(world, -60), closesAt: wallAt(world, 2880), capacity: 50,
      pricing: { mode: 'group', categories: [{ label: 'الحاجز', price: 1500 }] }, payment: { mode: 'installments', minFirst: 500 } }, home: { show: true } });

  const fake = createBreadWorker({ origin: LOCAL, today: TODAY, admin });
  fake.state.settings.saints = true;
  const month = TODAY.slice(0, 7);
  const opt = n => ({ title: `رسالة ${n}`, verseRef: 'يوحنا ٣: ١٦', readingRef: 'يوحنا ٣: ١٤-١٨', meditation: `كلمة تجربة لليوم ${n}.`, sourceUrl: `https://st-takla.org/x-${n}.html` });
  const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const feasts = [{ date: TODAY, on: true, name: 'القديس أثناسيوس', title: 'تذكار القديس أثناسيوس', word: 'كلمة عنه.', sourceUrl: 'https://st-takla.org/k.html', img: null }];
  const next = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7);
  fake.state.suggest = Object.fromEntries([month, next].map(m => [m, { schema: 2, month: m, made: 'x', days: Array.from({ length: last }, (_, i) => ({ n: i + 1, pick: 0, options: [opt(i + 1)] })).slice(0, new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate()), feasts: m === month ? feasts : [] }]));
  fake.state.feasts = { [month]: feasts };

  const server = createSiteServer({ world: { issueToken: c => world.issueToken(c), get github() { return world.github; } },
    config: () => ({ apiUrl: TEST_API, clientId: TEST_CLIENT, fallbackUrl: TEST_FALLBACK, timing: { gisSlow: 700, gisFail: 2500, button: 3000, silent: 1500, slow: 900, fail: 4000, render: 8000, beat: 900, beatFail: 2500 }, workerUrl: WORKER_URL }),
    claims: () => ({ email: admin }) });
  await new Promise(done => server.listen(PORT, '127.0.0.1', done));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage();
    const problems = [];
    const sent = [];
    page.on('pageerror', e => problems.push(e.message));
    await page.setViewport({ width: 1440, height: 900 });
    const head = { 'access-control-allow-origin': LOCAL, 'access-control-allow-headers': 'authorization, content-type, idempotency-key, accept, x-edit-session' };
    await interceptGoogle(page, { post: body => world.post(body) }, { handle: async request => {
      const url = request.url();
      if (url.startsWith(WORKER_URL + '/v1/admin/bread/')) return fake.handle(request);
      if (url.startsWith(WORKER_URL) && request.method() === 'POST' && !url.includes('/v1/admin/')) sent.push(url);
      if (url.startsWith(WORKER_URL)) return request.method() === 'OPTIONS' ? { status: 204, headers: head } : { status: 404, headers: { ...head, 'content-type': 'application/json' }, body: '{"ok":false,"code":"not_found","message":"x"}' };
      return null;
    } });
    await page.goto(`${LOCAL}/admin/`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.gis-stub');
    await page.click('.gis-stub');
    await page.waitForFunction(() => window.A && A.state && !document.getElementById('shell').hidden && A.bread && A.bread.programs, { timeout: 15000 });
    await hear(page);

    const eye = async (sub, title) => {
      await page.evaluate(s => A.go('pages', s), sub);
      await page.waitForFunction(t => document.querySelector('#view').textContent.includes(t), { timeout: 8000 }, title);
      await sleep(400);
      await page.evaluate(() => { const more = document.querySelector('#view .p8-iconbtn'); const b = [...document.querySelectorAll('#view button')].find(x => x.textContent.trim() === 'معاينة'); if (b) b.click(); else if (more) more.click(); });
      await sleep(300);
      await page.evaluate(() => { if (document.querySelector('.sheet .app-view')) return; const item = [...document.querySelectorAll('.menu button, [role="menuitem"]')].find(x => x.textContent.trim() === 'معاينة'); if (item) item.click(); });
    };
    await eye('svcpages', 'المسرح الأسود');
    await shown(page, `/services/${made.page.slug}`, 'page', '.sheet');
    await page.evaluate(() => A.closeSheet());
    await eye('events', 'رحلة إسكندرية');
    await shown(page, `/events/${trip.event.slug}`, 'event', '.sheet');
    await page.evaluate(() => A.closeSheet());

    await page.evaluate(() => A.go('bread', 'breadoccasions'));
    await page.waitForSelector('[data-occasion="ordination2021"]', { timeout: 15000 });
    await page.evaluate(() => document.querySelector('[data-occasion="ordination2021"] .oca-row__acts .btn').click());
    await shown(page, '/occasions', 'occasion', 'dialog');
    await page.evaluate(() => document.querySelector('dialog[open] .btn--primary').click());

    await page.evaluate(() => A.go('bread', 'breadfeasts'));
    await shown(page, '/bread', 'feast');

    await page.evaluate(() => A.go('bread', 'breadnew'));
    await page.waitForSelector('[data-act="bread-takla"]', { timeout: 15000 });
    await page.click('[data-act="bread-takla"]');
    await page.waitForSelector('.ba-table tr[data-n]', { timeout: 20000 });
    await shown(page, '/bread', 'day');
    await page.evaluate(() => document.querySelector('.ba-table tr[data-n="3"]').click());
    await shown(page, '/bread', 'day-3');
    // what the app would send (a day opened) is answered here and goes nowhere
    assert.ok((await asked(page)).some(a => a.startsWith('POST /v1/bread/')), 'the app did try');
    assert.deepEqual(sent, [], 'nothing leaves the preview');
    assert.deepEqual(problems, []);
  }
  finally { await browser.close(); await new Promise(done => server.close(done)); }
});
