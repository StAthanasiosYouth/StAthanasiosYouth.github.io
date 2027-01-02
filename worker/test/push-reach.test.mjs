/*
 * «وصلت لمين» (push/reach.js): who a message reached; one who joins later gets it once by itself while it holds; a second
 * send goes to the rest only; whole groups. Real SQLite, real migrations, the real Worker routes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { forgetAccessToken } from '../src/push/fcm.js';
import { runPart } from '../src/push/send.js';
import { pushHash } from '../src/push/devices.js';
import { wallMs } from '../src/push/schedule.js';
import { reachTick, reachRef } from '../src/push/reach.js';
import { scheduled } from '../src/scheduled.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const P = 'p@example.com';
const realNow = Date.now.bind(Date);
const at = (day, hm) => { const t = wallMs(day + 'T' + hm); Date.now = () => t; return t; };
test.afterEach(() => { Date.now = realNow; });

async function world() {
  forgetAccessToken();
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign']);
  const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', FCM_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'athanasios-test', client_email: 'push@athanasios-test.iam.gserviceaccount.com', private_key: pem }), GMAIL_CLIENT_ID: 'c', GMAIL_CLIENT_SECRET: 's', GMAIL_REFRESH_TOKEN: 'r', ...KEYS } });
  const db = h.db;
  await db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0)`).run();
  // what each phone heard, by its number; `down` = the numbers that fail
  const heard = {};
  const down = new Set();
  const fetch = async (url, init) => {
    if (/oauth2\.googleapis\.com\/token/.test(String(url))) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
    const m = /tok_r_(\d+)_/.exec(String((init && init.body) || ''));
    if (m && /messages:send/.test(String(url))) {
      if (down.has(+m[1])) return new Response('{}', { status: 503 });
      (heard[m[1]] ||= []).push(JSON.parse(init.body).message);
      return new Response('{"name":"x"}');
    }
    return g.fetch(url, init);
  };
  // the queue, at once
  h.env.JOBS = { async send(j) { if (j.type === 'push.fanout') await runPart(h.env, j.payload, fetch); } };
  const set = (key, value) => db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
  await set('PUSH_SENDER', 'worker');
  return {
    db, env: h.env, set, heard, down, h,
    count: () => Object.fromEntries(Object.entries(heard).map(([k, v]) => [k, v.length])),
    admin: async (method, path, body) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: P, sub: 's-p' })) }, fetch }),
    tick: now => reachTick(h.env, now, fetch),
    token: n => ('tok_r_' + n + '_').padEnd(150, 'x'),
    async phone(n, { account = null, platform = 'web' } = {}) {
      const token = this.token(n);
      await db.prepare("INSERT INTO push_devices (id, token, audience, account_id, platform, topics, created_ms, last_ms) VALUES (?, ?, 'public', ?, ?, '[]', ?, ?)").bind(await pushHash(token), token, account, platform, Date.now(), Date.now()).run();
    },
    person: (id, name, { servant = 0, state = 'eligible', verified = 1 } = {}) => db.prepare(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, is_servant, eligibility_override)
      VALUES (?, ?, ?, ?, ?, ?, 'self', 'otp', ?, ?, '2005-03-12', 'active', 'h', 'e', 1, 1, 'self', 'self', 1, 1, ?, ?)`).bind(id, name, name, id + '@example.com', id + '@example.com', verified, id, id, servant, state).run()
  };
}
const msg = { key: 'abcdef123456', title: 'اجتماع الأحد ملغي', body: 'مفيش اجتماع الأحد ٣ يناير.' };
const item = (r, title = msg.title) => r.body.items.find(i => i.title === title);

test('the refs that are kept', () => {
  assert.deepEqual(['notif-1', 'more:notif-1', 'greet:own:a', 'more:greet:own:a', 'bread:x', 'note:a:b', 'book:1'].map(reachRef), ['notif-1', 'notif-1', 'greet:own:a', 'greet:own:a', null, null, null]);
});

test('one who joins later gets it once by itself; nobody else again; not after its last day', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.phone(1, { platform: 'android' }); await w.phone(2);
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, until: '2027-01-03' })).status, 200);
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
  assert.equal(await w.tick(at('2027-01-02', '19:01')), null, 'nobody new');
  await w.phone(3, { platform: 'android' });
  assert.equal(item(await w.admin('GET', 'push/reach')).phones.fresh, 1);
  assert.equal((await w.tick(at('2027-01-02', '19:02')))[0].phones, 1);
  assert.equal(await w.tick(at('2027-01-02', '19:03')), null);
  assert.deepEqual(w.count(), { 1: 1, 2: 1, 3: 1 });
  const r = await w.admin('GET', 'push/reach');
  assert.deepEqual(item(r).phones, { got: 3, known: true, app: 2, web: 1, gone: 0, fresh: 0, failed: 0 });
  assert.deepEqual(r.body.phones, { all: 3, app: 2, web: 1, fresh: 3 });
  // after the meeting's own day it means nothing: no push, and out of the site's bell
  await w.phone(4);
  assert.equal(await w.tick(at('2027-01-04', '00:01')), null);
  assert.equal(item(await w.admin('GET', 'push/reach')).holds, false);
  assert.equal((await w.admin('POST', 'push/reach/send', { ref: 'greet:own:' + msg.key })).status, 400);
  assert.deepEqual((await w.h.call('/v1/greet/recent')).body.notes, []);
});

test('the switch off: the new ones wait for the button', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.phone(1);
  await w.admin('POST', 'greet/send', msg);
  assert.equal((await w.admin('POST', 'push/reach', { on: false })).body.on, false);
  at('2027-01-02', '19:05'); await w.phone(2);
  await scheduled({ cron: '* * * * *', scheduledTime: at('2027-01-02', '19:06') }, w.env);
  assert.deepEqual(w.count(), { 1: 1 });
  const r = await w.admin('POST', 'push/reach/send', { ref: 'greet:own:' + msg.key });
  assert.equal(r.body.result.phones, 1, JSON.stringify(r.body));
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
  await w.admin('POST', 'push/reach', { on: true });
  at('2027-01-02', '19:10'); await w.phone(3);
  await scheduled({ cron: '* * * * *', scheduledTime: at('2027-01-02', '19:11') }, w.env);
  assert.deepEqual(w.count(), { 1: 1, 2: 1, 3: 1 }, 'the cron runs it');
});

test('one it failed for: never again and again by itself, only by the button or the same words sent again', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.phone(1); await w.phone(2);
  w.down.add(2);
  await w.admin('POST', 'greet/send', msg);
  w.down.clear();
  assert.equal(await w.tick(at('2027-01-02', '19:03')), null);
  assert.equal(item(await w.admin('GET', 'push/reach')).phones.failed, 1);
  const r = await w.admin('POST', 'greet/send', { ...msg, key: 'bbbbbb123456' });
  assert.deepEqual([r.body.result.rest, r.body.result.targets], [true, 1]);
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
  assert.equal((await w.db.prepare('SELECT COUNT(*) AS n FROM greet_notes').first()).n, 1, 'one message, not two');
});

test('the same words while the first is still on its way: refused, nobody hears it twice', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.phone(1);
  w.env.JOBS = { async send() {} };
  await w.admin('POST', 'greet/send', msg);
  assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'bbbbbb123456' })).status, 400);
  assert.equal(await w.tick(at('2027-01-02', '19:02')), null);
});

test('a new token of the same phone, and another phone of the same account: already told', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.person('p-a', 'مارك عادل');
  await w.phone(1); await w.phone(2, { account: 'p-a' });
  await w.admin('POST', 'greet/send', msg);
  const r = await w.h.call('/v1/push/subscribe', { method: 'POST', body: { token: w.token(7), previous: w.token(1), os: 'android' } });
  assert.equal(r.body.ok, true, JSON.stringify(r.body));
  await w.phone(3, { account: 'p-a', platform: 'android' });
  assert.equal(await w.tick(at('2027-01-02', '19:02')), null);
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
  assert.deepEqual(item(await w.admin('GET', 'push/reach')).accounts, { got: 1, all: 1 });
});

test('a whole group: its bell, its phones, its email; one who joins the group later too; the others nothing', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.set('MEMBER_EMAIL', '1'); await w.set('accounts_mode', 'on');
  await w.person('p-a', 'مارك عادل'); await w.person('p-b', 'بيتر سامي', { state: 'guest' }); await w.person('p-c', 'مينا نبيل', { servant: 1 });
  await w.phone(1, { account: 'p-a' }); await w.phone(2, { account: 'p-b' }); await w.phone(3); await w.phone(4, { account: 'p-c' });
  let r = await w.admin('POST', 'greet/send', { ...msg, groups: ['eligible'], email: true });
  assert.deepEqual(r.body.result, { targets: 1, mails: 1, people: 1, already: false }, JSON.stringify(r.body));
  assert.deepEqual(w.count(), { 1: 1 });
  assert.deepEqual((await w.h.call('/v1/greet/recent')).body.notes, [], 'not in the public bell');
  await w.person('p-d', 'كيرلس فادي'); await w.phone(5, { account: 'p-d' });
  r = await w.tick(at('2027-01-02', '19:05'));
  assert.deepEqual([r[0].phones, r[0].mails, r[0].people], [1, 1, 1]);
  assert.deepEqual(w.count(), { 1: 1, 5: 1 });
  const i = item(await w.admin('GET', 'push/reach'));
  assert.deepEqual([i.who, i.bell, i.accounts, i.mail], [['eligible'], { all: 2, seen: 0 }, { got: 2, all: 2 }, { sent: 0, waiting: 2, left: 0 }]);
  // the same words to another group are another message
  r = await w.admin('POST', 'greet/send', { ...msg, key: 'bbbbbb123456', groups: ['guest', 'servant'] });
  assert.equal(r.body.result.people, 2);
  assert.deepEqual(w.count(), { 1: 1, 2: 1, 4: 1, 5: 1 });
  for (const groups of [[], ['x'], 'guest']) assert.equal((await w.admin('POST', 'greet/send', { ...msg, key: 'cccccc123456', groups })).status, 400);
});

test('chosen members hear it on their phones too; the one who signs in on a new phone later as well', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  await w.person('p-a', 'مارك عادل'); await w.person('p-b', 'بيتر سامي');
  await w.phone(1, { account: 'p-a' });
  const r = await w.admin('POST', 'greet/send', { ...msg, to: ['p-a', 'p-b'] });
  assert.deepEqual(r.body.result, { targets: 1, mails: 0, people: 2, already: false });
  await w.phone(2, { account: 'p-b' });
  assert.equal((await w.tick(at('2027-01-02', '19:02')))[0].phones, 1);
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
});

test('a bell item: the new ones get it while it is live; its daily cap is not touched', async () => {
  const w = await world();
  at('2027-01-02', '19:00');
  const live = (expireAt) => w.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-1', 'content', 'site', 1, 'h', ?, 1, 'pub-1', 0) ON CONFLICT(id) DO UPDATE SET body = excluded.body").bind(JSON.stringify({ notifications: [{ id: 'notif-1', type: 'general', title: 'خبر', message: 'كلام', publishAt: '2027-01-01T10:00', expireAt }] })).run();
  await live('2027-01-10T10:00');
  await w.phone(1);
  assert.equal((await w.admin('POST', 'push/send', { id: 'notif-1', sendKey: 's-12345678', edits: { title: 'خبر مهم' } })).status, 200);
  await w.phone(2);
  await w.tick(at('2027-01-02', '19:02'));
  assert.deepEqual(w.count(), { 1: 1, 2: 1 });
  assert.equal(w.heard[2][0].data ? /خبر مهم/.test(JSON.stringify(w.heard[2][0])) : true, true, 'the words the admin sent, not the first ones');
  const s = (await w.admin('POST', 'push/state', {})).body;
  assert.equal(s.limits.sentToday, 1);
  assert.equal(s.log.length, 1);
  assert.equal(item(await w.admin('GET', 'push/reach'), 'خبر مهم').phones.got, 2);
  await live('2027-01-02T19:30');
  at('2027-01-02', '20:00'); await w.phone(3);
  assert.equal(await w.tick(at('2027-01-02', '20:01')), null, 'over');
});
