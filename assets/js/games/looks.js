/**
 * The looks of a game on the wall: the one list of them for the page (the Worker's list of ids: worker/src/games/looks.js).
 * Each has its pictures in assets/img/games/<id>/ (made by tools/games-art/looks.sh) and is told here:
 *   name, line   what the host and the admin choose by
 *   frame        the frame that goes with it until one is chosen (FRAMES, below)
 *   words        what it says to a player who is in, one who arrived, and everyone who arrived
 *   fire         where the light on its mark is, as a share of the picture (what points at the right answer)
 *   sky          [low, middle, top] at the game's start · day = the same at its end · ground = [far, near]
 *   deep         the dark its words stand on
 *   air          what the one shader (world.js) draws in it
 *   walk         its players walk (they hop) instead of floating
 */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export const LOOKS = {
  manara: { frame: 'enamel', name: 'منارة إسكندرية', line: 'بحر بالليل ومراكب', words: ['مركبك جاهز', 'وصلت المينا', 'وصلوا المينا'], fire: [.5, .19], sky: ['#9e4085', '#382180', '#09092b'], day: ['#ffbd6b', '#ed757a', '#333d8f'], ground: ['#0b1030', '#0b1030'], deep: '#0b0733', air: ['WATER', 'STARS', 'CLOUDS', 'SUN', 'BEAM'] },
  family: { frame: 'leather', name: 'كنيستنا', line: 'كحلي ودهبي وفوانيس', words: ['فانوسك منوّر', 'وصلت الكنيسة', 'وصلوا الكنيسة'], fire: [.506, .302], sky: ['#3d6fae', '#143a78', '#050d2b'], day: ['#ffc98a', '#6f86c9', '#17367c'], ground: ['#2a4f8c', '#0a1a40'], deep: '#04122e', air: ['FLOOR', 'STARS', 'CLOUDS', 'SUN'] },
  church: { frame: 'stained', name: 'جوه الكنيسة', line: 'شبابيك ملونة وشموع', words: ['قنديلك منوّر', 'وصلت للنور', 'وصلوا للنور'], fire: [.499, .346], sky: ['#5a2a22', '#33131d', '#12060f'], day: ['#b06a3c', '#6b2b30', '#2a0f20'], ground: ['#7a3a30', '#240b14'], deep: '#22060f', air: ['FLOOR', 'RAYS', 'DUST'] },
  desert: { frame: 'stone', name: 'دير في الصحرا', line: 'رمل وقوافل جمال', words: ['جملك جاهز', 'وصلت الدير', 'وصلوا الدير'], fire: [.538, .266], sky: ['#d9773f', '#6b2f5e', '#140c33'], day: ['#ffd08a', '#e58a5a', '#4a4a8f'], ground: ['#b5622f', '#4a2214'], deep: '#2a1108', air: ['LAND', 'STARS', 'SUN', 'DUST'], walk: true },
  ark: { frame: 'wood', name: 'سفينة نوح', line: 'مطر، وبعده قوس قزح', words: ['حمامتك جاهزة', 'وصلت السفينة', 'وصلوا السفينة'], fire: [.495, .234], sky: ['#4f7d8f', '#234a60', '#081726'], day: ['#ffe0ae', '#6fb3c4', '#1f5a80'], ground: ['#0c2a38', '#0c2a38'], deep: '#04202a', air: ['WATER', 'CLOUDS', 'RAIN', 'BOW', 'SUN'] },
  christmas: { frame: 'ice', name: 'ليلة الميلاد', line: 'المزود والنجمة والتلج', words: ['خروفك جاهز', 'وصلت المزود', 'وصلوا المزود'], fire: [.497, .243], sky: ['#5f74b8', '#1f2f78', '#060b2c'], day: ['#ffc4b0', '#7a80c8', '#22347e'], ground: ['#9db4e6', '#3c4f96'], deep: '#071433', air: ['LAND', 'STARS', 'SNOW'], walk: true },
  easter: { frame: 'gem', name: 'فجر القيامة', line: 'القبر الفاضي والفجر', words: ['فراشتك جاهزة', 'وصلت للنور', 'وصلوا للنور'], fire: [.501, .2825], sky: ['#e08a8f', '#7a4a8f', '#231a4f'], day: ['#ffe2a0', '#f0a08f', '#6a78b8'], ground: ['#6f8a58', '#26402c'], deep: '#2a1538', air: ['LAND', 'STARS', 'CLOUDS', 'SUN', 'RAYS', 'GRASS'] },
  nile: { frame: 'papyrus', name: 'على النيل', line: 'نخل وفلايك وغروب', words: ['فلوكتك جاهزة', 'وصلت البر', 'وصلوا البر'], fire: [.502, .425], sky: ['#ef8350', '#8f3b6b', '#1d1440'], day: ['#ffdf9a', '#8fb8c4', '#2f6f9f'], ground: ['#0a2638', '#0a2638'], deep: '#06202f', air: ['WATER', 'STARS', 'CLOUDS', 'SUN'] },
  sea: { frame: 'pearl', name: 'جوه البحر', line: 'حوت يونان والمرجان', words: ['سمكتك جاهزة', 'وصلت اللؤلؤة', 'وصلوا اللؤلؤة'], fire: [.491, .554], sky: ['#08395c', '#07466c', '#0c6383'], day: ['#0b5670', '#0d6a80', '#23848f'], ground: ['#1f6f86', '#0a2c4a'], deep: '#03233a', air: ['LAND', 'RAYS', 'BUBBLES', 'CAUSTIC'] },
  space: { frame: 'metal', name: 'الفضا', line: 'صاروخ ونجوم وأطباق', words: ['طبقك الطاير جاهز', 'وصلت القاعدة', 'وصلوا القاعدة'], fire: [.5, .206], sky: ['#2b2450', '#120f2e', '#05040f'], day: ['#5a3f8f', '#2a2060', '#0c0a24'], ground: ['#77759a', '#24233c'], deep: '#0c0b1d', air: ['LAND', 'STARS', 'NEBULA', 'PLANET', 'CRATER'] },
  stadium: { frame: 'race', name: 'ملعب التحديات', line: 'كاس وجمهور وسباق', words: ['عربيتك جاهزة', 'وصلت خط النهاية', 'وصلوا خط النهاية'], fire: [.497, .229], sky: ['#7a2f9f', '#3a1470', '#100530'], day: ['#ff9a4f', '#8a2f9f', '#2a1060'], ground: ['#4b2a86', '#1a0c3c'], deep: '#170838', air: ['TRACK', 'SPOTS', 'CONFETTI'], walk: true },
  eden: { frame: 'leaf', name: 'جنة عدن', line: 'شجرة كبيرة وخضرة', words: ['دعسوقتك جاهزة', 'وصلت الشجرة', 'وصلوا الشجرة'], fire: [.478, .252], sky: ['#5fa88f', '#1f6a70', '#0a2a3f'], day: ['#ffeaa8', '#7fc4b0', '#2a7a98'], ground: ['#4f8f45', '#153a20'], deep: '#06261c', air: ['LAND', 'CLOUDS', 'SUN', 'GRASS', 'DUST'], walk: true }
};
/* What the question, the choices and the scores stand in, chosen apart from the look: any goes with any. Each is a thing of its
   own, drawn by tools/games-art/frames.py into assets/img/games/frames/<id>/. ink = a light one: dark words on it */
