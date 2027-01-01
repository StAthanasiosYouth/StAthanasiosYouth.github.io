/*
 * THE HOME PAGE'S SPOTLIGHT TOUR — its steps (Stage 02, final addition, owner 2026-12-08).
 *
 * Each step lights one REAL part of the home page and says, in a line or two of plain Egyptian Arabic, what it is
 * and where it leads. It never explains a section in depth: every section has its own guide for that.
 *
 *   key      unique, stable (the device's resume point names the step by its place, the tests by its key)
 *   group    'top' (the top bar: in this order first) · 'page' (sorted by where it stands on the page, so the tour
 *            only moves down) · 'end' (last, in this order)
 *   find     ctx → the element to light, or null when it isn't on the page now
 *   demo     ctx → a stand-in, shown only while its step is on, when `find` has nothing: a section that shows only
 *            while it has something (a competition, a trip). It is labelled «مثال توضيحي», can't be used (inert),
 *            writes nothing anywhere, and is gone when the step or the tour ends.
 *   anchor   ctx → { parent, before }: where the stand-in stands (the section's own place in the page's order)
 *   fixed    the element is in the top bar or the bottom bar: the page never scrolls for it
 *   kicker / title / text / go / note   strings, or (ctx, demo) → string. `go` says where a tap leads.
 *   since    the tour's version that added the step (plan.js news)
 *
 * Steps whose element isn't there and have no stand-in are left out. Nothing here is built before it ships:
 * «الألعاب» says «قريبًا» while its corner has no game, and the Android app has its step since its page opened (8). Ordis has his
 * own step (since 2): what he is today, a companion; his chat is not mentioned until it exists (Stage 04B).
 * Rule: docs/USER-GUIDES.md.
 */

import { h } from '../dom.js';
import { iconNode } from '../icons.js';
import { areaElement } from '../nav.js';

const ROOT = new URL('../../../', import.meta.url);
const src = path => new URL(path, ROOT).href;
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = n => String(n).replace(/\d/g, d => AR[d]);

