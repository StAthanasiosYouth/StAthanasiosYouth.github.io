// The account page in headless Chrome: the REAL page with its real CSP, over real HTTP, against the REAL Worker code
// on SQLite (only the API's origin is added to connect-src). Sign-in and direct entry, every section, empty and busy
// states, the photo through the real canvas and upload, sound rules, reduced motion, sizes, overflow, axe.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/account-page.e2e.mjs

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { harness } from '../worker/test/helpers.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const SITE_PORT = 4761;
const API_PORT = 4762;
const LOCAL = `http://localhost:${SITE_PORT}`;
const API = `http://localhost:${API_PORT}`;
const SHOTS = `${ROOT}tools/.cache/account-tour/`;
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const KEYS = { PW_PEPPER: 'pepper', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp', ACCOUNT_PAD_MS: '0', BOOK_SECRET: 'b'.repeat(40) };
const SAMPLE = join(ROOT, 'assets/img/og-image.png');

let h, site, apiServer, browser, tick = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

test.before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ALLOWED_ORIGINS: LOCAL, ...KEYS } });
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  await h.db.prepare("UPDATE settings SET value = 'open' WHERE key = 'SHOP_MODE'").run();
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'SHOP_ALLOW_CANCEL'").run();
  const now = Date.now();
  await h.db.prepare("UPDATE seasons SET status = 'closed' WHERE status = 'active'").run();
  await h.db.prepare("INSERT INTO seasons (id, name, status, created_ms, updated_ms) VALUES ('sea-e2e-one', 'موسم ٢٠٢٦', 'active', ?, ?)").bind(now, now).run();
  await h.db.prepare("INSERT INTO comp_versions (comp_id, version, slug, def, meta, synced_ms) VALUES ('c-e2e', 'v1', 'bible', '{}', ?, ?)").bind(JSON.stringify({ title: 'مسابقة الكتاب المقدس', slug: 'bible', scoring: true, resultShow: 'both', wallet: true, showPoints: true }), now).run();
  await h.db.prepare("INSERT INTO event_cfg (id, slug, title, start_at, end_ms, online, fetched_at) VALUES ('evt-e2e', 'trip', 'رحلة دير الأنبا أنطونيوس', '2099-11-14T06:00', ?, 1, ?)").bind(Date.UTC(2099, 10, 14), now).run();

  site = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, LOCAL).pathname);
    let file = normalize(path);
    if (file.endsWith('\\') || file.endsWith('/')) file += 'index.html';
    try {
      let body = readFileSync(join(ROOT, file));
      if (file.endsWith('.html')) body = body.toString().replace("connect-src 'self'", `connect-src 'self' ${API}`);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    }
    catch {
      res.writeHead(404);
      res.end('');
    }
  });
  apiServer = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = { ...req.headers };
    delete headers.host;
    delete headers['content-length'];
    const init = { method: req.method, headers };
    if (chunks.length) init.body = Buffer.concat(chunks);
    const { handle } = await import('../worker/src/index.js');
    const reply = await handle(new Request('https://api.test' + req.url, init), h.env, { waitUntil: () => {} });
    const out = {};
    reply.headers.forEach((v, k) => { out[k] = v; });
    res.writeHead(reply.status, out);
    res.end(Buffer.from(await reply.arrayBuffer()));
  });
  await Promise.all([new Promise(r => site.listen(SITE_PORT, r)), new Promise(r => apiServer.listen(API_PORT, r))]);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});

test.after(async () => {
  await browser?.close();
  await Promise.all([site, apiServer].map(s => new Promise(r => (s ? s.close(r) : r()))));
});

async function member(over = {}) {
  tick++;
  const email = `page${tick}${Date.now()}@staging.invalid`;
  const start = await h.call('/v1/account/register/start', { method: 'POST', body: { email, phone: '012' + String(30000000 + tick), name: 'مارك سامي فوزي', birthDate: over.birthDate || '2000-03-12' } });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  const done = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: start.body.pendingId, code: start.body.testCode } });
  const row = await h.db.prepare('SELECT id FROM participants WHERE email = ?').bind(email).first();
  if (!over.fresh) await h.db.prepare('UPDATE participants SET onboarded_at = 1 WHERE id = ?').bind(row.id).run();
  return { email, password: done.body.password, id: row.id };
}

