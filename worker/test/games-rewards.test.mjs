// The people of a finished game and their points (src/games/rewards.js): who is known and how, and that only an admin gives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { createRoom, join, joinTeam, act, view } from '../src/games/engine.js';
import quiz from '../src/games/kinds/quiz.js';

const Q = { rounds: [{ text: 'س', choices: ['أ', 'ب'], right: 0 }] }, HOST = { role: 'host' };
const run = (r, me, a, now = 2000) => act(r, quiz, Q, me, a, now, () => .5);
const fresh = mode => createRoom({ id: 'ses-aa', code: '123456', kind: 'quiz', title: 'ليلة', settings: { mode, phone: 'signs' }, hostId: 'h', now: 1000 });

test('an account is in one seat, and no screen or phone is told whose it is', () => {
  const r = fresh('team');
  join(r, quiz, { name: 'القديسين', person: 'p-aaaaaaaa' }, 'h1', 1000);
  join(r, quiz, { name: 'الشهداء' }, 'h2', 1000);
  joinTeam(r, { team: 'p2', person: 'p-aaaaaaaa' });
  joinTeam(r, { team: 'p1', person: 'p-bbbbbbbb' });
  joinTeam(r, { team: 'p1', person: 'p-bbbbbbbb' });
  assert.deepEqual(r.seats.map(s => s.people), [['p-bbbbbbbb'], ['p-aaaaaaaa']]);
  for (const me of [HOST, { role: 'display' }, { role: 'player', seat: 'p1' }]) assert.doesNotMatch(JSON.stringify(view(r, quiz, Q, me, { now: 1000 })), /p-[ab]{8}/, me.role);
  assert.equal(view(r, quiz, Q, { role: 'player', seat: 'p1' }, { now: 1000 }).me.with, 1);
  assert.throws(() => joinTeam(r, { team: 'p9', person: 'p-aaaaaaaa' }), { code: 'not_found' });
  assert.throws(() => joinTeam(fresh('solo'), { team: 'p1', person: 'p-aaaaaaaa' }), { code: 'not_found' });
  run(r, HOST, { type: 'sound', on: false });
  assert.deepEqual([HOST, { role: 'display' }, { role: 'player', seat: 'p1' }].map(me => view(r, quiz, Q, me, { now: 1000 }).sound), [false, false, undefined]);
  assert.throws(() => run(r, { role: 'player', seat: 'p1' }, { type: 'sound', on: true }), { code: 'denied' });
  run(r, HOST, { type: 'end' });
  assert.throws(() => joinTeam(r, { team: 'p1', person: 'p-aaaaaaaa' }), { code: 'closed' });
});

async function world() {
  const g = await fakeGoogle(), h = harness({ env: { PW_PEPPER: 'pepper' } }), db = h.db.raw;
  h.env.GAMES = {};
  db.exec("INSERT INTO settings (key, value, updated_at) VALUES ('GAMES_MODULE', '1', 0) ON CONFLICT (key) DO UPDATE SET value = '1'");
  db.exec("INSERT INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0) ON CONFLICT (key) DO UPDATE SET value = 'on'");
  db.exec("INSERT INTO admins (email, name, role, active, created_at) VALUES ('admin@example.com', 'Admin', 'primary', 1, 0)");
  if (!db.prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) db.exec("INSERT INTO seasons (id, name, status, created_ms, updated_ms) VALUES ('sea-one', 'موسم', 'active', 0, 0)");
  const year = new Date().getUTCFullYear();
  for (const [id, name, age, servant] of [['p-aaaaaaaa', 'مينا جرجس عبده', 20, 0], ['p-bbbbbbbb', 'بولا عماد', 21, 0], ['p-cccccccc', 'رفعت سمير', 22, 0], ['p-dddddddd', 'أبونا خادم', 30, 1], ['p-eeeeeeee', 'طفل صغير', 7, 0]])
    db.prepare("INSERT INTO participants (id, name, name_norm, email, email_canon, email_source, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, is_servant) VALUES (?, ?, ?, ?, ?, 'registration', '01000000000', ?, ?, 'active', 'x', 'x', 1, 0, 'x', 'self', 0, 0, ?)").run(id, name, name, id + '@example.com', id + '@example.com', '01' + id, (year - age) + '-01-01', servant);
  const auth = { authorization: 'Bearer ' + await g.sign(g.claims()) };
  return { h, db, admin: (path, body) => h.call('/v1/admin/games' + path, { method: body ? 'POST' : 'GET', body, headers: auth, fetch: g.fetch }) };
}
const places = [{ id: 'p1', name: 'القديسين', members: [], place: 1, score: 900, rights: 3 }, { id: 'p2', name: 'الشهداء', members: ['رفعت'], place: 2, score: 400, rights: 1 }];
const ses = (w, id, mode, seats, status = 'ended') => w.db.prepare("INSERT INTO game_sessions (id, code, game_id, snapshot_id, kind, title, host_id, settings, status, created_ms, ended_ms, players, result) VALUES (?, '111111', 'gam-1', 'snp', 'quiz', 'ليلة', 'hst-1', ?, ?, ?, ?, 2, ?)").run(id, JSON.stringify({ mode }), status, Date.now(), Date.now(), seats && JSON.stringify({ rounds: 4, places: seats }));
const balance = (w, id) => w.db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM points_ledger WHERE participant_id = ?').get(id).n;

