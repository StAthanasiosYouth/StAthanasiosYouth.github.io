// Ordis (assets/ordis/, worker/src/ordis/) in Chrome against the real Worker on SQLite (tools/tutorials/world.mjs):
// he can be dragged and talked to while the bell's window is open, he stays where he was put, Esc closes the chat
// alone; «إزاي أحمّل التطبيق؟» answers with the download; the admin's «الدردشات» lists, opens and erases the talks.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/ordis.e2e.mjs   (SHOTS=<folder> keeps pictures)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';
import { forgetOrdis } from '../worker/src/ordis/public.js';

let s;
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
test.before(async () => {
  s = await openStudio({ port: 4930 + Math.floor(Math.random() * 60) });
  await s.env.DB.prepare("UPDATE settings SET value = '1' WHERE key = 'ORDIS_AI'").run();
  forgetOrdis();
});
test.after(async () => { await s?.close(); });

// the page keeps asking (his state, the bell): «load» is enough, never a quiet network
// the studio has nothing published, and the bell opens only over content: the repo's example stands in for it
const EXAMPLE = readFileSync(new URL('../docs/examples/content.example.json', import.meta.url), 'utf8');
const site = (dev, path) => s.sitePage(dev, path, { setup: async p => {
  await p.evaluateOnNewDocument(text => {
    const real = window.fetch;
    window.fetch = (u, o) => /(^|\/)content\.json|\/v1\/public\/content(\?|$)/.test(String(u && u.url || u)) ? Promise.resolve(new Response(text, { status: 200, headers: { 'content-type': 'application/json' } })) : real(u, o);
  }, EXAMPLE);
  const go = p.goto.bind(p); p.goto = url => go(url, { waitUntil: 'load' }); } });
const box = page => page.evaluate(() => { const r = document.querySelector('.ow').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, host: document.querySelector('.ow').parentNode.nodeName }; });
const ready = page => page.waitForFunction(() => window.OrdisChat && /تكلمه/.test(document.querySelector('.ow')?.getAttribute('aria-label') || ''), { timeout: 20000 });

for (const dev of ['d', 'm']) test(`${dev}: with the bell open he is moved, stays there, and the chat works over it`, async () => {
  const p = await site(dev, '/?ordis=1');
  await ready(p);
  await p.evaluate(() => { location.hash = 'notifications'; });
  await p.waitForSelector('dialog.sheet[open]');
  await sleep(2500);                                       // the window's spring, and his step off its text
  const a = await box(p);
  assert.equal(a.host, 'DIALOG');
  const cx = a.x + a.w / 2, cy = a.y + a.h * .4;
  await p.mouse.move(cx, cy); await p.mouse.down();
  const to = { x: p.viewport().width / 2, y: 260 };
  await p.mouse.move((cx + to.x) / 2, (cy + to.y) / 2, { steps: 8 }); await p.mouse.move(to.x, to.y, { steps: 8 });
  await sleep(200); await p.mouse.up();
  await sleep(3500);                                       // longer than the check that would send him away
  const b = await box(p);
  assert.ok(Math.hypot(b.x + b.w / 2 - to.x, b.y + b.h * .4 - to.y) < 90, JSON.stringify({ a, b, to }));
  assert.ok(await p.$('dialog.sheet[open]'), 'the bell is still open');
  await shot(p, `bell-moved-${dev}`);
  // a tap: the chat, over the bell, and it takes typing
  await p.mouse.click(b.x + b.w / 2, b.y + b.h * .4);
  await p.waitForSelector('.ochat.open');
  await sleep(900);
  await p.type('.ochat input', 'تجربة');
  assert.equal(await p.$eval('.ochat input', n => n.value), 'تجربة');
  await shot(p, `bell-chat-${dev}`);
  await p.keyboard.press('Escape');
  await sleep(900);
  assert.equal(await p.$('.ochat.open'), null);
  assert.ok(await p.$('dialog.sheet[open]'), 'Esc closed the chat alone');
  // the bell closes: he goes home to the page, in the place he was given
  await p.click('dialog.sheet .sheet__close');
  await sleep(1500);
  const c = await box(p);
  assert.equal(c.host, 'BODY');
  assert.ok(Math.hypot(c.x - b.x, c.y - b.y) < 70, JSON.stringify({ b, c }));
  await p.close();
});

