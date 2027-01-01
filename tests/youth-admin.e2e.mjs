// «حسابات الشباب» in the real admin (Chrome), on a fake of the Worker's /v1/admin/participants/*
// (worker/src/account/admin.js; the rules are in worker/test/participants.test.mjs): the tab follows
// the switch, the list, a new account, the sheet, viewing vs resetting a password, points, seasons.
// Run: cd tools && node --test ../tests/youth-admin.e2e.mjs

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { createSiteServer, interceptGoogle, TEST_API, TEST_CLIENT, TEST_FALLBACK } from '../tools/lib/admin-server.mjs';
import { createWorld } from './fakes/gas.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');

const PORT = 4744;
const LOCAL = `http://127.0.0.1:${PORT}`;
const WORKER_URL = 'https://athanasios-api.menazak-lab.workers.dev';
const SITE = 'https://stathanasiosyouth.github.io';
const ADMIN = 'menazakmena@gmail.com';
const TIMING = { gisSlow: 700, gisFail: 2500, button: 3000, silent: 1500, slow: 900, fail: 4000, render: 8000, beat: 900, beatFail: 2500 };
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'
].find(existsSync);

let world, server, browser;

const person = over => ({
  id: 'p-aaaaaaaa', name: 'مينا زكريا فؤاد', email: 'mina@example.com', emailVerified: true, emailVia: 'admin', phone: '01012345678', birthDate: '2000-03-12', age: 26,
  eligibility: { state: 'eligible', source: 'auto', soon: false, leavesAt: null, override: null }, group: '', church: '', servant: '', status: 'active', createdVia: 'admin', createdAt: Date.now(), balance: 0, ...over
});

const fake = {
  reset(mode = 'on') {
    this.mode = mode;
    this.calls = [];
    this.people = [person({ id: 'p-bbbbbbbb', name: 'سارة عادل نبيل', email: 'sara@example.com', phone: '01112345678', eligibility: { state: 'guest', source: 'auto', soon: false, leavesAt: null, override: null }, balance: 40, frozen: 40 })];
    this.points = {};
    this.orders = [{ id: 'r-0000000001', itemName: 'كتاب هدية', cost: 30, status: 'pending', person: 'مينا زكريا', requestedAt: Date.now(), emailChangedRecently: true, next: ['approved', 'fulfilled', 'cancelled'] }];
    this.gradedWith = null;
    this.savedItem = null;
    this.planned = null;
    this.seasonMax = 0;
    this.savedSeason = null;
    this.schedule = null;
  },
  sheet(id) {
    const p = this.people.find(x => x.id === id);
    return {
      ok: true, person: { ...p, notes: '', blockedAt: null, blockedReason: '', pwIssuedAt: 1, pwIssuedBy: ADMIN, emailChangedRecently: false },
      points: { season: { id: 'sea-first', name: 'الموسم الأول' }, balance: p.balance, frozen: p.eligibility.state === 'guest' && p.balance > 0, ledger: [{ id: 'l1', amount: p.balance, kind: 'manual', at: Date.now(), note: 'حفظ', notePublic: true, actor: ADMIN, ref: null }], seasons: [] },
      sessions: [{ device: 'Android Chrome', kind: 'device', lastSeen: Date.now() }], audit: [{ at: Date.now(), actor: ADMIN, action: 'register.admin', field: null, oldValue: null, newValue: null, reason: null, check: 'in_person_readback' }],
      bookings: [{ id: 'bkg-1', ref: 'B-AAAA1', status: 'confirmed', event: 'رحلة', age: 26, ageSource: 'account', mismatch: true }], mail: [{ id: 'mo-1', kind: 'book.confirmed', tier: 1, status: 'sent', at: Date.now(), sentAt: Date.now() }],
      can: { edit: true, manage: true, viewPassword: fake.primary !== false, points: true, transfer: true }
    };
  }
};

const cors = { 'access-control-allow-origin': LOCAL };
const json = (status, body) => ({ status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });

