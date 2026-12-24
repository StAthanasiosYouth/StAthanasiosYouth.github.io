// The opening's last screen (intro-card.js, «اعمل حساب» / «ادخل الموقع») on every phone and in every browser:
// the two buttons are always in the part of the screen the person sees, without a scroll, whatever bars the browser
// has (Brave's bottom bar hid them, 2026-12-24). A browser with bars is played by making 1vh count them, as phones do.
//
// Run: cd tools && node --test ../tests/intro-fit.e2e.mjs

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { ROOT } from '../tools/lib/gs.mjs';

const puppeteer = createRequire(`${ROOT}tools/package.json`)('puppeteer-core');
const PORT = Number(process.env.PORT || 4513);
const SHOTS = process.env.SHOTS || '';
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'
].find(existsSync);

/* the whole screen, in CSS px */
const PHONES = {
  'tiny 320x480': [320, 480], 'iPhone SE 1': [320, 568], 'small Android': [360, 640], 'iPhone SE 3': [375, 667],
  'Redmi 360x800': [360, 800], 'iPhone 13': [390, 844], 'the report 393x873': [393, 873], 'Galaxy A54': [412, 915],
  'iPhone Pro Max': [430, 932], 'fold, closed': [280, 653], 'fold, open': [673, 841], 'tablet': [768, 1024]
};
/* what the browser and the system take from it: bars that shrink the page, and one laid over it */
const BROWSERS = {
  'installed app': [0, 0], 'Chrome': [80, 0], 'Brave, top and bottom bars': [136, 0], 'Samsung Internet': [150, 0],
  'a tall bottom bar': [190, 0], 'a bar over the page': [80, 56]
};

let server, browser;
test.before(async () => {
  server = spawn(process.execPath, [`${ROOT}tools/serve.mjs`, String(PORT)], { stdio: 'pipe' });
  await new Promise(resolve => server.stdout.once('data', resolve));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
test.after(async () => { await browser?.close(); server?.kill(); });

async function welcome({ width, height, vh = height, over = 0, font = 1 }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  if (over) await page.evaluateOnNewDocument(px => {
    Object.defineProperty(VisualViewport.prototype, 'height', { get: () => innerHeight - px });
  }, over);
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (!request.url().endsWith('/assets/css/intro.css')) return request.continue();
    let css = readFileSync(`${ROOT}assets/css/intro.css`, 'utf8').replace(/(?<![\w.])(\d*\.?\d+)vh/g, (_, n) => `${n * vh / 100}px`);
    if (font !== 1) css += `.ic__col p, .ic__col a, .ic__col button { zoom: ${font}; }`;
    request.respond({ status: 200, contentType: 'text/css', body: css });
  });
  await page.goto(`http://localhost:${PORT}/?ic-freeze=9000`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ic__cta.is-on', { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise(r => setTimeout(r, 150));
  return { page, problems, close: () => context.close() };
}

const look = (page, over) => page.evaluate(over => {
  const seen = innerHeight - over, box = s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const brand = document.querySelector('.ic__brand'), root = document.querySelector('.ic');
  const buttons = [...document.querySelectorAll('.ic__row > *')].map(b => {
    const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { t: r.top, b: r.bottom, l: r.left, r: r.right, hit: hit === b };
  });
  const name = box('.ic__name'), cta = box('.ic__cta'), slogan = box('.ic__slogan'), logo = box('.ic__logo img');
  const plaques = [box('.ic__saint--athanasius'), box('.ic__saint--sefein')];
  return { seen, width: innerWidth, buttons, name, cta, slogan, logo, plaques, scroll: brand.scrollHeight - brand.clientHeight,
    air: root.style.getPropertyValue('--air'), cls: root.className };
}, over);

function usable(s, label) {
  for (const b of s.buttons) {
    assert.ok(b.hit, `${label}: nothing covers the button`);
    assert.ok(b.t >= 0 && b.b <= s.seen && b.l >= 0 && b.r <= s.width, `${label}: the button is in sight (${Math.round(b.b)} of ${s.seen})`);
  }
}

describe('every phone', { concurrency: 4 }, () => { for (const [phone, [width, screen]] of Object.entries(PHONES)) {
  test(`${phone}: the two buttons are in sight in every browser, with no scroll`, async () => {
    for (const [name, [bars, over]] of Object.entries(BROWSERS)) {
      const label = `${phone}, ${name}`, height = screen - bars;
      const { page, problems, close } = await welcome({ width, height, vh: screen, over });
      const s = await look(page, over);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label.replace(/\W+/g, '-')}.png` });
      if (process.env.SAY) console.log(label, `${width}x${s.seen}`, 'air', s.air, s.cls, 'scroll', s.scroll, 'slogan→card', Math.round(s.cta.t - s.slogan.b), 'plaque→name', Math.round(s.name.t - Math.max(...s.plaques.map(p => p.b))));
      usable(s, label);
      assert.ok(s.logo.t >= 0 && s.plaques.every(p => p.t >= 0), `${label}: the logo and the saints are there`);
      if (s.seen >= 480) assert.ok(s.cta.t >= s.slogan.b - 1, `${label}: the card covers no words`);
      // (wider than 4:5 the saints stand at the two sides)
      if (width / height <= 0.8 || width <= 480) assert.ok(s.name.t >= Math.max(...s.plaques.map(p => p.b)) - 1, `${label}: the name is clear of the saints' names`);
      // the scroll stays a small one: the pictures never leave
      if (s.seen >= 480) assert.ok(s.scroll <= 66, `${label}: a short scroll only (${s.scroll})`);
      await page.$eval('.ic__brand', el => { el.scrollTop = 1e4; });
      const end = await look(page, over);
      usable(end, `${label}, scrolled`);
      // a bar that covers the page and tells nobody: the scroll lifts the buttons over it
      assert.ok(s.buttons[0].b - end.buttons[0].b >= (s.scroll <= 66 ? 60 : 0), `${label}: the scroll lifts the buttons`);
      assert.deepEqual(problems, []);
      await close();
    }
  });
} });

test('a phone on its side, a bigger font, and a bar that comes later: still in sight', async () => {
  for (const [width, height] of [[568, 250], [640, 290], [844, 330], [915, 360]]) {
    const { page, close } = await welcome({ width, height, vh: height + 70 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/side-${width}.png` });
    usable(await look(page, 0), `${width}x${height}`);
    await close();
  }
  for (const font of [1.3, 1.6]) {
    const { page, close } = await welcome({ width: 360, height: 560, vh: 700, font });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/font-${font}.png` });
    usable(await look(page, 0), `font × ${font}`);
    await close();
  }
  const { page, close } = await welcome({ width: 393, height: 873 });
  for (const height of [700, 560, 800]) {
    await page.setViewport({ width: 393, height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await new Promise(r => setTimeout(r, 400));
    usable(await look(page, 0), `the bars changed: ${height}`);
  }
  await close();
});
