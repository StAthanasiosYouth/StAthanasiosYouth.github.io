// Phase 10 step 1 (docs/PHASE10-PLAN.md): the games' engine, the room and the routes. The room is the real class over a
// small stand-in for a Durable Object's storage and sockets; scripts/games-check.mjs runs the same on the real runtime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle, fakeR2, webpBytes, ORIGIN } from './helpers.mjs';
import quiz from '../src/games/kinds/quiz.js';
import { sweepPics } from '../src/games/pics.js';
import { GameRoom } from '../src/games/room.js';
import { createRoom, addToken, who, join, due, act, view, nextWake, IDLE_END_MS, PURGE_MS, MAX_SEATS } from '../src/games/engine.js';
import trial from '../src/games/kinds/trial.js';
import { sha256 } from '../src/lib/hash.js';
import { digits } from '../src/games/access.js';

const CONTENT = { seconds: 20, rounds: [{ text: 'أول شهيد؟', choices: ['استفانوس', 'يعقوب', 'بولس'], right: 0 }, { text: 'كام إنجيل؟', choices: ['٣', '٤'], right: 1 }] };
const HOST = { role: 'host' }, SCREEN = { role: 'display' }, P = n => ({ role: 'player', seat: 'p' + n });
const code = c => e => e.code === c;

function room(mode = 'solo', names = ['مينا', 'مريم', 'كيرلس']) {
  const r = createRoom({ id: 'ses-1', code: '123456', kind: 'trial', title: 'تجربة', settings: { mode }, hostId: 'hst-1', now: 1000 });
  names.forEach((name, i) => join(r, trial, { name, members: ['عضو أول'] }, 'hash' + (i + 1), 1000));
  return r;
}
const go = (r, me, a, now = 2000) => act(r, trial, CONTENT, me, a, now, () => 0.5);
const see = (r, me, now = 2000) => view(r, trial, CONTENT, me, { now });

// ---------- the engine ----------

test('roles: only the host runs the game; a player and the screen are refused every host action', () => {
  const r = room();
  for (const type of ['start', 'end', 'pause', 'resume', 'extend', 'remove', 'reveal', 'next']) {
    const before = JSON.stringify(r);
    for (const me of [P(1), SCREEN]) assert.throws(() => go(r, me, { type, seat: 'p2', seconds: 10 }), e => ['denied', 'not_allowed'].includes(e.code), type);
    assert.equal(JSON.stringify(r), before, type + ' changed nothing');
  }
  assert.throws(() => go(r, null, { type: 'start' }), code('session'));
  go(r, HOST, { type: 'start' });
  for (const type of ['reveal', 'next', 'end', 'pause', 'constructor', '__proto__']) assert.throws(() => go(r, P(1), { type }), e => ['denied', 'not_allowed'].includes(e.code), type);
  assert.throws(() => go(r, SCREEN, { type: 'pick', choice: 0 }), code('denied'));
  assert.throws(() => go(r, HOST, { type: 'pick', choice: 0 }), code('denied'));
});

test('secrets: the right answer and who chose what reach only the host until the reveal', () => {
  const r = room();
  go(r, HOST, { type: 'start' });
  go(r, P(1), { type: 'pick', choice: 2 });
  for (const me of [P(1), P(2), SCREEN]) {
    const g = see(r, me).game;
    for (const k of ['right', 'counts', 'picks', 'wins']) assert.ok(!(k in g), me.role + ' sees ' + k);
  }
  assert.equal(see(r, P(1)).game.mine, 2);
  assert.equal(see(r, P(2)).game.mine, null, 'nobody else\'s choice');
  assert.deepEqual(see(r, HOST).game.picks, { p1: 2 });
  assert.ok(!('seats' in see(r, P(1))), 'a player gets no list of the others');
  assert.deepEqual(see(r, SCREEN).seats[0], { n: 1, name: 'مينا' }, 'the screen: names and ship numbers only');
  assert.doesNotMatch(JSON.stringify([see(r, HOST), see(r, SCREEN), see(r, P(1))]), /hash\d/, 'no token hash in any view');
  go(r, HOST, { type: 'reveal' });
  assert.equal(see(r, SCREEN).game.right, 0);
  assert.ok(!('picks' in see(r, SCREEN).game), 'the screen never sees who chose what');
});