async function seed(m) {
  const now = Date.now();
  await h.db.prepare("INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, ref, comp_id, idem_key, actor, created_ms) VALUES (?, ?, 'sea-e2e-one', 80, 'competition', ?, 'c-e2e', ?, 'system', ?)").bind('led-a' + tick, m.id, 'x:' + tick, 'k-a' + tick, now).run();
  await h.db.prepare("INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, note, note_public, idem_key, actor, created_ms) VALUES (?, ?, 'sea-e2e-one', 100, 'manual', 'حضور يوم الخدمة', 1, ?, 'admin', ?)").bind('led-b' + tick, m.id, 'k-b' + tick, now - 5000).run();
  const rid = 'r-' + String(tick).padStart(10, 'a');
  await h.db.prepare("INSERT INTO redemptions (id, item_id, item_name, participant_id, season_id, cost, status, request_key, created_ms, updated_ms) VALUES (?, 'i-1', 'كتاب مقدس جيب', ?, 'sea-e2e-one', 0, 'approved', ?, ?, ?)").bind(rid, m.id, 'rk-' + tick, now, now).run();
  const ref = 'B-E2E' + tick;
  await h.db.prepare(`INSERT INTO bookings (id, ref, event_id, source, status, name, phone, requested, seats_requested, quoted_total, price_rev, amount_due, request_key, created_at, created_ms, updated_ms, participant_id)
    VALUES (?, ?, 'evt-e2e', 'site', 'confirmed', 'مارك', '+201000000000', '{}', 1, 900, 'r', 900, ?, '2026-10-01', ?, ?, ?)`).bind('bkg-e2e' + tick, ref, 'rqk-' + tick, now, now, m.id).run();
  return { ref, rid };
}

async function open(path = '/account/', { width = 390, height = 844, reduced = false, context = null } = {}) {
  const ctx = context || await browser.createBrowserContext();
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/404|401|Failed to load resource/.test(m.text())) problems.push(m.text()); });
  await page.setViewport({ width, height });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(api => {
    localStorage.setItem('athanasios.book.api', api);
    window.__audio = 0;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__audio++; } };
  }, API);
  await page.goto(LOCAL + path, { waitUntil: 'domcontentloaded' });
  return { page, ctx, problems };
}

