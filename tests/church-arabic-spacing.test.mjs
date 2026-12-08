// «حول كنيستنا»: no rule on the page sets a non-zero letter-spacing. Chrome turns Arabic ligatures off at any
// non-zero spacing, so Aref Ruqaa titles drew plain shapes and then snapped into their joined forms as an entrance
// animation eased the spacing back to 0 — the owner saw it as the font changing (2026-12-08, «أبونا القمص إبراهيم»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../assets/css/our-church/', import.meta.url);

test('the church page never spaces its letters', () => {
  const found = [];
  for (const name of readdirSync(DIR).filter(n => n.endsWith('.css'))) {
    const css = readFileSync(new URL(name, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/letter-spacing\s*:\s*([^;}]+)/g)) {
      if (!/^(0|0px|0em|normal)\s*$/.test(m[1].trim())) found.push(`${name}: letter-spacing: ${m[1].trim()}`);
    }
    if (/transition[^;}]*letter-spacing/.test(css)) found.push(`${name}: a transition animates letter-spacing`);
  }
  assert.deepEqual(found, []);
});
