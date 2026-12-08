/*
 * USER GUIDES — what this device has seen (Stage 02).
 *
 *   athanasios.guides.v1   localStorage, { <guide key>: <version seen> }: each section on its own, so a new version of
 *                          one guide never brings back the others.
 *   athanasios.onboard.v1  localStorage, '1' once the first-visit path is complete (the intro, the welcome and its
 *                          short guide finished or skipped by the person). Read before the first paint by intro.js.
 *   athanasios.onboard.at  sessionStorage, where this tab is in that path ({ s: 'choice' | 'guide', path, step }), so
 *                          a refresh returns to the same place; cleared when the path completes.
 *
 * Nothing here leaves the device. Private mode / blocked storage: the guides may show again, nothing breaks.
 */

const GUIDES = 'athanasios.guides.v1';
const ONBOARD = 'athanasios.onboard.v1';
const AT = 'athanasios.onboard.at';
const LEGACY_TOUR = 'athanasios.siteTour';    // the old «شرح الموقع» (2026-11-14): it counts as the home's guide seen

const store = name => { try { return window[name] || null; } catch { return null; } };
const read = (s, k) => { try { return s ? s.getItem(k) : null; } catch { return null; } };
const write = (s, k, v) => { try { if (s) { if (v == null) s.removeItem(k); else s.setItem(k, v); } } catch { /* private mode */ } };

function all() {
  let map = {};
  try { map = JSON.parse(read(store('localStorage'), GUIDES) || '{}') || {}; } catch { map = {}; }
  if (!map.home && read(store('localStorage'), LEGACY_TOUR) === '1') map.home = 1;
  return map;
}

export function seenVersion(key) { return Number(all()[key]) || 0; }

export function markSeen(key, version) {
  const map = all();
  if ((Number(map[key]) || 0) >= version) return;
  map[key] = version;
  write(store('localStorage'), GUIDES, JSON.stringify(map));
}

export function onboardDone() { return read(store('localStorage'), ONBOARD) === '1'; }

export function completeOnboard() {
  write(store('localStorage'), ONBOARD, '1');
  write(store('sessionStorage'), AT, null);
}

export function onboardAt() {
  try { return JSON.parse(read(store('sessionStorage'), AT) || 'null'); } catch { return null; }
}

export function setOnboardAt(value) { write(store('sessionStorage'), AT, value ? JSON.stringify(value) : null); }
