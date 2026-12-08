/*
 * «حسابي» ← «الدعم الفني» (#me/support: viewSupport). WhatsApp, a call or an email to support; what isn't support
 * (the meeting: the family's contact page); «إزاي تستخدم حسابك» (the account's walkthrough again).
 */

export default {
  theme: 'night',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح الدعم الفني',
  steps: () => [
    {
      kicker: 'الدعم الفني',
      title: 'مشكلة؟ إحنا معاك',
      text: 'مشكلة في الدخول أو الحساب أو النقط أو المسابقات أو الحجوزات؟ كلّم الدعم على واتساب أو مكالمة أو إيميل. وسؤال عن الاجتماع أو الأنشطة مكانه صفحة التواصل مع الأسرة. و«إزاي تستخدم حسابك» يعيدلك شرح الحساب.',
      look: 'rise',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-chips' },
          h('span', { class: 'gd-pill gd-pill--ok' }, ic('whatsapp'), 'واتساب'),
          h('span', { class: 'gd-chip' }, ic('phone'), 'مكالمة'),
          h('span', { class: 'gd-chip' }, ic('mail'), 'إيميل'))),
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-row gd-row--bare' }, ic('home'), 'سؤال عن الاجتماع؟ صفحة التواصل مع الأسرة'),
          h('span', { class: 'gd-row' }, ic('help'), 'إزاي تستخدم حسابك')))
    }
  ]
};
