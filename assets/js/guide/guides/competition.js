/*
 * A competition's own page (/competition/<slug>/: comp/view.js introScreen). Shown on its start screen only, never
 * while the questions are on (the time runs). Its title and numbers are the competition's own (ctx.comp, from
 * comp/main.js); without them, an example. Then answering and the result, shared with the list's guide.
 */

import { ANSWER, RESULT } from './competitions.js';

export default {
  theme: 'royal',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح صفحة المسابقة',
  steps: ({ comp } = {}) => [
    {
      kicker: 'صفحة المسابقة',
      title: 'اعرف المسابقة قبل ما تبدأ',
      text: 'فوق اسمها، وتحته عدد الأسئلة والنقط والوقت، ولحد إمتى متاحة. اقرا «قبل ما تبدأ»، وبعدين دوس الزرار اللي تحت تبدأ بحسابك. ولو لسه ما بدأتش، دوس «فكّرني».',
      look: 'zoom',
      art: ({ h, ic, ar, seq }) => {
        const real = !!(comp && comp.title);
        const c = real ? comp : { title: 'مسابقة الكتاب المقدس', questions: 10, points: 100, minutes: 15 };
        const tiles = [['list', c.questions, 'سؤال'], ['star', c.points, 'نقطة'], ['clock', c.minutes, 'دقيقة']].filter(t => t[1]);
        return h('div', { class: 'gd-stack' },
          h('div', { class: 'gd-card' },
            h('span', { class: 'gd-card__h' }, ic('trophy'), 'مسابقة'),
            h('b', { class: 'gd-card__t' }, c.title),
            tiles.length ? seq(h('div', { class: 'gd-member__band gd-band--comp' }, tiles.map(([, n, w]) => h('span', {}, h('b', {}, ar(n)), w)))) : null,
            h('span', { class: 'gd-row gd-row--bare' }, ic('list'), 'قبل ما تبدأ: اقرا التعليمات')),
          h('span', { class: 'gd-b gd-pulse' }, c.cta || 'ابدأ', ' ‹'),
          real ? null : h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'));
      }
    },
    ANSWER,
    RESULT
  ]
};
