/*
 * «التحديات والألعاب» — inside a game's sheet (#game/<id>), after the game's own short welcome. One step: a game has
 * its time (soon / open / ended), and it can be shared.
 */

export default {
  theme: 'neon',
  mark: 'assets/img/games-logo-480.webp',
  label: 'شرح الألعاب',
  steps: () => [
    {
      kicker: 'التحديات والألعاب',
      title: 'كل لعبة ليها ميعاد',
      text: 'قبل ميعادها هتلاقيها «قريبًا»، ولما تبدأ «ابدأ اللعب»، وبعد ما تخلص «انتهت». وتقدر تبعتها لصحابك من «شارك».',
      look: 'zoom',
      pre: ['assets/img/games-logo-480.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-stack' },
        img('assets/img/games-logo-480.webp', 'gd-logo'),
        seq(h('div', { class: 'gd-states' },
          h('span', { class: 'gd-pill gd-pill--off' }, ic('clock'), 'قريبًا'),
          h('span', { class: 'gd-b' }, ic('game'), 'ابدأ اللعب'),
          h('span', { class: 'gd-pill gd-pill--off' }, 'انتهت'))),
        h('span', { class: 'gd-chip' }, ic('share'), 'شارك'))
    }
  ]
};
