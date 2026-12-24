// Web push, site side: sw.js (what a push shows, where a tap goes),
// push-env.js (what this browser can do), the manifest and icons, the
// CSP vs. the vendored Firebase bundle, and the public config.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { ROOT, loadGs } from '../tools/lib/gs.mjs';
import { pushSupport, platformOf, loadMemo, saveMemo, shouldNudge, pushReplyOk, bellHint, MEMO_KEY } from '../assets/js/push-env.js';
import { buildPushVendor } from '../tools/build-push-vendor.mjs';

const require = createRequire(new URL('../tools/package.json', import.meta.url));
const sharp = require('sharp');
const ORIGIN = 'https://stathanasiosyouth.github.io';


/* =========================================================
   sw.js in a fake service-worker scope
========================================================= */

function worker({ windows = [] } = {}) {

  const listeners = {};
  const shown = [];
  const opened = [];
  const posted = [];
  const focused = [];
  let claimed = false;

  const clientList = windows.map(url => ({
    url,
    postMessage: message => posted.push({ url, message }),
    focus: async () => { focused.push(url); }
  }));

  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: () => {},
    registration: { showNotification: async (title, options) => { shown.push({ title, options }); } },
    clients: {
      claim: async () => { claimed = true; },
      matchAll: async () => clientList,
      openWindow: async url => { opened.push(url); }
    }
  };

  // «خبزنا اليومي»'s cache: answered requests go nowhere here
  const caches = { open: async () => ({ put: async () => {}, match: async () => null, keys: async () => [], delete: async () => true }) };
  const fetch = async () => { throw new Error('offline in the test'); };
  vm.runInNewContext(readFileSync(`${ROOT}sw.js`, 'utf8'), { self, URL, console, caches, fetch }, { filename: 'sw.js' });

  const fire = async (type, event) => {
    let waiting = null;
    listeners[type]({ ...event, waitUntil: promise => { waiting = promise; } });
    await waiting;
  };

  return {
    listeners, shown, opened, posted, focused,
    get claimed() { return claimed; },
    push: payload => fire('push', { data: payload === undefined ? null : { json: () => (typeof payload === 'string' ? JSON.parse(payload) : payload) } }),
    click: data => {
      const notification = { data, closed: false, close() { this.closed = true; } };
      return fire('notificationclick', { notification }).then(() => notification);
    }
  };

}


test('sw.js: push and taps, «خبزنا اليومي», and the site\'s own pages and files offline — the API, /admin/ and other sites are never answered', () => {
  const code = readFileSync(`${ROOT}sw.js`, 'utf8');
  const sw = worker();
  assert.deepEqual(Object.keys(sw.listeners).sort(), ['activate', 'fetch', 'install', 'message', 'notificationclick', 'push']);
  assert.doesNotMatch(code, /importScripts|firebase/);
  assert.match(code, /caches\.open\(BREAD_CACHE\)/);
  const answered = [];
  const ask = (url, { method = 'GET', referrer = '', mode = 'cors', range = false } = {}) => {
    let took = false;
    sw.listeners.fetch({ request: { url, method, referrer, mode, headers: new Headers(range ? { range: 'bytes=0-' } : {}) }, clientId: 'c1', respondWith: p => { took = true; Promise.resolve(p).catch(() => {}); } });
    if (took) answered.push(url);
    return took;
  };
  const O = ORIGIN;
  for (const url of [`${O}/daily-bread/x/`, `${O}/media/films/x.mp4`, `${O}/admin/admin-app.js`, `${O}/admin/guide.json`, 'https://athanasios-api.menazak-lab.workers.dev/v1/account/attendance', 'https://athanasios-api.menazak-lab.workers.dev/v1/public/content',
    'https://athanasios-api.menazak-lab.workers.dev/v1/bread/today', 'https://evil.example/daily-bread/']) {
    assert.equal(ask(url), false, url);
  }
  assert.equal(ask(`${O}/daily-bread/data/brd-0123456789/4.json`, { method: 'POST' }), false, 'never a POST');
  assert.equal(ask(`${O}/admin/`, { mode: 'navigate' }), false, 'the panel is never answered');
  assert.equal(ask(`${O}/assets/js/main.js`, { method: 'POST' }), false);
  assert.equal(ask(`${O}/assets/js/main.js`, { range: true }), false, 'a range goes to the network');
  for (const url of [`${O}/content.json`, `${O}/assets/js/main.js`, `${O}/assets/css/main.css`]) assert.equal(ask(url), true, url);
  for (const url of [`${O}/`, `${O}/account/`, `${O}/points/`]) assert.equal(ask(url, { mode: 'navigate' }), true, url);
  for (const url of [`${O}/daily-bread/`, `${O}/daily-bread/data/index.json`, `${O}/daily-bread/data/brd-0123456789/4.json`, `${O}/assets/js/bread/page.js`,
    `${O}/assets/css/bread.css`, `${O}/assets/fonts/amiri/amiri-arabic-400.woff2`, `${O}/assets/img/bread/logo-b.svg`,
    'https://athanasios-api.menazak-lab.workers.dev/v1/bread/file/index', 'https://athanasios-api.menazak-lab.workers.dev/v1/bread/file/brd-0123456789/12']) {
    assert.equal(ask(url), true, url);
  }
  assert.equal(ask(`${O}/assets/css/main.css`, { referrer: `${O}/daily-bread/` }), true, 'a site file for the section\'s page');
});