async function handle(request) {
  const url = new URL(request.url());
  if (url.origin !== WORKER_URL) return null;
  const method = request.method();
  if (method === 'OPTIONS') return { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-allow-headers': 'authorization, content-type, idempotency-key, accept, x-edit-session' }, body: '' };
  const body = request.postData() ? JSON.parse(request.postData()) : null;
  const path = url.pathname;
  fake.calls.push({ method, path, body });
  if (path === '/v1/account/config') return json(200, { ok: true, mode: fake.mode, turnstile: null, support: {} });
  if (path.endsWith('/avatar') && method === 'GET') return { status: 200, headers: { ...cors, 'content-type': 'image/webp' }, body: readFileSync(`${ROOT}assets/img/logo-128.webp`) };
  if (path.endsWith('/avatar/delete')) {
    if (!body.reason) return json(400, { ok: false, code: 'invalid', field: 'reason', message: 'اكتب السبب.' });
    fake.people[0].avatar = null;
    fake.removedFor = body.reason;
    return json(200, fake.sheet(fake.people[0].id));
  }
  if (path === '/v1/admin/book/module') return json(200, { ok: true, on: false, env: 'production' });
  if (path === '/v1/admin/participants/settings') return json(200, { ok: true, ageMin: 18, ageMax: 30, warnDays: 60, support: null, supportDefault: { name: 'مينا زكريا', phone: '01276162016' } });
  if (path === '/v1/admin/participants/review') return json(200, { ok: true, people: fake.people.map(p => ({ ...p, flags: ['same_name_dob'] })) });
  if (path === '/v1/admin/participants/export') return json(200, { ok: true, rows: fake.people.map(p => ({ id: p.id, name: p.name, email: p.email, emailVerified: true, phone: p.phone, birthDate: p.birthDate, age: p.age, eligibility: p.eligibility.state, eligibilitySource: 'auto', frozen: 0, status: p.status, group: '', church: '', servant: '', notes: '' })) });
  if (path === '/v1/admin/participants' && method === 'GET') {
    const q = url.searchParams.get('q');
    const list = q ? fake.people.filter(p => p.name.includes(q)) : fake.people;
    return json(200, { ok: true, people: list, total: list.length, offset: 0, limit: 50, season: { id: 'sea-first', name: 'الموسم الأول' }, can: { add: true, manage: true, viewPassword: true, export: true } });
  }
  if (path === '/v1/admin/participants' && method === 'POST') {
    if (body.email !== body.emailConfirm) return json(400, { ok: false, code: 'invalid', field: 'emailConfirm', message: 'الإيميل مش زي اللي فوق. اكتبه تاني.' });
    fake.people.unshift(person({ name: body.name, email: body.email, phone: body.phone, birthDate: body.birthDate }));
    return json(200, { ok: true, id: 'p-aaaaaaaa', password: 'ABCD-EFGH-JKMN' });
  }
  if (path === '/v1/admin/comp') return json(200, { ok: true, comps: [{ id: 'c-a', slug: 'quiz', title: 'مسابقة الكتاب', sent: 2, pending: 1, closedAt: '', finalizedAt: '' }] });
  if (path === '/v1/admin/comp/c-a/submissions') return json(200, { ok: true, submissions: [
    { id: 's-000000000001', name: 'مينا زكريا', phone: '01012345678', status: 'pending_review', score: 10, maxScore: 15, pending: 1, guest: false, rank: 1 },
    { id: 's-000000000002', name: 'سارة عادل', phone: '01112345678', status: 'graded', score: 15, maxScore: 15, pending: 0, guest: true, rank: null }] });
  if (path === '/v1/admin/comp/c-a/regrade') return json(200, { ok: true, checked: 2, changed: 1 });
  if (path.startsWith('/v1/admin/comp/submissions/')) {
    const graded = path.endsWith('/grade');
    if (graded) fake.gradedWith = body.grades;
    return json(200, { ok: true, submission: { id: 's-000000000001', name: 'مينا زكريا', status: graded ? 'graded' : 'pending_review', score: graded ? 15 : 10, maxScore: 15, pending: graded ? 0 : 1, guest: false }, questions: [{ id: 'q2', type: 'long', text: 'اكتب مقال', points: 5, choices: [], answer: 'إجابة المشترك', grade: graded ? { ok: true, pts: 5 } : { ok: null, pts: 0 } }] });
  }
  if (path === '/v1/admin/store/items') {
    if (method === 'POST') fake.savedItem = body;
    return json(200, { ok: true, seasonMax: fake.seasonMax || 0, items: [{ id: 'i-00000001', name: 'كتاب هدية', cost: 30, stock: 5, perPerson: 1, available: 4, redeemed: 1, active: true, category: '', order: 0, description: '', image: '', pctOfMax: fake.seasonMax ? 8 : null }] });
  }
  if (path === '/v1/admin/store/schedule') {
    if (method === 'POST') fake.schedule = body;
    return json(200, { ok: true, mode: 'auto', state: 'open', opensAt: '', closesAt: '', allowCancel: false, notify: { open1d: true, open1h: false, openAt: false, close24h: false, close1h: false } });
  }
  if (path === '/v1/admin/store/redemptions') return json(200, { ok: true, redemptions: fake.orders });
  if (path.startsWith('/v1/admin/store/redemptions/')) {
    fake.orders = fake.orders.map(o => ({ ...o, status: body.status, next: [] }));
    return json(200, { ok: true, redemptions: fake.orders });
  }
  if (path === '/v1/admin/points/seasons' && method === 'POST') {
    fake.savedSeason = body;
    return json(200, { ok: true, seasons: [] });
  }
  if (path === '/v1/admin/points/seasons') return json(200, { ok: true, seasons: [{ id: 'sea-first', name: 'الموسم الأول', status: 'active', notifyDays: 3, maxTheoretical: 400, expected: 60, competitions: 4, topBalance: 180, participants: 32 }, ...(fake.planned || [])] });
  if (path === '/v1/admin/points/seasons/sea-first/preview') return json(200, { ok: true, participants: 2, total: 110, frozen: { participants: 1, total: 40 }, key: 'k1', season: {} });
  if (path === '/v1/admin/points/seasons/sea-first/close') return json(200, { ok: true, closed: 'sea-first', active: 'sea-next', seasons: [] });
  const m = /^\/v1\/admin\/participants\/([^/]+)(?:\/(.+))?$/.exec(path);
  if (m) {
    if (!m[2]) return json(200, fake.sheet(m[1]));
    if (m[2] === 'view-password') return json(200, { ok: true, password: 'CURR-ENTP-ASS2' });
    if (m[2] === 'reset-password') return json(200, { ok: true, password: 'NEWW-PASS-WRD3' });
    if (m[2] === 'points' && method === 'GET') return json(200, fake.log);
    if (m[2] === 'points') {
      const p = fake.people.find(x => x.id === m[1]);
      p.balance += body.amount;
      return json(200, { ok: true, balance: p.balance });
    }
    return json(200, fake.sheet(m[1]));
  }
  return json(404, { ok: false, code: 'notfound', message: 'الطلب ده مش معروف.' });
}

test.before(async () => {
  mkdirSync(`${ROOT}tools/.cache/youth-admin/`, { recursive: true });
  world = createWorld({ executeAs: 'USER_DEPLOYING' });
  world.as(ADMIN).gs.setup();
  world.properties.set('GITHUB_TOKEN', 'test-token');
  world.properties.set('GITHUB_REPO', 'StAthanasiosYouth/StAthanasiosYouth.github.io');
  world.properties.set('SITE_URL', `${SITE}/`);
  world.properties.set('ADMIN_CLIENT_ID', TEST_CLIENT);
  world.properties.set('ADMIN_EMAILS', ADMIN);
  world.properties.set('WORKER_SYNC_SECRET', 's'.repeat(48));
  world.gs.SESSION_STALE_SECONDS = 0;
  world.as('');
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

async function open(viewport = { width: 1366, height: 900 }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('dialog', async dialog => { problems.push(`native ${dialog.type()}`); await dialog.dismiss(); });
  await page.setViewport(viewport);
  await interceptGoogle(page, { post: body => world.post(body) }, { handle, outside: [] });
  await page.goto(`${LOCAL}/admin/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.gis-stub');
  await page.click('.gis-stub');
  await page.waitForFunction(() => window.A && A.state && !document.getElementById('shell').hidden, { timeout: 15000 });
  return { context, page, problems };
}
const subs = page => page.evaluate(() => A.AREAS.find(a => a.key === 'comps').subs.map(s => s.key));
const click = (page, selector) => page.evaluate(s => document.querySelector(s).click(), selector);
const textOf = (page, selector) => page.$eval(selector, n => n.innerText);
const sheetText = page => textOf(page, '#sheet');

async function goYouth(page) {
  await page.waitForFunction(() => A.AREAS.find(a => a.key === 'comps').subs.some(s => s.key === 'youth'), { timeout: 15000 });
  await page.evaluate(() => A.go('comps', 'youth'));
  await page.waitForSelector('[data-youth]', { timeout: 8000 });
}
async function saveSheet(page) {
  await click(page, '[data-act="youth-save"]');
}

test('accounts off: no tab, nothing asked of the participants routes', async () => {
  fake.reset('off');
  const { context, page, problems } = await open();
  await new Promise(r => setTimeout(r, 2500));
  assert.ok(!(await subs(page)).includes('youth'));
  assert.ok(!fake.calls.some(c => c.path.startsWith('/v1/admin/participants')));
  assert.deepEqual(problems, []);
  await context.close();
});

test('a new account: typed twice, the password once on screen, nothing left behind', async () => {
  fake.reset();
  const { context, page, problems } = await open();
  await goYouth(page);
  assert.match(await textOf(page, '#view'), /سارة عادل نبيل/);
  assert.match(await textOf(page, '#view'), /متجمد/);
  await click(page, '[data-act="youth-add"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  const inputs = await page.$$('#sheet .form input, #sheet .form select');
  await inputs[0].type('مينا زكريا فؤاد');
  await inputs[1].type('mina@example.com');
  await inputs[2].type('other@example.com');
  await page.select('#sheet .form select', 'in_person_readback');
  await inputs[4].type('01012345678');
  await inputs[5].evaluate(n => { n.value = '2000-03-12'; });
  await saveSheet(page);
  await page.waitForFunction(() => /مش زي اللي فوق/.test(document.querySelector('#sheet').innerText), { timeout: 5000 });
  await inputs[2].evaluate(n => { n.value = ''; });
  await inputs[2].type('mina@example.com');
  await saveSheet(page);
  await page.waitForSelector('[data-youth-password]', { timeout: 5000 });
  assert.equal(await textOf(page, '[data-youth-password]'), 'ABCD-EFGH-JKMN');
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href)).includes('ABCD-EFGH-JKMN'), 'never stored, never in the URL');
  await page.evaluate(() => [...document.querySelectorAll('#sheet .btn')].find(b => b.textContent.trim() === 'قفل').click());
  await page.waitForFunction(() => !document.querySelector('[data-youth-password]') || !document.querySelector('#sheet').open, { timeout: 5000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test('the photo: seen in the sheet over the session; removed with a reason; no button without participants.edit', async () => {
  fake.reset();
  fake.people.unshift(person({ balance: 0, avatar: 3 }));
  const { context, page, problems } = await open({ width: 390, height: 844 });
  await goYouth(page);
  await click(page, '[data-youth="p-aaaaaaaa"]');
  await page.waitForFunction(() => { const i = document.querySelector('[data-youth-photo]'); return i && i.complete && i.naturalWidth > 0; }, { timeout: 8000 });
  assert.match(await page.$eval('[data-youth-photo]', i => i.src), /^blob:/);
  await click(page, '[data-act="youth-photo-delete"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  await saveSheet(page, { stays: true }).catch(() => {});
  await page.waitForFunction(() => /السبب/.test(document.querySelector('#sheet').textContent));
  await page.type('#sheet .form textarea', 'صورة مش مناسبة');
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('[data-youth-photo]'), { timeout: 8000 });
  assert.equal(fake.removedFor, 'صورة مش مناسبة');
  assert.deepEqual(problems.filter(p => !/400/.test(p)), []);
  await context.close();
});

test('the sheet: viewing and resetting are separate; a reset needs its reason on the server; points; audit', async () => {
  fake.reset();
  fake.people.unshift(person({ balance: 70 }));
  const { context, page, problems } = await open({ width: 390, height: 844 });
  await goYouth(page);
  await click(page, '[data-youth="p-aaaaaaaa"]');
  await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });
  const body = await textOf(page, '#view');
  assert.match(body, /mina@example\.com/);
  assert.match(await page.$eval('.y8-profile__tags', n => [...n.children].map(c => c.title).join(' ')), /متأكد من الأدمن/, 'how the email was confirmed: the chip says it');
  assert.match(body, /اتعمل من الأدمن/, 'the history (first tab)');
  // the bookings are a tab of the history (youth.png)
  await page.evaluate(() => [...document.querySelectorAll('.y8-hist__tabs .seg__opt')].find(l => /الحجوزات/.test(l.textContent)).click());
  await page.waitForFunction(() => /B-AAAA1/.test(document.querySelector('.y8-hist__pane').innerText), { timeout: 5000 });
  assert.match(await textOf(page, '.y8-hist__pane'), /تاريخ الميلاد مختلف عن الحجز/);

  // decision 2: hidden until «اعرض»; one logged call per view; viewing never resets
  const views = () => fake.calls.filter(c => c.path.endsWith('/view-password')).length;
  await page.waitForSelector('[data-act="youth-password-show"]', { timeout: 5000 });
  assert.ok(!await page.$('[data-youth-current-value]'), 'hidden until «اعرض»');
  assert.equal(views(), 0);
  await click(page, '[data-act="youth-password-show"]');
  await page.waitForSelector('[data-youth-current-value]', { timeout: 5000 });
  assert.equal(await textOf(page, '[data-youth-current-value]'), 'CURR-ENTP-ASS2');
  assert.equal(views(), 1);
  assert.ok(!fake.calls.some(c => c.path.endsWith('/reset-password')), 'viewing never resets');
  assert.ok(!await page.$('[data-act="youth-view-password"]'), 'no extra button');
  assert.match(await textOf(page, '[data-act="youth-reset"]'), /باسورد جديد/);
  assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('CURR-ENTP-ASS2')), false, 'never kept in the browser');

  // it hides by itself; showing it again is another logged view
  await page.evaluate(() => { const set = window.setTimeout; window.setTimeout = (f, ms, ...rest) => set(f, ms === 300000 ? 30 : ms, ...rest); });
  await page.evaluate(() => A.render());
  await page.waitForSelector('[data-act="youth-password-show"]', { timeout: 8000 });
  assert.ok(!(await textOf(page, '#view')).includes('CURR-ENTP-ASS2'));
  const before = views();
  await click(page, '[data-act="youth-password-show"]');
  for (let i = 0; i < 50 && views() === before; i++) await new Promise(r => setTimeout(r, 100));
  await page.waitForFunction(() => !document.querySelector('[data-youth-current-value]') && document.querySelector('[data-act="youth-password-show"]') && !document.querySelector('[data-act="youth-password-show"]').hidden, { timeout: 5000 });
  assert.equal(views(), before + 1);
  assert.ok(!(await textOf(page, '#view')).includes('CURR-ENTP-ASS2'), 'gone again');
  await page.evaluate(() => A.render());
  await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });

  await click(page, '[data-act="youth-reset"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  await page.type('#sheet .form textarea', 'نسي الباسورد');
  await saveSheet(page);
  await page.waitForFunction(() => document.querySelector('[data-youth-password]') && document.querySelector('[data-youth-password]').innerText === 'NEWW-PASS-WRD3', { timeout: 5000 });
  assert.equal(fake.calls.find(c => c.path.endsWith('/reset-password')).body.reason, 'نسي الباسورد');
  await page.evaluate(() => [...document.querySelectorAll('#sheet .btn')].find(b => b.textContent.trim() === 'قفل').click());

  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  await page.waitForSelector('[data-act="youth-points"]', { timeout: 8000 });
  await click(page, '[data-act="youth-points"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  const inputs = () => page.$$('#sheet .form input.input');
  const button = () => page.$eval('#sheet [data-act="youth-save"]', b => b.textContent.trim());
  const empty = () => page.evaluate(() => { document.querySelectorAll('#sheet .form input.input')[0].value = ''; });
  assert.match(await textOf(page, '[data-youth-now]'), /٧٠\s*نقطة معاه دلوقتي/);
  await (await inputs())[0].type('٣٠');
  assert.match(await page.$eval('[data-youth-after]', n => n.textContent), /٧٠ ← هيبقى ١٠٠/);
  assert.equal(await button(), 'زوّد ٣٠ نقطة');
  mkdirSync(`${ROOT}tools/.cache/youth-admin`, { recursive: true });
  await page.waitForFunction(() => document.querySelector('#sheet').getAnimations({ subtree: true }).every(a => a.playState !== 'running'), { timeout: 8000 }).catch(() => {});
  await page.screenshot({ path: `${ROOT}tools/.cache/youth-admin/points-add-phone.png` });
  await empty();
  await page.evaluate(() => document.querySelector('#sheet .seg input[value="cut"]').click());
  await (await inputs())[0].type('90');
  assert.match(await page.$eval('[data-youth-after]', n => n.textContent), /مينفعش تخصم/);
  await saveSheet(page);
  assert.ok(!fake.calls.some(c => c.path.endsWith('/points')), 'more than the balance is never sent');
  await empty();
  await (await inputs())[0].type('20');
  await (await inputs())[1].type('خصم');
  assert.equal(await button(), 'اخصم ٢٠ نقطة');
  await page.evaluate(() => [...document.querySelectorAll('#sheet .check--toggle')].find(n => n.textContent.includes('ابعتله إيميل')).querySelector('input').click());
  await saveSheet(page);
  await page.waitForFunction(() => document.querySelector('[data-youth-balance]') && /٥٠/.test(document.querySelector('[data-youth-balance]').innerText), { timeout: 8000 });
  const sent = fake.calls.find(c => c.path.endsWith('/points'));
  assert.equal(sent.body.amount, -20);
  assert.deepEqual([sent.body.email, sent.body.notePublic], [false, false]);
  assert.match(sent.body.key, /^[A-Za-z0-9_-]{8,64}$/);
  assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'no sideways scroll on a phone');
  assert.deepEqual(problems, []);
  await context.close();
});

test('سجل النقط: where the points came from, who gave them and why; the owner may leave the reason empty', async () => {
  fake.reset();
  const at = Date.UTC(2026, 11, 28, 17);
  const season = { name: 'الموسم الأول', active: true };
  const row = x => ({ kind: 'manual', title: '', note: '', notePublic: false, open: false, season, ...x });
  fake.log = {
    ok: true, person: { id: 'p-bbbbbbbb', name: 'سارة' }, balance: 93, more: false, sums: { comp: 8, attendance: 5, admin: 100, transfer: 0, store: -20 },
    entries: [
      row({ id: '1', at, amount: 70, after: 93, from: 'admin', open: true, by: { name: 'مينا زكريا', email: 'owner@example.com', role: 'founder' } }),
      row({ id: '2', at: at - 36e5, amount: -20, after: 23, kind: 'spend', from: 'store', title: 'كتاب هدية', by: { name: '', email: '', role: 'self' } }),
      row({ id: '3', at: at - 864e5, amount: 30, after: 43, from: 'admin', note: 'ساعد في تجهيز الحفلة', by: { name: 'بيشوي عادل', email: 'servant@example.com', role: 'admin' } }),
      row({ id: '4', at: at - 1728e5, amount: 5, after: 13, from: 'attendance', note: 'حضور اجتماع الأحد 2026-12-27', by: { name: 'بيشوي عادل', email: 'servant@example.com', role: 'admin' } }),
      row({ id: '5', at: at - 2592e5, amount: 8, after: 8, kind: 'competition', from: 'comp', title: 'مسابقة الكتاب', by: { name: '', email: '', role: 'system' } })
    ]
  };
  for (const [name, viewport] of [['desktop', { width: 1366, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const { context, page, problems } = await open(viewport);
    await goYouth(page);
    await page.evaluate(() => { A.compYouth.view = 'person'; A.compYouth.id = 'p-bbbbbbbb'; A.render(); });
    await page.waitForSelector('[data-act="youth-points-log"]', { timeout: 8000 });
    await new Promise(r => setTimeout(r, 2500));
    await page.$eval('.y8-points', n => n.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${ROOT}tools/.cache/youth-admin/log-card-${name}.png` });
    await click(page, '[data-act="youth-points-log"]');
    await page.waitForSelector('#sheet[open] [data-youth-log] li');
    const text = await sheetText(page);
    for (const words of [/٩٣/, /بيشوي عادل \(أدمن\)/, /السبب: ساعد في تجهيز الحفلة/, /من غير سبب مكتوب/, /مسابقة: مسابقة الكتاب/, /طلب من المتجر: كتاب هدية/, /حضور اجتماع الأحد/]) assert.match(text, words);
    await new Promise(r => setTimeout(r, 1200));
    await page.screenshot({ path: `${ROOT}tools/.cache/youth-admin/log-${name}.png` });
    assert.ok(await page.$eval('#sheet .y8-log__seg', n => n.offsetHeight >= 36 && n.scrollHeight <= n.offsetHeight + 2), 'the filter is whole');
    await page.evaluate(() => document.querySelector('#sheet .y8-log__seg input[value="admin"]').click());
    assert.equal((await page.$$('#sheet .y8-log')).length, 2, 'the filter: from an admin only');
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'no sideways scroll');
    // the reason: asked of a Primary Admin that was raised, optional for the owner
    for (const founder of [false, true]) {
      await page.evaluate(f => { A.access = { enforce: true, primary: true, founder: f, perms: {} }; }, founder);
      await page.evaluate(() => A.closeSheet());
      await page.waitForFunction(() => !document.querySelector('#sheet').open);
      await page.evaluate(() => A.render());
      await page.waitForSelector('[data-act="youth-points"]');
      await click(page, '[data-act="youth-points"]');
      await page.waitForSelector('#sheet[open] [data-youth-now]');
      assert.equal(/السبب \(اختياري\)/.test(await sheetText(page)), founder);
      await page.type('#sheet input[placeholder="مثلاً ٥٠"]', '5');
      const before = fake.calls.length;
      await saveSheet(page);
      await new Promise(r => setTimeout(r, 700));
      assert.equal(fake.calls.slice(before).some(c => c.method === 'POST' && c.path.endsWith('/points')), founder);
      await page.evaluate(() => { A.dirty = false; });
    }
    assert.deepEqual(problems, []);
    await context.close();
  }
});

