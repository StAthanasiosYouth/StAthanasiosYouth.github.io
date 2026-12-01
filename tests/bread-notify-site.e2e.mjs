// «خبزنا اليومي» P6 on the site (docs/daily-bread/saints/P6-PLAN.md, preview p6/member.html, p6/phone.html?d=bell):
// the real page and home on the real Worker code (tests/bread-world.mjs).
//   «إعداداتي»: no «إشعارات تانية» while BREAD_NOTIFY is off; on → the card, its switches off while the site's
//   notifications are off on the device · the bell: a note sent today, with its kind, its picture and its link
// Run: cd tools && node --experimental-sqlite --no-warnings --test --test-concurrency=1 ../tests/bread-notify-site.e2e.mjs
//   (NOTIFY_SHOTS=1: the built shots in docs/daily-bread/saints/p6/built/)
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { startWorld, seedFor, prime, CHROME } from './bread-world.mjs';
import { dayAdd } from '../worker/src/bread/model.js';
import { cairoText } from '../worker/src/lib/db.js';

const ROOT = new URL('../', import.meta.url);
const puppeteer = createRequire(new URL('tools/package.json', ROOT))('puppeteer-core');
const SHOTS = new URL('docs/daily-bread/saints/p6/built/', ROOT).pathname.replace(/^\/([A-Z]:)/, '$1');
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let w, browser, prog, seed;
test.before(async () => {
  if (process.env.NOTIFY_SHOTS) mkdirSync(SHOTS, { recursive: true });
  w = await startWorld({ sitePort: 4796, apiPort: 4797 });
  prog = await w.program({ dayNo: 5 });
  seed = seedFor(prog.id, 30, 4, 0);
  await w.setting('BREAD_SAINTS', '1');
  await w.setting('BREAD_OCCASIONS', '1');
  const rv = await w.admin('GET', 'bread/saints/review');
  await w.admin('POST', 'bread/saints/publish', { expect: rv.body.expect });
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
});
test.after(async () => { await browser?.close(); await w?.close(); });

async function open(path, vp = DESKTOP) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  await page.setViewport(vp);
  await page.setRequestInterception(true);
  page.on('request', r => (/workers\.dev/.test(r.url()) ? r.abort() : r.continue()));
  await prime(page, w.API, { seed, extra: { ['bread.joined.' + prog.id]: dayAdd(cairoText(Date.now()).slice(0, 10), -4), 'bread.fx': 'off', 'athanasios.intro.member.v1': '1' } });
  await page.goto(w.LOCAL + path, { waitUntil: 'networkidle0' });
  return { ctx, page, problems };
}

test('«إعداداتي»: no new card while BREAD_NOTIFY is off; on → «إشعارات تانية», its switches waiting for «فكّرني»', async () => {
  await w.setting('BREAD_NOTIFY', '0');
  let d = await open('/daily-bread/?s=reminders&from=signin');
  await d.page.waitForSelector('.br-h1');
  await sleep(800);
  assert.equal(await d.page.$('.p6-others'), null);
  await d.ctx.close();
  await w.setting('BREAD_NOTIFY', '1');
  for (const [vp, k] of [[DESKTOP, 'd'], [PHONE, 'm']]) {
    d = await open('/daily-bread/?s=reminders&from=signin', vp);
    await d.page.waitForSelector('.p6-others', { timeout: 10000 });
    const t = await d.page.$eval('.p6-others', n => n.textContent.replace(/\s+/g, ' '));
    assert.match(t, /مناسبات كنيستنا.*الساعة ٩:٠٠ الصبح يوم المناسبة/);
    assert.match(t, /نحب نفكّرك/);
    assert.match(t, /إشعارات الموقع مقفولة على الجهاز ده/);
    assert.equal(await d.page.$$eval('.p6-others .br-switch', b => b.every(x => x.disabled)), true);
    assert.equal(await d.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    if (process.env.NOTIFY_SHOTS) await d.page.screenshot({ path: join(SHOTS, `06-member-off-${k}.webp`), type: 'webp', quality: 84, fullPage: true });
    assert.deepEqual(d.problems, []);
    await d.ctx.close();
  }
});

test('the bell: a note sent today shows with its kind, its picture and its link to «كنيستنا»', async () => {
  await w.setting('BREAD_NOTIFY', '1');
  const now = Date.now();
  const day = cairoText(now).slice(0, 10);
  await w.h.db.prepare(`INSERT INTO bread_notes (id, day, kind, ref, minute, title, body, url, image, status, targets, sent_ms, planned_ms)
    VALUES (?, ?, 'occ', 'abusefeinmartyrdom', 0, 'النهارده عيد استشهاد شفيع كنيستنا', 'الشهيد العظيم أبي سيفين', ?, '/media/2026/img-f6438158.webp', 'sent', 3, ?, ?)`)
    .bind('note:occ:' + day, day, '/daily-bread/?s=church&o=abusefeinmartyrdom&y=' + day.slice(0, 4) + '&from=push', now - 600000, now).run();
  for (const [vp, k] of [[PHONE, 'm'], [DESKTOP, 'd']]) {
    const d = await open('/#notifications', vp);
    await d.page.waitForSelector('.note-item--occasion', { timeout: 10000 });
    const item = await d.page.$eval('.note-item--occasion', n => ({ text: n.textContent.replace(/\s+/g, ' '), href: n.getAttribute('href'), logo: !!n.querySelector('.note-item__logo'), thumb: !!n.querySelector('.note-item__thumb img') }));
    assert.match(item.text, /النهارده عيد استشهاد شفيع كنيستنا.*مناسبات كنيستنا ·/);
    assert.match(item.href, /^daily-bread\/\?s=church&o=abusefeinmartyrdom&y=\d{4}&from=push$/);
    assert.ok(item.logo && item.thumb);
    if (process.env.NOTIFY_SHOTS) await d.page.screenshot({ path: join(SHOTS, `04-bell-${k}.webp`), type: 'webp', quality: 84 });
    assert.deepEqual(d.problems, []);
    await d.ctx.close();
  }
});
