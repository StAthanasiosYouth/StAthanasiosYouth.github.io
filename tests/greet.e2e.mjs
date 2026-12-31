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

test('a private message to one member: from their account in the panel, in their own bell only, then «شافها»', async () => {
  Object.assign(s.env, { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' });
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT(key) DO UPDATE SET value = 'on'");
  const page = await s.adminPage('d');
  const made = await page.evaluate(() => AdminWorker.call('POST', '/v1/admin/participants', { name: 'مارك عادل فؤاد', email: 'mark@example.com', emailConfirm: 'mark@example.com', checkMethod: 'in_person_readback', phone: '01012345678', birthDate: '2003-03-12' }, { quiet: true }));
  await page.evaluate(() => A.go('comps', 'youth'));
  await page.waitForFunction(() => /مارك عادل/.test(document.querySelector('#view').textContent), { timeout: 10000 });
  await page.$eval('.ycard__open', n => n.click());
  await page.waitForSelector('[data-act="youth-message"]', { timeout: 10000 });
  await shot(page, 'youth-d');
  await page.$eval('[data-act="youth-message"]', n => n.click());
  await page.waitForSelector('#sheet[open] textarea');
  await type(page, '#sheet textarea', 'وحشتنا يا بطل\nمستنيينك الأحد');
  await page.$$eval('#sheet input[type="checkbox"]', list => { if (list[1].checked) list[1].click(); });
  await page.waitForFunction(() => { const h = document.querySelector('#sheet [data-mail-preview]'); return !h || h.closest('.mailkit__preview').hidden; });
  assert.match(await text(page, '[data-bell-preview]'), /رسالة ليك من خدام الأسرة.*وحشتنا يا بطل/, 'the site\'s look follows the words');
  await shot(page, 'youth-message-d', false);
  await page.$eval('[data-act="youth-save"]', n => n.click());
  await page.waitForFunction(() => /مستنيينك الأحد[\s\S]*لسه مشافهاش/.test((document.querySelector('[data-youth-messages]') || {}).textContent || ''), { timeout: 10000 });
  assert.equal(sql('SELECT COUNT(*) AS n FROM member_messages').get().n, 1);

  const [out, site] = await Promise.all([s.sitePage('m', '/'), s.sitePage('m', '/')]);
  await out.waitForSelector('#bell');
  await sleep(2500);
  await out.$eval('#bell', n => n.click());
  await sleep(800);
  assert.equal((await out.$$('.note-item--private')).length, 0, 'signed out: nothing');
  await out.browserContext().close();

  await site.evaluate(async password => {
    const { bookApiUrl } = await import('/assets/js/page/book-config.js');
    const r = await fetch(bookApiUrl() + '/v1/account/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'mark@example.com', password, turnstile: 'test-token' }) }).then(x => x.json());
    if (!r.session) throw new Error('signin: ' + JSON.stringify(r));
    localStorage.setItem('athanasios.account.v1', JSON.stringify({ token: r.session.token, email: 'mark@example.com' }));
  }, made.password);
  await site.reload();
  await site.waitForFunction(() => document.querySelector('#bell .bell__badge') && !document.querySelector('#bell .bell__badge').hidden, { timeout: 15000 });
  await sleep(1500);
  await site.$eval('#bell', n => n.click());
  await site.waitForSelector('.note-item--private', { timeout: 8000 });
  assert.match(await text(site, '.note-item--private'), /وحشتنا يا بطل.*رسالة خاصة ليك/);
  await shot(site, 'private-m', false);
  await sleep(700);
  await site.browserContext().close();
  assert.ok(sql('SELECT seen_ms FROM member_messages').get().seen_ms, 'the servants know it was seen');
  await page.browserContext().close();
});

test('the email: every line the admin\'s own, the name by a button, and its picture as it will arrive', async () => {
  Object.assign(s.env, { GMAIL_CLIENT_ID: 'c', GMAIL_CLIENT_SECRET: 's', GMAIL_REFRESH_TOKEN: 'r' });
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0), ('MEMBER_EMAIL', '1', 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  sql(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at)
    VALUES ('p-mailed', 'مريم عادل فؤاد', 'مريم عادل فؤاد', 'mariam@example.com', 'mariam@example.com', 1, 'self', 'otp', '01012345679', '1012345679', '2000-03-12', 'active', 'h', 'e', 1, 1, 'self', 'self', 1, 1)`).run();
  for (const dev of ['d', 'm']) {
    const page = await open(dev);
    await page.evaluate(() => A.go('greetings', 'greetwrite'));
    await page.waitForSelector('.greet-compose');
    assert.equal(await page.$eval('.mailkit:not([data-act])', n => n.hidden), true, 'only with the email');
    await page.$eval('[data-act="greet-mail"] input, input[data-act="greet-mail"]', n => n.click());
    const mail = () => page.$eval('[data-mail-preview]', n => (n.shadowRoot ? n.shadowRoot.textContent : '').replace(/\s+/g, ' '));
    const until = re => page.waitForFunction(r => new RegExp(r).test(((document.querySelector('[data-mail-preview]').shadowRoot || {}).textContent || '')), { timeout: 8000 }, re);
    await until('أهلاً يا');
    // the site and the email are two switches: either one, or both
    const flip = act => page.$eval('[data-act="' + act + '"] input, input[data-act="' + act + '"]', n => n.click());
    const phoneSeen = () => page.$eval('.greet-compose .push8-send__phone', n => n.getBoundingClientRect().height > 0);
    assert.equal(await phoneSeen(), true);
    await flip('greet-site');
    assert.equal(await phoneSeen(), false, 'by email only');
    await shot(page, 'mail-only-' + dev);
    await type(page, '.greet-compose input[type="text"]', 'سنة سعيدة');
    await type(page, '.greet-compose textarea', 'كل سنة وإنت طيب يا {الاسم}');
    await type(page, '[data-mail-word="hello"]', 'حبيبنا ');
    await page.$eval('[data-mail-word="hello"]', n => { n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
    await page.$eval('[data-act="mail-name"]', n => n.click());
    assert.equal(await page.$eval('[data-mail-word="hello"]', n => n.value), 'حبيبنا {الاسم}');
    await type(page, '[data-mail-word="sign"]', '');
    await type(page, '[data-mail-word="by"]', 'أخوك في الخدمة');
    await until('أخوك في الخدمة');
    const seen = await mail();
    assert.match(seen, /حبيبنا خادم/);
    assert.match(seen, /طيب يا خادم/);
    assert.match(seen, /stathanasiosyouth\.github\.io/);
    assert.equal(await text(page, '.push-phone__text'), 'كل سنة وإنت طيب', 'the notification says no name');
    assert.ok(!/مكانك وسطنا|أهلاً يا|\{الاسم\}/.test(seen), seen.slice(0, 300));
    assert.ok(await page.$eval('[data-mail-preview]', n => [...n.shadowRoot.querySelectorAll('img')].length && getComputedStyle(n.shadowRoot.querySelector('.shell')).maxWidth === '600px'), 'drawn with its own styles');
    assert.equal(await sideScroll(page), false);
    await page.evaluate(() => Promise.all([...document.querySelector('[data-mail-preview]').shadowRoot.querySelectorAll('img')].map(i => i.decode().catch(() => {}))));
    await shot(page, 'mail-' + dev);
    await page.$eval('[data-act="greet-send"]', n => n.click());
    await page.waitForSelector('dialog.modal .greet-quote');
    const asked = await text(page, 'dialog.modal');
    assert.ok(/بريد/.test(asked) && !/موبايل/.test(asked), asked);
    await page.$$eval('dialog.modal button', b => b.find(x => /استنى/.test(x.textContent)).click());
    await sleep(400);
    await flip('greet-mail');
    await page.$eval('[data-act="greet-send"]', n => n.click());
    await sleep(500);
    assert.equal(await page.$('dialog.modal[open] .greet-quote'), null, 'nowhere chosen: not asked, not sent');
    await page.browserContext().close();
  }
});

test('a private message: the site\'s look and the email beside the form, following what is typed', async () => {
  Object.assign(s.env, { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' });
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT(key) DO UPDATE SET value = 'on'");
  for (const [dev, name, email, phone] of [['d', 'مينا عادل فؤاد', 'mina@example.com', '01012345671'], ['m', 'كيرلس عادل فؤاد', 'kiro@example.com', '01012345672']]) {
    const page = await s.adminPage(dev);
    const made = await page.evaluate(b => AdminWorker.call('POST', '/v1/admin/participants', b, { quiet: true }), { name, email, emailConfirm: email, checkMethod: 'in_person_readback', phone, birthDate: '2003-03-12' });
    await page.evaluate(() => A.go('comps', 'youth'));
    await page.waitForSelector('.ycard__open[data-youth="' + made.id + '"]', { timeout: 10000 });
    await page.$eval('.ycard__open[data-youth="' + made.id + '"]', n => n.click());
    await page.waitForSelector('[data-act="youth-message"]', { timeout: 10000 });
    await page.$eval('[data-act="youth-message"]', n => n.click());
    await page.waitForSelector('#sheet[open] textarea');
    await type(page, '#sheet textarea', 'وحشتنا يا {الاسم}\nمستنيينك الأحد');
    const first = name.split(' ')[0];
    await page.waitForFunction(n => ((document.querySelector('[data-mail-preview]').shadowRoot || {}).textContent || '').includes('وحشتنا يا ' + n), { timeout: 8000 }, first);
    assert.match(await text(page, '[data-bell-preview]'), new RegExp('وحشتنا يا ' + first));
    const [form, see] = await page.evaluate(() => ['.y8-beside .form', '.y8-beside__see'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
    const clash = await page.evaluate(() => { const see = document.querySelector('.y8-beside__see').getBoundingClientRect(); return [...document.querySelectorAll('.y8-beside .form *')].some(n => { const r = n.getBoundingClientRect(); return r.width && r.x < see.right - 1 && r.right > see.x + 1 && r.y < see.bottom - 1 && r.bottom > see.y + 1; }); });
    assert.equal(clash, false, 'nothing of the form over the preview');
    if (dev === 'd') assert.ok(form.r - form.x > 380 && see.r - see.x > 290, 'room for both: ' + JSON.stringify([form, see]));
    assert.ok(dev === 'd' ? see.r <= form.x + 1 : see.y >= form.b - 1, 'beside it, under it on a phone');
    assert.equal(await sideScroll(page), false);
    await shot(page, 'beside-' + dev, false);
    if (dev === 'm') { await page.$eval('.y8-beside__see', n => n.scrollIntoView()); await shot(page, 'beside-m2', false); }
    await page.browserContext().close();
  }
});

test('to chosen people: by kind, all, or by name; named before sending; in their account only', async () => {
  Object.assign(s.env, { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' });
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT(key) DO UPDATE SET value = 'on'");
  for (const dev of ['d', 'm']) {
    const page = await open(dev);
    if (dev === 'd') {
      let n = 0;
      for (const [name, birthDate] of [['أبانوب سمير عادل', '2003-03-12'], ['بيشوي نبيل رأفت', '2004-03-12'], ['كارين مجدي فؤاد', '2014-03-12'], ['توماس عادل فؤاد', '1990-03-12']]) {
        const email = 'who' + ++n + '@example.com';
        await page.evaluate(b => AdminWorker.call('POST', '/v1/admin/participants', b, { quiet: true }), { name, email, emailConfirm: email, checkMethod: 'in_person_readback', phone: '0101234569' + n, birthDate });
      }
      s.env.DB.raw.exec("UPDATE participants SET is_servant = 1 WHERE name = 'توماس عادل فؤاد'");
    }
    await page.evaluate(() => A.go('greetings', 'greetwrite'));
    await page.waitForFunction(() => /خدام/.test((document.querySelector('[data-act="greet-who"]') || {}).textContent || ''), { timeout: 8000 });
    await page.$eval('[data-act="greet-who"] input[value="some"]', n => n.click());
    await page.waitForSelector('#sheet[open] .ycard');
    const cards = () => page.$$eval('#sheet .ycard', l => l.filter(n => n.getBoundingClientRect().height > 0).length);
    const picked = () => page.$$eval('#sheet .ycard.is-picked', l => l.length);
    const filter = k => page.$eval('#sheet .y8-state input[value="' + k + '"]', n => n.click());
    const every = () => page.$eval('[data-act="who-every"]', n => n.click());
    const total = await cards();
    assert.match(await text(page, '#sheet .ycard'), /@example\.com/, 'the card says who');
    await every();
    assert.equal(await picked(), total);
    await every();
    assert.equal(await picked(), 0);
    await filter('servant');
    assert.equal(await cards(), 1);
    await every();
    await filter('');
    assert.equal(await picked(), 1, 'a filter keeps what was picked');
    await type(page, '#sheet input[type="search"]', 'كارين');
    assert.equal(await cards(), 1);
    await page.$$eval('#sheet .ycard:not([hidden]) .ycard__open', l => l[0].click());
    await type(page, '#sheet input[type="search"]', '');
    assert.equal(await picked(), 2);
    assert.match(await text(page, '[data-who-count]'), /متحدد ٢/);
    assert.equal(await sideScroll(page), false);
    assert.ok(await page.$eval('#sheet', s => s.getBoundingClientRect().bottom - s.querySelector('.sheet__foot').getBoundingClientRect().bottom < 4), 'the buttons stay at the bottom');
    await shot(page, 'pick-' + dev, false);
    await page.$eval('[data-act="who-done"]', n => n.click());
    await page.waitForFunction(() => !document.querySelector('#sheet').open);
    assert.match(await text(page, '.who__names'), /توماس.*كارين/);
    assert.match(await text(page, '[data-act="greet-send"]'), /شخصين/);
    await type(page, '.greet-compose input[type="text"]', 'ليكم إنتوا');
    await type(page, '.greet-compose textarea', 'مستنيينكم الأحد');
    assert.equal(await sideScroll(page), false);
    await shot(page, 'who-' + dev);
    if (dev === 'd') {
      const chosen = 2;
      const before = sql('SELECT COUNT(*) AS n FROM push_sends').get().n;
      await page.$eval('[data-act="greet-send"]', n => n.click());
      await page.waitForSelector('dialog.modal [data-who-to]');
      assert.match(await text(page, '[data-who-to]'), /توماس.*|.*توماس/);
      await shot(page, 'who-confirm', false);
      await page.$$eval('dialog.modal button', b => b.find(x => /ابعت دلوقتي/.test(x.textContent)).click());
      await page.waitForFunction(() => /ليكم إنتوا.*لسه محدش شافها/.test(document.querySelector('#view').textContent), { timeout: 8000 });
      assert.equal(sql("SELECT COUNT(*) AS n FROM member_messages WHERE title = 'ليكم إنتوا'").get().n, chosen);
      assert.equal(sql('SELECT COUNT(*) AS n FROM push_sends').get().n, before);
    }
    await page.browserContext().close();
  }
});
