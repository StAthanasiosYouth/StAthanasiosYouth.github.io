/*
 * «حسابي» ← «مسابقاتي ونتايجي» (#me/results: viewResults). Every competition taken, its state and score and the
 * points it earned; one result, «راجع إجاباتك» when the competition allows it. Example data, labelled.
 */

export default {
  theme: 'royal',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح مسابقاتي',
  steps: () => [
    {
      kicker: 'مسابقاتي ونتايجي',
      title: 'نتيجة كل مسابقة دخلتها',
      text: 'كل مسابقة شاركت فيها هنا بحالتها: اتبعتت، مستنية مراجعة، أو اتصححت بدرجتك والنقط اللي كسبتها. دوس عليها تشوف نتيجتك، و«راجع إجاباتك» لو المسابقة بتسمح.',
      look: 'zoom',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, ic('trophy'), h('b', {}, 'مسابقة الكتاب المقدس'), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'اتصححت')), h('small', {}, 'الدرجة ' + ar(8) + ' من ' + ar(10) + '، كسبت ' + ar(80) + ' نقطة')),
          h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, ic('trophy'), h('b', {}, 'مسابقة الأعياد'), h('em', { class: 'gd-pill gd-row__end' }, 'مستني مراجعة')), h('small', {}, 'النتيجة هتظهر قريب.')))),
        h('span', { class: 'gd-chip' }, ic('list'), 'راجع إجاباتك'),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
