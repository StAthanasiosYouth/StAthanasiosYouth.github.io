// «الأعياد» (docs/GREETINGS.md) in the real panel (AdminGreet.html) and the site's bell (assets/js/bell.js), in Chrome,
// against the REAL Worker on SQLite (the tutorials studio world, demo data; no push leaves the machine):
//   an area of its own · the switch · the feasts and their days · own words, back to the first ones · one feast off ·
//   a message by hand, confirmed, sent once · the log · the message in the site's bell · no sideways scroll.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/greet.e2e.mjs   (GREET_SHOTS=<folder>: screenshots)
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { openStudio, sleep, STILL_CSS } from '../tools/tutorials/world.mjs';

const SHOTS = process.env.GREET_SHOTS || '';
let s;
const sql = q => s.env.DB.raw.prepare(q);
test.before(async () => {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  s = await openStudio({ port: 4630 + Math.floor(Math.random() * 300) });
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  s.env.FCM_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'athanasios-test', client_email: 'push@athanasios-test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  s.env.JOBS = { sent: [], async send(job) { this.sent.push(job); } };
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('PUSH_SENDER', 'worker', 0) ON CONFLICT(key) DO UPDATE SET value = 'worker'");
  // the site needs a published content.json: the repo's own, with an empty bell
  const content = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'));
  content.notifications = [];
  sql("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-1', 'content', 'site', 1, 'h', ?, 1, 'pub-1', 0)").run(JSON.stringify(content));
  for (let i = 0; i < 24; i++) sql("INSERT INTO push_devices (id, token, audience, topics, created_ms, last_ms) VALUES (?, ?, 'public', '[]', 1, 1)").run('h' + String(i).padStart(2, '0').repeat(20), ('tok_' + i + '_').padEnd(150, 'x'));
});
test.after(async () => { await s?.close(); });

const shot = async (page, name, full = true) => {
  if (!SHOTS) return;
  await page.addStyleTag({ content: STILL_CSS });
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
};
const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
async function open(dev) {
  const page = await s.adminPage(dev);
  await page.evaluate(() => A.go('greetings'));
  await page.waitForSelector('[data-feast="nativity"]', { timeout: 8000 });
  return page;
}
const type = (page, sel, value) => page.$eval(sel, (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, value);

test('its own area, the switch, the feasts', async () => {
  const page = await open('d');
  assert.equal(await page.evaluate(() => A.AREAS.some(a => a.key === 'greetings' && a.label === 'الأعياد' && a.subs.length === 3)), true);
  assert.match(await text(page, '[data-act="greet-switch"]'), /مقفولة/);
  assert.match(await text(page, '[data-feast="nativity"]'), /عيد الميلاد المجيد.*٧ يناير.*١٠:٠٠ ص/);
  assert.equal((await page.$$('[data-feast]')).length, 12);
  await shot(page, 'admin-d');
  await page.$eval('[data-act="greet-switch"] input', n => n.click());
  await page.waitForFunction(() => /شغالة\. الجاية/.test(document.querySelector('[data-act="greet-switch"]').textContent), { timeout: 8000 });
  assert.equal(sql("SELECT value FROM settings WHERE key = 'GREET_NOTIFY'").get().value, '1');
  await page.$eval('[data-feast="palm"] input[type="checkbox"]', n => n.click());
  await page.waitForFunction(() => /موقوف/.test(document.querySelector('[data-feast="palm"]').textContent), { timeout: 8000 });
  assert.equal(await sideScroll(page), false);
  await page.browserContext().close();
});

test('a feast\'s own words and hour, and back to the first ones', async () => {
  const page = await open('m');
  assert.equal(await sideScroll(page), false);
  await shot(page, 'admin-m');
  await page.$eval('[data-feast="nativity"] [data-act="greet-edit"]', n => n.click());
  await page.waitForSelector('#sheet[open] [data-act="greet-save"]');
  await type(page, '#sheet input[type="text"]', 'ميلاد مجيد يا أسرتنا');
  await type(page, '#sheet input[type="time"]', '11:30');
  assert.equal(await text(page, '#sheet .push-phone__title'), 'ميلاد مجيد يا أسرتنا');
  await shot(page, 'edit-m', false);
  await page.$eval('[data-act="greet-save"]', n => n.click());
  await page.waitForFunction(() => /بكلامك.*١١:٣٠ ص/.test(document.querySelector('[data-feast="nativity"]').textContent), { timeout: 8000 });
  await sleep(500);
  await page.$eval('[data-feast="nativity"] [data-act="greet-edit"]', n => n.click());
  await page.waitForSelector('#sheet[open] [data-act="greet-reset"]');
  await page.$eval('[data-act="greet-reset"]', n => n.click());
  await page.waitForFunction(() => /^(?!.*بكلامك).*١٠:٠٠ ص/.test(document.querySelector('[data-feast="nativity"]').textContent), { timeout: 8000 });
  await page.browserContext().close();
});

test('a message by hand: from a feast\'s words, confirmed, sent once, in the log and in the site\'s bell', async () => {
  const page = await open('d');
  await page.evaluate(() => A.go('greetings', 'greetwrite'));
  await page.waitForSelector('.greet-compose');
  await shot(page, 'write-d');
  await page.select('.greet-compose select', 'nativity');
  assert.equal(await page.$eval('.greet-compose input[type="text"]', n => n.value), 'عيد ميلاد مجيد 🌟');
  await type(page, '.greet-compose input[type="text"]', 'رسالة من الخدام');
  await type(page, '.greet-compose textarea', 'كل سنة وانتوا طيبين، مستنيينكم الأحد.');
  await page.$eval('[data-act="greet-send"]', n => n.click());
  await page.waitForSelector('dialog.modal .greet-quote');
  await shot(page, 'confirm-d', false);
  assert.equal(sql('SELECT COUNT(*) AS n FROM push_sends').get().n, 0, 'nothing before the yes');
  await page.$$eval('dialog.modal button', b => b.find(x => /ابعت دلوقتي/.test(x.textContent)).click());
  await page.waitForFunction(() => /رسالة من الخدام.*رسالة بإيدك.*٢٤ موبايل/.test(document.querySelector('#view').textContent), { timeout: 8000 });
  assert.equal(sql('SELECT COUNT(*) AS n FROM push_sends').get().n, 1);
  await shot(page, 'sent-d');
  await page.evaluate(() => A.go('greetings', 'greetwrite'));
  await page.waitForSelector('.greet-compose');
  assert.equal(await page.$eval('.greet-compose input[type="text"]', n => n.value), '', 'a new form');
  await page.browserContext().close();

  const site = await s.sitePage('m', '/');
  await site.waitForFunction(() => document.querySelector('#bell .bell__badge') && !document.querySelector('#bell .bell__badge').hidden, { timeout: 15000 });
  await sleep(2500);
  await site.$eval('#bell', n => n.click());
  await site.waitForSelector('.note-item--greeting', { timeout: 8000 });
  assert.match(await text(site, '.note-item--greeting'), /رسالة من الخدام.*مستنيينكم الأحد\..*من أسرتنا/);
  await shot(site, 'bell-m', false);
  await site.browserContext().close();
  assert.deepEqual(s.errors || [], []);
});
