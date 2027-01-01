// Twenty phones, a console and a screen on the real runtime (docs/PHASE10-PLAN.md, step 1 «Done when»): real sockets, a
// real alarm, a phone that drops, two sessions at once, and a scan of every message for what its device may not see.
//   node worker/scripts/games-check.mjs
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { start } from './games-local.mjs';

const ORIGIN = 'http://localhost:8080', N = 20;
const s = await start({ port: 8792, seconds: 4 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const call = async (path, body, token) => {
  const r = await fetch(s.url + '/v1/games' + path, { method: body ? 'POST' : 'GET', headers: { origin: ORIGIN, ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
  const out = await r.json();
  if (!out.ok) throw Object.assign(new Error(path + ' ' + out.code + ' ' + out.message), { code: out.code });
  return out;
};
const until = async (f, what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) if (f()) return; throw new Error('never: ' + what); };

function device(code, token) {
  const d = { got: [], v: null, closed: 0, waits: new Map(), n: 0 };
  d.ws = new WebSocket(s.url.replace('http', 'ws') + '/v1/games/ws?code=' + code, { origin: ORIGIN });
  d.ws.on('open', () => d.ws.send(JSON.stringify({ t: 'hello', token })));
  d.ws.on('close', c => { d.closed = c; });
  d.ws.on('error', e => { d.error = e; });
  d.ws.on('message', raw => { const m = JSON.parse(raw); d.got.push(m); if (m.t === 'state') { d.v = m.v; d.at = performance.now(); } else if (d.waits.has(m.n)) { d.waits.get(m.n)(m); d.waits.delete(m.n); } });
  d.act = a => new Promise(r => { d.waits.set(++d.n, r); d.ws.send(JSON.stringify({ t: 'act', n: d.n, a })); });
  return d;
}

try {
  const host = (await call('/host/signin', { username: s.username, password: s.password })).token;
  const open = async mode => {
    const { session } = await call('/host/sessions', { gameId: s.gameId, mode }, host);
    const ticket = role => call(`/host/sessions/${session.id}/ticket`, { role }, host);
    return { ...session, host: device(session.code, (await ticket('host')).token), screen: device(session.code, (await ticket('display')).token) };
  };
  const A = await open('solo'), B = await open('team');
  const seats = await Promise.all(Array.from({ length: N }, (_, i) => call('/join', { code: A.code, name: 'لاعب ' + (i + 1) })));
  const phones = seats.map(x => device(A.code, x.token));
  const other = device(B.code, (await call('/join', { code: B.code, name: 'النسور', members: ['مارك', 'جون'] })).token);
  await until(() => A.host.v?.seats.filter(x => x.online).length === N, 'twenty phones online');
  console.log(`✓ ${N} phones, a console and a screen joined`);

  let t = performance.now();
  await A.host.act({ type: 'start' });
  await until(() => phones.every(p => p.v.game?.step === 'ask'), 'the question everywhere');
  console.log(`✓ the question reached every phone in ${Math.round(Math.max(...phones.map(p => p.at)) - t)} ms`);
  assert.equal((await phones[3].act({ type: 'reveal' })).code, 'denied');
  assert.equal((await A.screen.act({ type: 'end' })).code, 'denied');
  await until(() => A.screen.v.game, 'the screen');
  assert.equal(other.v.phase, 'lobby', 'the other session did not move');

  phones[5].ws.terminate();
  await until(() => A.host.v.seats.filter(x => x.online).length === N - 1, 'the drop is seen');
  phones[5] = device(A.code, seats[5].token);
  await until(() => phones[5].v?.game?.step === 'ask' && phones[5].v.me.name === seats[5].seat.name, 'back to the same seat');
  console.log('✓ a phone that dropped came back to its own seat');

  t = performance.now();
  const replies = await Promise.all(phones.map((p, i) => p.act({ type: 'pick', choice: i % 4 })));
  assert.ok(replies.every(r => r.t === 'ok'));
  await until(() => A.screen.v.game.step === 'shown', 'the reveal');
  console.log(`✓ ${N} answers together were all counted in ${Math.round(performance.now() - t)} ms: ${A.screen.v.game.counts}`);
  assert.deepEqual(A.screen.v.game.counts, [5, 5, 5, 5]);

  // the clock alone, rung by the real alarm
  await A.host.act({ type: 'next' });
  await phones[0].act({ type: 'pick', choice: 1 });
  const ends = A.host.v.timer.endsMs;
  await until(() => A.host.v.game.step === 'shown', 'the alarm', 9000);
  console.log(`✓ the clock closed the question by itself, ${Date.now() - ends} ms after its time`);

  for (const d of [...phones, A.screen, other, B.screen]) for (const m of d.got) {
    const text = JSON.stringify(m);
    assert.doesNotMatch(text, /"picks"|tokens|gp1\.|gc1\./);
    if (m.t === 'state' && m.v.game && m.v.game.step === 'ask') assert.ok(!('right' in m.v.game) && !('counts' in m.v.game), 'an answer before its time');
  }
  console.log(`✓ no secret in ${[...phones, A.screen].reduce((n, d) => n + d.got.length, 0)} messages to phones and screen`);

  await A.host.act({ type: 'end' });
  await until(() => phones.every(p => p.v.phase === 'ended'), 'the end');
  let row;
  for (let i = 0; i < 50 && row?.status !== 'ended'; i++, await sleep(50)) row = await s.db.prepare('SELECT * FROM game_sessions WHERE id = ?').bind(A.id).first();
  assert.deepEqual([row.status, row.players, JSON.parse(row.result).places.length], ['ended', N, N]);
  assert.equal(other.v.phase, 'lobby');
  await assert.rejects(call('/join', { code: A.code, name: 'متأخر' }), e => e.code === 'not_found');
  console.log('✓ the result is in D1, the code is free, the other session is untouched');
  for (const d of [...phones, A.host, A.screen, other, B.host, B.screen]) d.ws.terminate();
} finally { await s.stop(); }
console.log('games-check: all passed');
process.exit(0);
