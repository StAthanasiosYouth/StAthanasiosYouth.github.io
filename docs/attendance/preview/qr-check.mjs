// Does a camera still read the drawn QR? Renders it at phone sizes, clean, blurred, tilted and dim, and decodes each.
// Usage: node qr-check.mjs <folder with puppeteer-core, sharp and jsqr in node_modules>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { qrSvg } from '../../../assets/js/attendance/qr.js';
const need = createRequire(join(process.argv[2], 'package.json'));
const sharp = need('sharp');
const jsQR = need('jsqr').default || need('jsqr');
const TEXT = 'https://stathanasiosyouthsafaga.social/#att/examplecode23456';
const logo = 'data:image/png;base64,' + (await sharp(readFileSync(new URL('../../../assets/img/logo-512.png', import.meta.url))).resize(256).png().toBuffer()).toString('base64');
const base = await sharp(Buffer.from(qrSvg(TEXT, { logo })), { density: 1200 }).resize(900, 900).flatten({ background: '#fbf3de' }).png().toBuffer();
const read = async image => {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hit = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  return !!hit && hit.data === TEXT;
};
const cases = {
  'full size': sharp(base), '400 px': sharp(base).resize(400), '220 px': sharp(base).resize(220), '160 px': sharp(base).resize(160),
  'blurred': sharp(base).resize(400).blur(1.6), 'tilted 12°': sharp(base).resize(500).rotate(12, { background: '#0a1a30' }),
  'dim screen': sharp(base).resize(400).linear(0.35, 10), 'low contrast': sharp(base).resize(400).linear(0.5, 90)
};
let bad = 0;
for (const [name, image] of Object.entries(cases)) { const ok = await read(image); if (!ok) bad++; console.log(ok ? 'reads ' : 'FAILS ', name); }
process.exitCode = bad ? 1 : 0;
