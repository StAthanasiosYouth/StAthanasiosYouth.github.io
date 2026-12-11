/* first generated from 03-expressions/ordis-face.js; since 2026-12-11 (owner: «كل الأشكال اللي تيجي في بالك») the
   extra expressions after «calm» live only here. Their motion is in ordis.css (.face--angry …). */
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
const star = (c, ro, ri) => { let d = ''; for (let i = 0; i < 10; i++) { const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / 5; d += (i ? 'L' : 'M') + (c.x + r * Math.cos(a)).toFixed(1) + ',' + (c.y + r * Math.sin(a)).toFixed(1); } return d + 'Z'; };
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
    shapes: g('serene', arcDown(L) + arcDown(R)) },
  /* ---- 2026-12-11: more feelings for the screen ---- */
  angry: { ar: 'غضبان', use: 'لما حد يرجّه جامد، أو يطنّشه كتير',
    shapes: g('rage', line(L.x - 52, L.y - 62, L.x + 40, L.y - 30, 20) + line(R.x + 52, R.y - 62, R.x - 40, R.y - 30, 20) +
      pill(L, 0, 12, 46, 40) + pill(R, 0, 12, 46, 40)) +
      g('grit', `<path class="s" d="M178,204 Q218,182 258,204" stroke-width="14"/>`) +
      g('vein', `<path class="s" d="M370,40 l14,14 m0,-14 l-14,14 M392,30 l10,10 m0,-10 l-10,10" stroke-width="7"/>`) },
  fedup: { ar: 'مخنوق', use: 'زهقان، بينفخ',
    shapes: g('huff', line(L.x - 46, L.y + 4, L.x + 46, L.y + 4, 16) + pill(L, 0, 26, 26, 40) +
      line(R.x - 46, R.y + 4, R.x + 46, R.y + 4, 16) + pill(R, 0, 26, 26, 40)) +
      `<path class="s" d="M188,200 Q198,192 208,200 Q218,208 228,200 Q238,192 248,200" stroke-width="11"/>` +
      g('puff p1', `<circle class="s" cx="40" cy="60" r="14" stroke-width="7"/>`) + g('puff p2', `<circle class="s" cx="392" cy="60" r="14" stroke-width="7"/>`) },
  sad: { ar: 'زعلان', use: 'لما يتطنش، أو حد يقوله حاجة تزعل',
    shapes: g('droop', line(L.x - 46, L.y - 30, L.x + 36, L.y - 52, 16) + line(R.x + 46, R.y - 30, R.x - 36, R.y - 52, 16) +
      pill(L, 0, 14, 50, 38) + pill(R, 0, 14, 50, 38) +
      `<path class="s" d="M186,210 Q218,180 250,210" stroke-width="14"/>`) },
  crying: { ar: 'بيعيط', use: 'زعل كبير (بهزار)',
    shapes: g('sob', line(L.x - 46, L.y - 34, L.x + 36, L.y - 54, 16) + line(R.x + 46, R.y - 34, R.x - 36, R.y - 54, 16) +
      arcUp(L, 44, 18) + arcUp(R, 44, 18) +
      `<ellipse class="s" cx="218" cy="196" rx="24" ry="16" stroke-width="11"/>`) +
      g('tear ta', `<path class="f" d="M${L.x - 10},${L.y + 34} q10,-16 20,0 a10,10 0 1 1 -20,0 Z"/>`) +
      g('tear tb', `<path class="f" d="M${R.x - 10},${R.y + 34} q10,-16 20,0 a10,10 0 1 1 -20,0 Z"/>`) },
  love: { ar: 'بيحب', use: 'كلام حلو، مينا، الخدمة',
    shapes: g('beat', [L, R].map(c => `<path class="f" d="M${c.x},${c.y + 38} C${c.x - 66},${c.y - 2} ${c.x - 36},${c.y - 58} ${c.x},${c.y - 24} C${c.x + 36},${c.y - 58} ${c.x + 66},${c.y - 2} ${c.x},${c.y + 38} Z"/>`).join('')) +
      `<path class="s" d="M190,196 Q218,214 246,196" stroke-width="12"/>` },
  starry: { ar: 'منبهر', use: 'حاجة جامدة، إنجاز، نقط كتير',
    shapes: [L, R].map(c => g('twirl', `<path class="f" d="${star(c, 48, 20)}"/>`)).join('') +
      `<path class="f" d="M192,184 L244,184 Q244,214 218,214 Q192,214 192,184 Z"/>` },
  shy: { ar: 'مكسوف', use: 'حد شكره أو مدحه',
    shapes: g('bashful', arcUp(L, 44, 16) + arcUp(R, 44, 16)) +
      g('blush', [L, R].map(c => [-26, 0, 26].map(d => `<circle class="f" cx="${c.x + d}" cy="${c.y + 50}" r="7"/>`).join('')).join('')) +
      `<path class="s" d="M204,196 Q218,206 232,196" stroke-width="10"/>` },
  scared: { ar: 'خايف', use: 'حاجة فجأة، أو حد بيرميه',
    shapes: g('tremble', ring(L, 34) + ring(R, 34) + `<circle class="f" cx="${L.x}" cy="${L.y}" r="10"/><circle class="f" cx="${R.x}" cy="${R.y}" r="10"/>` +
      `<path class="s" d="M174,200 L189,188 L204,200 L218,188 L232,200 L247,188 L262,200" stroke-width="10"/>`) },
  smug: { ar: 'فاكر نفسه', use: 'بيتمنظر، عارف الإجابة',
    shapes: g('smirk', [L, R].map(c => `<path class="f" d="M${c.x - 46},${c.y} L${c.x + 46},${c.y} Q${c.x + 42},${c.y + 40} ${c.x},${c.y + 40} Q${c.x - 42},${c.y + 40} ${c.x - 46},${c.y} Z"/>`).join('') +
      `<path class="s" d="M196,198 Q228,208 256,184" stroke-width="12"/>`) },
  skeptical: { ar: 'مش مصدق', use: 'حاجة مش داخلة دماغه',
    shapes: g('squint', line(L.x - 42, L.y + 8, L.x + 42, L.y + 8, 18)) + g('lift', line(R.x - 42, R.y - 56, R.x + 42, R.y - 70, 16) + pill(R, 0, 6, 64, 40)) +
      line(192, 198, 246, 192, 12) },
  excited: { ar: 'متحمس', use: 'مفاجأة حلوة، احتفال',
    shapes: g('hype', ring(L, 40) + ring(R, 40) + `<circle class="f" cx="${L.x + 8}" cy="${L.y - 8}" r="14"/><circle class="f" cx="${R.x + 8}" cy="${R.y - 8}" r="14"/>` +
      `<path class="f" d="M180,176 L256,176 Q256,218 218,218 Q180,218 180,176 Z"/>`) +
      g('spark s1', `<path class="f" d="${star({ x: 30, y: 40 }, 16, 6)}"/>`) + g('spark s2', `<path class="f" d="${star({ x: 404, y: 196 }, 14, 5)}"/>`) },
  fainted: { ar: 'مغمى عليه', use: 'اتخبط جامد، أو اتلف كتير',
    shapes: g('faint', [L, R].map(c => line(c.x - 30, c.y - 30, c.x + 30, c.y + 30, 18) + line(c.x + 30, c.y - 30, c.x - 30, c.y + 30, 18)).join('') +
      `<path class="s" d="M186,198 Q202,188 218,198 Q234,208 250,198" stroke-width="11"/>`) },
  mischief: { ar: 'ناوي على شر', use: 'مقلب أو هزار تقيل',
    shapes: g('scheme', `<path class="f" d="M${L.x - 48},${L.y - 14} L${L.x + 44},${L.y + 6} Q${L.x + 30},${L.y + 36} ${L.x - 4},${L.y + 34} Q${L.x - 40},${L.y + 30} ${L.x - 48},${L.y - 14} Z"/>` +
      `<path class="f" d="M${R.x + 48},${R.y - 14} L${R.x - 44},${R.y + 6} Q${R.x - 30},${R.y + 36} ${R.x + 4},${R.y + 34} Q${R.x + 40},${R.y + 30} ${R.x + 48},${R.y - 14} Z"/>` +
      `<path class="s" d="M166,184 Q218,226 270,184" stroke-width="13"/>`) }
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
