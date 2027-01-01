// «كمّل بحساب Google» (src/account/google.js): Google in place of the code, the site's own password as ever; real SQLite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogleTokens, CLIENT_ID } from './helpers.mjs';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const FORM = { phone: '01012345678', name: 'مينا زكريا عبد المسيح', birthDate: '2000-03-12' };

async function world() {
  const google = fakeGoogleTokens();
  const h = harness({ env: { ENVIRONMENT: 'staging', ...KEYS } });
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  const send = (credential, body = {}) => h.call('/v1/account/google', { method: 'POST', fetch: google.fetch, body: { credential, ...body } });
  const ask = (person, body) => send(google.token({ email: 'mina.z@gmail.com', name: 'Mina Z', ...person }), body);
  const signin = (email, password) => h.call('/v1/account/signin', { method: 'POST', body: { email, password } });
  const count = async table => (await h.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;
  return { h, google, send, ask, signin, count };
}

test('a new address: the rest of the form, then the site\'s own password once; no code, no code email', async () => {
  const { h, ask, signin, count } = await world();
  const first = await ask();
  assert.deepEqual([first.status, first.body.exists, first.body.email, first.body.name], [200, false, 'mina.z@gmail.com', 'Mina Z']);
  assert.equal(await count('participants'), 0, 'nothing kept yet');

  const made = await ask({}, FORM);
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal(made.body.session, undefined, 'the way in is the password');
  const row = await h.db.prepare('SELECT * FROM participants').first();
  assert.equal(row.email_verified_via, 'google');
  assert.ok(row.email_verified_at);
  assert.equal((await h.db.prepare("SELECT COUNT(*) AS n FROM member_outbox WHERE class = 'otp'").first()).n, 0);
  assert.ok((await signin('mina.z@gmail.com', made.body.password)).body.session.token);

  // the next time, on another phone, whatever the dots: straight in; the password is not in the reply
  const next = await ask({ email: 'minaz@gmail.com' });
  assert.equal(next.body.exists, true);
  assert.equal(next.body.password, undefined);
  assert.equal((await h.call('/v1/account/me', { headers: { authorization: 'Bearer ' + next.body.session.token } })).body.account.email, 'mina.z@gmail.com');
  const sessions = await count('account_sessions');
  assert.deepEqual((({ exists, session }) => [exists, session])((await ask({}, { check: true })).body), [true, undefined]);
  assert.equal(await count('account_sessions'), sessions, 'a check signs no one in');
  assert.equal((await ask({}, { ...FORM, phone: '01099999999' })).body.code, 'dup_email');
  assert.equal(await count('participants'), 1);
});

test('«نسيت الباسورد»: a new password with no code; the old one and its sessions end', async () => {
  const { h, ask, signin } = await world();
  const { password } = (await ask({}, FORM)).body;
  const token = (await signin('mina.z@gmail.com', password)).body.session.token;
  await h.db.prepare("UPDATE participants SET email_verified_via = 'admin'").run();
  const fresh = await ask({}, { reset: true });
  assert.ok(fresh.body.password && fresh.body.password !== password);
  assert.equal((await signin('mina.z@gmail.com', password)).body.code, 'password');
  assert.ok((await signin('mina.z@gmail.com', fresh.body.password)).body.session);
  assert.equal((await h.call('/v1/account/me', { headers: { authorization: 'Bearer ' + token } })).body.code, 'session');
  assert.equal((await h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'account.recovery.first'").first()).n, 1, 'an address an admin typed: the Primary Admin is told');
  assert.equal((await ask({ email: 'nobody@gmail.com' }, { reset: true })).body.exists, false);
  await h.db.prepare("UPDATE participants SET email_verified_via = 'admin'").run();
  assert.ok((await ask()).body.session);
  assert.equal((await h.db.prepare('SELECT email_verified_via AS v FROM participants').first()).v, 'google');
  assert.equal((await h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'account.recovery.first'").first()).n, 2);
  await h.db.prepare("UPDATE participants SET status = 'blocked'").run();
  assert.equal((await ask()).body.code, 'blocked');
  assert.equal((await ask({}, { reset: true })).body.code, 'blocked');
});

test('the form is checked as on the code path, and one phone stays one account', async () => {
  const { ask, count } = await world();
  for (const [field, value] of [['phone', '123'], ['name', 'مينا زكريا'], ['birthDate', '2030-01-01']]) {
    const r = await ask({}, { ...FORM, [field]: value });
    assert.deepEqual([r.body.code, r.body.field], ['invalid', field]);
  }
  assert.equal((await ask({}, { ...FORM, hp: 'x' })).body.code, 'bad');
  assert.equal(await count('participants'), 0);
  await ask({}, FORM);
  assert.equal((await ask({ email: 'other@gmail.com' }, FORM)).body.code, 'dup_phone');
});

test('refused: a token made for another site, an old or made-up one, an unverified address, one Google does not run', async () => {
  const { h, ask, send, count } = await world();
  for (const person of [{ aud: 'another-site' }, { aud: CLIENT_ID }, { expires_in: 0 }, { email_verified: false }, { otherSub: '2' }]) {
    const r = await ask(person, FORM);
    assert.deepEqual([r.status, r.body.field], [400, 'google'], JSON.stringify(person));
  }
  for (const bad of ['', 'made-up-token-made-up-token', 'has a space in it, so never sent', 7]) assert.equal((await send(bad, FORM)).body.field, 'google');
  const yahoo = await ask({ email: 'mina@yahoo.com' }, FORM);
  assert.match(yahoo.body.message, /كود/);
  assert.equal(await count('participants'), 0);
  assert.equal((await ask({ email: 'mina@church.example', hd: 'church.example' })).body.exists, false, 'a domain on Google counts');
  await h.db.prepare("UPDATE settings SET value = 'off' WHERE key = 'accounts_mode'").run();
  assert.equal((await ask()).body.code, 'accounts_off');
});
