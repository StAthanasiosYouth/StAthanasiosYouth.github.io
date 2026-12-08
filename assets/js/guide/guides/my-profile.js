/*
 * «حسابي» ← «بياناتي» (#me/profile: viewProfile). The photo (add, change, remove), the locked facts, and fixing
 * them through support on WhatsApp. Example data, labelled.
 */

export default {
  theme: 'night',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح بياناتي',
  steps: () => [
    {
      kicker: 'بياناتي',
      title: 'صورتك وبياناتك',
      text: 'دوس على الكاميرا تحط صورتك أو تغيّرها أو تمسحها (اختيارية). اسمك وإيميلك وموبايلك وتاريخ ميلادك مقفولين علشان يفضلوا صح في الحجوزات والمسابقات، ولو في حاجة غلط «صحّح بياناتي مع الدعم».',
      look: 'rise',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        h('span', { class: 'gd-avatar' }, ic('user'), h('i', { class: 'gd-avatar__cam' }, ic('camera'))),
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, 'الاسم', h('em', { class: 'gd-row__end' }, 'مينا …')),
          h('span', { class: 'gd-row' }, 'الإيميل', h('em', { class: 'gd-row__end', dir: 'ltr' }, 'name@…')),
          h('span', { class: 'gd-row' }, 'الموبايل', h('em', { class: 'gd-row__end', dir: 'ltr' }, '01…')),
          h('span', { class: 'gd-row gd-row--bare' }, ic('lock'), 'مقفولة، والدعم بيصلّحها'))),
        h('span', { class: 'gd-pill gd-pill--ok' }, ic('whatsapp'), 'صحّح بياناتي مع الدعم'),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
