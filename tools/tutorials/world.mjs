// Stage 03 — the admin video tutorials: the studio's world.
//
// The REAL admin panel and the REAL public site, driven in Chrome, answered by the REAL Worker code on SQLite
// (worker/src on an in-memory D1, the same migrations) and the fake Apps Script world — the same harness as
// tools/guide-shots.mjs. Everything shown is demo data made here: no real member, servant, phone, e-mail,
// booking or message ever appears, nothing is sent (push and mail go to fakes), nothing touches production.
//
//   const studio = await openStudio();       // server + browser + demo data
//   const page = await studio.adminPage('d');  // signed in as «خادم تجريبي» (the primary admin)
//   const site = await studio.sitePage('m');   // the public site, reading the demo Worker
//   await studio.close();
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { generateKeyPairSync, createSign, createHmac } from 'node:crypto';
import { ROOT } from '../lib/gs.mjs';
import { createSiteServer, interceptGoogle, TEST_CLIENT } from '../lib/admin-server.mjs';
import { createWorld } from '../../tests/fakes/gas.mjs';
import { handle as workerHandle } from '../../worker/src/index.js';
import { resetAuthCaches, GOOGLE_JWKS_URL } from '../../worker/src/lib/auth.js';
import { migratedDb } from '../../worker/test/d1-sqlite.mjs';
import { fakeR2 } from '../../worker/test/helpers.mjs';
import { adminApi, scoredComp, wallAt } from '../../tests/fakes/comp.mjs';
import { compImportTick } from '../../worker/src/content/compdrafts.js';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');

export const SITE = 'https://stathanasiosyouth.github.io';
export const WORKER_URL = 'https://athanasios-api.menazak-lab.workers.dev';
export const ADMIN = 'demo.admin@example.com';
const SECRET = 's'.repeat(48);
const TIMING = { gisSlow: 700, gisFail: 2500, button: 3000, silent: 1500, slow: 900, fail: 8000, render: 8000, beat: 900, beatFail: 2500 };
// the admin's own breakpoint is 760 px (AdminHelp PHONE_MAX 759): the computer shots at 1440 × 900, the phone at 390 × 844
export const VIEWPORTS = {
  d: { width: 1440, height: 900, deviceScaleFactor: 2 },
  m: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
};
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/* the CSS the capture adds: no running animation between two pictures (the film draws its own motion) */
export const STILL_CSS = '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; caret-color: transparent !important; scroll-behavior: auto !important; } .intro, .p8intro { display: none !important; }';

