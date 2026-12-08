/*
 * «الاجتماع» — inside the meeting's sheet (#meeting), the first time it opens. What the sheet really holds: the topic,
 * who speaks and when, the program with the part on now lit, and the coming meetings (a week without one says so).
 * The poster is an earlier meeting's, labelled as such.
 */

export default {
  theme: 'blue',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح الاجتماع',
  steps: () => [
    {
      kicker: 'اجتماع الشباب',
      title: 'الموضوع والفقرات',
      text: 'هنا موضوع الاجتماع الجاي، مين هيتكلم، وميعاده. ووقت الاجتماع نفسه، الفقرة اللي شغالة دلوقتي بتنوّر في البرنامج.',
      look: 'rise',
      pre: ['assets/img/guide/meet-2026-06-28.webp'],
      art: ({ h, img, ic, past, seq }) => h('div', { class: 'gd-meet' },
        h('div', { class: 'gd-meet__poster' }, img('assets/img/guide/meet-2026-06-28.webp'), past('بوستر اجتماع فات')),
        h('div', { class: 'gd-card gd-meet__card' },
          h('span', { class: 'gd-card__h' }, ic('book'), 'موضوع الاجتماع'),
          h('b', { class: 'gd-card__t' }, 'عنوان الموضوع هنا'),
          h('span', { class: 'gd-row gd-row--bare' }, ic('clock'), 'الأحد الساعة ٨ بالليل'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, ic('sound'), 'تسبيح'),
            h('span', { class: 'gd-row is-now' }, ic('book'), 'الموضوع', h('em', { class: 'gd-pill gd-row__end' }, 'دلوقتي')),
            h('span', { class: 'gd-row' }, ic('chat'), 'أسئلة ومشاركة'))),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال')))
    },
    {
      kicker: 'كل أسبوع',
      title: 'الاجتماعات الجاية',
      text: 'تحت البرنامج هتلاقي الاجتماعات الجاية ومواضيعها، ولو في أسبوع مفيهوش اجتماع هيتكتب. ومن كارت الاجتماع في الرئيسية: «أضف للتقويم» و«مكان الاجتماع» على الخريطة.',
      look: 'slide',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('calendar'), 'الاجتماعات الجاية'),
          seq(h('div', { class: 'gd-rows' },
            h('span', { class: 'gd-row' }, h('b', { class: 'gd-row__d' }, '١٤ ديسمبر'), 'موضوع الأسبوع ده'),
            h('span', { class: 'gd-row' }, h('b', { class: 'gd-row__d' }, '٢١ ديسمبر'), 'موضوع الأسبوع الجاي'),
            h('span', { class: 'gd-row is-off' }, h('b', { class: 'gd-row__d' }, '٢٨ ديسمبر'), 'مفيش اجتماع'))),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال')),
        seq(h('div', { class: 'gd-chips' }, h('span', { class: 'gd-chip is-on' }, ic('calendar'), 'أضف للتقويم'), h('span', { class: 'gd-chip' }, ic('pin'), 'مكان الاجتماع'))))
    }
  ]
};
