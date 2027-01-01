/*
 * «مميزات الحساب» — the short first guide after «اعمل حساب» (Stage 02 §3): why an account, in six pictures, then
 * straight to making it. Only what an account really gives today (accounts, competitions and points, the store, the
 * bookings, the attendance code, the emails); the posters are earlier events, labelled as such.
 */

export default {
  theme: 'gold',
  mark: 'assets/img/logo-128.webp',
  label: 'ليه تعمل حساب؟',
  doneLabel: 'يلا نعمل الحساب',
  steps: () => [
    {
      kicker: 'حسابك في الأسرة',
      title: 'مكانك إنت في الموقع',
      text: 'حساب واحد بإيميلك يجمعلك كل اللي يخصك: مسابقاتك ونقطك، حجوزاتك، والإيميلات اللي بتوصلك. والموقع نفسه يفضل مفتوح ليك بحساب أو من غيره.',
      look: 'zoom',
      pre: ['assets/img/logo-256.webp'],
      art: ({ h, img, ic, seq, ar }) => h('div', { class: 'gd-member' },
        h('div', { class: 'gd-member__card' },
          h('span', { class: 'gd-member__sheen' }),
          img('assets/img/logo-256.webp', 'gd-member__logo'),
          h('b', { class: 'gd-member__name' }, 'اسمك هنا'),
          h('small', {}, 'عضو في أسرة البابا أثناسيوس'),
          seq(h('div', { class: 'gd-member__band' },
            h('span', {}, h('b', {}, ar(180)), 'نقطة'), h('span', {}, h('b', {}, ar(1)), 'حجز جاي'), h('span', {}, h('b', {}, ar(3)), 'مسابقات')))),
        seq(h('div', { class: 'gd-orbit' },
          h('span', {}, ic('trophy'), 'المسابقات'), h('span', {}, ic('star'), 'النقط'), h('span', {}, ic('ticket'), 'الحجوزات'), h('span', {}, ic('mail'), 'كل جديد'))))
    },
    {
      kicker: 'المسابقات والنقط',
      title: 'جاوب… واكسب نقط',
      text: 'لما تنزل مسابقة، تدخلها بحسابك وتجاوب. نتيجتك بتوصلك، والنقط بتتجمع في رصيدك، ولما المتجر يفتح تبدّلها بهدايا.',
      look: 'rise',
      pre: ['assets/img/guide/competitions-cover.webp'],
      art: ({ h, img, ic, ar, seq }) => h('div', { class: 'gd-earn' },
        img('assets/img/guide/competitions-cover.webp', 'gd-earn__cover'),
        h('div', { class: 'gd-q' },
          h('span', { class: 'gd-q__k' }, 'سؤال ' + ar(3) + ' من ' + ar(10)), h('b', {}, 'مين كتب سفر أعمال الرسل؟'),
          seq(h('div', { class: 'gd-q__opts' }, h('span', {}, 'بولس الرسول'), h('span', { class: 'is-ok' }, 'لوقا البشير', ic('check')), h('span', {}, 'يوحنا الحبيب')))),
        h('div', { class: 'gd-coins' }, seq(h('span', { class: 'gd-coins__fly' }, h('i', {}), h('i', {}), h('i', {}), h('i', {}))),
          h('span', { class: 'gd-coins__bal' }, ic('star'), h('b', { class: 'gd-roll' }, h('i', {}, ar(100)), h('i', {}, ar(180))), 'نقطة')),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'الرحلات والمؤتمرات',
      title: 'احجز… وتابع حجزك',
      text: 'لما تنزل رحلة أو مؤتمر، تحجز من صفحتها. وبحسابك تلاقي كل حجوزاتك في «حجوزاتي»: حالتها، ودفعت كام وباقي كام.',
      note: 'البوسترات دي من رحلاتنا ومؤتمراتنا اللي فاتت، علشان تاخد فكرة.',
      look: 'slide',
      pre: ['assets/img/guide/conference-poster.webp', 'assets/img/guide/trip-back-to-university.webp'],
      art: ({ h, img, ic, past, ar }) => h('div', { class: 'gd-trip' },
        h('div', { class: 'gd-trip__posters' },
          img('assets/img/guide/trip-back-to-university.webp', 'gd-trip__wide'),
          img('assets/img/guide/conference-poster.webp', 'gd-trip__tall'),
          past('من اللي فات')),
        h('div', { class: 'gd-ticket' },
          h('span', { class: 'gd-ticket__top' }, h('b', {}, 'حجزك'), h('span', { class: 'gd-ticket__st' }, h('em', { class: 'gd-ticket__wait' }, 'قيد المراجعة'), h('em', { class: 'gd-ticket__ok' }, ic('check'), 'مؤكد'))),
          h('span', { class: 'gd-ticket__bar' }, h('i', {})),
          h('span', { class: 'gd-ticket__pay' }, 'دفعت ', h('b', {}, ar(600)), ' من ' + ar(900) + ' جنيه')))
    },
    {
      kicker: 'كود الحضور',
      title: 'احضر… وحضورك يتسجل',
      text: 'حسابك ليه كود QR بتاعك إنت. وريه للخادم وإنت داخل الاجتماع أو وإنت خارج، وحضورك يتسجل في ثانية. وتقدر تنزّله على موبايلك وتفتحه من غير نت. الكود والنقط لسن الخدمة، وباقي الحساب للكل.',
      look: 'zoom',
      pre: ['assets/img/guide/attendance-qr.webp'],
      art: ({ h, img }) => h('div', { class: 'gd-stack' },
          h('div', { class: 'gd-pass' }, h('b', { class: 'gd-pass__name' }, 'اسمك هنا'), img('assets/img/guide/attendance-qr.webp', 'gd-pass__qr')),
          h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'كل جديد يوصلك',
      title: 'مش هيفوتك حاجة',
      text: 'بإيميلك يوصلك نتيجة كل مسابقة ونقطك، وكل جديد عن حجزك. وإنت اللي تختار من «الإشعارات» في حسابك الإيميلات اللي تحب توصلك.',
      look: 'drop',
      art: ({ h, ic, seq }) => h('div', { class: 'gd-inbox' },
        h('div', { class: 'gd-inbox__phone' },
          seq(h('div', { class: 'gd-inbox__list' },
            h('span', { class: 'gd-note' }, ic('trophy'), h('span', {}, h('b', {}, 'نتيجتك وصلت'), 'كسبت ٨٠ نقطة في مسابقة الكتاب المقدس')),
            h('span', { class: 'gd-note' }, ic('ticket'), h('span', {}, h('b', {}, 'حجزك اتأكد'), 'مكانك محجوز في الرحلة')),
            h('span', { class: 'gd-note' }, ic('shield'), h('span', {}, h('b', {}, 'دخول من جهاز جديد'), 'لو حسابك اتفتح من جهاز تاني، هتعرف'))))),
        h('span', { class: 'gd-eg gd-eg--corner' }, 'مثال'))
    },
    {
      kicker: 'في دقيقة',
      title: 'تعمل حسابك إزاي',
      text: 'معاك Gmail؟ دوس «كمّل بحساب Google»، اختار إيميلك واكتب بياناتك. مفيش كود. مش عايز Google؟ اكتب بياناتك، ابعتلنا الرسالة الجاهزة من إيميلك، وبعدها اطلب الكود واكتبه. وفي الآخر الموقع بيديك باسورد: احفظه وادخل.',
      look: 'iris',
      art: ({ h, ic, ar, seq }) => h('div', { class: 'gd-sign' },
        seq(h('ol', { class: 'gd-sign__steps' }, ['بياناتك', 'الكود', 'باسوردك', 'جاهز'].map((t, i) => h('li', {}, h('i', {}, ar(i + 1)), t)))),
        h('div', { class: 'gd-sign__form' },
          h('span', { class: 'gd-field' }, h('em', {}, 'الإيميل'), h('b', { class: 'gd-type', dir: 'ltr' }, 'name@gmail.com')),
          h('span', { class: 'gd-field' }, h('em', {}, 'الاسم الثلاثي'), h('b', { class: 'gd-type gd-type--2' }, 'اسمك بالكامل')),
          h('span', { class: 'gd-code', dir: 'ltr' }, [4, 8, 1, 5, 9, 2].map(n => h('b', {}, ar(n)))),
          h('span', { class: 'gd-done' }, ic('check'), 'حسابك جاهز')))
    }
  ]
};
