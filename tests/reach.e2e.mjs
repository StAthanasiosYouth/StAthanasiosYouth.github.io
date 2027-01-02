// «الإشعارات» (push/reach.js, AdminGreet.html reachPage) in the real panel, in Chrome, against the REAL Worker on SQLite:
//   the numbers · who each message reached · the rest only · a message to a group, written in the page · the same words for a
//   cancelled meeting go to the rest · no sideways scroll.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/reach.e2e.mjs   (GREET_SHOTS=<folder>: screenshots)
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
const type = (page, sel, value) => page.$eval(sel, (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }, value);

test('«الإشعارات»: who each message reached, the rest only, a group, in the page itself', async () => {
  const now = Date.now();
  const first = 'greet:own:abcdef123456';
  const day = new Date(now).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  sql("INSERT INTO greet_notes (id, kind, day, title, body, status, targets, by, claimed_ms, sent_ms) VALUES (?, 'own', ?, 'اجتماع الأحد ملغي', 'مفيش اجتماع الأحد. مستنيينك الأحد اللي بعده.', 'sent', 20, 'x@example.com', ?, ?)").run(first, day, now - 600000, now - 600000);
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT(key) DO UPDATE SET value = 'on'");
  sql("INSERT OR REPLACE INTO push_reached (ref, device_id, ok, platform, at_ms) SELECT ?, id, 1, platform, ? FROM push_devices WHERE audience = 'public' LIMIT 20").run(first, now);
  const add = sql(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, is_servant, eligibility_override)
    VALUES (?, ?, ?, ?, ?, 1, 'self', 'otp', ?, ?, '2003-03-12', 'active', 'h', 'e', 1, 1, 'self', 'self', 1, 1, ?, ?)`);
  [['p-a', 'مريم عادل', 0, 'eligible'], ['p-b', 'أبانوب سمير', 0, 'eligible'], ['p-c', 'كارين مجدي', 0, 'guest'], ['p-d', 'توماس فؤاد', 1, 'eligible']].forEach(([id, name, servant, state]) => add.run(id, name, name, id + '@example.com', id + '@example.com', id, id, servant, state));
  const who = sql("SELECT id FROM participants WHERE id = 'p-a'").get().id;
  sql("UPDATE push_devices SET account_id = ? WHERE id IN (SELECT id FROM push_devices WHERE id NOT IN (SELECT device_id FROM push_reached) LIMIT 1)").run(who);
  for (const dev of (process.env.DEV || 'd,m').split(',')) {
    const page = await s.adminPage(dev);
    await page.evaluate(() => A.go('content', 'notifications'));
    await page.waitForSelector('[data-reach]', { timeout: 8000 });
    assert.match(await text(page, `[data-reach="${first}"]`), /للكل.*سارية.*٢٠ من ٢٤.*لسه ما وصلتش لـ٤ موبايلات جداد/);
    assert.ok(await page.$('.p8-bell'), 'the bell\'s own list stays');
    assert.equal(await sideScroll(page), false);
    await shot(page, 'reach-' + dev);
    if (dev === 'd') {
      await page.$eval(`[data-reach="${first}"] [data-act="reach-rest"]`, n => n.click());
      await page.waitForSelector('dialog.modal .greet-quote');
      await page.$$eval('dialog.modal button', b => b.find(x => /ابعت دلوقتي/.test(x.textContent)).click());
      await page.waitForFunction(() => /للي ما وصلهمش بس: ٤ موبايلات/.test(document.body.textContent), { timeout: 8000 });
      assert.equal(sql("SELECT targets FROM push_sends WHERE ref = ?").get('more:' + first).targets, 4);
      sql("DELETE FROM push_sends WHERE ref = ?").run('more:' + first);
      sql("DELETE FROM push_reached WHERE ok = 0").run();
    }
    await page.$eval('[data-act="reach-write"]', n => n.click());
    await page.waitForSelector('.greet-compose [data-act="greet-who"]', { timeout: 8000 });
    await page.waitForFunction(() => /مؤهلين/.test(document.querySelector('[data-act="greet-who"]').textContent), { timeout: 8000 });
    await page.$eval('[data-act="greet-who"] input[value="group"]', n => n.click());
    await page.$eval('[data-group="eligible"] input', n => n.click());
    await type(page, '.greet-compose input[type="text"]', 'للمؤهلين بس ' + dev);
    await type(page, '.greet-compose textarea', 'كلام للمؤهلين.');
    assert.equal(await sideScroll(page), false);
    await shot(page, 'group-' + dev);
    await page.$eval('[data-act="greet-send"]', n => n.click());
    await page.waitForSelector('dialog.modal .greet-quote');
    await page.$$eval('dialog.modal button', b => b.find(x => /ابعت دلوقتي/.test(x.textContent)).click());
    await page.waitForFunction(d => [...document.querySelectorAll('[data-reach]')].some(n => n.textContent.includes('للمؤهلين بس ' + d) && n.textContent.includes('للمؤهلين')), { timeout: 8000 }, dev);
    const n = sql("SELECT groups, chosen FROM greet_notes WHERE title = ?").get('للمؤهلين بس ' + dev);
    assert.equal(n.groups, 'eligible');
    assert.ok(n.chosen > 0);
    await page.browserContext().close();
  }
});
