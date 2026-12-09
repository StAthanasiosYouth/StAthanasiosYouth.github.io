// Stage 03 — the admin's tutorial videos in the real panel (AdminTutorials.html + AdminHelp.html), in Chrome, against the
// REAL Worker on SQLite (the tutorials studio world, demo data): the bubble lists only the films that exist for that screen,
// the player picks the computer / phone version by the panel's width and follows a resize, the manual switch, closing the
// player leaves an open editor with its typed text, «مركز الشروحات», and an admin without the permission gets no link.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/admin-tutorials.e2e.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';
import { useCatalog } from '../worker/src/tutorials/tutorials.js';

const CAT = {
  v: 1,
  cats: [{ key: 'start', title: 'البداية' }, { key: 'content', title: 'المحتوى' }, { key: 'events', title: 'الفعاليات والحجوزات' }],
  items: [
    { id: 'welcome', cat: 'start', title: 'مرحبًا بيك في لوحة الإدارة', perm: [], welcome: true, ctx: ['home'], guide: 'navigate', files: { d: { ver: 'w1', duration: 61, bytes: 3000 }, m: { ver: 'w2', duration: 64, bytes: 3000 } } },
    { id: 'news-edit', cat: 'content', title: 'إزاي تكتب خبر', perm: ['content.edit'], ctx: ['news', 'sheet:news-edit'], guide: 'news-edit', files: { d: { ver: 'n1', duration: 70, bytes: 3000 }, m: { ver: 'n2', duration: 72, bytes: 3000 } } },
    { id: 'event-new', cat: 'events', title: 'فعالية جديدة', perm: ['events.add'], ctx: ['events'], guide: 'events', files: { d: { ver: 'e1', duration: 50, bytes: 3000 } } }
  ]
};

let s;
test.before(async () => {
  useCatalog(CAT);
  s = await openStudio({ port: 4630 + Math.floor(Math.random() * 300) });
  for (const t of CAT.items) for (const [dev, f] of Object.entries(t.files)) {
    await s.env.TUTORIALS.put(`tutorials/${t.id}/${dev}/${f.ver}/film.mp4`, new Uint8Array(3000));
    await s.env.TUTORIALS.put(`tutorials/${t.id}/${dev}/${f.ver}/poster.webp`, new Uint8Array(200));
  }
});
test.after(async () => { useCatalog(); await s?.close(); });

const src = page => page.evaluate(() => document.querySelector('dialog.tplay video')?.getAttribute('src') || '');

