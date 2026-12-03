// renders the covers to covers/cover-<v>-1600.webp (+ 1280, 640): cover.html ?v=a|b|c (rev. 1), cover-a.html ?v=a2|a3 (rev. 2).
//   node docs/daily-bread/home-slide/render.mjs [v ...]
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(HERE, '../../../tools/package.json'));
const p = require('puppeteer-core'), sharp = require('sharp');
const ALL = { a: 'cover.html', b: 'cover.html', c: 'cover.html', a2: 'cover-a.html', a3: 'cover-a.html' };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL);
const b = await p.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
const pg = await b.newPage();
await pg.setViewport({ width: 1600, height: 900 });
for (const v of want) {
  await pg.goto(pathToFileURL(join(HERE, ALL[v])).href + '?v=' + v + '&f=' + (process.env.F || 'cairo'), { waitUntil: 'networkidle0' });
  await pg.evaluate(() => document.fonts.ready);
  await new Promise(r => setTimeout(r, 300));
  const png = await pg.screenshot({ type: 'png' });
  for (const w of [1600, 1280, 640]) await sharp(png).resize(w).webp({ quality: 86 }).toFile(join(HERE, 'covers', `cover-${v}${process.env.F && process.env.F !== 'cairo' ? '-' + process.env.F : ''}-${w}.webp`));
}
await b.close(); console.log('ok');
