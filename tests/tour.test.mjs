// The home page's spotlight tour (Stage 02, final addition): its version and its steps stay true.
// Browser behaviour: tests/tour.e2e.mjs. Rule: docs/USER-GUIDES.md.
// Run: node --test tests/tour.test.mjs

import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { TOUR } from '../assets/js/tour/plan.js';

const ROOT = new URL('../', import.meta.url);
const steps = readFileSync(new URL('assets/js/tour/steps.js', ROOT), 'utf8');
const keys = [...steps.matchAll(/^\s+key: '([a-z-]+)'/gm)].map(m => m[1]);

test('the version and its news are whole numbers, news never past the version', () => {
  assert.ok(Number.isInteger(TOUR.v) && TOUR.v >= 1);
  assert.ok(Array.isArray(TOUR.news));
  for (const v of TOUR.news) assert.ok(Number.isInteger(v) && v > 1 && v <= TOUR.v, `news ${v}`);
  for (const m of steps.matchAll(/since: (\d+)/g)) assert.ok(Number(m[1]) <= TOUR.v, `since ${m[1]} ≤ v`);
});

test('every step has its own key, a group, a way to find it and its words', () => {
  assert.equal(new Set(keys).size, keys.length, 'unique keys');
  for (const key of ['hello', 'account', 'points', 'bell', 'sugg', 'voice', 'meeting', 'bread', 'occasions', 'games', 'competitions', 'events', 'news', 'services', 'church', 'contact', 'tabbar', 'doors']) {
    assert.ok(keys.includes(key), `step ${key}`);
  }
  const blocks = steps.split(/\n  \{\n/).slice(1);
  assert.equal(blocks.length, keys.length);
  for (const b of blocks) {
    assert.match(b, /group: '(top|page|end)'/);
    assert.match(b, /find: /);
    for (const f of ['kicker', 'title', 'text']) assert.match(b, new RegExp(`${f}: `), `${f} in ${b.slice(0, 40)}`);
  }
});

test('sections that show only while something is open have a labelled stand-in, and the games say «قريبًا»', () => {
  for (const key of ['games', 'competitions', 'events']) {
    const b = steps.split(/\n  \{\n/).find(x => x.includes(`key: '${key}'`));
    assert.match(b, /demo: /, `${key} demo`);
    assert.match(b, /anchor: /, `${key} anchor`);
    assert.match(b, /note: /, `${key} says it is an example`);
  }
  assert.match(steps, /مثال توضيحي/);
  assert.match(steps, /هنا هتلاقي ألعاب الأسرة قريبًا، وهتقدر تستمتع بيها أول ما الركن يفتح\./);
  assert.match(steps, /inert/);
});

test('nothing unbuilt is explained (Ordis, the apps, the admin videos)', () => {
  const code = steps.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /Ordis|أورديس|APK|تطبيق الموبايل|فيديوهات الأدمن/i);
});
