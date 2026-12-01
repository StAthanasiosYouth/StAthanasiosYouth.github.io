/*
 * P7 preview data. Everything here comes from files already in the repository or from P1/P2 (sources noted):
 *   - daily-bread/saints/registry.json (the registry, P2–P4) and daily-bread/data/occasions.json (published, P5)
 *   - khobzna-work/film-hekayet-ab/REPORT.md §5.3 (credits), §8 (milestones), §9 (the 18 chapters)
 *   - khobzna-work/church-photos/facebook-2020/README.md (the page captions, approved as a source 2026-11-24)
 * Coptic dates are computed in code (assets/js/bread/coptic.js), never copied.
 */
import { toCoptic, MONTHS } from '../../../../assets/js/bread/coptic.js';

export const ROOT = '../../../../';
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const gDate = iso => { const [y, m, d] = iso.split('-').map(Number); return d ? `${AR(d)} ${GM[m - 1]} ${AR(y)}` : m ? `${GM[m - 1]} ${AR(y)}` : AR(y); };
export const cDate = iso => { if (iso.length < 10) return ''; const c = toCoptic(iso); return `${AR(c.d)} ${MONTHS[c.m - 1]} ${AR(c.y)}`; };
export const M = id => `${ROOT}media/2026/img-${id}.webp`;
export const L = f => `local/${f}`;   // git-ignored (tools/local-assets.mjs)

/* the sources, numbered once for the whole page */
export const SOURCES = [
  ['fb', 'صفحة «محبي القمص إبراهيم كاهن كنيسة أبي سيفين بسفاجا» على فيسبوك (صور وتعليقات، فبراير ٢٠٢٠)', 'https://www.facebook.com/profile.php?id=100063825374682'],
  ['takla-church', 'موقع الأنبا تكلا: كنيسة أبي سيفين بسفاجا (آباء الكنيسة)', 'https://st-takla.org/Coptic-History/places/africa/egypt/red-sea/saint-abosefein-church-safaga.html'],
  ['takla-makarios', 'موقع الأنبا تكلا: سيرة الأنبا مكاريوس أسقف قنا', 'https://st-takla.org/Saints/bishops/meem/makarius-quena.html'],
  ['coc-theophilus', 'الموقع الرسمي للكنيسة القبطية: الأنبا ثاؤفيلس', 'https://copticorthodox.church/en/past-bishops/bishop-theophilos/'],
  ['youm7-2019', 'اليوم السابع (١٤ فبراير ٢٠١٩): الكنيسة تودع أسقف البحر الأحمر', 'https://www.youm7.com/story/2019/2/14/افتح-له-يا-رب-أبواب-الراحة-الكنيسة-تودع-أسقف-البحر/4140630'],
  ['film', 'فيلم «حكاية أب» (إيبارشية البحر الأحمر وقناة ME Sat، ٢٠٢١)', 'https://www.youtube.com/watch?v=6RbIo0UUJtk'],
  ['coc-ilarion', 'الموقع الرسمي للكنيسة القبطية: الأنبا إيلاريون', 'https://copticorthodox.church/en/bishops/bishop-elarion-2/'],
  ['ahram-2019', 'بوابة الأهرام: تجليس الأنبا إيلاريون في الغردقة', 'https://gate.ahram.org.eg/News/2248155.aspx'],
  ['youm7-2021', 'اليوم السابع (٤ نوفمبر ٢٠٢١): الكهنة الجداد في إيبارشية البحر الأحمر', 'https://www.youm7.com/story/2021/11/4/x/5521990'],
  ['owner', 'من خدام الأسرة (معلومة مسجّلة عندنا لحد ما نلاقي مصدر مكتوب)', '']
];
export const srcNo = k => SOURCES.findIndex(s => s[0] === k) + 1;

/* «حكاية كنيستنا»: three buildings and the altar, no years (none is written anywhere; nothing is invented) */
export const STORY = [
  { n: 1, title: 'الكنيسة الأولى', text: 'أول كنيسة في سفاجا على اسم الشهيد العظيم أبي سيفين، وكانت أغلبها من الخشب. الصورتين دول وقت بنائها: من برّه، ومن جوّه.', pics: [[L('fb-03.webp'), 'وقت بناء أول كنيسة في سفاجا'], [L('fb-04.webp'), 'البنا من جوّه']], src: ['fb'] },
  { n: 2, title: 'الكنيسة التانية', text: 'الكنيسة اللي بعدها، واتهدمت علشان تتبني مكانها الكنيسة اللي بنصلي فيها النهارده.', pics: [[M('33ce0d33'), 'صورة من الكنيسة التانية']], src: ['fb'] },
  { n: 3, title: 'كنيستنا النهارده', text: 'كنيسة الشهيد العظيم أبي سيفين بسفاجا، اللي بنصلي فيها دلوقتي، في إيبارشية البحر الأحمر.', pics: [], soon: 'صورة الكنيسة النهارده قريب', src: [] },
  { n: '✠', title: 'تدشين المذبح', text: 'مذبح القديس العظيم أبي سيفين اتدشّن بالميرون في حبرية مثلث الرحمات الأنبا ثاؤفيلس، ومعاه آباء أساقفة.', pics: [[M('7e55bbcd'), 'أثناء تدشين مذبح القديس العظيم أبي سيفين بسفاجا']], noYear: 'السنة مش معروفة لينا لسه', src: ['fb', 'owner'] }
];

