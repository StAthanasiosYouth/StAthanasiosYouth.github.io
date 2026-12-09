// Stage 03 — the admin's tutorial videos (src/tutorials/): the list follows the admin's permissions (on the server),
// the files only through a valid, unexpired signed link, Range, noindex, private cache. Real SQLite, real migrations.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle, fakeR2 } from './helpers.mjs';
import { useCatalog } from '../src/tutorials/tutorials.js';

const P = 'p@example.com';
const A = 'a@example.com';
const CAT = {
  v: 1,
  cats: [{ key: 'start', title: 'البداية' }, { key: 'content', title: 'المحتوى' }, { key: 'bookings', title: 'الحجوزات' }],
  items: [
    { id: 'welcome', cat: 'start', title: 'مرحبًا', perm: [], welcome: true, files: { d: { ver: 'a1', duration: 60, bytes: 2000 }, m: { ver: 'b1', duration: 60, bytes: 1500 } } },
    { id: 'meeting-topic', cat: 'content', title: 'موضوع', perm: ['content.edit'], files: { d: { ver: 'a2', duration: 70, bytes: 3000 } } },
    { id: 'booking-review', cat: 'bookings', title: 'حجز', perm: ['bookings.approve', 'bookings.manage'], files: { d: { ver: 'a3', duration: 50, bytes: 1000 }, m: { ver: 'b3', duration: 50, bytes: 900 } } }
  ]
};
after(() => useCatalog());

async function world({ enforce = true, grants = [] } = {}) {
  useCatalog(CAT);
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', TUTORIALS: fakeR2(), LOG_SALT: 'salt-1' } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`).run();
  await h.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('PERMS_ENFORCE', ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(enforce ? '1' : '0').run();
  for (const [perm, scope] of grants) await h.db.prepare('INSERT INTO admin_grants (email, perm, scope, granted_by, granted_at) VALUES (?, ?, ?, ?, 0)').bind(A, perm, scope, P).run();
  const film = new Uint8Array(4000).map((_, i) => i % 251);
  await h.env.TUTORIALS.put('tutorials/welcome/d/a1/film.mp4', film);
  await h.env.TUTORIALS.put('tutorials/welcome/d/a1/poster.webp', new Uint8Array(120));
  await h.env.TUTORIALS.put('tutorials/booking-review/m/b3/film.mp4', new Uint8Array(900));
  const as = email => async path => h.call('/v1/admin/' + path, { headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 's-' + email })) }, fetch: g.fetch });
  return { h, primary: as(P), admin: as(A), film };
}
const path = url => new URL(url).pathname;

test('the list: the Primary Admin sees every film; an admin only the films its permissions allow', async () => {
  const w = await world({ grants: [['content.edit', 'all'], ['bookings.approve', 'own']] });
  const p = await w.primary('tutorials');
  assert.equal(p.status, 200);
  assert.deepEqual(p.body.items.map(t => t.id), ['welcome', 'meeting-topic', 'booking-review']);
  assert.deepEqual(p.body.cats.map(c => c.key), ['start', 'content', 'bookings']);
  assert.match(p.headers.get('cache-control'), /no-store/);
  const a = await w.admin('tutorials');
  assert.deepEqual(a.body.items.map(t => t.id), ['welcome', 'meeting-topic', 'booking-review'], "an 'own' grant is enough to learn the screen");
  const only = await world({ grants: [] });
  const b = await only.admin('tutorials');
  assert.deepEqual(b.body.items.map(t => t.id), ['welcome'], 'no grants: the welcome film only');
  assert.deepEqual(b.body.cats.map(c => c.key), ['start'], 'a category with nothing to show is left out');
  assert.equal(b.body.items[0].welcome, true);
  assert.equal(b.body.items[0].files.d.w, 1920);
  assert.equal(b.body.items[0].files.m.h, 1920);
  // only the versions that exist
  assert.deepEqual(Object.keys(p.body.items[1].files), ['d']);
});

test('files: the signed link plays (Range, noindex, private cache); a wrong or expired link, another film, another file → 404', async () => {
  const w = await world({ grants: [] });
  const list = (await w.admin('tutorials')).body;
  const d = list.items[0].files.d;
  const f = await w.h.call(path(d.src));
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'video/mp4');
  assert.match(f.headers.get('x-robots-tag'), /noindex/);
  assert.match(f.headers.get('cache-control'), /^private, max-age=\d+$/);
  assert.equal(f.bytes.length, 4000);
  const r = await w.h.call(path(d.src), { headers: { range: 'bytes=100-199' } });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 100-199/4000');
  assert.deepEqual([...r.bytes], [...w.film.slice(100, 200)]);
  assert.equal((await w.h.call(path(d.poster))).headers.get('content-type'), 'image/webp');
  // tampering
  const parts = path(d.src).split('/');   // ['', 'tut', id, dev, exp, sig, file]
  const bad = [...parts]; bad[5] = bad[5].replace(/^./, c => (c === '0' ? '1' : '0'));
  assert.equal((await w.h.call(bad.join('/'))).status, 404, 'signature');
  const other = [...parts]; other[2] = 'booking-review';
  assert.equal((await w.h.call(other.join('/'))).status, 404, "the welcome film's link does not open another film");
  const dev = [...parts]; dev[3] = 'm';
  assert.equal((await w.h.call(dev.join('/'))).status, 404, 'nor the other version');
  const later = [...parts]; later[4] = String(Number(parts[4]) + 3600);
  assert.equal((await w.h.call(later.join('/'))).status, 404, 'the time is signed');
  const file = [...parts]; file[6] = 'take.json';
  assert.equal((await w.h.call(file.join('/'))).status, 404, 'only the film and its poster');
  const old = [...parts]; old[4] = '1700000000';
  assert.equal((await w.h.call(old.join('/'))).status, 404, 'expired');
  // a film the admin may not watch: no link was given, and a link made with another salt does not work
  const w2 = await world({ grants: [] });
  w2.h.env.LOG_SALT = 'other';
  assert.equal((await w2.h.call(path(d.src))).status, 404);
});

test('the route is open to every admin and needs a signed-in admin', async () => {
  const w = await world({ grants: [] });
  assert.equal((await w.h.call('/v1/admin/tutorials')).status, 401);
});
