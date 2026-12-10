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

test('nothing unbuilt is explained (the chat of Ordis, the apps, the admin videos)', () => {
  const code = steps.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /APK|تطبيق الموبايل|فيديوهات الأدمن/i);
  // Ordis: on the site since Stage 04A (v2); his chat opened with Stage 04B (v3, 2026-12-11), so his step says
  // you can talk to him, that he can be wrong, and to keep personal data out of it
  const ordis = steps.replace(/\r\n/g, '\n').split(/\n  \{\n/).find(x => x.includes("key: 'ordis'"));
  assert.ok(ordis, 'Ordis step');
  assert.match(ordis, /since: 3/);
  assert.match(ordis, /كلّمه/);
  assert.match(ordis, /ممكن يغلط/);
  assert.match(ordis, /بيانات شخصية/);
});

/* the account's own tour (tour/account.js, owner 2026-12-09) */
const acct = readFileSync(new URL('assets/js/tour/account.js', ROOT), 'utf8');
const acctSteps = acct.slice(acct.indexOf('ACCOUNT_STEPS = ['), acct.indexOf('\n];', acct.indexOf('ACCOUNT_STEPS = [')));
const acctKeys = [...acctSteps.matchAll(/^\s+key: '([a-z-]+)'/gm)].map(m => m[1]);

test('the account tour: its version, unique keys, every section of «حسابي», words for every step', () => {
  const v = acct.match(/ACCOUNT_PLAN = \{ v: (\d+), news: \[([\d, ]*)\] \}/);
  assert.ok(v && Number(v[1]) >= 1, 'ACCOUNT_PLAN');
  assert.equal(new Set(acctKeys).size, acctKeys.length, 'unique keys');
  for (const key of ['hello', 'photo', 'now', 'start', 'band', 'recent', 'bookings', 'results', 'points', 'orders', 'profile', 'notifications', 'tint', 'security', 'support', 'signout', 'doors']) {
    assert.ok(acctKeys.includes(key), `step ${key}`);
  }
  const blocks = acctSteps.split(/\n  \{\n/).slice(1);
  assert.equal(blocks.length, acctKeys.length);
  for (const b of blocks) {
    assert.match(b, /find: /);
    for (const f of ['kicker', 'title', 'text']) assert.match(b, new RegExp(`${f}: `), `${f} in ${b.slice(0, 40)}`);
  }
  // its own state, apart from the home's; a guest is told there are no points
  assert.match(acct, /key: 'account'/);
  assert.match(acct.split(/\n  \{\n/).find(x => x.includes("key: 'points'")), /ctx\.guest/);
  const code = acct.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /Ordis|أورديس|تطبيق الموبايل/);
});
