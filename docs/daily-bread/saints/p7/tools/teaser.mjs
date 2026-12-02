// P7 step A (owner 2026-12-02, rev. 2): when the curtains open on «حكاية أب», the teaser plays inside the screen:
//   1. our opening: the family's logo, then «أسرة البابا أثناسيوس تقدّم» typed letter by letter with a typing sound
//   2. the film's real promo («انتظرونا…», ME Sat): its voices and music, from after its black title cards to the stairs
//      to the sky, cut just before its last card (the old air times «الجمعة 10:30 / الأحد 02:00», which must not show);
//      the page then turns the sky into the film's cover (the same stairs and sky).
// Sources (owner's own copies): the promo in Downloads, the typing sound in F:\Adobe. → p7/local/teaser-720.mp4, teaser-480.mp4
// Usage: node docs/daily-bread/saints/p7/tools/teaser.mjs [port=4341]   (the study server serves the fonts and logo)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LOCAL = join(HERE, '..', 'local');
const PROMO = 'C:/Users/menaz/Downloads/Video/انتظرونا والفيلم التسجيلي حكاية أب عن سيرة مثلث الرحمات الأنبا ثاؤفيلس أسقف البحر الأحمر.mp4';
const TYPING = 'F:/Adobe/ادمان موبايل/typing-sound-effect-336781.mp3';
// music under our opening (owner 2026-12-02, rev. 2): the film's closing score carried a voice under it, so the music is
// made here, with nothing in it but tones: a warm D-major chord swelling with the logo, a soft bell as the logo appears
const PAD = '0.11*(sin(2*PI*146.83*t)+0.8*sin(2*PI*220*t)+0.6*sin(2*PI*293.66*t)+0.45*sin(2*PI*369.99*t)+0.3*sin(2*PI*440*t)+0.2*sin(2*PI*587.33*t))*(1-exp(-1.4*t))';
const BELL = 'if(gt(t,0.3),0.22*sin(2*PI*1174.66*(t-0.3))*exp(-2.6*(t-0.3))+0.1*sin(2*PI*1760*(t-0.3))*exp(-3.5*(t-0.3))+0.06*sin(2*PI*2349.3*(t-0.3))*exp(-5*(t-0.3)),0)';
const PORT = process.argv[2] || '4341';
const FPS = 25;
const PROMO_IN = 4.0, PROMO_OUT = 109.6;   // after «بصلوات / برعاية» (silent black cards) … the stairs, before the air-times card
const TEXT = 'أسرة البابا أثناسيوس تقدّم';
// the opening: logo rises 0–0.7 s, typing 0.9–2.9 s, hold to 3.8 s (the promo fades in over the last 0.5 s)
const LOGO_END = 0.7, TYPE_AT = 0.9, TYPE_LEN = 2.0, OPEN = 3.8, XF = 0.5;
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');

