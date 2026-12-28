// The gate's two fathers (owner, 2026-12-28): H.H. Pope Tawadros II and H.G. Bishop Ilarion, from the same cut-outs as
// the «حكاية كنيستنا» cover → assets/img/intro/father-*.webp. Resized and cropped only, never retouched.
// Run: cd tools && node build-intro-fathers.mjs <the folder «مكونات cover حول الكنيسة»>

import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from './lib/gs.mjs';

const SRC = process.argv[2];
if (!SRC) throw new Error('give the folder with the cut-outs');

const jobs = [
  ['Ornate Bearded Bishop with Golden Staff.png', 'father-tawadros', null, 760],
  // neither stands higher than the other (owner): the eyes of both at 35.4% of the picture, the faces about one size.
  // The crown is taller than the turban, so the bishop's picture has 46 clear rows on top; it ends above the medallion
  ['الأنبا إيلاريون.png', 'father-ilarion', { left: 40, top: 0, width: 398, height: 480 }, 526, 46]
];

for (const [from, to, crop, height, above = 0] of jobs) {
  let img = sharp(join(SRC, from));
  if (crop) img = img.extract(crop);
  const out = join(ROOT, `assets/img/intro/${to}.webp`);
  if (above) img = sharp(await img.extend({ top: above, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
  const { width } = await img.resize({ height }).webp({ quality: 82, alphaQuality: 88, effort: 6 }).toFile(out);
  console.log(to, `${width}x${height}`, Math.round(statSync(out).size / 1024) + ' KB');
}
