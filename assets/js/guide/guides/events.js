/*
 * «الفعاليات والحجز» — /events/ and every event's page. The list and its filters, booking on the site (step by step,
 * as booking.js asks), and following a booking. Payment ways and installments differ per event: said so. The posters
 * are earlier trips and conferences, labelled as such.
 */

const FAN = [
  ['assets/img/guide/trip-back-to-university.webp', -7, '-36%', 'is-wide'],
  ['assets/img/guide/conference-countdown.webp', 7, '36%', 'is-wide'],
  ['assets/img/guide/conference-poster.webp', 0, '0%', 'is-front']
];

export default {
  theme: 'dusk',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح الفعاليات',
  steps: () => [
    {
      kicker: 'رحلات ومؤتمرات وأيام ترفيهية',
      title: 'كل فعالية ليها صفحتها',
      text: 'في صفحة كل فعالية: الميعاد والمكان، الأسعار، الشروط، والحجز. وفوق القايمة فلتر بالنوع، و«جاية» أو «خلصت».',
      note: 'البوسترات دي من فعاليات فاتت، علشان تاخد فكرة.',
      look: 'zoom',
      pre: FAN.map(f => f[0]),
      art: ({ h, img, st, past, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-fan' }, FAN.map(([src, r, x, cls], i) => st(img(src, cls), { '--r': r + 'deg', '--x': x, '--i': i })), past('من اللي فات')),
        seq(h('div', { class: 'gd-chips' }, ['الكل', 'رحلات', 'مؤتمرات', 'أيام ترفيهية'].map((t, i) => h('span', { class: 'gd-chip' + (i ? '' : ' is-on') }, t)))))
    },
    {
      kicker: 'الحجز من الموقع',
      title: 'احجز في خطوات قليلة',
      text: 'لما الحجز يكون مفتوح: «احجز الآن»، تكتب أسماء اللي جايين، تختار هتدفع إزاي (كاش أو تحويل، كامل أو قسط، حسب الفعالية)، ولو حوّلت ترفع صورة التحويل. وبعدها «طلبك وصل».',
      look: 'slide',
      art: ({ h, ic, seq, st }) => h('div', { class: 'gd-stack' },
        h('span', { class: 'gd-b gd-pulse' }, ic('ticket'), 'احجز الآن'),
        st(seq(h('div', { class: 'gd-flow' },
          h('span', { class: 'gd-flow__s' }, ic('user'), 'مين جاي؟'),
          h('span', { class: 'gd-flow__s' }, ic('wallet'), 'هتدفع إزاي؟'),
          h('span', { class: 'gd-flow__s' }, ic('photo'), 'صورة التحويل'),
          h('span', { class: 'gd-flow__s' }, ic('check'), 'طلبك وصل'))), { '--n': 4 }),
        seq(h('div', { class: 'gd-chips' }, ['كاش', 'إنستاباي', 'المحفظة', 'دفع كامل', 'دفع قسط'].map(t => h('span', { class: 'gd-chip' }, t)))))
    },
    {
      kicker: 'بعد ما تحجز',
      title: 'تابع حجزك',
      text: 'مكانك بيتأكد بعد ما الخادم يراجع. تابع حجزك من «رابط متابعة الحجز»، ولو عندك حساب هتلاقيه كمان في «حجوزاتي». بعض الفعاليات بتحتاج حساب («سجّل دخولك واحجز»)، ولو الحجز مش من الموقع كلّم الخادم على واتساب.',
      look: 'drop',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-chips' },
          h('span', { class: 'gd-pill gd-pill--off' }, 'الحجز لسه ما فتحش'), h('span', { class: 'gd-pill gd-pill--ok' }, 'الحجز مفتوح'), h('span', { class: 'gd-pill gd-pill--off' }, 'الحجز اتقفل'))),
        h('div', { class: 'gd-ticket' },
          h('span', { class: 'gd-ticket__top' }, h('b', {}, 'رقم الحجز ' + ar(1024)), h('span', { class: 'gd-ticket__st' }, h('em', { class: 'gd-ticket__wait' }, 'الخادم بيراجع'), h('em', { class: 'gd-ticket__ok' }, ic('check'), 'اتأكد'))),
          h('span', { class: 'gd-ticket__bar' }, h('i', {})),
          h('span', { class: 'gd-ticket__pay' }, ic('share'), ' رابط متابعة الحجز')),
        h('span', { class: 'gd-chip' }, ic('user'), 'وبحسابك: «حجوزاتي»'),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