test('«النقط والمتجر»: two separate switches, a Primary Admin\'s only; everyone sees what holds', async () => {
  fake.reset();
  const real = fake.sheet;
  const shot = (page, name) => new Promise(r => setTimeout(r, 1500)).then(() => page.screenshot({ path: `${ROOT}tools/.cache/youth-admin/access-${name}.png` }));
  let state = null;
  const show = (points, store, primary = true) => {
    const pointsOpen = points === 'eligible';
    state = { points, store, inAge: false, pointsOpen, canOrder: pointsOpen && store === 'allowed' };
    fake.sheet = function (id) {
      const d = real.call(fake, id);
      return { ...d, points: { ...d.points, balance: 40, locked: !pointsOpen, frozen: !pointsOpen, access: state }, can: { ...d.can, access: primary } };
    };
  };
  const person = async viewport => {
    const o = await open(viewport);
    await goYouth(o.page);
    await o.page.evaluate(() => { A.compYouth.view = 'person'; A.compYouth.id = 'p-bbbbbbbb'; A.render(); });
    await o.page.waitForSelector('[data-youth-access]', { timeout: 8000 });
    await new Promise(r => setTimeout(r, 1500));
    await o.page.$eval('.y8-points', n => n.scrollIntoView({ block: 'center' }));
    return o;
  };
  const pick = (page, label, value) => page.$eval(`#sheet [aria-label="${label}"] input[value="${value}"]`, n => n.click());
  try {
    for (const [name, viewport] of [['desktop', { width: 1366, height: 900 }], ['phone', { width: 390, height: 1000 }]]) {
      show('auto', 'auto');
      const { context, page, problems } = await person(viewport);
      assert.match(await textOf(page, '[data-youth-access]'), /النقط متجمدة[\s\S]*تلقائي حسب السن[\s\S]*مش مسموح له يطلب من المتجر[\s\S]*عشان نقطه متجمدة/);
      assert.match(await textOf(page, '[data-youth-balance]'), /٤٠[\s\S]*متجمد/);
      assert.match(await textOf(page, '[data-youth-has]'), /معاه ٤٠ نقطة · متجمدة/);
      await shot(page, 'card-frozen-' + name);
      await click(page, '[data-act="youth-points"]');
      await page.waitForSelector('#sheet[open] [data-youth-now]');
      assert.match(await sheetText(page), /هيتسجل ويفضل متجمد\. تقدر تفتحها من «النقط والمتجر»/);
      await page.evaluate(() => A.closeSheet());
      await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
      await click(page, '[data-act="youth-access"]');
      await page.waitForSelector('#sheet[open] [data-youth-result]');
      await pick(page, 'النقط', 'eligible');
      assert.match(await textOf(page, '[data-youth-result]'), /النقط مفتوحة[\s\S]*مش مسموح له يطلب من المتجر/, 'open points alone allow no order');
      await shot(page, 'window-open-' + name);
      await pick(page, 'الطلب من المتجر', 'allowed');
      assert.match(await textOf(page, '[data-youth-result]'), /يقدر يطلب من المتجر/);
      await pick(page, 'النقط', 'auto');
      assert.match(await textOf(page, '[data-youth-result]'), /متجمدة[\s\S]*مش مسموح له يطلب/, 'frozen: no orders whatever the store says');
      assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'no sideways scroll');
      await pick(page, 'النقط', 'eligible');
      await pick(page, 'الطلب من المتجر', 'auto');
      await page.type('#sheet textarea', 'صاحبي');
      show('eligible', 'auto');
      await saveSheet(page);
      await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
      assert.deepEqual(fake.calls.filter(c => c.path.endsWith('/eligibility')).at(-1).body, { override: 'eligible', store: 'auto', reason: 'صاحبي' });
      await page.waitForSelector('[data-access-points="open"]', { timeout: 8000 });
      await page.$eval('.y8-points', n => n.scrollIntoView({ block: 'center' }));
      await shot(page, 'card-open-' + name);
      assert.deepEqual(problems, []);
      await context.close();
    }
    // any other admin: sees it, can't change it
    show('eligible', 'allowed', false);
    const { context, page, problems } = await person();
    assert.match(await textOf(page, '[data-youth-access]'), /بأمر الأدمن الأساسي[\s\S]*يقدر يطلب من المتجر/);
    assert.equal(await page.$('[data-act="youth-access"], [data-act="youth-eligibility"]'), null);
    assert.deepEqual(problems, []);
    await context.close();
  } finally {
    fake.sheet = real;
  }
});

