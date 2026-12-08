/*
 * «خبزنا اليومي» — /daily-bread/, after its own intro, only while the section is open. It leads with the combined cover
 * (the bread and «مناسبات كنيستنا» together, owner 2026-12-08), then the day's reading and its tools, the reflection
 * and the reactions (with an account), and «إعداداتي» (the reminder).
 */

export default {
  theme: 'bread',
  mark: 'assets/img/bread/mark-128.webp',
  label: 'شرح خبزنا اليومي',
  steps: () => [
    {
      kicker: 'قسمين في مكان واحد',
      title: 'خبزنا اليومي ومناسبات كنيستنا',
      text: '«النهارده» فيها قراءة كل يوم وتأمل قصير. و«مناسبات كنيستنا» فيها أعياد كنيستنا وأسرتنا وتذكاراتها، بصورها وتمجيدها.',
      look: 'zoom',
      pre: ['assets/img/bread/home-slide-640.webp', 'assets/img/bread/church-logo-128.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero' }, img('assets/img/bread/home-slide-640.webp'), h('span', { class: 'gd-hero__shine' })),
        seq(h('div', { class: 'gd-tabbar gd-tabbar--4' },
          h('span', { class: 'is-on' }, img('assets/img/bread/mark-128.webp', 'gd-tabbar__img'), 'النهارده'),
          h('span', {}, img('assets/img/bread/church-logo-128.webp', 'gd-tabbar__img'), 'مناسبات كنيستنا'),
          h('span', {}, ic('bell'), 'إعداداتي'),
          h('span', {}, ic('user'), 'حسابي'))))
    },
    {
      kicker: 'قراءة النهارده',
      title: 'اقرا براحتك',
      text: 'كبّر أو صغّر الخط من «أ أ»، شيل التشكيل لو أسهل عليك، أو غيّر الشكل للفجر الفاتح. ولما تخلّص دوس «قريت قراءة النهارده».',
      look: 'rise',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-paper' },
        h('div', { class: 'gd-paper__head' }, h('span', {}, ic('book'), h('b', {}, 'القراءة')),
          h('span', { class: 'gd-paper__tools' }, h('i', { class: 'gd-aa' }, h('small', {}, 'أ'), 'أ'), h('i', {}, ic('text')), h('i', { class: 'gd-sun' }, ic('spark')))),
        seq(h('div', { class: 'gd-lines' }, h('i', {}), h('i', {}), h('i', {}), h('i', {}), h('i', {}))),
        h('span', { class: 'gd-paper__done' }, ic('check'), h('b', {}, 'قريت قراءة النهارده')),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'بحسابك',
      title: 'تأملك… وتفاعلك',
      text: 'عندك حساب؟ اكتب تأملك ويوصل لخدام الأسرة. وعلى الكروت تقدر تتفاعل وتعلّق. من غير حساب تقرا كل حاجة عادي.',
      look: 'slide',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('heart'), 'تأملك'),
          h('span', { class: 'gd-field' }, h('b', { class: 'gd-type' }, 'اكتب تأملك هنا…')),
          h('span', { class: 'gd-row gd-row--bare' }, ic('lock'), 'بحسابك')),
        seq(h('div', { class: 'gd-react' }, h('span', {}, '❤️'), h('span', {}, '🥰'), h('span', {}, '😢'), h('em', { class: 'gd-chip' }, ic('chat'), 'علّق'))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'إعداداتي',
      title: 'نحب نفكّرك',
      text: 'من «إعداداتي» اختار ميعاد، ويوصلك تنبيه على موبايلك بقراءة كل يوم. ولو قريت قبل الميعاد، مش هنفكّرك تاني في نفس اليوم.',
      look: 'drop',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('bell'), 'نحب نفكّرك'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, 'الصبح', h('i', { class: 'gd-sw is-on gd-row__end' })),
            h('span', { class: 'gd-row' }, 'الضهر', h('i', { class: 'gd-sw gd-row__end' })),
            h('span', { class: 'gd-row' }, 'بالليل', h('i', { class: 'gd-sw gd-row__end' }))))),
        h('span', { class: 'gd-note gd-note--solo' }, ic('bell'), h('span', {}, h('b', {}, 'خبزنا اليومي'), 'قراءة النهارده مستنياك')),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
