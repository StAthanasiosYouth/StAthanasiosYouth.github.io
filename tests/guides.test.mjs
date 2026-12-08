/*
 * USER GUIDES (Stage 02): the registry and the device state. Each guide is its own file and version; a manual
 * replay always shows the newest; a «news» version shows only the steps it added. docs/USER-GUIDES.md
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const fake = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
globalThis.window = { localStorage: fake(), sessionStorage: fake() };

const { GUIDES } = await import('../assets/js/guide/registry.js');
const state = await import('../assets/js/guide/state.js');

test('every guide in the registry has its file, a title and a sane version', async () => {
  for (const [key, g] of Object.entries(GUIDES)) {
    assert.ok(existsSync(`${ROOT}assets/js/guide/guides/${key}.js`), `guides/${key}.js`);
    assert.ok(Number.isInteger(g.v) && g.v >= 1, `${key}.v`);
    assert.ok(typeof g.title === 'string' && g.title.length > 1, `${key}.title`);
    assert.ok(Array.isArray(g.news) && g.news.every((v, i) => Number.isInteger(v) && v > 1 && v <= g.v && (!i || v > g.news[i - 1])), `${key}.news`);
  }
});

test('every guide file is listed in the registry (no orphan)', () => {
  const files = readdirSync(`${ROOT}assets/js/guide/guides`).filter(f => f.endsWith('.js')).map(f => f.replace(/\.js$/, ''));
  assert.deepEqual(files.filter(f => !GUIDES[f]), []);
});

test('each guide loads, has steps with words and a scene, and no step is newer than its guide', async () => {
  for (const [key, g] of Object.entries(GUIDES)) {
    const def = (await g.load()).default;
    assert.ok(def && def.steps, key);
    for (const ctx of [{ content: {} }, { content: {}, film: true }]) {
      const steps = (typeof def.steps === 'function' ? def.steps(ctx) : def.steps).filter(Boolean);
      assert.ok(steps.length >= 1 && steps.length <= 6, `${key}: 1–6 steps (a short guide), got ${steps.length}`);
      for (const s of steps) {
        assert.ok(s.title && s.text && typeof s.art === 'function', `${key}: «${s.title}»`);
        assert.ok(s.text.length <= 260, `${key}: «${s.title}» says it in a few lines`);
        assert.ok(!s.since || (s.since <= g.v && g.news.includes(s.since)), `${key}: since ${s.since} is a «news» version`);
      }
    }
  }
});

test('guides never explain what is not built (Ordis, the apps, the admin videos)', () => {
  for (const key of Object.keys(GUIDES)) {
    const src = readFileSync(`${ROOT}assets/js/guide/guides/${key}.js`, 'utf8');
    assert.doesNotMatch(src, /ordis|أورديس|أوردس|ذكاء اصطناعي|APK|play store|app store/i, key);
  }
});

test('a section remembers its own version; another section is untouched', () => {
  assert.equal(state.seenVersion('events'), 0);
  state.markSeen('events', 1);
  assert.equal(state.seenVersion('events'), 1);
  assert.equal(state.seenVersion('bread'), 0);
  state.markSeen('events', 1);
  state.markSeen('events', 0);    // never goes back
  assert.equal(state.seenVersion('events'), 1);
  state.markSeen('events', 2);
  assert.equal(state.seenVersion('events'), 2);
  assert.equal(state.seenVersion('bread'), 0);
});

test('the old «شرح الموقع» counts as the home guide seen', () => {
  window.localStorage.clear();
  assert.equal(state.seenVersion('home'), 0);
  window.localStorage.setItem('athanasios.siteTour', '1');
  assert.equal(state.seenVersion('home'), 1);
});

test('the first-visit path: where the tab is, and done once completed', () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  assert.equal(state.onboardDone(), false);
  state.setOnboardAt({ s: 'guide', path: 'site', step: 2 });
  assert.deepEqual(state.onboardAt(), { s: 'guide', path: 'site', step: 2 });
  state.completeOnboard();
  assert.equal(state.onboardDone(), true);
  assert.equal(state.onboardAt(), null);
});

test('the intro skips people who completed the path, and resumes a refresh at the welcome or the guide', () => {
  const src = readFileSync(`${ROOT}assets/js/intro.js`, 'utf8');
  assert.match(src, /athanasios\.onboard\.v1/);
  assert.match(src, /data-intro-at/);
});

test('the welcome guide is not hidden by the intro\'s cover', () => {
  const css = readFileSync(`${ROOT}assets/css/main.css`, 'utf8');
  assert.match(css, /html\[data-intro="card"\] body > :not\(\.ic\):not\(dialog\.st\):not\(dialog\.gd\)/);
});