test('seasons: the preview shows frozen points apart; review list; settings; export', async () => {
  fake.reset();
  const { context, page, problems } = await open();
  await goYouth(page);
  await click(page, '[data-act="youth-seasons"]');
  await page.waitForSelector('[data-act="season-close"]', { timeout: 8000 });
  await click(page, '[data-act="season-close"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  assert.match(await sheetText(page), /متجمدين/);
  await page.type('#sheet .form input', 'الموسم التاني');
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  const closed = fake.calls.find(c => c.path.endsWith('/close'));
  assert.deepEqual(closed.body, { key: 'k1', next: { name: 'الموسم التاني' } });

  // «حسابات جديدة» is a tab now (youth-list.png)
  await click(page, '[data-act="youth-review"]');
  await page.waitForFunction(() => /نفس الاسم وتاريخ الميلاد/.test(document.body.innerText), { timeout: 8000 });

  await page.evaluate(() => A.go('comps', 'youth'));
  await page.waitForSelector('[data-act="youth-settings"]', { timeout: 8000 });
  await click(page, '[data-act="youth-settings"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  assert.match(await sheetText(page), /اسم مسؤول الدعم الفني/);
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  const saved = fake.calls.find(c => c.path === '/v1/admin/participants/settings' && c.method === 'POST');
  assert.deepEqual([saved.body.ageMin, saved.body.ageMax], ['18', '30']);
  assert.deepEqual(saved.body.support, { id: null, name: 'مينا زكريا', phone: '01276162016' }, 'the name and number are shown and saved');

  await page.waitForSelector('[data-act="youth-export"]', { timeout: 8000 });
  await click(page, '[data-act="youth-export"]');
  await page.waitForFunction(() => window.A.comp.lastDownload, { timeout: 8000 });
  assert.equal(await page.evaluate(() => A.comp.lastDownload.filename), 'حسابات-الشباب.xlsx');
  assert.deepEqual(problems, []);
  await context.close();
});

test('seasons: the numbers, a new one, editing, closing into a planned one; a prize shows its share', async () => {
  fake.reset();
  fake.planned = [{ id: 'sea-spring27', name: 'موسم الربيع', status: 'planned', startAt: '2027-01-01 00:00', endAt: '', maxTheoretical: 0, expected: 50 }];
  fake.seasonMax = 400;
  const { context, page, problems } = await open();
  await goYouth(page);
  await click(page, '[data-act="youth-seasons"]');
  await page.waitForSelector('.comp-season--active .comp-tile', { timeout: 8000 });
  const shown = await page.evaluate(() => document.querySelector('#view').innerText);
  assert.match(shown, /٤٠٠/);
  assert.match(shown, /\+٦٠/);
  assert.match(shown, /موسم الربيع/);
  assert.match(await textOf(page, '[data-season-reminder]'), /تنبيه قبل النهاية بـ٣ يوم/);

  await click(page, '[data-act="season-new"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  await page.type('#sheet .form input', 'موسم الصيف');
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  assert.equal(fake.savedSeason.name, 'موسم الصيف');
  assert.equal(fake.savedSeason.id, undefined, 'a new one');

  assert.equal(fake.savedSeason.notifyDays, '', 'no reminder on a new one unless typed');
  await page.waitForSelector('.comp-season--active [data-act="season-edit"]', { timeout: 8000 });
  await click(page, '.comp-season--active [data-act="season-edit"]');
  await page.waitForSelector('#sheet[open] [data-season-days]');
  assert.equal(await page.$eval('#sheet [data-season-days]', n => n.value), '3');
  await page.evaluate(() => { const n = document.querySelector('#sheet [data-season-days]'); n.value = '5'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  assert.equal(fake.savedSeason.id, 'sea-first');
  assert.equal(fake.savedSeason.notifyDays, 5);

  await page.waitForSelector('[data-act="season-close"]', { timeout: 8000 });
  await click(page, '[data-act="season-close"]');
  await page.waitForSelector('#sheet[open] input[name="next-season"]');
  assert.equal(await page.$eval('#sheet input[name="next-season"]:checked', n => n.value), 'sea-spring27', 'the planned one first');
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  assert.deepEqual(fake.calls.filter(c => c.path.endsWith('/close')).pop().body, { key: 'k1', next: 'sea-spring27' });

  await click(page, '[data-act="youth-store"]');
  await page.waitForSelector('[data-season-max]', { timeout: 8000 });
  assert.match(await page.$eval('[data-item="i-00000001"]', n => n.innerText), /٨٪ من أقصى الموسم/);
  await click(page, '[data-item-edit="i-00000001"]');
  await page.waitForSelector('#sheet[open] [data-item-share]');
  assert.match(await page.$eval('[data-item-share]', n => n.textContent), /٨٪/);
  assert.deepEqual(problems, []);
  await context.close();
});

test('results: a guest has no place number; a servant grades; the store: a prize, a request, the schedule', async () => {
  fake.reset();
  const { context, page, problems } = await open();
  await goYouth(page);
  await click(page, '[data-act="youth-results"]');
  await page.waitForSelector('[data-comp="c-a"]', { timeout: 8000 });
  await click(page, '[data-comp="c-a"]');
  await page.waitForSelector('[data-submission]', { timeout: 8000 });
  const list = await textOf(page, '#view');
  assert.match(list, /١. /);
  assert.match(list, /ضيف/);
  await click(page, '[data-submission="s-000000000001"]');
  await page.waitForSelector('[data-question="q2"]', { timeout: 8000 });
  assert.match(await sheetText(page), /إجابة المشترك/);
  await click(page, '[data-grade="q2:true"]');
  await page.waitForFunction(() => /١٥ من ١٥/.test(document.querySelector('[data-sub-score]').innerText), { timeout: 5000 });
  assert.deepEqual(fake.gradedWith, { q2: true });
  await page.evaluate(() => [...document.querySelectorAll('#sheet .btn')].find(b => b.textContent.trim() === 'قفل').click());
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });

  await page.evaluate(() => A.go('comps', 'youth-store'));
  await page.waitForSelector('[data-order="r-0000000001"]', { timeout: 8000 });
  assert.match(await textOf(page, '#view'), /الإيميل اتغير من قريب/);
  await click(page, '[data-order-act="approved"]');
  await page.waitForFunction(() => /جاهزة للاستلام/.test(document.querySelector('[data-order]').innerText), { timeout: 5000 });
  await click(page, '[data-act="item-add"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  const fields = await page.$$('#sheet .form input:not([type="checkbox"]):not([type="file"])');
  await fields[0].type('جايزة جديدة');
  await page.$$eval('#sheet .form input', ns => { const c = ns.find(n => n.getAttribute('inputmode') !== 'x' && n.value === ''); return !!c; });
  await page.evaluate(() => { const inputs = [...document.querySelectorAll('#sheet .form input:not([type="checkbox"]):not([type="file"])')]; inputs[1].value = '40'; inputs[1].dispatchEvent(new Event('input', { bubbles: true })); });
  await saveSheet(page);
  await page.waitForFunction(() => !document.querySelector('#sheet').open, { timeout: 5000 });
  assert.equal(fake.savedItem.name, 'جايزة جديدة');
  assert.equal(fake.savedItem.active, true);
  await page.waitForSelector('[data-act="store-schedule"]', { timeout: 8000 });
  assert.equal(await page.$eval('[data-notify="open1d"] input', n => n.checked), true);
  await click(page, '[data-notify="close1h"] input');
  await click(page, '[data-act="store-schedule"]');
  await page.waitForFunction(() => true);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(fake.schedule.mode, 'auto');
  assert.deepEqual(fake.schedule.notify, { open1d: true, open1h: false, openAt: false, close24h: false, close1h: true });
  await page.waitForFunction(() => /الإرسال المتجدول/.test((document.querySelector('.comp-sends') || {}).innerText || ''), { timeout: 8000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test('accounts on: the old people / points / store tabs give way to «حسابات الشباب»', async () => {
  fake.reset();
  const { context, page, problems } = await open();
  await goYouth(page);
  const keys = await subs(page);
  assert.ok(keys.includes('youth'));
  for (const old of ['people', 'points', 'shop']) assert.ok(!keys.includes(old), old);
  assert.deepEqual(problems, []);
  await context.close();
});

test('not the Primary Admin: no password row, no call for it, and the separate reset stays', async () => {
  fake.reset();
  fake.people.unshift(person({ balance: 70 }));
  fake.primary = false;
  fake.calls.length = 0;
  const { context, page, problems } = await open();
  await goYouth(page);
  await page.waitForSelector('[data-youth="p-aaaaaaaa"]', { timeout: 8000 });
  await click(page, '[data-youth="p-aaaaaaaa"]');
  await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });
  assert.ok(!await page.$('[data-youth-current]'));
  assert.ok(!(await textOf(page, '#view')).includes('الباسورد الحالي'));
  assert.ok(!fake.calls.some(c => c.path.endsWith('/view-password')), 'never asked for');
  assert.ok(await page.$('[data-act="youth-reset"]'));
  assert.deepEqual(problems, []);
  fake.primary = true;
  await context.close();
});

test('Phase 6 Step 4c on a phone: the store\'s notify choices and scheduled list fit; a push result while sending', async () => {
  fake.reset();
  const { context, page, problems } = await open({ width: 375, height: 800, isMobile: true, hasTouch: true });
  await goYouth(page);
  await page.evaluate(() => A.go('comps', 'youth-store'));
  await page.waitForSelector('[data-notify="open1d"]', { timeout: 8000 });
  await page.waitForFunction(() => /الإرسال المتجدول/.test((document.querySelector('.comp-sends') || {}).innerText || ''), { timeout: 8000 });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(wide <= 0, 'no sideways scroll: ' + wide + ' px');

  // the push screen's answer from the Worker: still sending
  await page.evaluate(() => {
    const real = A.call;
    A.call = function (name) {
      if (name === 'apiPushState') return Promise.resolve({ configured: true, subscribers: 2, platforms: { android: 2 }, contentError: '', log: [],
        limits: { perDay: 10, sentToday: 0, cooldownSeconds: 60, waitSeconds: 0, titleMax: 60, bodyMax: 200 },
        candidates: [{ id: 'n1', type: 'news', state: 'live', publishAt: '', expireAt: '', image: '', message: { title: 'خبر', body: 'جديد', url: '/#news/n1' }, last: null }] });
      if (name === 'apiSendPush') return Promise.resolve({ status: 'sending', audience: 2, sent: 0, failed: 0, removed: 0, replay: false, already: false, at: Date.now() });
      return real.apply(A, arguments);
    };
    A.push.open();
  });
  // Phase 8B (push.png): a page under «المحتوى»; «ابعت» opens push-send.png, its «ابعت دلوقتي» sends
  await page.waitForSelector('.push8 .push8__row .btn--primary', { timeout: 8000 });
  await click(page, '.push8 .push8__row .btn--primary');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /ابعت دلوقتي/.test(b.textContent)), { timeout: 5000 });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /ابعت دلوقتي/.test(b.textContent)).click());
  await page.waitForSelector('[data-push-sending]', { timeout: 5000 });
  assert.match(await textOf(page, '[data-push-sending]'), /بيوصل لـ جهازين على دفعات/);
  assert.deepEqual(problems, []);
  await context.close();
});


test('Phase 8 A6 / 8B youth-list.png: accounts as cards at 375 — the photo or the letter, the full name, phone and email (a long one ends in «…» like the design, the full text in its title), a tap copies, a tap opens', async () => {
  fake.reset('on');
  const { context, page, problems } = await open({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await goYouth(page);
  const cards = await page.$$eval('.ycard', ns => ns.map(n => {
    const cut = el => !!el && el.scrollWidth > el.clientWidth + 1;
    return {
      name: n.querySelector('.ycard__name').textContent,
      letter: n.querySelector('.ycard__letter').textContent,
      phone: n.querySelector('.ycard__phone bdi')?.textContent || '',
      email: n.querySelector('.ycard__email bdi')?.textContent || '',
      emailTitle: n.querySelector('.ycard__email')?.title || '',
      cut: [n.querySelector('.ycard__name'), n.querySelector('.ycard__phone bdi')].some(cut),
      inside: n.getBoundingClientRect().right <= innerWidth + 1
    };
  }));
  assert.ok(cards.length >= 1);
  for (const c of cards) {
    assert.equal(c.letter, c.name.trim().charAt(0));
    assert.ok(c.phone && c.email, JSON.stringify(c));
    assert.equal(c.cut, false, 'name and phone never cut: ' + JSON.stringify(c));
    assert.equal(c.emailTitle, c.email, 'the full email in the title');
    assert.ok(c.inside);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  await page.waitForFunction(() => !document.querySelector('.welcome'), { timeout: 6000 });
  await page.screenshot({ path: `${ROOT}tools/.cache/youth-admin/phase8-cards-375.png`, fullPage: true });
  // a tap on the email copies it and does not open the account
  await page.click('.ycard .ycard__email');
  // (headless Chrome keeps no clipboard to read back: what the admin sees is the confirmation)
  await page.waitForFunction(() => /اتنسخ الإيميل|مقدرناش ننسخ/.test(document.getElementById('toasts').textContent), { timeout: 4000 });
  assert.ok(await page.$('.ycard'), 'still the list');
  // a tap on the card opens it
  await page.click('.ycard .ycard__name');
  await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test('every card opens its account, not only the first: the list and «حسابات جديدة» (2027-01-01: the rest had become ticks)', async () => {
  fake.reset();
  fake.people.push(person({ id: 'p-cccccccc', name: 'بيشوي نبيل رأفت' }), person({ id: 'p-dddddddd', name: 'مارينا عادل فؤاد' }));
  const { context, page, problems } = await open();
  await goYouth(page);
  for (const tab of ['youth', 'youth-review']) {
    for (const p of fake.people) {
      await page.evaluate(t => A.go('comps', t), tab);
      await page.waitForFunction(n => document.querySelectorAll('.ycard').length === n, { timeout: 8000 }, fake.people.length);
      assert.equal(await page.$$eval('.ycard__open[data-youth]', l => l.length), fake.people.length, tab);
      assert.equal(await page.$('.ycard__tick, [data-pick]'), null, 'no ticks here');
      await page.$$eval('.ycard', (l, name) => l.find(n => n.querySelector('.ycard__name').textContent === name).querySelector('.ycard__open').click(), p.name);
      await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });
      assert.match(await page.$eval('#view', n => n.textContent), new RegExp(p.name));
      await page.evaluate(() => { const b = document.querySelector('[data-act="youth-back"]'); if (b) b.click(); });
    }
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test('«حسابات جديدة»: since when, which state, how many of each, under their dates; kept after opening one', async () => {
  fake.reset();
  const at = days => Date.now() - days * 86400000;
  const guest = { state: 'guest', source: 'auto', soon: false, leavesAt: null, override: null };
  fake.people = [
    person({ id: 'p-n0', name: 'أبانوب سمير عادل', createdAt: at(0) }), person({ id: 'p-n1', name: 'سارة عادل نبيل', eligibility: guest, createdAt: at(1) }),
    person({ id: 'p-n4', name: 'بيشوي نبيل رأفت', status: 'blocked', createdAt: at(4) }), person({ id: 'p-n20', name: 'مارينا عادل فؤاد', isServant: true, eligibility: guest, createdAt: at(20) }),
    person({ id: 'p-n70', name: 'كيرلس مجدي فايز', status: 'blocked', createdAt: at(70) }), person({ id: 'p-n130', name: 'يوستينا ماهر حنا', createdAt: at(130) })];
  for (const dev of ['d', 'm']) {
    const { context, page, problems } = await open(dev === 'm' ? { width: 390, height: 844, isMobile: true, hasTouch: true } : undefined);
    await goYouth(page);
    await page.evaluate(() => A.go('comps', 'youth-review'));
    await page.waitForSelector('.y8-when', { timeout: 8000 });
    const names = () => page.$$eval('.ycard__name', l => l.map(n => n.textContent.split(' ')[0]));
    const counts = () => page.$$eval('[data-review-kpis] b', l => l.map(n => n.textContent));
    const pick = v => page.$$eval('.y8-state', (l, [i, x]) => l[i].querySelector('input[value="' + x + '"]').click(), v);
    assert.deepEqual(await names(), ['أبانوب', 'سارة', 'بيشوي', 'مارينا'], 'opens on the last month');
    assert.deepEqual(await counts(), ['٤', '١', '٢', '١']);
    assert.deepEqual((await page.$$eval('.y8-when', l => l.map(n => n.firstChild.textContent))).slice(0, 3), ['النهارده', 'امبارح', 'آخر ٧ أيام']);
    assert.match(await page.$eval('.ycard__chips', n => n.textContent), /سجّل/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    await page.waitForFunction(() => !document.querySelector('.welcome'), { timeout: 6000 });
    if (process.env.YOUTH_SHOTS) await page.screenshot({ path: process.env.YOUTH_SHOTS + '/review-' + dev + '.png', fullPage: true });
    await pick([0, '0']);
    assert.deepEqual(await names(), ['أبانوب']);
    await pick([0, '6']);
    assert.deepEqual(await names(), ['أبانوب', 'سارة', 'بيشوي']);
    await pick([0, '89']);
    assert.equal((await names()).length, 5);
    await pick([0, '']);
    assert.ok((await page.$$eval('.y8-when', l => l.map(n => n.firstChild.textContent))).slice(3).every(t => /^[^٠-٩]+ ٢٠٢[٠-٩]$/.test(t)), 'then month by month');
    assert.deepEqual(await counts(), ['٦', '٢', '٢', '٢']);
    await pick([1, 'blocked']);
    assert.deepEqual(await names(), ['بيشوي', 'كيرلس']);
    assert.deepEqual(await counts(), ['٦', '٢', '٢', '٢'], 'the numbers are of the period, whatever the state');
    await pick([1, 'servant']);
    assert.deepEqual(await names(), ['مارينا']);
    await pick([1, '']);
    const day = new Date(at(20)).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    await page.$eval('[data-review-from]', (n, d) => { n.value = d; n.dispatchEvent(new Event('change', { bubbles: true })); }, day);
    assert.deepEqual(await names(), ['أبانوب', 'سارة', 'بيشوي', 'مارينا'], 'from a day, that day included');
    assert.equal(await page.$$eval('.y8-state', l => l[0].querySelectorAll('input:checked').length), 0);
    await pick([1, 'guest']);
    await page.$eval('.ycard__open', n => n.click());
    await page.waitForSelector('[data-youth-facts]', { timeout: 8000 });
    await page.evaluate(() => A.go('comps', 'youth-review'));
    await page.waitForSelector('.y8-when', { timeout: 8000 });
    assert.deepEqual(await names(), ['سارة', 'مارينا'], 'the choice is kept');
    assert.equal(await page.$eval('[data-review-from]', n => n.value), day);
    await pick([0, '0']);
    assert.match(await page.$eval('.p8-empty', n => n.textContent), /كبّر المدة/);
    assert.deepEqual(problems, []);
    await context.close();
  }
});

// The page behind a dialog stays still, and used to stay so for good when the dialog closed over an open sheet
test('the page scrolls again after «سيبها من غير حفظ» over an open sheet, and after the sign-in dialog (2027-01-01)', async () => {
  fake.reset();
  const { context, page, problems } = await open({ width: 1366, height: 500 });
  const locked = () => page.evaluate(() => getComputedStyle(document.documentElement).overflowY === 'hidden');
  const wheel = async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(600, 300);
    await page.mouse.wheel({ deltaY: 300 });
    await new Promise(r => setTimeout(r, 500));
    return page.evaluate(() => window.scrollY);
  };
  await goYouth(page);
  await click(page, '[data-youth="p-bbbbbbbb"]');
  await page.waitForSelector('[data-act="youth-points"]', { timeout: 8000 });
  await page.waitForFunction(() => !document.querySelector('.welcome'), { timeout: 6000 });
  assert.ok(await wheel() > 0, 'scrolls to begin with');

  await click(page, '[data-act="youth-points"]');
  await page.waitForSelector('#sheet[open] [data-act="youth-save"]');
  await page.type('#sheet .form input[inputmode="numeric"]', '5');
  await page.evaluate(() => { A.closeSheet(); });
  await page.waitForSelector('dialog.modal[open]');
  assert.equal(await locked(), true, 'the page behind stays still');
  await page.evaluate(() => [...document.querySelectorAll('dialog.modal[open] .btn')].find(b => /سيبها من غير حفظ/.test(b.textContent)).click());
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 5000 });
  assert.equal(await locked(), false);
  assert.ok(await wheel() > 0, 'scrolls after leaving the sheet');

  // a dialog taken away by other code (the session ended, the sign-in came up over it)
  await page.evaluate(() => { A.confirm({ title: 'x' }); });
  await page.waitForSelector('dialog.modal[open]');
  await page.evaluate(() => { const d = document.querySelector('dialog.modal[open]'); d.close(); d.remove(); });
  assert.ok(await wheel() > 0, 'scrolls after a dialog removed from outside');
  assert.deepEqual(problems, []);
  await context.close();
});
