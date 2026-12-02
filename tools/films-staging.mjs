// P7 — the film and «حول كنيستنا» against the Staging Worker (docs/daily-bread/saints/P7-PROGRESS.md):
// the files in R2 (tools/film-upload.mjs, a sample), the admin's list, publish, the switches (Staging only, for the
// run), the public state, the lists / segments / teaser through the Worker (types, ranges, refused while off), one view,
// then the page itself in Chrome from this checkout (localhost, ?api= → Staging): the teaser, hls.js playback.
// Everything is put back as it was at the end. Never Production.
//   STAGING_KEYS_DIR=<folder with .staging-test-key.pem> node tools/films-staging.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createSign } from 'node:crypto';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib/gs.mjs';

const BASE = 'https://athanasios-api-staging.menazak-lab.workers.dev';
const ORIGIN = 'https://stathanasiosyouth.github.io';
const CLIENT_ID = '246924773718-38p45gji0ouvi7an4jdjsip3obmk6ve4.apps.googleusercontent.com';
const KEYS = process.env.STAGING_KEYS_DIR || join(ROOT, 'worker');
const PEM = readFileSync(join(KEYS, '.staging-test-key.pem'), 'utf8');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const F = '/films/hekayet-ab/v1/';
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(detail).slice(0, 400)));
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
async function call(method, path, body, token, extra = {}) {
  const t0 = Date.now();
  const headers = { origin: ORIGIN, ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...extra };
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null; try { json = JSON.parse(buf.toString('utf8')); } catch { /* a file */ }
  return { status: res.status, ms: Date.now() - t0, type, headers: res.headers, size: buf.length, text: type.includes('mpegurl') ? buf.toString('utf8') : '', body: json };
}
const P = google('loadtest@staging.invalid', 'loadtest-1');
const admin = (method, path, body) => call(method, '/v1/admin/' + path, body, P);

const before = Object.fromEntries(sql("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH')").map(r => [r.key, r.value]));
const filmBefore = sql("SELECT status FROM films WHERE slug = 'hekayet-ab'")[0];
console.log('Staging before:', JSON.stringify(before), 'film', JSON.stringify(filmBefore));

