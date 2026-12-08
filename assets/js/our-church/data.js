/*
 * «حول كنيستنا» (/our-church/) — the page's data, from the approved P7 preview (rev. 2, owner 2026-12-02: English digits, no sources section on the page; every date keeps its
 * source HERE, in the data, as the coordinator's rule asks: the admin shows it, the page does not).
 *   - daily-bread/saints/registry.json (P2–P4) and daily-bread/data/occasions.json (published, P5)
 *   - khobzna-work/film-hekayet-ab/REPORT.md §8 (milestones), §9 (chapters)
 *   - khobzna-work/church-photos/facebook-2020/README.md (the page captions, approved as a source 2026-11-24)
 * Coptic dates are computed in code (assets/js/bread/coptic.js), never copied.
 */
import { toCoptic, MONTHS } from '../bread/coptic.js';
import { DIMS } from './p8-dims.js';
import { TODAY_DIMS } from './today-dims.js';

export const ROOT = new URL('../../../', import.meta.url).href;
const GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const gDate = iso => { const [y, m, d] = iso.split('-').map(Number); return d ? `${d} ${GM[m - 1]} ${y}` : m ? `${GM[m - 1]} ${y}` : String(y); };
export const gShort = iso => { const [, m, d] = iso.split('-').map(Number); return `${d} ${GM[m - 1]}`; };
export const cDate = iso => { if (iso.length < 10) return ''; const c = toCoptic(iso); return `${c.d} ${MONTHS[c.m - 1]} ${c.y}`; };
export const M = id => `${ROOT}media/2026/img-${id}.webp`;
export const L = f => `${ROOT}assets/media/our-church/${f}`;

/* the sources stay in the data (admin, P7-PROGRESS); the page shows none (owner 2026-12-02) */
export const SOURCES = {
  fb: 'https://www.facebook.com/profile.php?id=100063825374682', takla: 'https://st-takla.org/Coptic-History/places/africa/egypt/red-sea/saint-abosefein-church-safaga.html',
  makarios: 'https://st-takla.org/Saints/bishops/meem/makarius-quena.html', theophilus: 'https://copticorthodox.church/en/past-bishops/bishop-theophilos/',
  youm7: 'https://www.youm7.com/story/2019/2/14/x/4140630', film: 'https://www.youtube.com/watch?v=6RbIo0UUJtk', ilarion: 'https://copticorthodox.church/en/bishops/bishop-elarion-2/',
  ahram: 'https://gate.ahram.org.eg/News/2248155.aspx', youm7b: 'https://www.youm7.com/story/2021/11/4/x/5521990', tawadros: 'https://st-takla.org/Saints/popes/118/pope-tawadrous-ii.html', owner: ''
};

/* «حكاية كنيستنا»: three buildings and the altar, no years (none is written anywhere; nothing is invented).
   P8 (owner 2026-12-03): the titles and words are the owner's own (written with ChatGPT and approved by him); the
   altar's text stays from P7. `set` opens the photos of that stage, `setCap` is the line under them. */
