// «الموقع / تطبيق الأندرويد» (AdminScript A.place, AdminApp.html): one choice on «الرئيسية» or the rail; the menu, the home
// and the preview follow it, it outlives a reload, and nothing of the content changes. Real Worker on SQLite.
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/admin-place.e2e.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';

let s;
test.before(async () => { s = await openStudio({ port: 5300 + Math.floor(Math.random() * 300) }); });
test.after(async () => { await s?.close(); });

const look = page => page.evaluate(() => ({
  place: A.place,
  areas: [...document.querySelectorAll('#rail-nav .navlink')].map(b => b.dataset.area),
  on: [...document.querySelectorAll('.places8__one[aria-pressed="true"]')].map(b => b.dataset.place),
  app: !!document.querySelector('#view .app8 .app-view'),
  light: Math.abs(document.querySelector('.rail__light').getBoundingClientRect().top - document.querySelector('#rail-nav [aria-current="page"]').getBoundingClientRect().top) < 2
}));

test('the choice moves the menu, the home and the preview together, and is remembered', async () => {
  const page = await s.adminPage('d');
  await page.evaluate(() => { localStorage.removeItem('athanasios-admin.working-on'); A.place = 'site'; return A.go('home'); });
  await sleep(700);
  const site = await look(page);
  assert.deepEqual([site.place, site.on, site.app, site.light], ['site', ['site', 'site'], false, true]);
  assert.ok(site.areas.includes('activity'));
  const draft = await page.evaluate(() => JSON.stringify(A.state.draft));

  await page.click('#view [data-place="android"]');
  await sleep(900);
  const app = await look(page);
  assert.deepEqual([app.place, app.on, app.app, app.light], ['android', ['android', 'android'], true, true]);
  assert.deepEqual(app.areas, site.areas.filter(a => a !== 'activity'));
  assert.equal(await page.evaluate(() => JSON.stringify(A.state.draft)), draft, 'one content');

  await page.evaluate(() => A.openPreview());
  await sleep(500);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.sheet--preview .segment[aria-pressed="true"]')].some(b => b.textContent === 'التطبيق')));
  await page.evaluate(() => A.closeSheet());

  await page.reload({ waitUntil: 'networkidle2' });
  // a reload stops at Google's button in this world: the choice is there before anyone signs in
  await page.reload({ waitUntil: 'networkidle2' });
  assert.equal(await page.evaluate(() => A.place), 'android');
});

test('an area only the site has: still opened by a link, and left for «الرئيسية» when the app is chosen', async () => {
  const page = await s.adminPage('d');
  await page.evaluate(() => A.setPlace('android').then(() => A.go('activity')));
  await sleep(500);
  assert.equal(await page.evaluate(() => A.area), 'activity');
  await page.evaluate(() => A.setPlace('site'));
  await page.evaluate(() => A.setPlace('android'));
  await sleep(500);
  assert.equal(await page.evaluate(() => A.area), 'home');
  await page.evaluate(() => A.setPlace('site'));
});