test('«إزاي أحط الموقع على الشاشة؟»: the browser\'s own install dialog, no brain asked', async () => {
  const p = await site('d', '/?ordis=1');
  await ready(p);
  await p.evaluate(() => {
    const e = new Event('beforeinstallprompt');
    e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e);
    OrdisChat.open();
  });
  await sleep(700);
  assert.deepEqual((await p.$$eval('.ochat-chips button', n => n.map(x => x.textContent))).slice(0, 2), ['إزاي أحمّل التطبيق؟', 'إزاي أحط الموقع على الشاشة؟']);
  await p.click('.ochat-chips button:nth-child(2)');
  await p.waitForSelector('.ochat-app button.ochat-go');
  await sleep(1500);
  await shot(p, 'app-card');
  await p.click('.ochat-app button.ochat-go');
  await sleep(1200);                                       // no later redraw takes the answer away
  await p.waitForFunction(() => /اتثبت/.test(document.querySelector('.ochat-app').textContent));
  assert.equal(await p.evaluate(() => window.__prompted), true);
  assert.equal((await s.env.DB.prepare('SELECT COUNT(*) AS n FROM ordis_talk').first()).n, 0);
  await p.close();
  // no install dialog (a private window, or not ready yet): the button is there all the same; a tap waits, then the way
  const n = await site('d', '/?ordis=1');
  await ready(n);
  await n.evaluate(() => { addEventListener('beforeinstallprompt', e => { if (e.isTrusted) e.stopImmediatePropagation(); }, true); OrdisChat.open(); });
  await sleep(700);
  await n.click('.ochat-chips button:nth-child(2)');
  await n.waitForSelector('.ochat-app button.ochat-go');
  if (!await n.evaluate(async () => (await import('/assets/js/install.js')).canPrompt())) {
    await n.click('.ochat-app button.ochat-go');
    await n.waitForSelector('.ochat-app .ochat-steps', { timeout: 5000 });
    assert.match(await n.$eval('.ochat-app', x => x.textContent), /متثبت عندك أصلًا.*Incognito.*انسخ لينك الموقع/s);
    await n.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } }); });
    await n.click('.ochat-app button.ochat-go');
    assert.match(await n.evaluate(() => window.__copied), /\/\?app=site$/, 'the link opens on this card');
    assert.ok(await n.$eval('.ochat-log', x => x.scrollHeight - x.scrollTop - x.clientHeight < 80), 'the talk follows the steps');
    await sleep(600);
    await shot(n, 'app-card-manual');
    // the browser becomes ready: the install button comes back by itself
    await n.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
    await n.waitForFunction(() => !document.querySelector('.ochat-app .ochat-steps'));
    await n.click('.ochat-app button.ochat-go');
    await n.waitForFunction(() => /اتثبت/.test(document.querySelector('.ochat-app').textContent));
  } else assert.fail('the dialog should not be ready here');
  await n.close();
  // from another page, the home opens the chat on the download by itself
  const q = await site('m', '/index.html?ordis=1#app-site');
  await q.waitForSelector('.ochat.open .ochat-app', { timeout: 15000 });
  await q.waitForFunction(() => document.querySelector('.ochat-app').children.length > 0);
  await sleep(1500);
  await shot(q, 'app-card-phone');
  await q.close();
});

test('the Android app, the site on the screen and the iPhone are three answers, told apart in plain words', async () => {
  const p = await site('d', '/?ordis=1');
  await ready(p);
  const said = {
    app: ['عايز أحمّل التطبيق', 'فين لينك تطبيق الأندرويد؟', 'عايز apk', 'نزّلي تطبيق الأسرة'],
    site: ['عايز أحط الموقع من بره', 'إزاي أضيف الموقع على الشاشة الرئيسية', 'أحمل الموقع إزاي'],
    iphone: ['فيه تطبيق للآيفون؟', 'عايز التطبيق على iPhone'],
    '': ['إيه الفرق بين التطبيق والموقع؟', 'التطبيق مش شغال عندي', 'عايز تطبيق واتساب', 'الاجتماع الجاي إمتى؟', 'الموقع فيه إيه؟', 'عايز التطبيق من بره']
  };
  for (const [what, list] of Object.entries(said)) for (const x of list) assert.equal(await p.evaluate(t => OrdisChat.wants(t), x), what, x);
  await p.evaluate(() => OrdisChat.open());
  await sleep(700);
  await p.click('.ochat-chips button');
  await p.waitForSelector('.ochat-app a.ochat-go[href="/app/"]');
  assert.equal((await s.env.DB.prepare('SELECT COUNT(*) AS n FROM ordis_talk').first()).n, 0);
  await p.close();
});

