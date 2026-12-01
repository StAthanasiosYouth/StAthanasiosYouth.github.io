// P7 preview: the local-only pictures and film sample the preview reads from p7/local/ (git-ignored, never published).
//   - the old church photos 03 and 04 (Facebook 2020, the owner's folder; 01 and 07 are already in the media library)
//   - 18 chapter thumbnails + 2 poster frames cut from the film itself (ffmpeg, already on this machine since P1)
//   - the ME Sat logo cut from a frame (the same logo the film shows in every frame)
//   - the 2-minute HLS test from P1 (player-test, from 21:30) with a master playlist, and its MP4
// Usage: node docs/daily-bread/saints/p7/tools/local-assets.mjs
import { mkdirSync, readdirSync, copyFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'local');
const MAIN = 'D:/private_projects/athanasios-links';
const WORK = 'D:/private_projects/khobzna-work';
const FILM = readdirSync(MAIN).find(f => f.endsWith('.mp4') && f.includes('حكاية أب'));
const sharp = createRequire(join(MAIN, 'tools', 'package.json'))('sharp');
mkdirSync(join(OUT, 'ch'), { recursive: true });

// the church photos (03, 04): 960 + 480 webp
const FB = join(WORK, 'church-photos', 'facebook-2020');
for (const f of readdirSync(FB).filter(f => /^0[34]-/.test(f))) {
  const id = f.slice(0, 2);
  await sharp(join(FB, f)).resize({ width: 960, withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(OUT, `fb-${id}.webp`));
  await sharp(join(FB, f)).resize({ width: 480 }).webp({ quality: 78 }).toFile(join(OUT, `fb-${id}-480.webp`));
}

// chapters (REPORT §9): a frame 6 s after each start
const CH = [0, 110, 155, 393, 579, 732, 1095, 1238, 1355, 1446, 1557, 1812, 1996, 2231, 2555, 2893, 3095, 3366];
const frame = (t, file, w) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', join(MAIN, FILM), '-frames:v', '1', '-vf', `scale=${w}:-2`, '-q:v', '3', file]);
for (const [i, t] of CH.entries()) {
  const tmp = join(OUT, 'ch', `c${i + 1}.jpg`);
  frame(t + (i === 9 ? 34 : i === 7 ? 22 : i === 14 ? 14 : 6), tmp, 640);
  await sharp(tmp).resize(320, 180).webp({ quality: 74 }).toFile(join(OUT, 'ch', `c${i + 1}.webp`));
}
// the ME Sat logo from a clean frame (24:40, the logo top left): cut, and the blurry background made transparent by its brightness
frame(1480, join(OUT, 'frame-24-40.jpg'), 1920);
const { data, info } = await sharp(join(OUT, 'frame-24-40.jpg')).extract({ left: 180, top: 96, width: 280, height: 140 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let p = 0; p < data.length; p += 4) {
  const [r, g, b] = [data[p], data[p + 1], data[p + 2]];
  const orange = r > 170 && r - b > 70;            // «ME» and «HD»
  const white = r > 215 && g > 215 && b > 215 && Math.abs(r - b) < 18; // «Sat» (the background is a duller grey)
  data[p + 3] = orange ? 255 : white ? 230 : 0;
}
await sharp(data, { raw: info }).png().toFile(join(OUT, 'mesat-logo.png'));

// the HLS sample (P1 player-test): copy, plus a master playlist
const PT = join(WORK, 'film-hekayet-ab', 'player-test');
const BW = { v360: [750000, '640x360'], v540: [1500000, '960x540'], v720: [2700000, '1280x720'], v1080: [4500000, '1920x1080'] };
let master = '#EXTM3U\n#EXT-X-VERSION:7\n';
for (const [v, [bw, res]] of Object.entries(BW)) {
  mkdirSync(join(OUT, 'hls', v), { recursive: true });
  for (const f of readdirSync(join(PT, v))) if (!existsSync(join(OUT, 'hls', v, f))) copyFileSync(join(PT, v, f), join(OUT, 'hls', v, f));
  master += `#EXT-X-STREAM-INF:BANDWIDTH=${bw},RESOLUTION=${res},CODECS="avc1.640028,mp4a.40.2"\n${v}/index.m3u8\n`;
}
writeFileSync(join(OUT, 'hls', 'master.m3u8'), master);
copyFileSync(join(PT, 'src-120s.mp4'), join(OUT, 'sample.mp4'));
console.log('ok', OUT);
