// P7 step A (owner 2026-12-02): when the curtains open on «حكاية أب», a short teaser of the film's own strongest moments
// plays inside the screen, starting with our family's logo, and then the screen turns into the film's cover.
// Cuts the teaser from the film itself (owner's local copy) → p7/local/teaser-720.mp4 (+ teaser-480.mp4 for phones).
// ~13 s: logo card 2.2 s, eight moments of 1.5 s, the stairs to the sky 2.2 s, 0.4 s cross-fades; the closing music of
// the film (over its credits) under it, faded in and out.
// Usage: node docs/daily-bread/saints/p7/tools/teaser.mjs [port=4341]   (the study server serves the fonts and logo)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LOCAL = join(HERE, '..', 'local');
const FILM = 'D:/private_projects/athanasios-links/الفيلم التسجيلي «حكاية أب» عن سيرة مثلث الرحمات الأنبا ثاؤفيلس أسقف البحر الأحمر.mp4';
const PORT = process.argv[2] || '4341';
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');

// 1. the opening card, drawn by the browser so the Arabic is shaped right
const card = join(LOCAL, 'teaser-card.png');
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(`http://localhost:${PORT}/docs/daily-bread/saints/p7/church.html?gate=0`, { waitUntil: 'domcontentloaded' });
await p.setContent(`<style>
@font-face { font-family: R; src: url(http://localhost:${PORT}/assets/fonts/aref-ruqaa-arabic.woff2); }
html, body { margin: 0; width: 1280px; height: 720px; background: radial-gradient(circle at 50% 42%, #3a2610 0, #1a1008 46%, #0b0704 100%); }
body { display: grid; place-content: center; justify-items: center; gap: 26px; }
img { width: 230px; height: 230px; border-radius: 50%; box-shadow: 0 0 0 3px rgba(243, 213, 143, .85), 0 0 60px 14px rgba(243, 190, 90, .35); }
p { margin: 0; font: 700 52px/1.2 R, serif; color: #f3d58f; text-shadow: 0 2px 18px rgba(0, 0, 0, .6); direction: rtl; }
small { display: block; text-align: center; font: 400 30px/1.4 R, serif; color: #e9cf96; opacity: .85; margin-top: 6px; }
</style><img src="http://localhost:${PORT}/assets/img/logo-512.png"><p>أسرة البابا أثناسيوس<small>تقدّم</small></p>`, { waitUntil: 'networkidle0' });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: card });
await b.close();

// 2. the moments: [start in the film (s), length]
const SHOTS = [
  [356.0, 1.5],   // the bishop raising the cross before Saint Mercurius' icon
  [856.4, 1.5],   // an old photo: the young servant with the families
  [1119.4, 1.5],  // Paris, 1982–1988
  [1318.4, 1.5],  // his ordination as bishop, 1992
  [1338.4, 1.5],  // the fathers in their vestments
  [1356.2, 1.5],  // among the people of the Red Sea
  [1578.6, 1.5],  // with the youth
  [2217.2, 1.5],  // with the deacons at the altar
  [3501.6, 2.4],  // the stairs to the sky: the last image before the cover
];
const XF = 0.4, CARD = 2.2, TYPES = ['fade', 'smoothleft', 'fade', 'circleopen', 'slideleft', 'fade', 'smoothleft', 'fade', 'fadewhite'];
const args = ['-v', 'error', '-y', '-loop', '1', '-t', String(CARD), '-i', card];
for (const [s, d] of SHOTS) args.push('-ss', String(s), '-t', String(d), '-i', FILM);
const total = CARD + SHOTS.reduce((a, [, d]) => a + d, 0) - XF * SHOTS.length;
args.push('-ss', '3504', '-t', String(total), '-i', FILM);   // the closing music, over the credits
const norm = i => `[${i}:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,fps=25${i === 0 ? ",zoompan=z='1+0.0006*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1280x720:fps=25" : ''},format=yuv420p[v${i}]`;
const f = [norm(0)];
SHOTS.forEach((_, k) => f.push(norm(k + 1)));
let last = 'v0', at = CARD;
SHOTS.forEach(([, d], k) => {
  const out = k === SHOTS.length - 1 ? 'vout' : `x${k}`;
  f.push(`[${last}][v${k + 1}]xfade=transition=${TYPES[k]}:duration=${XF}:offset=${(at - XF).toFixed(2)}[${out}]`);
  last = out; at += d - XF;
});
const A = SHOTS.length + 1;
f.push(`[${A}:a]aformat=channel_layouts=stereo,afade=t=in:d=0.8,afade=t=out:st=${(total - 1.6).toFixed(2)}:d=1.6[aout]`);
args.push('-filter_complex', f.join(';'), '-map', '[vout]', '-map', '[aout]', '-t', total.toFixed(2));
const out720 = join(LOCAL, 'teaser-720.mp4'), out480 = join(LOCAL, 'teaser-480.mp4');
execFileSync('ffmpeg', [...args, '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out720], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out720, '-vf', 'scale=854:480', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-c:a', 'copy', '-movflags', '+faststart', out480], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-sseof', '-0.1', '-i', out720, '-frames:v', '1', '-q:v', '3', join(LOCAL, 'teaser-last.jpg')]);
console.log('ok', total.toFixed(2), 's');
