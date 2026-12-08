// Stage 02: the guides' pictures and «كنيستنا اليوم», made from the owner's own files (never edited in content:
// resized and compressed only). The church photos were graded first in Photoshop (docs/stage02/church-grade.jsx);
// their graded masters sit next to the originals in F:\New folder\2026_12_06\graded-for-site\ (the originals untouched).
//
//   node tools/build-guide-assets.mjs            builds what is missing
//   node tools/build-guide-assets.mjs --force    builds everything again
//
// Sizes follow where each picture is shown: poster cards in a guide are at most ~260 css px wide (2× → 540),
// the landscape posters at most ~480 (2× → 960), the competitions cover is wide text (1200), the church photos
// open full screen in the page's lightbox (1600) and sit in the page as small prints (480).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FORCE = process.argv.includes('--force');

const MEET = 'E:/اجتماع الشباب/';
const GUIDE = [
  // the meeting's posters (owner's list, Stage 02 §7): name, source, width
  ['meet-2025-12-14', MEET + '2025-12-14/final with  father.png', 540],
  ['meet-2026-02-15', MEET + '2026-2-15/بوستر.png', 540],
  ['meet-2026-03-22', MEET + '2026-3-22/poster.png', 540],
  ['meet-2026-04-19', MEET + '2026-4-19/بوستر.png', 540],
  ['meet-2026-04-26', MEET + '2026-4-26/بوستر.png', 540],
  ['meet-2026-05-10', MEET + '2026-5-10/بوستر 2.png', 540],
  ['meet-2026-05-17', MEET + '2026-5-17/بوستر.png', 540],
  ['meet-2026-06-14', MEET + '2026-6-14/poster.png', 540],
  ['meet-2026-06-28', MEET + '2026-6-28/بوستر الضيف.png', 540],
  // events, trips, conferences, plays (§8): what each one is was read off the picture itself
  ['trip-back-to-university', 'F:/يوم ترفيهي شباب 2026/بوستر/poster.png', 960],             // a day out (B.U.G × the family), booking + InstaPay
  ['play-milad-el-adra', 'F:/فيديو الmemory/موارد/Nested Sequence 20.00_00_01_28.Still003.png', 960], // «ميلادي العذراء» cast
  ['panorama-holy-week', 'F:/Adobe/بانوراما اسبوع الآلام/1920 x 1080.png', 960],          // «بانوراما أسبوع الآلام»
  ['theatre-silent', 'F:/Adobe/بانوراما اسبوع الآلام/مسرح صامت/بوستر.png', 960],           // «ثمن الحرية» — silent theatre
  ['theatre-black', 'F:/Adobe/بانوراما اسبوع الآلام/مسرح اسود/بوستر.png', 960],            // «قصة الحب العظيم» — black theatre
  ['conference-poster', 'F:/Adobe/المؤتمر/مؤتمر.png', 540],                              // the conference trip (booking)
  ['conference-countdown', 'F:/Adobe/المؤتمر/بداية المؤتمر/ChatGPT Image Jul 8, 2026, 06_26_13 PM.png', 960], // «شبابيك» countdown
  ['bug-hd', 'F:/Adobe/خدام/BUG/BUG HD.png', 720],                                          // B.U.G with its words (transparent; owner 2026-12-08)
  ['competitions-cover', 'F:/Adobe/مسابقات/لوجو الصفحة.png', 1200]
];

const GRADED = 'F:/New folder/2026_12_06/graded-for-site/';
// «كنيستنا اليوم»: id, graded master
const CHURCH = [
  ['t1', '4L9A7915'],   // the nave, from the back
  ['t2', '4L9A7910'],   // the iconostasis and the sanctuary's curtain
  ['t3', '4L9A7912'],   // the shrine of the great martyr Abu Sefein
  ['t4', '4L9A7916'],   // the altar under the painting of Christ
  ['t5', '4L9A7919'],   // the altar, inside the sanctuary
  ['t6', '4L9A7921']    // the altar and the sanctuary's dome
];

async function webp(src, out, width, quality, box = false) {
  if (!FORCE && existsSync(out)) return null;
  mkdirSync(dirname(out), { recursive: true });
  const img = sharp(src, { limitInputPixels: false }).rotate();
  const meta = await img.metadata();
  const w = Math.min(width, meta.width);
  const info = await img.resize(box ? { width: w, height: w, fit: 'inside', withoutEnlargement: true } : { width: w, withoutEnlargement: true }).webp({ quality, effort: 6, smartSubsample: true }).toFile(out);
  return info;
}

const dims = {};
for (const [name, src, width] of GUIDE) {
  const info = await webp(src, join(ROOT, 'assets/img/guide', name + '.webp'), width, name === 'competitions-cover' ? 86 : /trip|conference-poster/.test(name) ? 72 : 80);
  if (info) console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' KB');
}
for (const [id, file] of CHURCH) {
  const src = GRADED + file + '-graded.jpg';
  const big = await webp(src, join(ROOT, 'assets/media/our-church/today', id + '.webp'), 1600, 80, true);
  const small = await webp(src, join(ROOT, 'assets/media/our-church/today', id + '-480.webp'), 480, 76, true);
  const meta = await sharp(join(ROOT, 'assets/media/our-church/today', id + '.webp')).metadata();
  dims[id] = [meta.width, meta.height];
  if (big) console.log(id, big.width + 'x' + big.height, Math.round(big.size / 1024) + ' KB', small && Math.round(small.size / 1024) + ' KB');
}
writeFileSync(join(ROOT, 'assets/js/our-church/today-dims.js'),
  '// generated by tools/build-guide-assets.mjs: each «كنيستنا اليوم» photo\'s [width, height] (the prints keep it whole)\n'
  + 'export const TODAY_DIMS = ' + JSON.stringify(dims) + ';\n');
