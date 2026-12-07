// Stage 01: renders the DRAFT share cover (tools/og-draft.html) to docs/stage01/og-cover-draft.png for the owner.
// It never touches assets/img/og-image.png: once approved, build-assets.mjs takes this template instead of og.html.
// Usage: cd tools && node build-og-draft.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { ROOT } from './lib/gs.mjs';

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync);
const dataUrl = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const html = readFileSync(`${ROOT}tools/og-draft.html`, 'utf8')
  .replaceAll('{{CAIRO}}', dataUrl(`${ROOT}assets/fonts/cairo-arabic.woff2`, 'font/woff2'))
  .replaceAll('{{RUQAA}}', dataUrl(`${ROOT}assets/fonts/aref-ruqaa-arabic.woff2`, 'font/woff2'))
  .replaceAll('{{LOGO}}', dataUrl(`${ROOT}assets/img/intro/logo-848.webp`, 'image/webp'))
  .replaceAll('{{BREAD}}', dataUrl(`${ROOT}assets/img/bread/logo-b-512.webp`, 'image/webp'))
  .replaceAll('{{OCC}}', dataUrl(`${ROOT}assets/img/bread/church-logo-512.webp`, 'image/webp'))
  .replaceAll('{{GAMES}}', dataUrl(`${ROOT}assets/img/games-logo-480.webp`, 'image/webp'))
  .replaceAll('{{ATHANASIUS}}', dataUrl(`${ROOT}assets/img/intro/saint-athanasius.webp`, 'image/webp'))
  .replaceAll('{{SEFEIN}}', dataUrl(`${ROOT}assets/img/intro/saint-sefein.webp`, 'image/webp'))
  .replaceAll('{{CHURCH}}', dataUrl(`${ROOT}assets/media/our-church/cover-church-2560.webp`, 'image/webp'));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle0' });
await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); });
const png = await page.screenshot({ type: 'png' });
await browser.close();
mkdirSync(`${ROOT}docs/stage01`, { recursive: true });
await sharp(png).png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 }).toFile(`${ROOT}docs/stage01/og-cover-draft.png`);
console.log('docs/stage01/og-cover-draft.png');
