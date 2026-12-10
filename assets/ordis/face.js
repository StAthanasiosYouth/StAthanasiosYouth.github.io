/* generated from 03-expressions/ordis-face.js — do not edit */
(function(){
// Ordis face screen — one LED dot-matrix system for every expression.
// Every shape is painted with a fixed dot pattern (userSpaceOnUse), so it
// keeps the LED look of the approved hero image, and stays animatable
// (plain elements, no masks). Motion lives in ordis-face.css.
// Coordinates are local to the screen box: 430 x 230, placed at (345, 312)
// on the 1122 x 1402 master image.

const SCREEN = { x: 345, y: 312, w: 430, h: 230, imageW: 1122, imageH: 1402 };

const L = { x: 122, y: 121 };   // left eye centre (viewer's left)
const R = { x: 314, y: 121 };   // right eye centre

// shape helpers — class "s" = stroked, "f" = filled; extra classes animate
const arcUp = (c, r = 60, drop = 22, cls = '') =>
  `<path class="s ${cls}" d="M${c.x - r + 2},${c.y + drop} A${r},${r} 0 0 1 ${c.x + r - 2},${c.y + drop}" stroke-width="26"/>`;
const arcDown = (c, r = 56, lift = 6, w = 18, cls = '') =>
  `<path class="s ${cls}" d="M${c.x - r},${c.y + lift} Q${c.x},${c.y + lift + 30} ${c.x + r},${c.y + lift}" stroke-width="${w}"/>`;
const pill = (c, dx = 0, dy = 0, h = 74, w = 42, cls = '') =>
  `<rect class="f ${cls}" x="${c.x + dx - w / 2}" y="${c.y + dy - h / 2}" width="${w}" height="${h}" rx="${w / 2}"/>`;
const ring = (c, r = 38, cls = '') => `<circle class="s ${cls}" cx="${c.x}" cy="${c.y}" r="${r}" stroke-width="22"/>`;
const line = (x1, y1, x2, y2, w = 20, cls = '') =>
  `<path class="s ${cls}" d="M${x1},${y1} L${x2},${y2}" stroke-width="${w}"/>`;
const g = (cls, inner) => `<g class="${cls}">${inner}</g>`;
const spiral = c => `<path class="s" stroke-width="12" d="M${c.x},${c.y} m0,-4 a4,4 0 1 1 -4,4 a10,10 0 1 1 10,10 a18,18 0 1 1 -18,-18 a28,28 0 1 1 28,28"/>`;

const EXPRESSIONS = {
  neutral: { ar: 'عادي', use: 'الحالة الافتراضية: بيرمش وبيبص يمين وشمال',
    shapes: g('look', g('blink', pill(L) + pill(R))) },
  happy: { ar: 'سعيد', use: 'الترحيب العام والرد الناجح (زي صورة البطل)',
    shapes: g('bounce', arcUp(L) + arcUp(R)) },
  welcome: { ar: 'بيرحب', use: 'أول ما الشات يتفتح',
    shapes: g('pop', g('bounce', arcUp(L, 56, 14) + arcUp(R, 56, 14))) +
      `<path class="s draw" d="M178,178 Q218,212 258,178" stroke-width="18" pathLength="100"/>` },
  wink: { ar: 'بيغمز', use: 'إفيه أو معلومة خفيفة',
    shapes: g('tilt', pill(L) + g('wink-open', pill(R)) + g('wink-shut', arcUp(R))) },
  surprised: { ar: 'مندهش', use: 'لما المستخدم يكتشف حاجة جديدة، أو لما حد يمسكه فجأة',
    shapes: g('jolt', ring(L) + ring(R)) + `<circle class="s jolt" cx="218" cy="196" r="13" stroke-width="10"/>` },
  thinking: { ar: 'بيفكر', use: 'وهو بيدور على الإجابة',
    shapes: g('ponder', pill(L, 16, -14, 60)) + g('brow', line(R.x - 40, R.y - 6, R.x + 42, R.y - 26, 20)) +
      `<circle class="f t1" cx="356" cy="198" r="8"/><circle class="f t2" cx="382" cy="184" r="11"/><circle class="f t3" cx="402" cy="162" r="14"/>` },
  typing: { ar: 'بيكتب', use: 'لحد ما الرد يوصل',
    shapes: g('dot d1', `<circle class="f" cx="160" cy="118" r="20"/>`) +
      g('dot d2', `<circle class="f" cx="218" cy="118" r="20"/>`) +
      g('dot d3', `<circle class="f" cx="276" cy="118" r="20"/>`) },
  laughing: { ar: 'بيضحك', use: 'إفيه قوي، أو وهو بيطير بسرعة لما حد بيسحبه',
    shapes: g('giggle',
      `<path class="s" d="M${L.x - 36},${L.y - 34} L${L.x + 30},${L.y} L${L.x - 36},${L.y + 34}" stroke-width="22"/>` +
      `<path class="s" d="M${R.x + 36},${R.y - 34} L${R.x - 30},${R.y} L${R.x + 36},${R.y + 34}" stroke-width="22"/>` +
      `<path class="f mouth" d="M182,170 L254,170 Q254,212 218,212 Q182,212 182,170 Z"/>`) },
  confused: { ar: 'محتار', use: 'سؤال مش واضح، بيطلب توضيح',
    shapes: g('sway', `<path class="s" d="M186,78 A32,32 0 1 1 236,104 Q218,116 218,140" stroke-width="22"/>` +
      `<circle class="f" cx="218" cy="182" r="14"/>`) },
  unsure: { ar: 'مش عارف', use: 'مش لاقي إجابة، بيحوّل للدعم الفني',
    shapes: g('shift', pill(L, 0, 12, 52) + pill(R, 0, 12, 52)) +
      line(L.x - 38, L.y - 30, L.x + 34, L.y - 48, 16) + line(R.x + 38, R.y - 30, R.x - 34, R.y - 48, 16) +
      `<path class="s wobble" d="M190,196 Q204,186 218,196 Q232,206 246,196" stroke-width="12"/>` },
  confident: { ar: 'واثق', use: 'معلومة مؤكدة أو إنجاز (نقط اتضافت، حجز اتأكد)',
    shapes: g('shades',
      `<path class="f" d="M52,92 L192,92 L184,140 Q180,156 162,156 L84,156 Q62,156 58,140 Z"/>` +
      `<path class="f" d="M244,92 L384,92 L378,140 Q374,156 352,156 L274,156 Q256,156 252,140 Z"/>` +
      line(186, 100, 250, 100, 14)) },
  sleepy: { ar: 'نعسان', use: 'لما محدش بيلمس الموقع شوية، أو الشات مقفول',
    shapes: g('breathe', line(L.x - 44, L.y + 14, L.x + 44, L.y + 14, 18) + line(R.x - 44, R.y + 14, R.x + 44, R.y + 14, 18)) +
      g('zz', `<path class="s" d="M352,52 L380,52 L352,80 L380,80" stroke-width="8"/>`) +
      g('zz z2', `<path class="s" d="M386,24 L404,24 L386,42 L404,42" stroke-width="6"/>`) },
  dizzy: { ar: 'دايخ', use: 'لما حد يهزه جامد وهو بيسحبه',
    shapes: g('spin', spiral(L)) + g('spin rev', spiral(R)) +
      `<path class="s wobble" d="M186,196 Q202,184 218,196 Q234,208 250,196" stroke-width="12"/>` },
  calm: { ar: 'هادي', use: 'خبزنا اليومي، مناسبات كنيستنا، تاريخ الكنيسة', dim: 0.8,
    shapes: g('serene', arcDown(L) + arcDown(R)) }
};

let uid = 0;
function paint(shapes, k) {
  return shapes
    .replace(/class="s([^"]*)"/g, (_, c) => `class="${c.trim()}" fill="none" stroke="url(#${k}p)"`)
    .replace(/class="f([^"]*)"/g, (_, c) => `class="${c.trim()}" fill="url(#${k}p)"`);
}
/**
 * faceSVG(name, { full, id }) — SVG markup for one expression.
 *  full=false: just the screen (430x230), laid over the master in a page.
 *  full=true : the whole 1122x1402 canvas with the face in place (for PNG export).
 */
function faceSVG(name, { full = false, id } = {}) {
  const e = EXPRESSIONS[name];
  if (!e) throw new Error('unknown expression ' + name);
  const k = id || `of${++uid}`;
  const face = `
  <defs>
    <pattern id="${k}p" width="9" height="9" patternUnits="userSpaceOnUse">
      <rect width="9" height="9" fill="rgba(127,244,255,.10)"/>
      <circle cx="4.5" cy="4.5" r="3.4" fill="#7ff4ff"/>
    </pattern>
    <filter id="${k}g" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="7" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g filter="url(#${k}g)" opacity="${e.dim ?? 1}">
    <g class="face face--${name}" stroke-linecap="round" stroke-linejoin="round">${paint(e.shapes, k)}</g>
  </g>`;
  if (!full) return `<svg class="ordis-face" data-face="${name}" viewBox="0 0 430 230" overflow="visible" xmlns="http://www.w3.org/2000/svg">${face}</svg>`;
  // still frame for PNG export: the wink shows its shut eye
  const still = `<style>.wink-open{opacity:0}</style>`;
  return `<svg width="${SCREEN.imageW}" height="${SCREEN.imageH}" viewBox="0 0 ${SCREEN.imageW} ${SCREEN.imageH}" xmlns="http://www.w3.org/2000/svg">${still}<g transform="translate(${SCREEN.x},${SCREEN.y})">${face}</g></svg>`;
}

window.OrdisFace = { SCREEN, EXPRESSIONS, faceSVG };
})();
