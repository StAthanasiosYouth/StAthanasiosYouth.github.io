// The page the Android app is downloaded from (/app/): what it names is there, its rules hold, and it tells no version of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('app/index.html'), css = read('assets/css/app.css'), main = read('assets/js/app/main.js'), get = read('assets/js/app/get.js');

test('every file the page names is in the site, and every picture made for it is used', () => {
  const named = [...html.matchAll(/(?:src|href)="\.\.\/([^"#]+\.[a-z0-9]+)"/g)].map(m => m[1]);
  for (const f of named) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
  // the home's own slide for the app uses the home-slide ones
  const slide = readFileSync(new URL('../assets/js/app/home-slide.js', import.meta.url), 'utf8');
  const inSlide = f => /^home-slide-\d+\.webp$/.test(f) && slide.includes('assets/img/app/home-slide-') && slide.includes(f.slice('home-slide-'.length));
  for (const f of readdirSync(new URL('../assets/img/app/', import.meta.url))) assert.ok(html.includes(`assets/img/app/${f}`) || inSlide(f), `${f} is not used`);
});

test('nothing written in the page breaks its own content policy', () => {
  assert.doesNotMatch(html, /\sstyle="|\son[a-z]+="|<style|<script(?![^>]*\ssrc=)/);
});

test('it plays no film, and stands still for who asked for less motion', () => {
  assert.doesNotMatch(html, /<video|<iframe/);
  assert.match(main, /prefers-reduced-motion: reduce/);
  assert.match(css, /^\.live \.stage \{ position: sticky/m);
});

test('the version, its size and its file come from the server only', () => {
  assert.match(get, /\/v1\/app\/latest/);
  assert.doesNotMatch(html, /\.apk"/);
  assert.equal(html.match(/data-get/g).length, 3);
});

test('the places on the page the menu goes to', () => {
  for (const [, id] of html.matchAll(/href="#([a-z]+)"/g)) assert.match(html, new RegExp(`id="${id}"`));
});