test('teams: the admin puts who was there, gives once, and nobody is paid twice, moved after it, or paid when they may not be', async () => {
  const w = await world();
  ses(w, 'ses-t', 'team', places);
  w.db.prepare("INSERT INTO game_people (session_id, participant_id, seat, via, at_ms) VALUES ('ses-t', 'p-aaaaaaaa', 'p1', 'phone', 1)").run();
  let r = (await w.admin('/sessions/ses-t')).body;
  assert.deepEqual(r.seats.map(s => [s.name, s.place, s.people.map(p => p.name)]), [['القديسين', 1, ['مينا جرجس عبده']], ['الشهداء', 2, []]]);
  assert.deepEqual(r.seats[1].maybe.map(m => [m.typed, m.people.map(p => p.id)]), [['رفعت', ['p-cccccccc']]], 'a typed name points to an account, and joins nobody by itself');
  assert.equal(balance(w, 'p-aaaaaaaa'), 0, 'playing and winning give nothing');
  r = (await w.admin('/sessions/ses-t/people', { seat: 'p1', personIds: ['p-bbbbbbbb', 'p-dddddddd', 'p-eeeeeeee', 'p-cccccccc'] })).body;
  assert.equal(r.seats[0].people.length, 5);
  r = (await w.admin('/sessions/ses-t/people', { seat: 'p2', personIds: ['p-cccccccc'] })).body;
  assert.deepEqual(r.seats.map(s => s.people.length), [4, 1], 'moved, not in two teams');
  const items = ['p-aaaaaaaa', 'p-bbbbbbbb', 'p-dddddddd', 'p-eeeeeeee'].map(personId => ({ personId, amount: 20 }));
  assert.deepEqual([(await w.admin('/sessions/ses-t/points', { items })).body.given, (await w.admin('/sessions/ses-t/points', { items })).body.given], [2, 0]);
  assert.deepEqual(['p-aaaaaaaa', 'p-bbbbbbbb', 'p-cccccccc', 'p-dddddddd', 'p-eeeeeeee'].map(id => balance(w, id)), [20, 20, 0, 0, 0]);
  assert.equal((await w.admin('/sessions/ses-t/people', { seat: null, personIds: ['p-aaaaaaaa'] })).body.code, 'not_allowed', 'who was given stays where they were');
  assert.equal((await w.admin('/sessions/ses-t/points', { items: [{ personId: 'p-aaaaaaaa', amount: 1001 }] })).body.code, 'invalid');
  assert.equal((await w.admin('')).body.sessions[0].given, 2);
  const row = w.db.prepare("SELECT * FROM points_ledger WHERE participant_id = 'p-aaaaaaaa'").get();
  assert.deepEqual([row.ref, row.kind, row.note_public, row.actor], ['game:ses-t', 'manual', 1, 'admin@example.com']);
});

test('solo: one account to a player, another takes its place; an open session and one that never began have no result to pay', async () => {
  const w = await world();
  ses(w, 'ses-s', 'solo', [{ ...places[0], name: 'مينا' }]);
  let r = (await w.admin('/sessions/ses-s')).body;
  assert.equal(r.seats[0].maybe[0].people[0].id, 'p-aaaaaaaa');
  await w.admin('/sessions/ses-s/people', { seat: 'p1', personIds: ['p-bbbbbbbb'] });
  r = (await w.admin('/sessions/ses-s/people', { seat: 'p1', personIds: ['p-aaaaaaaa'] })).body;
  assert.deepEqual(r.seats[0].people.map(p => [p.id, p.phone]), [['p-aaaaaaaa', '01000000000']]);
  assert.equal((await w.admin('/sessions/ses-s/people', { seat: 'p1', personIds: ['p-aaaaaaaa', 'p-bbbbbbbb'] })).body.code, 'invalid');
  w.db.exec("UPDATE game_sessions SET result = NULL");
  assert.equal((await w.admin('/sessions/ses-s')).body.code, 'not_allowed');
  assert.equal((await w.admin('/sessions/nope')).body.code, 'not_found');
});
