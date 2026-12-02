/*
 * «حول كنيستنا» (/our-church/) — the page's data, from the approved P7 preview (rev. 2, owner 2026-12-02: English digits, no sources section on the page; every date keeps its
 * source HERE, in the data, as the coordinator's rule asks: the admin shows it, the page does not).
 *   - daily-bread/saints/registry.json (P2–P4) and daily-bread/data/occasions.json (published, P5)
 *   - khobzna-work/film-hekayet-ab/REPORT.md §8 (milestones), §9 (chapters)
 *   - khobzna-work/church-photos/facebook-2020/README.md (the page captions, approved as a source 2026-11-24)
 * Coptic dates are computed in code (assets/js/bread/coptic.js), never copied.
 */
import { toCoptic, MONTHS } from '../bread/coptic.js';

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

/* «حكاية كنيستنا»: three buildings and the altar, no years (none is written anywhere; nothing is invented) */
export const STORY = [
  { n: 'I', k: 'البداية', title: 'الكنيسة الأولى', text: 'هنا بدأت الحكاية، مع أول كنيسة في مدينة سفاجا تحمل اسم الشهيد العظيم أبي سيفين، وكان أغلب بنائها من الخشب.', pic: L('fb-03.webp'), pic2: L('fb-04.webp'), cap: 'أثناء بنائها', src: 'fb' },
  { n: 'II', k: 'امتداد المسيرة', title: 'الكنيسة الثانية', text: 'امتدادًا لمسيرة الكنيسة الأولى، أُقيمت الكنيسة الثانية، ثم أُزيلت ليُشيَّد في موضعها مبنى كنيستنا الحالية.', pic: M('33ce0d33'), cap: 'من الكنيسة الثانية', src: 'fb' },
  { n: 'III', k: 'مسيرة مستمرة', title: 'كنيستنا اليوم', text: 'كنيسة الشهيد العظيم أبي سيفين بسفاجا، التابعة لإيبارشية البحر الأحمر، حيث تستمر مسيرة الصلاة والخدمة والمحبة عبر الأجيال.', soon: true },
  { n: '✠', k: 'محطة من تاريخنا', title: 'تدشين مذبح كنيستنا', text: 'في يوم مبارك من تاريخ كنيستنا، دُشِّن مذبح الشهيد العظيم أبي سيفين بزيت الميرون المقدس، في حبرية مثلث الرحمات الأنبا ثاؤفيلس، وبمشاركة عدد من الآباء الأساقفة.', pic: M('7e55bbcd'), cap: 'أثناء تدشين المذبح', noYear: true, src: 'fb' }
];

/* P8 (owner 2026-12-03): Fr Ibrahim's archive and the church's old photos. Owner's rules: no questions; a caption says
   only what is written on the photo or in its caption, a photo with nothing written gets a plain description (no year,
   no names). The words were written by ChatGPT (the owner's account) from the approved facts only, then checked line
   by line against the sources: docs/daily-bread/saints/p8/PHOTOS.md and P8-PROGRESS.md. */
const P = id => L(`p8/${id}.webp`);
export const FATHER = {
  id: 'father', kicker: 'من أرشيف كنيستنا', name: 'أبونا القمص إبراهيم إسراڤيم',
  intro: 'سِيم أبونا قسًّا على كنيستنا في 21 فبراير 1988، ونال رتبة القمصية في 30 أبريل 1990. نشكر الله من أجل أبوته ومحبته وخدمته للمذبح.',
  verse: 'كهنتك يلبسون البر، وأتقياؤك يهتفون', verseRef: 'مز 132: 9',   // written on the owner's design of his picture (2020)
  pic: P('main'), alt: 'صورة شخصية لأب كاهن بملابس الخدمة البيضاء',
  rows: [['السيامة الكهنوتية', '1988-02-21'], ['القمصية', '1990-04-30']],
  film: 1477, filmWord: 'شاهد شهادته في «حكاية أب»', albumWord: 'ألبوم صور أبينا'
};
export const ALBUM = [
  { k: 'old', title: 'من ذاكرة الصور', sub: 'صور ورقية قديمة نحتفظ بها بمحبة في أرشيف كنيستنا.', pics: [
    ['o1', 'كاهن شاب أمام الميكروفون بالمذبح، وبجانبه كاهنان.'], ['o2', 'أب أسقف يقرأ، وأمامه شاب وشماس يحمل المروحة.'],
    ['o3', 'أب كاهن بالشملة البيضاء على المذبح.'], ['o4', 'أب أسقف بالشملة البيضاء يحمل الصليب.'],
    ['o5', 'أب أسقف يحتضن شابًا، وبجانبهما أب كاهن.'], ['o6', 'القديس الأنبا مكاريوس، أسقف قنا المتنيح، تنيّح بسلام يوم الأحد 3 فبراير 1991.']] },
  { k: 'altar', title: 'في خدمة المذبح', sub: 'لقطات من صلوات القداس وخدمة المذبح.', pics: [
    ['a1', 'أب كاهن يرفع يديه في الصلاة أمام الشعب.'], ['a2', 'أب كاهن يبخّر داخل الكنيسة.'], ['a3', 'أب كاهن يصلّي ممسكًا باللفافة.'],
    ['a4', 'أب كاهن على المذبح أمام الحمل.'], ['a5', 'كاهن يقبّل الإنجيل من يد أسقف وسط الآباء والشمامسة.']] },
  { k: 'people', title: 'وسط شعب الكنيسة', sub: '', pics: [
    ['p1', 'أب كاهن يضع البخور في المجمرة وسط الشعب.'], ['p2', 'أب كاهن مع الأسرة والأطفال أمام شبابيك خشبية.'], ['p3', 'جمع من الشعب والأطفال أمام المبنى، ومعهم كاهنان.']] },
  { k: 'faces', title: 'ملامح أبوية', sub: 'لقطات قريبة لأبينا، نحتفظ بها بكل محبة.', pics: [
    ['v1', 'صورة قريبة لأب كاهن مبتسم بالقلنسوة.'], ['v2', 'أب كاهن بملابس الخدمة البيضاء، مغمض العينين مصلّيًا.'], ['v3', 'أب كاهن ينظر إلى أعلى.'],
    ['v4', 'أب كاهن بالقلنسوة، وخلفه الأيقونات.'], ['v5', 'أب كاهن جالس تحت خيمة.'], ['v6', 'أب كاهن مبتسم بالشملة السوداء.'], ['v7', 'أب كاهن يقف أمام مبنى.']] }
].map(g => ({ ...g, pics: g.pics.map(([id, cap]) => ({ id, cap, pic: P(id), small: L(`p8/${id}-480.webp`) })) }));
/* the two wedding photos: the page's caption (Facebook 2020), without the groom's name */
export const WEDDING = { title: 'من أوائل الأفراح', text: 'من أوائل الأفراح في الكنيسة القديمة، ومن أول الأفراح لأبينا القمص إبراهيم إسراڤيم.', pics: [P('w1'), P('w2')], src: 'fb' };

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
