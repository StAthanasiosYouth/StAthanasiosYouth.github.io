/*
 * «خدماتنا» — /services/ and every service's page (المسرح الصامت، المسرح الأسود، …). The posters are earlier
 * shows and plays, labelled as such; a service's page: about, the shows (videos, photos), the team.
 */

const WALL = ['assets/img/guide/theatre-silent.webp', 'assets/img/guide/theatre-black.webp', 'assets/img/guide/play-milad-el-adra.webp', 'assets/img/guide/panorama-holy-week.webp'];

export default {
  theme: 'stage',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح خدماتنا',
  steps: () => [
    {
      kicker: 'خدماتنا',
      title: 'كل خدمة ليها صفحة',
      text: 'المسرح الصامت، المسرح الأسود، والخدمات اللي بتقدّم عروض ومسرحيات: كل واحدة ليها صفحة تعرّفك بيها وبعروضها.',
      note: 'البوسترات دي من عروض فاتت.',
      look: 'zoom',
      pre: WALL,
      art: ({ h, img, st, past }) => h('div', { class: 'gd-spot' },
        h('span', { class: 'gd-spot__light' }),
        h('div', { class: 'gd-spot__row' }, WALL.map((src, i) => st(img(src, 'gd-spot__p'), { '--i': i }))),
        past('من اللي فات'))
    },
    {
      kicker: 'صفحة الخدمة',
      title: 'اتفرّج على العروض',
      text: 'في صفحة الخدمة: «عن الخدمة»، و«العروض» بالفيديو والصور (دوس «اتفرّج على أحدث عرض»)، و«الفريق». و«شارك» تبعت الصفحة لصحابك.',
      look: 'rise',
      pre: ['assets/img/guide/theatre-silent.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-chips' }, ['عن الخدمة', 'العروض', 'الفريق'].map((t, i) => h('span', { class: 'gd-chip' + (i === 1 ? ' is-on' : '') }, t)))),
        h('div', { class: 'gd-hero gd-hero--film' }, img('assets/img/guide/theatre-silent.webp'), h('span', { class: 'gd-hero__play' }, ic('play'))),
        seq(h('div', { class: 'gd-chips' }, h('span', { class: 'gd-b' }, ic('play'), 'اتفرّج على أحدث عرض'), h('span', { class: 'gd-chip' }, ic('share'), 'شارك'))))
    }
  ]
};
