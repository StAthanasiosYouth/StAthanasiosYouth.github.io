/*
 * «خدماتنا» — /services/, the list. Each service's own page has its own guide (guides/service.js). The posters are
 * earlier shows and plays, labelled as such.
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
      text: 'المسرح الصامت، المسرح الأسود، والخدمات اللي بتقدّم عروض ومسرحيات. دوس على أي خدمة تدخل صفحتها: تعرّفك بيها وبعروضها وبفريقها.',
      note: 'البوسترات دي من عروض فاتت.',
      look: 'zoom',
      pre: WALL,
      art: ({ h, img, st, past }) => h('div', { class: 'gd-spot' },
        h('span', { class: 'gd-spot__light' }),
        h('div', { class: 'gd-spot__row' }, WALL.map((src, i) => st(img(src, 'gd-spot__p'), { '--i': i }))),
        past('من اللي فات'))
    }
  ]
};
