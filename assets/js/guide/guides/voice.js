/*
 * «صوتك يهمنا» — /your-voice-matters/. The seven ways in (voice/page.js), the name left out or kept, the «مش روبوت»
 * check, «إرسال», and the thank-you that comes after.
 */

const WAYS = [['spark', 'رأي أو اقتراح'], ['chat', 'حاجة مضايقاني'], ['whatsapp', 'حد يتواصل معايا'], ['user', 'حد محتاج نفتقده'], ['church', 'صلاة أو مشورة'], ['heart', 'كلمة حلوة'], ['star', 'أشارك أو أساعد']];

export default {
  theme: 'violet',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح صوتك يهمنا',
  steps: () => [
    {
      kicker: 'صوتك يهمنا',
      title: 'سبع طرق تكلمنا بيها',
      text: 'اختار اللي يناسبك: رأي أو اقتراح، حاجة مضايقاك، تحب حد من الخدمة يتواصل معاك، حد محتاج نفتقده، صلاة أو مشورة، كلمة حلوة، أو تحب تشارك وتساعد.',
      look: 'zoom',
      pre: ['assets/img/voice/banner-800.webp'],
      art: ({ h, img, ic, seq }) => h('div', { class: 'gd-stack' },
        h('div', { class: 'gd-hero gd-hero--strip' }, img('assets/img/voice/banner-800.webp')),
        seq(h('div', { class: 'gd-grid gd-grid--ways' }, WAYS.map(([i, t]) => h('span', { class: 'gd-tilecard' }, ic(i), h('b', {}, t))))))
    },
    {
      kicker: 'بخصوصية',
      title: 'باسمك… أو من غير اسم',
      text: 'في أغلب الاختيارات تقدر تبعت من غير اسم، أو تسيب اسمك لو حابب نتواصل معاك. علّم «مش روبوت» ودوس «إرسال»، ورسالتك بتوصل لخدام الاجتماع المسؤولين بس.',
      look: 'iris',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-stack gd-win' },
        seq(h('div', { class: 'gd-chips' }, h('span', { class: 'gd-chip is-on' }, ic('lock'), 'من غير اسم'), h('span', { class: 'gd-chip' }, ic('user'), 'أحب أسيب اسمي'))),
        h('span', { class: 'gd-robot' }, h('i', { class: 'gd-robot__box' }, ic('check')), 'مش روبوت'),
        h('span', { class: 'gd-b gd-pulse' }, ic('send'), 'إرسال'),
        h('div', { class: 'gd-burst gd-burst--hearts', 'aria-hidden': 'true' }, Array.from({ length: 10 }, () => h('i', {}))),
        h('b', { class: 'gd-win__t gd-win__t--late' }, 'كلامك وصلنا'))
    }
  ]
};
