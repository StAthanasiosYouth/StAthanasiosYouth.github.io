// Builds the ADMIN app's icons (admin/manifest.webmanifest, iOS, admin
// notifications). Stage 01 (owner): the same family logo, whole and unchanged, with a small clear gear badge
// BESIDE it, outside the logo's circle (never over any part of the logo), so the admin app is easy to tell apart.
//   admin/icon-192.png, icon-512.png    "any": install, notifications
//   admin/icon-maskable-512.png         logo + badge inside the 80 % safe zone (Android adaptive icons)
//   admin/apple-touch-icon.png          180 px, opaque (iOS «إضافة إلى الشاشة الرئيسية»)
//   admin/favicon-32.png                the admin tab
//
// The public icons (tools/build-pwa-icons.mjs, assets/img/) are not touched.
// Usage: cd tools && node build-admin-icons.mjs

import sharp from 'sharp';
import { statSync } from 'node:fs';
import { ROOT } from './lib/gs.mjs';

const SRC = `${ROOT}tools/source/logo.png`;
const OUT = `${ROOT}admin/`;
const NAVY = '#061a31';

const meta = await sharp(SRC).metadata();
const side = Math.max(meta.width, meta.height);
const square = await sharp(SRC)
  .extend({
    top: Math.floor((side - meta.height) / 2),
    bottom: Math.ceil((side - meta.height) / 2),
    left: Math.floor((side - meta.width) / 2),
    right: Math.ceil((side - meta.width) / 2),
    background: { r: 0, g: 0, b: 0, alpha: 0 }
  })
  .png()
  .toBuffer();

// the opaque tiles (maskable, iOS) use the site's background so the logo's circle reads exactly as on the site
const RING = '#061a31';   // the site's dark navy: the logo's own circle edge stays visible on it

/* the badge: a navy disc with a gold ring and gear (the admin's own "gear" icon) */
const badge = size => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}">
  <circle cx="24" cy="24" r="22.5" fill="${NAVY}" stroke="#f2d28b" stroke-width="3"/>
  <g transform="translate(12 12)" fill="none" stroke="#f2d28b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="3.2"/>
    <path d="M12 2.5v3M12 18.5v3M4.2 6.5l2.6 1.5M17.2 16l2.6 1.5M4.2 17.5l2.6-1.5M17.2 8l2.6-1.5"/>
    <circle cx="12" cy="12" r="6.5"/>
  </g>
</svg>`);

/*
 * The whole logo (diameter `d` of the side, centred at `c`) and the badge (diameter `b`) at the bottom corner,
 * on the diagonal, snug against the logo's rim (owner, Stage 01 review: beside it, not off on its own) but never over it:
 * the gap between the two circles is GAP of the side. Throws if a layout would overlap
 * or leave the canvas, so a bad number can never ship a gear over the logo.
 */
const GAP = 0.006;
async function icon(size, { d, c, b, background = null }) {
  const R = (d * size) / 2, r = (b * size) / 2, C = c * size;
  const gap = GAP * size;
  const bc = C + (R + r + gap) / Math.SQRT2;            // badge centre on the diagonal, just outside the logo
  if (bc + r > size || C - R < 0) throw new Error('icon layout leaves the canvas: ' + size);
  const inner = Math.round(2 * R), mark = Math.round(2 * r);
  const logo = await sharp(square).resize(inner, inner, { kernel: 'lanczos3' }).png().toBuffer();
  const gear = await sharp(badge(mark)).resize(mark, mark).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: background || { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: logo, left: Math.round(C - R), top: Math.round(C - R) },
      { input: gear, left: Math.round(bc - r), top: Math.round(bc - r) }
    ])
    .png({ compressionLevel: 9, palette: true, quality: 95, effort: 10 });
}

/* maskable: logo + badge both inside the safe circle (radius 40 % around the centre) */
function safe({ d, c, b }) {
  const R = d / 2, r = b / 2, bc = c + (R + r + GAP) / Math.SQRT2;
  const far = Math.max(Math.hypot(c - 0.5, c - 0.5) + R, Math.hypot(bc - 0.5, bc - 0.5) + r);
  if (far > 0.4) throw new Error('maskable layout leaves the safe zone: ' + far.toFixed(3));
  return { d, c, b };
}

const ANY = { d: 0.84, c: 0.46, b: 0.26 };
const files = {
  'icon-192.png': await icon(192, ANY),
  'icon-512.png': await icon(512, ANY),
  // Android crops to a circle (or a squircle) inside the middle 80 %: all of it in there
  'icon-maskable-512.png': await icon(512, { ...safe({ d: 0.52, c: 0.46, b: 0.17 }), background: RING }),
  'apple-touch-icon.png': await icon(180, { ...ANY, background: RING }),
  'favicon-32.png': await icon(32, { d: 0.8, c: 0.42, b: 0.34 })
};

for (const [name, pipeline] of Object.entries(files)) {
  await pipeline.toFile(OUT + name);
  console.log(`admin/${name.padEnd(22)} ${(statSync(OUT + name).size / 1024).toFixed(1)} KB`);
}
