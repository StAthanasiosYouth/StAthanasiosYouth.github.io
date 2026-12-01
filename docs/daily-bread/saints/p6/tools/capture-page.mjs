// P6: captures the LIVE member page /daily-bread/ «إعداداتي» (?s=reminders) AS BUILT (the real page on the real Worker
// code, SQLite: tests/bread-world.mjs; generic test data, nothing leaves the machine), so the P6 preview adds its new
// card «إشعارات تانية» inside the real screen. 4 Dec 2026 (Abu Sefein's day), a program live.
// Usage: node --experimental-sqlite --no-warnings docs/daily-bread/saints/p6/tools/capture-page.mjs → p6/page-shell.json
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
const puppeteer = createRequire(join(ROOT, 'tools', 'package.json'))('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const w = await startWorld({ sitePort: 4792, apiPort: 4793 });
const prog = await w.program({ dayNo: 5 });
const seed = seedFor(prog.id, 30, 4, 0);
await w.setting('BREAD_SAINTS', '1');
await w.setting('BREAD_OCCASIONS', '1');
const rv = await w.admin('GET', 'bread/saints/review');
const pub = await w.admin('POST', 'bread/saints/publish', { expect: rv.body.expect });
if (pub.status !== 200) throw new Error(JSON.stringify(pub.body));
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
  await page.waitForSelector('.br-h1', { timeout: 20000 });
  await sleep(700);
  const r = await page.evaluate(() => ({
    htmlAttrs: Object.fromEntries([...document.documentElement.attributes].map(a => [a.name, a.value])),
    bodyClass: document.body.className,
    app: document.getElementById('app').innerHTML
  }));
  await ctx.close();
  r.app = r.app.replaceAll(w.LOCAL + '/', '/').replaceAll(w.LOCAL, '');
  return r;
}

for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  out.sizes[name] = { reminders: await grab(vp, '2026-12-04', '/daily-bread/?s=reminders') };
}
await browser.close();
await w.close();
writeFileSync(join(OUT, 'page-shell.json'), JSON.stringify(out, null, 1));
console.log('captured', Object.entries(out.sizes).map(([k, v]) => k + ' ' + v.reminders.app.length).join(' · '));
process.exit(0);
