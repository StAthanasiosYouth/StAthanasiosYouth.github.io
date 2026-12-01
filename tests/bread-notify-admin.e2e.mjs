// «خبزنا اليومي» P6 — «الإشعارات» in the admin (apps-script/AdminNotify.html → admin/, the approved preview
// docs/daily-bread/saints/p6/admin.js): the real admin in Chrome (its CSP), the Worker faked (tests/fakes/bread-worker.mjs,
// its list made by the Worker's own buildDay over the files published in the repo).
//   the tab before «الإعدادات» · the main switch (Primary) · each kind on/off and its time · the gap · «الإشعارات الجاية»
//   with «غيّر الميعاد» / «وقّف» / «رجّعه» · the test send · «الإعدادات» pointer · the occasion's window row · no sideways scroll
// Run: cd tools && node --test --test-concurrency=1 ../tests/bread-notify-admin.e2e.mjs   (NOTIFY_SHOTS=1: screenshots)
import { existsSync, mkdirSync } from 'node:fs';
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

const PORT = 4751;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SITE = 'https://stathanasiosyouth.github.io';
const ADMIN = 'mina.servant@example.com';
const SHOTS = `${ROOT}docs/daily-bread/saints/p6/built/`;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const TIMING = { gisSlow: 700, gisFail: 2500, button: 3000, silent: 1500, slow: 900, fail: 4000, render: 8000, beat: 900, beatFail: 2500 };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let world, server, browser, fake;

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
function freshWorker() {
  fake = createBreadWorker({ origin: LOCAL, today: cairoDay(), admin: ADMIN });
  fake.state.settings.occasions = true;
  fake.state.settings.saints = true;
  return fake;
}
async function handle(request) {
  const url = request.url();
  if (fake && url.startsWith(WORKER_URL + '/v1/admin/bread/')) return fake.handle(request);
  if (url.startsWith(WORKER_URL)) {
    if (request.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-origin': LOCAL, 'access-control-allow-headers': 'authorization, content-type, idempotency-key, accept, x-edit-session', 'access-control-allow-methods': 'GET, POST' }, body: '' };
    return { status: 404, headers: { 'access-control-allow-origin': LOCAL, 'content-type': 'application/json' }, body: JSON.stringify({ ok: false, code: 'not_found', message: 'x' }) };
  }
  return null;
}

test.before(async () => {
  if (process.env.NOTIFY_SHOTS) mkdirSync(SHOTS, { recursive: true });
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
  page.on('console', message => { if (/Content Security Policy|Refused to/i.test(message.text())) problems.push(`csp: ${message.text()}`); });
  page.on('dialog', async dialog => { problems.push(`native ${dialog.type()}`); await dialog.dismiss(); });
  await page.setViewport(viewport);
  await interceptGoogle(page, { post: body => world.post(body) }, { handle });
  await page.goto(`${LOCAL}/admin/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.gis-stub');
  await page.click('.gis-stub');
  await page.waitForFunction(() => window.A && A.state && !document.getElementById('shell').hidden, { timeout: 15000 });
  await page.waitForFunction(() => A.bread && A.bread.programs, { timeout: 8000 });
  if (process.env.NOTIFY_SHOTS) {
    await sleep(2500);
    await page.addStyleTag({ content: '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; caret-color: transparent !important; } .intro, .p8intro { display: none !important; }' });
  }
  return { context, page, problems };
}
async function go(page, sub) {
  await page.evaluate(s => A.go('bread', s), sub);
  await page.waitForFunction(s => A.area === 'bread' && A.sub.bread === s && document.querySelector('#view .ba, #view .sa'), { timeout: 8000 }, sub);
  await sleep(300);
}
const tabs = page => page.$$eval('#subtabs .tab', nodes => nodes.map(n => n.textContent.trim()));
const shot = async (page, name, full = false) => {
  if (!process.env.NOTIFY_SHOTS) return;
  await page.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.replaceChildren(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.mouse.move(2, 2);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage: full });
};
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const posts = path => fake.state.calls.filter(c => c.method === 'POST' && path.test(c.path));
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());

test('the tab before «الإعدادات»; the cards, the list from the published files; phone and desktop', async () => {
  for (const [vp, k] of [[DESKTOP, 'd'], [PHONE, 'm']]) {
    freshWorker();
    const d = await open({ viewport: vp });
    await go(d.page, 'breadprograms');
    const t = await tabs(d.page);
    assert.equal(t[t.indexOf('الإعدادات') - 1], 'الإشعارات');
    await go(d.page, 'breadnotify');
    await d.page.waitForSelector('[data-note="note:occ:2026-12-04"]', { timeout: 8000 });
    assert.match(await text(d.page, '[data-note="note:occ:2026-12-04"]'), /النهارده عيد استشهاد شفيع كنيستنا.*الجمعة ٤ ديسمبر · ٢٥ هاتور · ٩:٠٠ ص/);
    assert.match(await text(d.page, '[data-note="note:feast:2026-12-01"]'), /تذكار القديسان قزمان ودميان/);
    assert.match(await text(d.page, '[data-act="notify-switch"]'), /مقفولة/);
    assert.match(await text(d.page, '#view'), /يناير:.*لسه متنشرش/);
    assert.match(await text(d.page, '#view'), /بياناتهم ناقصة/);
    assert.equal(await sideScroll(d.page), false);
    await shot(d.page, `10-admin-tab-${k}`, true);
    await d.page.$$eval('.filter-chip', b => b.find(x => x.textContent.trim() === 'المناسبات').click());
    await sleep(400);
    assert.equal(await d.page.$('[data-note^="note:feast"]'), null);
    await d.page.evaluate(() => document.querySelector('.p8-list').scrollIntoView({ block: 'start' }));
    await shot(d.page, `11-admin-occ-${k}`);
    assert.deepEqual(d.problems, []);
    await d.context.close();
  }
});

test('the switches, the times, the gap, the rules (time, stop, back), the test send', async () => {
  freshWorker();
  const d = await open();
  await go(d.page, 'breadprograms');
  await go(d.page, 'breadnotify');
  await d.page.waitForSelector('[data-act="notify-gap"]');
  const last = () => posts(/bread\/notify$/).at(-1).body;
  await d.page.$$eval('[data-act="notify-gap"] input', i => i[2].click());
  await sleep(700);
  assert.deepEqual(last(), { gap: 45 });
  await d.page.$eval('[data-act="notify-occ-time"] input', i => { i.value = '١٠:٠٠ ص'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(700);
  assert.deepEqual(last(), { occTime: '10:00' });
  await d.page.$eval('[data-act="notify-kind-feast"] input', i => i.click());
  await sleep(700);
  assert.deepEqual(last(), { feastOn: false });
  const primary = await d.page.evaluate(() => !!(A.access && A.access.primary));
  assert.equal(await d.page.$eval('[data-act="notify-switch"] input', i => i.disabled), !primary);
  // «غيّر الميعاد»: a time of its own
  await d.page.waitForSelector('[data-note="note:occ:2026-12-04"] [data-act="notify-when"]');
  await d.page.$eval('[data-note="note:occ:2026-12-04"] [data-act="notify-when"]', b => b.click());
  await d.page.waitForSelector('dialog.modal[open] .ba-choices');
  await shot(d.page, '12-admin-time-d');
  await d.page.$eval('dialog.modal[open] input[value="own"]', i => i.click());
  await d.page.$eval('dialog.modal[open] .ba-time', i => { i.value = '٧:٣٠ م'; });
  await d.page.$$eval('dialog.modal[open] .modal__actions button', b => b[1].click());
  await d.page.waitForFunction(() => /ميعاد خاص/.test(document.querySelector('[data-note="note:occ:2026-12-04"]')?.textContent || ''), { timeout: 8000 });
  assert.deepEqual(posts(/notify\/rule$/).at(-1).body, { occasion: 'abusefeinmartyrdom', time: '19:30' });
  // «وقّف» this year, then «رجّعه»
  await d.page.$eval('[data-note="note:occ:2026-12-04"] [data-act="notify-stop"]', b => b.click());
  await d.page.waitForSelector('dialog.modal[open] .ba-choices');
  await shot(d.page, '13-admin-stop-d');
  await d.page.$$eval('dialog.modal[open] .modal__actions button', b => b[1].click());
  await d.page.waitForFunction(() => /موقوف السنة دي/.test(document.querySelector('[data-note="note:occ:2026-12-04"]')?.textContent || ''), { timeout: 8000 });
  assert.deepEqual(posts(/notify\/rule$/).at(-1).body, { occasion: 'abusefeinmartyrdom', off: 'year' });
  await d.page.$$eval('[data-note="note:occ:2026-12-04"] button', b => b.find(x => /رجّعه/.test(x.textContent)).click());
  await d.page.waitForFunction(() => !/موقوف/.test(document.querySelector('[data-note="note:occ:2026-12-04"]')?.textContent || ''), { timeout: 8000 });
  // the test send
  await d.page.$eval('[data-act="notify-test-occ"]', b => b.click());
  await d.page.waitForSelector('dialog.modal[open]');
  assert.match(await text(d.page, 'dialog.modal[open]'), /اتبعتت تجربة «مناسبات كنيستنا»/);
  await shot(d.page, '14-admin-test-d');
  assert.deepEqual(fake.state.notify.tests, ['occ']);
  assert.deepEqual(d.problems, []);
  await d.context.close();
});

test('«الإعدادات» points to the tab; the occasion window shows its «الإشعار»', async () => {
  for (const [vp, k] of [[DESKTOP, 'd'], [PHONE, 'm']]) {
    freshWorker();
    const d = await open({ viewport: vp });
    await go(d.page, 'breadsettings');
    await d.page.waitForSelector('[data-act="notify-open"]');
    assert.equal(await sideScroll(d.page), false);
    await shot(d.page, `16-admin-settings-${k}`);
    await d.page.$eval('[data-act="notify-open"]', b => b.click());
    await d.page.waitForFunction(() => A.sub.bread === 'breadnotify' && document.querySelector('[data-note]'), { timeout: 8000 });
    await shot(d.page, `15-admin-off-${k}`, true);
    assert.deepEqual(d.problems, []);
    await d.context.close();
  }
  freshWorker();
  const d = await open();
  await go(d.page, 'breadprograms');
  await go(d.page, 'breadnotify');
  await d.page.waitForSelector('[data-note]');
  await go(d.page, 'breadoccasions');
  await d.page.waitForSelector('[data-occasion="abusefeinmartyrdom"]', { timeout: 8000 });
  await d.page.$$eval('[data-occasion="abusefeinmartyrdom"] button', b => b.find(x => /عدّل/.test(x.textContent)).click());
  await d.page.waitForSelector('dialog.modal[open] [data-act="notify-occ-row"]', { timeout: 8000 });
  assert.match(await text(d.page, 'dialog.modal[open] [data-act="notify-occ-row"]'), /الميعاد الافتراضي ٩:٠٠ ص يوم المناسبة · الجاي الجمعة ٤ ديسمبر/);
  await d.page.$eval('dialog.modal[open] [data-act="notify-occ-row"]', n => n.scrollIntoView({ block: 'center' }));
  await shot(d.page, '17-admin-occasion-d');
  assert.deepEqual(d.problems, []);
  await d.context.close();
});