test('sw.js: range requests (206) and cache.put errors never fail live media playback', async () => {
  const putCalls = [];
  const listeners = {};
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: () => {},
    registration: { showNotification: async () => {} },
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async () => {} }
  };
  const caches = {
    open: async () => ({
      put: async (k, r) => {
        putCalls.push({ k, status: r.status });
        throw new TypeError("Failed to execute 'put' on 'Cache': Partial response (status code 206) is unsupported");
      },
      match: async () => null,
      keys: async () => [],
      delete: async () => true
    })
  };
  let nextResponse;
  const fetch = async () => nextResponse;
  vm.runInNewContext(readFileSync(`${ROOT}sw.js`, 'utf8'), { self, URL, console, caches, fetch }, { filename: 'sw.js' });

  // 1) Range request returning 206 Partial Content: must not call cache.put and must return the 206 response
  nextResponse = { ok: true, status: 206, clone: () => ({ status: 206 }) };
  let responded;
  listeners.fetch({
    request: { url: `${ORIGIN}/assets/media/bread/mercurius-open.m4a`, method: 'GET', referrer: `${ORIGIN}/our-church/`, headers: new Headers({ range: 'bytes=0-' }) },
    clientId: 'c1',
    respondWith: p => { responded = p; }
  });
  const res206 = await responded;
  assert.equal(res206.status, 206);
  assert.equal(putCalls.length, 0);

  // 2) Full 200 response where cache.put throws (e.g. quota): must still return the 200 response
  nextResponse = { ok: true, status: 200, clone: () => ({ status: 200 }) };
  listeners.fetch({
    request: { url: `${ORIGIN}/daily-bread/data/index.json`, method: 'GET', referrer: `${ORIGIN}/daily-bread/`, headers: new Headers() },
    clientId: 'c1',
    respondWith: p => { responded = p; }
  });
  const res200 = await responded;
  assert.equal(res200.status, 200);
  assert.equal(putCalls.length, 1);
});

test('sw.js: an FCM data message becomes an Arabic RTL notification with the item\'s link', async () => {
  const sw = worker();
  await sw.push({
    data: { id: 'notif-session-1', title: 'اجتماع الأحد الجديد 🔔', body: 'موضوع الأسبوع اتنشر.. مستنيينكم الأحد الساعة 8 ❤️', url: '/#meeting', tag: 'n-notif-session-1' },
    from: '824621770400', fcmMessageId: 'x'
  });
  assert.equal(sw.shown.length, 1);
  const { title, options } = sw.shown[0];
  assert.equal(title, 'اجتماع الأحد الجديد 🔔');
  assert.equal(options.body, 'موضوع الأسبوع اتنشر.. مستنيينكم الأحد الساعة 8 ❤️');
  assert.equal(options.dir, 'rtl');
  assert.equal(options.lang, 'ar');
  assert.equal(options.tag, 'n-notif-session-1', 'the same item twice replaces itself');
  assert.equal(options.renotify, false);
  assert.equal(options.icon, '/assets/img/icon-192.png');
  assert.equal(options.badge, '/assets/img/push-badge.png');
  // the installed site app's own address (manifest scope /index.html)
  assert.deepEqual({ ...options.data }, { url: '/index.html#meeting', id: 'notif-session-1' });
  assert.equal(options.image, undefined);
});

