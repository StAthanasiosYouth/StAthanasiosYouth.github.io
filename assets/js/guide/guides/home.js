/*
 * «الرئيسية» — the short first guide after «ادخل الموقع» (Stage 02 §3), and the home page's own guide afterwards.
 * Only the home and the doors it opens: each section explains itself the first time it is entered (its own guide).
 * Four steps, each a different picture: a phone with the real home, the meeting's posters as a moving wall, the
 * sections as a constellation of their real logos and covers, and what needs an account.
 */

const POSTERS = ['meet-2026-06-28', 'meet-2026-05-17', 'meet-2026-02-15', 'meet-2026-04-19', 'meet-2025-12-14', 'meet-2026-06-14', 'meet-2026-03-22', 'meet-2026-05-10', 'meet-2026-04-26']
  .map(n => `assets/img/guide/${n}.webp`);
const RAILS = [['assets/img/bread/home-slide-640.webp', 'خبزنا اليومي'], ['assets/media/our-church/cover-church-1280.webp', 'حول كنيستنا'], ['assets/img/games-logo-480.webp', 'الألعاب']];
const SLIDES = ['assets/img/bread/home-slide-640.webp', 'assets/media/our-church/cover-church-1280.webp', 'assets/img/guide/competitions-cover.webp'];

import { ar } from '../kit.js';

const DAYS = ['أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت'];
function meetingWords(content) {
  const m = content && content.meeting;
  if (!m || typeof m.day !== 'number' || !/^\d\d:\d\d$/.test(m.time || '')) return 'كل أسبوع';
  const [hh, mm] = m.time.split(':').map(Number);
  const h12 = hh % 12 || 12;
  return `كل ${DAYS[m.day]} الساعة ${ar(h12)}${mm ? ':' + ar(String(mm).padStart(2, '0')) : ''} ${hh >= 17 ? 'بالليل' : hh >= 12 ? 'الضهر' : 'الصبح'}`;
}