export const ORIGIN = {
  kicker: 'حكاية نعتز بها', title: 'كنيستنا عبر السنين',
  intro: 'لكل كنيسة حكاية، وحكاية كنيستنا نحملها في قلوبنا بكل محبة وامتنان. وبين صور الماضي وذكريات الحاضر، نستعيد صفحات عزيزة من تاريخ كنيستنا، ونحفظها للأجيال القادمة، شاكرين الله من أجل كل من حمل أمانة الخدمة والرعاية.'
};
export const STORY = [
  { n: 'I', k: 'الكنيسة الأولى', title: 'هنا بدأت الحكاية', text: 'هنا بدأت حكاية كنيستنا، مع أول كنيسة في مدينة سفاجا تحمل اسم الشهيد العظيم أبي سيفين، وكان أغلب بنائها من الخشب. ومن بين الصور التي نحتفظ بها، نستعيد مشاهد من مراحل تشييدها، ونتأمل بمحبة تلك البدايات التي أصبحت جزءًا عزيزًا من تاريخنا.', pic: L('fb-03.webp'), pic2: L('fb-04.webp'), cap: 'أثناء بنائها', set: 'first', setCap: 'من أرشيف تشييد كنيستنا الأولى.', src: 'fb' },
  { n: 'II', k: 'الكنيسة الثانية', title: 'صفحة أخرى من الحكاية', text: 'ومع امتداد المسيرة، جاءت الكنيسة الثانية لتصبح صفحة أخرى من تاريخ كنيستنا، قبل بناء كنيستنا الحالية. نحتفظ بصور تلك المرحلة، بما تحمله من ذكريات عزيزة وصلوات ولقاءات جمعت الآباء وشعب الكنيسة.', pic: M('33ce0d33'), cap: 'من الكنيسة الثانية', set: 'second', setCap: 'ذكريات من كنيستنا الثانية.', src: 'fb' },
  { n: 'III', k: 'كنيستنا اليوم', title: 'مسيرة تستمر بنعمة الله', text: 'واليوم، نواصل المسيرة في كنيستنا، حاملين بمحبة ما تسلّمناه من آبائنا، وشاكرين الله من أجل كل يد امتدت للخدمة، وكل قلب شارك في هذه الحكاية. نصلّي أن تظل كنيستنا بيتًا للصلاة والمحبة، يجمع أبناءها عبر الأجيال.', pic: L('today/t1.webp'), cap: 'صحن كنيستنا اليوم', set: 'today', setCap: 'جولة بالصور في كنيستنا اليوم.' },
  { n: '✠', k: 'محطة من تاريخنا', title: 'تدشين مذبح كنيستنا', text: 'في يوم مبارك من تاريخ كنيستنا، دُشِّن مذبح الشهيد العظيم أبي سيفين بزيت الميرون المقدس، في حبرية مثلث الرحمات الأنبا ثاؤفيلس، وبمشاركة عدد من الآباء الأساقفة.', pic: M('7e55bbcd'), cap: 'أثناء تدشين المذبح', noYear: true, src: 'fb' }
];

/* P8 (owner 2026-12-03): the archive. Where each photo goes and why: docs/daily-bread/saints/p8/PHOTOS.md. A caption is
   the owner's approved line, or what is written on the photo; a photo with neither carries its group's title only.
   The same file is used in more than one place where it belongs to both (never a second copy). */
const P = id => L(`p8/${id}.webp`);
const pic = (id, cap = '', extra) => ({ id, cap, pic: P(id), small: L(`p8/${id}-480.webp`), w: DIMS[id][0], h: DIMS[id][1], ...(extra || {}) });
const FB3 = { id: 'fb03', pic: L('fb-03.webp'), small: L('fb-03-480.webp'), w: 960, h: 800 };
const FB4 = { id: 'fb04', pic: L('fb-04.webp'), small: L('fb-04-480.webp'), w: 866, h: 960 };
const SECOND = { id: 'second', pic: M('33ce0d33'), small: M('33ce0d33').replace('.webp', '-480.webp'), w: 720, h: 960 };
export const BEGIN_CAP = 'من ذكريات بداية الخدمة الكهنوتية لأبينا.';
export const ORDAINED = 'سيامة أبونا إبراهيم على يد الأنبا مكاريوس.';

/* Stage 02 (owner 2026-12-08): «كنيستنا اليوم», new photos (F:New folder6_12_06, graded in Photoshop: docs/stage02);
   beside the old photos, never instead of them. The order walks in from the door to the altar. */
const TD = (id, cap) => ({ id, cap, pic: L(`today/${id}.webp`), small: L(`today/${id}-480.webp`), w: TODAY_DIMS[id][0], h: TODAY_DIMS[id][1] });
export const TODAY_TOUR = {
  kicker: 'كنيستنا اليوم', title: 'جولة في كنيستنا اليوم',
  text: 'صور حديثة من داخل كنيستنا، التُقطت في ديسمبر 2026: من صحن الكنيسة، إلى حامل الأيقونات، إلى الهيكل والمذبح.'
};