test('time: the server decides; late answers are refused, pause keeps what was left, extend adds', () => {
  const r = room();
  go(r, HOST, { type: 'start' }, 10_000);
  assert.equal(r.timer.endsMs, 30_000);
  go(r, HOST, { type: 'pause' }, 15_000);
  assert.throws(() => go(r, P(1), { type: 'pick', choice: 0 }, 16_000), code('not_allowed'));
  assert.equal(due(r, trial, CONTENT, 99_000, () => 0), false, 'a paused timer never rings');
  assert.deepEqual([see(r, P(1)).timer.leftMs, see(r, P(1)).timer.endsMs], [15_000, 0]);
  go(r, HOST, { type: 'resume' }, 100_000);
  assert.equal(r.timer.endsMs, 115_000);
  go(r, HOST, { type: 'extend', seconds: 10 }, 100_000);
  assert.equal(nextWake(r), 125_000);
  assert.equal(due(r, trial, CONTENT, 124_999, () => 0), false);
  assert.equal(due(r, trial, CONTENT, 125_000, () => 0), true);
  assert.throws(() => go(r, P(1), { type: 'pick', choice: 0 }, 125_001), code('not_allowed'));
});

test('a whole game: everyone answered → revealed at once; the last round ends it; the result has names, not tokens', () => {
  const r = room();
  go(r, HOST, { type: 'start' });
  [0, 1, 0].forEach((choice, i) => go(r, P(i + 1), { type: 'pick', choice }));
  assert.equal(r.mod.step, 'shown');
  assert.throws(() => go(r, P(1), { type: 'pick', choice: 0 }), code('not_allowed'));
  go(r, HOST, { type: 'next' });
  go(r, P(1), { type: 'pick', choice: 1 });
  assert.throws(() => go(r, P(1), { type: 'pick', choice: 0 }), code('not_allowed'), 'one answer each');
  go(r, HOST, { type: 'reveal' });
  go(r, HOST, { type: 'next' });
  assert.equal(r.phase, 'ended');
  assert.deepEqual(r.result.places.map(p => [p.name, p.wins]), [['مينا', 2], ['كيرلس', 1], ['مريم', 0]]);
  assert.equal(nextWake(r), 2000 + PURGE_MS);
});

test('joining: names are cleaned and unique as they read; teams bring members; full and ended are refused', () => {
  const r = room();
  const add = (b, h = 'x') => join(r, trial, b, h, 1000);
  assert.throws(() => add({ name: ' مـينا ' }), code('conflict'), 'tatweel and spaces make no new name');
  for (const name of ['', 'م', 'ا'.repeat(25), '!!', null]) assert.throws(() => add({ name }), code('invalid'), String(name));
  const t = room('team', ['النسور']);
  assert.deepEqual(join(t, trial, { name: 'الصقور' }, 'y', 1000).members, [], 'a team need not write who is in it');
  assert.deepEqual(join(t, trial, { name: 'الأسود', members: ['مارك', '', 'x', 'جون'] }, 'x', 1000).members, ['مارك', 'جون']);
  const full = room('solo', []);
  for (let i = 0; i < MAX_SEATS; i++) join(full, trial, { name: 'لاعب ' + i }, 'f' + i, 1000);
  assert.throws(() => join(full, trial, { name: 'زيادة' }, 'z', 1000), code('full'));
  go(r, HOST, { type: 'end' });
  assert.throws(() => add({ name: 'متأخر' }), code('closed'));
});

test('tokens: a removed player is out; the oldest console goes when there are too many; an idle room ends', () => {
  const r = room();
  assert.deepEqual(who(r, 'hash2'), { role: 'player', seat: 'p2' });
  go(r, HOST, { type: 'remove', seat: 'p2' });
  assert.equal(who(r, 'hash2'), null);
  assert.equal(who(r, 'toString'), null);
  ['a', 'b', 'c', 'd'].forEach((h, i) => addToken(r, 'host', h, i));
  assert.deepEqual(['a', 'b', 'c', 'd'].map(h => !!who(r, h)), [false, true, true, true]);
  assert.equal(due(r, trial, CONTENT, r.touchedMs + IDLE_END_MS, () => 0), true);
  assert.equal(r.phase, 'ended');
});

test('codes: six digits, never a leading zero', () => {
  for (let i = 0; i < 500; i++) assert.match(digits(6), /^[1-9]\d{5}$/);
});

// ---------- the room over stand-in sockets ----------

