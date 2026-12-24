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

test('a page\'s own icons (.ic) never hold its guide back: only the intro (body > .ic) does', () => {
  const src = readFileSync(`${ROOT}assets/js/guide/engine.js`, 'utf8');
  const busy = src.match(/document\.querySelector\('([^']+)'\)\) return true/);
  assert.ok(busy, 'pageBusy selector');
  assert.ok(busy[1].split(',').map(s => s.trim()).every(s => s !== '.ic'), busy[1]);
  assert.match(busy[1], /body > \.ic/);
});

test('every page kind has its own guide: a list and the page it opens are separate', () => {
  const src = readFileSync(`${ROOT}assets/js/page/main.js`, 'utf8');
  const map = src.match(/const GUIDE_OF = (\{[^}]+\})/)[1];
  for (const [kind, key] of [['events', 'events'], ['event', 'event'], ['services', 'services'], ['page', 'service'], ['news', 'news']]) {
    assert.match(map, new RegExp(`${kind}: '${key}'`), kind);
    assert.ok(GUIDES[key], key);
  }
  const acct = readFileSync(`${ROOT}assets/js/account/guides.js`, 'utf8');
  for (const key of ['my-attendance', 'my-scanner', 'my-bookings', 'my-results', 'my-points', 'my-orders', 'my-profile', 'my-notify', 'my-security', 'my-support']) {
    assert.ok(acct.includes(`'${key}'`) && GUIDES[key], key);
  }
});

test('the account never suggests a competition or a booking that isn\'t open now', () => {
  const src = readFileSync(`${ROOT}assets/js/account/home.js`, 'utf8');
  assert.doesNotMatch(src, /step\(2, false, 'شارك في مسابقة'/);
  assert.doesNotMatch(src, /step\(3, false, 'احجز فعالية'/);
  assert.match(readFileSync(`${ROOT}assets/js/account/guides.js`, 'utf8'), /startAt <= now && \(!x\.endAt \|\| now < x\.endAt\)/);
});

test('a guide leaves softly and fits its stage (no cut scenes, a phone turned)', () => {
  const css = readFileSync(`${ROOT}assets/css/guide.css`, 'utf8');
  assert.match(css, /\.gd\[open\]\.is-leaving \{ animation: gd-out/);
  assert.match(css, /html\.gd-on \{ overflow: hidden; touch-action: manipulation; \}/);
  const src = readFileSync(`${ROOT}assets/js/guide/engine.js`, 'utf8');
  assert.match(src, /function fit\(scene, first\)/);
  assert.match(src, /new ResizeObserver/);
  const intro = readFileSync(`${ROOT}assets/css/intro.css`, 'utf8');
  assert.match(intro, /\.ic\.is-guiding \.ic__brand \{ scale: \.94;/, 'the logo keeps its place');
});

test('a competition page: no games opening, its own guide on the start screen only; the account walkthrough is a guide', () => {
  const comp = readFileSync(`${ROOT}assets/js/comp/main.js`, 'utf8');
  assert.doesNotMatch(comp, /playGameIntro/);
  assert.match(comp, /S\.state\.name === 'intro' && S\.def && !PREVIEW\) pageGuide\(\)/);
  assert.ok(GUIDES.competition && GUIDES.account);
  const ob = readFileSync(`${ROOT}assets/js/account/onboard.js`, 'utf8');
  assert.match(ob, /openGuide\('account'/);
  assert.doesNotMatch(readFileSync(`${ROOT}assets/css/account.css`, 'utf8'), /\.ac-ob/);
});

