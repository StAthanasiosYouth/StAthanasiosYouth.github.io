/*
 * «حول كنيستنا» — /our-church/, after its entrance (the gate). The big cover (owner 2026-12-08), the chapters' rail,
 * the photos (large, walked as a set) with the new «جولة في كنيستنا اليوم», the patrons and their hymns, the film.
 * The film step only when the film is published (ctx.film).
 */

const ROOT = new URL('../../../../', import.meta.url).href;
const M = id => `${ROOT}media/2026/img-${id}.webp`;

export default {
  theme: 'wine',
  mark: 'assets/img/bread/family-seal.webp',
  label: 'شرح حول كنيستنا',
  steps: ctx => [
    {
      kicker: 'حكاية نعتز بها',
      title: 'حكاية كنيستنا في صفحة واحدة',
      text: 'الشريط اللي فوق بيوديك لأي فصل: شفعاؤنا، تاريخ كنيستنا، رعاتنا، أبونا إبراهيم، عبر السنين، وفيلم «حكاية أب».',
      look: 'zoom',
      pre: ['assets/media/our-church/cover-church-1280.webp'],
      art: ({ h, img, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero gd-hero--tall' }, img('assets/media/our-church/cover-church-1280.webp'), h('span', { class: 'gd-hero__shine' })),
        seq(h('div', { class: 'gd-chips gd-chips--rail' }, ['شفعاؤنا', 'تاريخ كنيستنا', 'رعاتنا', 'أبونا إبراهيم', 'عبر السنين', 'حكاية أب'].map((t, i) => h('span', { class: 'gd-chip' + (i === 1 ? ' is-on' : '') }, t)))))
    },
    {
      kicker: 'الصور',
      title: 'دوس على أي صورة تكبر',
      text: 'كل صورة بتكبر لوحدها، وتتنقّل بين صور نفس المجموعة بالسهم أو بالسحب. وجديد: «جولة في كنيستنا اليوم» بصور حديثة من جوه كنيستنا.',
      look: 'rise',
      pre: ['assets/media/our-church/today/t1-480.webp', 'assets/media/our-church/today/t2-480.webp', 'assets/media/our-church/today/t3-480.webp'],
      art: ({ h, img, st, tap }) => h('div', { class: 'gd-prints' },
        ['t3', 't1', 't2'].map((id, i) => st(h('span', { class: 'gd-print' + (i === 1 ? ' is-big' : '') }, img(`assets/media/our-church/today/${id}-480.webp`)), { '--i': i, '--r': [-7, 0, 6][i] + 'deg' })),
        tap(),
        h('span', { class: 'gd-chip gd-prints__cap' }, 'جولة في كنيستنا اليوم'))
    },
    {
      kicker: 'شفعاؤنا',
      title: 'مديح تسمعه وتقراه',
      text: 'الشهيد العظيم أبي سيفين شفيع كنيستنا، والقديس البابا أثناسيوس الرسولي شفيع أسرتنا. لكل واحد مديح: تسمعه وتقرا كلماته معاه.',
      look: 'slide',
      pre: [M('f6438158'), M('d6052d80')],
      art: ({ h, img, ic }) => h('div', { class: 'gd-arches' },
        h('span', { class: 'gd-arch' }, img(M('d6052d80')), h('b', {}, 'البابا أثناسيوس')),
        h('span', { class: 'gd-arch gd-arch--2' }, img(M('f6438158')), h('b', {}, 'أبي سيفين')),
        h('span', { class: 'gd-chip gd-arches__play' }, ic('sound'), 'اسمع المديح'))
    },
    ctx && ctx.film ? {
      kicker: 'فيلم',
      title: '«حكاية أب»',
      text: 'فيلم تسجيلي عن مثلث الرحمات الأنبا ثاؤفيلس، متقسّم فصول: ابدأ من أول الفيلم أو من أي فصل تحبه.',
      look: 'iris',
      pre: ['assets/media/our-church/cover-1600.webp'],
      art: ({ h, img, ic }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero gd-hero--film' }, img('assets/media/our-church/cover-1600.webp'), h('span', { class: 'gd-hero__play' }, ic('play'))),
        h('div', { class: 'gd-strip' }, [1, 2, 3, 4, 5].map(n => img(`assets/media/our-church/ch/c${n}.webp`))))
    } : null
  ]
};