/* the timeline (§2.1 of the plan): each row is a registry date at publish time */
export const YEARS = [
  { d: '1965-09-19', t: 'رسامة الأنبا مكاريوس أسقفًا لقنا وقوص وقفط ونقادة ودشنا والبحر الأحمر', who: 'makariosqena', occ: 'makariosordination', src: 'takla-makarios', pic: M('a0c38fb6') },
  { d: '1988-02-21', t: 'رسامة أبونا إبراهيم إسراڤيم قس على كنيستنا', who: 'ibrahimisravim', occ: 'ibrahimpriest', src: 'takla-church', pic: M('8a2135da'), ours: true },
  { d: '1990-04-30', t: 'أبونا إبراهيم إسراڤيم بقى قمص', who: 'ibrahimisravim', occ: 'ibrahimhegumen', src: 'takla-church', pic: M('8a2135da'), ours: true },
  { d: '1991-02-03', t: 'نياحة الأنبا مكاريوس، وبعدها البحر الأحمر بقت إيبارشية لوحدها', who: 'makariosqena', occ: 'makariosrepose', src: 'takla-makarios', pic: M('a0c38fb6') },
  { d: '1992', t: 'سفاجا من أول ٤ كنايس في الإيبارشية: رأس غارب، والغردقة، وسفاجا، والقصير', src: 'film', film: 1461, filmOnly: true, ours: true },
  { d: '1992-06-14', t: 'البابا شنودة الثالث رسم الأنبا ثاؤفيلس أول أسقف للبحر الأحمر، وبقت إيبارشية مستقلة', who: 'theophilus', occ: 'redseadiocese', src: 'coc-theophilus', more: ['youm7-2019', 'film'], film: 1330, pic: M('cf1afea8'), big: true },
  { d: '1997-08-31', t: 'رسامة أبونا إسحاق نبيه قس على كنيستنا', who: 'isaacnabih', occ: 'isaacpriest', src: 'takla-church', pic: M('b40cf5cf'), ours: true },
  { d: '2019-02-12', t: 'نياحة مثلث الرحمات الأنبا ثاؤفيلس', who: 'theophilus', occ: 'theophilusrepose', src: 'coc-theophilus', film: 3095, pic: M('cf1afea8') },
  { d: '2019-06-09', t: 'رسامة الأنبا إيلاريون أسقفًا للبحر الأحمر', who: 'ilarion', occ: 'ilarionordination', src: 'coc-ilarion', pic: M('eca07f5d') },
  { d: '2019-07-27', t: 'تجليس الأنبا إيلاريون في الغردقة', who: 'ilarion', occ: 'ilarionenthronement', src: 'ahram-2019', pic: M('eca07f5d') },
  { d: '2019-08', t: 'أبونا إسحاق نبيه بقى قمص', who: 'isaacnabih', src: 'owner', pic: M('b40cf5cf'), ours: true },
  { d: '2021-03-20', t: 'رسامة أبونا أنجيلوس مراد وأبونا فيلوباتير روماني، من ضمن ٩ كهنة على إيد الأنبا إيلاريون', who: 'angelosmourad', occ: 'ordination2021', src: 'youm7-2021', more: ['owner'], pic: M('c5072558'), ours: true }
];

/* Bishop Theophilus: his 12 milestones from the registry (P2), with each one's state */
export const THEOPHILUS = [
  ['1942-04-01', 'الميلاد', 'conflict', 'وطني كاتبة ٦ أبريل. المعتمد ١ أبريل (الموقع الرسمي)'],
  ['', 'اسمه قبل الرهبنة: إرميا نعيم', 'film', 'من كلام إخواته في الفيلم', 191],
  ['1967', 'اتخرّج من هندسة عين شمس', 'ok', ''],
  ['1975-05-06', 'دخل دير السريان طالب رهبنة', 'film', '', 732],
  ['1975-10-05', 'الرهبنة باسم الراهب أغناطيوس السرياني', 'ok', '', 877],
  ['1978-01-03', 'القسيسية، يوم عيد الأنبا يحنس كاما', 'film', 'كان مكتوب عندنا ٢ يناير، والفيلم هو اللي بيمشي', 877],
  ['1980-10-05', 'القمصية', 'film', '', 901],
  ['1982', 'الخدمة في فرنسا (باريس) لحد ١٩٨٨', 'ok', '', 1095],
  ['1992-06-14', 'أول أسقف للبحر الأحمر', 'ok', '', 1330],
  ['2019-02-12', 'النياحة', 'ok', 'الجرايد كاتبة ١٣ فبراير: ده يوم إعلان الخبر', 3095],
  ['2019-02-14', 'الصلاة عليه في الكنيسة البطرسية بالعباسية', 'ok', '', 3130],
  ['2019-02-15', 'الدفن في كاتدرائية الأنبا شنوده بالغردقة', 'ok', '', 3245]
];

