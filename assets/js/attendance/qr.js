/**
 * «كود حضوري»: the member's QR, drawn as one SVG. Soft joined dots, rounded corners, a navy-to-bronze blend and the family's
 * round logo in the middle. Error correction H (30%) carries the covered middle; every colour of the blend stays dark
 * on a light ground, so any camera reads it (docs/attendance/preview/qr-check.mjs decodes it at phone sizes).
 */

import * as vendor from '../../vendor/qrcode.mjs';

const make = vendor.default || vendor.qrcode;
const QUIET = 3;           // light modules around the code, inside the tile (the tile's own padding adds the rest)
const LOGO = 0.235;        // the logo's circle, as a part of the code's width

const EYES = n => [[0, 0], [n - 7, 0], [0, n - 7]];
const inEye = (x, y, n) => EYES(n).some(([ex, ey]) => x >= ex && x < ex + 7 && y >= ey && y < ey + 7);

let serial = 0;

/* text → the SVG's markup. logo: an address or a data: URL (a data: URL when the picture is saved as a file) */
export function qrSvg(text, { logo = '' } = {}) {
  const q = make(0, 'H');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const id = 'att-qr-' + (++serial);
  const mid = n / 2;
  const hole = logo ? (n * LOGO) / 2 + 0.9 : 0;
  const on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && q.isDark(y, x) && !inEye(x, y, n)
    && !(hole && Math.hypot(x + 0.5 - mid, y + 0.5 - mid) < hole);
  // neighbours join into one soft shape; only a free corner is rounded, so no light gap ever cuts a run
  const R = 0.42;
  let dots = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!on(x, y)) continue;
      const up = on(x, y - 1), down = on(x, y + 1), left = on(x - 1, y), right = on(x + 1, y);
      const tl = up || left ? 0 : R, tr = up || right ? 0 : R, br = down || right ? 0 : R, bl = down || left ? 0 : R;
      const arc = (r, dx, dy) => (r ? `a${r} ${r} 0 0 1 ${dx * r} ${dy * r}` : '');
      dots += `M${x + tl} ${y}H${x + 1 - tr}${arc(tr, 1, 1)}V${y + 1 - br}${arc(br, -1, 1)}H${x + bl}${arc(bl, -1, -1)}V${y + tl}${arc(tl, 1, -1)}z`;
    }
  }
  const eyes = EYES(n).map(([x, y]) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.9" fill="none" stroke="url(#${id})" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="1" fill="url(#${id})"/>`).join('');
  const r = (n * LOGO) / 2;
  const middle = logo ? `<circle cx="${mid}" cy="${mid}" r="${r + 0.35}" fill="#fff" stroke="#b98a35" stroke-width=".35"/><clipPath id="${id}-c"><circle cx="${mid}" cy="${mid}" r="${r - 0.1}"/></clipPath><image href="${logo}" x="${mid - r}" y="${mid - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${id}-c)"/>` : '';
  const size = n + QUIET * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-QUIET} ${-QUIET} ${size} ${size}"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${n}" y2="${n}"><stop offset="0" stop-color="#0b3a78"/><stop offset=".5" stop-color="#071d3d"/><stop offset="1" stop-color="#7a4a0c"/></linearGradient></defs><path d="${dots}" fill="url(#${id})"/>${eyes}${middle}</svg>`;
}