class Socket {
  constructor() { this.readyState = 1; this.got = []; this.at = null; this.closed = null; }
  serializeAttachment(v) { this.at = structuredClone(v); }
  deserializeAttachment() { return structuredClone(this.at); }
  send(t) { if (this.readyState !== 1) throw new Error('closed'); this.got.push(JSON.parse(t)); }
  close(c) { this.readyState = 3; this.closed = c; }
  get last() { return this.got.filter(m => m.t === 'state').at(-1)?.v; }
}

/* env.GAMES: the real GameRoom per name, as the runtime would make it. wake(): it slept and lost its memory. */
function rooms(env) {
  const all = new Map();
  const make = name => {
    const data = new Map(), sockets = [];
    const o = {
      data, sockets, alarm: 0,
      state: {
        storage: {
          async get(keys) { return new Map(keys.filter(k => data.has(k)).map(k => [k, structuredClone(data.get(k))])); },
          async put(k, v) { data.set(k, structuredClone(v)); },
          async setAlarm(at) { o.alarm = at; },
          async deleteAll() { data.clear(); o.alarm = 0; }
        },
        getWebSockets: () => sockets.filter(s => s.readyState === 1),
        acceptWebSocket: s => sockets.push(s)
      },
      wake() { o.it = new GameRoom(o.state, env); },
      async connect(token) {
        const s = new Socket();
        sockets.push(s);
        await o.say(s, { t: 'hello', token });
        return s;
      },
      say: (s, m) => o.it.webSocketMessage(s, typeof m === 'string' ? m : JSON.stringify(m)),
      act: (s, a, n = 1) => o.say(s, { t: 'act', n, a })
    };
    o.wake();
    return o;
  };
  const of = name => { if (!all.has(name)) all.set(name, make(name)); return all.get(name); };
  env.GAMES = { idFromName: n => n, get: n => ({ fetch: (u, init) => of(n).it.fetch(u instanceof Request ? u : new Request(u, init)) }) };
  return of;
}

async function world({ on = true } = {}) {
  const g = await fakeGoogle();
  const h = harness({ env: { PW_PEPPER: 'pepper' } });
  const of = rooms(h.env);
  if (on) h.db.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('GAMES_MODULE', '1', 0)");
  h.db.raw.exec("INSERT INTO admins (email, name, role, active, created_at) VALUES ('admin@example.com', 'Admin', 'primary', 1, 0)");
  const auth = { authorization: 'Bearer ' + await g.sign(g.claims()) };
  const admin = (path, body) => h.call('/v1/admin/games' + path, { method: body ? 'POST' : 'GET', body, headers: auth, fetch: g.fetch });
  const host = (token, path, body) => h.call('/v1/games/host' + path, { method: body ? 'POST' : 'GET', body, headers: token ? { authorization: 'Bearer ' + token } : {} });
  return { h, of, admin, host, auth, fetch: g.fetch, play: (path, body) => h.call('/v1/games' + path, { method: body ? 'POST' : 'GET', body }) };
}

