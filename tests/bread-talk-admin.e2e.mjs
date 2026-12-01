// «خبزنا اليومي» P5b — «التعليقات» in the admin (apps-script/AdminTalk.html → admin/, the approved preview
// docs/daily-bread/saints/p5b/admin.js): the real admin in Chrome (its CSP), the Worker faked (tests/fakes/bread-worker.mjs).
//   the tab only while «مناسبات كنيستنا» or the reactions are on · the stay and its calm note · delete with a reason ·
//   «امسح كل التعليقات» on a card that is over · lock · «اتمسحت» · the settings card · phone and desktop, no sideways scroll
// Run: cd tools && node --test --test-concurrency=1 ../tests/bread-talk-admin.e2e.mjs   (TALK_SHOTS=1: screenshots)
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

const PORT = 4749;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SITE = 'https://stathanasiosyouth.github.io';
const ADMIN = 'mina.servant@example.com';
const SHOTS = `${ROOT}docs/daily-bread/saints/p5b/built/`;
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
function freshWorker({ occasions = true } = {}) {
  fake = createBreadWorker({ origin: LOCAL, today: cairoDay(), admin: ADMIN });
  fake.state.settings.occasions = occasions;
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
  if (process.env.TALK_SHOTS) mkdirSync(SHOTS, { recursive: true });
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
  if (process.env.TALK_SHOTS) {
    await sleep(2500);
    await page.addStyleTag({ content: '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; caret-color: transparent !important; } .intro, .p8intro { display: none !important; }' });
  }
  return { context, page, problems };
}
async function go(page, sub) {
  await page.evaluate(s => A.go('bread', s), sub);
  await page.waitForFunction(s => A.area === 'bread' && A.sub.bread === s && document.querySelector('#view .ba'), { timeout: 8000 }, sub);
  await sleep(300);
}
const tabs = page => page.$$eval('#subtabs .tab', nodes => nodes.map(n => n.textContent.trim()));
const shot = async (page, name) => {
  if (!process.env.TALK_SHOTS) return;
  await page.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.replaceChildren(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.mouse.move(2, 2);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}${name}.png` });
};
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const posts = path => fake.state.calls.filter(c => c.method === 'POST' && path.test(c.path));
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());

test('the tab: only while «مناسبات كنيستنا» (or the reactions) are on, beside «التأملات»', async () => {
  freshWorker({ occasions: false });
  const d = await open();
  await go(d.page, 'breadprograms');
  assert.ok(!(await tabs(d.page)).includes('التعليقات'));
  fake.state.settings.occasions = true;
  await d.page.evaluate(() => A.bread.refresh());
  await d.page.waitForFunction(() => [...document.querySelectorAll('#subtabs .tab')].some(t => t.textContent.trim() === 'التعليقات'), { timeout: 8000 });
  const t = await tabs(d.page);
  assert.equal(t[t.indexOf('التأملات') + 1], 'التعليقات');
  assert.deepEqual(d.problems, []);
  await d.context.close();
});

test('the list, the stay and its note, delete with a reason, lock, clear once over, «اتمسحت»', async () => {
  freshWorker();
  for (const [vp, k] of [[DESKTOP, 'd'], [PHONE, 'm']]) {
    freshWorker();
    const d = await open({ viewport: vp });
    await go(d.page, 'breadtalk');
    await d.page.waitForSelector('.ba-refl-item', { timeout: 8000 });
    assert.match(await text(d.page, '.ba-private'), /الاسم الأول واسم الأب/);
    assert.match(await text(d.page, '.ba-refl-item header'), /مارينا عادل سمير.*بيظهر «مارينا عادل»/);
    assert.equal(await sideScroll(d.page), false);
    await shot(d.page, `20-admin-list-${k}`);
    if (k === 'm') { assert.deepEqual(d.problems, []); await d.context.close(); continue; }
    // the stay: Makarios two weeks → the calm note about Theophilus's day
    await d.page.select('[data-act="talk-stay"][aria-label*="مكاريوس"]', '14');
    await d.page.waitForFunction(() => /خلي بالك/.test(document.querySelector('.ba-talk-stay .ba-note')?.textContent || ''), { timeout: 8000 });
    assert.match(await text(d.page, '.ba-talk-stay .ba-note'), /١٢ فبراير.*مناسبتين: الجديدة فوق/);
    assert.deepEqual(posts(/talk\/stay$/).at(-1).body, { key: 'occ:makariosrepose:2027', days: 14 });
    await shot(d.page, '21-admin-stay-d');
    // delete one with a reason
    await d.page.$eval('[data-act="talk-delete"]', b => b.click());   // (a toast may sit over it)
    await d.page.waitForSelector('dialog.modal[open] select');
    assert.match(await text(d.page, 'dialog.modal[open]'), /صاحبه مش بيوصله إشعار/);
    await shot(d.page, '22-admin-confirm-d');
    await d.page.select('dialog.modal[open] select', 'spam');
    await d.page.$$eval('dialog.modal[open] .modal__actions button', b => b[1].click());
    await d.page.waitForFunction(() => document.querySelectorAll('[data-act="talk-delete"]').length === 2, { timeout: 8000 });
    assert.deepEqual(posts(/talk\/delete$/)[0].body, { id: 'tc-000000000001', why: 'spam' });
    // lock the card shown now
    await d.page.$eval('[data-act="talk-lock"]', b => b.click());
    await d.page.waitForFunction(() => /مقفولة/.test(document.querySelector('#view').textContent), { timeout: 8000 });
    // clear the one that is over
    await d.page.$eval('[data-act="talk-clear"]', b => b.click());
    await d.page.waitForSelector('dialog.modal[open]');
    await shot(d.page, '23-admin-clear-d');
    await d.page.$$eval('dialog.modal[open] .modal__actions button', b => b[1].click());
    await d.page.waitForFunction(() => /اتمسحت كلها/.test(document.querySelector('#view').textContent), { timeout: 8000 });
    // «اتمسحت»
    await d.page.$$eval('.filter-chip', b => b.find(x => x.textContent.trim() === 'اتمسحت').click());
    await d.page.waitForFunction(() => /السبب: إعلان أو spam/.test(document.querySelector('#view').textContent), { timeout: 8000 });
    await shot(d.page, '24-admin-deleted-d');
    assert.deepEqual(d.problems, []);
    await d.context.close();
  }
});

test('«الإعدادات»: the card «التفاعل على مناسبات كنيستنا», the switch and the default stay', async () => {
  freshWorker();
  for (const [vp, k] of [[DESKTOP, 'd'], [PHONE, 'm']]) {
    const d = await open({ viewport: vp });
    await go(d.page, 'breadsettings');
    await d.page.waitForSelector('[data-act="talk-settings"]');
    assert.match(await text(d.page, '[data-act="talk-settings"]'), /أعجبني، أحببته، أدعمه، صلاة، أحزنني/);
    assert.equal(await sideScroll(d.page), false);
    await d.page.evaluate(() => document.querySelector('[data-act="talk-settings"]').scrollIntoView({ block: 'start' }));
    await shot(d.page, `25-admin-settings-${k}`);
    if (k === 'd') {
      await d.page.select('[data-act="talk-default-stay"]', '3');
      await sleep(600);
      assert.deepEqual(posts(/bread\/settings$/).at(-1).body, { talkStay: 3 });
      // the switch is the Primary Admin's: disabled for anyone else
      const primary = await d.page.evaluate(() => !!(A.access && A.access.primary));
      assert.equal(await d.page.$eval('[data-act="bread-talk-switch"] input', i => i.disabled), !primary);
      if (primary) {
        await d.page.$eval('[data-act="bread-talk-switch"] input', i => i.click());
        await sleep(600);
        assert.deepEqual(posts(/bread\/settings$/).at(-1).body, { talk: true });
      }
    }
    assert.deepEqual(d.problems, []);
    await d.context.close();
  }
});