/* the photo sets: each opens large with its captions (the lightbox walks one set) */
export const SETS = {
  first: [{ ...FB3, cap: 'من أرشيف تشييد كنيستنا الأولى.' }, { ...FB4, cap: 'من أرشيف تشييد كنيستنا الأولى.' }],
  second: [{ ...SECOND, cap: 'ذكريات من كنيستنا الثانية.' }],
  today: [TD('t1', 'صحن كنيستنا اليوم، من آخرها حتى الهيكل.'), TD('t2', 'حامل الأيقونات أمام الهيكل.'), TD('t3', 'مقصورة الشهيد العظيم أبي سيفين، شفيع كنيستنا.'), TD('t4', 'المذبح تحت أيقونة السيد المسيح ضابط الكل.'), TD('t5', 'المذبح داخل الهيكل.'), TD('t6', 'الهيكل والمذبح.')],
  weddings: [pic('w1', 'أفراح من ذاكرة كنيستنا'), pic('w2', 'أفراح من ذاكرة كنيستنا'), pic('w3', 'أفراح من ذاكرة كنيستنا')],
  people: [pic('p3', 'وجوه وذكريات من كنيستنا'), pic('g1', 'وجوه وذكريات من كنيستنا'), pic('p2', 'وجوه وذكريات من كنيستنا'), pic('s1', 'وجوه وذكريات من كنيستنا')],
  makarios: [pic('o6', 'تنيّح بسلام يوم الأحد 3 فبراير 1991.'), pic('b2', ORDAINED, { date: '1988-02-21' }), pic('o4', 'مثلث الرحمات الأنبا مكاريوس')],
  theophilus: [pic('t1', 'مثلث الرحمات الأنبا ثاؤفيلس مع أبونا إبراهيم وأبونا إسحاق.'), pic('o5', 'من ذكريات أبينا الأنبا ثاؤفيلس مع الآباء الكهنة.')],
  priests: [pic('k1', 'آباء تجمعهم المحبة والخدمة'), pic('t1', 'مثلث الرحمات الأنبا ثاؤفيلس مع أبونا إبراهيم وأبونا إسحاق.'), pic('k2', 'آباء تجمعهم المحبة والخدمة'), pic('k3', 'آباء تجمعهم المحبة والخدمة')]
};

export const MAKARIOS = {
  kicker: 'من ذاكرة الآباء', title: 'مثلث الرحمات الأنبا مكاريوس', sub: 'أسقف قنا المتنيح',
  text: 'نحتفظ بمحبة بذكرى مثلث الرحمات الأنبا مكاريوس، أسقف قنا المتنيح، وبالصور التي توثّق لحظات عزيزة من تاريخ كنيستنا، ومنها سيامة أبينا القمص إبراهيم إسراڤيم.'
};
export const THEO = {
  kicker: 'أبوة لا تُنسى', title: 'مثلث الرحمات الأنبا ثاؤفيلس',
  text: 'نستعيد بمحبة ذكريات مثلث الرحمات الأنبا ثاؤفيلس، ونحتفظ بصوره بين صفحات تاريخ كنيستنا، شاكرين الله من أجل أبوته ورعايته. وإن غاب عن أعيننا، تبقى ذكراه عزيزة في قلوبنا.',
  setTitle: 'ذكريات مع أبينا الأسقف', setText: 'صور من أرشيف كنيستنا، نستعيد من خلالها ذكريات أبينا الأنبا ثاؤفيلس مع الآباء وشعب الكنيسة.', film: 1330
};
export const PRIESTS = { title: 'آباء تجمعهم المحبة والخدمة', text: 'بين صور الماضي، نحتفظ بذكريات تجمع آباءنا الكهنة، ونشكر الله من أجل محبتهم وتعبهم في خدمة المذبح ورعاية الشعب. نذكر بمحبة من رقدوا على رجاء القيامة، ونصلّي من أجل من يواصلون المسيرة.' };
export const PEOPLE = { title: 'وجوه وذكريات من كنيستنا', text: 'وجوه تحمل ذكريات عزيزة، وصور تجمع أبناء كنيستنا عبر السنين. نحتفظ بها بمحبة، فهي جزء من حكاية الكنيسة التي تجمعنا في بيت واحد، وأسرة واحدة في المسيح.' };
export const WEDDING = { title: 'أفراح من ذاكرة كنيستنا', text: 'من بين الصور التي نحتفظ بها بمحبة، صور من أوائل الأفراح التي أُقيمت في كنيستنا القديمة، ومن أول الأفراح التي صلّى فيها أبونا إبراهيم.', src: 'fb' };
export const MEMORY = {
  title: 'ذاكرة نحفظها للأجيال',
  text: ['ليست هذه الصور مجرد ذكريات من الماضي، بل صفحات عزيزة من حكاية كنيستنا، نحفظها بمحبة، ونشاركها مع الأجيال القادمة، ليظل تاريخ كنيستنا حاضرًا في قلوب أبنائها.',
    'نشكر الله من أجل آبائنا، ومن أجل كل من حمل أمانة الخدمة والرعاية، ونصلّي أن تستمر المسيرة بنعمته وبركته.'],
  thanks: 'نتقدّم بالشكر إلى صفحة محبي القمص إبراهيم كاهن كنيسة أبي سيفين بسفاجا، وإلى كل من ساهم في حفظ هذه الصور والذكريات العزيزة من تاريخ كنيستنا.'
};

