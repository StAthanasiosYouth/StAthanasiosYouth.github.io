// «المنارة», the Quiz's rules (src/games/kinds/quiz.js), through the engine, in plain Node.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoom, join, act, due, view } from '../src/games/engine.js';
import quiz, { points, READ_MS, SLACK_MS } from '../src/games/kinds/quiz.js';

const C = { seconds: 20, rounds: [{ text: 'س١', choices: ['أ', 'ب', 'ج'], right: 1 }, { text: 'س٢', choices: ['أ', 'ب'], right: 0, seconds: 10 }] };
function game(names = ['مينا', 'مريم', 'كيرلس'], phone = 'signs') {
  const room = createRoom({ id: 's', code: '123456', kind: 'quiz', title: 't', settings: { mode: 'solo', phone }, hostId: 'h', now: 0 });
  const seats = names.map((name, i) => join(room, quiz, { name }, 'h' + i, 0).id);
  const g = { room, seats, now: 0, host: a => act(room, quiz, C, { role: 'host' }, a, g.now), pick: (i, choice, ms) => act(room, quiz, C, { role: 'player', seat: seats[i] }, { type: 'pick', choice, ms }, g.now),
    go(ms) { g.now += ms; due(room, quiz, C, g.now); }, see: me => view(room, quiz, C, me === undefined ? { role: 'display' } : me === 'host' ? { role: 'host' } : { role: 'player', seat: seats[me] }, { now: g.now }).game };
  return g;
}

test('the question alone first, then the choices; nobody but the host knows the answer before its time', () => {
  const g = game(); g.host({ type: 'start' });
  assert.equal(g.see().step, 'read'); assert.ok(!('choices' in g.see()) && !('choices' in g.see(0)));
  assert.throws(() => g.pick(0, 1), e => e.code === 'not_allowed');
  g.go(READ_MS);
  for (const v of [g.see(), g.see(0)]) { assert.equal(v.step, 'ask'); assert.ok(!('right' in v) && !('counts' in v) && !('picked' in v)); }
  assert.equal(g.see('host').right, 1);
});

test('the phone: shapes only, unless the host put the words on it', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS);
  assert.ok(!('text' in g.see(0)) && !('choices' in g.see(0))); assert.equal(g.see(0).n, 3); assert.equal(g.see().text, 'س١');
  g.host({ type: 'reveal' }); assert.ok(!/س١|"ب"/.test(JSON.stringify(g.see(0)))); assert.equal(g.see(0).right, 1);
  const f = game(undefined, 'full'); f.host({ type: 'start' }); assert.equal(f.see(0).text, 'س١'); assert.ok(!('choices' in f.see(0)));
  f.go(READ_MS); assert.deepEqual(f.see(0).choices, ['أ', 'ب', 'ج']);
});

test('an answer changes nothing on the other phones, so no button is redrawn under a finger', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS);
  const before = JSON.stringify(view(g.room, quiz, C, { role: 'player', seat: g.seats[1] }, { now: g.now }));
  g.pick(0, 1);
  assert.equal(JSON.stringify(view(g.room, quiz, C, { role: 'player', seat: g.seats[1] }, { now: g.now })), before);
  assert.equal(g.see('host').answered, 1);
});

test('the score: 1000 to 500 by speed, 0 when wrong; the phone is believed only near the server\'s clock', () => {
  assert.deepEqual([points(0, 20000), points(10000, 20000), points(20000, 20000), points(99999, 20000)], [1000, 750, 500, 500]);
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); g.go(10000);
  g.pick(0, 1, 0);                    // claims it was at once
  g.pick(1, 1, 9500); g.pick(2, 0);
  const b = g.see().board;
  assert.equal(b[0].gain, points(10000 - SLACK_MS, 20000)); assert.equal(b[1].gain, points(9500, 20000)); assert.equal(b[2].gain, 0);
  assert.deepEqual(b.map(x => x.place), [1, 2, 3]);
  assert.deepEqual(g.see().counts, [1, 2, 0]);
  assert.deepEqual([g.see(2).place, g.see(2).score, g.see(0).run], [3, 0, 1]);
});

test('time the host adds does not make a late answer worth more', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); g.go(18000); g.host({ type: 'extend', seconds: 15 }); g.go(10000); g.pick(0, 1); g.go(7000);
  assert.equal(g.see().step, 'shown'); assert.equal(g.see().board[0].gain, 500);
});

test('the round: shown, every score, the next question, the winners; equal scores share a place', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); g.pick(0, 1); g.pick(1, 1); g.pick(2, 1);
  assert.equal(g.see().step, 'shown'); assert.deepEqual(g.see().board.map(b => b.place), [1, 1, 1]);
  g.host({ type: 'next' }); assert.equal(g.see().step, 'board');
  g.host({ type: 'next' }); g.go(READ_MS); g.pick(2, 0); g.pick(0, 1); g.go(10000);
  assert.deepEqual(g.see().board.map(b => [b.name, b.place, b.was]), [['كيرلس', 1, 1], ['مينا', 2, 1], ['مريم', 2, 1]]);
  g.host({ type: 'next' }); assert.equal(g.see().step, 'podium');
  g.host({ type: 'next' }); assert.equal(g.room.phase, 'ended');
  assert.deepEqual(g.room.result.places.map(p => [p.name, p.score, p.rights]), [['كيرلس', 2000, 2], ['مينا', 1000, 1], ['مريم', 1000, 1]]);
});

test('someone removed while the rest have answered: the question closes', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); g.pick(0, 1); g.pick(1, 0); g.host({ type: 'remove', seat: g.seats[2] });
  assert.equal(g.see().step, 'shown');
});

test('past the scores straight to the next question', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); assert.throws(() => g.host({ type: 'on' }));
  assert.deepEqual(g.see('host').coming, { text: 'س٢', choices: ['أ', 'ب'], pic: null }); assert.ok(!('coming' in g.see()) && !('coming' in g.see(0)));
  g.pick(0, 1); g.host({ type: 'reveal' }); g.host({ type: 'on' });
  assert.deepEqual([g.see().step, g.see().text, g.see().board[0].score], ['read', 'س٢', 1000]);
  g.go(READ_MS); g.host({ type: 'reveal' }); assert.throws(() => g.host({ type: 'on' }));
});

test('a skipped question earns nothing', () => {
  const g = game(); g.host({ type: 'start' }); g.go(READ_MS); g.pick(0, 1); g.host({ type: 'skip' });
  assert.deepEqual([g.see().step, g.see().text], ['read', 'س٢']); g.go(READ_MS); g.host({ type: 'skip' });
  assert.equal(g.see().step, 'podium'); assert.ok(g.see().board.every(b => b.score === 0));
});

test('what may be published', () => {
  assert.deepEqual(quiz.check(C), []);
  assert.equal(quiz.check({ rounds: [] }).length, 1);
  assert.equal(quiz.check({ rounds: [{ text: 'س', choices: ['أ'], right: 0 }, { text: 'س', choices: ['أ', 'ب'], right: 2 }, { text: 'س', choices: ['أ', 'ب'], right: 0, seconds: 2 }] }).length, 3);
});
