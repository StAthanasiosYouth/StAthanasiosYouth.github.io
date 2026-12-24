// The example QR of the guides (assets/img/guide/attendance-qr.webp): it says «مثال» and opens nothing.
// Usage: node qr-example.mjs <folder with sharp in node_modules>
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { qrSvg } from '../../../assets/js/attendance/qr.js';
const sharp = createRequire(join(process.argv[2], 'package.json'))('sharp');
const at = p => fileURLToPath(new URL('../../../' + p, import.meta.url));
const logo = 'data:image/png;base64,' + (await sharp(readFileSync(at('assets/img/logo-512.png'))).resize(256).png().toBuffer()).toString('base64');
const info = await sharp(Buffer.from(qrSvg('مثال', { logo })), { density: 600 }).resize(480, 480).flatten({ background: '#ffffff' }).webp({ quality: 82 }).toFile(at('assets/img/guide/attendance-qr.webp'));
console.log(info.size, 'bytes');