export default {
  theme: 'night',
  mark: 'assets/img/logo-128.webp',
  label: 'جولة سريعة في الموقع',
  doneLabel: 'يلا ندخل',
  steps: ctx => [
    {
      kicker: 'الصفحة الرئيسية',
      title: 'كل حاجة بتبدأ من هنا',
      text: 'فوق هتلاقي اقتراحات بتلف لوحدها: أهم اللي في الأسرة دلوقتي. وتحتها الاجتماع الجاي، والفعاليات، وجديد الأسرة، وكل الأقسام.',
      look: 'zoom',
      pre: [...SLIDES, 'assets/img/logo-128.webp'],
      art: ({ h, img, ic, seq, tap }) => h('div', { class: 'gd-home' },
        h('div', { class: 'gd-phone', 'data-fit': '' },
          h('div', { class: 'gd-phone__top' }, img('assets/img/logo-128.webp', 'gd-phone__logo'), h('b', {}, 'أسرة البابا أثناسيوس'), h('i', { class: 'gd-phone__bell' }, ic('bell'))),
          seq(h('div', { class: 'gd-slides' }, SLIDES.map(s => h('span', { class: 'gd-slides__s' }, img(s))))),
          h('div', { class: 'gd-dots' }, h('i', {}), h('i', {}), h('i', {})),
          h('div', { class: 'gd-mcard' }, h('span', { class: 'gd-mcard__k' }, ic('calendar'), 'الاجتماع الجاي'), h('b', {}, meetingWords(ctx.content)), h('span', { class: 'gd-mcard__bar' }, h('i', {}))),
          seq(h('div', { class: 'gd-rails' }, RAILS.map(([src, t]) => h('span', {}, img(src), h('b', {}, t))))),
          h('div', { class: 'gd-ptab' }, ['home', 'ticket', 'trophy', 'user', 'more'].map((n, i) => h('i', { class: i ? '' : 'is-on' }, ic(n)))),
          tap()),
        seq(h('div', { class: 'gd-float' },
          h('span', { class: 'gd-float__t' }, ic('star'), 'اقتراحات'),
          h('span', { class: 'gd-float__t' }, ic('calendar'), 'الاجتماع'),
          h('span', { class: 'gd-float__t' }, ic('ticket'), 'الفعاليات'))))
    },
    {
      kicker: 'اجتماع الشباب',
      title: 'اجتماعنا ' + meetingWords(ctx.content),
      text: 'كل أسبوع ليه بوستر وموضوع. دوس على كارت الاجتماع تشوف الموضوع والفقرات، و«أضف للتقويم» علشان موبايلك يفكّرك، وتحته مكان الكنيسة على الخريطة.',
      look: 'rise',
      pre: POSTERS.slice(0, 6),
      // the wall bleeds past the stage on purpose (data-bleed: the fit leaves it); its label stays inside
      art: ({ h, img, past, st }) => h('div', { class: 'gd-wallbox' },
        h('div', { class: 'gd-wall', 'data-bleed': '' },
          [0, 1, 2].map(c => st(h('div', { class: 'gd-wall__col' }, [...POSTERS.slice(c * 3, c * 3 + 3), ...POSTERS.slice(c * 3, c * 3 + 3)].map(src => img(src, 'gd-wall__p'))), { '--c': c }))),
        h('span', { class: 'gd-wall__fade' }),
        past('بوسترات من اجتماعات فاتت'))
    },
    {
      kicker: 'أقسام الموقع',
      title: 'أقسام كتير… وكل قسم بيعرّفك بنفسه',
      text: 'خبزنا اليومي ومناسبات كنيستنا، حول كنيستنا، المسابقات، الفعاليات، خدماتنا، الألعاب، وصوتك يهمنا. أول مرة تدخل أي قسم، هيوريك في ثواني بيشتغل إزاي.',
      look: 'iris',
      pre: ['assets/img/bread/home-slide-640.webp', 'assets/media/our-church/cover-church-1280.webp', 'assets/img/guide/competitions-cover.webp', 'assets/img/games-logo-480.webp', 'assets/img/voice/banner-800.webp', 'assets/img/guide/bug-hd.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-cons' },
        h('span', { class: 'gd-cons__core' }, img('assets/img/logo-256.webp')),
        seq(h('div', { class: 'gd-cons__ring' },
          h('span', { class: 'gd-tile gd-tile--wide' }, img('assets/img/bread/home-slide-640.webp'), h('b', {}, 'خبزنا اليومي · مناسبات كنيستنا')),
          h('span', { class: 'gd-tile gd-tile--wide' }, img('assets/media/our-church/cover-church-1280.webp'), h('b', {}, 'حول كنيستنا')),
          h('span', { class: 'gd-tile gd-tile--wide' }, img('assets/img/guide/competitions-cover.webp'), h('b', {}, 'المسابقات')),
          h('span', { class: 'gd-tile gd-tile--icon' }, ic('ticket'), h('b', {}, 'الفعاليات والحجز')),
          h('span', { class: 'gd-tile gd-tile--logo' }, img('assets/img/guide/bug-hd.webp'), h('b', {}, 'خدماتنا')),
          h('span', { class: 'gd-tile gd-tile--logo' }, img('assets/img/games-logo-480.webp'), h('b', {}, 'الألعاب')),
          h('span', { class: 'gd-tile gd-tile--wide' }, img('assets/img/voice/banner-800.webp'), h('b', {}, 'صوتك يهمنا')))))
    },
    {
      kicker: 'من غير حساب… ومع حساب',
      title: 'اتفرّج براحتك، والحساب يزوّدك',
      text: 'الموقع كله مفتوح من غير حساب. الحساب بتحتاجه للمسابقات والنقط والمتجر، وبعض الحجوزات. وعلى الموبايل الشريط اللي تحت بيوديك لأي حتة، و«المزيد» فيه كل الصفحات.',
      look: 'slide',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-split' },
        h('div', { class: 'gd-split__c gd-split__c--free' }, h('b', { class: 'gd-split__h' }, ic('home'), 'مفتوح للكل'),
          seq(h('ul', {}, ['الاجتماع ومكانه', 'الفعاليات وأغلب الحجوزات', 'خبزنا اليومي ومناسبات كنيستنا', 'حول كنيستنا وخدماتنا', 'صوتك يهمنا'].map(t => h('li', {}, ic('check'), t))))),
        h('div', { class: 'gd-split__c gd-split__c--acct' }, h('b', { class: 'gd-split__h' }, ic('user'), 'بحسابك كمان'),
          seq(h('ul', {}, ['المسابقات ونتايجها', 'النقط والمتجر', 'حجوزاتك في مكان واحد', 'تأملك في خبزنا اليومي'].map(t => h('li', {}, ic('star'), t))))),
        seq(h('div', { class: 'gd-tabbar' },
          h('span', {}, ic('home'), 'الرئيسية'), h('span', {}, ic('ticket'), 'الفعاليات'), h('span', {}, ic('trophy'), 'المسابقات'),
          h('span', {}, ic('user'), 'حسابي'), h('span', { class: 'is-on' }, ic('more'), 'المزيد'))))
    }
  ]
};