test('sw.js: pictures only from the site\'s own media; links only to the site\'s own deep links', async () => {
  const sw = worker();
  const show = async data => { await sw.push({ data }); return sw.shown.at(-1).options; };
  assert.equal((await show({ title: 'x', image: '/media/2026/img-af6b0c28.webp' })).image, '/media/2026/img-af6b0c28.webp');
  for (const image of ['https://evil.example/x.png', '//evil.example/x.png', '/media/../x.webp.svg', 'javascript:alert(1)', '/assets/x.svg']) {
    assert.equal((await show({ title: 'x', image })).image, undefined, image);
  }
  const url = async value => (await show({ title: 'x', url: value })).data.url;
  assert.equal(await url('/#news/news-aaaa1111'), '/index.html#news/news-aaaa1111');
  assert.equal(await url('/#activity/act-1'), '/index.html#activity/act-1');
  assert.equal(await url('/#notifications'), '/index.html#notifications');
  assert.equal(await url('/index.html#meeting'), '/index.html#meeting');
  // «خبزنا اليومي» (W5): the section's page itself (its intro plays on that load), never as a service page
  // P6: its own query stays (an occasion's card: ?s=church&o=<id>&y=<year>); anything else in it → the page alone
  assert.equal(await url('/daily-bread/?from=push'), '/daily-bread/?from=push');
  assert.equal(await url('/daily-bread/?s=church&o=abusefeinmartyrdom&y=2026&from=push'), '/daily-bread/?s=church&o=abusefeinmartyrdom&y=2026&from=push');
  assert.equal(await url('/daily-bread/?x=<script>'), '/daily-bread/');
  assert.equal(await url('/daily-bread/?u=https://evil.example/'), '/daily-bread/');
  assert.equal(await url('/#page/daily-bread'), '/index.html');
  for (const bad of ['https://evil.example/#meeting', 'javascript:alert(1)', '/admin/#meeting', '/#news/', '/#news/<x>', '/?x=1#settings', 42, null]) {
    assert.equal(await url(bad), '/index.html', String(bad));
  }
});

test('sw.js: an empty or broken push still shows something (Safari requires it)', async () => {
  const sw = worker();
  await sw.push(undefined);
  await sw.push('not json');
  await sw.push({ data: { title: '', body: 5, tag: 'x y' } });
  assert.equal(sw.shown.length, 3);
  for (const { title, options } of sw.shown) {
    assert.equal(title, 'أسرة البابا أثناسيوس - سفاجا');
    assert.equal(options.tag, 'athanasios');
    assert.equal(options.data.url, '/index.html');
  }
  // long text is cut, whitespace folded
  await sw.push({ data: { title: 'ع'.repeat(200), body: 'a\n\n b   c' } });
  assert.equal(sw.shown.at(-1).title.length, 80);
  assert.equal(sw.shown.at(-1).options.body, 'a b c');
});

test('sw.js: a tap brings the open site forward and lets its router open the item', async () => {
  const sw = worker({ windows: [`${ORIGIN}/admin/`, `${ORIGIN}/#news/old`] });
  const notification = await sw.click({ url: '/#news/news-aaaa1111' });
  assert.equal(notification.closed, true);
  assert.deepEqual(JSON.parse(JSON.stringify(sw.posted)), [{ url: `${ORIGIN}/#news/old`, message: { type: 'athanasios:open', url: `${ORIGIN}/index.html#news/news-aaaa1111` } }]);
  assert.deepEqual(sw.focused, [`${ORIGIN}/#news/old`]);
  assert.deepEqual(sw.opened, [], 'no second window, and never the admin');
});

test('sw.js: with no site window open, a tap opens the deep link', async () => {
  const sw = worker({ windows: [`${ORIGIN}/admin/`] });
  await sw.click({ url: '/#meeting' });
  assert.deepEqual(sw.opened, [`${ORIGIN}/index.html#meeting`]);
  const bare = worker();
  await bare.click(null);
  assert.deepEqual(bare.opened, [`${ORIGIN}/index.html`]);
});