async function ready(w) {
  let r = await w.admin('', { kind: 'trial', title: 'تجربة الأساس' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await w.admin('/' + r.body.game.id, { rev: 1, title: 'تجربة الأساس', draft: CONTENT });
  const game = (await w.admin('/' + r.body.game.id + '/publish', { rev: r.body.game.rev })).body.game;
  const made = (await w.admin('/hosts', { username: 'Mina.Host', name: 'مينا الخادم' })).body;
  const token = (await w.host('', '/signin', { username: 'mina.host', password: made.password.toLowerCase() })).body.token;
  return { game, made, token };
}

async function session(w, r, mode = 'solo') {
  const s = (await w.host(r.token, '/sessions', { gameId: r.game.id, mode })).body.session;
  const room = w.of(s.id);
  const console_ = await room.connect((await w.host(r.token, `/sessions/${s.id}/ticket`, { role: 'host' })).body.token);
  return { ...s, room, console: console_, async player(name) { const j = await w.play('/join', { code: s.code, name }); return { token: j.body.token, ws: await room.connect(j.body.token) }; } };
}

test('closed by default: without GAMES_MODULE every route of the games refuses', async () => {
  const w = await world({ on: false });
  for (const r of [await w.play('/peek?code=123456'), await w.play('/join', { code: '123456', name: 'مينا' }), await w.play('/screen', { code: '123456', pin: '1' }), await w.host('', '/signin', { username: 'a', password: 'b' }), await w.host('x', '/library'), await w.admin(''), await w.admin('', { kind: 'trial', title: 'لعبة' })]) {
    assert.deepEqual([r.status, r.body.code], [403, 'disabled']);
  }
});

test('open for the admin alone: the section works and says so, and nobody plays, hosts or opens a screen', async () => {
  const w = await world({ on: false });
  w.h.db.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('GAMES_MODULE', 'admin', 0)");
  const r = await w.admin('');
  assert.deepEqual([r.status, r.body.open], [200, false]);
  const me = await w.h.call('/v1/admin/me', { headers: w.auth, fetch: w.fetch });
  assert.equal(me.body.modules.games, true);
  const made = (await w.admin('', { kind: 'trial', title: 'تجربة' })).body.game;
  assert.equal((await w.admin('/' + made.id, { rev: 1, title: 'تجربة', draft: CONTENT })).status, 200);
  const shut = [await w.play('/peek?code=123456'), await w.play('/join', { code: '123456', name: 'مينا' }), await w.play('/with', { code: '123456', team: 'p1' }), await w.play('/screen', { code: '123456', pin: '1' }), await w.h.call('/v1/games/ws?code=123456', { headers: { upgrade: 'websocket', origin: ORIGIN } }), await w.host('', '/signin', { username: 'a', password: 'b' }), await w.host('x', '/me'), await w.host('x', '/library'), await w.host('x', '/sessions', { gameId: made.id, mode: 'solo' })];
  for (const s of shut) assert.deepEqual([s.status, s.body.code], [403, 'disabled']);
});

test('the library: a save on an old copy is refused, a faulty game is not published, the test game is not offered in production', async () => {
  const w = await world();
  const { id } = (await w.admin('', { kind: 'trial', title: 'تجربة' })).body.game;
  assert.equal((await w.admin(`/${id}/publish`, { rev: 1 })).body.code, 'invalid');
  assert.equal((await w.admin('/' + id, { rev: 1, title: 'تجربة', draft: CONTENT })).body.game.rev, 2);
  assert.equal((await w.admin('/' + id, { rev: 1, title: 'قديمة', draft: {} })).body.code, 'stale');
  assert.equal((await w.admin(`/${id}/publish`, { rev: 1 })).body.code, 'stale');
  let g = (await w.admin(`/${id}/publish`, { rev: 2 })).body.game;
  assert.deepEqual([g.published, g.changed], [true, false]);
  g = (await w.admin('/' + id, { rev: 2, title: 'تجربة ٢', draft: CONTENT })).body.game;
  w.h.env.ENVIRONMENT = 'production';
  assert.deepEqual((await w.admin('')).body.kinds.map(k => k.kind).includes('trial'), false);
  assert.equal((await w.admin('', { kind: 'trial', title: 'تجربة' })).body.code, 'invalid');
});

test('hosts: the password is shown once and kept as a hash; five wrong tries lock; stop, expiry and reset end every sign-in', async () => {
  const w = await world();
  const r = await ready(w);
  const row = () => w.h.db.raw.prepare('SELECT * FROM game_hosts').get();
  assert.ok(!JSON.stringify(row()).includes(r.made.password));
  assert.ok(!JSON.stringify((await w.admin('')).body.hosts).includes('pw_hash'));
  assert.equal((await w.admin('/hosts', { username: 'MINA.host', name: 'تاني' })).body.code, 'conflict');
  assert.equal((await w.host('', '/signin', { username: 'nobody', password: 'x' })).body.code, 'password');
  for (let i = 0; i < 5; i++) assert.equal((await w.host('', '/signin', { username: 'mina.host', password: 'x' })).body.code, 'password');
  assert.equal((await w.host('', '/signin', { username: 'mina.host', password: r.made.password })).body.code, 'rate', 'locked even with the right one');
  const again = (await w.admin(`/hosts/${r.made.host.id}/reset`, {})).body.password;
  assert.equal((await w.host(r.token, '/library')).body.code, 'session', 'the old sign-in ended');
  assert.equal((await w.host('', '/signin', { username: 'mina.host', password: r.made.password })).body.code, 'password');
  const token = (await w.host('', '/signin', { username: 'mina.host', password: again })).body.token;
  assert.equal((await w.host(token, '/library')).body.games.length, 1);
  await w.admin('/hosts/' + r.made.host.id, { scope: ['gam-000000000000'] });
  assert.equal((await w.host(token, '/library')).body.games.length, 0, 'only the games given to them');
  assert.equal((await w.host(token, '/sessions', { gameId: r.game.id })).body.code, 'not_found');
  await w.admin('/hosts/' + r.made.host.id, { active: false });
  assert.equal((await w.host(token, '/library')).body.code, 'session');
});

test('a question\'s picture: kept privately, in the published version, given only to who may read the question, swept when nobody names it', async () => {
  const w = await world();
  const up = (bytes, auth = w.auth) => w.h.call('/v1/admin/games/pics', { method: 'POST', body: bytes, headers: auth, fetch: w.fetch });
  const keys = async () => (await w.h.env.MEDIA.list({ prefix: 'games/' })).objects.map(o => o.key);
  w.h.env.MEDIA = w.h.env.MEDIA || fakeR2();
  assert.equal((await up(webpBytes(800, 600, 400), {})).status, 401);
  assert.equal((await up(new TextEncoder().encode('<svg onload=alert(1)>' + ' '.repeat(80)))).body.code, 'invalid');
  assert.equal((await up(webpBytes(4000, 600, 400))).body.code, 'invalid');
  const { pic } = (await up(webpBytes(800, 600, 400))).body;
  assert.match(pic, /^[0-9a-f]{64}$/);
  assert.equal((await up(webpBytes(800, 600, 400))).body.pic, pic, 'the same picture is kept once');
  const got = await w.h.call('/v1/games/pics/' + pic);
  assert.deepEqual([got.status, got.headers.get('content-type'), got.headers.get('cross-origin-resource-policy')], [200, 'image/webp', 'cross-origin']);
  for (const id of ['0'.repeat(64), 'x', '..%2Favatars']) assert.equal((await w.h.call('/v1/games/pics/' + id)).status, 404);
  // in a game: the host and the screen are given it, a phone only with the words
  const rounds = [{ text: 'مين ده؟', choices: ['أ', 'ب'], right: 0 }, { text: 'مين ده كمان؟', choices: ['أ', 'ب'], right: 1, pic }];
  assert.deepEqual(quiz.check({ rounds }), []);
  assert.equal(quiz.check({ rounds: [{ ...rounds[1], pic: 'http://x' }] }).length, 1);
  for (const text of ['', undefined]) assert.deepEqual(quiz.check({ rounds: [{ ...rounds[1], text }] }), [], 'a picture alone is a question');
  assert.equal(quiz.check({ rounds: [{ ...rounds[0], text: '' }] }).length, 1);
  assert.equal(quiz.check({ rounds: [{ ...rounds[1], text: 'س'.repeat(121) }] }).length, 1);
  const g = { content: { rounds }, seats: [], settings: {}, mod: { at: 1, step: 'ask', picks: {}, gains: {}, scores: {}, runs: {}, rights: {}, before: {}, total: 1 } };
  const sees = (role, settings = {}) => JSON.stringify(quiz.view({ ...g, settings }, { role, seat: 'p1' })).includes(pic);
  assert.deepEqual([sees('host'), sees('display'), sees('player'), sees('player', { phone: 'full' })], [true, true, false, true]);
  assert.ok(JSON.stringify(quiz.view({ ...g, mod: { ...g.mod, at: 0 } }, { role: 'host' })).includes(pic), 'the host sees the next one');
  assert.ok(!JSON.stringify(quiz.view({ ...g, mod: { ...g.mod, at: 0 } }, { role: 'display' })).includes(pic), 'the screen does not');
  const reads = at => quiz.view({ ...g, mod: { ...g.mod, at, step: 'read' } }, { role: 'display' }).choices;
  assert.deepEqual([reads(0), reads(1)], [undefined, ['أ', 'ب']], 'with a picture the choices are on the screen from the start');
  // the cleanup: named by a draft or by a published version = stays
  const late = { now: Date.now() + 3 * 86400e3 };
  const game = (await w.admin('', { kind: 'quiz', title: 'صور' })).body.game;
  let saved = (await w.admin('/' + game.id, { rev: 1, title: 'صور', draft: { rounds } })).body.game;
  await up(webpBytes(700, 600, 400));
  assert.equal((await sweepPics(w.h.env)).orphans, 0, 'too young');
  assert.equal((await sweepPics(w.h.env, late)).orphans, 1);
  assert.deepEqual(await keys(), ['games/' + pic]);
  saved = (await w.admin('/' + game.id + '/publish', { rev: saved.rev })).body.game;
  await w.admin('/' + game.id, { rev: saved.rev, title: 'صور', draft: { rounds: [] } });
  assert.equal((await sweepPics(w.h.env, late)).orphans, 0, 'the published version still shows it');
  w.h.db.raw.exec("UPDATE settings SET value = '0' WHERE key = 'GAMES_MODULE'");
  assert.notEqual((await w.h.call('/v1/games/pics/' + pic)).status, 200);
});

test('a servant runs games with their own account: the mark is read every time, and taking it away closes their console', async () => {
  const w = await world();
  const r = await ready(w), db = w.h.db.raw;
  const person = async (id, servant) => {
    const token = 'as1.' + id.repeat(4);
    db.prepare("INSERT INTO participants (id, name, name_norm, email, email_canon, email_source, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, is_servant) VALUES (?, ?, ?, ?, ?, 'registration', '01000000000', hex(randomblob(6)), '2008-01-01', 'active', 'x', 'x', 1, 0, 'x', 'registration', 0, 0, ?)").run(id, 'اسم ' + id, id, id + '@example.com', id + '@example.com', servant);
    db.prepare("INSERT INTO account_sessions (id, participant_id, token_hash, pw_version, kind, created_at, last_seen, expires_at) VALUES (?, ?, ?, 1, 'device', 0, ?, ?)").run('ses-' + id, id, await sha256(token), Date.now(), Date.now() + 1e7);
    return token;
  };
  const servant = await person('p-srvaaaaa', 1), member = await person('p-memaaaaa', 0);
  assert.equal((await w.host(servant, '/library')).body.code, 'accounts_off', 'the accounts are off: no way in through them');
  Object.assign(w.h.env, { PW_KEY: 'k', OTP_PEPPER: 'o' });
  db.exec("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'");
  assert.deepEqual([(await w.host(servant, '/me')).body.servant, (await w.host(member, '/me')).body.servant], [true, false]);
  for (const [path, body] of [['/library'], ['/games/' + r.game.id], ['/sessions', { gameId: r.game.id }]]) assert.equal((await w.host(member, path, body)).body.code, 'denied');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_hosts').get().n, 1, 'a member leaves no row');
  const L = (await w.host(servant, '/library')).body;
  assert.deepEqual([L.host.name, L.host.account, L.games.length], ['اسم p-srvaaaaa', true, 1]);
  await w.host(servant, '/library');
  const row = (await w.admin('')).body.hosts.find(h => h.account);
  assert.deepEqual([row.name, row.username], ['اسم p-srvaaaaa', '']);
  assert.equal((await w.host('', '/signin', { username: 'account:p-srvaaaaa', password: '-' })).body.code, 'password');
  assert.equal((await w.admin(`/hosts/${row.id}/reset`, {})).body.code, 'invalid');
  const s = await session(w, { ...r, token: servant }), other = await session(w, r);
  assert.equal((await w.host(servant, `/sessions/${other.id}/ticket`, { role: 'host' })).body.code, 'not_found', 'another host\'s session');
  // the admin stops them, then lets them in again
  await w.admin('/hosts/' + row.id, { active: false });
  assert.equal((await w.host(servant, '/library')).body.code, 'denied');
  assert.notEqual(s.console.readyState, 1);
  await w.admin('/hosts/' + row.id, { active: true });
  const again = await s.room.connect((await w.host(servant, `/sessions/${s.id}/ticket`, { role: 'host' })).body.token);
  assert.equal(again.readyState, 1);
  // no servant any more
  assert.equal((await w.admin('/../participants/p-srvaaaaa/role', { servant: false })).status, 200);
  assert.notEqual(again.readyState, 1);
  assert.equal((await w.host(servant, '/library')).body.code, 'denied');
  db.exec("UPDATE participants SET is_servant = 1 WHERE id = 'p-srvaaaaa'; UPDATE account_sessions SET revoked_at = 1 WHERE participant_id = 'p-srvaaaaa'");
  assert.equal((await w.host(servant, '/library')).body.code, 'session', 'signed out of the site: out of the games');
});

test('a host is no admin, a player is no host: each token opens only its own doors', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r), p = await s.player('مريم');
  assert.equal((await w.h.call('/v1/admin/games', { headers: { authorization: 'Bearer ' + r.token } })).status, 401);
  for (const t of [p.token, 'gh1.' + p.token.slice(4)]) assert.equal((await w.host(t, '/library')).body.code, 'session');
  const claims = await s.room.connect('gh1.nothing');
  assert.equal(claims.closed, 4003);
  await s.room.act(p.ws, { type: 'start', role: 'host' });
  assert.equal(p.ws.got.at(-1).code, 'denied');
  const quiet = new Socket(); s.room.sockets.push(quiet);
  await s.room.act(quiet, { type: 'start' });
  assert.equal(quiet.closed, 4003, 'an action before «hello»');
  assert.equal(s.console.last.phase, 'lobby');
});