const TMP = join(LOCAL, 'teaser-frames');
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(`http://localhost:${PORT}/docs/daily-bread/saints/p7/church.html?gate=0`, { waitUntil: 'domcontentloaded' });
await p.setContent(`<style>
@font-face { font-family: R; src: url(http://localhost:${PORT}/assets/fonts/aref-ruqaa-arabic.woff2); }
html, body { margin: 0; width: 1280px; height: 720px; overflow: hidden; background: radial-gradient(circle at 50% 40%, #3a2610 0, #1a1008 46%, #0b0704 100%); }
body { display: grid; place-content: center; justify-items: center; gap: 30px; }
img { width: 240px; height: 240px; border-radius: 50%; box-shadow: 0 0 0 3px rgba(243, 213, 143, .85), 0 0 70px 16px rgba(243, 190, 90, .35); }
p { margin: 0; height: 80px; font: 700 56px/80px R, serif; color: #f3d58f; text-shadow: 0 2px 18px rgba(0, 0, 0, .6); direction: rtl; white-space: nowrap; }
body > :not(img):not(p) { display: none !important; }
p i { display: inline-block; width: 3px; height: 54px; margin-inline-start: 6px; vertical-align: -8px; background: #f3d58f; }
</style><img src="http://localhost:${PORT}/assets/img/logo-512.png"><p></p>`, { waitUntil: 'networkidle0' });
await p.evaluate(() => document.fonts.ready);
const chars = [...TEXT];
const ease = k => 1 - Math.pow(1 - k, 3);
for (let f = 0; f < Math.round(OPEN * FPS); f++) {
  const t = f / FPS;
  const lk = ease(Math.min(1, t / LOGO_END));
  const n = Math.max(0, Math.min(chars.length, Math.round((t - TYPE_AT) / TYPE_LEN * chars.length)));
  const caret = t < TYPE_AT + TYPE_LEN ? t >= TYPE_AT - 0.2 : Math.floor(t * 2.5) % 2 === 0;
  await p.evaluate((lk, txt, caret) => {
    const im = document.querySelector('img'); im.style.opacity = lk; im.style.transform = `translateY(${(1 - lk) * 24}px) scale(${0.9 + lk * 0.1})`;
    document.querySelector('p').innerHTML = txt + (caret ? '<i></i>' : '<i style="visibility:hidden"></i>');
  }, lk, chars.slice(0, n).join(''), caret);
  await p.screenshot({ path: join(TMP, `f${String(f).padStart(4, '0')}.png`) });
}
await b.close();

const out720 = join(LOCAL, 'teaser-720.mp4'), out480 = join(LOCAL, 'teaser-480.mp4');
const promoLen = PROMO_OUT - PROMO_IN, total = OPEN + promoLen - XF;
const f = [
  `[0:v]fps=${FPS},format=yuv420p,setsar=1[o]`,
  `[1:v]scale=1280:720,setsar=1,fps=${FPS},format=yuv420p[pv]`,
  `[o][pv]xfade=transition=fade:duration=${XF}:offset=${OPEN - XF}[vout]`,
  // the typing sound under the typing, then the promo's own sound
  `[2:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${TYPE_LEN + 0.15},afade=t=out:st=${TYPE_LEN - 0.1}:d=0.25,volume=0.8,adelay=${TYPE_AT * 1000}|${TYPE_AT * 1000},apad=whole_dur=${OPEN}[ty0]`,
  `[3:a]lowpass=f=3200,aecho=0.8:0.75:70|140:0.35|0.22,aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${OPEN},afade=t=in:d=0.9,afade=t=out:st=${OPEN - 0.9}:d=0.9,volume=1.7[mu]`,
  `[ty0][mu]amix=inputs=2:normalize=0:duration=longest[ty]`,
  `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.4,afade=t=out:st=${(promoLen - 1.6).toFixed(2)}:d=1.6[pa]`,
  `[ty][pa]acrossfade=d=${XF}[aout]`,
];
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(TMP, 'f%04d.png'),
  '-ss', String(PROMO_IN), '-t', promoLen.toFixed(2), '-i', PROMO,
  '-ss', '2.45', '-i', TYPING,
  '-f', 'lavfi', '-i', `aevalsrc='${PAD}+${BELL}':s=48000:d=${OPEN + 0.2}`,
  '-filter_complex', f.join(';'), '-map', '[vout]', '-map', '[aout]', '-t', total.toFixed(2),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out720], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out720, '-vf', 'scale=854:480', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out480], { stdio: 'inherit' });
rmSync(TMP, { recursive: true, force: true });
// its first frame (the dark card before the logo rises): what waits behind the curtains, so the cover is never seen first
execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0', '-i', out720, '-frames:v', '1', '-q:v', '4', join(LOCAL, 'teaser-first.jpg')]);
writeFileSync(join(LOCAL, 'teaser.json'), JSON.stringify({ open: OPEN, total: Number(total.toFixed(2)) }));
console.log('ok', total.toFixed(2), 's');