test('the bubble: only real films for the screen; the player follows the width; closing keeps the editor', async () => {
  const a = await s.adminPage('d');
  // the news screen: its film in the bubble, never «قريبًا»
  await a.evaluate(() => A.go('content', 'news'));
  await sleep(900);
  await a.click('#help-open');
  await a.waitForSelector('.vpop .tcard[data-id="news-edit"]', { timeout: 8000 });
  const bubble = await a.evaluate(() => document.querySelector('.vpop').textContent);
  assert.doesNotMatch(bubble, /قريب/);
  assert.equal(await a.$$eval('.vpop .tcard', n => n.length), 1, 'only the film of this screen');
  // an editor with typed text, then the film from the editor's own video icon
  await a.keyboard.press('Escape');
  await a.evaluate(() => P('button', 'خبر'));
  await a.waitForSelector('dialog.sheet[open]');
  await a.type('dialog.sheet[open] input[placeholder="بيظهر على الكارت"]', 'نص لسه ما اتحفظش');
  await a.click('dialog.sheet[open] .vhelp');
  await a.waitForSelector('.vpop .tcard[data-id="news-edit"]');
  await a.click('.vpop .tcard[data-id="news-edit"]');
  await a.waitForSelector('dialog.tplay[open]');
  assert.match(await src(a), /\/tut\/news-edit\/d\/\d+\/[0-9a-f]{36}\/film\.mp4$/, 'the computer version at 1440 px');
  assert.equal(await a.$eval('dialog.tplay', d => d.dataset.device), 'd');
  // the file itself is served (signed link) as video, never indexable
  // (read from the Worker directly: a <video> needs no CORS, so the route sends none)
  const r = await s.call(new URL(await src(a)).pathname, { method: 'GET' });
  const head = [r.status, r.headers.get('content-type'), r.headers.get('x-robots-tag')];
  assert.equal(head[0], 200); assert.equal(head[1], 'video/mp4'); assert.match(head[2], /noindex/);
  // a narrow window: the phone version, same film
  await a.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await sleep(700);
  assert.match(await src(a), /\/tut\/news-edit\/m\//, 'resize → the phone version');
  // the manual switch wins over the width
  await a.click('dialog.tplay .tplay__devbtn[data-device="d"]');
  assert.match(await src(a), /\/tut\/news-edit\/d\//);
  await a.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await sleep(500);
  // close: the editor is still open with its text, and the film stopped loading
  await a.click('dialog.tplay .tplay__close');
  await sleep(300);
  assert.equal(await src(a), '');
  assert.equal(await a.$eval('dialog.sheet[open] input[placeholder="بيظهر على الكارت"]', i => i.value), 'نص لسه ما اتحفظش');
  assert.deepEqual(s.errors, []);
});

test('«مركز الشروحات»: the welcome film and the sections, each film with its poster', async () => {
  const a = await s.adminPage('d');
  await a.evaluate(() => A.tutorialsCenter());
  await a.waitForSelector('dialog.tcenter[open] .tcard');
  const ids = await a.$$eval('dialog.tcenter .tcard', n => n.map(x => x.dataset.id));
  assert.deepEqual(ids, ['welcome', 'news-edit', 'event-new']);
  assert.equal(await a.$$eval('dialog.tcenter .tcard img', n => n.every(i => /\/tut\/.+\/poster\.webp$/.test(i.getAttribute('src')))), true);
  // a film with only a computer version plays it on a phone too
  await a.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await a.click('dialog.tcenter .tcard[data-id="event-new"]');
  await a.waitForSelector('dialog.tplay[open]');
  assert.match(await src(a), /\/tut\/event-new\/d\//);
  assert.equal(await a.$eval('dialog.tplay .tplay__seg', n => n.hidden), true, 'no switch with one version');
});

test('the home: the welcome card once, «بعدين» hides it', async () => {
  const a = await s.adminPage('d');
  await a.evaluate(() => { localStorage.removeItem('athanasios-admin.tutorials.welcome'); A.go('home'); });
  await a.waitForSelector('.twelcome', { timeout: 8000 });
  await a.evaluate(() => P('.twelcome button', 'بعدين'));
  await sleep(200);
  assert.equal(await a.$('.twelcome'), null);
  assert.equal(await a.evaluate(() => localStorage.getItem('athanasios-admin.tutorials.welcome')), 'later');
});

test('permissions on the server: a servant without content.edit gets neither the film nor a link to it', async () => {
  s.setAdmin('servant.one@example.com');   // the bookings preset (no content.edit, no events.add)
  s.env.DB.raw.exec("INSERT INTO settings (key, value, updated_at) VALUES ('PERMS_ENFORCE', '1', 0) ON CONFLICT(key) DO UPDATE SET value = '1'");
  try {
    const a = await s.adminPage('d');
    const list = await a.evaluate(() => A.tutorialsLoad(true));
    assert.deepEqual(list.items.map(t => t.id), ['welcome']);
  } finally {
    s.setAdmin('demo.admin@example.com');
    s.env.DB.raw.exec("UPDATE settings SET value = '0' WHERE key = 'PERMS_ENFORCE'");
  }
});

// Live the films and posters come from the Worker's host, not the site: the panel's CSP must allow that host for
// images and media (the studio serves both from one origin, so only this check catches it).
test('the live panel CSP lets posters and films load from the API host', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../admin/index.html', import.meta.url), 'utf8');
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  const dir = name => (csp.split(';').map(x => x.trim()).find(x => x.startsWith(name + ' ')) || '').split(/\s+/).slice(1);
  const api = dir('connect-src').filter(o => /athanasios-api[^/]*\.workers\.dev$/.test(o));
  assert.ok(api.length, 'the API host is in connect-src');
  for (const o of api) {
    assert.ok(dir('img-src').includes(o), 'img-src allows ' + o);
    assert.ok(dir('media-src').includes(o), 'media-src allows ' + o);
  }
});
