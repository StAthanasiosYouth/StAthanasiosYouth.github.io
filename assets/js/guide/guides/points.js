/*
 * «نقاطي والمتجر» — /points/ (needs an account). The season's balance and its movement, the prizes («اطلب», or not
 * open yet), «طلباتي» (waiting, cancel) and «مسابقاتي» (see your answers).
 */

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح نقاطي',
  steps: () => [
    {
      kicker: 'نقاطي',
      title: 'رصيدك في الموسم ده',
      text: 'فوق رصيدك في الموسم ده. و«الحركة» فيها كل نقطة دخلت من مسابقة أو خرجت في طلب.',
      look: 'zoom',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-bal' }, h('small', {}, 'رصيدك في الموسم ده'), h('b', { class: 'gd-roll gd-bal__n' }, h('i', {}, ar(100)), h('i', {}, ar(230))), h('span', {}, 'نقطة')),
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('list'), 'الحركة'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, ic('trophy'), 'مسابقة الكتاب المقدس', h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, '+' + ar(80))),
            h('span', { class: 'gd-row' }, ic('trophy'), 'مسابقة الأعياد', h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, '+' + ar(50))),
            h('span', { class: 'gd-row' }, ic('gift'), 'طلب جايزة', h('em', { class: 'gd-pill gd-pill--off gd-row__end' }, '−' + ar(100)))))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'الجوايز',
      title: 'بدّل نقطك',
      text: 'في «الجوايز» اختار جايزة على قد نقطك ودوس «اطلب». ولو الطلب لسه ما فتحش، هيبان مكتوب على الجايزة.',
      look: 'slide',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-chips' }, ['الكل', 'كتب', 'لبس', 'هدايا', 'خصومات'].map((t, i) => h('span', { class: 'gd-chip' + (i ? '' : ' is-on') }, t)))),
        seq(h('div', { class: 'gd-grid' },
          h('span', { class: 'gd-tilecard' }, ic('book'), h('b', {}, 'كتاب'), h('small', {}, ar(150) + ' نقطة'), h('em', { class: 'gd-b' }, 'اطلب')),
          h('span', { class: 'gd-tilecard' }, ic('gift'), h('b', {}, 'هدية'), h('small', {}, ar(200) + ' نقطة'), h('em', { class: 'gd-b' }, 'اطلب')),
          h('span', { class: 'gd-tilecard is-off' }, ic('ticket'), h('b', {}, 'خصم'), h('small', {}, ar(300) + ' نقطة'), h('em', { class: 'gd-pill gd-pill--off' }, 'الطلب لسه مفتحش')))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'طلباتي ومسابقاتي',
      title: 'كل حاجة متسجّلة',
      text: '«طلباتي» فيها كل طلب وحالته، وتقدر تلغيه وهو لسه مستني مراجعة. و«مسابقاتي» فيها كل مسابقة دخلتها، ومنها «شوف إجاباتك».',
      look: 'drop',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('gift'), 'طلباتي'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, ic('book'), h('span', {}, 'كتاب', h('small', {}, 'مستني مراجعة')), h('em', { class: 'gd-b gd-b--ghost gd-row__end' }, 'إلغاء الطلب'))))),
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('trophy'), 'مسابقاتي'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, ic('check'), 'مسابقة الكتاب المقدس', h('em', { class: 'gd-chip gd-row__end' }, 'شوف إجاباتك'))))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