test('a session end to end: join, play, sleep and wake, a phone that comes back, the result kept in D1', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r);
  assert.deepEqual((await w.play('/peek?code=' + s.code)).body.mode, 'solo');
  const arabic = s.code.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  assert.equal((await w.play('/peek?code=' + encodeURIComponent(arabic))).body.code, s.code);
  const a = await s.player('مينا'), b = await s.player('مريم');
  assert.equal((await w.play('/join', { code: s.code, name: 'مينا' })).body.code, 'conflict');
  assert.deepEqual(s.console.last.seats.map(x => [x.name, x.online]), [['مينا', true], ['مريم', true]]);

  await s.room.act(s.console, { type: 'start' });
  await s.room.act(a.ws, { type: 'pick', choice: 0 });
  s.room.wake();                                         // hibernated: memory gone, storage and sockets stay
  b.ws.readyState = 3; await s.room.it.webSocketClose(b.ws);
  assert.deepEqual(s.console.last.seats.map(x => x.online), [true, false]);
  const back = await s.room.connect(b.token);
  assert.deepEqual([back.last.me.name, back.last.game.step, back.last.game.mine], ['مريم', 'ask', null], 'the same seat, the whole state');
  const twice = await s.room.connect(b.token);
  assert.equal(back.closed, 4001);
  await s.room.act(twice, { type: 'pick', choice: 1 });
  assert.equal(twice.last.game.step, 'shown');

  await s.room.act(s.console, { type: 'next' });
  assert.ok(s.room.alarm > Date.now() && s.room.alarm < Date.now() + 21_000, 'the alarm follows the timer');
  await s.room.act(s.console, { type: 'end' });
  const row = w.h.db.raw.prepare('SELECT * FROM game_sessions').get();
  assert.deepEqual([row.status, row.players, JSON.parse(row.result).places[0].name], ['ended', 2, 'مينا']);
  assert.equal((await w.play('/peek?code=' + s.code)).body.code, 'not_found', 'the code is free again');
});

