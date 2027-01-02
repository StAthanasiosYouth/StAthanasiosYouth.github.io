// A whole Quiz filmed from its three sides at once: the host's console, one phone, the projector (a computer with two screens).
//   node --no-warnings worker/scripts/games-views.mjs       films and pictures: tools/.cache/games/view-*
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { start } from './games-local.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SITE = 'http://localhost:4789', OUT = ROOT + 'tools/.cache/games/view-';
const puppeteer = createRequire(ROOT + 'tools/package.json')('puppeteer-core');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const NAMES = ['كيرلس', 'مارينا', 'أبانوب', 'يوستينا', 'مينا', 'فيرونيا', 'بيشوي', 'مريم', 'توماس', 'دميانة', 'جورج'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(ROOT + 'tools/.cache/games', { recursive: true });
const api = await start({ port: 8795, origins: SITE }), local = api.url.replace('127.0.0.1', 'localhost');
const site = createServer(async (q, r) => { const p = new URL(q.url, SITE).pathname; try { const b = await readFile(join(ROOT, p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || TYPES['.html'] }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(4789);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--screen-info={1440x900}{1440,0 1920x1080}'] });
const call = async (path, body) => (await fetch(api.url + '/v1/games' + path, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const text = (p, w) => p.waitForFunction(x => document.body.textContent.includes(x), { timeout: 15000 }, w);
const films = [];
try {
  await (await browser.target().createCDPSession()).send('Browser.grantPermissions', { origin: SITE, permissions: ['windowManagement'] });
  const open = async (ctx, path, view) => { const p = await ctx.newPage(); p.on('pageerror', e => console.log(path, e.message)); p.on('console', m => m.type() === 'error' && console.log(path, m.text())); await p.setViewport(view); await p.evaluateOnNewDocument(u => localStorage.setItem('athanasios.book.api', u), local); await p.goto(SITE + path); return p; };
  const shot = (p, name) => p.screenshot({ path: `${OUT}${name}.png` });
  const host = await open(browser.defaultBrowserContext(), '/games/host/', { width: 1440, height: 810 });
  const click = async w => { const b = await host.waitForFunction(x => [...document.querySelectorAll('#gm button:not(:disabled)')].find(n => n.textContent.trim().startsWith(x)), { timeout: 20000 }, w); await b.click(); };
  await text(host, 'إدارة الألعاب'); await host.type('[name=username]', api.username); await host.type('[name=password]', api.password); await host.click('#gm button[type=submit]');
  await text(host, 'الألعاب الجاهزة'); await sleep(900); await shot(host, 'host-1-games');
  await (await host.evaluateHandle(() => [...document.querySelectorAll('.hc-game')].find(g => g.textContent.includes('إسكندرية')).querySelector('button'))).click();
  await text(host, 'يظهر إيه'); await sleep(900); await shot(host, 'host-2-setup');
  await click('افتح الجلسة'); await text(host, 'أنهي واحدة'); await sleep(2500); await shot(host, 'host-3-screens');
  const code = (await host.$eval('.hc-code bdi', n => n.textContent)).trim();
  const phone = await open(await browser.createBrowserContext(), '/games/?c=' + code, { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await phone.waitForSelector('[name=name]');
  const born = new Promise(r => browser.on('targetcreated', async t => { if (t.type() === 'page') r(await t.page()); }));
  films.push(await host.screencast({ path: OUT + 'host.webm', fps: 25 }), await phone.screencast({ path: OUT + 'phone.webm', fps: 25, scale: .75 }));
  await sleep(1200); await click('الشاشة التانية');
  const wall = await born; await wall.setViewport({ width: 1920, height: 1080 }); await text(wall, 'مستنيين أول');
  const bots = [];
  for (const name of NAMES) {
    const { token } = await call('/join', { code, name }), d = { v: null, ws: new WebSocket(api.url.replace('http', 'ws') + '/v1/games/ws?code=' + code, { origin: SITE }) };
    d.ws.on('open', () => d.ws.send(JSON.stringify({ t: 'hello', token }))); d.ws.on('message', m => { m = JSON.parse(m); if (m.t === 'state') d.v = m.v; });
    bots.push(d); await sleep(150);
  }
  await phone.type('[name=name]', 'مهرائيل', { delay: 90 }); await phone.click('button[type=submit]'); await text(phone, 'إنت جوه'); await sleep(2200);
  await shot(host, 'host-4-lobby'); await click('ابدأ اللعبة');
  const right = [0, 1, 0], n = [4, 4, 3];
  for (let q = 0; q < 3; q++) {
    await phone.waitForSelector('button.qz-sign', { timeout: 15000 });
    bots.forEach((b, i) => setTimeout(() => b.ws.send(JSON.stringify({ t: 'act', n: 1, a: { type: 'pick', choice: (i * 7 + q) % 10 < 7 ? right[q] : (right[q] + 1) % n[q], ms: 1e6 } })), 900 + ((i * 5 + q * 3) % 11) * 260));
    if (!q) {
      await sleep(2600); await shot(host, 'host-5-ask');
      await phone.click('.qz-sign--0');
    } else { await sleep(1500); await phone.click('.qz-sign--' + (q === 1 ? 2 : right[q])); }
    await host.waitForFunction(() => document.querySelector('.hc-bar .gm-btn--main')?.textContent.startsWith('اعرض'), { timeout: 25000 }); await sleep(1800);
    if (!q) { await sleep(1500); await shot(host, 'host-6-shown'); }
    await click('اعرض');
    if (q < 2) { await text(wall, 'النقط دلوقتي'); await sleep(3600); if (q) await shot(host, 'host-7-board'); await click('السؤال اللي بعده'); }
  }
  await text(wall, 'وصلوا المينا'); await sleep(4800); await shot(host, 'host-8-podium');
} catch (e) { console.log(String(e.stack).split('\n').filter(l => /Error|games-views/.test(l)).join(' ')); for (const p of await browser.pages()) console.log(p.url(), (await p.evaluate(() => document.body.innerText)).slice(0, 300)); } finally { for (const f of films) await f.stop().catch(() => {}); await browser.close(); site.close(); await api.stop(); }
process.exit(0);
