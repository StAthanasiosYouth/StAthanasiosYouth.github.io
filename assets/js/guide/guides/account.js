/*
 * «حسابي» — the first-time walkthrough, right after signing in (account/onboard.js opens it; its seen-state is on
 * the server, so it shows once on every device). Six things, in the site's guide: the account home, the attendance
 * code (locked outside the service's age), results and points (a guest: no points), bookings, the photo, and last emails, support and signing out.
 * ctx: { person: { firstName, photo }, guest, lock: { why, text } | null (outside the service's age) }. The person's own name and photo are used; the rest is «مثال».
 */

export default {
  theme: 'night',
  mark: 'assets/img/logo-128.webp',
  label: 'شرح حسابك',
  doneLabel: 'يلا نبدأ',
  steps: ({ person = {}, guest = false, lock = null } = {}) => {
    const name = String(person.firstName || '').trim();
    return [
      {
        kicker: name ? 'أهلًا يا ' + name : 'أهلًا بيك',
        title: 'ده حسابك',
        text: 'كل اللي يخصك في مكان واحد. أول ما تفتحه هتعرف لو في حاجة مطلوبة منك، وتحتها كل أقسامك.',
        look: 'zoom',
        pre: ['assets/img/logo-256.webp'],
        art: ({ h, img, ic, seq, ar }) => h('div', { class: 'gd-stack' },
          h('div', { class: 'gd-member' },
          h('div', { class: 'gd-member__card' },
            h('span', { class: 'gd-member__sheen' }),
            person.photo ? img(person.photo, 'gd-member__logo gd-member__face') : img('assets/img/logo-256.webp', 'gd-member__logo'),
            h('b', { class: 'gd-member__name' }, name || 'اسمك'),
            h('small', {}, 'عضو في أسرة البابا أثناسيوس'),
            seq(h('div', { class: 'gd-member__band' },
              guest ? null : h('span', {}, h('b', {}, ar(180)), 'نقطة'), h('span', {}, h('b', {}, ar(1)), 'حجز جاي'), h('span', {}, h('b', {}, ar(3)), 'مسابقات'))))),
          seq(h('span', { class: 'gd-b gd-b--ghost' }, ic('clock'), 'باقي ' + ar(300) + ' جنيه على رحلة')),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
      },
      lock ? {
        kicker: 'كود حضوري',
        title: lock.why === 'under' ? 'الكود هيفتح لوحده' : 'الكود مقفول دلوقتي',
        text: lock.text,
        look: 'zoom',
        art: ({ h, ic }) => h('div', { class: 'gd-stack' },
          h('span', { class: 'gd-pill gd-pill--off' }, ic('clock'), lock.why === 'under' ? 'لسه ما فتحش' : 'مقفول دلوقتي'),
          h('div', { class: 'gd-rows gd-rows--wide' },
            h('span', { class: 'gd-row' }, ic('trophy'), 'المسابقات', h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'متاحة')),
            h('span', { class: 'gd-row' }, ic('bell'), 'الإشعارات', h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'بتوصلك'))))
      } : {
        kicker: 'كود حضوري',
        title: 'كود حضورك',
        text: 'ده كود QR بتاعك. وريه للخادم وإنت داخل الاجتماع أو وإنت خارج، وحضورك يتسجل. بيفتح من غير نت، وتقدر تنزّله على موبايلك.',
        look: 'zoom',
        pre: ['assets/img/guide/attendance-qr.webp'],
        art: ({ h, img }) => h('div', { class: 'gd-stack' },
          h('div', { class: 'gd-pass' }, h('b', { class: 'gd-pass__name' }, name || 'اسمك'), img('assets/img/guide/attendance-qr.webp', 'gd-pass__qr')),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
      },
      {
        kicker: 'مسابقاتي ونتايجي',
        title: guest ? 'مسابقاتك' : 'نقطك ونتايجك',
        text: guest
          ? 'كل مسابقة بتشارك فيها نتيجتها بتوصلك هنا. ' + (lock ? 'والمشاركة من غير نقط طول ما إنت خارج سن الخدمة.' : 'وحسابك حساب خادم، فبتشارك من غير نقط.')
          : 'كل مسابقة بتشارك فيها نتيجتها بتوصلك هنا، والنقط بتتجمع وتبدّلها بهدايا من المتجر.',
        look: 'rise',
        art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-stack' },
          seq(h('div', { class: 'gd-rows gd-rows--wide' },
            h('span', { class: 'gd-row' }, ic('trophy'), h('span', {}, 'مسابقة الكتاب المقدس', h('small', {}, ar(8) + ' من ' + ar(10))), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, guest ? 'اتصححت' : '+' + ar(80) + ' نقطة')),
            h('span', { class: 'gd-row' }, ic('trophy'), h('span', {}, 'مسابقة الأعياد', h('small', {}, 'مستني المراجعة')), h('em', { class: 'gd-pill gd-row__end' }, 'قيد المراجعة')))),
          guest ? null : h('span', { class: 'gd-b' }, ic('star'), ar(180) + ' نقطة في رصيدك'),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
      },
      {
        kicker: 'حجوزاتي',
        title: 'حجوزاتك',
        text: 'حالة كل حجز، ودفعت كام وباقي كام. ومن هنا تدفع الباقي من غير ما تدوّر على الرابط.',
        look: 'slide',
        art: ({ h, ic, ar }) => h('div', { class: 'gd-stack' },
          h('div', { class: 'gd-card' },
            h('span', { class: 'gd-row gd-row--col' }, h('span', { class: 'gd-row__line' }, h('b', {}, 'رحلة'), h('em', { class: 'gd-pill gd-pill--ok gd-row__end' }, 'مؤكد')),
              h('span', { class: 'gd-pay' }, h('i', {})), h('small', {}, 'دفعت ' + ar(600) + ' من ' + ar(900) + ' جنيه'))),
          h('span', { class: 'gd-b gd-pulse' }, ic('wallet'), 'ادفع الباقي'),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
      },
      {
        kicker: 'بياناتي',
        title: 'صورتك',
        text: 'اختيارية. دوس على الكاميرا عشان تضيفها أو تغيرها أو تمسحها. بتظهر ليك وللخدام المسؤولين عن حسابات الشباب.',
        look: 'iris',
        pre: person.photo ? [person.photo] : [],
        art: ({ h, ic, img }) => h('div', { class: 'gd-stack' },
          h('span', { class: 'gd-avatar' }, person.photo ? img(person.photo, 'gd-avatar__img') : ic('user'), h('i', { class: 'gd-avatar__cam' }, ic('camera'))),
          name ? h('b', { class: 'gd-card__t' }, name) : null)
      },
      {
        kicker: 'الإشعارات والدعم',
        title: 'الإشعارات والدعم والخروج',
        text: 'اختار الإيميلات اللي تحب توصلك، ومن «لون الموقع» اختار اللون اللي يريحك. ولو في مشكلة، الدعم الفني بيحلها معاك. ولو الجهاز مش بتاعك، «خروج وانسَ الجهاز ده» من أمان الحساب.',
        look: 'drop',
        art: ({ h, ic, seq }) => h('div', { class: 'gd-stack' },
          seq(h('div', { class: 'gd-rows gd-rows--wide' },
            h('span', { class: 'gd-row' }, 'النتايج والنقط', h('i', { class: 'gd-sw gd-row__end is-on' })),
            h('span', { class: 'gd-row' }, 'دخول من جهاز جديد', h('i', { class: 'gd-sw gd-row__end' })),
            h('span', { class: 'gd-row' }, ic('shield'), h('span', {}, 'خروج وانسَ الجهاز ده', h('small', {}, 'جهاز مش بتاعك'))))),
          h('span', { class: 'gd-pill gd-pill--ok' }, ic('whatsapp'), 'الدعم الفني: واتساب أو مكالمة'))
      }
    ];
  }
};