const set = (page, selector, value) => page.$eval(selector, (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, value);

async function signIn(page, m) {
  await page.waitForSelector('#acct-email', { timeout: 8000 });
  await set(page, '#acct-email', m.email);
  await set(page, '#acct-password', m.password);
  await page.$eval('form', f => f.requestSubmit());
  await page.waitForSelector('[data-home], .ac-view', { timeout: 8000 });
}


const wait = ms => new Promise(r => setTimeout(r, ms));
const PHONE = { width: 390, height: 844 }, TURNED = { width: 844, height: 390 }, DESK = { width: 1440, height: 900 };

async function settled(page, timeout = 10000) {
  await page.waitForSelector('dialog.spot[data-settled="1"]', { timeout });
  await wait(120);
  return page.evaluate(() => {
    const d = document.querySelector('dialog.spot');
    const c = d.querySelector('.spot__card').getBoundingClientRect();
    const hole = d.querySelector('.spot__hole').getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const overlap = !(c.bottom <= hole.top + 1 || c.top >= hole.bottom - 1 || c.right <= hole.left + 1 || c.left >= hole.right - 1);
    return {
      key: d.dataset.step, tour: d.dataset.spot,
      label: d.querySelector('.spot__label').textContent,
      text: d.querySelector('.spot__p').textContent,
      overlap: hole.height > 4 && overlap,
      cardIn: c.left >= -1 && c.top >= -1 && c.right <= vw + 1 && c.bottom <= vh + 1,
      lit: hole.width > 8 && hole.height > 8,
      tours: document.querySelectorAll('dialog.spot').length
    };
  });
}

async function walk(page, label, shots = '') {
  const seen = [];
  for (let i = 0; i < 30; i++) {
    const on = await page.waitForFunction(() => !document.querySelector('dialog.spot') ? 'gone' : document.querySelector('dialog.spot[data-settled="1"]:not(.is-leaving)') ? 'on' : null, { timeout: 10000 }).then(x => x.jsonValue());
    if (on === 'gone') break;
    const s = await settled(page);
    seen.push(s);
    assert.equal(s.tour, 'account', label + ' ' + s.key + ': the account tour');
    assert.equal(s.tours, 1, label + ' ' + s.key + ': one tour');
    assert.ok(s.lit, label + ' ' + s.key + ': something is lit');
    assert.ok(!s.overlap, label + ' ' + s.key + ': the card never covers the light');
    assert.ok(s.cardIn, label + ' ' + s.key + ': the card stays on the screen');
    if (shots) await page.screenshot({ path: SHOTS + shots + '-' + String(i).padStart(2, '0') + '-' + s.key + '.png' });
    await page.click('dialog.spot .spot__btn--next');
    await wait(300);
  }
  await page.waitForFunction(() => !document.querySelector('dialog.spot') && !document.documentElement.classList.contains('spot-on'), { timeout: 4000 });
  return seen.map(s => s.key);
}

const state = page => page.evaluate(() => JSON.parse(localStorage.getItem('athanasios.spot.account.v1') || 'null'));

/* an auto guide ends by «تخطّي», or by its last button when it is one step (no «تخطّي» there) */
async function endGuide(page) {
  await page.waitForFunction(() => { const d = document.querySelector('dialog.gd[open]'); return d && d.querySelector('.gd__btn--next').textContent.trim(); });
  await page.evaluate(() => { const d = document.querySelector('dialog.gd[open]'); const s = d.querySelector('.gd__skip'); (s.hidden ? d.querySelector('.gd__btn--next') : s).click(); });
  await page.waitForFunction(() => !document.querySelector('dialog.gd'), { timeout: 4000 });
}

test('a new member: the walkthrough first, then the tour, once; never over the walkthrough', async () => {
  const m = await member({ fresh: true });
  const { page, ctx, problems } = await open('/account/?gd=1', PHONE);
  await signIn(page, m);
  await page.waitForSelector('dialog.gd[data-guide="account"]', { timeout: 10000 });
  await wait(2500);
  assert.equal(await page.$('dialog.spot'), null, 'no tour while the walkthrough is open');
  await page.click('dialog.gd .gd__skip');
  const first = await settled(page, 15000);
  assert.equal(first.key, 'hello');
  assert.equal(first.label, 'جولة في حسابك');
  const keys = await walk(page, 'new');
  assert.ok(keys.includes('start'), 'a new member: «تبدأ منين؟»');
  assert.ok(!keys.includes('band'), 'no summary band without activity');
  for (const k of ['hello', 'photo', 'attendance', 'bookings', 'results', 'points', 'orders', 'profile', 'notifications', 'security', 'support', 'signout', 'doors']) assert.ok(keys.includes(k), 'step ' + k);
  assert.equal((await state(page)).v, 3);
  // the home page's own tour is untouched
  assert.equal(await page.evaluate(() => localStorage.getItem('athanasios.spot.v1')), null);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-home]', { timeout: 10000 });
  await wait(4500);
  assert.equal(await page.$('dialog.spot'), null, 'never again by itself');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('a member with activity, on a phone: every step, the page whole after', async () => {
  const m = await member();
  await seed(m);
  const { page, ctx, problems } = await open('/account/?gd=1', PHONE);
  await signIn(page, m);
  const first = await settled(page, 15000);
  assert.equal(first.key, 'hello');
  const keys = await walk(page, 'phone', 'phone');
  for (const k of ['hello', 'photo', 'attendance', 'now', 'band', 'bookings', 'results', 'points', 'orders', 'profile', 'notifications', 'tint', 'security', 'support', 'signout', 'doors']) assert.ok(keys.includes(k), 'step ' + k);
  assert.ok(!keys.includes('start') && !keys.includes('recent'), 'no first steps, no computer-only row');
  await page.waitForFunction(() => scrollY < 3, { timeout: 4000 });
  assert.deepEqual(await page.evaluate(() => ({ on: document.documentElement.classList.contains('spot-on'), at: sessionStorage.getItem('athanasios.spot.account.at') })), { on: false, at: null });
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('a computer: the rail is lit, «الجاي وآخر نشاط» too; a turned phone fits every step', async () => {
  const m = await member();
  await seed(m);
  const { page, ctx, problems } = await open('/account/?gd=1', DESK);
  await signIn(page, m);
  await settled(page, 15000);
  const keys = await walk(page, 'desk', 'desk');
  assert.ok(keys.includes('recent'), 'the computer row');
  for (const k of ['bookings', 'support', 'signout', 'doors']) assert.ok(keys.includes(k), 'step ' + k);
  // by hand, from the door at the end of «حسابي»: lights the rail's link
  await page.evaluate(() => document.querySelector('[data-spot-open]').click());
  await settled(page);
  for (let i = 0; i < 20; i++) {
    const s = await settled(page);
    if (s.key === 'bookings') break;
    await page.click('dialog.spot .spot__btn--next');
  }
  assert.ok(await page.evaluate(() => {
    const hole = document.querySelector('dialog.spot .spot__hole').getBoundingClientRect();
    const a = document.querySelector('.ac-rail [data-nav="bookings"]').getBoundingClientRect();
    return Math.abs(hole.left + hole.width / 2 - (a.left + a.width / 2)) < 4 && Math.abs(hole.top + hole.height / 2 - (a.top + a.height / 2)) < 4;
  }), 'the rail link is lit');
  await page.click('dialog.spot .spot__skip');
  await page.waitForFunction(() => !document.querySelector('dialog.spot'));
  // a turned phone
  await page.setViewport(TURNED);
  await wait(600);
  await page.evaluate(() => document.querySelector('[data-spot-open]').click());
  await settled(page);
  const turned = await walk(page, 'turned', 'turned');
  assert.ok(turned.length >= 14, 'every step on a turned phone: ' + turned.join(' '));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('a refresh resumes; «الدعم الفني» opens it; the back button ends it; a guest has no points', async () => {
  const m = await member({ birthDate: '1985-01-01' });
  const { page, ctx, problems } = await open('/account/?gd=1', PHONE);
  await signIn(page, m);
  await settled(page, 15000);
  for (let i = 0; i < 3; i++) { await page.click('dialog.spot .spot__btn--next'); await wait(250); await settled(page); }
  const before = (await settled(page)).key;
  // owner, 2026-12-09: the card's icons were black squares (no main.css on the account page)
  const icon = await page.$eval('dialog.spot .spot__kicker .icon', n => { const c = getComputedStyle(n); return { fill: c.fill, stroke: c.stroke }; });
  assert.equal(icon.fill, 'none', 'a line icon, not a filled black shape');
  assert.notEqual(icon.stroke, 'none');
  await page.reload({ waitUntil: 'domcontentloaded' });
  const after = await settled(page, 15000);
  assert.equal(after.key, before, 'the same step after a refresh');
  assert.equal(after.tours, 1);
  // the guest's words
  for (let i = 0; i < 20; i++) {
    const s = await settled(page);
    if (s.key === 'points') { assert.match(s.text, /لسن الخدمة، فمقفولين عندك/); break; }
    await page.click('dialog.spot .spot__btn--next');
    await wait(250);
  }
  await page.click('dialog.spot .spot__skip');
  await page.waitForFunction(() => !document.querySelector('dialog.spot'));
  // from «الدعم الفني»: back to «حسابي», then the tour
  await page.evaluate(() => { location.hash = '#me/support'; });
  await page.waitForSelector('[data-spot-open]', { timeout: 8000 });
  // the first visit: «الدعم الفني» explains itself before anything else (owner, 2026-12-09); closed, the door works
  await page.waitForSelector('dialog.gd[data-guide="my-support"]', { timeout: 4000 });
  await endGuide(page);
  await wait(300);
  await page.click('.ac-row[data-spot-open]');
  const s = await settled(page, 10000);
  assert.equal(s.key, 'hello');
  assert.equal(await page.evaluate(() => location.hash), '#me');
  // the back button: the tour ends, the page is free
  await page.evaluate(() => { location.hash = '#me/profile'; });
  await page.waitForFunction(() => !document.querySelector('dialog.spot') && !document.documentElement.classList.contains('spot-on'), { timeout: 4000 });
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('a section\'s guide comes at once, and only on its own section: a quick move never brings the last one\'s', async () => {
  const m = await member({ birthDate: '1985-01-01' });
  const { page, ctx, problems } = await open('/account/?gd=1', DESK);
  await signIn(page, m);
  await settled(page, 15000);
  await page.click('dialog.spot .spot__skip');
  await page.waitForFunction(() => !document.querySelector('dialog.spot'));
  // through «الإشعارات» straight on to «بياناتي» (owner, 2026-12-09: both guides came, the wrong one first)
  await page.evaluate(() => { location.hash = '#me/notifications'; });
  await wait(60);
  await page.evaluate(() => { location.hash = '#me/profile'; });
  const t0 = Date.now();
  await page.waitForSelector('dialog.gd[open]', { timeout: 4000 });
  assert.ok(Date.now() - t0 < 2500, 'it comes before the section is read');
  assert.equal(await page.$eval('dialog.gd[open]', d => d.dataset.guide), 'my-profile');
  await endGuide(page);
  await wait(2500);
  assert.equal(await page.$$eval('dialog.gd[open]', l => l.length), 0, 'the guide of «الإشعارات» never follows');
  assert.equal(await page.evaluate(() => location.hash), '#me/profile');
  assert.deepEqual(problems, []);
  await ctx.close();
});
