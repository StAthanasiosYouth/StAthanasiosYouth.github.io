/*
 * «حسابي» ← «نقاطي والمتجر» (#me/points: viewPoints). The season's balance, «افتح المتجر» (or «المتجر مقفول
 * دلوقتي»), «حركة النقط» (+/−) and «مواسم فاتت»; a frozen balance for someone past the service's age. Example data.
 */

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح نقاطي',
  steps: () => [
    {
      kicker: 'نقاطي والمتجر',
      title: 'رصيدك وحركته',
      text: 'فوق رصيدك في الموسم ده، و«افتح المتجر» تبدّل نقطك بهدايا (ولو المتجر مقفول هيبان مكتوب). وتحت «حركة النقط»: كل نقطة دخلت أو خرجت، و«مواسم فاتت» بنقط كل موسم.',
      look: 'zoom',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-bal' }, h('b', { class: 'gd-roll gd-bal__n' }, h('i', {}, ar(100)), h('i', {}, ar(230))), h('span', {}, 'نقطة، الموسم ده')),
        h('span', { class: 'gd-b gd-pulse' }, ic('gift'), 'افتح المتجر'),
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('list'), 'حركة النقط'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, 'نقاط مسابقة', h('em', { class: 'gd-pill gd-pill--ok gd-row__end', dir: 'ltr' }, '+' + ar(80))),
            h('span', { class: 'gd-row' }, 'طلب من المتجر', h('em', { class: 'gd-pill gd-pill--off gd-row__end', dir: 'ltr' }, '−' + ar(100)))))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
