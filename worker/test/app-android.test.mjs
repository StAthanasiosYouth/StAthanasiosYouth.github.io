// The Android app's own versions (src/app/android.js): what the newest is, and its files with Range, from R2 under app/android/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeR2, fakeGoogle } from './helpers.mjs';

const world = async (latest) => {
  const h = harness({ env: { FILMS: fakeR2() } }), put = (k, v) => h.env.FILMS.put('app/android/' + k, typeof v === 'string' ? new TextEncoder().encode(v) : v);
  if (latest !== undefined) await put('latest.json', latest);
  await put('athanasius-2-arm64-v8a.apk', new Uint8Array(1000).fill(7));
  await put('athanasius-1-2-arm64-v8a.patch', new Uint8Array(40));
  return h;
};

test('no version given out, or a broken file: code 0, never an error', async () => {
  for (const l of [undefined, 'not json', '{"code":"2"}']) {
    const r = await (await world(l)).call('/v1/app/latest');
    assert.equal(r.status, 200);
    assert.deepEqual((({ ok, code }) => ({ ok, code }))(r.body), { ok: true, code: 0 });
  }
});

test('the newest version is told as it was written, for a minute', async () => {
  const r = await (await world(JSON.stringify({ code: 2, name: '0.1.1', min: 1, kind: 'light', news: ['x'], files: {} }))).call('/v1/app/latest');
  assert.match(r.headers.get('cache-control'), /max-age=60\b/);
  const m = r.body;
  assert.equal(m.code, 2); assert.equal(m.kind, 'light'); assert.deepEqual(m.news, ['x']);
});

test('its files: whole, and from where a cut download stopped', async () => {
  const h = await world('{}');
  const all = await h.call('/app/android/athanasius-2-arm64-v8a.apk');
  assert.equal(all.status, 200);
  assert.equal(all.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.match(all.headers.get('content-disposition'), /attachment; filename="athanasius-2-arm64-v8a\.apk"/);
  assert.match(all.headers.get('cache-control'), /immutable/);
  assert.equal(all.bytes.length, 1000);
  const rest = await h.call('/app/android/athanasius-2-arm64-v8a.apk', { headers: { range: 'bytes=600-' } });
  assert.equal(rest.status, 206);
  assert.equal(rest.headers.get('content-range'), 'bytes 600-999/1000');
  assert.equal(rest.bytes.length, 400);
  assert.equal((await h.call('/app/android/athanasius-1-2-arm64-v8a.patch')).headers.get('content-type'), 'application/octet-stream');
});

test('nothing else of the bucket is reachable', async () => {
  const h = await world('{}');
  await h.env.FILMS.put('films/hekayet-ab/v1/master.m3u8', new Uint8Array(3));
  for (const p of ['latest.json', 'missing.apk', '..%2f..%2ffilms%2fhekayet-ab%2fv1%2fmaster.m3u8', 'a..apk', 'A.apk']) assert.equal((await h.call('/app/android/' + p)).status, 404, p);
});

test('downloads from the page are counted; updates, going on, crawlers and patches are not; the admin reads the numbers', async () => {
  const g = await fakeGoogle(), h = await world('{}'), apk = '/app/android/athanasius-2-arm64-v8a.apk', ask = (headers, p = apk) => h.call(p, { headers });
  const chrome = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/140' };
  await ask(chrome); await ask({ ...chrome, range: 'bytes=0-' });
  await ask({ ...chrome, range: 'bytes=600-' });
  await ask({ 'user-agent': 'Dart/3.9 (dart:io)' });
  await ask({ 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' });
  await ask(chrome, '/app/android/athanasius-1-2-arm64-v8a.patch');
  await ask(chrome, '/app/android/missing.apk');
  await h.env.DB.prepare("INSERT INTO app_downloads (day, file, n) VALUES ('2026-01-01', 'old.apk', 5)").run();
  const phone = (id, platform, v) => h.env.DB.prepare("INSERT INTO push_devices (id, token, audience, platform, app_version, created_ms, last_ms) VALUES (?, ?, 'public', ?, ?, 1, 1)").bind(id, id, platform, v).run();
  await phone('a', 'android', '1.2.2'); await phone('b', 'android', '1.2.2'); await phone('c', 'web', null);

  assert.equal((await h.call('/v1/admin/app')).status, 401);
  const r = await h.call('/v1/admin/app', { headers: { authorization: 'Bearer ' + await g.sign(g.claims()) }, fetch: g.fetch });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.downloads, { total: 7, today: 2, week: 2, since: '2026-01-01' });
  assert.equal(r.body.phones, 2);
  assert.deepEqual(r.body.versions, [{ name: '1.2.2', n: 2 }]);
});

test('a count that cannot be written does not stop the download', async () => {
  const h = await world('{}');
  await h.env.DB.prepare('DROP TABLE app_downloads').run();
  assert.equal((await h.call('/app/android/athanasius-2-arm64-v8a.apk', { headers: { 'user-agent': 'Mozilla/5.0' } })).bytes.length, 1000);
});