test('two sessions of one game do not mix, and publishing a change leaves a running one as it was', async () => {
  const w = await world();
  const r = await ready(w), one = await session(w, r), two = await session(w, r, 'team');
  assert.notEqual(one.code, two.code);
  await one.player('مينا');
  assert.equal(two.console.last.players, 0);
  const g = (await w.admin('/' + r.game.id)).body.game;
  const saved = (await w.admin('/' + g.id, { rev: g.rev, title: g.title, draft: { ...CONTENT, rounds: [{ text: 'جديد', choices: ['أ', 'ب'], right: 0 }] } })).body.game;
  await w.admin(`/${g.id}/publish`, { rev: saved.rev });
  await one.room.act(one.console, { type: 'start' });
  assert.equal(one.console.last.game.text, 'أول شهيد؟');
  const three = await session(w, r);
  await three.player('مينا');
  await three.room.act(three.console, { type: 'start' });
  assert.equal(three.console.last.game.text, 'جديد');
});

test('the way in, large: the host or the screen asks, both see it, a player may not, and the game going on closes it', () => {
  const now = 1000, room = createRoom({ id: 'ses-x', code: '123456', kind: 'trial', title: 't', settings: { mode: 'solo' }, hostId: 'h', now });
  const content = { rounds: [{ text: 'س', choices: ['أ', 'ب'], right: 0 }] }, go = (me, a) => act(room, trial, content, me, a, now, () => .5), qr = me => view(room, trial, content, me, { now }).qr;
  join(room, trial, { name: 'مينا' }, 'h1', now);
  go(SCREEN, { type: 'qr', on: true });
  assert.deepEqual([qr(HOST), qr(SCREEN), qr(P(1))], [true, true, undefined]);
  go(HOST, { type: 'qr', on: false }); assert.equal(qr(SCREEN), false);
  assert.throws(() => go(P(1), { type: 'qr', on: true }), { code: 'denied' });
  for (const type of ['start', 'end', 'pause', 'remove', 'pick']) assert.throws(() => go(SCREEN, { type }), { code: 'denied' });
  go(HOST, { type: 'qr', on: true }); go(HOST, { type: 'start' }); assert.equal(qr(SCREEN), false);
});