/* «آباء كنيستنا» (registry, real pictures from P4) */
export const FATHERS = [
  { id: 'ilarion', name: 'نيافة الأنبا إيلاريون', role: 'أسقف إيبارشية البحر الأحمر', pic: M('eca07f5d'), rows: [['الرسامة', '2019-06-09'], ['التجليس', '2019-07-27']], occ: 'ilarionordination', lead: true },
  { id: 'ibrahimisravim', name: 'القمص إبراهيم إسراڤيم', role: 'كاهن كنيستنا', pic: M('8a2135da'), rows: [['قس', '1988-02-21'], ['قمص', '1990-04-30']], occ: 'ibrahimpriest', film: 1477 },
  { id: 'isaacnabih', name: 'القمص إسحاق نبيه', role: 'كاهن كنيستنا', pic: M('b40cf5cf'), rows: [['قس', '1997-08-31'], ['قمص', '2019-08']], occ: 'isaacpriest' },
  { id: 'angelosmourad', name: 'أبونا أنجيلوس مراد', role: 'كاهن كنيستنا', pic: M('c5072558'), rows: [['قس', '2021-03-20']], occ: 'ordination2021' },
  { id: 'philopaterromany', name: 'أبونا فيلوباتير روماني', role: 'كاهن كنيستنا', pic: M('cf1a07c1'), rows: [['قس', '2021-03-20']], occ: 'ordination2021' }
];
export const BEFORE = [
  { id: 'theophilus', name: 'مثلث الرحمات الأنبا ثاؤفيلس', role: 'أول أسقف للبحر الأحمر (١٩٩٢–٢٠١٩)', pic: M('cf1afea8') },
  { id: 'makariosqena', name: 'الأنبا مكاريوس', role: 'أسقف قنا… والبحر الأحمر (١٩٦٥–١٩٩١)', pic: M('a0c38fb6') }
];

/* the film file (films/hekayet-ab.json in the build) */
export const FILM = {
  slug: 'hekayet-ab', title: 'حكاية أب', subtitle: 'سيرة، منهج، وفكر: مثلث الرحمات نيافة الأنبا ثاؤفيلس أسقف البحر الأحمر',
  duration: 3536, poster: M('cf1afea8'),
  hls: L('hls/master.m3u8'), mp4: L('sample.mp4'), sample: { from: 1290, to: 1410 },
  chapters: [
    [0, 'المقدمة', 'كلمة الأنبا إيلاريون'], [110, 'حكاية أب', 'العنوان، والنياحة كبداية'], [155, 'البيت في شبرا', 'عيلة نعيم والعشر ولاد'],
    [393, 'ملاك الشوارع', 'إرميا الخادم والمهندس والجندي'], [579, 'الطريق للدير', 'الخلوات، ودخوله الدير ١٩٧٥'], [732, 'الراهب أغناطيوس السرياني', 'الرهبنة والقسيسية والقمصية'],
    [1095, 'باريس ١٩٨٢–١٩٨٨', 'الخدمة في فرنسا'], [1238, 'الدعوة للأسقفية', 'الرسامة ١٤ يونيو ١٩٩٢'], [1355, 'أول أسقف للبحر الأحمر', 'التجليس، و«تنحت في صخر»'],
    [1446, 'من الزعفرانة لحلايب', '٤ كنايس منهم سفاجا، وأبونا إبراهيم'], [1557, 'إنجيل معاش', 'الحنان والسلام'], [1812, 'دموعه وخدمة الغلابة', 'العلاج والعمليات'],
    [1996, 'أسقف بيتكلم عن ضعفاته', 'الاتضاع، وحب الأطفال'], [2231, 'أب الاعتراف', 'الإرشاد'], [2555, 'صياد النفوس', '٢٠٠٠ كيلو علشان نفس واحدة'],
    [2893, 'المرض والفقر الاختياري', '«أنتم ملح الأرض»'], [3095, 'النياحة والوداع', 'البطرسية، والغردقة'], [3366, 'وحشتنا', 'الشهادات الأخيرة والختام']
  ].map(([t, title, sub], i) => ({ t, title, sub, thumb: L(`ch/c${i + 1}.webp`), ours: i === 9 })),
  frameAt(t) { if (t >= 1446 && t < 1557) return L('frame-24-40.jpg'); let k = 0; this.chapters.forEach((c, i) => { if (t >= c.t) k = i; }); return L(`ch/c${k + 1}.jpg`); },
  credit: { made: 'إنتاج: إيبارشية البحر الأحمر للأقباط الأرثوذكس وقناة ME Sat', by: 'سيناريو وإخراج: باسم سعد', thanks: 'شكر لقناة ME Sat ولكل اللي شاركوا في الفيلم 🤍', youtube: 'https://www.youtube.com/watch?v=6RbIo0UUJtk' },
  logos: { left: L('mesat-logo.png'), right: ROOT + 'assets/img/logo-128.webp' }
};