/* Fr Ibrahim (living; owner: «ربنا يحفظه لنا ويديم كهنوته»). Priest 1988-02-21, hegumen 1990-04-30 (registry). */
export const FATHER = {
  id: 'father', kicker: 'من ذاكرة كنيستنا', name: 'أبونا القمص إبراهيم إسراڤيم',
  intro: 'بين صفحات تاريخ كنيستنا، نحتفظ بمحبة بصور وذكريات أبينا القمص إبراهيم إسراڤيم، شاكرين الله من أجل أبوته ومحبته وخدمته للمذبح، ونصلّي أن يحفظه لنا ويديم كهنوته المبارك.',
  verse: 'كهنتك يلبسون البر، وأتقياؤك يهتفون', verseRef: 'مز 132: 9',   // written on the owner's design of his picture (2020)
  pic: P('main'), alt: 'أبونا القمص إبراهيم إسراڤيم',
  rows: [['السيامة الكهنوتية', '1988-02-21'], ['القمصية', '1990-04-30']],
  film: 1477, filmWord: 'تاريخ كنيستنا بصوت أبينا', albumWord: 'صور وذكريات أبينا'
};
/* the beginning of his priesthood: the three named by the owner first, in their order */
export const BEGIN = {
  title: 'بداية المسيرة الكهنوتية',
  text: 'نستعيد بمحبة صورًا من بداية المسيرة الكهنوتية لأبينا، منذ ما قبل السيامة، مرورًا بنوال نعمة الكهنوت، وصولًا إلى ذكريات خدمته الأولى للمذبح.',
  steps: [pic('b1', 'أبونا إبراهيم قبل السيامة الكهنوتية.'), pic('b2', ORDAINED, { date: '1988-02-21' }), pic('b3', 'أول قداس لأبينا القمص إبراهيم إسراڤيم.')],
  more: [pic('b4', BEGIN_CAP), pic('b5', BEGIN_CAP), pic('o2', BEGIN_CAP), pic('b6', BEGIN_CAP), pic('o1', BEGIN_CAP)]
};
const BEGIN_ALL = [...BEGIN.steps, ...BEGIN.more];
SETS.begin = BEGIN_ALL;
export const ALBUM = [
  { k: 'past', title: 'صفحات من الماضي', sub: 'صور تحمل بين تفاصيلها ذكريات عزيزة من تاريخ كنيستنا، نحتفظ بها بمحبة وامتنان.',
    pics: [pic('o3', 'صورة من ذكريات أبينا.'), pic('h2', 'صورة من ذكريات أبينا.'), pic('h1', 'من لحظات الصلاة.'), pic('h3', 'صورة من ذكريات أبينا.')] },
  { k: 'altar', title: 'أمام مذبح الرب', sub: 'لقطات من صلوات أبينا وخدمته للمذبح، نحتفظ بها شاكرين الله من أجل نعمة الكهنوت.',
    pics: [pic('a1'), pic('a2'), pic('a3'),
      pic('a4'), pic('a5'), pic('p1')] },
  { k: 'sons', title: 'وسط أبنائه', sub: 'ذكريات عزيزة تجمع أبانا بأبنائه، صغارًا وكبارًا، وتحمل في تفاصيلها معنى الأبوة والمحبة.',
    pics: [pic('s1', 'صورة من ذكريات أبينا.'), pic('p2', 'صورة من ذكريات أبينا.'), pic('s3', 'صورة من ذكريات أبينا.'), pic('s2', 'صورة من ذكريات أبينا.'), pic('s4', 'صورة من ذكريات أبينا.')] },
  { k: 'faces', title: 'ملامح من الأبوة', sub: 'صور عزيزة لأبينا، نحتفظ بها بكل محبة، ونصلّي أن يديم الله لنا بركة وجوده وأبوته.',
    pics: [pic('v1'), pic('v2'), pic('v3'), pic('v6'),
      pic('v4'), pic('v7'), pic('v5'), pic('v8'), pic('v9')] }
];
// owner 2026-12-03: «أمام مذبح الرب» and «ملامح من الأبوة» show no line under the photos; their group's name is the alt
for (const g of ALBUM) { for (const p of g.pics) p.alt = p.cap || g.title; SETS[g.k] = g.pics; }

