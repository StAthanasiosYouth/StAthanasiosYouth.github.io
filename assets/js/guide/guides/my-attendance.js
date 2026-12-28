/*
 * «حسابي» ← «كود حضوري» (#me/attendance). A member: show the code on the way in or on the way out, keep it on the
 * phone, and know it was recorded. Outside the service's age the screen says why instead, and this guide waits for the
 * day the code opens (account/guides.js). The servants' scanner has its own guide (my-scanner.js).
 * The code in the pictures is an example that opens nothing.
 */

const QR = 'assets/img/guide/attendance-qr.webp';
const pass = ({ h, img }, name, ...more) => h('div', { class: 'gd-pass' },
  h('b', { class: 'gd-pass__name' }, name), img(QR, 'gd-pass__qr'), more);
const eg = h => h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال');

const member = [
  {
    kicker: 'كود حضوري',
    title: 'وريه للخادم',
    text: 'افتح الكود ده للخادم وإنت داخل الاجتماع أو وإنت خارج. هيعمله scan بموبايله، وحضورك يتسجل. الكود ثابت، مش بيتغير، وشغال طول ما إنت في سن الخدمة.',
    look: 'zoom',
    pre: [QR],
    art: k => k.h('div', { class: 'gd-stack' }, pass(k, 'اسمك'), eg(k.h))
  },
  {
    kicker: 'من غير نت',
    title: 'خليه على موبايلك',
    text: '«حمّل الكود على موبايلك» ينزّله صورة عندك. والصفحة نفسها بتفتح من غير نت بعد ما تفتحها مرة وإنت متصل.',
    look: 'rise',
    art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
      h('span', { class: 'gd-b gd-pulse' }, ic('mobile'), 'حمّل الكود على موبايلك'),
      seq(h('div', { class: 'gd-rows gd-rows--wide' },
        h('span', { class: 'gd-row' }, ic('photo'), h('span', {}, 'صورة على موبايلك', h('small', {}, 'تفتحها من الصور'))),
        h('span', { class: 'gd-row' }, ic('check'), h('span', {}, 'الصفحة نفسها', h('small', {}, 'بتفتح من غير نت'))))))
  },
  {
    kicker: 'بعد التسجيل',
    title: 'هتعرف إنه اتسجل',
    text: 'أول ما حضورك يتسجل هتلاقي «تم تسجيل حضورك» تحت الكود. ولو مفعّل إشعارات الموقع، هيوصلك إشعار كمان.',
    look: 'drop',
    art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
      seq(h('div', { class: 'gd-inbox__list' },
        h('span', { class: 'gd-note' }, ic('check'), h('span', {}, h('b', {}, 'تم تسجيل حضورك'), 'في الاجتماع اليوم')))), eg(h))
  }
];

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح كود حضوري',
  steps: member
};
