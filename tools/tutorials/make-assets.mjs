// Stage 03 — the demo pictures the tutorials upload (posters, a cover): drawn here in the family's look, each marked «مثال».
// Never a real poster or a real person. Run once (produce.mjs runs it when a file is missing).
import { mkdirSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { ROOT } from '../lib/gs.mjs';

const require = createRequire(`${ROOT}tools/package.json`);
const puppeteer = require('puppeteer-core');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const OUT = fileURLToPath(new URL('./assets/', import.meta.url));
const FONT = pathToFileURL(join(ROOT, 'assets/fonts/cairo-arabic.woff2')).href;
const RUQAA = pathToFileURL(join(ROOT, 'assets/fonts/aref-ruqaa-arabic.woff2')).href;
const LOGO = pathToFileURL(join(ROOT, 'assets/img/intro/logo-848.webp')).href;

const POSTERS = {
  'poster-meeting': { w: 1080, h: 1350, kick: 'اجتماع الشباب · الأحد ٨ م', title: 'حياة التسليم', sub: 'مع أبونا مثال', tint: ['#0b2a4c', '#d7aa50'] },
  'poster-news': { w: 1080, h: 1350, kick: 'جديد الأسرة', title: 'يوم رياضي', sub: 'الجمعة الجاية · الملعب', tint: ['#12385f', '#4cc3cb'] },
  'poster-trip': { w: 1600, h: 900, kick: 'رحلة الأسرة', title: 'رحلة الشتاء', sub: 'يوم كامل · أتوبيس من الكنيسة', tint: ['#061a31', '#f2d28b'] },
  'poster-comp': { w: 1600, h: 900, kick: 'مسابقة', title: 'مسابقة الكتاب المقدس', sub: 'أسئلة سريعة · نقاط ومكافآت', tint: ['#0b2a4c', '#c8433a'] }
};

function html(p) {
  return `<!doctype html><html dir="rtl"><head><style>
  @font-face { font-family: C; src: url("${FONT}"); font-weight: 400 900; }
  @font-face { font-family: R; src: url("${RUQAA}"); }
  html, body { margin: 0; width: ${p.w}px; height: ${p.h}px; overflow: hidden; font-family: C; }
  .p { position: relative; width: 100%; height: 100%; background: radial-gradient(120% 90% at 70% 10%, ${p.tint[0]} 0%, #020914 75%); color: #f5f7fb;
       display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
  .p::before { content: ""; position: absolute; width: 70%; height: 70%; left: 15%; top: 8%; border-radius: 50%; background: radial-gradient(closest-side, ${p.tint[1]}55, transparent); filter: blur(30px); }
  img { width: ${Math.round(p.h * 0.17)}px; border-radius: 50%; position: relative; box-shadow: 0 0 0 4px #d7aa5088; }
  .k { position: relative; margin-top: 40px; font-size: ${Math.round(p.h * 0.034)}px; font-weight: 800; color: #d7aa50; }
  h1 { position: relative; margin: ${Math.round(p.h * 0.05)}px 0 ${Math.round(p.h * 0.02)}px; font: ${Math.round(p.h * 0.11)}px/1.5 R; color: #f2d28b; }
  .s { position: relative; font-size: ${Math.round(p.h * 0.036)}px; font-weight: 700; color: #b9c5d5; }
  .tag { position: absolute; top: 28px; left: 28px; padding: 8px 22px; border-radius: 999px; background: #c8433a; color: #fff; font-weight: 900; font-size: ${Math.round(p.h * 0.03)}px; }
  </style></head><body><div class="p"><span class="tag">مثال</span><img src="${LOGO}"><div class="k">${p.kick}</div><h1>${p.title}</h1><div class="s">${p.sub}</div></div></body></html>`;
}

export async function makeAssets(force = false) {
  mkdirSync(OUT, { recursive: true });
  const todo = Object.entries(POSTERS).filter(([k]) => force || !existsSync(join(OUT, k + '.jpg')));
  if (!todo.length) return;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage();
    for (const [k, p] of todo) {
      await page.setViewport({ width: p.w, height: p.h });
      const tmp = join(OUT, '_tmp.html');
      writeFileSync(tmp, html(p));
      await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
      rmSync(tmp);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(OUT, k + '.jpg'), type: 'jpeg', quality: 86 });
    }
  }
  finally { await browser.close(); }
}

export const asset = name => join(OUT, name);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await makeAssets(true);