test('the display screen: a number used once, closed after five wrong ones; it only watches', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r);
  const pin = async () => (await w.host(r.token, `/sessions/${s.id}/pin`, {})).body.pin;
  const first = await pin();
  const t = (await w.play('/screen', { code: s.code, pin: first })).body.token;
  assert.equal((await w.play('/screen', { code: s.code, pin: first })).body.code, 'expired', 'once');
  const screen = await s.room.connect(t);
  await s.room.act(screen, { type: 'start' });
  assert.equal(screen.got.at(-1).code, 'denied');
  const second = await pin();
  const wrong = second === '100000' ? '100001' : '100000';
  for (let i = 0; i < 5; i++) await w.play('/screen', { code: s.code, pin: wrong });
  assert.equal((await w.play('/screen', { code: s.code, pin: second })).body.code, 'expired');
  assert.doesNotMatch(JSON.stringify(s.console.got), new RegExp(second), 'the number is in no view');
});

test('stopping a host closes their console in the middle of a game; a removed player\'s phone closes too', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r), a = await s.player('مينا'), b = await s.player('مريم');
  await s.room.act(s.console, { type: 'remove', seat: 'p1' });
  assert.deepEqual([a.ws.closed, b.ws.closed], [4003, null]);
  await w.admin('/hosts/' + r.made.host.id, { active: false });
  assert.deepEqual([s.console.closed, b.ws.closed], [4003, null]);
  assert.equal((await w.admin(`/sessions/${s.id}/end`, {})).status, 200);
  assert.equal(b.ws.last.phase, 'ended');
});

