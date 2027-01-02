// «تفاصيل الموسم» (points/season.js, AdminAccounts.html seasonPage) in the real panel, in Chrome, against the REAL Worker on
// SQLite: its door, the numbers, the order with its search and «كل الـ…», a person's sheet, an ended season, an empty one.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/season.e2e.mjs   (SHOTS=<folder>: screenshots, DEV=d|m)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import test from 'node:test';
import { openStudio, sleep, STILL_CSS } from '../tools/tutorials/world.mjs';

const SHOTS = process.env.SHOTS || '', DAY = 86400000;
let s;
const sql = q => s.env.DB.raw.prepare(q);
test.before(async () => {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  s = await openStudio({ port: 4930 + Math.floor(Math.random() * 300) });
  const now = Date.now(), raw = s.env.DB.raw;
  raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT(key) DO UPDATE SET value = 'on'; DELETE FROM points_ledger; DELETE FROM redemptions; DELETE FROM attendance; DELETE FROM seasons;");
  sql("INSERT INTO seasons (id, name, status, closed_ms, created_ms, updated_ms) VALUES ('sea-old', 'الموسم الأول', 'closed', ?, 0, 0), ('sea-now', 'الموسم التاني | بداية الحكاية', 'active', NULL, 1, 1)").run(now - 40 * DAY);
  const add = sql(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, eligibility_override)
    VALUES (?, ?, ?, ?, ?, 1, 'self', 'otp', ?, ?, '2003-03-12', 'active', 'h', 'e', 1, 1, 'self', 'self', ?, 1, 'eligible')`);
  const names = ['مريم عادل فوزي', 'أبانوب سمير', 'كارين مجدي', 'توماس فؤاد', 'مينا رأفت', 'يوستينا ناجي', 'كيرلس هاني', 'ماريا جرجس', 'بيشوي عماد', 'فيرينا أشرف', 'مارك وجيه', 'ساندرا عاطف'];
  let n = 0;
  const move = (season, who, amount, kind, at, ref = null, comp = null) => sql('INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, ref, comp_id, idem_key, actor, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run('led-' + ++n, who, season, amount, kind, ref, comp, 'k' + n, 'demo.admin@example.com', at);
  sql("INSERT INTO comp_versions (comp_id, version, slug, def, meta, synced_ms) VALUES ('c-x', 'v1', 'x', '{}', ?, 1)").run(JSON.stringify({ title: 'مسابقة ليالي كيهك' }));
  names.forEach((name, i) => {
    const id = 'p-' + 'abcdefghijkl'[i].repeat(8);
    add.run(id, name, name, id + '@example.com', id + '@example.com', id, id, now - (i < 4 ? 20 : 60) * DAY);
    move('sea-now', id, 400 - i * 25, 'manual', now - 9 * DAY);
    if (i < 6) move('sea-now', id, 50, 'earn', now - 6 * DAY, 'sub:' + i, 'c-x');
    if (i < 8) { move('sea-now', id, 20, 'manual', now - 2 * DAY, 'attendance:x'); sql("INSERT INTO attendance (id, day, participant_id, via, scanned_ms, received_ms) VALUES (?, '2026-12-27', ?, 'scan', ?, ?)").run('att-' + i, id, now - 2 * DAY, 1); }
    if (i < 2) { move('sea-now', id, -120, 'spend', now - DAY, 'red:r' + i); sql("INSERT INTO redemptions (id, item_id, item_name, participant_id, season_id, cost, status, request_key, created_ms, updated_ms) VALUES (?, 'i1', 'كوباية الأسرة', ?, 'sea-now', 120, ?, ?, 1, 1)").run('r' + i, id, i ? 'pending' : 'fulfilled', 'r' + i); }
  });
});
test.after(async () => { await s?.close(); });

const text = (page, sel) => page.$eval(sel, n => n.textContent.replace(/\s+/g, ' ').trim());
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.addStyleTag({ content: STILL_CSS });
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

test('«تفاصيل الموسم»: the running one in full, a person from it, and one that ended', async () => {
  for (const dev of (process.env.DEV || 'd,m').split(',')) {
    const page = await s.adminPage(dev);
    await page.evaluate(() => A.go('youth', 'youth-seasons'));
    await page.waitForSelector('[data-season="sea-now"] [data-act="season-open"]', { timeout: 8000 });
    await shot(page, 'seasons-' + dev);
    await page.$eval('[data-season="sea-now"] [data-act="season-open"]', n => n.click());
    await page.waitForSelector('[data-season-hero="sea-now"]', { timeout: 8000 });
    assert.match(await text(page, '[data-season-line]'), /١٢ شخص خدوا .*٣٬?٦١٠ نقط، واتصرف منهم ٢٤٠ في المتجر/);
    assert.match(await text(page, '[data-season-part="sources"]'), /المسابقات.*٣٠٠.*الحضور.*١٦٠.*من الأدمن.*٣٬?١٥٠/);
    assert.match(await text(page, '[data-season-part="comps"]'), /مسابقة ليالي كيهك/);
    assert.match(await text(page, '[data-season-part="attendance"]'), /٢٧ ديسمبر ٢٠٢٦.*٨/);
    assert.match(await text(page, '[data-season-part="prizes"]'), /كوباية الأسرة.*اتسلّم ١، مستني ١.*طلبين/);
    const rows = () => page.$$eval('[data-season-person]', l => l.length);
    assert.equal(await rows(), 10);
    assert.equal(await sideScroll(page), false);
    await shot(page, 'season-' + dev);
    await page.$eval('[data-act="season-people-all"]', n => n.click());
    assert.equal(await rows(), 12);
    await page.$eval('[data-season-part="people"] input[type="search"]', n => { n.value = 'ابانوب'; n.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.equal(await rows(), 1);
    await page.$eval('[data-season-person]', n => n.click());
    await page.waitForFunction(() => /أبانوب سمير/.test(document.querySelector('#view').textContent) && document.querySelector('[data-act="youth-back"]'), { timeout: 8000 });
    await page.evaluate(() => A.go('youth', 'youth-seasons'));
    await page.waitForSelector('[data-act="season-back"]', { timeout: 8000 });
    await page.$eval('[data-act="season-back"]', n => n.click());
    await page.waitForSelector('[data-season="sea-old"] [data-act="season-open"]', { timeout: 8000 });
    await page.$eval('[data-season="sea-old"] [data-act="season-open"]', n => n.click());
    await page.waitForSelector('[data-season-hero="sea-old"]', { timeout: 8000 });
    assert.match(await text(page, '[data-season-line]'), /محدش خد نقط/);
    assert.equal((await page.$$('[data-season-part]')).length, 0, 'an ended season shows only what it had');
    assert.equal(await sideScroll(page), false);
    await shot(page, 'season-old-' + dev);
    await page.browserContext().close();
  }
});
