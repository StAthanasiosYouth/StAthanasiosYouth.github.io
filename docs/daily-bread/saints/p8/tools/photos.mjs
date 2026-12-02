// P8: the archive photos for «حول كنيستنا», from the copies in khobzna-work\p8-photos\src (the owner's own files are
// never touched) and the Facebook folder, to assets/media/our-church/p8/<id>.webp (long side 1280, never upscaled) and
// <id>-480.webp (the album tiles). ffmpeg (already on this machine, as P7), no install.
//   node docs/daily-bread/saints/p8/tools/photos.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const SRC = 'D:/private_projects/khobzna-work/p8-photos/src';
const FB = 'D:/private_projects/khobzna-work/church-photos/facebook-2020';
const OUT = join(ROOT, 'assets', 'media', 'our-church', 'p8');
mkdirSync(OUT, { recursive: true });

export const FILES = {
  main: `${SRC}/father/f17.png`,
  o1: `${SRC}/father/f01.jpeg`, o2: `${SRC}/makarios/0.jpg`, o3: `${SRC}/father/f06.jpeg`, o4: `${SRC}/makarios/image.jpg`,
  o5: `${FB}/02-bishop-embrace_85066456.jpg`, o6: `${SRC}/makarios/7b5a0b8252eab7f5c6dab5a20b0930db.jpg`,
  a1: `${SRC}/father/f03.jpeg`, a2: `${SRC}/father/f04.jpeg`, a3: `${SRC}/father/f05.jpeg`, a4: `${SRC}/father/f18.jpeg`, a5: `${SRC}/father/f20.jpeg`,
  p1: `${SRC}/father/f10.jpeg`, p2: `${FB}/08-group-garden_86971103.jpg`, p3: `${FB}/09-group-church-door_86696110.jpg`,
  v1: `${SRC}/father/f11.jpeg`, v2: `${SRC}/father/f08.jpeg`, v3: `${SRC}/father/f19.jpeg`, v4: `${SRC}/father/f07.jpeg`,
  v5: `${SRC}/father/f09.jpeg`, v6: `${SRC}/father/f12.jpeg`, v7: `${SRC}/father/f14.jpeg`,
  w1: `${FB}/05-adel-fouad-wedding-a_86661816.jpg`, w2: `${FB}/06-adel-fouad-wedding-b_86697548.jpg`
};

const enc = (src, out, side, q) => {
  const vf = `scale='if(gt(iw,ih),min(${side},iw),-2)':'if(gt(iw,ih),-2,min(${side},ih))':flags=lanczos`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', vf, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(q), '-compression_level', '6', out]);
  if (r.status !== 0) throw new Error(src + ': ' + r.stderr);
  return statSync(out).size;
};
let total = 0;
for (const [id, src] of Object.entries(FILES)) {
  const a = enc(src, join(OUT, `${id}.webp`), 1280, 80), b = enc(src, join(OUT, `${id}-480.webp`), 480, 74);
  total += a + b;
  console.log(id.padEnd(5), String(a).padStart(7), String(b).padStart(7));
}
console.log('total', (total / 1024).toFixed(0), 'KB');
