// renders cover.html ?v=a|b|c to covers/cover-<v>-1600.webp (+ 1280, 640). node docs/daily-bread/home-slide/render.mjs
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(HERE, '../../../tools/package.json'));
const p = require('puppeteer-core'), sharp = require('sharp');
const b = await p.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
const pg = await b.newPage();
await pg.setViewport({ width: 1600, height: 900 });
for (const v of ['a', 'b', 'c']) {
  await pg.goto(pathToFileURL(join(HERE, 'cover.html')).href + '?v=' + v, { waitUntil: 'networkidle0' });
  await pg.evaluate(() => document.fonts.ready);
  const png = await pg.screenshot({ type: 'png' });
  for (const w of [1600, 1280, 640]) await sharp(png).resize(w).webp({ quality: 82 }).toFile(join(HERE, 'covers', `cover-${v}-${w}.webp`));
}
await b.close(); console.log('ok');
