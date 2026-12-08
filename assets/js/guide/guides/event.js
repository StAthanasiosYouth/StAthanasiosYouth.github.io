/*
 * An event's own page (/events/<slug>/: page/view.js «event»). Its details (when and where, prices, terms, photos),
 * booking on the site (step by step, as booking.js asks) and following a booking. Payment ways and installments
 * differ per event: said so. The poster is an earlier trip, labelled as such.
 */

export default {
  theme: 'dusk',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح صفحة الفعالية',
  steps: () => [
    {
      kicker: 'صفحة الفعالية',
      title: 'كل اللي محتاج تعرفه',
      text: 'فوق الميعاد والمكان، وتحتهم التفاصيل، والأسعار، والشروط، والصور. والحجز وقته مكتوب: «الحجز من … لحد …».',
      look: 'zoom',
      pre: ['assets/img/guide/trip-back-to-university.webp'],
      art: ({ h, img, ic, seq, past }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero gd-hero--strip' }, img('assets/img/guide/trip-back-to-university.webp'), past('فعالية فاتت')),
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, ic('calendar'), 'الميعاد', h('em', { class: 'gd-row__end gd-row__d' }, 'من … لحد …')),
          h('span', { class: 'gd-row' }, ic('pin'), 'المكان'),
          h('span', { class: 'gd-row' }, ic('wallet'), 'الأسعار والشروط'),
          h('span', { class: 'gd-row' }, ic('photo'), 'صور'))))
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