/* our two patrons (occasions.json patrons; their hymns: the recordings the owner gave, 2026-11-25 and 2026-12-02) */
export const PATRONS = [
  { id: 'mercurius', kicker: 'شفيع كنيستنا', name: 'الشهيد العظيم أبي سيفين', sub: 'فيلوباتير مرقوريوس', pic: M('f6438158'), ai: true, hymn: 'mercurius', hymnTitle: 'مديح الشهيد العظيم أبي سيفين', tone: 'red' },
  { id: 'athanasius', kicker: 'شفيع أسرتنا', name: 'القديس البابا أثناسيوس الرسولي', sub: 'حامي الإيمان', pic: M('d6052d80'), ai: true, hymn: 'athanasius', hymnTitle: 'مديح البابا أثناسيوس الرسولي', tone: 'blue' }
];

/* «رعاتنا»: the shepherds, in order; reposed and living (registry + occasions.json) */
export const POPE = { id: 'tawadros', name: 'قداسة البابا تواضروس الثاني', role: 'بابا الإسكندرية وبطريرك الكرازة المرقسية، البابا الـ118', pic: M('bc3f23c3'), since: '2012-11-18', sinceWord: 'جلوسه', occ: 'tawadrosenthronement', src: 'tawadros' };
export const BISHOPS = [
  { id: 'makariosqena', name: 'مثلث الرحمات الأنبا مكاريوس', role: 'أسقف قنا والبحر الأحمر', pic: M('a0c38fb6'), from: '1965-09-19', to: '1991-02-03', reposed: true, note: 'كانت منطقة البحر الأحمر تابعة لإيبارشيته، وفي عهده كانت البدايات الأولى لمسيرة كنيستنا، وبعد نياحته أصبحت منطقة البحر الأحمر إيبارشية مستقلة.', occs: [['makariosrepose', 'ذكرى نياحته'], ['makariosordination', 'ذكرى سيامته']], occ: 'makariosrepose', src: 'makarios' },
  { id: 'theophilus', name: 'مثلث الرحمات الأنبا ثاؤفيلس', role: 'أول أسقف لإيبارشية البحر الأحمر', pic: M('cf1afea8'), from: '1992-06-14', to: '2019-02-12', reposed: true, note: 'تسلّم الإيبارشية وبها سبعة كهنة وأربع كنائس، من بينها كنيستنا، وفي حبرية نيافته دُشِّن مذبحها.', occ: 'theophilusrepose', src: 'theophilus', film: 1330, more: true },
  { id: 'ilarion', name: 'نيافة الأنبا إيلاريون', role: 'أسقف إيبارشية البحر الأحمر', pic: M('eca07f5d'), from: '2019-06-09', to: null, note: 'سِيم أسقفًا في 9 يونيو 2019، وتجلّس على كرسي إيبارشية البحر الأحمر في الغردقة في 27 يوليو 2019، ليواصل مسيرة الرعاية والخدمة.', occs: [['ilarionordination', 'ذكرى سيامته'], ['ilarionenthronement', 'ذكرى تجليسه']], occ: 'ilarionordination', src: 'ilarion' }
];
export const FATHERS = [
  { id: 'ibrahimisravim', name: 'القمص إبراهيم إسراڤيم', pic: M('8a2135da'), rows: [['السيامة الكهنوتية', '1988-02-21'], ['القمصية', '1990-04-30']], occs: [['ibrahimpriest', 'ذكرى سيامته'], ['ibrahimhegumen', 'ذكرى القمصية']], occ: 'ibrahimpriest', film: 1477, src: 'takla' },
  { id: 'isaacnabih', name: 'القمص إسحاق نبيه', pic: M('b40cf5cf'), rows: [['السيامة الكهنوتية', '1997-08-31'], ['القمصية', '2019-08']], occs: [['isaacpriest', 'ذكرى سيامته']], occ: 'isaacpriest', src: 'takla' },
  { id: 'angelosmourad', name: 'القس أنجيلوس مراد', pic: M('c5072558'), rows: [['السيامة الكهنوتية', '2021-03-20']], occs: [['ordination2021', 'ذكرى سيامته']], occ: 'ordination2021', src: 'youm7b' },
  { id: 'philopaterromany', name: 'القس فيلوباتير روماني', pic: M('cf1a07c1'), rows: [['السيامة الكهنوتية', '2021-03-20']], occs: [['ordination2021', 'ذكرى سيامته']], occ: 'ordination2021', src: 'youm7b' }
];

