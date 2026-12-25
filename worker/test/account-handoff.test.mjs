// The Android app signs in with the site's own sign-in (src/account/handoff.js), on real SQLite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { harness } from './helpers.mjs';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const DEVICE = 'app-device-0123456789';

let serial = 0;
async function world({ shared = false } = {}) {
  const h = harness({ env: { ENVIRONMENT: 'staging', ...KEYS } });
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  const post = (path, body, token) => h.call(path, { method: 'POST', body, headers: token ? { authorization: 'Bearer ' + token } : undefined });
  const person = async () => {
    serial++;
    const email = `hand${serial}@staging.invalid`;
    const start = await post('/v1/account/register/start', { email, phone: '010' + String(20000000 + serial), name: 'مينا زكريا عبد المسيح', birthDate: '2000-03-12' });
    const done = await post('/v1/account/register/verify', { pendingId: start.body.pendingId, code: start.body.testCode });
    const inside = await post('/v1/account/signin', { email, password: done.body.password, shared });
    assert.equal(inside.status, 200, JSON.stringify(inside.body));
    return { email, password: done.body.password, token: inside.body.session.token };
  };
  return { h, post, person, me: token => h.call('/v1/account/me', { headers: { authorization: 'Bearer ' + token } }) };
}
const secret = () => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};

test('a yes on the site gives the app a session of its own, once', async () => {
  const { h, post, person, me } = await world();
  const p = await person();
  const s = secret();
  const yes = await post('/v1/account/app/code', { challenge: s.challenge }, p.token);
  assert.equal(yes.status, 200, JSON.stringify(yes.body));
  assert.match(yes.body.code, /^[\w-]{43}$/);
  const kept = await h.db.prepare('SELECT * FROM app_handoffs').first();
  assert.ok(!JSON.stringify(kept).includes(yes.body.code) && !JSON.stringify(kept).includes(s.verifier), 'neither the code nor the secret is kept');

  const got = await post('/v1/account/app/redeem', { code: yes.body.code, verifier: s.verifier, device: DEVICE });
  assert.equal(got.status, 200, JSON.stringify(got.body));
  assert.equal(got.body.account.email, p.email);
  assert.equal(got.body.session.kind, 'device');
  assert.notEqual(got.body.session.token, p.token);
  assert.equal((await me(got.body.session.token)).status, 200);

  const again = await post('/v1/account/app/redeem', { code: yes.body.code, verifier: s.verifier });
  assert.deepEqual([again.status, again.body.code], [401, 'expired']);

  // out of the site: the app stays in, being a device of its own
  await post('/v1/account/logout', {}, p.token);
  assert.equal((await me(p.token)).status, 401);
  assert.equal((await me(got.body.session.token)).status, 200);
});

test('a code without its secret opens nothing, and a wrong try burns it', async () => {
  const { post, person } = await world();
  const p = await person();
  const s = secret();
  const { body: { code } } = await post('/v1/account/app/code', { challenge: s.challenge }, p.token);
  assert.equal((await post('/v1/account/app/redeem', { code, verifier: secret().verifier })).body.code, 'expired');
  assert.equal((await post('/v1/account/app/redeem', { code, verifier: s.verifier })).body.code, 'expired');
  for (const bad of [{}, { code }, { code: 'x', verifier: s.verifier }, { code: { a: 1 }, verifier: [] }]) {
    assert.equal((await post('/v1/account/app/redeem', bad)).body.code, 'expired');
  }
});

test('only a signed-in person says yes, with a real challenge', async () => {
  const { post, person } = await world();
  const p = await person();
  assert.equal((await post('/v1/account/app/code', { challenge: secret().challenge })).body.code, 'session');
  assert.equal((await post('/v1/account/app/code', { challenge: 'short' }, p.token)).body.code, 'bad');
});

test('two minutes, and only the last yes counts', async () => {
  const { h, post, person } = await world();
  const p = await person();
  const a = secret(), b = secret();
  const first = await post('/v1/account/app/code', { challenge: a.challenge }, p.token);
  const second = await post('/v1/account/app/code', { challenge: b.challenge }, p.token);
  assert.equal((await post('/v1/account/app/redeem', { code: first.body.code, verifier: a.verifier })).body.code, 'expired');
  const row = await h.db.prepare('SELECT * FROM app_handoffs').first();
  assert.equal(row.expires_ms - row.created_ms, 120000);
  await h.db.prepare('UPDATE app_handoffs SET expires_ms = ?').bind(Date.now() - 1).run();
  assert.equal((await post('/v1/account/app/redeem', { code: second.body.code, verifier: b.verifier })).body.code, 'expired');
});

test('the site signed out, a new password or a blocked account in between: no way in', async () => {
  const { h, post, person } = await world();
  const between = async change => {
    const p = await person();
    const s = secret();
    const { body } = await post('/v1/account/app/code', { challenge: s.challenge }, p.token);
    await change(p);
    return (await post('/v1/account/app/redeem', { code: body.code, verifier: s.verifier })).body.code;
  };
  assert.equal(await between(p => post('/v1/account/logout', {}, p.token)), 'expired');
  assert.equal(await between(p => h.db.prepare('UPDATE participants SET pw_version = pw_version + 1 WHERE email = ?').bind(p.email).run()), 'expired');
  assert.equal(await between(p => h.db.prepare("UPDATE participants SET status = 'blocked' WHERE email = ?").bind(p.email).run()), 'blocked');
});

test('a shared computer says no', async () => {
  const { post, person } = await world({ shared: true });
  const p = await person();
  const r = await post('/v1/account/app/code', { challenge: secret().challenge }, p.token);
  assert.equal(r.body.code, 'not_allowed');
  assert.match(r.body.message, /جهاز مشترك/);
});

test('accounts off: both are closed', async () => {
  const { h, post, person } = await world();
  const p = await person();
  await h.db.prepare("UPDATE settings SET value = 'off' WHERE key = 'accounts_mode'").run();
  assert.equal((await post('/v1/account/app/code', { challenge: secret().challenge }, p.token)).body.code, 'accounts_off');
  assert.equal((await post('/v1/account/app/redeem', { code: 'x', verifier: 'y' })).body.code, 'accounts_off');
});
