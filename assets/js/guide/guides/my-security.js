/*
 * «حسابي» ← «أمان الحساب» (#me/security: viewSecurity). The devices the account is open on, «اخرج من كل الأجهزة»,
 * a new password by a code to the email, and «خروج وانسَ الجهاز ده». Example data, labelled.
 */

export default {
  theme: 'slate',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح أمان الحساب',
  steps: () => [
    {
      kicker: 'أمان الحساب',
      title: 'حسابك مفتوح فين؟',
      text: 'هنا كل جهاز حسابك مفتوح عليه وآخر نشاط ليه. لو في جهاز مش بتاعك، «اخرج من كل الأجهزة» وكلّم الدعم الفني.',
      look: 'zoom',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, ic('mobile'), h('span', {}, 'Android', h('small', {}, 'الجهاز ده')), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'دلوقتي')),
          h('span', { class: 'gd-row' }, ic('desktop'), h('span', {}, 'Windows', h('small', {}, 'آخر نشاط من يومين'))))),
        h('span', { class: 'gd-b gd-b--ghost' }, ic('logout'), 'اخرج من كل الأجهزة'),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'الباسورد والجهاز ده',
      title: 'باسورد جديد، أو خروج كامل',
      text: '«عايز باسورد جديد؟» يبعتلك كود على إيميلك، والباسورد الجديد بيخرّجك من كل الأجهزة. ولو الجهاز مش بتاعك، «خروج وانسَ الجهاز ده».',
      look: 'slide',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, ic('key'), h('span', {}, 'عايز باسورد جديد؟', h('small', {}, 'كود على إيميلك'))),
          h('span', { class: 'gd-row' }, ic('logout'), h('span', {}, 'خروج وانسَ الجهاز ده', h('small', {}, 'لو الجهاز مش بتاعك'))))),
        h('span', { class: 'gd-code', dir: 'ltr' }, Array.from({ length: 6 }, () => h('b', {}, '•'))))
    }
  ]
};
