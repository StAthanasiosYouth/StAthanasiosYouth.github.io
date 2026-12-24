/*
 * «حسابي» ← «سكانر الحضور» (#me/scanner), for servants: the scan, the card and the box that records at once, no
 * connection. The code in the pictures is an example that opens nothing.
 */

const QR = 'assets/img/guide/attendance-qr.webp';
const pass = ({ h, img }, name, ...more) => h('div', { class: 'gd-pass' },
  h('b', { class: 'gd-pass__name' }, name), img(QR, 'gd-pass__qr'), more);
const eg = h => h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال');

const steps = [
  {
    kicker: 'سكانر الحضور',
    title: 'اعمل scan لكود المخدوم',
    text: 'من «السكانر» في الشريط اللي تحت في الصفحة الرئيسية، أو بكاميرا موبايلك العادية. ينفع وهو داخل الاجتماع أو وهو خارج، والشخص بيتسجل مرة واحدة في اليوم.',
    look: 'zoom',
    pre: [QR],
    art: k => k.h('div', { class: 'gd-stack' }, pass(k, 'كود المخدوم'), eg(k.h))
  },
  {
    kicker: 'الكارت',
    title: 'اتأكد وسجّل',
    text: 'بيظهرلك كارت بصورته وبياناته. دوس «سجّل الحضور»، ولو غلطت «تراجع». علّم على «سجّل على طول» والمرات الجاية تتسجل من غير ما تدوس.',
    look: 'rise',
    art: ({ h, ic }) => h('div', { class: 'gd-stack' },
      h('div', { class: 'gd-card' }, h('span', { class: 'gd-row' }, ic('user'), h('span', {}, 'اسم المخدوم', h('small', {}, 'صورته وبياناته')))),
      h('span', { class: 'gd-b gd-pulse' }, ic('check'), 'سجّل الحضور'),
      h('span', { class: 'gd-row' }, 'سجّل على طول المرات الجاية', h('i', { class: 'gd-sw gd-row__end is-on' })), eg(h))
  },
  {
    kicker: 'من غير نت',
    title: 'كمّل عادي',
    text: 'لو مفيش نت، التسجيل بيتحفظ على موبايلك بوقته، ويتبعت لوحده أول ما النت يرجع والموقع مفتوح. ولو الكود مش معاه، سجّله بالاسم وإنت متصل.',
    look: 'drop',
    art: ({ h, ic, seq, ar }) => h('div', { class: 'gd-stack' },
      seq(h('div', { class: 'gd-rows gd-rows--wide' },
        h('span', { class: 'gd-row' }, ic('mobile'), h('span', {}, ar(3) + ' محفوظين على موبايلك'), h('em', { class: 'gd-pill gd-row__end' }, 'مستني النت')),
        h('span', { class: 'gd-row' }, ic('check'), h('span', {}, 'النت رجع'), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'اتبعتوا')))), eg(h))
  }
];

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح سكانر الحضور',
  steps
};
