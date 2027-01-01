// A whole Quiz played by stand-in players on the real runtime, photographed on the wall and on one phone.
//   node --no-warnings worker/scripts/games-show.mjs [players]      pictures: tools/.cache/games/show-*.png
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { start } from './games-local.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SITE = 'http://localhost:4788', OUT = ROOT + 'tools/.cache/games/';
const puppeteer = createRequire(ROOT + 'tools/package.json')('puppeteer-core');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const NAMES = ['كيرلس', 'مارينا', 'أبانوب', 'يوستينا', 'مينا', 'فيرونيا', 'بيشوي', 'مريم', 'توماس', 'دميانة', 'أنطونيوس', 'ساندرا', 'جورج', 'إيريني', 'مكاريوس', 'كارولين', 'فادي', 'مونيكا', 'بولا'].concat(Array.from({ length: 41 }, (_, i) => 'لاعب ' + (i + 20))).slice(0, (Number(process.argv[2]) || 12) - 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const api = await start({ port: 8794, origins: SITE });
const site = createServer(async (q, r) => { const p = new URL(q.url, SITE).pathname; try { const b = await readFile(join(ROOT, p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || TYPES['.html'] }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(4788);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const call = async (path, body, token) => (await fetch(api.url + '/v1/games' + path, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) })).json();
function device(code, token) {
  const d = { v: null, ws: new WebSocket(api.url.replace('http', 'ws') + '/v1/games/ws?code=' + code, { origin: SITE }) };
  d.ws.on('open', () => d.ws.send(JSON.stringify({ t: 'hello', token })));
  d.ws.on('message', m => { m = JSON.parse(m); if (m.t === 'state') d.v = m.v; else if (m.t === 'err') console.log('refused:', m.message); });
  d.act = a => d.ws.send(JSON.stringify({ t: 'act', n: 1, a }));
  return d;
}
try {
  const h = (await call('/host/signin', { username: api.username, password: api.password })).token;
  const { session } = await call('/host/sessions', { gameId: api.quizId, mode: 'solo', phone: process.env.PHONE }, h);
  const host = device(session.code, (await call(`/host/sessions/${session.id}/ticket`, { role: 'host' }, h)).token);
  const shown = await call(`/host/sessions/${session.id}/ticket`, { role: 'display' }, h);
  const open = async (path, view) => {
    const page = await (await browser.createBrowserContext()).newPage();
    page.on('pageerror', e => console.log(path, e.message)); page.on('console', m => ['error', 'warn'].includes(m.type()) && console.log(path, m.text()));
    await page.setViewport(view); await page.evaluateOnNewDocument(u => localStorage.setItem('athanasios.book.api', u), api.url.replace('127.0.0.1', 'localhost')); await page.goto(SITE + path); return page;
  };
  const wall = await open(`/games/screen/#${shown.code}.${shown.token}`, { width: 1920, height: 1080 });
  const phone = await open('/games/?c=' + session.code, { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const shot = async (name, wait = 2200) => { await sleep(wait); await Promise.all([wall.screenshot({ path: `${OUT}show-${name}-wall.png` }), phone.screenshot({ path: `${OUT}show-${name}-phone${process.env.PHONE ? '-' + process.env.PHONE : ''}.png` })]); };
  await phone.waitForSelector('[name=name]'); await shot('0-door', 1500);
  const film = process.env.FILM ? await wall.screencast({ path: OUT + 'show.webm', fps: 30 }) : null;
  const bots = [];
  for (const name of NAMES) bots.push(device(session.code, (await call('/join', { code: session.code, name })).token));
  await phone.type('[name=name]', 'مهرائيل'); await phone.click('button[type=submit]');
  await shot('1-lobby', 4200);
  const until = async step => { for (let i = 0; i < 400 && host.v?.game?.step !== step; i++) await sleep(25); if (host.v?.game?.step !== step) throw new Error('never ' + step); };
  host.act({ type: 'start' });
  for (let q = 0; q < 3; q++) {
    if (!q) await shot('2-read', 1600);
    await until('ask'); if (!q) await shot('3-ask', 1500);
    const g = host.v.game;
    bots.forEach((b, i) => setTimeout(() => b.act({ type: 'pick', choice: (i * 7 + q) % 10 < 7 ? g.right : (g.right + 1 + i % (g.n - 1)) % g.n, ms: 1e6 }), 120 + ((i * 5 + q * 3) % 12) * 190));
    await sleep(900); await phone.evaluate(r => document.querySelectorAll('button.qz-tile, button.qz-sign')[r].click(), q === 1 ? (g.right + 1) % g.n : g.right);
    await until('shown'); await shot('4' + 'abc'[q] + '-shown', 2600);
    host.act({ type: 'next' });
    if (q < 2) { await until('board'); await shot('5-board', q ? 3800 : 800); host.act({ type: 'next' }); }
  }
  await until('podium'); await shot('6-podium', 5200);
  await film?.stop();
} catch (e) { console.log(e); } finally { await browser.close(); site.close(); await api.stop(); }
process.exit(0);