export const FRAMES = {
  enamel: { name: 'مينا ودهب' }, glass: { name: 'إزاز' }, neon: { name: 'نيون' }, gem: { name: 'جواهر' }, balloon: { name: 'بالونات' }, papyrus: { name: 'ورق بردي', ink: true },
  ribbon: { name: 'شرايط قماش' }, wood: { name: 'خشب وحبال' }, stone: { name: 'حجر منوّر' }, stained: { name: 'زجاج ملون' }, mosaic: { name: 'موزاييك' }, ice: { name: 'تلج' },
  metal: { name: 'معدن' }, race: { name: 'سباق' }, leaf: { name: 'ورق شجر' }, pearl: { name: 'لؤلؤ وصدف' }, bricks: { name: 'مكعبات' }, bulbs: { name: 'لمبات مسرح' },
  marble: { name: 'رخام', ink: true }, chalk: { name: 'سبورة وطباشير' }, leather: { name: 'كتاب جلد' }, pixel: { name: 'بكسل' }
};
export const FIRST = 'manara';
export const lookOf = id => (Object.hasOwn(LOOKS, id || '') ? id : FIRST);
export const frameOf = (id, look) => (Object.hasOwn(FRAMES, id || '') ? id : LOOKS[lookOf(look)].frame);

const vec = h => `vec3(${rgb(h).map(n => n.toFixed(3)).join(', ')})`;
/* the look, as the first lines of the shader */
export const shaderOf = id => {
  const k = LOOKS[id];
  return k.air.map(a => `#define ${a}\n`).join('') + [['N', k.sky], ['Y', k.day], ['G', k.ground]].map(([n, list]) => list.map((c, i) => `#define ${n}${i} ${vec(c)}\n`).join('')).join('');
};
/* the same sky standing still, for a page or a computer that does not draw it */
export const flatOf = (id, horizon) => {
  const k = LOOKS[id], h = (1 - horizon) * 100;
  return `linear-gradient(${k.sky[2]}, ${k.sky[1]} ${(h * .6).toFixed(0)}%, ${k.sky[0]} ${h.toFixed(1)}%, ${k.ground[0]} ${(h + .6).toFixed(1)}%, ${k.ground[1]})`;
};
export const deepOf = id => rgb(LOOKS[id].deep).map(n => Math.round(n * 255)).join(' ');