/* shown, with a size (a hidden or collapsed element is not lit) */
export function shown(el) {
  if (!el || !el.isConnected || el.closest('[hidden]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
const pick = (...sels) => {
  for (const sel of sels) for (const el of document.querySelectorAll(sel)) if (shown(el)) return el;
  return null;
};
const main = () => document.getElementById('main');

/* where a section that isn't on the page would stand: before the next section of the page's order that is there
   (content.layout), else before «شارك الصفحة» / the end of the page */
function layoutAnchor(ctx, key) {
  const m = main();
  const own = ctx.content && Array.isArray(ctx.content.layout) && ctx.content.layout.length ? ctx.content.layout : null;
  // older content without a layout: the order the page always had (layout.js)
  const layout = own || ['news:news', 'games:games', 'competitions:items', 'activities:items', 'services:items', 'location:location', 'contacts:contacts', 'support:support', 'share:share']
    .map(p => { const [key, kind] = p.split(':'); return { key, kind }; });
  const at = layout.findIndex(e => e.key === key);
  for (const entry of at >= 0 ? layout.slice(at + 1) : []) {
    if (entry.kind === 'featured' || entry.kind === 'meeting') continue;
    let el = areaElement(entry);
    while (el && el.parentElement && el.parentElement !== m) el = el.parentElement;
    if (el && el.parentElement === m && !el.classList.contains('spot-demo')) return { parent: m, before: el };
  }
  const end = m && m.querySelector(':scope > [data-area="share"], :scope > [data-area="tour-doors"], :scope > footer');
  return { parent: m, before: end || null };
}

const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
function meetingWhen(content) {
  const m = content && content.meeting;
  if (!m || typeof m.day !== 'number' || !/^\d\d:\d\d$/.test(m.time || '')) return '';
  const [hh, mm] = m.time.split(':').map(Number);
  return `كل ${DAYS[m.day]} الساعة ${ar(hh % 12 || 12)}${mm ? ':' + ar(String(mm).padStart(2, '0')) : ''} ${hh >= 17 ? 'بالليل' : hh >= 12 ? 'الضهر' : 'الصبح'}`;
}

/* the services' real names, as the page shows them */
function serviceNames() {
  const names = [...document.querySelectorAll('[data-area="items"][data-key="services"] .item-card__title')].map(n => n.textContent.trim()).filter(Boolean);
  const two = [...new Set(names)].slice(0, 2).map(n => `«${n}»`);
  return two.length === 2 ? `${two[0]} و${two[1]}` : two[0] || '';
}

/* «مناسبات كنيستنا»'s door in «خبزنا اليومي»'s section, when it shows (its link can be display: contents: then its <li>) */
function occasionsDoor() {
  const a = document.querySelector('#brs a[href*="s=church"]');
  if (!a) return null;
  return shown(a) ? a : shown(a.closest('li')) ? a.closest('li') : null;
}

const EXAMPLE ='ده مثال توضيحي بس، علشان تعرف مكانها.';

/* ---------- the stand-ins: the real section's own look, the real posters, marked «مثال توضيحي» ---------- */

function flag() {
  return h('span', { class: 'spot-demo__flag' }, iconNode('info'), 'مثال توضيحي');
}
function demoBox(cls, ...kids) {
  // inert: nothing in it can be tapped, focused or read twice (the tour's words say what it is)
  return h('section', { class: `widget spot-demo ${cls}`, 'data-area': 'spot-demo', 'data-wide': '', inert: '', 'aria-hidden': 'true' }, flag(), ...kids);
}

function competitionDemo() {
  return demoBox('items items--competitions spot-demo--comp',
    h('div', { class: 'section-head' }, h('h2', { class: 'widget__title' }, iconNode('trophy'), 'المسابقات')),
    h('div', { class: 'spot-demo__card' },
      h('img', { src: src('assets/img/guide/competitions-cover.webp'), alt: '', decoding: 'async' }),
      h('div', { class: 'spot-demo__body' },
        h('p', { class: 'spot-demo__meta' }, h('span', {}, iconNode('trophy'), 'مسابقة'), h('span', { class: 'spot-demo__state' }, 'مثال')),
        h('h3', {}, 'مسابقة الأسرة'),
        h('p', { class: 'spot-demo__when' }, iconNode('clock'), 'معادها بيظهر هنا'),
        h('span', { class: 'btn btn--primary btn--small spot-demo__cta' }, 'ابدأ المسابقة'))));
}

function eventsDemo() {
  const card = (img, title, line) => h('div', { class: 's2-ev spot-demo__ev' },
    h('img', { src: src(img), alt: '', decoding: 'async' }),
    h('div', { class: 's2-ev__body' }, h('h3', {}, title), h('p', {}, line), h('span', { class: 's2-ev__tag' }, 'مثال')));
  return demoBox('s2-sec spot-demo--ev',
    h('div', { class: 'section-head s2-head' }, h('h2', { class: 'widget__title' }, iconNode('calendar'), 'الفعاليات الجاية')),
    h('div', { class: 's2-rail s2-rail--ev' },
      card('assets/img/guide/trip-back-to-university.webp', 'رحلة', 'الحجز بيفتح من هنا'),
      card('assets/img/guide/conference-poster.webp', 'مؤتمر', 'التفاصيل والحجز')));
}

function gamesDemo() {
  return demoBox('games spot-demo--games',
    h('div', { class: 'spot-demo__games' },
      h('img', { class: 'spot-demo__logo', src: src('assets/img/games-logo-480.webp'), alt: '', decoding: 'async' }),
      h('div', { class: 'spot-demo__body' },
        h('span', { class: 'spot-demo__state spot-demo__state--soon' }, 'قريبًا'),
        h('h3', {}, 'ألعاب الأسرة'),
        h('p', {}, 'الركن هيفتح قريبًا'))));
}

/* ---------- the steps ---------- */

export const STEPS = [
  {
    key: 'hello', group: 'top', fixed: true, icon: 'sparkle',
    find: () => pick('.topbar__brand'),
    kicker: 'الصفحة الرئيسية',
    title: 'أهلاً بيك في الصفحة الرئيسية',
    text: 'تعالى نلف فيها لفة سريعة: هننوّر لك كل جزء ونقولك بيعمل إيه وبيوديك فين. تقدر تخرج في أي وقت.',
    next: 'يلا نبدأ'
  },
  {
    key: 'account', group: 'top', fixed: true, icon: 'user',
    find: () => pick('.tabbar [data-tab="account"]', '.topbar .acct-badge'),
    kicker: 'حسابك',
    title: ctx => (ctx.member ? 'ده حسابك' : 'اعمل حسابك من هنا'),
    text: ctx => (ctx.member
      ? 'كود حضورك في الاجتماع، وحجوزاتك، ونتايج مسابقاتك، ونقطك… كلها في مكان واحد.'
      : 'من هنا تعمل حساب أو تدخل على حسابك. بالحساب يبقى ليك كود حضور في الاجتماع، وتحجز في الفعاليات، وتدخل المسابقات، وتجمع نقط.'),
    go: 'صفحة «حسابي»'
  },
  {
    key: 'points', group: 'top', fixed: true, icon: 'star',
    find: () => pick('#points-link'),
    kicker: 'النقاط والمكافآت',
    title: 'نقطك وهداياك',
    text: 'كل ما تشارك في المسابقات بتكسب نقط، وتبدّلها بهدايا من المتجر. هنا تشوف رصيدك والمتجر.',
    go: 'صفحة «نقاطي»'
  },
  {
    key: 'bell', group: 'top', fixed: true, icon: 'bell',
    find: () => pick('#bell'),
    kicker: 'الإشعارات',
    title: 'كل جديد يوصلك',
    text: 'الجرس فيه آخر الأخبار والتنبيهات وتهاني الأعياد، ولو الخدام بعتولك رسالة خاصة وإنت داخل بحسابك هتلاقيها فيه. ومنه تفعّل إشعارات الموبايل علشان يوصلك كل جديد أول بأول.',
    go: 'قايمة الإشعارات'
  },
  {
    key: 'sugg', group: 'page', icon: 'sparkle',
    find: () => pick('#main > .s2-sugg .s2-sugg__track', '#main > .s2-sugg'),
    kicker: 'المقترحات',
    title: 'أهم اللي في الأسرة دلوقتي',
    text: 'كروت بتلف لوحدها كل كام ثانية، وتقدر تسحبها بإيدك. وتحتها اختصارات بتوديك على طول.',
    go: 'كل كارت بيفتح صفحته'
  },
  {
    key: 'voice', group: 'page', icon: 'heart',
    // its slide in the Suggestions (home.js shows it and holds it while lit), else any way into the page
    find: () => pick('#main .s2-slide:has(a[href*="your-voice-matters"])', '#main a[href*="your-voice-matters"]'),
    slide: () => {
      const slides = [...document.querySelectorAll('#main .s2-sugg__track > .s2-slide')];
      return slides.findIndex(s => s.querySelector('a[href*="your-voice-matters"]'));
    },
    kicker: 'صوتك يهمنا',
    title: 'رأيك بيفرق معانا',
    text: 'قول رأيك أو اقتراحك، أو اطلب حد من الخدام يكلمك، أو اطلب صلاة.',
    go: 'صفحة «صوتك يهمنا»'
  },
  {
    key: 'meeting', group: 'page', icon: 'calendar',
    find: () => pick('#s2-meet', '#main [data-area="meeting"]'),
    kicker: 'اجتماع الشباب',
    title: ctx => (meetingWhen(ctx.content) ? 'اجتماعنا ' + meetingWhen(ctx.content) : 'الاجتماع الجاي'),
    text: 'هنا معاد الاجتماع الجاي والوقت الفاضل عليه، وموضوعه لما يتعلن. و«أضف للتقويم» يخلّي موبايلك يفكّرك.',
    go: 'تفاصيل الاجتماع وفقراته'
  },
  {
    key: 'bread', group: 'page', icon: 'book',
    find: () => pick('#brs', '#main .br-home'),
    kicker: 'خبزنا اليومي',
    title: 'كلمة كل يوم',
    // its «مناسبات كنيستنا» door has its own step where it shows; where it doesn't (a phone), it is said here
    text: () => 'كل يوم آية وموضوع تعيش بيه يومك، وتأمل قصير تكتبه. ولو تحب، يفكّرك في الميعاد اللي يناسبك.'
      + (occasionsDoor() ? '' : ' وجوّاه «مناسبات كنيستنا»: أعياد القديسين وذكرياتهم في يومها.'),
    go: 'صفحة «خبزنا اليومي»'
  },
  {
    key: 'occasions', group: 'page', icon: 'church',
    // its door in «خبزنا اليومي»'s section (on a phone the link is display: contents: its <li> is the box)
    find: () => occasionsDoor(),
    kicker: 'مناسبات كنيستنا',
    title: 'أعيادنا وقديسينا في يومها',
    text: 'جوه «خبزنا اليومي» هتلاقي مناسبات كنيستنا: أعياد القديسين وذكرياتهم، كل واحدة في يومها.',
    go: 'مناسبات كنيستنا'
  },
  {
    key: 'games', group: 'page', icon: 'star',
    find: () => pick('#main [data-area="games"]'),
    demo: gamesDemo,
    anchor: ctx => layoutAnchor(ctx, 'games'),
    kicker: 'ركن الألعاب',
    title: (ctx, demo) => (demo ? 'ألعاب الأسرة… قريبًا' : 'تحديات وألعاب'),
    text: (ctx, demo) => (demo
      ? 'هنا هتلاقي ألعاب الأسرة قريبًا، وهتقدر تستمتع بيها أول ما الركن يفتح.'
      : 'ألعاب الأسرة بتظهر هنا بمواعيدها. أول ما اللعبة تفتح، دوس «ابدأ اللعب».'),
    note: (ctx, demo) => (demo ? EXAMPLE : '')
  },
  {
    key: 'competitions', group: 'page', icon: 'trophy',
    find: () => pick('#main [data-area="items"][data-key="competitions"]'),
    demo: competitionDemo,
    anchor: ctx => layoutAnchor(ctx, 'competitions'),
    kicker: 'المسابقات',
    title: (ctx, demo) => (demo ? 'هنا هتظهر المسابقات' : 'المسابقات بتنزل هنا'),
    text: (ctx, demo) => (demo
      ? 'دلوقتي مفيش مسابقة شغالة. أول ما تنزل مسابقة جديدة هتظهر في المكان ده، بمعادها وزرار الدخول.'
      : 'أول ما تكون فيه مسابقة هتلاقيها هنا بمعادها. ادخلها بحسابك، جاوب، واكسب نقط.'),
    go: (ctx, demo) => (demo ? '' : 'صفحة المسابقة'),
    note: (ctx, demo) => (demo ? 'ده مثال توضيحي بس، مش مسابقة شغالة.' : '')
  },
  {
    key: 'events', group: 'page', icon: 'ticket',
    find: () => pick('#main [data-area="items"][data-key="activities"]'),
    demo: eventsDemo,
    anchor: ctx => layoutAnchor(ctx, 'activities'),
    kicker: 'الرحلات والمؤتمرات والحجز',
    title: (ctx, demo) => (demo ? 'هنا هتظهر الرحلات والمؤتمرات' : 'فعالياتنا الجاية'),
    text: (ctx, demo) => (demo
      ? 'مفيش فعالية متاحة دلوقتي. أول ما تتعلن رحلة أو مؤتمر هتلاقيها هنا، ومنها تحجز مكانك.'
      : 'الرحلات والمؤتمرات والفعاليات بتظهر هنا أول ما تتعلن. ادخل أي واحدة تشوف تفاصيلها، واحجز مكانك وقت ما الحجز يفتح.'),
    go: (ctx, demo) => (demo ? '' : 'صفحة الفعالية والحجز'),
    note: (ctx, demo) => (demo ? 'ده مثال توضيحي بس، مش حجز مفتوح.' : '')
  },
  {
    key: 'android', group: 'page', icon: 'download', since: 8,
    find: () => pick('#main [data-area="app-door"]'),
    kicker: 'جديد',
    title: 'أسرتك بقت تطبيق',
    text: 'تطبيق الأسرة للأندرويد: بيبعتلك إشعارات وهو مقفول، وكود حضورك بيفتح من غير نت. دوس هنا تشوفه وتحمّله.',
    go: 'صفحة التطبيق'
  },
  {
    key: 'news', group: 'page', icon: 'megaphone',
    find: () => pick('#main [data-area="news"]'),
    kicker: 'جديد الأسرة',
    title: 'الأخبار والإعلانات',
    text: 'آخر أخبار الأسرة وإعلاناتها بتنزل هنا. دوس على أي خبر تقراه كامل.',
    go: 'الخبر كامل'
  },
  {
    key: 'services', group: 'page', icon: 'theatre',
    find: () => pick('#main [data-area="items"][data-key="services"]'),
    kicker: 'خدماتنا',
    title: 'فرق الخدمة',
    text: () => (serviceNames() ? `زي ${serviceNames()}. ` : '') + 'كل خدمة ليها صفحة فيها شغلها وفريقها.',
    go: 'صفحة الخدمة'
  },
  {
    key: 'church', group: 'page', icon: 'church',
    find: () => pick('#p7c'),
    kicker: 'حول كنيستنا',
    title: 'حكاية كنيستنا',
    text: 'تاريخ كنيستنا من أول الكنيسة الخشبية لحد النهارده، وشفعاؤنا، وآباؤنا الرعاة، وصور كنيستنا اليوم.',
    go: 'صفحة «حول كنيستنا»'
  },
  {
    key: 'contact', group: 'page', icon: 'phone',
    find: () => pick('#main > .s2-people', '#main [data-area="contacts"]'),
    kicker: 'تواصل مع الخدمة',
    title: 'محتاج تتكلم مع حد؟',
    text: 'أمين الخدمة موجود لأي سؤال، والدعم الفني لو حاجة في الموقع مش ظابطة معاك.',
    go: 'مكالمة أو واتساب على طول'
  },
  {
    key: 'app', group: 'page', icon: 'download',
    find: () => pick('#main .share__actions'),
    kicker: 'تطبيق الأسرة',
    title: 'حمّل التطبيق وابعته لصحابك',
    text: '«حمّل التطبيق» يوديك لصفحة تطبيق الأندرويد، وعلى الآيفون والكمبيوتر بيحط الموقع نفسه على شاشتك. و«شارك لينك التحميل» يبعت لصحابك لينك بيفتح على زرار التحميل.'
  },
  {
    key: 'tabbar', group: 'end', fixed: true, icon: 'directions',
    find: () => pick('nav.tabbar'),
    kicker: 'التنقل',
    title: 'الشريط ده معاك على طول',
    text: 'بيوريك إنت في أنهي جزء من الصفحة، ويوديك لأي قسم بلمسة. و«المزيد» فيه كل صفحات الموقع.'
  },
  {
    // the servants' only: its place in the bar is there only for them (nav.js)
    key: 'scanner', group: 'end', fixed: true, icon: 'qr', since: 4,
    find: () => pick('nav.tabbar [data-tab="scanner"]'),
    kicker: 'للخدام',
    title: 'سكانر الحضور',
    text: 'دوس هنا ووجّه الكاميرا على كود المخدوم وهو داخل الاجتماع أو وهو خارج، وحضوره يتسجل. وبيشتغل من غير نت كمان.',
    go: 'سكانر الحضور في حسابك'
  },
  {
    key: 'ordis', group: 'end', fixed: true, icon: 'sparkle', since: 3,
    find: () => pick('.ow:not(.ow--away)'),
    kicker: 'أورديس',
    title: 'ده أورديس، رفيقك في الموقع',
    text: 'بيطير معاك في كل صفحة وبيهزر معاك. دوس عليه وكلّمه: يقولك آية النهارده ونقطك ومواعيد الاجتماع وإزاي تحمّل التطبيق، أو ترغوا شوية. هو ذكاء اصطناعي وممكن يغلط، ومتكتبلوش بيانات شخصية.'
  },
  {
    key: 'doors', group: 'end', icon: 'info',
    find: () => pick('#main [data-area="tour-doors"]'),
    kicker: 'في آخر الصفحة',
    title: 'الشرح موجود دايمًا',
    text: '«اتعرّف على موقع الأسرة» بيعرّفك بالموقع بالصور، و«خد جولة في الصفحة» بيرجّعك للجولة دي. وكل قسم ليه شرحه أول ما تدخله.',
    next: 'تمام، يلا نستكشف'
  }
];
