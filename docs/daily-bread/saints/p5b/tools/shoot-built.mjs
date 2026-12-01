// P5b: the BUILT page in the same states and framing as the approved preview (tools/shoot.mjs), for p5b/compare.html.
// The real page on the real Worker code (tests/bread-world.mjs), both clocks on the occasion's day, the preview's
// sample counts and comments (generic test accounts; the counts set in the world's own SQLite).
// Usage: cd tools && node --experimental-sqlite --no-warnings ../docs/daily-bread/saints/p5b/tools/shoot-built.mjs
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..', '..');
const OUT = join(HERE, '..', 'built');
mkdirSync(OUT, { recursive: true });
const imp = p => import(pathToFileURL(join(ROOT, p)).href);
const { startWorld, seedFor, prime, CHROME } = await imp('tests/bread-world.mjs');
const { dayAdd } = await imp('worker/src/bread/model.js');
const { forgetOccasions } = await imp('worker/src/bread/talk.js');
const puppeteer = createRequire(join(ROOT, 'tools', 'package.json'))('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const realNow = Date.now.bind(Date);
const serverAt = day => { const shift = Date.parse(day + 'T09:00:00Z') - realNow(); Date.now = () => realNow() + shift; };

const w = await startWorld({ sitePort: 4792, apiPort: 4793 });
const prog = await w.program({ dayNo: 5 });
const seed = seedFor(prog.id, 30, 4, 0);
for (const k of ['BREAD_SAINTS', 'BREAD_OCCASIONS', 'BREAD_TALK']) await w.setting(k, '1');
forgetOccasions();
const rv = await w.admin('GET', 'bread/saints/review');
await w.admin('POST', 'bread/saints/publish', { expect: rv.body.expect });
await w.admin('POST', 'bread/feasts', { month: '2026-12', feasts: [{ date: '2026-12-04', name: 'الشهيد العظيم أبي سيفين (فيلوباتير مرقوريوس)', word: 'في مثل هذا اليوم استشهد القديس العظيم فيلوباتير مرقوريوس، المعروف بأبي سيفين.', url: 'https://st-takla.org/zJ/example.html', person: 'mercurius', kind: 'استشهاده' }] });

/* the preview's sample: comments by generic accounts, then the counts and times set as the preview shows them */
const ABU = 'occ:abusefeinmartyrdom:2026';
serverAt('2026-12-04');
const SAMPLE = [['مارينا عادل سمير', 'كل سنة وكنيستنا طيبة 🙏 يا أبو سيفين اشفع فينا وفي كل بيت في سفاجا', 5], ['بيتر مجدي رزق', 'ربنا يخلّي لنا كنيستنا وآباءنا، وكل سنة وانتو طيبين', 20], ['كيرلس نبيل فهمي', 'أول سنة أحضر التمجيد في الكنيسة بالليل… كان يوم حلو قوي', 60]];
for (const [name, text, mins] of SAMPLE.reverse()) {
  const m = await w.member();
  await w.h.db.prepare('UPDATE participants SET name = ? WHERE email = ?').bind(name, m.email).run();
  const r = await w.h.call('/v1/bread/talk/comment', { method: 'POST', body: { key: ABU, text }, headers: { authorization: 'Bearer ' + m.token } });
  if (r.status !== 200) throw new Error(JSON.stringify(r.body));
  await w.h.db.prepare('UPDATE bread_talk_comments SET created_ms = ? WHERE id = ?').bind(Date.parse('2026-12-04T09:00:00Z') - mins * 60000, r.body.comment.id).run();
}
await w.h.db.prepare('UPDATE bread_talk_posts SET r_love = 96, r_like = 71, r_pray = 52, r_care = 18, r_sad = 3, comments = 18 WHERE key = ?').bind(ABU).run();
const me = await w.member();

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
async function shoot(id, day, vp, k, { path = '/daily-bread/?from=signin', member = null, focus = '.ot', act = null } = {}) {
  serverAt(day);
  await w.startOn(prog.id, dayAdd(day, -4));
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(vp);
  await page.setRequestInterception(true);
  page.on('request', r => (/workers\.dev/.test(r.url()) ? r.abort() : r.continue()));
  await prime(page, w.API, { seed, member, extra: { ['bread.joined.' + prog.id]: dayAdd(day, -4), 'bread.fx': 'off' } });
  const at = Date.parse(day + 'T09:00:00Z');
  await page.evaluateOnNewDocument(at => { const shift = at - Date.now(); const now = Date.now.bind(Date); Date.now = () => now() + shift; }, at);
  await page.goto(w.LOCAL + path, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.ot', { timeout: 20000 });
  await sleep(500);
  if (act) await act(page);
  if (focus) await page.evaluate(sel => { const n = document.querySelector(sel); if (!n) return; const r = n.getBoundingClientRect(); scrollBy(0, r.top + r.height / 2 - innerHeight / 2 + 40); }, focus);
  await sleep(500);
  await page.screenshot({ path: join(OUT, `${id}-${k}.webp`), type: 'webp', quality: 86 });
  await ctx.close();
}
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  await shoot('01-bar', '2026-12-04', vp, k);
  // a long press (pointerdown held, then up): the five open, the focus stays
  await shoot('03-pick', '2026-12-04', vp, k, { act: async p => { await p.evaluate(() => document.querySelector('[data-ot-like]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(650); await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))); await p.waitForSelector('.ot-pick'); } });
  await shoot('04-comments', '2026-12-04', vp, k, { member: me, focus: null, act: async p => { await p.click('.ot-write'); await p.waitForSelector('.ot-sheet .ot-c'); await sleep(400); await p.evaluate(() => document.activeElement && document.activeElement.blur()); } });
  await shoot('05-comments-out', '2026-12-04', vp, k, { focus: null, act: async p => { await p.click('.ot__all'); await p.waitForSelector('.ot-sheet .ot-c'); } });
  await shoot('07-share', '2026-12-04', vp, k, { focus: null, act: async p => { await p.click('[data-ot-open="share"]'); await p.waitForSelector('.ot-share'); } });
  await shoot('11-past', '2026-12-05', vp, k, { focus: '.ot-was .oc__kicker' });
  await shoot('12-church-tab', '2026-12-04', vp, k, { path: '/daily-bread/?s=church' });
}
await browser.close();
await w.close();
Date.now = realNow;
console.log('built shots in', OUT);
process.exit(0);
