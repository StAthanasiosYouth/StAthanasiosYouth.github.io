// Member email, batch 2 (docs/PHASE5-PLAN.md P5-4, docs/MEMBER-NOTIFICATIONS-PLAN.md §12) and the
// account's own sections (P5-3): the pipeline on real SQLite, with a fake Gmail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, kicked } from './helpers.mjs';
import { setGmailFetch } from '../src/notify/gmail.js';
import { memberEmailStmt, memberLease, memberSend, memberStatus, leaderOf, KINDS } from '../src/notify/member.js';
import { securityEmail, welcomeEmail, LEADER, BRAND } from '../src/notify/templates.js';
import { hourKey, quotaOf } from '../src/notify/email.js';
import { memberKick, notifyTick } from '../src/notify/tick.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const GMAIL = { GMAIL_CLIENT_ID: 'c', GMAIL_CLIENT_SECRET: 's', GMAIL_REFRESH_TOKEN: 'r' };

async function world(extra = {}) {
  const h = harness({ env: { ENVIRONMENT: 'staging', ...KEYS, ...GMAIL, ...extra } });
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'MEMBER_EMAIL'").run();
  return h;
}
function gmail(t, { status = 200, reason = 'INTERNAL' } = {}) {
  const mails = [];
  setGmailFetch(async (url, init) => {
    if (/token/.test(String(url))) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
    if (status !== 200) return new Response(JSON.stringify({ error: { status: reason } }), { status });
    mails.push(Buffer.from(JSON.parse(init.body).raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return new Response(JSON.stringify({ id: 'm' + mails.length }));
  });
  t.after(() => setGmailFetch(null));
  return mails;
}
let serial = 0;
async function account(h, over = {}) {
  serial++;
  const id = 'p-test' + String(serial).padStart(4, 'a');
  await h.db.prepare(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at)
    VALUES (?, 'مينا زكريا فؤاد', 'مينا زكريا فؤاد', ?, ?, ?, 'self', 'otp', ?, ?, '2000-03-12', ?, 'h', 'e', ?, 1, 'self', 'self', 1, 1)`)
    .bind(id, over.email || `u${serial}@example.com`, over.email || `u${serial}@example.com`, over.verified === false ? null : 1, '0101000' + String(1000 + serial), '101000' + String(1000 + serial), over.status || 'active', over.pwVersion || 1).run();
  return id;
}
const enqueue = (h, kind, participantId, over = {}) => memberEmailStmt(h.db, { kind, participantId, dedupeKey: over.dedupeKey || `t:${kind}:${participantId}:${++serial}`, entityVersion: over.entityVersion ?? null, now: over.now }).run();
const rows = h => h.db.prepare('SELECT * FROM member_outbox ORDER BY created_ms, id').all().then(r => r.results);
async function deliver(h, now = Date.now()) {
  const ids = [...kicked(h.env), ...await memberLease(h.env, now)];
  return memberSend(h.env, ids, now);
}

test('a Tier 0 notice: sent once to the verified address, counted, no body kept', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h, { email: 'mina@example.com' });
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).sent, 1);
  assert.equal(mails.length, 1);
  assert.match(mails[0], /<mina@example\.com>/);
  const [row] = await rows(h);
  assert.equal(row.status, 'sent');
  assert.ok(!('body' in row));
  const q = await quotaOf(h.db);
  assert.deepEqual([q.total, q.member_tx], [1, 1]);
  assert.equal((await deliver(h)).sent, 0, 'never twice');
});

test('the dedupe key: a replay writes no second row', async t => {
  gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p, { dedupeKey: 'acct:new:' + p });
  await enqueue(h, 'acct.new', p, { dedupeKey: 'acct:new:' + p });
  assert.equal((await rows(h)).length, 1);
});

test('the row lives or dies with its state change (one batch)', async () => {
  const h = await world();
  const p = await account(h);
  await assert.rejects(h.db.batch([
    memberEmailStmt(h.db, { kind: 'acct.new', participantId: p, dedupeKey: 'x' }),
    h.db.prepare('INSERT INTO no_such_table VALUES (1)')
  ]));
  assert.equal((await rows(h)).length, 0);
});

test('unverified, blocked or missing recipient → nothing sent, row kept as suppressed', async t => {
  const mails = gmail(t);
  const h = await world();
  await enqueue(h, 'acct.new', await account(h, { verified: false }));
  await enqueue(h, 'acct.new', await account(h, { status: 'blocked' }));
  await enqueue(h, 'acct.new', 'p-gone');
  assert.equal((await deliver(h)).suppressed, 3);
  assert.equal(mails.length, 0);
  assert.ok((await rows(h)).every(r => r.status === 'suppressed' && r.error === 'recipient'));
});

test('superseded: a newer password makes the older notice stale', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h, { pwVersion: 3 });
  await enqueue(h, 'acct.pw', p, { entityVersion: 2 });
  assert.equal((await deliver(h)).superseded, 1);
  assert.equal(mails.length, 0);
  await enqueue(h, 'acct.pw', p, { entityVersion: 3 });
  assert.equal((await deliver(h)).sent, 1);
});

test('preferences: Tier 3 is opt-in; a muted row is kept as suppressed; Tier 0 ignores them', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.dev', p);
  assert.equal((await deliver(h)).suppressed, 1, 'not opted in');
  await h.db.prepare("INSERT INTO member_prefs (participant_id, grp, mode, updated_at) VALUES (?, 'security', 'on', 1)").bind(p).run();
  await enqueue(h, 'acct.dev', p);
  assert.equal((await deliver(h)).sent, 1);
  await h.db.prepare("INSERT INTO member_prefs (participant_id, grp, mode, updated_at) VALUES (?, 'bookings', 'off', 1)").bind(p).run();
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).sent, 1, 'security notices can not be muted');
  assert.equal(mails.length, 2);
});

test('Tier 2: on by default, muted by choice, ten receipts a day at most', async t => {
  const mails = gmail(t);
  const h = await world();
  KINDS['test.receipt'] = { tier: 2, cls: 'member_tx', ttl: 3600000, group: 'store', notice: 'new_signin' };
  t.after(() => { delete KINDS['test.receipt']; });
  const p = await account(h);
  for (let i = 0; i < 12; i++) await enqueue(h, 'test.receipt', p);
  let sent = 0;
  let suppressed = 0;
  for (let i = 0; i < 2; i++) {
    const r = await deliver(h);
    sent += r.sent;
    suppressed += r.suppressed;
  }
  assert.deepEqual([sent, suppressed], [10, 2]);
  assert.equal(mails.length, 10);
  const q = await account(h);
  await h.db.prepare("INSERT INTO member_prefs (participant_id, grp, mode, updated_at) VALUES (?, 'store', 'off', 1)").bind(q).run();
  await enqueue(h, 'test.receipt', q);
  assert.equal((await deliver(h)).suppressed, 1);
});

test('MEMBER_EMAIL off or accounts off: nothing leases; rows wait until they expire', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  await h.db.prepare("UPDATE settings SET value = '0' WHERE key = 'MEMBER_EMAIL'").run();
  assert.deepEqual(await memberLease(h.env), []);
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'MEMBER_EMAIL'").run();
  await h.db.prepare("UPDATE settings SET value = 'off' WHERE key = 'accounts_mode'").run();
  assert.deepEqual(await memberLease(h.env), []);
  await memberLease(h.env, Date.now() + 80 * 3600000);
  assert.equal((await rows(h))[0].status, 'expired');
  assert.equal(mails.length, 0);
});

test('priority: transactional before bulk, lower tier first', async t => {
  gmail(t);
  const h = await world();
  KINDS['test.bulk'] = { tier: 2, cls: 'member_bulk', ttl: 3600000, notice: 'new_signin' };
  t.after(() => { delete KINDS['test.bulk']; });
  const p = await account(h);
  const now = Date.now();
  await enqueue(h, 'test.bulk', p, { now: now - 5000 });
  await enqueue(h, 'acct.dev', p, { now: now - 3000 });
  await enqueue(h, 'acct.new', p, { now: now - 1000 });
  const ids = await memberLease(h.env, now);
  const byId = Object.fromEntries((await rows(h)).map(r => [r.id, r.kind]));
  assert.deepEqual(ids.map(id => byId[id]), ['acct.new', 'acct.dev', 'test.bulk']);
});

test('budget: never the OTP reserve; a full day waits for the window; bulk drips', async t => {
  const mails = gmail(t);
  const h = await world();
  KINDS['test.bulk'] = { tier: 2, cls: 'member_bulk', ttl: 72 * 3600000, notice: 'new_signin' };
  t.after(() => { delete KINDS['test.bulk']; });
  const p = await account(h);
  const hour = hourKey(Date.now());
  // 250 of 400 used by nobody with a reservation: otp 100 + critical 50 are still held
  await h.db.prepare('INSERT INTO notify_quota (day, total) VALUES (?, 250)').bind(hour).run();
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).deferred, 1);
  assert.equal(mails.length, 0);
  assert.equal((await rows(h))[0].error, 'quota');
  // the reservations are used up: the same total now leaves room
  await h.db.prepare('UPDATE notify_quota SET otp = 100, critical = 50 WHERE day = ?').bind(hour).run();
  await h.db.prepare('UPDATE member_outbox SET next_ms = 0').run();
  assert.equal((await deliver(h)).sent, 1, 'a reservation never caps while room is free');

  await h.db.prepare('UPDATE notify_quota SET total = 0, otp = 100, critical = 50, member_tx = 100, admin = 120, member_bulk = 30 WHERE day = ?').bind(hour).run();
  await enqueue(h, 'test.bulk', p);
  assert.equal((await deliver(h)).deferred, 1, 'over the hourly drip');
  assert.ok((await rows(h)).some(r => r.error === 'drip'));
});

test('OTP has precedence: it goes while everything else is held back', async t => {
  gmail(t);
  const h = await world({ ENVIRONMENT: 'production', TURNSTILE_SECRET: 'ts', SITE_URL: 'https://stathanasiosyouth.github.io' });
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'OTP_EMAIL'").run();
  await h.db.prepare('INSERT INTO notify_quota (day, total) VALUES (?, 399)').bind(hourKey(Date.now())).run();
  const r = await h.call('/v1/account/register/start', {
    method: 'POST', fetch: async () => new Response(JSON.stringify({ success: true, hostname: 'stathanasiosyouth.github.io' })),
    body: { email: 'new@example.com', phone: '01012341234', name: 'مينا زكريا فؤاد', birthDate: '2000-03-12', turnstile: 'tok' }
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await quotaOf(h.db)).otp, 1);
});

test('Gmail down: rows wait, nothing lost; transient errors back off; five → dead + one alert', async t => {
  gmail(t, { status: 500 });
  const h = await world();
  const p = await account(h);
  await h.db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('GMAIL_HEALTH', '{\"ok\":false}', 0, 't')").run();
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).deferred, 1);
  await h.db.prepare("DELETE FROM settings WHERE key = 'GMAIL_HEALTH'").run();
  let last;
  for (let i = 0; i < 5; i++) {
    await h.db.prepare('UPDATE member_outbox SET next_ms = 0').run();
    last = await deliver(h);
  }
  assert.equal(last.dead, 1);
  const [row] = await rows(h);
  assert.equal(row.status, 'dead');
  assert.equal(row.attempts, 5);
  await enqueue(h, 'acct.new', await account(h));
  await h.db.prepare("UPDATE member_outbox SET attempts = 4, next_ms = 0 WHERE status = 'queued'").run();
  await deliver(h);
  assert.equal((await h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'member.mail.dead'").first()).n, 1, 'one alert an hour, not per row');
});

test('Gmail refuses the address (rejected) → dead at once', async t => {
  gmail(t, { status: 400, reason: 'INVALID_ARGUMENT' });
  const h = await world();
  await enqueue(h, 'acct.new', await account(h));
  assert.equal((await deliver(h)).dead, 1);
});

test('staging test inbox: no Gmail call, no budget used; never in production', async t => {
  const mails = gmail(t);
  const h = await world();
  await enqueue(h, 'acct.new', await account(h, { email: 't@staging.invalid' }));
  assert.equal((await deliver(h)).sent, 1);
  assert.equal(mails.length, 0);
  assert.equal((await quotaOf(h.db)).total, 0);
  const prod = await world({ ENVIRONMENT: 'production' });
  await enqueue(prod, 'acct.new', await account(prod, { email: 't@staging.invalid' }));
  await deliver(prod);
  assert.equal(mails.length, 1, 'production treats it as any address');
});

test('the minute cron drives it, through the queue when there is one', async t => {
  gmail(t);
  const h = await world();
  await enqueue(h, 'acct.new', await account(h));
  const out = await notifyTick(h.env);
  assert.equal(out.memberLeased, 1);
  assert.equal(h.sent[h.sent.length - 1].type, 'member.email');
});

test('content scan: no secret, payment number, phone, DOB or admin link in any notice', () => {
  for (const kind of ['account_created', 'password_reset_support', 'recovery_used', 'new_signin']) {
    const m = securityEmail({ kind, cairo: '2026-10-20 10:00', device: 'Android Chrome', prefs: kind === 'new_signin' });
    const all = m.subject + m.html + m.text;
    assert.doesNotMatch(all, /\/admin|#b\/|as1\.|باسورد[^ ]* [2-9A-Z]{4}-/, kind);
    assert.doesNotMatch(all, /2000-03-12/, kind);
    assert.doesNotMatch(m.subject, /\d{6}/, kind);
  }
  assert.doesNotMatch(securityEmail({ kind: 'account_created', cairo: '2026-10-20 10:00' }).text, /#me\//, 'a creation notice may reach a stranger');
});

/* ---------- sign-in → «دخول من جهاز جديد» ---------- */

const UA = { android: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537', windows: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537' };

async function registered(h) {
  serial++;
  const f = { email: `s${serial}@staging.invalid`, phone: '0112' + String(1000000 + serial), name: 'مينا زكريا فؤاد', birthDate: '2000-03-12' };
  const s = await h.call('/v1/account/register/start', { method: 'POST', body: f });
  const d = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: s.body.pendingId, code: s.body.testCode } });
  return { ...f, password: d.body.password };
}
const signin = (h, a, ua) => h.call('/v1/account/signin', { method: 'POST', body: { email: a.email, password: a.password }, headers: { 'user-agent': ua } });

test('a new device: a row only when this account has used another device before', async () => {
  const h = await world();
  const a = await registered(h);
  const devRows = async () => (await rows(h)).filter(r => r.kind === 'acct.dev');
  await signin(h, a, UA.android);
  assert.equal((await devRows()).length, 0, 'the first sign-in ever');
  await signin(h, a, UA.android);
  assert.equal((await devRows()).length, 0, 'the same device');
  const s = await signin(h, a, UA.windows);
  assert.equal(s.status, 200);
  const [row] = await devRows();
  assert.equal(row.entity_type, 'session');
  assert.equal(row.tier, 3);
});

test('a new device: a second browser with the same label is new by its own id; the old rows are a bridge', async () => {
  const h = await world();
  const a = await registered(h);
  const devRows = async () => (await rows(h)).filter(r => r.kind === 'acct.dev');
  const as = (ua, device) => h.call('/v1/account/signin', { method: 'POST', body: { email: a.email, password: a.password, ...(device ? { device } : {}) }, headers: { 'user-agent': ua } });
  const chrome = 'aaaaaaaaaaaaaaaaaaaaaaaa', brave = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  await as(UA.windows);                                   // before the change: a row with no id
  await as(UA.windows, chrome);
  assert.equal((await devRows()).length, 0, 'the first id on a known label is not new');
  await as(UA.windows, chrome);
  assert.equal((await devRows()).length, 0, 'the same browser');
  await as(UA.windows, brave);
  assert.equal((await devRows()).length, 1, 'another browser, same «Windows Chrome»');
  await as(UA.windows);
  assert.equal((await devRows()).length, 1, 'no id (an old page): the label still decides');
  await as(UA.windows, 'bad id!');
  assert.equal((await devRows()).length, 1, 'a malformed id counts as none');
});

test('a new device: a known browser from a new country counts; the email says where, roughly, and the IP', async () => {
  const h = await world();
  const a = await registered(h);
  const devRows = async () => (await rows(h)).filter(r => r.kind === 'acct.dev');
  const id = 'cccccccccccccccccccccccc';
  const as = (cf, ip) => h.call('/v1/account/signin', { method: 'POST', body: { email: a.email, password: a.password, device: id }, headers: { 'user-agent': UA.windows, 'cf-connecting-ip': ip }, cf });
  await as({ country: 'EG', city: 'Safaga' }, '41.33.1.2');
  await as({ country: 'EG', city: 'Hurghada' }, '41.33.9.9');
  assert.equal((await devRows()).length, 0, 'the same browser, another Egyptian city: nothing');
  await as({ country: 'DE', city: 'Frankfurt am Main' }, '185.2.3.4');
  const [row] = await devRows();
  assert.ok(row, 'the same browser from a new country');
  const s = await h.db.prepare('SELECT ip, country, place FROM account_sessions WHERE id = ?').bind(row.entity_id).first();
  assert.equal(s.ip, '185.2.3.4');
  assert.equal(s.country, 'DE');
  assert.match(s.place, /^Frankfurt am Main، /);
  await as({ country: 'DE', city: 'Berlin' }, '185.2.3.5');
  assert.equal((await devRows()).length, 1, 'that country is known now');
  // the email itself
  const { securityEmail } = await import('../src/notify/templates.js');
  const m = securityEmail({ kind: 'new_signin', cairo: '2026-12-09 11:15', device: 'Windows Chrome', place: s.place, ip: s.ip });
  assert.match(m.html, /المكان التقريبي/);
  assert.match(m.html, /Frankfurt am Main/);
  assert.match(m.html, /185.2.3.4/);
  assert.match(m.text, /185.2.3.4/);
});

/* ---------- the account's sections (P5-3) ---------- */

test('security: where I am signed in, families only, this device marked; nobody else\'s', async () => {
  const h = await world();
  const a = await registered(h);
  const b = await registered(h);
  await signin(h, a, UA.android);
  const mine = (await signin(h, a, UA.windows)).body.session.token;
  await signin(h, b, UA.android);
  const r = await h.call('/v1/account/security', { headers: { authorization: 'Bearer ' + mine } });
  assert.equal(r.status, 200);
  assert.equal(r.body.sessions.length, 2);
  assert.deepEqual(r.body.sessions.map(s => s.device).sort(), ['Android Chrome', 'Windows Chrome']);
  assert.equal(r.body.sessions.filter(s => s.current).length, 1);
  assert.ok(!JSON.stringify(r.body).includes('token'));
  assert.equal((await h.call('/v1/account/security')).body.code, 'session');
});

test('«إشعاراتي»: defaults, saving, unknown groups refused, needs a session', async () => {
  const h = await world();
  const a = await registered(h);
  const token = (await signin(h, a, UA.android)).body.session.token;
  const auth = { authorization: 'Bearer ' + token };
  const got = await h.call('/v1/account/prefs', { headers: auth });
  const on = Object.fromEntries(got.body.groups.map(g => [g.key, g.on]));
  assert.deepEqual(on, { bookings: true, results: true, store: true, family: true, security: false });
  assert.ok(got.body.always.length > 0);
  const saved = await h.call('/v1/account/prefs', { method: 'POST', headers: auth, body: { prefs: { store: false, security: true } } });
  const after = Object.fromEntries(saved.body.groups.map(g => [g.key, g.on]));
  assert.deepEqual(after, { bookings: true, results: true, store: false, family: true, security: true });
  assert.equal((await h.call('/v1/account/prefs', { method: 'POST', headers: auth, body: { prefs: { nope: true } } })).status, 400);
  assert.equal((await h.call('/v1/account/prefs', { method: 'POST', headers: auth, body: { prefs: { store: 'off' } } })).status, 400);
  assert.equal((await h.call('/v1/account/prefs', { method: 'POST', body: { prefs: { store: true } } })).status, 401);
});

test('a preference change stops that email (end to end)', async t => {
  const mails = gmail(t);
  const h = await world();
  const a = await registered(h);
  await h.db.prepare("UPDATE participants SET email = 'real@example.com' WHERE email = ?").bind(a.email).run();
  const token = (await signin(h, a, UA.android)).body.session.token;
  const auth = { authorization: 'Bearer ' + token };
  await h.db.prepare("DELETE FROM member_outbox WHERE kind = 'acct.welcome'").run();
  await h.call('/v1/account/prefs', { method: 'POST', headers: auth, body: { prefs: { security: true } } });
  await signin(h, a, UA.windows);
  assert.equal((await deliver(h)).sent, 1);
  assert.equal(mails.length, 1);
  await h.call('/v1/account/prefs', { method: 'POST', headers: auth, body: { prefs: { security: false } } });
  await signin(h, a, 'Mozilla/5.0 (iPhone) Version/17 Mobile Safari/604');
  const r = await deliver(h);
  assert.equal(r.suppressed, 1);
  assert.equal(mails.length, 1);
});

/* ---------- «حالة النظام» and the sign-in form's alert ---------- */

test('status: counts per class, the switches, the form\'s budget', async t => {
  gmail(t);
  const h = await world();
  await enqueue(h, 'acct.new', await account(h));
  await deliver(h);
  await h.call('/v1/account/signin', { method: 'POST', body: { email: 'nobody@staging.invalid' } });
  const s = await memberStatus(h.env);
  assert.equal(s.on, true);
  assert.equal(s.accounts, true);
  assert.equal(s.classes.member_tx.sent, 1);
  assert.equal(s.discovery.today, 1);
  assert.equal(s.discovery.noAccount, 1);
  assert.ok(s.lastSent > 0);
});

test('half of the daily form budget: one important alert for the admins, no personal data', async () => {
  const h = await world();
  await h.db.prepare("UPDATE settings SET value = '4' WHERE key = 'discovery_daily_cap'").run();
  for (let i = 0; i < 3; i++) await h.call('/v1/account/signin', { method: 'POST', body: { email: `x${i}@staging.invalid` }, headers: { 'cf-connecting-ip': '192.0.2.' + i } });
  const rowsA = (await h.db.prepare("SELECT * FROM activity WHERE action = 'account.discover.high'").all()).results;
  assert.equal(rowsA.length, 1);
  assert.equal(rowsA[0].severity, 'important');
  assert.ok(!JSON.stringify(rowsA[0]).includes('@'));
  const fifth = await h.call('/v1/account/signin', { method: 'POST', body: { email: 'y@staging.invalid' }, headers: { 'cf-connecting-ip': '192.0.2.9' } });
  assert.equal(fifth.status, 200);
  assert.equal((await h.call('/v1/account/signin', { method: 'POST', body: { email: 'z@staging.invalid' }, headers: { 'cf-connecting-ip': '192.0.2.10' } })).status, 429, 'over the cap');
});

/* ---------- fast sending (accounts improvements, Step 3) ---------- */

test('results are transactional: they pass where bulk waits, and still leave the codes and the critical alerts their room', async t => {
  const mails = gmail(t);
  const h = await world();
  KINDS['test.bulk'] = { tier: 2, cls: 'member_bulk', ttl: 72 * 3600000, notice: 'new_signin' };
  t.after(() => { delete KINDS['test.bulk']; });
  for (const kind of ['res.result', 'res.done', 'res.points', 'res.correction']) assert.equal(KINDS[kind].cls, 'member_tx', kind);
  assert.equal(KINDS['acct.age'].cls, 'member_bulk', 'the age-out notice stays gradual');
  const p = await account(h);
  const hour = hourKey(Date.now());
  // 200 used, 31 of them bulk: the old class of the results stops here, the new one doesn't
  await h.db.prepare('INSERT INTO notify_quota (day, total, member_bulk) VALUES (?, 200, 31)').bind(hour).run();
  await enqueue(h, 'test.bulk', p);
  assert.equal((await deliver(h)).deferred, 1);
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).sent, 1);
  assert.equal(mails.length, 1);
  // 250: what's left is the 150 held for codes and critical alerts
  await h.db.prepare('UPDATE notify_quota SET total = 250 WHERE day = ?').bind(hour).run();
  await enqueue(h, 'acct.new', p);
  assert.equal((await deliver(h)).deferred, 1);
  assert.equal(mails.length, 1);
});

test('a row goes once: one job delivered three times at the same moment, again later, and the other path', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  const ids = await memberLease(h.env);
  assert.equal(ids.length, 1);
  assert.deepEqual(await memberLease(h.env), [], 'leased: the other path finds nothing');
  await Promise.all([memberSend(h.env, ids), memberSend(h.env, ids), memberSend(h.env, ids)]);
  await memberSend(h.env, ids);
  assert.equal(mails.length, 1);
  const [row] = await rows(h);
  assert.equal(row.status, 'sent');
  assert.equal(row.attempts, 1);
});

test('a send that never finished goes back in line, only after its lease, and an expired one stops', async t => {
  const mails = gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  const now = Date.now();
  await h.db.prepare("UPDATE member_outbox SET status = 'sending', next_ms = ?").bind(now + 60000).run();
  assert.deepEqual(await memberLease(h.env, now), [], 'still in its lease');
  assert.equal((await memberSend(h.env, [(await rows(h))[0].id], now)).sent, 0, 'someone else holds it');
  const later = await memberLease(h.env, now + 61000);
  assert.equal(later.length, 1);
  await memberSend(h.env, later, now + 61000);
  assert.equal(mails.length, 1);
  await enqueue(h, 'acct.dev', p);
  await h.db.prepare("UPDATE member_outbox SET status = 'sending', next_ms = 0, expires_ms = 1 WHERE kind = 'acct.dev'").run();
  assert.deepEqual(await memberLease(h.env, now + 62000), []);
  assert.equal((await rows(h)).find(r => r.kind === 'acct.dev').status, 'expired');
});

test('Gmail failing: the claim doesn\'t lose the row, it retries on its own time', async t => {
  gmail(t, { status: 500 });
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  const now = Date.now();
  await deliver(h, now);
  const [row] = await rows(h);
  assert.equal(row.status, 'failed');
  assert.ok(row.next_ms > now);
  assert.equal(await memberKick(h.env, row.next_ms + 1), 0, 'the kick leaves retries to the cron');
  assert.equal((await memberLease(h.env, row.next_ms + 1)).length, 1);
});

test('the kick: a row or two go at once; more go by the queue; nothing to do costs one read; a failed kick leaves them for the cron', async t => {
  const mails = gmail(t);
  const h = await world({ KICK_VIA_QUEUE: '0' });
  const p = await account(h);
  assert.equal(await memberKick(h.env), 0);
  assert.equal(h.sent.length, 0);
  await enqueue(h, 'acct.new', p);
  assert.equal(await memberKick(h.env), 1);
  assert.equal(mails.length, 1, 'here and now');
  assert.equal(h.sent.length, 0);
  assert.equal((await rows(h))[0].status, 'sent');
  assert.equal(await memberKick(h.env), 0, 'nothing left');

  for (let i = 0; i < 3; i++) await enqueue(h, 'acct.new', p);
  assert.equal(await memberKick(h.env), 3);
  assert.equal(h.sent.at(-1).type, 'member.email');
  assert.equal(mails.length, 1, 'three go by the queue');

  for (let i = 0; i < 3; i++) await enqueue(h, 'acct.new', p);
  const send = h.env.JOBS.send;
  h.env.JOBS.send = async () => { throw new Error('queue down'); };
  await assert.rejects(memberKick(h.env));
  h.env.JOBS.send = send;
  assert.equal((await memberLease(h.env)).length, 3, 'there for the minute at once');
});

test('a kick that dies after its claim: the row comes back after the lease, nothing is lost', async t => {
  const mails = gmail(t);
  const h = await world({ KICK_VIA_QUEUE: '0' });
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  const now = Date.now();
  await h.db.prepare("UPDATE member_outbox SET status = 'sending', next_ms = ?").bind(now + 600000).run();
  assert.equal(await memberKick(h.env, now), 0, 'not fresh: not for the kick');
  const ids = await memberLease(h.env, now + 600001);
  await memberSend(h.env, ids, now + 600001);
  assert.equal(mails.length, 1);
});

test('the kick respects the switch', async t => {
  gmail(t);
  const h = await world();
  const p = await account(h);
  await enqueue(h, 'acct.new', p);
  await h.db.prepare("UPDATE settings SET value = '0' WHERE key = 'MEMBER_EMAIL'").run();
  assert.equal(await memberKick(h.env), 0);
  assert.equal(h.sent.length, 0);
});

test('the minute: up to three batches, thirty rows, in priority order', async t => {
  gmail(t);
  const h = await world();
  const p = await account(h);
  const now = Date.now();
  for (let i = 0; i < 35; i++) await enqueue(h, 'acct.new', p, { now: now - 1000 });
  await notifyTick(h.env, now);
  const jobs = h.sent.filter(j => j.type === 'member.email');
  assert.deepEqual(jobs.map(j => j.payload.ids.length), [10, 10, 10]);
  assert.equal(new Set(jobs.flatMap(j => j.payload.ids)).size, 30);
});

test('results don\'t use up the day\'s ten receipts', async t => {
  const mails = gmail(t);
  const h = await world();
  KINDS['test.receipt'] = { tier: 2, cls: 'member_tx', ttl: 3600000, notice: 'new_signin' };
  t.after(() => { delete KINDS['test.receipt']; });
  const p = await account(h);
  const now = Date.now();
  for (let i = 0; i < 12; i++) {
    await enqueue(h, 'res.result', p, { now: now - 1000 });
  }
  await h.db.prepare("UPDATE member_outbox SET status = 'sent', sent_ms = ?").bind(now - 1000).run();
  await enqueue(h, 'test.receipt', p, { now: now - 500 });
  assert.equal((await deliver(h, now)).sent, 1);
  assert.equal(mails.length, 1);
});

/* ---------- the welcome (owner, 2026-12-25) ---------- */

const registerForm = { email: 'new.member@staging.invalid', phone: '01055512345', name: 'مارك عادل فؤاد', birthDate: '2004-03-12' };
const publishContacts = (h, contacts) => h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, withdrawn, live, publish_id, published_at) VALUES ('rev-w', 'content', 'site', 1, 'x', ?, 0, 1, 'pub-w', 1)").bind(JSON.stringify({ contacts })).run();

test('welcome: a new account gets it once, right after the code, never with the password', async t => {
  const mails = gmail(t);
  const h = await world();
  const start = await h.call('/v1/account/register/start', { method: 'POST', body: registerForm });
  const done = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: start.body.pendingId, code: start.body.testCode } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  const of = async () => (await rows(h)).filter(r => r.kind === 'acct.welcome');
  assert.equal((await of()).length, 1);
  assert.equal(kicked(h.env).length, 1, 'leased right after the reply, not at the next minute');
  await h.db.prepare("UPDATE participants SET email = 'mark@example.com'").run();
  await memberSend(h.env, [(await of())[0].id]);
  assert.equal(mails.length, 1);
  assert.match(mails[0], /<mark@example\.com>/);
  const body = mails[0].split(/\r?\n/).filter(l => /^[A-Za-z0-9+/=]{40,}$/.test(l)).map(l => Buffer.from(l, 'base64').toString('latin1')).join('');
  assert.ok(!(mails[0] + body).includes(done.body.password));
  const s = await h.call('/v1/account/signin', { method: 'POST', body: { email: 'mark@example.com', password: done.body.password } });
  assert.notEqual(s.status, 500);
  assert.equal((await of()).length, 1, 'signing in writes no second one');
});

test('welcome: an account an admin made gets it at the first sign-in only', async t => {
  gmail(t);
  const h = await world();
  const start = await h.call('/v1/account/register/start', { method: 'POST', body: registerForm });
  const done = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: start.body.pendingId, code: start.body.testCode } });
  await h.db.prepare("UPDATE participants SET created_via = 'admin'").run();
  await h.db.prepare('DELETE FROM member_outbox').run();
  const signin = () => h.call('/v1/account/signin', { method: 'POST', body: { email: registerForm.email, password: done.body.password } });
  assert.equal((await signin()).status, 200);
  assert.deepEqual((await rows(h)).map(r => r.kind), ['acct.welcome']);
  await h.db.prepare('DELETE FROM member_outbox').run();
  assert.equal((await signin()).status, 200);
  assert.equal((await rows(h)).filter(r => r.kind === 'acct.welcome').length, 0);
});

test('welcome: who to call comes from the published contacts; hidden there = not in the mail', async () => {
  const h = await world();
  assert.deepEqual(await leaderOf(h.db), { ...LEADER }, 'nothing published yet');
  await publishContacts(h, [{ kind: 'support', name: 'س' }, { kind: 'service', name: 'خادم تاني', role: 'أمين الخدمة', phoneDisplay: '0100 000 0001', action: { type: 'call', href: 'tel:+201000000001' } }]);
  assert.deepEqual(await leaderOf(h.db), { name: 'خادم تاني', role: 'أمين الخدمة', phone: '01000000001' });
  await h.db.prepare("UPDATE published_revisions SET body = '{\"contacts\":[]}'").run();
  assert.equal(await leaderOf(h.db), null);
  const e = welcomeEmail({ name: 'مارك', leader: null });
  assert.doesNotMatch(e.text, /أمين الخدمة/);
});

test('welcome: the words, both contacts, the choice and what always arrives', () => {
  const e = welcomeEmail({ name: 'مارك', support: { name: 'دعم تاني', phone: '01000000002', whatsapp: 'https://wa.me/201000000002' } });
  assert.equal(e.subject, 'أهلاً بيك في أسرتنا يا مارك – ' + BRAND);
  for (const s of ['قريبين من بعض', LEADER.name, LEADER.phone, 'دعم تاني', '01000000002', 'البريد للحاجات المهمة بس', 'بتوصلك دايمًا']) {
    assert.ok(e.html.includes(s), 'html: ' + s);
    assert.ok(e.text.includes(s), 'text: ' + s);
  }
  assert.match(e.html, /href="tel:\+201220129458"/);
  assert.match(e.text, /#me\/notifications/);
  assert.doesNotMatch(e.html + e.text, /\/admin|undefined|null/);
});
