// «الحضور» and «نوع الحساب» in the REAL admin panel on the REAL Worker code (tools/tutorials/world.mjs, SQLite), made-up
// people only: the day, who recorded whom, points once, by name, another day, taking one away, servant and back.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/attendance-admin.e2e.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';
import { normName } from '../worker/src/account/model.js';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SHOTS = `${ROOT}tools/.cache/attendance/`;
const NAMES = ['كيرلس سامي عادل', 'مارينا عادل فؤاد', 'يوسف هاني رزق', 'بيشوي نادر كمال', 'مريم أشرف وديع', 'أبانوب عماد لطفي', 'مينا عادل حنا', 'مريم سمير جرجس', 'فادي عماد نصيف'];
let studio, raw, page;
const ids = {};
// the last Sunday that has passed, whatever today is
const cairo = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
let ms = Date.now() - 864e5;
while (new Date(cairo(ms) + 'T12:00:00Z').getUTCDay() !== 0) ms -= 864e5;
const DAY = cairo(ms);
const at = minutes => Date.parse(DAY + 'T17:00:00Z') + minutes * 60000;

test.before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  studio = await openStudio({ port: 4638 });
  raw = studio.env.DB.raw;
  const put1 = raw.prepare(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, 'self', 'otp', ?, ?, '2006-03-14', 'x', 'x', 1, 1, 'self', 'self', ?, 1)`);
  NAMES.forEach((name, i) => {
    ids[name] = 'p-demoxxx' + String.fromCharCode(97 + i);
    put1.run(ids[name], name, normName(name), `demo${i}@example.com`, `demo${i}@example.com`, '0123000000' + i, '123000000' + i, i + 1);
  });
  const [a, b] = [ids[NAMES[6]], ids[NAMES[7]]];
  raw.prepare('UPDATE participants SET is_servant = 1 WHERE id IN (?, ?)').run(a, b);
  const put = raw.prepare('INSERT INTO attendance (id, day, participant_id, by_id, via, scanned_ms, received_ms) VALUES (?, ?, ?, ?, ?, ?, ?)');
  [[12, a], [15, a], [20, b, 'scan', 50], [31, b, 'name'], [34, a], [40, b, 'scan', 45]].forEach(([m, by, via = 'scan', late = 0], i) =>
    put.run('att-demo' + i + '00000', DAY, ids[NAMES[i]], by, via, at(m), at(m + late)));
  page = await studio.adminPage('d');
  await page.waitForFunction(() => window.A && A.AREAS.some(a => a.key === 'youth'), { timeout: 15000 });
});
test.after(async () => { await studio?.close(); });

const act = name => page.evaluate(n => { const b = [...document.querySelectorAll(`[data-act="${n}"]`)].find(x => x.getClientRects().length); if (!b) throw new Error('no ' + n); b.click(); }, name);
const text = sel => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const until = (fn, ...args) => page.waitForFunction(fn, { timeout: 8000 }, ...args);
async function clean(name) {
  await page.evaluate(AXE);
  const bad = await page.evaluate(() => window.axe.run('.att', { runOnly: ['wcag2a', 'wcag2aa'] }).then(r => r.violations.map(v => v.id + ': ' + v.nodes[0].target.join(' '))));
  assert.deepEqual(bad, [], name);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' sideways scroll');
}

test('the day: six came, each with the servant who recorded them', async () => {
  await page.evaluate(() => A.go('comps', 'attendance'));
  await page.waitForSelector('.att-p', { timeout: 9000 });
  await sleep(500);
  assert.equal(await text('[data-att-count]'), '٦');
  assert.match(await text('.att-hero h2'), /^اجتماع الأحد/);
  assert.match(await text('.att-facts'), /مينا عادل حنا سجّل ٣ ?مريم سمير جرجس سجّل ٣/);
  assert.equal(await page.$$eval('.att-late', n => n.length), 3, 'two came late from a phone without a connection, one by name');
  await clean('desktop');
  await page.screenshot({ path: SHOTS + '8-admin-desktop.png' });
});

test('points: nothing until the button, one person more than the rest, once only', async () => {
  const ledger = () => raw.prepare("SELECT participant_id AS p, amount AS a FROM points_ledger WHERE idem_key LIKE 'att:%'").all();
  await page.evaluate(() => { const plus = document.querySelectorAll('.att-p')[2].querySelector('[aria-label="زوّد"]'); plus.click(); plus.click(); });
  assert.equal(await text('[data-att-total]'), '٧٠');
  // a number of his own for one person, typed in either digits
  const typed = async v => { await page.click('.att-p:nth-child(2) .att-step__n'); await page.keyboard.type(v); await page.keyboard.press('Enter'); await sleep(100); return page.$eval('.att-p:nth-child(2) .att-step__n', n => n.value); };
  assert.equal(await typed('37'), '٣٧');
  assert.equal(await text('[data-att-total]'), '٩٧');
  assert.equal(await typed('9999'), '١٠٠٠', 'the most is a thousand');
  assert.equal(await typed('ab'), '٠');
  assert.equal(await text('[data-act="att-give"]'), 'ضيف النقط لـ ٥', 'zero gets nothing');
  assert.equal(await typed('١٣'), '١٣');
  const facts = await text('.att-p .att-p__facts');
  assert.match(facts, /01230000000/);
  assert.match(facts, /demo0@example\.com/);
  assert.match(facts, /مارس/);
  await clean('typed');
  await page.screenshot({ path: SHOTS + '11-typed.png' });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await sleep(500);
  await page.evaluate(() => document.querySelector('.att-list').scrollIntoView({ block: 'start' }));
  await clean('typed, phone');
  await page.screenshot({ path: SHOTS + '11-typed-phone.png' });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await sleep(400);
  assert.equal(await text('[data-act="att-give"]'), 'ضيف النقط لـ ٦');
  assert.equal(ledger().length, 0);
  await act('att-give');
  await until(() => [...document.querySelectorAll('dialog[open] button')].some(b => b.textContent.trim() === 'ضيف النقط'));
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.trim() === 'ضيف النقط').click());
  await until(() => !document.querySelector('.att-step'));
  assert.equal(ledger().length, 6);
  assert.equal(ledger().find(x => x.p === ids[NAMES[2]]).a, 20);
  assert.equal(ledger().find(x => x.p === ids[NAMES[1]]).a, 13, 'the typed number is what is given');
  assert.equal(await page.$('[data-act="att-give"]'), null, 'nobody left to give');
});

test('by name, then the same points for all give only the new one; taking a record away', async () => {
  await act('att-add');
  await page.waitForSelector('.att-pick', { timeout: 5000 }).catch(() => {});
  await page.type('.p8-search__input[aria-label="دوّر على الاسم"]', 'فادي');
  await page.waitForSelector('[data-att-pick]', { timeout: 8000 });
  await page.click('[data-att-pick]');
  await until(() => document.querySelectorAll('.att-p').length === 7);
  assert.match(await page.$eval('.att-p:last-child', n => n.textContent), /بالاسم.*سجّله الأدمن/);
  await act('att-same');
  await until(() => document.querySelector('[data-act="att-same-ok"]'));
  await page.evaluate(() => { document.querySelector('[data-act="att-same-ok"]').closest('dialog').querySelector('input').value = '٢٥'; });
  await act('att-same-ok');
  await until(() => document.querySelector('[data-att-total]')?.textContent === '٢٥');
  await page.evaluate(() => document.querySelector('.att-p:last-child .att-p__open').click());
  await until(() => document.querySelector('[data-act="att-remove"]'));
  await act('att-remove');
  await until(() => document.querySelectorAll('.att-p').length === 6);
  // points were given: the record stays
  await page.evaluate(() => document.querySelector('.att-p .att-p__open').click());
  await until(() => document.querySelector('[data-act="att-open-person"]'));
  assert.equal(await page.$('[data-act="att-remove"]'), null);
  await page.evaluate(() => A.closeSheet());
});

test('open and close by hand; another day says which day the meeting is', async () => {
  await sleep(400);
  const was = await page.$eval('[data-att-gate]', n => n.dataset.attGate);
  const other = was === 'open' ? 'closed' : 'open';
  await act('att-gate');
  await until(x => document.querySelector('[data-att-gate]')?.dataset.attGate === x, other);
  await sleep(400);
  await clean('switched ' + other);
  await page.screenshot({ path: SHOTS + '10-gate-' + other + '.png' });
  await act('att-gate');
  await until(x => document.querySelector('[data-att-gate]')?.dataset.attGate === x, was);
  assert.equal(JSON.parse(raw.prepare("SELECT value FROM settings WHERE key = 'attendance_switch'").get().value).length, 2);
  await sleep(400);
  await page.screenshot({ path: SHOTS + '10-gate-' + was + '.png' });
  await act('att-days');
  await until(() => document.querySelector('[data-att-day]'));
  assert.match(await text('dialog[open] .note'), /يوم الاجتماع دلوقتي الأحد/);
  await page.evaluate(() => document.querySelector('[data-att-day]').click());
  await until(() => document.querySelectorAll('.att-p').length === 6);
});

test('an account becomes a servant and comes back', async () => {
  const id = ids[NAMES[8]];
  await page.evaluate(i => { window.__id = i; A.go('comps', 'youth'); }, id);
  await page.waitForSelector(`[data-youth="${id}"]`, { timeout: 9000 });
  await page.evaluate(i => document.querySelector(`[data-youth="${i}"]`).click(), id);
  await page.waitForSelector('[data-youth-kind]', { timeout: 9000 });
  await page.evaluate(() => document.querySelector('[data-youth-kind] input[value="servant"]').click());
  await until(() => document.querySelector('[data-youth-kind] input[value="servant"]')?.checked);
  await sleep(600);
  assert.equal(raw.prepare('SELECT is_servant AS s FROM participants WHERE id = ?').get(id).s, 1);
  await page.evaluate(() => document.querySelector('[data-youth-kind]').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: SHOTS + '9-admin-servant.png' });
  await page.evaluate(() => document.querySelector('[data-youth-kind] input[value="member"]').click());
  await sleep(900);
  assert.equal(raw.prepare('SELECT is_servant AS s FROM participants WHERE id = ?').get(id).s, 0);
});

test('on a phone', async () => {
  raw.exec("DELETE FROM points_ledger WHERE idem_key LIKE 'att:%'");
  page = await studio.adminPage('m');
  await page.waitForFunction(() => window.A && A.AREAS.some(a => a.key === 'youth'), { timeout: 15000 });
  await page.evaluate(() => A.go('comps', 'attendance'));
  await page.waitForSelector('.att-p', { timeout: 9000 });
  await sleep(600);
  await clean('phone');
  await page.screenshot({ path: SHOTS + '8-admin.png' });
  await page.evaluate(() => document.querySelector('.att-list').scrollIntoView());
  await sleep(300);
  await page.screenshot({ path: SHOTS + '8-admin-list.png' });
  assert.deepEqual(studio.errors, []);
});
