/*
 * A service's own page (/silenttheatre/, /black-theatre/, …: page/view.js «page»). Its bar (العروض · عن الخدمة ·
 * الفريق), «اتفرّج على أحدث عرض» and «شارك», the team with WhatsApp, and «خدمات تانية» at the end. The poster is an
 * earlier show, labelled as such. The team is the page's own (ctx.people: names and roles, from page/main.js);
 * a page without one shows examples, labelled.
 */

export default {
  theme: 'stage',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح صفحة الخدمة',
  steps: ({ people = [] } = {}) => [
    {
      kicker: 'صفحة الخدمة',
      title: 'اتفرّج على العروض',
      text: 'الشريط اللي فوق بينقلك بين «العروض» و«عن الخدمة» و«الفريق». دوس «اتفرّج على أحدث عرض» يشتغل على طول، أو اختار أي عرض من تحت، و«شارك» تبعت الصفحة لصحابك.',
      look: 'rise',
      pre: ['assets/img/guide/theatre-black.webp'],
      art: ({ h, img, ic, seq, past }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-chips' }, ['العروض', 'عن الخدمة', 'الفريق'].map((t, i) => h('span', { class: 'gd-chip' + (i ? '' : ' is-on') }, t)))),
        h('div', { class: 'gd-hero gd-hero--film' }, img('assets/img/guide/theatre-black.webp'), h('span', { class: 'gd-hero__play' }, ic('play')), past('عرض فات')),
        seq(h('div', { class: 'gd-chips' }, h('span', { class: 'gd-b gd-pulse' }, ic('play'), 'اتفرّج على أحدث عرض'), h('span', { class: 'gd-chip' }, ic('share'), 'شارك'))))
    },
    {
      kicker: 'الفريق',
      title: 'اعرف مين ورا الخدمة',
      text: 'في «الفريق» هتلاقي الخدام والمسؤولين عن الخدمة، وتقدر تكلّم أي حد فيهم على واتساب. وفي آخر الصفحة «خدمات تانية» توديك لباقي خدماتنا.',
      look: 'slide',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
        seq(h('div', { class: 'gd-rows gd-rows--wide' },
          (people.length ? people : [{ name: 'مينا', role: 'مسؤول الخدمة' }, { name: 'مريم', role: 'إخراج' }]).map(p => h('span', { class: 'gd-row' },
            h('i', { class: 'gd-av' }, Array.from(p.name.replace(/^(أ\.|م\.|د\.|ابونا|أبونا)\s*/, ''))[0] || '؟'), h('span', {}, p.name, p.role ? h('small', {}, p.role) : null),
            h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, ic('whatsapp'), 'واتساب'))))),
        h('div', { class: 'gd-card' },
          h('span', { class: 'gd-card__h' }, ic('theatre'), 'خدمات تانية'),
          seq(h('div', { class: 'gd-rows' }, ['المسرح الصامت', 'المسرح الأسود'].map(t => h('span', { class: 'gd-row' }, ic('theatre'), t, h('em', { class: 'gd-row__end' }, '‹')))))),
        people.length ? null : h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    }
  ]
};
