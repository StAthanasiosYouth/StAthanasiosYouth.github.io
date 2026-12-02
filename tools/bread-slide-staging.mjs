// «خبزنا اليومي» home slide (owner 2026-12-03, docs/daily-bread/home-slide/) against the Staging Worker: the settings
// route takes the slide's place and the card switch, /v1/films/state hands them to the home, and the home page itself
// in Chrome from this checkout (localhost:8080, ?api= → Staging, the published files read from the Staging Worker as
// the mirror would serve them) puts the slide first / last / not at all. The switches are turned on for the run
// (Staging only) and everything is put back at the end. Never Production.
//   STAGING_KEYS_DIR=<folder with .staging-test-key.pem> node tools/bread-slide-staging.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createSign } from 'node:crypto';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib/gs.mjs';

const BASE = 'https://athanasios-api-staging.menazak-lab.workers.dev';
const ORIGIN = 'http://localhost:8080';
const CLIENT_ID = '246924773718-38p45gji0ouvi7an4jdjsip3obmk6ve4.apps.googleusercontent.com';
const KEYS = process.env.STAGING_KEYS_DIR || join(ROOT, 'worker');
const PEM = readFileSync(join(KEYS, '.staging-test-key.pem'), 'utf8');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const SLOGAN = 'كلمة تحيينا... وكنيسة تجمعنا';
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + String(JSON.stringify(detail)).slice(0, 400)));
  if (!ok) failed++;
}
function sql(command) {
  const r = spawnSync('npx', ['wrangler', 'd1', 'execute', 'athanasios-staging', '--remote', '--env', 'staging', '--json', '--command', `"${command}"`], { shell: true, encoding: 'utf8', cwd: join(ROOT, 'worker') });
  if (r.status !== 0) throw new Error('d1: ' + String(r.stderr).slice(0, 300));
  return JSON.parse(r.stdout)[0].results;
}
function google(email, sub) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'RS256', kid: 'staging-test', typ: 'JWT' }) + '.' + enc({ iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, email, email_verified: true, name: 'check', iat: now, exp: now + 3600 });
  return head + '.' + createSign('RSA-SHA256').update(head).sign(PEM).toString('base64url');
}
const P = google('loadtest@staging.invalid', 'loadtest-1');
async function admin(method, path, body) {
  const res = await fetch(BASE + '/v1/admin/' + path, { method, headers: { origin: ORIGIN, authorization: 'Bearer ' + P, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const state = () => fetch(BASE + '/v1/films/state', { headers: { origin: ORIGIN }, cache: 'no-store' }).then(r => r.json());
// each isolate keeps the state a minute: wait until it says what was saved, as a visitor would see it
async function until(want, label) {
  const t0 = Date.now();
  let s;
  while (Date.now() - t0 < 90000) {
    s = await state();
    if (JSON.stringify(s.bread) === JSON.stringify(want)) {
      console.log(`     state ${label} after ${Math.round((Date.now() - t0) / 1000)} s; a minute more for every isolate`);
      await new Promise(r => setTimeout(r, 65000));   // one isolate answered; the others keep theirs up to a minute
      return true;
    }
    await new Promise(r => setTimeout(r, 5000));
  }
  return check('state: ' + label, false, s.bread);
}

const KEYS_ON = ['BREAD_MODULE', 'BREAD_OCCASIONS', 'OUR_CHURCH', 'bread_slide', 'bread_home_card'];
const before = Object.fromEntries(sql(`SELECT key, value FROM settings WHERE key IN (${KEYS_ON.map(k => `'${k}'`).join(', ')})`).map(r => [r.key, r.value]));
console.log('Staging before:', JSON.stringify(before));

let server, browser;
try {
  // 1. the settings route: place and card, bad values refused
  check('a bad place refused', (await admin('POST', 'bread/settings', { slide: 'middle' })).body?.code === 'invalid');
  const on = await admin('POST', 'bread/settings', { module: true, occasions: true, church: true, slide: 'first', homeCard: true });
  check('on for the run (Staging only): the section, the occasions, the church; the slide first, the card on', on.status === 200 && on.body.settings?.slide === 'first' && on.body.settings?.homeCard === true, on.body);
  await until({ slide: 'first', card: true }, 'first + card');

  // 2. the home in Chrome, from this checkout, talking to Staging
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.webm': 'video/webm', '.m4a': 'audio/mp4', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // the published files, as the mirror would serve them on GitHub Pages: read from the Staging Worker
    const data = /^\/daily-bread\/data\/(.+)\.json$/.exec(p);
    if (data) {
      const r = await fetch(`${BASE}/v1/bread/file/${data[1]}`, { headers: { origin: ORIGIN } });
      res.writeHead(r.ok ? 200 : 404, { 'content-type': 'application/json' }); res.end(r.ok ? await r.text() : ''); return;
    }
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(normalize(ROOT)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    let body = readFileSync(file);
    if (file.endsWith('.html')) body = Buffer.from(body.toString().replace("connect-src 'self'", `connect-src 'self' ${BASE}`));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  }).listen(8080);
  const puppeteer = createRequire(join(ROOT, 'tools/package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const home = async (width = 390) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', x => { if (x.type() === 'error' && !/Failed to load resource|favicon/.test(x.text())) errors.push(x.text()); });
    await page.setViewport({ width, height: 844, isMobile: width < 700, hasTouch: width < 700 });
    await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('athanasios:intro', '1'); } catch { /* fine */ } });
    await page.goto(ORIGIN + '/?api=' + encodeURIComponent(BASE), { waitUntil: 'networkidle0', timeout: 60000 });
    await new Promise(r => setTimeout(r, 2000));
    const slides = await page.$$eval('.s2-sugg__track > *', l => l.map(s => (s.classList.contains('br-slide') ? 'bread' : s.dataset.kind || '?')));
    return { page, ctx, errors, slides };
  };

  let h = await home();
  check('home: the slide first, then the church\'s', h.slides[0] === 'bread' && h.slides[1] === 'church', h.slides);
  const text = h.slides.includes('bread') ? await h.page.$eval('.br-slide .featured__text', t => t.textContent) : '';
  check('home: the words (no program on Staging: the next occasion, or the slogan)', text === SLOGAN || /^نحب نفكّرك: /.test(text), text);
  console.log('     words: ' + text);
  check('home: the cover loads', h.slides.includes('bread') && await h.page.$eval('.br-slide .section-banner img', i => i.complete && i.naturalWidth > 0));
  check('home: no page errors', h.errors.length === 0, h.errors);
  await h.ctx.close();

  check('place: last, card off', (await admin('POST', 'bread/settings', { slide: 'last', homeCard: false })).status === 200);
  await until({ slide: 'last', card: false }, 'last + no card');
  h = await home(1280);
  check('home (desktop): the slide last', h.slides[h.slides.length - 1] === 'bread', h.slides);
  check('home: no card beside the greeting', !(await h.page.$('.br-home')));
  await h.ctx.close();

  check('place: off', (await admin('POST', 'bread/settings', { slide: 'off' })).status === 200);
  await until({ slide: 'off', card: false }, 'off');
  h = await home();
  check('home: no slide', !h.slides.includes('bread'), h.slides);
  await h.ctx.close();
}
catch (e) { check('run', false, String(e && e.stack || e)); }
finally {
  await browser?.close();
  server?.close();
  // everything back as it was (a place / card that was never set goes back to its default)
  await admin('POST', 'bread/settings', { slide: before.bread_slide || 'first', homeCard: before.bread_home_card !== '0', module: before.BREAD_MODULE === '1', occasions: before.BREAD_OCCASIONS === '1', church: before.OUR_CHURCH === '1' }).catch(() => {});
  const after = Object.fromEntries(sql(`SELECT key, value FROM settings WHERE key IN ('BREAD_MODULE', 'BREAD_OCCASIONS', 'OUR_CHURCH')`).map(r => [r.key, r.value]));
  check('Staging switches back: ' + JSON.stringify(after), ['BREAD_MODULE', 'BREAD_OCCASIONS', 'OUR_CHURCH'].every(k => after[k] === before[k]), after);
}
console.log(failed ? `\n${failed} FAILED` : '\nall ok');
process.exit(failed ? 1 : 0);