test('the socket route: only from the site\'s own pages; a flood and a huge message close the socket', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r), p = await s.player('مينا');
  const up = { upgrade: 'websocket' };
  assert.equal((await w.h.call('/v1/games/ws?code=' + s.code, { headers: { ...up, origin: 'https://evil.example' } })).body.code, 'origin');
  assert.equal((await w.h.call('/v1/games/ws?code=' + s.code, { headers: { origin: ORIGIN } })).body.code, 'bad');
  await s.room.say(p.ws, '{"t":"act"' + ' '.repeat(9000) + '}');
  assert.equal(p.ws.closed, 4008);
  const again = await s.room.connect(p.token);
  for (let i = 0; i < 25 && !again.closed; i++) await s.room.say(again, { t: 'sync', at: 1 });
  assert.equal(again.closed, 4008);
});

test('a failed write of the result is tried again, and the room is forgotten a day after it ended', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r);
  await s.player('مينا');
  const db = s.room.it.env.DB;
  s.room.it.env = { ...w.h.env, DB: { prepare() { throw new Error('D1 down'); } } };
  await s.room.act(s.console, { type: 'end' });
  assert.equal(w.h.db.raw.prepare('SELECT status FROM game_sessions').get().status, 'open');
  assert.ok(s.room.alarm < Date.now() + 31_000);
  s.room.it.env = { ...w.h.env, DB: db };
  await s.room.it.alarm();
  assert.equal(w.h.db.raw.prepare('SELECT status FROM game_sessions').get().status, 'ended');
  s.room.it.room.endedMs -= PURGE_MS;
  await s.room.it.alarm();
  assert.equal(s.room.data.size, 0);
});

test('nothing secret is stored as it is: no token and no number in D1 or in the room', async () => {
  const w = await world();
  const r = await ready(w), s = await session(w, r), p = await s.player('مينا');
  const kept = JSON.stringify([...s.room.data.values()]) + JSON.stringify(w.h.db.raw.prepare('SELECT * FROM game_host_sessions').all()) + JSON.stringify(w.h.db.raw.prepare('SELECT * FROM activity').all());
  for (const secret of [p.token, r.token, r.made.password]) assert.ok(!kept.includes(secret));
  assert.ok(kept.includes(await sha256(p.token)));
});
