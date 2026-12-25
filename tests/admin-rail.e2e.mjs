// The rail (AdminScript «SHELL»): any number of areas on any height keeps «خروج» in sight, the current area in sight,
// and the light on the current area. Real Worker on SQLite (the tutorials studio world).
// Run: cd tools && node --experimental-sqlite --no-warnings --test ../tests/admin-rail.e2e.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { openStudio, sleep } from '../tools/tutorials/world.mjs';

let s;
test.before(async () => { s = await openStudio({ port: 4950 + Math.floor(Math.random() * 300) }); });
test.after(async () => { await s?.close(); });

const look = page => page.evaluate(() => {
  const nav = document.querySelector('#rail-nav');
  const r = nav.getBoundingClientRect();
  const link = nav.querySelector('[aria-current="page"]').getBoundingClientRect();
  return {
    light: Math.abs(document.querySelector('.rail__light').getBoundingClientRect().top - link.top) < 2,
    current: link.top >= r.top - 1 && link.bottom <= r.bottom + 1,
    out: document.querySelector('.navlink--out').getBoundingClientRect().bottom <= innerHeight,
    list: r.height > 80
  };
});
const GOOD = { light: true, current: true, out: true, list: true };

test('«خروج», the current area and the light on every height, with more areas too', async () => {
  const page = await s.adminPage('d');
  for (const [width, height] of [[1920, 1032], [1536, 730], [1366, 650], [1280, 560]]) {
    await page.setViewport({ width, height });
    for (const area of ['home', 'media', 'greetings']) {
      await page.evaluate(a => A.go(a), area);
      await sleep(700);
      assert.deepEqual(await look(page), GOOD, width + 'x' + height + ' ' + area);
    }
  }
  await page.setViewport({ width: 1920, height: 1032 });
  await page.evaluate(() => {
    for (let i = 1; i <= 8; i++) A.AREAS.push({ key: 'more' + i, label: 'قسم ' + i, icon: 'gift', group: 'main' });
    A.renderNav();
  });
  await sleep(700);
  assert.deepEqual(await look(page), GOOD, 'eight more areas');
  // something above the current area grows after the light was placed (a late font, a badge)
  await page.evaluate(() => { document.querySelector('#rail-nav .rail__group').style.height = '60px'; });
  await sleep(700);
  assert.equal((await look(page)).light, true, 'the light follows');
  await page.setViewport({ width: 1366, height: 650 });
  await sleep(700);
  assert.deepEqual(await look(page), GOOD, 'a smaller window');
  if (process.env.RAIL_SHOT) await page.screenshot({ path: process.env.RAIL_SHOT + '/r-open.png', clip: { x: 1076, y: 0, width: 290, height: 650 } });
  await page.evaluate(() => A.shell.setRail(true));
  await sleep(900);
  assert.deepEqual(await look(page), GOOD, 'the narrow rail');
  if (process.env.RAIL_SHOT) await page.screenshot({ path: process.env.RAIL_SHOT + '/r-closed.png', clip: { x: 1076, y: 0, width: 290, height: 650 } });
  await page.evaluate(() => A.shell.setRail(false));
  await page.setViewport({ width: 1920, height: 1032 });
  await sleep(900);
  if (process.env.RAIL_SHOT) await page.screenshot({ path: process.env.RAIL_SHOT + '/r-tall.png', clip: { x: 1630, y: 0, width: 290, height: 1032 } });
  await page.browserContext().close();
});
