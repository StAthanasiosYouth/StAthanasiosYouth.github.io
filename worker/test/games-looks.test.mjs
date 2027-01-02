// The looks: the page's list and the Worker's are one list, each with all its pictures; a session wears the game's look or the host's choice.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { FRAMES, LOOKS, lookOf, looksOf } from '../src/games/looks.js';
import { FRAMES as PAGE_FRAMES, LOOKS as PAGE } from '../../assets/js/games/looks.js';
import quiz from '../src/games/kinds/quiz.js';

const AT = new URL('../../assets/img/games/', import.meta.url);

test('the two lists are the same, and every look has all its pictures and words', () => {
  assert.deepEqual(Object.keys(PAGE), LOOKS);
  assert.deepEqual(Object.keys(PAGE_FRAMES), FRAMES);
  for (const id of FRAMES) for (const name of ['panel', 'row', 'dial', 'thumb', ...[0, 1, 2, 3].flatMap(i => ['tile-' + i, 'sign-' + i])]) assert.ok(PAGE_FRAMES[id].name && existsSync(new URL(`frames/${id}/${name}.webp`, AT)), id + ' ' + name);
  for (const id of LOOKS) {
    for (const name of ['mark', 'far', 'door', 'digit', 'thumb', ...Array.from({ length: 8 }, (_, i) => 'ride-' + i)]) assert.ok(existsSync(new URL(`${id}/${name}.webp`, AT)), id + ' ' + name);
    const k = PAGE[id];
    assert.ok(k.name && FRAMES.includes(k.frame) && k.line && k.words.length === 3 && k.words.every(Boolean), id);
    for (const n of k.fire) assert.ok(n > 0 && n < 1, id);
  }
});

test('the family’s mark and the games’ own stand on every page of the games', () => {
  for (const page of ['games/', 'games/host/', 'games/screen/']) {
    const html = readFileSync(new URL(`../../${page}index.html`, import.meta.url), 'utf8');
    for (const logo of ['logo-128.webp', 'games-logo-480.webp']) assert.ok(html.includes('assets/img/' + logo), page + ' ' + logo);
  }
});

test('an unknown look is refused in a game, and never worn', () => {
  const c = { rounds: [{ text: 'س', choices: ['أ', 'ب'], right: 0 }] };
  assert.deepEqual(quiz.check({ ...c, look: 'ark' }), []);
  assert.equal(quiz.check({ ...c, look: '../x' }).length, 1);
  assert.equal(quiz.check({ ...c, look: 'ark', frame: 'x' }).length, 1);
  assert.deepEqual(quiz.check({ ...c, look: 'ark', frame: 'neon' }), []);
  // the background and the question's frame are two choices; an untouched frame is the look's own
  assert.deepEqual(looksOf({}, { look: 'ark' }), { look: 'ark' });
  assert.deepEqual(looksOf({ look: 'sea' }, { look: 'ark', frame: 'pixel' }), { look: 'sea', frame: 'pixel' });
  assert.deepEqual(looksOf({ look: 'sea', frame: '../x' }, {}), { look: 'sea' });
  assert.equal(lookOf('../x', 'nile'), 'nile');
  assert.equal(lookOf(undefined, undefined), 'manara');
  assert.equal(lookOf('sea', 'nile'), 'sea');
});
