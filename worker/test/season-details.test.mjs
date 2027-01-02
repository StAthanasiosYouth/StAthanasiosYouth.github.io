// «تفاصيل الموسم» (points/season.js, owner 2027-01-02): what happened in a season, running or ended, from the ledger alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';

const P = 'p@example.com', A = 'a@example.com', DAY = 86400000;

async function world() {
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '' } });
  const run = (q, ...v) => h.db.prepare(q).bind(...v).run();
  await run(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'بيتر', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`);
  await run("UPDATE settings SET value = '1' WHERE key = 'PERMS_ENFORCE'");
  await run("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'");
  const get = async (id, email = P) => h.call('/v1/admin/points/seasons/' + id, { headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 'sub-' + email })) }, fetch: g.fetch });
  let n = 0;
  const member = (id, name, at, override = 'eligible') => run(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, eligibility_override)
    VALUES (?, ?, ?, ?, ?, 1, 'self', 'otp', ?, ?, '2003-03-12', 'active', 'h', 'e', 1, 1, 'self', 'self', ?, 1, ?)`, id, name, name, id + '@x.y', id + '@x.y', id, id, at, override);
  const move = (season, who, amount, kind, at, { ref = null, comp = null, actor = P } = {}) => run('INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, ref, comp_id, idem_key, actor, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', 'led-' + ++n, who, season, amount, kind, ref, comp, 'k' + n, actor, at);
  return { h, run, get, member, move };
}

