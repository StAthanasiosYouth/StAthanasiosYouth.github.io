/*
 * «حسابي» ← «طلباتي» (#me/orders: viewOrders). Every prize asked for from the store, its state and cost, and «الغي
 * الطلب» while it can still be cancelled (the points come back). Example data, labelled.
 */

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح طلباتي',
  steps: () => [
    {
      kicker: 'طلباتي',
      title: 'هداياك من المتجر',
      text: 'كل حاجة طلبتها من المتجر بحالتها: مستني، جاهزة للاستلام، أو اتسلمت. ولو لسه ينفع تلغيه، «الغي الطلب» يرجّعلك نقطك.',
      look: 'slide',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, ic('gift'), h('b', {}, 'كتاب'), h('em', { class: 'gd-pill gd-row__end' }, 'مستني')), h('small', {}, ar(150) + ' نقطة'), h('span', { class: 'gd-link' }, 'الغي الطلب')),
          h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, ic('gift'), h('b', {}, 'هدية'), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'جاهزة للاستلام')), h('small', {}, ar(200) + ' نقطة')),
          h('span', { class: 'gd-row is-off' }, ic('gift'), h('b', {}, 'تيشيرت'), h('em', { class: 'gd-pill gd-pill--off gd-row__end' }, 'اتسلمت')))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
