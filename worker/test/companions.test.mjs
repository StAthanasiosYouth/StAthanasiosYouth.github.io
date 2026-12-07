// Stage 01 (owner): a companion in a group booking links the booking to their own existing account by a one-time
// emailed link (worker/src/book/companions.js). No account is created or linked without its owner's confirmation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kicked } from './helpers.mjs';
import { bookWorld, eventJson, pay } from './book-helpers.mjs';
import { memberLease, memberSend } from '../src/notify/member.js';
import { companionToken } from '../src/book/token.js';
import { companionInviteEmail, SITE } from '../src/notify/templates.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
let serial = 500;
const EVENT = eventJson({}, { participants: true,
  pricing: { mode: 'single', categories: [{ key: 'applicant', label: 'فرد', group: 'adult', price: 100, seat: true, min: 0, max: 6, note: '' }] } });

async function world() {
  const w = await bookWorld({ event: EVENT, env: { ENVIRONMENT: 'staging', ...KEYS } });
  await w.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  await w.db.prepare("UPDATE settings SET value = '1' WHERE key = 'MEMBER_EMAIL'").run();
  return w;
}
async function member(w) {
  const f = { email: `c${++serial}@staging.invalid`, phone: '0120' + String(1000000 + serial), name: 'مريم عادل فؤاد', birthDate: '2000-03-12' };
  const s = await w.call('/v1/account/register/start', { method: 'POST', body: f });
  const d = await w.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: s.body.pendingId, code: s.body.testCode } });
  const si = await w.call('/v1/account/signin', { method: 'POST', body: { email: f.email, password: d.body.password } });
  return { ...f, token: si.body.session.token, id: si.body.account.id };
}
const as = (w, who, method, path, body) => w.call(path, { method, body, headers: { authorization: 'Bearer ' + who.token, 'cf-connecting-ip': '198.51.100.9' } });
const book = (w, who, participants) => as(w, who, 'POST', '/v1/book/submit', { slug: 'alex-trip', requestKey: w.key('rq'), name: 'مينا زكريا', phone: '01012345678',
  participants, servantId: 'srv-aaaa1111', method: 'transfer', hp: '', revision: 'rev1' });

test('an existing account named as a companion is invited, never linked; unknown or own emails do nothing and say nothing', async () => {
  const w = await world();
  const booker = await member(w);
  const friend = await member(w);
  const r = await book(w, booker, [{ name: 'مينا', age: 22 }, { name: 'مريم', age: 21, email: friend.email.toUpperCase() },
    { name: 'غريب', age: 23, email: 'nobody@example.com' }, { name: 'أنا تاني', age: 22, email: booker.email }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(!JSON.stringify(r.body).includes('nobody@example.com'), 'the reply says nothing about accounts');
  const rows = (await w.db.prepare('SELECT * FROM booking_companions').all()).results;
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].participant_id, rows[0].status, rows[0].idx, rows[0].name], [friend.id, 'invited', 1, 'مريم']);
  const mail = await w.db.prepare("SELECT participant_id FROM member_outbox WHERE kind = 'book.companionInvite'").all();
  assert.deepEqual(mail.results.map(x => x.participant_id), [friend.id]);
  // still not theirs until they confirm
  const list = await as(w, friend, 'GET', '/v1/account/bookings');
  assert.deepEqual(list.body.bookings, []);
});

test('the one-time link: only the invited account, once; then the booking and its important updates are theirs too', async () => {
  const w = await world();
  const booker = await member(w);
  const friend = await member(w);
  const other = await member(w);
  await book(w, booker, [{ name: 'مينا', age: 22 }, { name: 'مريم', age: 21, email: friend.email }]);
  const c = await w.db.prepare('SELECT * FROM booking_companions').first();
  const token = await companionToken(w.env, c.id, c.expires_ms);

  const bad = await as(w, friend, 'POST', '/v1/account/companions/confirm', { token: token.slice(0, -3) + 'abc' });
  assert.equal(bad.body.code, 'expired');
  const wrong = await as(w, other, 'POST', '/v1/account/companions/confirm', { token });
  assert.equal(wrong.body.code, 'final');
  assert.match(wrong.body.message, /لحساب تاني/);
  const signedOut = await w.call('/v1/account/companions/confirm', { method: 'POST', body: { token } });
  assert.equal(signedOut.status, 401);

  const ok = await as(w, friend, 'POST', '/v1/account/companions/confirm', { token });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual([ok.body.linked, ok.body.already], [true, false]);
  const again = await as(w, friend, 'POST', '/v1/account/companions/confirm', { token });
  assert.equal(again.body.already, true);

  const list = await as(w, friend, 'GET', '/v1/account/bookings');
  assert.equal(list.body.bookings.length, 1);
  assert.equal(list.body.bookings[0].companion, true);
  assert.equal(list.body.bookings[0].statusToken, '', 'paying stays with the booker');
  const mine = await as(w, booker, 'GET', '/v1/account/bookings');
  assert.equal(mine.body.bookings[0].companion, false);

  const b = await w.db.prepare('SELECT id, version FROM bookings').first();
  const conf = await w.admin('POST', `/v1/admin/book/bookings/${b.id}/confirm`, { version: b.version, payments: [pay({ amount: 200 })] });
  assert.equal(conf.status, 200, JSON.stringify(conf.body));
  const confirmed = (await w.db.prepare("SELECT participant_id FROM member_outbox WHERE kind = 'book.confirmed'").all()).results.map(x => x.participant_id).sort();
  assert.deepEqual(confirmed, [booker.id, friend.id].sort());
  const out = await memberSend(w.env, [...kicked(w.env), ...await memberLease(w.env)]);
  const rows = (await w.db.prepare("SELECT participant_id, status FROM member_outbox WHERE kind = 'book.confirmed'").all()).results;
  assert.ok(rows.every(x => x.status !== 'superseded'), JSON.stringify(rows) + JSON.stringify(out));
});

test('the invite email: what was booked, how to ignore it, the one-time link on the site', () => {
  const m = companionInviteEmail({ name: 'مريم', booker: 'مينا', as: 'مريم', event: 'رحلة إسكندرية', when: 'الخميس', ref: 'AB-123', url: SITE + '/account/#me/companion/bc1.x.y', until: 'الخميس ١٠ ديسمبر' });
  assert.match(m.subject, /رحلة إسكندرية/);
  assert.match(m.text, /مينا عمل حجز وكتبك فيه كمرافق/);
  assert.match(m.text, /تجاهل الإيميل/);
  assert.match(m.text, /لمرة واحدة/);
  assert.match(m.html, /#me\/companion\/bc1\.x\.y/);
});
