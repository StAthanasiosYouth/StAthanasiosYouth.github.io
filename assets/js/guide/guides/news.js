/*
 * «جديد الأسرة» — /news/ (the «الكل ‹» page of the home's news). The smallest guide: a model for a new one.
 * What a news item can be, and the bell that gathers everything new (and turns phone notifications on).
 */

export default {
  theme: 'slate',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح جديد الأسرة',
  steps: () => [
    {
      kicker: 'جديد الأسرة',
      title: 'أخبار وإعلانات وتنبيهات',
      text: 'كل جديد في الأسرة هنا: خبر، إعلان، أو تنبيه. دوس على أي واحد تقرا تفاصيله، و«شارك» تبعته لحد.',
      look: 'rise',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          h('span', { class: 'gd-row' }, ic('spark'), h('span', {}, 'عنوان الخبر', h('small', {}, 'خبر'))),
          h('span', { class: 'gd-row' }, ic('bell'), h('span', {}, 'إعلان مهم', h('small', {}, 'إعلان'))),
          h('span', { class: 'gd-row' }, ic('clock'), h('span', {}, 'تغيير في الميعاد', h('small', {}, 'تنبيه'))))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'الجرس',
      title: 'خليك عارف الجديد أول بأول',
      text: 'الجرس اللي فوق في الرئيسية بيجمعلك كل جديد. ومنه «فعّل الإشعارات» علشان يوصلك على موبايلك، و«تثبيت التطبيق» علشان الموقع يبقى على شاشتك.',
      look: 'drop',
      art: ({ h, ic }) => h('div', { class: 'gd-stack' },
        h('span', { class: 'gd-bell' }, ic('bell'), h('i', {}, '٣')),
        h('span', { class: 'gd-b' }, ic('bell'), 'فعّل الإشعارات'),
        h('span', { class: 'gd-chip' }, ic('home'), 'تثبيت التطبيق'))
    }
  ]
};
