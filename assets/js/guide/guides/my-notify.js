/*
 * «حسابي» ← «الإشعارات» (#me/notifications: viewPrefs; the groups are worker/src/account/notify GROUPS and
 * ALWAYS_ON). Email switches, saved at once («اتحفظ»), and the emails that always come.
 */

export default {
  theme: 'night',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح الإشعارات',
  steps: () => [
    {
      kicker: 'الإشعارات',
      title: 'اختار الإيميلات اللي توصلك',
      text: 'كل مفتاح نوع إيميل: إيصالات وتذكيرات الحجز، النتايج والنقط، طلبات المتجر، تهاني الأعياد ورسايل الأسرة، ودخول حسابك من جهاز جديد. تغيّره يتحفظ على طول. وفي إيميلات مهمة بتوصلك دايمًا، وعمرنا ما هنبعتلك إعلانات.',
      look: 'drop',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, 'إيصالات وتذكيرات الحجز', h('i', { class: 'gd-sw gd-row__end is-on' })),
          h('span', { class: 'gd-row' }, 'النتايج والنقط', h('i', { class: 'gd-sw gd-row__end is-on' })),
          h('span', { class: 'gd-row' }, 'تهاني الأعياد ورسايل الأسرة', h('i', { class: 'gd-sw gd-row__end is-on' })),
          h('span', { class: 'gd-row' }, 'دخول حسابك من جهاز جديد', h('i', { class: 'gd-sw gd-row__end' })))),
        h('div', { class: 'gd-card' }, h('span', { class: 'gd-card__h' }, ic('mail'), 'دول بيوصلوك على طول'),
          h('span', { class: 'gd-row gd-row--bare' }, ic('check'), 'رسايل أمان الحساب'),
          h('span', { class: 'gd-row gd-row--bare' }, ic('check'), 'رسالة خاصة ليك من الخدام'),
          h('span', { class: 'gd-row gd-row--bare' }, ic('check'), 'تأكيد الحجوزات والمدفوعات')))
    }
  ]
};
