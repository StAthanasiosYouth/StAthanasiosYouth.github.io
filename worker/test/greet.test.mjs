/*
 * «الأعياد» (docs/GREETINGS.md): the feasts' days across years, the greeting that goes once by itself, what the admin
 * changes, the message by hand, the bell's route. Real SQLite, real migrations, the real Worker routes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { setGmailFetch } from '../src/notify/gmail.js';
import { memberLease, memberSend } from '../src/notify/member.js';
import { forgetAccessToken } from '../src/push/fcm.js';
import { pushHash } from '../src/push/devices.js';
import { wallMs } from '../src/push/schedule.js';
import { FEASTS, feastById, feastsOn, notKept, nextDay } from '../src/greet/feasts.js';
import { greetTick, TITLE_MAX, BODY_MAX, OWN_PER_DAY } from '../src/greet/greet.js';
import { scheduled } from '../src/scheduled.js';
import { ROUTE_PERMS } from '../src/lib/perms.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const P = 'p@example.com', A = 'a@example.com';
const realNow = Date.now.bind(Date);
const at = (day, hm) => { const t = wallMs(day + 'T' + hm); Date.now = () => t; return t; };
test.afterEach(() => { Date.now = realNow; });

const pem = async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign']);
  return '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
};
async function world({ on = true, environment = 'staging' } = {}) {
  forgetAccessToken();
  const ACCOUNT = JSON.stringify({ project_id: 'athanasios-test', client_email: 'push@athanasios-test.iam.gserviceaccount.com', private_key: await pem() });
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: environment, ADMIN_EMAILS: '', FCM_SERVICE_ACCOUNT: ACCOUNT, ...KEYS } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`).run();
  const as = who => async (method, path, body) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: who, sub: 's-' + who })) }, fetch: g.fetch });
  const setting = (key, value) => h.db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
  await setting('PUSH_SENDER', 'worker');
  if (on) await setting('GREET_NOTIFY', '1');
  const device = async (n, audience = 'public', email = null) => {
    const token = ('tok_greet_' + n + '_').padEnd(150, 'x');
    await h.db.prepare("INSERT INTO push_devices (id, token, audience, email, topics, created_ms, last_ms) VALUES (?, ?, ?, ?, '[]', 1, 1)").bind(await pushHash(token), token, audience, email).run();
  };
  const sends = async () => (await h.db.prepare('SELECT * FROM push_sends ORDER BY started_ms').all()).results;
  return { h, env: h.env, admin: as(P), helper: as(A), setting, device, sends, recent: () => h.call('/v1/greet/recent') };
}

test('the days, several years', () => {
  const days = id => [2026, 2027, 2028].map(y => feastById(id).day(y));
  assert.deepEqual(days('nativity'), ['2026-01-07', '2027-01-07', '2028-01-07'], '28 كيهك after a leap year: still 7 January');
  assert.deepEqual(days('theophany'), ['2026-01-19', '2027-01-19', '2028-01-20']);
  assert.deepEqual(days('palm'), ['2026-04-05', '2027-04-25', '2028-04-09']);
  assert.deepEqual(days('easter'), ['2026-04-12', '2027-05-02', '2028-04-16']);
  assert.deepEqual(days('ascension'), ['2026-05-21', '2027-06-10', '2028-05-25']);
  assert.deepEqual(days('pentecost'), ['2026-05-31', '2027-06-20', '2028-06-04']);
  assert.deepEqual(days('nayrouz'), ['2026-09-11', '2027-09-12', '2028-09-11']);
  assert.deepEqual(days('virgin'), ['2026-08-22', '2027-08-22', '2028-08-22']);
  // the Annunciation inside Holy Week is not kept
  assert.ok(notKept(feastById('annunciation'), '2026-04-07'));
  assert.equal(notKept(feastById('annunciation'), '2027-04-07'), null);
  for (let y = 2026; y < 2060; y++) for (const f of FEASTS) {
    const d = f.day(y);
    assert.equal(d.slice(0, 4), String(y), f.id);
    assert.ok(feastsOn(d).includes(f));
  }
  assert.equal(nextDay(feastById('nativity'), '2027-01-07'), '2027-01-07', 'today counts');
  assert.equal(nextDay(feastById('nativity'), '2027-01-08'), '2028-01-07');
});

test('the first words fit a notification', () => {
  for (const f of FEASTS) {
    assert.ok(f.title.length <= TITLE_MAX && f.body.length <= BODY_MAX, f.id);
  }
});

test('by itself: at its minute, once, to every public phone, and in the bell', async () => {
  const w = await world();
  await w.device(1); await w.device(2); await w.device(3, 'admin', P);
  assert.equal(await greetTick(w.env, at('2027-01-06', '10:00')), null, 'the day before');
  assert.equal(await greetTick(w.env, at('2027-01-07', '09:59')), null);
  assert.deepEqual(await greetTick(w.env, at('2027-01-07', '10:00')), [{ id: 'nativity', targets: 2 }]);
  assert.equal(await greetTick(w.env, at('2027-01-07', '10:00')), null, 'the same minute again');
  assert.equal(await greetTick(w.env, at('2027-01-07', '10:05')), null);
  const s = await w.sends();
  assert.equal(s.length, 1);
  assert.equal(s[0].audience, 'public');
  const m = JSON.parse(s[0].message);
  assert.equal(m.title, feastById('nativity').title);
  assert.equal(m.url, '/#notifications');
  const r = await w.recent();
  assert.deepEqual(r.body.notes.map(n => [n.id, n.title, n.stamp]), [['greet-nativity-2027-01-07', feastById('nativity').title, '2027-01-07T10:00']]);
  at('2027-01-10', '10:00');
  assert.deepEqual((await w.recent()).body.notes, [], 'three days only');
});

test('off, off for one feast, too late, Holy Week: nothing goes', async () => {
  const w = await world({ on: false });
  await w.device(1);
  assert.equal(await greetTick(w.env, at('2027-01-07', '10:00')), null, 'the switch is off after the migration');
  assert.equal((await w.h.db.prepare("SELECT value FROM settings WHERE key = 'GREET_NOTIFY'").first()).value, '0');
  await w.setting('GREET_NOTIFY', '1');
  assert.equal(await greetTick(w.env, at('2027-01-07', '14:00')), null, 'opened hours after its time');
  assert.equal((await w.admin('POST', 'greet/feast', { feast: 'theophany', on: false })).status, 200);
  assert.equal(await greetTick(w.env, at('2027-01-19', '10:00')), null);
  assert.equal(await greetTick(w.env, at('2026-04-07', '10:00')), null, 'the Annunciation in Holy Week');
  assert.equal(await greetTick(w.env, at('2027-09-28', '10:00')), null, 'the Cross: off until turned on');
  assert.equal((await w.sends()).length, 0);
});

test('a claim whose send never finished is taken again, without a second send', async () => {
  const w = await world();
  await w.device(1);
  const t = at('2027-01-07', '10:00');
  await greetTick(w.env, t);
  await w.h.db.prepare("UPDATE greet_notes SET status = 'sending', sent_ms = NULL").run();
  assert.equal(await greetTick(w.env, t + 60000), null, 'maybe still sending');
  assert.deepEqual(await greetTick(w.env, t + 5 * 60000), [{ id: 'nativity', targets: 1 }]);
  assert.equal((await w.sends()).length, 1);
  assert.equal((await w.h.db.prepare('SELECT status FROM greet_notes').first()).status, 'sent');
});

test('the admin: the list, own words and time, back to the first words; what is refused', async () => {
  const w = await world();
  at('2026-12-25', '12:00');
  const d = (await w.admin('GET', 'greet')).body;
  assert.deepEqual(d.feasts.slice(0, 3).map(f => [f.id, f.day, f.coptic]), [['newyear', '2027-01-01', '23 كيهك'], ['nativity', '2027-01-07', '29 كيهك'], ['theophany', '2027-01-19', '11 طوبه']]);
  assert.equal(d.feasts.length, FEASTS.length);
  let r = await w.admin('POST', 'greet/feast', { feast: 'nativity', title: '  ميلاد   مجيد ', body: 'كلامي أنا', time: '18:30' });
  let f = r.body.feasts.find(x => x.id === 'nativity');
  assert.deepEqual([f.title, f.body, f.time, f.changed, f.on], ['ميلاد مجيد', 'كلامي أنا', '18:30', true, true]);
  assert.equal(await greetTick(w.env, at('2027-01-07', '10:00')), null);
  await greetTick(w.env, at('2027-01-07', '18:30'));
  assert.equal((await w.recent()).body.notes[0].body, 'كلامي أنا', 'no phone at all: the bell still has it');
  f = (await w.admin('GET', 'greet')).body.feasts.find(x => x.id === 'nativity');
  assert.equal(f.day, '2028-01-07', 'gone today: the next one');
  r = await w.admin('POST', 'greet/feast', { feast: 'nativity', reset: true });
  f = r.body.feasts.find(x => x.id === 'nativity');
  assert.deepEqual([f.title, f.time, f.changed], [feastById('nativity').title, '10:00', false]);
  for (const b of [{ feast: 'nope', on: true }, { feast: 'easter' }, { feast: 'easter', title: ' ' }, { feast: 'easter', title: 'ا'.repeat(TITLE_MAX + 1) }, { feast: 'easter', body: 'ا'.repeat(BODY_MAX + 1) }, { feast: 'easter', time: '25:00' }, { feast: 'easter', on: 1 }]) {
    assert.equal((await w.admin('POST', 'greet/feast', b)).status, 400, JSON.stringify(b).slice(0, 60));
  }
});

test('a message by hand: everyone, once per form, also while the automatic ones are off; the limits', async () => {
  const w = await world({ on: false });
  await w.device(1); await w.device(2);
  let t = at('2026-12-25', '12:00');
  const msg = { key: 'abcdef123456', title: 'اجتماعنا النهارده', body: 'مستنيينكم الساعة ٧' };
  let r = await w.admin('POST', 'greet/send', msg);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.result, { targets: 2, mails: 0, already: false });
  assert.deepEqual([r.body.sent[0].title, r.body.sent[0].byHand, r.body.sent[0].status], [msg.title, true, 'sent']);
  r = await w.admin('POST', 'greet/send', msg);
  assert.equal(r.body.result.already, true, 'the same press again');
  assert.equal((await w.sends()).length, 1);
  assert.equal((await w.recent()).body.notes[0].title, msg.title);
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, title: 'تانية', key: 'bbbbbb123456' })).status, 400, 'a minute between two');
  // the same words in a new form: not a second message (test/push-reach.test.mjs)
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'bbbbbb123457' })).status, 400, 'the first is still on its way');
  assert.equal((await w.sends()).length, 1);
  for (let i = 1; i < OWN_PER_DAY; i++) {
    t = at('2026-12-25', '12:' + String(i * 2).padStart(2, '0'));
    assert.equal((await w.admin('POST', 'greet/send', { ...msg, title: 'رسالة ' + i, key: 'cccccc12345' + i })).status, 200);
  }
  at('2026-12-25', '13:00');
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, title: 'زيادة', key: 'dddddd123456' })).status, 400, 'the day\'s cap');
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'x' })).status, 400);
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'eeeeee123456', body: '' })).status, 400);
  const log = await w.h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'push'").first();
  assert.equal(log.n, OWN_PER_DAY);
});

test('the test goes to the admin\'s own phones only', async () => {
  const w = await world();
  at('2026-12-25', '12:00');
  await w.device(1);
  assert.equal((await w.admin('POST', 'greet/test', { title: 'ت', body: 'ك' })).status, 400, 'no phone of theirs');
  await w.device(2, 'admin', P); await w.device(3, 'admin', A);
  assert.deepEqual((await w.admin('POST', 'greet/test', { title: 'ت', body: 'ك' })).body.devices, 1);
  const s = await w.sends();
  assert.deepEqual([s.length, s[0].audience, s[0].targets], [1, 'admin', 1]);
  assert.deepEqual((await w.recent()).body.notes, []);
});

test('the switch is the Primary Admin\'s in production; every route has its permission', async () => {
  const w = await world({ on: false, environment: 'production' });
  assert.equal((await w.helper('POST', 'greet', { on: true })).status, 403);
  assert.equal((await w.admin('POST', 'greet', { on: true })).body.on, true);
  assert.equal(ROUTE_PERMS['GET /v1/admin/greet'], 'push.view');
  for (const p of ['', '/feast', '/test', '/send']) assert.equal(ROUTE_PERMS['POST /v1/admin/greet' + p], 'push.manage');
});

test('the cron runs it', async () => {
  const w = await world();
  await w.device(1);
  await scheduled({ cron: '* * * * *', scheduledTime: at('2027-01-07', '10:00') }, w.env);
  assert.equal((await w.sends()).filter(s => s.ref.startsWith('greet:')).length, 1);
});

test('by email too, only when chosen: once per member with a confirmed address, in their own name; a muted one is left out', async t => {
  const mails = [];
  setGmailFetch(async (url, init) => {
    if (/token/.test(String(url))) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
    mails.push(Buffer.from(JSON.parse(init.body).raw, 'base64url').toString('utf8'));
    return new Response('{"id":"m"}');
  });
  t.after(() => setGmailFetch(null));
  const w = await world();
  Object.assign(w.env, { GMAIL_CLIENT_ID: 'c', GMAIL_CLIENT_SECRET: 's', GMAIL_REFRESH_TOKEN: 'r' });
  await w.device(1);
  const person = (id, name, verified = 1, status = 'active') => w.h.db.prepare(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'self', 'otp', ?, ?, '2000-03-12', ?, 'h', 'e', 1, 1, 'self', 'self', 1, 1)`).bind(id, name, name, id + '@example.com', id + '@example.com', verified, id, id, status).run();
  await person('p-a', 'مارك عادل'); await person('p-b', 'دميانه عبده'); await person('p-c', 'بيتر سامي'); await person('p-d', 'x y', null); await person('p-e', 'x z', 1, 'blocked');
  await w.h.db.prepare("INSERT INTO member_prefs (participant_id, grp, mode, updated_at) VALUES ('p-c', 'family', 'off', 1)").run();
  const queued = async () => (await w.h.db.prepare("SELECT * FROM member_outbox WHERE entity_type = 'greet'").all()).results;
  const msg = { key: 'abcdef123456', title: 'سنة جديدة سعيدة 🎉', body: 'كل سنة وانتوا طيبين.', email: true };
  let now = at('2026-12-31', '23:50');
  assert.equal((await w.admin('POST', 'greet/send', msg)).status, 403, 'the member email is off: said, nothing goes');
  assert.equal((await w.sends()).length, 0);
  await w.setting('MEMBER_EMAIL', '1'); await w.setting('accounts_mode', 'on');
  assert.deepEqual((({ on, members }) => ({ on, members }))((await w.admin('GET', 'greet')).body.mail), { on: true, members: 2 });
  let r = await w.admin('POST', 'greet/send', msg);
  assert.deepEqual(r.body.result, { targets: 1, mails: 2, already: false }, JSON.stringify(r.body));
  await w.admin('POST', 'greet/send', msg);
  assert.equal((await queued()).length, 2, 'the same press again adds none');
  await memberSend(w.env, await memberLease(w.env, now + 11 * 60000), now + 11 * 60000);
  const left = (await queued()).filter(x => x.status !== 'sent');
  assert.equal(left.length, 0);
  assert.equal(mails.length, 2);
  const texts = mails.map(m => Buffer.from(m.split('Content-Transfer-Encoding: base64')[1].split('--b')[0].replace(/\s/g, ''), 'base64').toString('utf8'));
  assert.ok(texts.some(x => /أهلاً يا مارك،/.test(x)) && texts.some(x => /أهلاً يا دميانه،/.test(x)));
  assert.ok(texts.every(x => x.includes(msg.body)));
  // a feast: a notification only, until its email is chosen
  await greetTick(w.env, at('2027-01-01', '10:00'));
  assert.equal((await queued()).length, 2);
  r = await w.admin('POST', 'greet/feast', { feast: 'nativity', email: true });
  assert.equal(r.body.feasts.find(f => f.id === 'nativity').email, true);
  assert.equal(r.body.feasts.find(f => f.id === 'easter').email, false);
  assert.deepEqual(await greetTick(w.env, at('2027-01-07', '10:00')), [{ id: 'nativity', targets: 1, mails: 2 }]);
  assert.equal((await queued()).length, 4);
  // by email only: no push, not in the bell; nowhere: refused
  await w.h.db.prepare('UPDATE greet_notes SET claimed_ms = claimed_ms - 120000').run();
  const pushes = (await w.sends()).length;
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'abcdef999999', site: false, email: false })).status, 400);
  r = await w.admin('POST', 'greet/send', { ...msg, key: 'abcdef999999', title: 'بريد بس', site: false });
  assert.deepEqual(r.body.result, { targets: 0, mails: 2, already: false }, JSON.stringify(r.body));
  assert.equal(r.body.sent.find(n => n.title === 'بريد بس').site, false);
  assert.equal((await w.sends()).length, pushes, 'no notification');
  assert.ok(!(await w.recent()).body.notes.some(n => n.title === 'بريد بس'), 'not in the bell');
  assert.equal((await queued()).length, 6);
  // to chosen members: their own bell and email only; no push, not in the public bell, not in the day's five
  await w.h.db.prepare("UPDATE participants SET is_servant = 1 WHERE id = 'p-a'").run();
  const list = (await w.admin('GET', 'greet/people')).body.people;
  assert.deepEqual(list.map(p => [p.id, p.kind, p.mail]).sort(), [['p-a', 'servant', 'ok'], ['p-b', 'eligible', 'ok'], ['p-c', 'eligible', 'off'], ['p-d', 'eligible', 'none']], 'active accounts only');
  const today = (await w.admin('GET', 'greet')).body.limits.today;
  const some = { ...msg, key: 'abcdef888888', title: 'ليكم إنتوا', body: 'وحشتنا يا {الاسم}', to: ['p-a', 'p-c', 'p-e'] };
  r = await w.admin('POST', 'greet/send', some);
  assert.deepEqual(r.body.result, { targets: 0, mails: 1, people: 2, already: false }, JSON.stringify(r.body));
  assert.equal((await w.admin('POST', 'greet/send', some)).body.result.already, true);
  const got = (await w.h.db.prepare('SELECT participant_id AS id, body FROM member_messages ORDER BY participant_id').all()).results;
  assert.deepEqual(got.map(x => [x.id, x.body]), [['p-a', 'وحشتنا يا مارك'], ['p-c', 'وحشتنا يا بيتر']], 'a blocked one gets nothing');
  assert.equal((await queued()).length, 7);
  assert.equal((await w.sends()).length, pushes);
  assert.ok(!(await w.recent()).body.notes.some(n => n.title === some.title));
  assert.equal((await w.admin('GET', 'greet')).body.limits.today, today);
  for (const to of [[], 'p-a', ["p-a' OR 1"], ['p-e']]) assert.equal((await w.admin('POST', 'greet/send', { ...some, key: 'abcdef777777', to })).status, 400, JSON.stringify(to));
});

test('the email\'s lines: the admin\'s own over the first ones; the name filled for the reader, taken out where nobody is known', async () => {
  const { greetEmail, cleanWords, wordsOf, fillName, mailWords } = await import('../src/notify/templates.js');
  const base = { name: 'دميانة', title: 'سنة سعيدة', body: 'كل سنة وإنتي طيبة يا {الاسم}', own: true };
  const first = greetEmail(base);
  assert.match(first.text, /أهلاً يا دميانة،/);
  assert.match(first.text, /طيبة يا دميانة/);
  const words = cleanWords({ ...mailWords('own'), hello: 'منوّرة يا {الاسم}', sign: '', by: 'أخوكم <b>', subject: '{العنوان} يا {الاسم}\r\nBcc: x@example.com' }, 'own');
  assert.deepEqual(Object.keys(JSON.parse(words)).sort(), ['by', 'hello', 'sign', 'subject'], 'only what differs');
  const m = greetEmail({ ...base, words });
  assert.match(m.text, /منوّرة يا دميانة/);
  assert.ok(!/أهلاً يا|مكانك وسطنا/.test(m.text + m.html));
  assert.ok(m.html.includes('أخوكم &lt;b&gt;'), 'escaped');
  assert.equal(m.subject, 'سنة سعيدة يا دميانة Bcc: x@example.com', 'one line');
  assert.equal(cleanWords(mailWords('own'), 'own'), null);
  assert.equal(wordsOf('not json', 'own').hello, mailWords('own').hello);
  assert.equal(greetEmail({ ...base, words: cleanWords({ button: '' }, 'own') }).text.includes('افتح موقع'), false, 'an empty button is not drawn');
  assert.equal(fillName('كل سنة وإنت طيب يا {الاسم}', ''), 'كل سنة وإنت طيب');
  assert.equal(fillName('يا {الاسم}، كل سنة وإنت طيب', ''), 'كل سنة وإنت طيب');
  assert.equal(fillName('أهلاً {الاسم}', '$&'), 'أهلاً $&');
});