export async function openStudio({ port = 4630, headless = true } = {}) {
  const LOCAL = `http://127.0.0.1:${port}`;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const JWK = { ...publicKey.export({ format: 'jwk' }), kid: 'e2e', alg: 'RS256', use: 'sig' };
  const jwksFetch = async url => {
    if (url !== GOOGLE_JWKS_URL) throw new Error('unexpected fetch ' + url);
    return new Response(JSON.stringify({ keys: [JWK] }), { headers: { 'cache-control': 'max-age=3600' } });
  };
  let who = ADMIN;
  let world;

  function issueToken(c) {
    const now = Math.floor(Date.now() / 1000);
    const full = { iss: 'https://accounts.google.com', aud: TEST_CLIENT, azp: TEST_CLIENT, sub: 'sub-' + c.email, email: c.email, email_verified: true, name: 'خادم تجريبي', iat: now, exp: now + 3600 };
    const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
    const head = b64({ alg: 'RS256', kid: 'e2e', typ: 'JWT' }) + '.' + b64(full);
    const token = head + '.' + createSign('RSA-SHA256').update(head).sign(privateKey).toString('base64url');
    world.idTokens.set(token, Object.fromEntries(Object.entries(full).map(([k, v]) => [k, typeof v === 'number' || typeof v === 'boolean' ? String(v) : v])));
    return token;
  }

  resetAuthCaches();
  const env = {
    ENVIRONMENT: 'test', ALLOWED_ORIGINS: SITE, GOOGLE_CLIENT_ID: TEST_CLIENT, LOG_SALT: 'salt', ADMIN_EMAILS: '', SYNC_SECRET: SECRET,
    DEVICE_KEY: 'k'.repeat(48), DB: migratedDb(), JOBS: { send: async () => {} }, COMPS_SOURCE: 'none', SITE_URL: SITE,
    PW_PEPPER: 'pepper', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp', ACCOUNT_PAD_MS: '0',
    PROOFS: fakeR2(), MEDIA: fakeR2(), FILMS: fakeR2(), TUTORIALS: fakeR2(), BOOK_SECRET: 'b'.repeat(40), TURNSTILE_SECRET: '1x0000000000000000000000000000000AA'
  };
  async function call(path, init) {
    const waits = [];
    const res = await workerHandle(new Request(WORKER_URL + path, init), env, { waitUntil: p => waits.push(p) }, { fetch: async (url, i) => {
      if (url === GOOGLE_JWKS_URL) return jwksFetch(url);
      // Turnstile: Cloudflare's always-pass test secret
      if (String(url).includes('challenges.cloudflare.com')) return new Response(JSON.stringify({ success: true }), { headers: { 'content-type': 'application/json' } });
      if (process.env.TUT_DEBUG) console.error('unexpected fetch', String(url).slice(0, 200), i && i.method);
      throw new Error('unexpected fetch ' + url);
    } });
    await Promise.all(waits);
    return res;
  }
  async function worker(request) {
    const url = request.url();
    // the public site's own content.json: the demo Worker's live revision (never the real file of the repo)
    if (url.split('?')[0] === SITE + '/content.json') {
      const res = await call('/v1/public/content', { method: 'GET' });
      return { status: res.status === 200 ? 200 : 404, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }, body: Buffer.from(await res.arrayBuffer()) };
    }
    // a library picture on the site: production copies it into the site's repository at publish; here it is read
    // straight from the demo bucket (nothing is pushed anywhere)
    if (url.startsWith(SITE + '/')) {
      const path = decodeURIComponent(new URL(url).pathname).replace(/^\//, '');
      const row = env.DB.raw.prepare('SELECT key FROM media_files WHERE site_path = ? OR site_path = ?').get(path, '/' + path);
      if (row) {
        const obj = await env.MEDIA.get(row.key);
        if (obj) {
          const body = Buffer.from(await new Response(obj.body).arrayBuffer());
          const type = /\.webp$/.test(path) ? 'image/webp' : /\.png$/.test(path) ? 'image/png' : /\.mp4$/.test(path) ? 'video/mp4' : 'image/jpeg';
          return { status: 200, headers: { 'content-type': type, 'cache-control': 'no-store' }, body };
        }
      }
      return null;
    }
    if (!url.startsWith(WORKER_URL + '/')) return null;
    const init = { method: request.method(), headers: request.headers() };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) init.body = request.postData() ?? (request.hasPostData() ? await request.fetchPostData() : undefined);
    if (init.body && String(init.body).includes('"fn":"apiPublish"')) {
      env.DB.raw.prepare('UPDATE media_files SET mirrored_ms = ? WHERE mirrored_ms IS NULL').run(Date.now());
    }
    const res = await call(url.slice(WORKER_URL.length), init);
    if (res.status >= 400 && process.env.TUT_DEBUG) console.error('worker', request.method(), url.slice(WORKER_URL.length), res.status, (await res.clone().text()).slice(0, 400), String(init.body || '').slice(0, 300));
    const headers = {};
    res.headers.forEach((v, k) => { headers[k] = v; });
    return { status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) };
  }

  env.DB.raw.exec(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${ADMIN}', 'خادم تجريبي', 'primary', 1, 0);
    UPDATE settings SET value = '1' WHERE key = 'ADMIN_PLATFORM';`);
  world = createWorld({ executeAs: 'USER_DEPLOYING' });
  world.as('menazakmena@gmail.com').gs.setup();
  world.properties.set('ADMIN_EMAILS', ADMIN + ',menazakmena@gmail.com');
  world.properties.set('SITE_URL', `${SITE}/`);
  world.properties.set('ADMIN_CLIENT_ID', TEST_CLIENT);
  // demo content (made-up, marked where a member could mistake it for real)
  world.gs.apiSaveItem('news', { id: 'news-aaaa1111', title: 'رحلة الصيف (مثال)', summary: 'سجّل اسمك قبل الخميس' });
  world.gs.apiSaveItem('news', { id: 'news-bbbb2222', title: 'مؤتمر الشباب (مثال)', summary: 'الجمعة الجاية الساعة ٦' });
  world.gs.apiSaveItem('notifications', { title: 'بوستر المؤتمر نزل (مثال)', type: 'important', target: 'https://example.org/poster' });
  world.as('');
  {
    const gcall = adminApi(world);
    gcall('apiCompSettings', { registry: true, wallet: true });
    scoredComp(gcall, { title: 'مسابقة تجريبية', slug: 'demo-quiz', description: 'مسابقة للتجربة', startAt: wallAt(world, -60), endAt: wallAt(world, 1440) });
  }
  world.properties.set('WORKER_SYNC_SECRET', SECRET);
  world.properties.set('ADMIN_PLATFORM', 'worker');
  world.gs.API_REQUEST_ = null;
  {
    const raw = JSON.stringify({ mode: 'apply', ...JSON.parse(JSON.stringify(world.gs.contentExportPayload_())) });
    const ts = String(Date.now());
    const sig = 'v1=' + createHmac('sha256', SECRET).update(ts + '.' + raw).digest('hex');
    const imp = await call('/v1/sync/content-import', { method: 'POST', body: raw, headers: { 'x-sync-ts': ts, 'x-sync-signature': sig } });
    if ((await imp.json()).state !== 'ok') throw new Error('content import failed');
    env.DB.raw.exec("UPDATE settings SET value = '1' WHERE key = 'CONTENT_DRAFTS'");
    const APPS = 'https://script.google.test/macros/s/demo/exec';
    env.APPS_SCRIPT_URL = APPS;
    world.properties.set('CONTENT_WRITER', 'worker');
    const appsFetch = async (url, init) => {
      if (url !== APPS) throw new Error('unexpected fetch ' + url);
      const reply = world.post(JSON.parse(init.body));
      delete reply.mime;
      return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
    };
    env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('COMP_IMPORT', 'apply', 0) ON CONFLICT(key) DO UPDATE SET value = 'apply'");
    const moved = await compImportTick(env, appsFetch);
    if (!moved || moved.state !== 'applied') throw new Error('demo competition move: ' + JSON.stringify(moved).slice(0, 300));
    env.DB.raw.exec("UPDATE draft_rows SET data = replace(data, 'menazakmena@gmail.com', '" + ADMIN + "')");
    env.DB.raw.exec("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'");
    env.DB.raw.exec("UPDATE settings SET value = '1' WHERE key = 'BOOKING_MODULE'; INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('BOOKING_MODULE', '1', 0, 't');");
    // two more demo servants with their presets (the team screen)
    const { PRESETS } = await import('../../worker/src/lib/perms.js');
    const day = 86400000;
    env.DB.raw.exec(`INSERT INTO admins (email, name, role, active, created_at, last_seen) VALUES
      ('servant.one@example.com', 'خادم الحجوزات', 'admin', 1, 0, ${Date.now() - 2 * day}),
      ('servant.two@example.com', 'خادم المحتوى', 'admin', 1, 0, ${Date.now() - 9 * day});`);
    const ins = env.DB.raw.prepare("INSERT INTO admin_grants (email, perm, scope, granted_by, granted_at) VALUES (?, ?, ?, 't', 0)");
    for (const [p, sc] of Object.entries(PRESETS.servant_bookings.grants)) ins.run('servant.one@example.com', p, sc);
    for (const [p, sc] of Object.entries(PRESETS.content_editor.grants)) ins.run('servant.two@example.com', p, sc);
  }

  const server = createSiteServer({
    world: { issueToken: c => issueToken(c), get github() { return world.github; } },
    config: () => ({ clientId: TEST_CLIENT, timing: TIMING, workerUrl: WORKER_URL, platform: 'worker', content: 'worker' }),
    claims: () => ({ email: who })
  });
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless, args: ['--font-render-hinting=none', '--disable-lcd-text', '--hide-scrollbars'] });
  const errors = [];

  async function preparePage(dev, context) {
    const page = await (context || await browser.createBrowserContext()).newPage();
    page.on('pageerror', e => errors.push(`[${dev}] ${e.message.slice(0, 200)}`));
    page.on('dialog', d => d.dismiss());
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: 'dark' }]);
    await page.evaluateOnNewDocument(() => {
      window.P = (sel, txt) => { const n = [...document.querySelectorAll(sel)].find(x => x.getClientRects().length && (!txt || x.textContent.replace(/\s+/g, ' ').trim() === txt || x.textContent.replace(/\s+/g, ' ').trim().endsWith(' ' + txt) || x.getAttribute('aria-label') === txt)); if (!n) throw new Error('no ' + sel + ' ' + (txt || '')); n.click(); return true; };
    });
    await interceptGoogle(page, { post: body => world.post(body) }, { site: { origin: SITE, local: LOCAL }, handle: worker, calls: [] });
    await page.setViewport(VIEWPORTS[dev]);
    return page;
  }

  return {
    env, world, call, browser, errors, SITE,
    setAdmin(email) { who = email; },
    /* the admin panel, signed in (the demo primary admin unless setAdmin chose another) */
    async adminPage(dev, { context } = {}) {
      // one signed-in panel at a time (a second live session would meet the first one's device check)
      if (this._admin) await this._admin.browserContext().close().catch(() => {});
      env.DB.raw.exec('DELETE FROM admin_sessions');
      const page = await preparePage(dev, context);
      this._admin = page;
      await page.goto(`${SITE}/admin/`, { waitUntil: 'networkidle0' });
      await page.waitForSelector('.gate[data-state="signin"] .gis-stub');
      await page.click('.gis-stub');
      await page.waitForFunction(() => window.A && A.state && A.state.draft && !document.getElementById('shell').hidden, { timeout: 25000 });
      await sleep(2200);
      await page.addStyleTag({ content: STILL_CSS });
      // the tutorials' own first-visit card never appears inside a tutorial
      await page.evaluate(() => { try { localStorage.setItem('athanasios-admin.tutorials.welcome', 'seen'); } catch { /* none */ } });
      return page;
    },
    /* the public site at a path */
    async sitePage(dev, path = '/', { context, setup } = {}) {
      const page = await preparePage(dev, context);
      // the site's own first-visit layers (intro, guides, tours, push invitation) stay closed: a member who knows the site
      await page.evaluateOnNewDocument(() => {
        try {
          if (sessionStorage.getItem('__tut')) return;
          sessionStorage.setItem('__tut', '1');
          sessionStorage.setItem('athanasios:intro', '1');
          localStorage.setItem('athanasios.intro.member.v1', '1');
          localStorage.setItem('athanasios.onboard.v1', '1');
          const keys = 'account bread church competition competitions event events games home join meeting my-bookings my-notify my-orders my-points my-profile my-results my-security my-support news points service services voice'.split(' ');
          localStorage.setItem('athanasios.guides.v1', JSON.stringify(Object.fromEntries(keys.map(k => [k, 999]))));
          localStorage.setItem('athanasios.spot.v1', JSON.stringify({ v: 999 }));
          localStorage.setItem('athanasios.spot.account.v1', JSON.stringify({ v: 999 }));
          localStorage.setItem('athanasios.push.v1', JSON.stringify({ visits: 1, nudges: 99, nudgedAt: Date.now(), hintPausedAt: Date.now() }));
          localStorage.setItem('athanasios.install.later', String(Date.now()));
        } catch { /* none */ }
      });
      if (setup) await setup(page);
      await page.goto(SITE + path, { waitUntil: 'networkidle0' }).catch(() => {});
      await sleep(1800);
      return page;
    },
    newContext: () => browser.createBrowserContext(),
    async close() {
      await browser.close().catch(() => {});
      await new Promise(resolve => server.close(resolve));
    }
  };
}

/* the demo poster pictures (made here, never a real one) */
export function demoFile(name) {
  return readFileSync(new URL('./assets/' + name, import.meta.url));
}
