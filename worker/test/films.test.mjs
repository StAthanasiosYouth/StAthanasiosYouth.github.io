// P7 — the films (src/films/): migration 0044, the switches FILMS / OUR_CHURCH, the file route (published only, the
// right version only, MIME, immutable cache, CORS), the view counter, the admin list / publish / upload (films.manage),
// and the switches in «خبزنا اليومي ← الإعدادات» (Primary Admin). Real SQLite, real migrations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle, fakeR2, ORIGIN } from './helpers.mjs';
import { forgetFilmsState } from '../src/films/films.js';

const P = 'p@example.com';
const A = 'a@example.com';

async function world({ films = false, church = false, published = false, env = {} } = {}) {
  forgetFilmsState();
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', FILMS: fakeR2(), ...env } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`).run();
  if (films) await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'FILMS'").run();
  if (church) await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'OUR_CHURCH'").run();
  if (published) await h.db.prepare("UPDATE films SET status = 'published', files = 3 WHERE slug = 'hekayet-ab'").run();
  await h.env.FILMS.put('films/hekayet-ab/v1/master.m3u8', new TextEncoder().encode('#EXTM3U\n'));
  await h.env.FILMS.put('films/hekayet-ab/v1/v720/seg_001.m4s', new Uint8Array(1000));
  await h.env.FILMS.put('films/hekayet-ab/v1/teaser-720.mp4', new Uint8Array(500));
  const as = email => async (method, path, body, headers = {}) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 's-' + email })), ...headers }, fetch: g.fetch });
  return { h, primary: as(P), admin: as(A) };
}

test('0044: the films row and both switches start off', async () => {
  const { h } = await world();
  const s = await h.db.prepare("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH') ORDER BY key").all();
  assert.deepEqual(s.results.map(r => [r.key, r.value]), [['FILMS', '0'], ['OUR_CHURCH', '0']]);
  const f = await h.db.prepare("SELECT slug, ver, status, duration FROM films").all();
  assert.deepEqual(f.results.map(r => ({ ...r })), [{ slug: 'hekayet-ab', ver: 'v1', status: 'draft', duration: 3536 }]);
});

test('files: nothing while FILMS = 0 or the film is a draft; then the file, with MIME, immutable cache and CORS', async () => {
  let w = await world({ films: false, published: true });
  assert.equal((await w.h.call('/films/hekayet-ab/v1/master.m3u8')).status, 404, 'switch off');
  w = await world({ films: true, published: false });
  assert.equal((await w.h.call('/films/hekayet-ab/v1/master.m3u8')).status, 404, 'draft');
  w = await world({ films: true, published: true });
  const m = await w.h.call('/films/hekayet-ab/v1/master.m3u8');
  assert.equal(m.status, 200);
  assert.equal(m.headers.get('content-type'), 'application/vnd.apple.mpegurl');
  assert.match(m.headers.get('cache-control'), /immutable/);
  assert.equal(m.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal(m.headers.get('vary'), 'Origin');
  const noOrigin = await w.h.call('/films/hekayet-ab/v1/master.m3u8', { headers: { origin: '' } });
  assert.equal(noOrigin.headers.get('access-control-allow-origin'), null);
  assert.equal(noOrigin.headers.get('vary'), 'Origin', 'a no-Origin cache entry must not be reused for CORS');
  const s = await w.h.call('/films/hekayet-ab/v1/v720/seg_001.m4s');
  assert.equal(s.status, 200); assert.equal(s.bytes.length, 1000); assert.equal(s.headers.get('content-type'), 'video/iso.segment');
  assert.equal((await w.h.call('/films/hekayet-ab/v1/teaser-720.mp4')).headers.get('content-type'), 'video/mp4');
  // another version, an unknown type, a path trick, a missing file
  assert.equal((await w.h.call('/films/hekayet-ab/v2/master.m3u8')).status, 404);
  assert.equal((await w.h.call('/films/hekayet-ab/v1/secret.json')).status, 404);
  assert.equal((await w.h.call('/films/hekayet-ab/v1/..%2Fx/seg.m4s')).status, 404);
  assert.equal((await w.h.call('/films/hekayet-ab/v1/v720/seg_999.m4s')).status, 404);
});

test('state: the page and the home read both switches; the list is empty while FILMS = 0', async () => {
  let w = await world({ church: true, published: true });
  let r = await w.h.call('/v1/films/state');
  assert.equal(r.body.church, true); assert.equal(r.body.films, false); assert.deepEqual(r.body.list, []);
  w = await world({ films: true, published: true });
  r = await w.h.call('/v1/films/state');
  assert.equal(r.body.church, false); assert.equal(r.body.films, true);
  assert.deepEqual(r.body.list, [{ slug: 'hekayet-ab', ver: 'v1', title: 'حكاية أب', duration: 3536 }]);
  assert.match(r.headers.get('cache-control'), /max-age=60/);
});

test('state: the home «خبزنا اليومي» slide and card, only while BREAD_MODULE = 1; set from the bread settings', async () => {
  const w = await world();
  let r = await w.h.call('/v1/films/state');
  assert.equal(r.body.bread, null, 'section closed: nothing');
  await w.h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'BREAD_MODULE'").run();
  forgetFilmsState();
  r = await w.h.call('/v1/films/state');
  assert.deepEqual(r.body.bread, { slide: 'first', card: true }, 'the defaults');
  // any bread admin may place it (not a switch): the place, the card
  let s = await w.admin('POST', 'bread/settings', { slide: 'last', homeCard: false });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.settings ? s.body.settings.slide : s.body.slide, 'last');
  r = await w.h.call('/v1/films/state');
  assert.deepEqual(r.body.bread, { slide: 'last', card: false });
  assert.equal((await w.admin('POST', 'bread/settings', { slide: 'middle' })).body.code, 'invalid');
  assert.equal((await w.admin('POST', 'bread/settings', { homeCard: 'no' })).body.code, 'invalid');
  await w.admin('POST', 'bread/settings', { slide: 'off', homeCard: true });
  r = await w.h.call('/v1/films/state');
  assert.deepEqual(r.body.bread, { slide: 'off', card: true });
});

