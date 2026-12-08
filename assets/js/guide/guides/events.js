/*
 * «الفعاليات والحجز» — /events/, the list and its filters. Each event's own page has its own guide (guides/event.js:
 * its details, booking, following a booking). The posters are earlier trips and conferences, labelled as such.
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
      text: 'هنا كل الرحلات والمؤتمرات والأيام الترفيهية. فوق القايمة فلتر بالنوع، و«جاية» أو «خلصت». دوس على أي فعالية تدخل صفحتها: تفاصيلها والحجز.',
      note: 'البوسترات دي من فعاليات فاتت، علشان تاخد فكرة.',
      look: 'zoom',
      pre: FAN.map(f => f[0]),
      art: ({ h, img, st, past, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-fan' }, FAN.map(([src, r, x, cls], i) => st(img(src, cls), { '--r': r + 'deg', '--x': x, '--i': i })), past('من اللي فات')),
        seq(h('div', { class: 'gd-chips' }, ['الكل', 'رحلات', 'مؤتمرات', 'أيام ترفيهية'].map((t, i) => h('span', { class: 'gd-chip' + (i ? '' : ' is-on') }, t)))))
    }
  ]
};