/* Bishop Theophilus: his 12 milestones from the registry (P2) */
export const THEOPHILUS = [
  ['1942-04-01', 'الميلاد'], ['', 'اسمه قبل الرهبنة: إرميا نعيم', '', 191],
  ['1967', 'تخرّج مهندسًا في جامعة عين شمس'], ['1975-05-06', 'التحق بدير السريان', '', 732], ['1975-10-05', 'رُسم راهبًا باسم أغناطيوس السرياني', '', 877],
  ['1978-01-03', 'نال درجة القسيسية', '', 877], ['1980-10-05', 'نال رتبة القمصية', '', 901], ['1982', 'خدم في باريس حتى 1988', '', 1095],
  ['1992-06-14', 'سِيم أول أسقف لإيبارشية البحر الأحمر', '', 1330], ['2019-02-12', 'تنيّح بسلام', '', 3095], ['2019-02-14', 'صُلّي عليه في الكنيسة البطرسية', '', 3130], ['2019-02-15', 'دُفن في الغردقة', '', 3245]
];

/* «عبر السنين»: three eras; each row is a registry date at publish time */
export const ERAS = [
  { k: 'qena', title: 'حبرية الأنبا مكاريوس', span: '1965 – 1991' },
  { k: 'theo', title: 'حبرية الأنبا ثاؤفيلس', span: '1992 – 2019' },
  { k: 'ilar', title: 'حبرية الأنبا إيلاريون', span: 'من 2019 حتى الآن' }
];
export const YEARS = [
  { era: 'qena', d: '1965-09-19', t: 'سيامة الأنبا مكاريوس أسقفًا على قنا والبحر الأحمر', who: 'makariosqena', occ: 'makariosordination', src: 'makarios', pic: M('a0c38fb6') },
  { era: 'qena', d: '1988-02-21', t: 'سيامة القس إبراهيم إسراڤيم كاهنًا على كنيستنا', who: 'ibrahimisravim', occ: 'ibrahimpriest', src: 'takla', pic: M('8a2135da'), ours: true },
  { era: 'qena', d: '1990-04-30', t: 'ترقية القس إبراهيم إسراڤيم إلى رتبة القمصية', who: 'ibrahimisravim', occ: 'ibrahimhegumen', src: 'takla', pic: M('8a2135da'), ours: true },
  { era: 'qena', d: '1991-02-03', t: 'نياحة مثلث الرحمات الأنبا مكاريوس', who: 'makariosqena', occ: 'makariosrepose', src: 'makarios', pic: M('a0c38fb6') },
  { era: 'theo', d: '1992', t: 'كنيستنا إحدى الكنائس الأربع عند تأسيس إيبارشية البحر الأحمر', src: 'film', film: 1461, ours: true, note: 'من فيلم «حكاية أب»' },
  { era: 'theo', d: '1992-06-14', t: 'سيامة الأنبا ثاؤفيلس أول أسقف لإيبارشية البحر الأحمر', who: 'theophilus', occ: 'redseadiocese', src: 'theophilus', film: 1330, pic: M('cf1afea8'), big: true },
  { era: 'theo', d: '1997-08-31', t: 'سيامة القس إسحاق نبيه كاهنًا على كنيستنا', who: 'isaacnabih', occ: 'isaacpriest', src: 'takla', pic: M('b40cf5cf'), ours: true },
  { era: 'theo', d: '2012-11-18', t: 'تجليس قداسة البابا تواضروس الثاني على الكرسي المرقسي', who: 'tawadros', occ: 'tawadrosenthronement', src: 'tawadros', pic: M('bc3f23c3') },
  { era: 'theo', d: '2019-02-12', t: 'نياحة مثلث الرحمات الأنبا ثاؤفيلس', who: 'theophilus', occ: 'theophilusrepose', src: 'theophilus', film: 3095, pic: M('cf1afea8') },
  { era: 'ilar', d: '2019-06-09', t: 'سيامة الأنبا إيلاريون أسقفًا على إيبارشية البحر الأحمر', who: 'ilarion', occ: 'ilarionordination', src: 'ilarion', pic: M('eca07f5d') },
  { era: 'ilar', d: '2019-07-27', t: 'تجليس الأنبا إيلاريون على كرسي الإيبارشية في الغردقة', who: 'ilarion', occ: 'ilarionenthronement', src: 'ahram', pic: M('eca07f5d') },
  { era: 'ilar', d: '2019-08', t: 'ترقية القس إسحاق نبيه إلى رتبة القمصية', who: 'isaacnabih', src: 'owner', pic: M('b40cf5cf'), ours: true },
  { era: 'ilar', d: '2021-03-20', t: 'سيامة القس أنجيلوس مراد والقس فيلوباتير روماني كاهنين على كنيستنا', who: 'angelosmourad', occ: 'ordination2021', src: 'youm7b', pic: M('c5072558'), pic2: M('cf1a07c1'), ours: true }
];

