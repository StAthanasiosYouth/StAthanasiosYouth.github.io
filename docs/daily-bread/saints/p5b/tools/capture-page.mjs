// P5b: captures the LIVE member page /daily-bread/ AS BUILT IN P5 (the real page, the real Worker code on SQLite:
// tests/bread-world.mjs, the world tests/bread-occasions.e2e.mjs uses; generic test accounts, nothing leaves the
// machine) on occasion days, so the P5b preview puts its interaction bar inside the real «مناسبات كنيستنا» card:
//   patron   = 4 Dec 2026, Abu Sefein (25 Hatour), the «النهارده» screen, a program live
//   church   = the same day, the «كنيستنا» tab
//   diocese  = 14 June 2027, the diocese's feast (memorial look), the «النهارده» screen
//   bishop   = 9 June 2027, Bishop Hilarion's consecration: its card is put under the diocese's in the preview (a card that stays)
// The page's own identity effects are off (bread.fx = off), as in the e2e tests: the captured markup is the end state.
// Usage: node --experimental-sqlite --no-warnings docs/daily-bread/saints/p5b/tools/capture-page.mjs → p5b/page-shell.json
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..');
const ROOT = join(HERE, '..', '..', '..', '..', '..');
const imp = p => import(pathToFileURL(join(ROOT, p)).href);
const { startWorld, seedFor, prime, CHROME } = await imp('tests/bread-world.mjs');
const { dayAdd } = await imp('worker/src/bread/model.js');
const req = createRequire(join(ROOT, 'tools', 'package.json'));
const puppeteer = req('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const w = await startWorld({ sitePort: 4782, apiPort: 4783 });
const prog = await w.program({ dayNo: 5 });
const seed = seedFor(prog.id, 30, 4, 0);
await w.setting('BREAD_SAINTS', '1');
await w.setting('BREAD_OCCASIONS', '1');
const rv = await w.admin('GET', 'bread/saints/review');
const pub = await w.admin('POST', 'bread/saints/publish', { expect: rv.body.expect });
if (pub.status !== 200) throw new Error(JSON.stringify(pub.body));
const feast = (date, name, person, kind, word) => ({ date, name, word, url: 'https://st-takla.org/zJ/example.html', person, kind });
for (const [month, list] of [
  ['2026-12', [feast('2026-12-04', 'الشهيد العظيم أبي سيفين (فيلوباتير مرقوريوس)', 'mercurius', 'استشهاده', 'في مثل هذا اليوم استشهد القديس العظيم فيلوباتير مرقوريوس، المعروف بأبي سيفين.')]],
  ['2027-06', [feast('2027-06-14', 'الشهيد أباسخيرون القليني', 'abaskhiron', 'استشهاده', 'كلمة عن أباسخيرون.')]]
]) {
  const r = await w.admin('POST', 'bread/feasts', { month, feasts: list });
  if (r.status !== 200) throw new Error(JSON.stringify(r.body));
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
const out = { captured: new Date().toISOString().slice(0, 10), sizes: {} };

async function grab(viewport, day, path) {
  await w.startOn(prog.id, dayAdd(day, -4));
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(viewport);
  await page.setRequestInterception(true);
  page.on('request', r => (/workers\.dev/.test(r.url()) ? r.abort() : r.continue()));
  await prime(page, w.API, { seed, extra: { ['bread.joined.' + prog.id]: dayAdd(day, -4), 'bread.fx': 'off' } });
  const at = Date.parse(day + 'T09:00:00Z');
  await page.evaluateOnNewDocument(at => { const shift = at - Date.now(); const now = Date.now.bind(Date); Date.now = () => now() + shift; }, at);
  await page.goto(w.LOCAL + path, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.oc', { timeout: 20000 });
  await sleep(700);
  const r = await page.evaluate(() => ({
    htmlAttrs: Object.fromEntries([...document.documentElement.attributes].map(a => [a.name, a.value])),
    bodyClass: document.body.className,
    app: document.getElementById('app').innerHTML
  }));
  await ctx.close();
  // the world's own address → the repo root, as the preview serves it
  r.app = r.app.replaceAll(w.LOCAL + '/', '/').replaceAll(w.LOCAL, '');
  return r;
}

const SIZES = [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
for (const [name, vp] of SIZES) {
  out.sizes[name] = {
    patron: await grab(vp, '2026-12-04', '/daily-bread/?from=signin'),
    church: await grab(vp, '2026-12-04', '/daily-bread/?s=church'),
    diocese: await grab(vp, '2027-06-14', '/daily-bread/?from=signin'),
    bishop: await grab(vp, '2027-06-09', '/daily-bread/?from=signin')
  };
}
await browser.close();
await w.close();
writeFileSync(join(OUT, 'page-shell.json'), JSON.stringify(out, null, 1));
console.log('captured', Object.entries(out.sizes).map(([k, v]) => k + ': ' + Object.entries(v).map(([s, x]) => s + ' ' + x.app.length).join(', ')).join(' · '));
process.exit(0);
