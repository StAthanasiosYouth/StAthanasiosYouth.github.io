// Meeting attendance in headless Chrome: the REAL site and account pages with their real CSP and service worker, over
// real HTTP, against the REAL Worker code on SQLite. The camera is Chrome's own fake device playing a picture of the
// member's real code, so the scanner reads it the way a phone does.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/attendance.e2e.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { harness } from '../worker/test/helpers.mjs';
import { qrSvg } from '../assets/js/attendance/qr.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const sharp = require('sharp');
const jsQR = require('jsqr');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const SITE_PORT = 4771;
const API_PORT = 4772;
const LOCAL = `http://localhost:${SITE_PORT}`;
const API = `http://localhost:${API_PORT}`;
const SHOTS = `${ROOT}tools/.cache/attendance/`;
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const KEYS = { PW_PEPPER: 'pepper', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp', ACCOUNT_PAD_MS: '0', BOOK_SECRET: 'b'.repeat(40) };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let h, site, api, browser, youth, servant, tick = 0;
let siteUp = true, apiUp = true;
const cut = on => { siteUp = !on; apiUp = !on; };

test.before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ALLOWED_ORIGINS: LOCAL, ...KEYS } });
  const db = h.db;
  await db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  const weekday = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()) + 'T12:00:00Z').getUTCDay();
  await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('attendance_weekday', ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(weekday)).run();

  site = createServer((req, res) => {
    if (!siteUp) { req.socket.destroy(); return; }
    let file = normalize(decodeURIComponent(new URL(req.url, LOCAL).pathname));
    if (/[\\/]$/.test(file)) file += 'index.html';
    try {
      let body = readFileSync(join(ROOT, file));
      if (file.endsWith('.html')) body = body.toString().replace("connect-src 'self'", `connect-src 'self' ${API}`).replace('; upgrade-insecure-requests', '');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    }
    catch { res.writeHead(404); res.end(''); }
  });
  api = createServer(async (req, res) => {
    if (!apiUp) { req.socket.destroy(); return; }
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
  await Promise.all([new Promise(r => site.listen(SITE_PORT, r)), new Promise(r => api.listen(API_PORT, r))]);

  youth = await member('كيرلس سامي عادل');
  servant = await member('مينا عادل حنا');
  await db.prepare('UPDATE participants SET is_servant = 1 WHERE id = ?').bind(servant.id).run();
  await db.prepare("UPDATE participants SET att_code = 'abcdefghij234567' WHERE id = ?").bind(youth.id).run();
  youth.code = 'abcdefghij234567';
  // the fake camera: the member's code on a phone, in the middle of a dark picture
  const png = await sharp(Buffer.from(qrSvg(LOCAL + '/#att/' + youth.code)), { density: 300 }).resize(420, 420).flatten({ background: '#fff' }).png().toBuffer();
  const frame = await sharp({ create: { width: 960, height: 1280, channels: 3, background: '#2a313b' } }).composite([{ input: png, left: 270, top: 430 }]).jpeg({ quality: 88 }).toBuffer();
  writeFileSync(SHOTS + 'camera.mjpeg', Buffer.concat(Array.from({ length: 12 }, () => frame)));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${SHOTS}camera.mjpeg`] });
});

test.after(async () => {
  await browser?.close();
  site?.closeAllConnections(); api?.closeAllConnections();
  await Promise.all([site, api].map(s => new Promise(r => (s ? s.close(r) : r()))));
});

async function member(name) {
  tick += 1;
  const email = `att${tick}${Date.now()}@staging.invalid`;
  const start = await h.call('/v1/account/register/start', { method: 'POST', body: { email, phone: '012' + String(30000000 + tick), name, birthDate: '2006-03-14' } });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  const done = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: start.body.pendingId, code: start.body.testCode } });
  const row = await h.db.prepare('SELECT id FROM participants WHERE email = ?').bind(email).first();
  await h.db.prepare('UPDATE participants SET onboarded_at = 1 WHERE id = ?').bind(row.id).run();
  return { email, password: done.body.password, id: row.id };
}

async function open(path, { ctx = null, width = 390, height = 844 } = {}) {
  const context = ctx || await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) problems.push(m.text()); });
  await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: width < 700 });
  await page.evaluateOnNewDocument(a => { localStorage.setItem('athanasios.book.api', a); }, API);
  await page.goto(LOCAL + path, { waitUntil: 'domcontentloaded' });
  return { page, ctx: context, problems };
}
const set = (page, selector, value) => page.$eval(selector, (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, value);
async function signIn(page, m) {
  await page.waitForSelector('#acct-email', { timeout: 8000 });
  await set(page, '#acct-email', m.email);
  await set(page, '#acct-password', m.password);
  await page.$eval('form', f => f.requestSubmit());
}
const shot = (page, name) => page.screenshot({ path: SHOTS + name + '.png' });
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const press = (page, word) => page.evaluate(w => { const b = [...document.querySelectorAll('.at-dialog button, main button')].find(x => x.textContent.trim() === w); if (!b) throw new Error('no button ' + w); b.click(); }, word);
const wordIn = (page, sel, re, ms = 9000) => page.waitForFunction((s, r) => new RegExp(r).test(document.querySelector(s)?.textContent || ''), { timeout: ms }, sel, re);
const rowsToday = () => h.db.prepare('SELECT * FROM attendance WHERE participant_id = ?').bind(youth.id).all().then(r => r.results);
const wipe = () => h.db.prepare('DELETE FROM attendance').run();
async function axe(page, name) {
  await sleep(500);
  await page.evaluate(AXE);
  const bad = await page.evaluate(() => window.axe.run(document.querySelector('.at-dialog') || document.body, { runOnly: ['wcag2a', 'wcag2aa'] }).then(r => r.violations.map(v => v.id + ': ' + v.nodes[0].target.join(' '))));
  assert.deepEqual(bad, [], name);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, name + ' sideways scroll');
}
const kept = page => page.waitForFunction(() => !!localStorage.getItem('athanasios.site.kept.v1'), { timeout: 40000 });

let youthCtx, servantCtx;

test('the member: the code in the account, drawn so a camera reads it, saved as a picture', async () => {
  const { page, ctx, problems } = await open('/account/');
  youthCtx = ctx;
  await signIn(page, youth);
  await page.waitForSelector('[data-home] [data-nav="attendance"]', { timeout: 9000 });
  assert.equal(await page.$('[data-nav="scanner"]'), null, 'a member has no scanner');
  await sleep(700);
  await shot(page, '1-account');
  await page.evaluate(() => { location.hash = '#me/attendance'; });
  await page.waitForSelector('.at-qr svg', { timeout: 9000 });
  assert.equal(await text(page, '.at-pass__hint'), 'وريه للخادم وإنت داخل الاجتماع أو وإنت خارج');
  await axe(page, 'code');
  await shot(page, '2-pass');
  const box = await (await page.$('.at-qr')).screenshot();
  const { data, info } = await sharp(Buffer.from(box)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, LOCAL + '/#att/' + youth.code);
  // the saved picture reads too
  const png = await page.evaluate(async () => {
    const [{ pictureOf }, { readPass }] = await Promise.all([import('/assets/js/attendance/save.js'), import('/assets/js/attendance/store.js')]);
    const b = await pictureOf(readPass());
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  writeFileSync(SHOTS + '2-saved.png', Buffer.from(png));
  const pic = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(jsQR(new Uint8ClampedArray(pic.data), pic.info.width, pic.info.height)?.data, LOCAL + '/#att/' + youth.code);
  // a scanner address typed by a member shows their own code, never the camera
  await page.evaluate(() => { location.hash = '#me/scanner'; });
  await sleep(1200);
  assert.equal(await page.$('.at-cam'), null);
  await kept(page);
  assert.deepEqual(problems, []);
  await page.close();
});

test('the servant: the phone\'s camera opens the home page with the card; record, undo, record at once', async () => {
  const first = await open('/#att/' + youth.code);
  servantCtx = first.ctx;
  await wordIn(first.page, '.at-card', 'سجّل دخولك');
  await press(first.page, 'سجّل دخولك');
  await signIn(first.page, servant);
  // back on the home page, on that very code
  await wordIn(first.page, '.at-card', 'كيرلس سامي عادل', 15000);
  assert.equal(await first.page.evaluate(() => document.documentElement.getAttribute('data-intro')), null, 'no opening');
  const words = await text(first.page, '.at-card');
  assert.match(words, /012\d{8}|\+2012/);
  assert.match(words, /@staging\.invalid/);
  assert.match(words, /٢٠٠٦/);
  assert.doesNotMatch(words, /باسورد/);
  await axe(first.page, 'card');
  await shot(first.page, '4-confirm');
  assert.equal((await rowsToday()).length, 0, 'looking records nothing');
  await press(first.page, 'سجّل الحضور');
  await wordIn(first.page, '.at-card', 'تم تسجيل الحضور');
  assert.equal((await rowsToday())[0].by_id, servant.id);
  await press(first.page, 'تراجع');
  await first.page.waitForFunction(() => !document.querySelector('.at-dialog'));
  assert.equal((await rowsToday()).length, 0, 'taken back');
  assert.equal(await first.page.evaluate(() => location.hash), '');
  assert.deepEqual(first.problems, []);
  await first.page.close();

  const next = await open('/#att/' + youth.code, { ctx: servantCtx });
  await wordIn(next.page, '.at-card', 'كيرلس');
  await next.page.click('.at-check input');
  await press(next.page, 'تراجع');
  await next.page.close();
  const auto = await open('/#att/' + youth.code, { ctx: servantCtx });
  await wordIn(auto.page, '.at-card', 'تم تسجيل الحضور');
  await axe(auto.page, 'recorded');
  await shot(auto.page, '5-auto');
  assert.equal((await rowsToday()).length, 1, 'recorded without a press');
  await press(auto.page, 'تمام');
  await kept(auto.page);
  // the servant's place in the bottom bar, one tap to the scanner
  await auto.page.waitForSelector('.tabbar [data-tab="scanner"]', { timeout: 9000 });
  await sleep(700);
  await shot(auto.page, '0-bar');
  assert.equal(await auto.page.evaluate(() => { const b = document.querySelector('.tabbar').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && [...document.querySelectorAll('.tabbar__tab')].every(t => t.getBoundingClientRect().width >= 44); }), true, 'the bar fits');
  assert.deepEqual(auto.problems, []);
  await auto.page.close();
});

test('the member\'s open page finds out by itself', async () => {
  const { page } = await open('/account/#me/attendance', { ctx: youthCtx });
  await wordIn(page, '.at-done', 'تم تسجيل حضورك');
  await axe(page, 'done');
  await shot(page, '3-done');
  await sleep(5000);
  assert.ok(await page.$('.at-done'), 'it stays');
  // the meeting's day ends while the page is open
  await wipe();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage[k]); if (v && v.code && v.today) localStorage[k] = JSON.stringify({ ...v, day: '2026-01-04' }); } catch { /* not the pass */ } } });
  await page.waitForFunction(() => !document.querySelector('.at-done') && document.querySelector('[data-att-save]'), { timeout: 26000 });
  await page.close();
});

test('the site\'s scanner reads the code from the camera; by name; never twice', async () => {
  const { page, problems } = await open('/account/#me/scanner', { ctx: servantCtx });
  await wordIn(page, '.at-card', 'تم تسجيل الحضور', 20000);
  assert.equal((await rowsToday()).length, 1);
  await press(page, 'تمام');
  await page.waitForFunction(() => !document.querySelector('.at-dialog'));
  await sleep(400);
  await shot(page, '6-scanner');
  await wordIn(page, '.at-card', 'تم تسجيل الحضور بالفعل', 9000);
  assert.equal(await page.$('.at-card .btn--primary'), null, 'no gold button once recorded');
  await sleep(700);
  await shot(page, '5-already');
  await press(page, 'تمام');
  await page.waitForFunction(() => !document.querySelector('.at-dialog'));
  await press(page, 'سجّل بالاسم من غير كود');
  await page.type('#at-q', 'كيرلس');
  await page.waitForSelector('.at-names .ac-row', { timeout: 9000 });
  await shot(page, '6-name');
  assert.equal((await rowsToday()).length, 1);
  await page.evaluate(() => { location.hash = '#me'; });
  await page.waitForSelector('[data-home]');
  await sleep(500);
  assert.deepEqual(problems, []);
  await page.close();
  await wipe();
});

test('no connection: the code opens, the scan is kept with its time and goes by itself later', async () => {
  cut(true);
  try {
    const y = await open('/account/', { ctx: youthCtx });
    await y.page.waitForSelector('[data-offline]', { timeout: 25000 });
    await sleep(500);
    await shot(y.page, '7-offline');
    await y.page.evaluate(() => { location.hash = '#me/attendance'; });
    await y.page.waitForSelector('.at-qr svg', { timeout: 9000 });
    await y.page.close();

    const s = await open('/#att/' + youth.code, { ctx: servantCtx });
    await wordIn(s.page, '.at-card', 'اتحفظ على موبايلك', 25000);
    await sleep(400);
    await shot(s.page, '7-saved');
    assert.equal((await rowsToday()).length, 0);
    await press(s.page, 'تمام');
    // a page that isn't kept says so
    const other = await open('/points/', { ctx: servantCtx });
    assert.match(await text(other.page, 'h1'), /محتاجة نت/);
    await other.page.close();
    const before = Date.now();
    await sleep(1500);
    cut(false);
    await s.page.evaluate(() => dispatchEvent(new Event('online')));
    for (let i = 0; i < 40 && !(await rowsToday()).length; i += 1) await sleep(250);
    const [row] = await rowsToday();
    assert.ok(row, 'sent by itself');
    assert.equal(row.by_id, servant.id);
    assert.ok(row.scanned_ms <= before, 'the time of the scan, not of the sending');
    assert.ok(row.received_ms > row.scanned_ms);
    assert.equal(await s.page.evaluate(() => localStorage.getItem('athanasios.att.queue.v1')), '[]');
    await s.page.close();
  }
  finally { cut(false); }
});

/* a birth date that makes someone this age today, or on a day after it (Cairo) */
const born = (age, on = 0) => {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(Date.now() + on * 86400000));
  return (Number(d.slice(0, 4)) - age) + d.slice(4).replace('02-29', '02-28');
};
const birth = (id, date) => h.db.prepare('UPDATE participants SET birth_date = ? WHERE id = ?').bind(date, id).run();

test('outside the service\'s age: a lock on the code that says why, the store to look at, the scan refused; it opens by itself', async () => {
  const kid = await member('يوسف عادل نجيب'), old = await member('مارك سمير فوزي');
  await birth(kid.id, born(18, 1));
  await birth(old.id, born(31));
  await h.db.prepare("UPDATE participants SET att_code = 'bcdefghij2345672' WHERE id = ?").bind(kid.id).run();
  for (const [who, why, re] of [[kid, 'under', 'بيبدأوا من سن 18'], [old, 'over', 'سنك خارج نطاق الخدمة']]) {
    const { page, ctx, problems } = await open('/account/');
    who.ctx = ctx;
    await signIn(page, who);
    await page.waitForSelector('[data-home] [data-nav="attendance"]', { timeout: 9000 });
    await sleep(700);
    await shot(page, '8-' + why + '-account');
    await page.evaluate(() => { location.hash = '#me/attendance'; });
    await page.waitForSelector('.at-pass--locked [data-locked="' + why + '"]', { timeout: 9000 });
    // what is drawn under the lock can't be read, and isn't their code
    const pic = await sharp(Buffer.from(await (await page.$('.at-lock')).screenshot())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(pic.data), pic.info.width, pic.info.height), null, 'no code');
    assert.equal(await page.$('[data-att-save]'), null, 'nothing to save');
    await axe(page, why + ' code');
    await shot(page, '8-' + why + '-code');
    await page.click('.at-lock');
    await page.waitForSelector('.at-dialog[open] [data-why="' + why + '"]');
    assert.match(await text(page, '.at-dialog'), new RegExp(re));
    await axe(page, why + ' message');
    await shot(page, '8-' + why + '-message');
    await press(page, 'تمام');
    await page.waitForFunction(() => !document.querySelector('.at-dialog'));
    await page.evaluate(() => { location.hash = '#me/points'; });
    await wordIn(page, '.ac-empty', 'اتفرج على الجوايز براحتك');
    await axe(page, why + ' store');
    await shot(page, '8-' + why + '-store');
    assert.equal(await page.evaluate(() => /bcdefghij2345672/.test(JSON.stringify(localStorage))), false, 'the phone never gets the code');
    assert.deepEqual(problems, []);
    await page.close();
  }

  // a picture of the code saved earlier: the servant is told why
  await wipe();
  const s = await open('/#att/bcdefghij2345672', { ctx: servantCtx });
  await wordIn(s.page, '.at-card', 'من سن ١٨ لحد ٣٠', 15000);
  assert.match(await text(s.page, '.at-card'), /يوسف عادل نجيب/);
  assert.doesNotMatch(await text(s.page, '.at-card'), /سجّل الحضور/, 'no recording button');
  await axe(s.page, 'locked card');
  await shot(s.page, '8-under-card');
  assert.equal(await h.db.prepare('SELECT COUNT(*) AS n FROM attendance').first('n'), 0);
  await s.page.close();

  // the birthday: the same account, the page open, no press
  const { page } = await open('/account/#me/attendance', { ctx: kid.ctx });
  await page.waitForSelector('.at-pass--locked', { timeout: 9000 });
  await birth(kid.id, born(18));
  await page.waitForSelector('.at-qr svg', { timeout: 75000 });
  await page.close();
});

test('no connection on the day someone passes the age: the kept page stops showing the code by itself', async () => {
  const last = await member('بيشوي رأفت لبيب');
  await birth(last.id, born(31, 1));
  const { page, ctx } = await open('/account/');
  await signIn(page, last);
  await page.waitForSelector('[data-home] [data-nav="attendance"]', { timeout: 9000 });
  await page.evaluate(() => { location.hash = '#me/attendance'; });
  await page.waitForSelector('.at-qr svg', { timeout: 9000 });
  await kept(page);
  // tomorrow
  await page.evaluate(() => { const k = 'athanasios.att.pass.v1', v = JSON.parse(localStorage[k]); localStorage[k] = JSON.stringify({ ...v, closes: { ...v.closes, on: '2026-01-01' } }); });
  await page.close();
  cut(true);
  try {
    const off = await open('/account/', { ctx });
    await off.page.waitForSelector('[data-offline]', { timeout: 25000 });
    await off.page.evaluate(() => { location.hash = '#me/attendance'; });
    await off.page.waitForSelector('.at-pass--locked [data-locked="over"]', { timeout: 9000 });
    await off.page.close();
  }
  finally { cut(false); }
});

test('signing out forgets the code on this device', async () => {
  const { page } = await open('/account/', { ctx: youthCtx });
  await page.waitForSelector('[data-home]', { timeout: 9000 });
  await page.evaluate(() => document.querySelector('[data-logout]').click());
  await page.waitForSelector('#acct-email');
  assert.equal(await page.evaluate(() => localStorage.getItem('athanasios.att.pass.v1')), null);
  await page.close();
});