/* the film: its files are on the Worker (R2, /films/<slug>/<ver>/…), set by filmFrom() once /v1/films/state says it is
   published; until then the cover says the film is coming (soon) */
export const FILM = {
  slug: 'hekayet-ab', title: 'حكاية أب', subtitle: 'سيرة، منهج، وفكر: مثلث الرحمات نيافة الأنبا ثاؤفيلس أسقف البحر الأحمر',
  duration: 3536, poster: L('cover-1600.webp'), teaser: null, hls: '', soon: true,
  chapters: [
    [0, 'المقدمة', 'كلمة نيافة الأنبا إيلاريون'], [110, 'حكاية أب', 'البداية من لحظة النياحة'], [155, 'البيت في شبرا', 'أسرة نعيم وأبناؤها العشرة'],
    [393, 'ملاك الشوارع', 'إرميا الخادم والمهندس والجندي'], [579, 'الطريق للدير', 'الخلوات، والتحاقه بالدير عام 1975'], [732, 'الراهب أغناطيوس السرياني', 'الرهبنة والقسيسية والقمصية'],
    [1095, 'باريس 1982–1988', 'الخدمة في فرنسا'], [1238, 'الدعوة للأسقفية', 'السيامة في 14 يونيو 1992'], [1355, 'أول أسقف للبحر الأحمر', 'التجليس، و«تنحت في الصخر»'],
    [1446, 'من الزعفرانة لحلايب', 'أربع كنائس من بينها سفاجا، وشهادة القمص إبراهيم'], [1557, 'إنجيل معاش', 'الحنان والسلام'], [1812, 'دموعه وخدمة المحتاجين', 'العلاج والعمليات'],
    [1996, 'أسقف يتحدث عن ضعفاته', 'الاتضاع، وحب الأطفال'], [2231, 'أب الاعتراف', 'الإرشاد'], [2555, 'صياد النفوس', '2000 كيلومتر من أجل نفس واحدة'],
    [2893, 'المرض والفقر الاختياري', '«أنتم ملح الأرض»'], [3095, 'النياحة والوداع', 'البطرسية، والغردقة'], [3366, 'اشتقنا إليك', 'الشهادات الأخيرة والختام']
  ].map(([t, title, sub], i) => ({ t, title, sub, thumb: L(`ch/c${i + 1}.webp`), ours: i === 9 })),
  frameAt(t) { if (t >= 1446 && t < 1557) return L('frame-24-40.jpg'); let k = 0; this.chapters.forEach((c, i) => { if (t >= c.t) k = i; }); return L(`ch/c${k + 1}.jpg`); },
  credit: { thanks: 'بكل محبة وتقدير، نتوجّه بالشكر إلى قناة ME Sat، وإلى كل من ساهم في إعداد وإنتاج هذا الفيلم التسجيلي', youtube: 'https://www.youtube.com/watch?v=6RbIo0UUJtk' },
  logos: { mesat: L('mesat.png'), family: ROOT + 'assets/img/logo-256.webp' }
};

/* the film's files on the Worker, once it is published (FILMS = 1) */
export function filmFrom(base, f) {
  const at = `${base}/films/${FILM.slug}/${f.ver}/`;
  FILM.ver = f.ver; FILM.soon = false;
  FILM.hls = at + 'master.m3u8';
  FILM.teaser = { hd: at + 'teaser-720.mp4', sd: at + 'teaser-480.mp4', first: L('teaser-first.jpg') };
  FILM.viewUrl = `${base}/v1/films/${FILM.slug}/view`;
}
