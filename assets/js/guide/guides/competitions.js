/*
 * «المسابقات» — /competitions/, the list. A competition's own page has its own guide (guides/competition.js), which
 * takes ANSWER and RESULT from here. The list (available now, coming with «فكّرني», ended with
 * your score), answering with your account (the time, moving between questions, review before sending), and the
 * result into «نقاطي». The cover is the page's own (F:\Adobe\مسابقات\لوجو الصفحة.png).
 */

export default {
  theme: 'royal',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح المسابقات',
  steps: () => [
    {
      kicker: 'المسابقات',
      title: 'جاوب… واكسب نقط',
      text: 'المتاحة دلوقتي فوق: دوس عليها تدخل صفحتها وتبدأ. الجاية دوس فيها «فكّرني» علشان نفكّرك لما تبدأ، واللي خلصت تشوف فيها درجتك.',
      look: 'zoom',
      pre: ['assets/img/guide/competitions-cover.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero gd-hero--strip' }, img('assets/img/guide/competitions-cover.webp'), h('span', { class: 'gd-hero__shine' })),
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, ic('trophy'), h('span', {}, 'مسابقة الكتاب المقدس', h('small', {}, 'متاحة دلوقتي')), h('em', { class: 'gd-b gd-row__end' }, 'ابدأ ‹')),
          h('span', { class: 'gd-row' }, ic('clock'), h('span', {}, 'مسابقة الشهر الجاي', h('small', {}, 'جاية')), h('em', { class: 'gd-b gd-b--ghost gd-row__end' }, ic('bell'), 'فكّرني')),
          h('span', { class: 'gd-row' }, ic('check'), h('span', {}, 'مسابقة فاتت', h('small', {}, 'خلصت')), h('em', { class: 'gd-pill gd-row__end' }, 'درجتك ٨ من ١٠')))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};

/* answering, and the result: shown on a competition's own page (guides/competition.js) */
export const ANSWER = {
    kicker: 'وإنت بتجاوب',
    title: 'خد وقتك… بس خلّي بالك من العداد',
    text: 'بتدخل بحسابك وتجاوب. في عداد للوقت، وتقدر تتنقّل بين الأسئلة من أرقامها، وقبل ما تبعت «راجع إجاباتك». ولو الوقت خلص، إجاباتك بتتبعت زي ما هي.',
    look: 'rise',
    art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
      h('div', { class: 'gd-card' },
        h('span', { class: 'gd-card__h' }, ic('clock'), 'الوقت الباقي: ٤:٣٠', h('span', { class: 'gd-timebar' }, h('i', {}))),
        seq(h('div', { class: 'gd-jump' }, Array.from({ length: 10 }, (_, i) => h('b', { class: i < 6 ? 'is-done' : i === 6 ? 'is-on' : '' }, ar(i + 1))))),
        h('b', { class: 'gd-card__t' }, 'سؤال ' + ar(7) + ': اختار الإجابة الصح'),
        seq(h('div', { class: 'gd-q__opts' }, h('span', {}, 'الاختيار الأول'), h('span', { class: 'is-ok' }, 'الاختيار التاني', ic('check')), h('span', {}, 'الاختيار التالت')))),
      h('span', { class: 'gd-b gd-b--ghost' }, ic('list'), 'راجع وابعت'),
      h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
};

export const RESULT = {
    kicker: 'النتيجة',
    title: 'نقطك بتتجمع في رصيدك',
    text: 'بعد ما تبعت تظهر نتيجتك، والنقط بتتضاف لرصيدك. وبعدين من «نقاطي» تشوف إجاباتك وتبدّل نقطك بجوايز لما المتجر يفتح.',
    look: 'iris',
    art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack gd-win' },
      h('div', { class: 'gd-burst', 'aria-hidden': 'true' }, Array.from({ length: 12 }, () => h('i', {}))),
      h('b', { class: 'gd-win__t' }, 'مبروك!'),
      h('span', { class: 'gd-win__score' }, ar(8), h('small', {}, ' من ' + ar(10))),
      h('div', { class: 'gd-coins' }, seq(h('span', { class: 'gd-coins__fly' }, h('i', {}), h('i', {}), h('i', {}), h('i', {}))),
        h('span', { class: 'gd-coins__bal' }, ic('star'), h('b', { class: 'gd-roll' }, h('i', {}, ar(100)), h('i', {}, ar(180))), 'نقطة')),
      h('span', { class: 'gd-chip' }, 'اتضافت لرصيدك'),
      h('span', { class: 'gd-b' }, ic('wallet'), 'روح لنقاطي'),
      h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
};
