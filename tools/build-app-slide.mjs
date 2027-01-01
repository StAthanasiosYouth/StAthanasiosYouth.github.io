/* The cover of the Android app's card among the home's Suggestions (assets/img/app/home-slide-*.webp): the same gold frame
   as «خبزنا اليومي»'s cover, the app's own screens whole.   cd tools && node build-app-slide.mjs */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { ROOT } from './lib/gs.mjs';

const require = createRequire(import.meta.url), sharp = require('sharp'), puppeteer = require('puppeteer-core');
const data = (path, type) => `data:${type};base64,${readFileSync(ROOT + path).toString('base64')}`;
const font = (name, file, w = '400 900') => `@font-face{font-family:${name};font-weight:${w};src:url(${data('assets/fonts/' + file, 'font/woff2')})}`;
const phone = (shot, css) => `<div class="ph" style="${css}"><img src="${data(`assets/img/app/${shot}.webp`, 'image/webp')}"></div>`;
const corner = css => `<svg class="c" style="${css}" viewBox="0 0 120 120"><path d="M6 96V6h90M18 84V18h66" /><path d="M18 52c20 0 34-14 34-34M36 60c14-2 24-10 26-24"/><circle cx="52" cy="58" r="6"/></svg>`;
const html = `<!doctype html><html dir="rtl"><style>${font('Cairo', 'cairo-arabic.woff2')}${font('Ruqaa', 'aref-ruqaa-arabic.woff2', '400')}
*{margin:0;box-sizing:border-box}body{width:1600px;height:900px;overflow:hidden;position:relative;font-family:Cairo;color:#f5f7fb;
background:radial-gradient(60% 80% at 24% 50%,rgb(124 92 255/.42),transparent 70%),radial-gradient(70% 90% at 90% 10%,rgb(30 96 190/.55),transparent 70%),linear-gradient(135deg,#0b2a4c,#061a31 60%,#04101f)}
.f{position:absolute;inset:24px;border:3px solid #c99b45;border-radius:22px}.f::after{content:'';position:absolute;inset:9px;border:1px solid #c99b4588;border-radius:14px}
.c{position:absolute;width:104px;fill:none;stroke:#d7aa50;stroke-width:3}.c circle{fill:#f2d28b;stroke:none}
.ph{position:absolute;top:50%;border-radius:40px;padding:9px;background:#03060f;box-shadow:0 0 0 2px rgb(255 236 190/.5),0 40px 70px -20px #000}.ph img{display:block;width:100%;border-radius:32px}
.w{position:absolute;right:120px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:30px}
.i{width:148px;border-radius:36px;box-shadow:0 0 0 3px #d7aa50,0 24px 50px -16px #000}
h1{font:400 112px/1.5 Ruqaa;white-space:nowrap;padding:0 0 .12em;background:linear-gradient(180deg,#fff3cf,#f2d28b 45%,#c48f32);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 rgb(0 0 0/.5))}
p{font-weight:700;font-size:40px;line-height:1.6}</style>
<div class="f"></div>${corner('left:42px;top:42px')}${corner('right:42px;top:42px;transform:scaleX(-1)')}${corner('left:42px;bottom:42px;transform:scaleY(-1)')}${corner('right:42px;bottom:42px;transform:scale(-1)')}
${phone('events', 'left:150px;width:238px;transform:translateY(-46%) rotate(-7deg)')}${phone('bread', 'left:520px;width:238px;transform:translateY(-46%) rotate(7deg)')}${phone('home-s', 'left:314px;width:284px;transform:translateY(-50%)')}
<div class="w"><img class="i" src="${data('assets/img/icon-512.png', 'image/png')}"><h1>أسرتك بقت تطبيق</h1><p>على شاشة موبايلك، وبإشعارات</p></div></html>`;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const shot = await page.screenshot({ type: 'png' });
await browser.close();
for (const w of [640, 1280, 1600]) await sharp(shot).resize(w).webp({ quality: 84, effort: 6 }).toFile(`${ROOT}assets/img/app/home-slide-${w}.webp`);