for (const dev of ['d', 'm']) test(`${dev}: the admin's «الدردشات»: the list, a talk, erasing`, async () => {
  const now = Date.now();
  const put = (at, who, said, reply, rude = 0) => s.env.DB.prepare('INSERT INTO ordis_talk (at, who, account_id, page, said, reply, rude) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(at, who, who.startsWith('a:') ? who.slice(2) : null, '/points/', said, reply, rude).run();
  await s.env.DB.prepare('DELETE FROM ordis_talk').run();
  await put(now - 26 * 3600e3, 'v:12ab34cd', 'الاجتماع الجاي إمتى؟', 'يوم الأحد 8 بالليل ⛪');
  await put(now - 60e3, 'v:12ab34cd', 'إنت غبي', 'براحة عليا 😅 هتلاقيها في «نقاطي» ⟦/points/|نقاطي⟧ على طول', 1);
  await put(now - 30e3, 'v:99ff', 'معايا كام نقطة؟', 'ادخل حسابك الأول');
  const a = await s.adminPage(dev);
  await a.waitForFunction(() => A.AREAS.some(x => x.key === 'ordis'));
  await a.evaluate(() => A.go('ordis', 'ordistalks'));
  await a.waitForSelector('.ordis-talks__b');
  await sleep(700);
  assert.equal((await a.$$('.ordis-talks__b')).length, 2);
  await shot(a, `admin-talks-${dev}`);
  await a.evaluate(() => [...document.querySelectorAll('.ordis-talks__b')].find(b => /غبي/.test(b.textContent)).click());
  await a.waitForSelector('#sheet[open] .ordis-talk__turn');
  await sleep(700);
  assert.equal((await a.$$('#sheet .ordis-talk__day')).length, 2);
  // the button's name is not run into the words: it stands under them, once
  const replies = await a.$$eval('#sheet .ordis-talk__reply', l => l.map(n => n.textContent));
  assert.equal(replies[1], 'براحة عليا 😅 هتلاقيها في «نقاطي» على طول');
  assert.deepEqual(await a.$$eval('#sheet .ordis-talk__link', l => l.map(n => n.textContent)), ['نقاطي']);
  assert.match(await a.$eval('#sheet .ordis-talk__page', n => n.textContent), /كان في: نقاطي/);
  assert.ok(await a.$eval('#sheet .ordis-talk', n => n.scrollWidth <= n.clientWidth + 1));
  await shot(a, `admin-talk-${dev}`);
  const press = text => a.evaluate(t => { [...document.querySelectorAll('dialog[open] button')].reverse().find(b => b.textContent.trim() === t).click(); }, text);
  await press('امسح الشات ده');
  await sleep(500);
  await press('امسح');
  await a.waitForFunction(() => document.querySelectorAll('.ordis-talks__b').length === 1 && !document.querySelector('#sheet[open]'), { timeout: 8000 });
  assert.equal((await s.env.DB.prepare('SELECT COUNT(*) AS n FROM ordis_talk').first()).n, 1);
  await a.evaluate(() => A.go('ordis', 'ordisbrain'));
  await a.waitForFunction(() => /شغّله للكل/.test(document.body.textContent));
  await a.close();
});

// the buttons to Gmail: a phone opens the app that is on it, never a store; a computer opens the Spam folder itself
for (const [dev, ua, wants] of [
  ['m', 'Mozilla/5.0 (Linux; Android 13; K) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36', [/^intent:#Intent;.*package=com\.google\.android\.gm;S\.browser_fallback_url=https%3A%2F%2Fmail\.google\.com.*;end$/]],
  ['m', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', [/^googlegmail:\/\/$/, /^https:\/\/mail\.google\.com\/mail\/u\/0\/#spam$/]],
  ['m', 'Mozilla/5.0 (Linux; Android 13; K; wv) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36 [FBAN/FB4A;FBAV/480.0]', [/^https:\/\/mail\.google\.com\/mail\/u\/0\/#spam$/]],
  ['d', null, [/^https:\/\/mail\.google\.com\/mail\/u\/0\/#spam$/]]]) test(`«الكود ما وصلش» on ${ua ? ua.slice(13, 32) : 'a computer'}: the right way to Gmail`, async () => {
  const p = await site(dev, '/?ordis=1');
  if (ua) { await p.evaluateOnNewDocument(u => Object.defineProperty(navigator, 'userAgent', { get: () => u }), ua); await p.reload({ waitUntil: 'load' }); }
  await ready(p);
  await p.evaluate(() => window.OrdisChat.open());
  await p.waitForSelector('.ochat.open');
  await p.type('.ochat input', 'الكود ما وصلش'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => /Gmail/.test(document.querySelector('.ochat-card')?.textContent || ''), { timeout: 20000 });
  await sleep(600);
  await shot(p, `gmail-${dev}-${ua ? ua.length : 0}`);
  const links = await p.$$eval('.ochat-card .ochat-go', l => l.map(a => a.getAttribute('href')).filter(h => !/wa\.me|^tel:/.test(h)));
  assert.equal(links.length, wants.length, JSON.stringify(links));
  links.forEach((h, i) => assert.match(h, wants[i]));
  assert.ok(!links.some(h => /market:|play\.google/.test(h)));
  await p.close();
});