test('views: one a press, counted per Cairo day; refused while off', async () => {
  let w = await world({ films: false, published: true });
  assert.equal((await w.h.call('/v1/films/hekayet-ab/view', { method: 'POST', body: {} })).body.code, 'disabled');
  w = await world({ films: true, published: true });
  for (let i = 0; i < 3; i++) assert.equal((await w.h.call('/v1/films/hekayet-ab/view', { method: 'POST', body: {} })).status, 200);
  const r = await w.h.db.prepare('SELECT SUM(n) AS n FROM film_views').first();
  assert.equal(r.n, 3);
  const list = await w.primary('GET', 'films');
  assert.equal(list.body.films[0].today, 3);
});

test('admin: films.manage to list, upload and publish; publishing needs files; the upload refuses odd paths', async () => {
  const w = await world({ films: true });
  await w.h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'PERMS_ENFORCE'").run();
  assert.equal((await w.admin('GET', 'films')).status, 403, 'no grant');
  await w.h.db.prepare(`INSERT INTO admin_grants (email, perm, scope, granted_by, granted_at) VALUES ('${A}', 'films.manage', 'all', 't', 0)`).run();
  assert.equal((await w.admin('GET', 'films')).status, 200);
  // the migration's row has no uploads yet
  await w.h.db.prepare("UPDATE films SET files = 0").run();
  assert.equal((await w.admin('POST', 'films/hekayet-ab', { status: 'published' })).status, 400);
  const up = await w.admin('POST', 'films/hekayet-ab/file?p=v360/seg_000.m4s', new Uint8Array(64), { 'content-type': 'application/octet-stream' });
  assert.equal(up.status, 200); assert.equal(up.body.key, 'films/hekayet-ab/v1/v360/seg_000.m4s');
  assert.equal((await w.admin('POST', 'films/hekayet-ab/file?p=../x.m4s', new Uint8Array(4), { 'content-type': 'application/octet-stream' })).status, 400);
  assert.equal((await w.admin('POST', 'films/hekayet-ab/file?p=a/b/c.m4s', new Uint8Array(4), { 'content-type': 'application/octet-stream' })).status, 400);
  assert.equal((await w.admin('POST', 'films/hekayet-ab/file?p=x.exe', new Uint8Array(4), { 'content-type': 'application/octet-stream' })).status, 400);
  const files = await w.admin('GET', 'films/hekayet-ab/files');
  assert.ok(files.body.files.some(([k, n]) => k === 'v360/seg_000.m4s' && n === 64));
  const pub = await w.admin('POST', 'films/hekayet-ab', { status: 'published' });
  assert.equal(pub.status, 200); assert.equal(pub.body.films[0].status, 'published');
  assert.equal((await w.h.call('/films/hekayet-ab/v1/v360/seg_000.m4s')).status, 200, 'served at once after publishing');
  const act = await w.h.db.prepare("SELECT action FROM activity WHERE action LIKE 'films.%'").all();
  assert.deepEqual(act.results.map(r => r.action), ['films.publish']);
});

test('the switches FILMS / OUR_CHURCH are set in «خبزنا اليومي ← الإعدادات»', async () => {
  const w = await world();
  const r = await w.primary('POST', 'bread/settings', { films: true, church: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = await w.h.db.prepare("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH') ORDER BY key").all();
  assert.deepEqual(s.results.map(r => r.value), ['1', '1']);
});