test('a season: where the points came from, who has them, and the sums agree', async () => {
  const w = await world(), now = Date.now(), t = now - 10 * DAY, closed = now - 30 * DAY;
  await w.run("UPDATE seasons SET status = 'closed', closed_ms = ? WHERE id = 'sea-first'", closed);
  await w.run("INSERT INTO seasons (id, name, status, created_ms, updated_ms) VALUES ('sea-two', 'الموسم التاني', 'active', ?, ?), ('sea-next', 'اللي جاي', 'planned', 1, 1)", closed, closed);
  await w.member('p-aaaaaaaa', 'مريم', closed - DAY);
  await w.member('p-bbbbbbbb', 'كارين', t, 'guest');
  await w.member('p-cccccccc', 'توماس', t);
  await w.member('p-dddddddd', 'موقوف', t);
  await w.run("UPDATE participants SET status = 'blocked' WHERE id = 'p-dddddddd'");
  await w.move('sea-first', 'p-aaaaaaaa', 999, 'manual', closed - DAY);
  await w.run("INSERT INTO comp_versions (comp_id, version, slug, def, meta, synced_ms) VALUES ('c1', 'v1', 's', '{}', '{\"title\":\"مسابقة الميلاد\"}', 1)");
  await w.move('sea-two', 'p-aaaaaaaa', 100, 'earn', t, { ref: 'sub:1', comp: 'c1' });
  await w.move('sea-two', 'p-aaaaaaaa', -10, 'correction', t, { ref: 'sub:1', comp: 'c1' });
  await w.move('sea-two', 'p-aaaaaaaa', 20, 'manual', t + DAY, { ref: 'attendance:2026-12-27' });
  await w.move('sea-two', 'p-aaaaaaaa', -60, 'spend', t + DAY, { ref: 'red:r1', actor: 'account' });
  await w.move('sea-two', 'p-aaaaaaaa', -30, 'spend', t + DAY, { ref: 'red:r2', actor: 'account' });
  await w.move('sea-two', 'p-aaaaaaaa', 30, 'refund', t + DAY, { ref: 'ref:r2', actor: 'account' });
  await w.move('sea-two', 'p-bbbbbbbb', 50, 'manual', t);
  await w.move('sea-two', 'p-gonegone', 3, 'manual', t, { ref: 'game:gs-1' });
  await w.move('sea-two', 'p-bbbbbbbb', -5, 'manual', t);
  await w.move('sea-two', 'p-gonegone', 7, 'manual', t);
  await w.move('sea-two', 'p-bbbbbbbb', -15, 'transfer', t, { ref: 'p-aaaaaaaa' });
  await w.move('sea-two', 'p-aaaaaaaa', 15, 'transfer', t, { ref: 'p-bbbbbbbb' });
  for (const [id, status, cost] of [['r1', 'fulfilled', 60], ['r2', 'cancelled', 30]]) await w.run("INSERT INTO redemptions (id, item_id, item_name, participant_id, season_id, cost, status, request_key, created_ms, updated_ms) VALUES (?, 'i1', 'كوباية', 'p-aaaaaaaa', 'sea-two', ?, ?, ?, 1, 1)", id, cost, status, id);
  for (const [id, day, who, at] of [['att-0', '2026-01-04', 'p-aaaaaaaa', closed - DAY], ['att-1', '2026-12-27', 'p-aaaaaaaa', t], ['att-2', '2026-12-27', 'p-bbbbbbbb', t]]) await w.run("INSERT INTO attendance (id, day, participant_id, via, scanned_ms, received_ms) VALUES (?, ?, ?, 'scan', ?, ?)", id, day, who, at, at);

  await w.run("INSERT INTO game_sessions (id, code, game_id, snapshot_id, kind, title, host_id, settings, status, created_ms) VALUES ('gs-1', '123456', 'gam-1', 's', 'quiz', 'تحدي الأسئلة', 'hst-1', '{}', 'ended', 1)");

  const r = await w.get('sea-two');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body, s = d.totals;
  assert.deepEqual(d.sources, { comp: 100, attendance: 20, game: 3, admin: 57 });
  assert.deepEqual([s.given, s.taken, s.spent, s.left], [180, 15, 60, 105]);
  assert.equal(s.given - s.taken - s.spent, s.left);
  assert.deepEqual([s.people, s.holders, s.top, s.average, s.frozen, s.frozenPeople, s.joined], [3, 3, 65, 35, 30, 1, 3]);
  assert.deepEqual(d.people.map(p => [p.name, p.given, p.spent, p.final]), [['مريم', 120, 60, 65], ['كارين', 50, 0, 30], ['', 10, 0, 10]], 'best first; an account that is gone keeps its row, with no name');
  assert.deepEqual(d.people.map(p => [p.got, p.state, p.isNew]), [
    [{ comp: 100, attendance: 20, game: 0, admin: 0 }, 'eligible', false], [{ comp: 0, attendance: 0, game: 0, admin: 50 }, 'guest', true], [{ comp: 0, attendance: 0, game: 3, admin: 7 }, 'gone', false]]);
  assert.deepEqual(d.none.map(p => [p.name, p.state, p.isNew]), [['توماس', 'eligible', true]], 'who took nothing yet; a blocked account is not waiting');
  assert.deepEqual(d.comps.map(c => [c.title, c.points, c.people]), [['مسابقة الميلاد', 90, 1]]);
  assert.deepEqual([d.prizes[0].name, d.prizes[0].orders, d.prizes[0].done, d.prizes[0].cancelled, d.prizes[0].points], ['كوباية', 1, 1, 1, 60]);
  assert.deepEqual(d.admins.map(a => [a.name, a.given, a.taken, a.people]), [['بيتر', 57, 5, 2]], 'attendance and games are not an admin\'s gift');
  assert.deepEqual(d.days.map(x => [x.given, x.spent]), [[160, 0], [20, 60]]);
  assert.deepEqual([d.attendance.days, d.attendance.total, d.attendance.best.n], [1, 2, 2], 'only what fell inside this season');
  assert.deepEqual(d.games.map(g => [g.title, g.points, g.people]), [['تحدي الأسئلة', 3, 1]]);
  assert.ok(!JSON.stringify(d).includes('@'), 'no addresses');

  const part = async name => (await w.get('sea-two/part/' + name)).body;
  const att = await part('attendance');
  assert.deepEqual(att.groups.map(g => g.id), ['2026-12-27'], 'the season before\'s day is not here');
  assert.deepEqual(att.rows.map(x => [x.name, x.points]).sort(), [['كارين', 0], ['مريم', 20]], 'who came, and what the day gave each');
  assert.deepEqual((await part('comps')).rows.map(x => [x.name, x.g, x.points]), [['مريم', 'c1', 90]]);
  assert.equal((await part('comps')).groups[0].title, 'مسابقة الميلاد');
  assert.deepEqual((await part('prizes')).rows.map(x => [x.name, x.order, x.points]).sort(), [['مريم', 'cancelled', 30], ['مريم', 'fulfilled', 60]]);
  const games = await part('games');
  assert.deepEqual([games.groups[0].title, games.rows[0].name, games.rows[0].id, games.rows[0].points], ['تحدي الأسئلة', '', '', 3]);
  assert.ok(!JSON.stringify([att, games]).includes('@'), 'no addresses');
  assert.equal((await w.get('sea-two/part/else')).status, 404);
  assert.equal((await w.get('sea-two/part/constructor')).status, 404);
  assert.equal((await w.get('sea-two/part/prizes', A)).status, 403);
});

test('a closed season keeps its own; a planned one is empty; rights and unknown ids', async () => {
  const w = await world(), now = Date.now();
  await w.member('p-aaaaaaaa', 'مريم', now - 9 * DAY);
  await w.move('sea-first', 'p-aaaaaaaa', 40, 'manual', now - 9 * DAY);
  await w.run("UPDATE seasons SET status = 'closed', closed_ms = ? WHERE id = 'sea-first'", now - 5 * DAY);
  await w.run("INSERT INTO seasons (id, name, status, created_ms, updated_ms) VALUES ('sea-next', 'اللي جاي', 'planned', 1, 1)");
  const first = (await w.get('sea-first')).body;
  assert.deepEqual([first.totals.left, first.totals.joined, first.people.length], [40, 1, 1]);
  assert.deepEqual(first.none, [], 'an ended season waits for nobody');
  assert.ok(first.ran.from && first.ran.to);
  const next = (await w.get('sea-next')).body;
  assert.deepEqual([next.totals.given, next.totals.joined, next.attendance.days, next.ran.from], [0, 0, 0, '']);
  assert.equal((await w.get('sea-nothing')).status, 404);
  assert.equal((await w.get('sea-first', A)).status, 403);
});