test('sw.js and Push.gs agree: every link the server builds survives the worker', async () => {
  const gs = loadGs(['Push.gs']);
  const sw = worker();
  const targets = [null, { kind: 'meeting' }, { kind: 'news', id: 'news-aaaa1111' }, { kind: 'game', id: 'game-1' }, { kind: 'activity', id: 'act-1' }, { kind: 'url', url: 'https://x.com/' }];
  for (const target of targets) {
    const url = gs.pushUrl_(target);
    await sw.push({ data: { title: 'x', url } });
    // the same link, at the installed app's address
    assert.equal(sw.shown.at(-1).options.data.url, url.replace(/^\/(?=#|$)/, '/index.html'), JSON.stringify(target));
  }
  const message = gs.pushMessage_({ id: 'n1', title: 'x', message: 'y', target: null, image: { src: 'media/2026/img-af6b0c28.webp' } }, {});
  await sw.push({ data: message });
  assert.equal(sw.shown.at(-1).options.image, '/media/2026/img-af6b0c28.webp');
});


/* =========================================================
   push-env.js
========================================================= */

const UA = {
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  instagram: 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0 Mobile Safari/537.36 Instagram 350.0',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
};

function env(ua, { push = true, standalone = false, platform = '', touch = 0, secure = true } = {}) {
  const navigator = { userAgent: ua, platform, maxTouchPoints: touch, ...(push ? { serviceWorker: {} } : {}), ...(standalone ? { standalone: true } : {}) };
  return {
    navigator,
    isSecureContext: secure,
    matchMedia: () => ({ matches: standalone }),
    ...(push ? { PushManager: function () {}, Notification: function () {} } : {})
  };
}

test('push-env: what each browser is offered', () => {
  assert.equal(pushSupport(env(UA.androidChrome)), 'ok');
  assert.equal(pushSupport(env(UA.windows)), 'ok');
  // iPhone Safari tab: no Push API there — add to the Home Screen first
  assert.equal(pushSupport(env(UA.iphoneSafari, { push: false })), 'ios-install');
  assert.equal(pushSupport(env(UA.iphoneChrome, { push: false })), 'ios-safari');
  assert.equal(pushSupport(env(UA.ipad, { push: false, platform: 'MacIntel', touch: 5 })), 'ios-install');
  // the Home Screen app on iOS 16.4+: the Push API is there
  assert.equal(pushSupport(env(UA.iphoneSafari, { push: true, standalone: true })), 'ok');
  // Home Screen app on an older iOS: nothing to offer
  assert.equal(pushSupport(env(UA.iphoneSafari, { push: false, standalone: true })), 'unsupported');
  assert.equal(pushSupport(env(UA.instagram)), 'inapp');
  assert.equal(pushSupport(env(UA.windows, { secure: false })), 'unsupported');
  assert.equal(pushSupport(env(UA.windows, { push: false })), 'unsupported');
});

test('push-env: platform names match the server\'s list', () => {
  assert.equal(platformOf(env(UA.androidChrome)), 'android');
  assert.equal(platformOf(env(UA.iphoneSafari)), 'ios');
  assert.equal(platformOf(env(UA.ipad, { platform: 'MacIntel', touch: 5 })), 'ios');
  assert.equal(platformOf(env(UA.ipad, { platform: 'MacIntel', touch: 0 })), 'desktop');
  assert.equal(platformOf(env(UA.windows)), 'desktop');
  assert.equal(platformOf(env('Mozilla/5.0 (PlayStation)')), 'other');
  const gs = loadGs(['Push.gs']);
  assert.deepEqual([...gs.PUSH_PLATFORMS], ['android', 'ios', 'desktop', 'other']);
});

test('push-env: the invitation — from the second visit, at most twice, a week apart, never when on', () => {
  const now = Date.UTC(2026, 9, 11);
  const week = 7 * 86400000;
  assert.equal(shouldNudge({}, now), false, 'first visit');
  assert.equal(shouldNudge({ visits: 1 }, now), false);
  assert.equal(shouldNudge({ visits: 2 }, now), true);
  assert.equal(shouldNudge({ visits: 5, nudges: 1, nudgedAt: now - week + 1000 }, now), false);
  assert.equal(shouldNudge({ visits: 5, nudges: 1, nudgedAt: now - week }, now), true);
  assert.equal(shouldNudge({ visits: 9, nudges: 2, nudgedAt: 0 }, now), false);
  assert.equal(shouldNudge({ visits: 9, token: 'x' }, now), false);
});

test('push-env: the bell hint — only while push is off and could be turned on', () => {
  const now = Date.UTC(2026, 9, 11);
  const week = 7 * 86400000;
  const withPermission = (e, permission) => { e.Notification.permission = permission; return e; };
  const android = permission => withPermission(env(UA.androidChrome), permission);
  // not subscribed: dot + invitation
  assert.deepEqual(bellHint(android('default'), {}, now), { dot: true, invite: true });
  assert.deepEqual(bellHint(android('granted'), {}, now), { dot: true, invite: true }, 'allowed once, but no token here');
  // subscribed: nothing at all
  assert.deepEqual(bellHint(android('granted'), { token: 't' }, now), { dot: false, invite: false });
  // a token left over after the permission was reset: off again, so the hint is back
  assert.deepEqual(bellHint(android('default'), { token: 't' }, now), { dot: true, invite: true });
  // blocked, in-app, unsupported: nothing (no nagging where it can't be turned on)
  assert.deepEqual(bellHint(android('denied'), {}, now), { dot: false, invite: false });
  assert.deepEqual(bellHint(env(UA.instagram), {}, now), { dot: false, invite: false });
  assert.deepEqual(bellHint(env(UA.windows, { push: false }), {}, now), { dot: false, invite: false });
  // iPhone Safari tab: the hint leads to the Home Screen steps
  assert.deepEqual(bellHint(env(UA.iphoneSafari, { push: false }), {}, now), { dot: true, invite: true });
  // the bell opened / the pill dismissed: a quiet week (the dot stays), then once more
  assert.deepEqual(bellHint(android('default'), { hintPausedAt: now - 1000 }, now), { dot: true, invite: false });
  assert.deepEqual(bellHint(android('default'), { hintPausedAt: now - week }, now), { dot: true, invite: true });
});

test('push-env: the memo survives broken storage; requests and replies', () => {
  const store = new Map();
  const storage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(loadMemo(storage), {});
  saveMemo({ token: 't', at: 1 }, storage);
  assert.deepEqual(loadMemo(storage), { token: 't', at: 1 });
  store.set(MEMO_KEY, '{bad');
  assert.deepEqual(loadMemo(storage), {});
  store.set(MEMO_KEY, '[1]');
  assert.deepEqual(loadMemo(storage), {});
  assert.deepEqual(loadMemo({ getItem() { throw new Error('blocked'); } }), {});
  saveMemo({ a: 1 }, { setItem() { throw new Error('full'); } });
  assert.equal(pushReplyOk({ ok: true }), true);
  for (const reply of [null, {}, { ok: 'true' }, { ok: false, code: 'busy' }, 'ok']) assert.equal(pushReplyOk(reply), false);
  // main.js reads the same memo key without importing push-env.js
  assert.match(readFileSync(`${ROOT}assets/js/main.js`, 'utf8'), new RegExp(`const PUSH_MEMO = '${MEMO_KEY.replace(/\./g, '\\.')}'`));
});


/* =========================================================
   manifest, icons, page, config, vendor
========================================================= */

test('manifest: installable, standalone, Arabic RTL, every icon present at its size', async () => {
  const manifest = JSON.parse(readFileSync(`${ROOT}manifest.webmanifest`, 'utf8'));
  assert.equal(manifest.display, 'standalone', 'iPhone needs a Home Screen web app for push');
  // the site app is /index.html (same id as always): its scope must not hold /admin/, or
  // Android treats the admin pages as part of it and never installs the admin app
  assert.equal(manifest.start_url, '/index.html');
  assert.equal(manifest.scope, '/index.html');
  assert.equal(manifest.id, '/');
  assert.equal(manifest.dir, 'rtl');
  assert.equal(manifest.lang, 'ar');
  assert.ok(manifest.icons.some(i => i.purpose === 'maskable'));
  // one app name everywhere: the installed app, the iPhone's Home Screen, a notification's fallback title
  const NAME = 'أسرة البابا أثناسيوس - سفاجا';
  assert.equal(manifest.name, NAME);
  assert.equal(manifest.short_name, NAME);
  assert.match(readFileSync(`${ROOT}index.html`, 'utf8'), new RegExp(`<meta name="apple-mobile-web-app-title" content="${NAME}">`));
  assert.match(readFileSync(`${ROOT}sw.js`, 'utf8'), new RegExp(`const SITE_NAME = '${NAME}';`));
  for (const icon of manifest.icons) {
    const file = `${ROOT}${icon.src.slice(1).replace(/[?].*$/, "")}`;
    assert.ok(existsSync(file), icon.src);
    const meta = await sharp(file).metadata();
    assert.equal(`${meta.width}x${meta.height}`, icon.sizes, icon.src);
    assert.equal(meta.format, 'png');
  }
  const badge = await sharp(`${ROOT}assets/img/push-badge.png`).metadata();
  assert.equal(badge.width, 96);
  assert.equal(badge.hasAlpha, true);
});

test('index.html: links the manifest; the service worker is at the root (scope /)', () => {
  const html = readFileSync(`${ROOT}index.html`, 'utf8');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.ok(existsSync(`${ROOT}sw.js`));
  assert.match(readFileSync(`${ROOT}assets/js/push.js`, 'utf8'), /const SW_URL = '\/sw\.js';/);
  // the page never asks for permission by itself: only push.js, only inside enable()
  for (const file of ['main.js', 'bell.js', 'push-env.js']) {
    assert.doesNotMatch(readFileSync(`${ROOT}assets/js/${file}`, 'utf8'), /requestPermission/, file);
  }
  const push = readFileSync(`${ROOT}assets/js/push.js`, 'utf8');
  assert.equal(push.match(/requestPermission/g).length, 1);
  assert.match(push, /async function enable\(\) \{[\s\S]*?await Notification\.requestPermission\(\)/);
});

test('CSP allows exactly the hosts the Firebase bundle talks to; the bundle is current', async () => {
  const html = readFileSync(`${ROOT}index.html`, 'utf8');
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1];
  const connect = csp.split(';').map(s => s.trim().split(/\s+/)).find(([k]) => k === 'connect-src').slice(1);
  const vendor = readFileSync(`${ROOT}assets/vendor/firebase-messaging.js`, 'utf8');
  const hosts = [...new Set([...vendor.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/g)].map(m => m[1]))]
    .filter(host => !/github\.com$/.test(host));
  assert.deepEqual(hosts.sort(), ['fcmregistrations.googleapis.com', 'firebaseinstallations.googleapis.com']);
  for (const host of hosts) assert.ok(connect.includes(`https://${host}`), host);
  assert.doesNotMatch(vendor, /\beval\(|new Function\(/);
  const { code } = await buildPushVendor();
  // (a Windows checkout may turn its line ends into CRLF)
  assert.equal(vendor.replace(/\r\n/g, '\n'), code, 'assets/vendor/firebase-messaging.js is stale: cd tools && npm run build-push-vendor');
});

test('push config: the VAPID key is a real P-256 public key (a mistyped one makes FCM answer 401)', async () => {
  const { PUSH_CONFIG } = await import('../assets/js/push-config.js');
  const raw = Buffer.from(PUSH_CONFIG.vapidKey, 'base64url');
  assert.equal(raw.length, 65);
  assert.equal(raw[0], 4, 'uncompressed point');
  await crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
});

test('push config: public values only, no Apps Script, the same Worker as the admin and the map', () => {
  const config = readFileSync(`${ROOT}assets/js/push-config.js`, 'utf8');
  const worker = text => /https:\/\/athanasios-api\.menazak-lab\.workers\.dev/.exec(text)[0];
  // Phase 7: Apps Script retired
  assert.doesNotMatch(config, /script\.google/);
  assert.equal(worker(config), worker(readFileSync(`${ROOT}admin/config.js`, 'utf8')));
  // the map's routes moved to the Worker in Phase 6 Step 5, as push did in Step 4
  assert.equal(worker(config), worker(readFileSync(`${ROOT}assets/js/map-config.js`, 'utf8')));
  assert.doesNotMatch(config, /PRIVATE KEY|private_key|client_email|AAAA[\w-]{100,}/);
  // nothing secret anywhere on the public site or in the repo's apps-script code
  for (const file of ['assets/js/push.js', 'assets/js/push-env.js', 'sw.js', 'apps-script/Push.gs']) {
    assert.doesNotMatch(readFileSync(`${ROOT}${file}`, 'utf8'), /-----BEGIN PRIVATE KEY-----|"private_key"\s*:/, file);
  }
});

test('the site registers on the production Worker since the push cutover (push-config.js workerUrl)', async () => {
  const { PUSH_CONFIG } = await import('../assets/js/push-config.js');
  assert.equal(PUSH_CONFIG.workerUrl, 'https://athanasios-api.menazak-lab.workers.dev', 'never Staging, never a trailing slash');
  // Phase 7: Apps Script retired, no address of it left
  assert.equal(PUSH_CONFIG.apiUrl, undefined);
});