let server, browser;
try {
  // 1. the admin's list: the uploaded sample
  const list = await admin('GET', 'films');
  const film = list.body && list.body.films.find(f => f.slug === 'hekayet-ab');
  check('admin list: the film, its files counted', list.status === 200 && film && film.files > 0, list.body);
  const files = await admin('GET', 'films/hekayet-ab/files');
  check('admin files: master, 4 qualities, 2 teasers in R2', files.status === 200 && ['master.m3u8', 'teaser-720.mp4', 'teaser-480.mp4', 'v360/index.m3u8', 'v1080/index.m3u8'].every(k => files.body.files.some(([n]) => n === k)), files.body && files.body.files.length);

  // 2. while off: nothing is served
  check('switches off for the start', (await admin('POST', 'bread/settings', { films: false, church: false })).status === 200);
  const st0 = await call('GET', '/v1/films/state');
  check('state while off: church false, no film', st0.status === 200 && !st0.body.church && !st0.body.films && !st0.body.list.length, st0.body);
  const m0 = await call('GET', F + 'master.m3u8');
  check('master list refused while FILMS = 0', m0.status === 404 || m0.status === 403, m0.status);

  // 3. on (Staging only), published
  check('FILMS + OUR_CHURCH on (Staging only, for the run)', (await admin('POST', 'bread/settings', { films: true, church: true })).status === 200);
  const pub = await admin('POST', 'films/hekayet-ab', { status: 'published' });
  check('publish', pub.status === 200, pub.body);
  // each isolate keeps the state a minute (films.js TTL): wait it out, as a visitor would
  await new Promise(r => setTimeout(r, 65000));
  const st = await call('GET', '/v1/films/state');
  check('state: church, the film live with its version', st.status === 200 && st.body.church && st.body.films && st.body.list.some(f => f.slug === 'hekayet-ab' && f.ver === 'v1'), st.body);
  console.log('     GET state: ' + st.ms + ' ms');
  const m = await call('GET', F + 'master.m3u8');
  check('master list: the four qualities, mpegurl', m.status === 200 && /mpegurl/i.test(m.type) && ['v360', 'v540', 'v720', 'v1080'].every(q => m.text.includes(q + '/index.m3u8')), { s: m.status, t: m.type });
  const l = await call('GET', F + 'v720/index.m3u8');
  const init = (l.text.match(/URI="([^"]+)"/) || [])[1];
  const seg = (l.text.match(/^(seg_\d+\.m4s)$/m) || [])[1];
  check('720p list: its init and segments', l.status === 200 && init && seg, l.text.slice(0, 200));
  const i = await call('GET', F + 'v720/' + init);
  check('init: mp4, cached', i.status === 200 && /mp4/.test(i.type) && /max-age/.test(i.headers.get('cache-control') || ''), { s: i.status, t: i.type, c: i.headers.get('cache-control') });
  const s = await call('GET', F + 'v720/' + seg);
  check('segment: m4s', s.status === 200 && s.size > 10000, { s: s.status, t: s.type, n: s.size });
  console.log('     segment: ' + s.ms + ' ms, ' + s.size + ' B');
  const t = await call('GET', F + 'teaser-480.mp4', null, null, { range: 'bytes=0-1023' });
  check('teaser: a range (206, 1024 bytes)', t.status === 206 && t.size === 1024 && /bytes 0-1023\//.test(t.headers.get('content-range') || ''), { s: t.status, n: t.size, r: t.headers.get('content-range') });
  const bad = await call('GET', '/films/hekayet-ab/v1/../secret.txt');
  check('a path outside the film refused', bad.status >= 400, bad.status);

  // 4. one view (text/plain, as the page sends it)
  const v0 = sql("SELECT COALESCE(SUM(n), 0) AS n FROM film_views WHERE slug = 'hekayet-ab'")[0].n;
  const res = await fetch(BASE + '/v1/films/hekayet-ab/view', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'text/plain' }, body: '{}' });
  check('a view counted', res.status === 200 && sql("SELECT COALESCE(SUM(n), 0) AS n FROM film_views WHERE slug = 'hekayet-ab'")[0].n === v0 + 1, res.status);

  // 5. the page in Chrome, from this checkout, talking to Staging
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.webm': 'video/webm', '.m4a': 'audio/mp4', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
  server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(normalize(ROOT)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  }).listen(8080);
  const puppeteer = createRequire(join(ROOT, 'tools/package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', x => { if (x.type() === 'error' && !/Failed to load resource|favicon/.test(x.text())) errors.push(x.text()); });
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto('http://localhost:8080/our-church/?gate=0&api=' + encodeURIComponent(BASE), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.fp-big', { timeout: 30000 });
  check('the page: the film ready (no «قريبًا»)', !(await page.$('.fp-soon')));
  check('the teaser from Staging', (await page.$eval('.ak-tz__v', x => x.getAttribute('src'))) === BASE + F + 'teaser-480.mp4');
  await page.$eval('#film', n => n.scrollIntoView({ block: 'center' }));
  await new Promise(r => setTimeout(r, 2500));
  const skip = await page.$('[data-tz-skip]');
  if (skip) { await skip.click().catch(() => {}); await new Promise(r => setTimeout(r, 1200)); }
  await page.click('.fp-big');
  const played = await page.waitForFunction(() => { const x = document.querySelector('.fp-video'); return x && x.currentTime > 3; }, { timeout: 60000 }).then(() => true, () => false);
  check('the film plays through hls.js from Staging', played && (await page.evaluate(() => typeof window.Hls)) === 'function');
  const level = await page.evaluate(() => { const x = document.querySelector('.fp-video'); return x ? [x.videoWidth, x.videoHeight] : null; });
  console.log('     playing at ' + JSON.stringify(level));
  check('no page errors', errors.length === 0, errors);
}
catch (e) { check('run', false, String(e && e.stack || e)); }
finally {
  await browser?.close();
  server?.close();
  // everything back as it was
  await admin('POST', 'films/hekayet-ab', { status: filmBefore.status }).catch(() => {});
  await admin('POST', 'bread/settings', { films: before.FILMS === '1', church: before.OUR_CHURCH === '1' }).catch(() => {});
  const after = Object.fromEntries(sql("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH')").map(r => [r.key, r.value]));
  check('Staging switches back: ' + JSON.stringify(after), after.FILMS === before.FILMS && after.OUR_CHURCH === before.OUR_CHURCH, after);
}
console.log(failed ? `\n${failed} FAILED` : '\nall ok');
process.exit(failed ? 1 : 0);
