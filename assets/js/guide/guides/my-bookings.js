/*
 * «حسابي» ← «حجوزاتي» (#me/bookings: account/home.js viewBookings / bookingOne). The coming and the past bookings,
 * each with its state and what's paid; a booking's details, «ادفع الباقي» / «افتح صفحة الحجز»; linking a booking
 * made without an account («اربطه بحسابي»), and a companion's link. Example data, labelled.
 */

export default {
  theme: 'dusk',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح حجوزاتي',
  steps: () => [
    {
      kicker: 'حجوزاتي',
      title: 'كل حجوزاتك في مكان واحد',
      text: '«الجاية» فوق و«اللي فات» تحت. كل حجز عليه حالته (قيد المراجعة، مؤكد، …) ودفعت كام من كام. دوس على أي حجز تشوف تفاصيله.',
      look: 'rise',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('ticket'), 'الجاية'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, h('b', {}, 'رحلة'), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'مؤكد')),
              h('span', { class: 'gd-pay' }, h('i', {})), h('small', {}, 'دفعت ' + ar(600) + ' من ' + ar(900) + ' جنيه')),
            h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, h('b', {}, 'مؤتمر'), h('em', { class: 'gd-pill gd-row__end' }, 'قيد المراجعة')))))),
        h('div', { class: 'gd-card' }, h('span', { class: 'gd-card__h' }, ic('clock'), 'اللي فات'), h('span', { class: 'gd-row is-off' }, h('b', {}, 'يوم ترفيهي'), h('em', { class: 'gd-pill gd-pill--off gd-row__end' }, 'ملغي'))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'تفاصيل الحجز',
      title: 'ادفع الباقي من هنا',
      text: 'في التفاصيل: الميعاد، رقم الحجز، والمطلوب والمدفوع. لو فاضل فلوس، «ادفع الباقي» يوديك على طول. ولو حجزت قبل كده من غير حساب، افتح رابط الحجز ودوس «اربطه بحسابي».',
      look: 'slide',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-ticket' },
          h('span', { class: 'gd-ticket__top' }, h('b', {}, 'رحلة'), h('em', { class: 'gd-pill gd-pill--ok' }, 'مؤكد')),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row gd-row--bare' }, 'رقم الحجز', h('em', { class: 'gd-row__end', dir: 'ltr' }, 'B-1024')),
            h('span', { class: 'gd-row gd-row--bare' }, 'المطلوب', h('em', { class: 'gd-row__end' }, ar(900) + ' جنيه')),
            h('span', { class: 'gd-row gd-row--bare' }, 'المدفوع', h('em', { class: 'gd-row__end' }, ar(600) + ' جنيه')))),
          h('span', { class: 'gd-ticket__bar' }, h('i', {}))),
        h('span', { class: 'gd-b gd-pulse' }, ic('wallet'), 'ادفع الباقي'),
        h('span', { class: 'gd-chip' }, ic('share'), 'اربطه بحسابي'),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
