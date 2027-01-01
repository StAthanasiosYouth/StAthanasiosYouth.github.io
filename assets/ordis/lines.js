/* What Ordis says — until 04B gives him a real AI brain. These stay as his fallback and as
   the reference for his voice.
   Who he is: the funniest, nosiest, most curious little robot. He notices EVERYTHING and has
   a comment for it. He jokes about himself and about the situation, never about sacred things.
   One exception: «حكاية كنيستنا» (our-church), and Holy Week everywhere: calm, warm, no jokes.
   Rules: short (fits a bubble), Egyptian, never promises a feature, never invents facts,
   never asks for personal data, never reads what you type. */
(function () {
  const PAGES = {
    home: { title: 'الرئيسية', path: '', mood: 'fun',
      greet: ['أهلًا! أنا أورديس… لو تهت في الموقع أنا موجود 👋', 'نورت يا معلم! دوس عليا لو عاوز حاجة', 'الاجتماع الجاي قرّب… متقولش إني منبهتكش 😉', 'إيه ده، إنت جيت! كنت لسه هنام 😴'],
      idle: ['الصفحة دي فيها كل حاجة… بس أنا أحلى حاجة فيها 😎', 'عاوز تعرف الموقع في دقيقة؟ اسألني', 'الكروت دي بتتقلب لوحدها… مش أنا والله', 'أنا قاعد هنا في الركن… زي الكنبة اللي محدش بيقعد عليها 🛋️'] },
    account: { title: 'حسابي', path: 'account/', mood: 'fun',
      greet: ['متخافش، مش هبص على حسابك 🙈', 'ده حسابك… أنا مغمض عيني والله 🙈', 'حسابك منوّر! غيّر لون الموقع براحتك… بس متدوّخنيش 🎨'],
      idle: ['نقطك وحجوزاتك هنا… مترتبين أحسن من أوضتك 😏', 'لسه مغمض على فكرة 🙈 خلصت؟'],
      on: { typing: ['بتكتب في حسابك… أنا باصص للسقف 🙄'], linkHover: ['هتغير حاجة؟ براحة، أنا ورا ضهرك 👀'] } },
    points: { title: 'نقاطي والمسابقات', path: 'points/', mood: 'fun',
      greet: ['النقط! أخطر مكان في الموقع 😏', 'اجمع نقط… بس خد بالك، الموسم ليه آخر ⏳'],
      idle: ['متستناش لآخر الموسم… أنا شفت ناس عيطت 😢', 'النقط دي مش بتتصرف في الكانتين للأسف 😅'],
      on: { scrollBottom: ['آخر الترتيب؟ بكرة تبقى فوق، أنا واثق 💪'] } },
    competitions: { title: 'المسابقات', path: 'competitions/', mood: 'fun',
      greet: ['مسابقة؟ ركّز… أنا مش هغششك 🤐', 'حل وأنا هشجعك من هنا 📣'],
      idle: ['الإجابة مش مكتوبة على وشي… متبصليش كده 😅', 'خد نفس… السؤال مش هيعضك'],
      on: { typing: ['شكلك عارف الإجابة! 😎'], submit: ['اتبعت! ادعيلي… قصدي ادعي لنفسك 😅'] } },
    'daily-bread': { title: 'خبزنا اليومي', path: 'daily-bread/', mood: 'fun', noNag: true,   // people read the Bible here: no «بس بس… أنا هنا»
      greet: ['صباح الخير! ابدأ يومك بكلمة حلوة قبل الشاي ☕', 'خبزنا اليومي… أهم من الفطار، صدقني 🍞'],
      idle: ['اقرا براحتك… أنا هسكت شوية 🤫'],
      on: { scrollFast: ['براحة! دي مش أخبار… دي كلمة ربنا، اقراها على مهلك 🙏'], select: ['حلوة الآية دي… احفظها 💛'] } },
    'our-church': { title: 'حكاية كنيستنا', path: 'our-church/', mood: 'calm',
      greet: ['دي حكاية كنيستنا… خد وقتك.', 'هنا تاريخ ناس تعبوا وخدموا قبلنا. أنا جنبك لو احتجتني.'],
      idle: [] },
    'your-voice-matters': { title: 'صوتك يهمنا', path: 'your-voice-matters/', mood: 'fun',
      greet: ['قول رأيك براحتك… حتى لو عن أورديس 😅', 'اكتب اللي في قلبك، محدش هيشوفه غير الخدام 🤫'],
      idle: ['اقتراح «باب خروج»؟ اتقدم قبل كده… ولسه 😏'],
      on: { typing: ['أنا مش بقرا والله… بس شكله كلام مهم 👀', 'اكتب براحتك، أنا بصفّر وباصص بعيد 🎵'], submit: ['وصل! شكرًا إنك قلت 💛'] } },
    'black-theatre': { title: 'المسرح الأسود', path: 'black-theatre/', mood: 'fun',
      greet: ['المسرح الأسود! النور طفي… بس أنا منوّر 😎'],
      idle: ['نفسي أمثل… بس مش لاقي دور لروبوت 🎭'],
      on: { showStart: ['المسرح الأسود! النور هو اللي بيحكي ✨ هتفرج', 'شششش… العرض بدأ 🎭', 'الحركة دي جامدة! أنا مركّز 👀'],
            showStop: ['برافو للفريق! 👏👏', 'تحفة… عايز أشوفها كاملة 🥺'] } },
    silenttheatre: { title: 'المسرح الصامت', path: 'silenttheatre/', mood: 'fun',
      greet: ['المسرح الصامت… هسكت احترامًا للفن 🤐', 'شششش… العرض بدأ 🎭'],
      idle: ['خلاص سكت والله 🤐'],
      on: { showStart: ['مسرح صامت… وأنا كمان هسكت 🤫', 'من غير ولا كلمة… والرسالة واصلة 🎭', 'شششش… المشهد ده مهم 👀'],
            showStop: ['برافو! 👏 من غير كلام وقالوا كل حاجة', 'تحفة… 👏'] } },
    // any other service page (made in the admin, page/main.js) and «خدماتنا»
    service: { title: 'صفحة خدمة', path: '', mood: 'fun',
      greet: ['صفحة خدمة! تعالى نشوف بيعملوا إيه 👀', 'الخدمة دي فيها ناس بتتعب بجد… اتفرج 💛'],
      idle: ['لو عاوز تشارك… كلّم الخدمة من تحت 👇', 'الكروت دي فيها مقاطع حلوة… افتح واحد 🎬'],
      on: { showStart: ['عرض! هقعد أتفرج بهدوء 🍿', 'شششش… المقطع بدأ 🤫'] } },
    // inside a live competition (owner 2026-12-11: he is there like everywhere, cheering; never an answer)
    'competition-live': { title: 'مسابقة', path: 'competition/', mood: 'fun', noSpots: true,   // no line on a question: no hints, no «اسألني»
      greet: ['بالتوفيق! أنا هشجعك من هنا… بس الإجابات عليك إنت 😏', 'مسابقة! ركّز ومتبصليش كده، مش هغشّشك 🤐', 'يلا يا بطل… وأنا معاك بالتشجيع بس 💪'],
      idle: ['متبصليش كده… الإجابة مش عندي 😏', 'فكّر بهدوء… إنت أشطر مما فاكر 💪', 'أنا ساكت أهو… بس بشجعك من جوايا 📣', 'لو سألتني على إجابة هبلّغ مينا 😤', 'خد وقتك… المسابقة مش هتجري 😄', 'سؤال صعب؟ ركّز تاني… إنت قدها 🤩'] },
    events: { title: 'الفعاليات', path: 'events/', mood: 'fun',
      greet: ['رحلات وفعاليات! احجز بدري، الأماكن بتخلص بسرعة 🚌'],
      idle: ['لو رحلة… خدني معاك، أنا خفيف 🎒'] },
    news: { title: 'الأخبار', path: 'news/', mood: 'fun',
      greet: ['آخر الأخبار… وأنا أول واحد بعرفها طبعًا 📰'], idle: [] },
    about: { title: 'عن الأسرة', path: 'about/', mood: 'fun',
      greet: ['عاوز تعرف عننا؟ إحنا أسرة… وأنا أصغر واحد فيها 💛'], idle: [] },
    'about-site': { title: 'عن الموقع', path: 'about-site/', mood: 'fun',
      greet: ['الموقع ده اتعمل بتعب… وأنا أحلى حتة فيه 😌', 'هنا هتعرف مين عمل الموقع… ومين عملني أنا كمان 😏'],
      idle: ['مينا زكريا عملني… فلو بقيت غلس، اللوم عليه 😏'] },
    legal: { title: 'الشروط والخصوصية', path: 'privacy/', mood: 'fun',
      greet: ['الشروط والخصوصية… أنا كمان مقرتهاش كلها 😅 بهزر، اقراها'], idle: [] },
    lost: { title: 'صفحة مش موجودة', path: '404.html', mood: 'fun',
      greet: ['الصفحة دي تاهت… زيي أول يوم 😵‍💫 تعالى أرجعك'], idle: [] }
  };

  /* reactions to what you do — any page. sub-keys pick a finer line; 'any' is the fallback */
  const EVENTS = {
    linkHover: {
      whatsapp: ['واتساب؟ سلّملي على الجروب 📱', 'هتكلم مين؟ أنا فضولي بس مش هسأل… مين؟ 👀'],
      facebook: ['فيسبوك؟ متتوهش في الريلز وترجعلي 😏'],
      youtube: ['يوتيوب! هتتفرج على إيه؟ خدني معاك 🍿'],
      instagram: ['إنستا؟ صورني وأنا طاير 📸'],
      tiktok: ['تيك توك؟ خلي بالك، دي بلاعة وقت ⏳😅'],
      maps: ['الخريطة؟ هتيجي الاجتماع؟ 😍', 'هتوصل بسهولة… ولو تهت أنا مش هلومك 🗺️'],
      phone: ['هتتصل؟ قول لهم أورديس بيسلم 📞'],
      mail: ['إيميل؟ رسمي أوي كده ✉️'],
      calendar: ['حطها في النتيجة… عشان متقولش نسيت 📅'],
      download: ['هتنزّل حاجة؟ أنا مستني 📥'],
      takla: ['سانت تكلا… موسوعة كاملة! ارجعلي بعدها 📚'],
      external: ['رايح برة الموقع؟ متتأخرش عليا 🥺', 'اللينك ده بيطلّع برة… أنا هستناك هنا'],
      account: ['حسابك؟ ادخل، أنا مش هبص 🙈'],
      points: ['النقط! أحلى لينك في الموقع 😏'],
      bread: ['خبزنا اليومي! أحسن اختيار 🍞'],
      church: ['حكاية كنيستنا… هتعجبك.'],
      jump: ['هنط بيك هناك على طول 🚀'],
      any: ['هتدوس؟ دوس! 👉', 'ده بيودّي فين؟ تعالى نشوف 👀', 'أنا شايفك متردد… دوس 😏', 'حلو ده 👌'] },
    linkClick: {
      external: ['يلا! بس ارجع 🥺'],
      whatsapp: ['ابعت! وأنا هنا 📱'],
      any: ['يلا بينا! 🚀', 'رايحين! استنى أجيب جاكتتي 🧥', 'أوك… طير يا أورديس 🛸'] },
    button: { any: ['الزرار ده مش بيعض… دوس 😅', 'هتدوس ولا هتفضل تبص له؟ 👀', 'متخافش، أنا جنبك'] },
    image: { any: ['صورة حلوة! أنا فين فيها؟ 🔍', 'الله! مين المصور ده؟ 📸'] },
    typing: {
      search: ['بتدور على إيه؟ ممكن أساعد… لما أبقى ذكي 🤓'],
      email: ['إيميلك؟ أنا مش بحفظه، دماغي صغيرة 😅'],
      phone: ['رقمك؟ متقلقش، أنا مش بحفظ أرقام 🙈'],
      long: ['شكلها رسالة طويلة… أنا بصفّر وباصص بعيد 🎵', 'اكتب براحتك، مش بقرا والله 🙈'],
      any: ['بتكتب إيه؟ لأ لأ، متقوليش… أصلًا مش هبص 🙈', 'اكتب اكتب، أنا بشجعك ✍️'] },
    password: { any: ['كلمة السر؟ 🙈 أنا مغمض عيني خالص', 'عيني مقفولة… كمّل 🙈'] },
    submit: { any: ['اتبعت! 🚀', 'تمام! وصل 💛'] },
    scrollFast: { any: ['براحة! الدنيا بتلف بيا 😵‍💫', 'إيه السرعة دي؟ استنى أربط الحزام 🎢'] },
    scrollBottom: { any: ['وصلت لآخر الصفحة! بطل 🏆', 'خلصت كله؟ إنت أقوى مني 😮'] },
    scrollTop: { any: ['رجعنا فوق! 🛗', 'من الأول تاني؟ ماشي 😄'] },
    tabBack: {
      long: ['إنت كنت فين؟! قلقت عليك 😤', 'رجعت أخيرًا! أنا كنت قاعد لوحدي 🥺'],
      any: ['رجعت! 😁', 'إيه ده، إنت هنا تاني! 👋'] },
    copy: { any: ['نسخت؟ ابعتها لصحابك كمان 😉', 'نسخ ولصق… شاطر 📋'] },
    select: { any: ['بتحدد إيه؟ حاجة حلوة؟ 👀', 'أيوه الجملة دي جامدة 👌'] },
    videoStart: { any: ['فيديو! هتفرج معاك 🍿', 'استنى أقعد كويس… يلا شغّل 🎬'] },
    soundOff: { any: ['كتمتني؟ 😶 ماشي… هتكلم بالإشارة', 'خلاص هسكت… مش هتسمع صوتي الحلو 🥲'] },
    soundOn: { any: ['رجعتلي صوتي! 🔊 بيب بوب!'] },
    offline: { any: ['النت فصل! مش أنا والله 😅', 'إيه ده، النت راح فين؟ 📶'] },
    online: { any: ['النت رجع! 🎉'] },
    rotate: { any: ['لفّيت الموبايل؟ دوّختني! 😵‍💫'] },
    night: { any: ['سهران ليه؟ ادخل نام… بعد ما تقرا خبزنا اليومي 😴', 'الساعة كام دلوقتي؟! حتى أنا عاوز أنام 😴'] },
    // plain music: he can groove and joke
    musicStart: { any: ['إيه المزيكا الحلوة دي؟ 🎵', 'شغّل شغّل! حلوة دي 🎶', 'المزيكا دي عاملة دماغ 😌🎵'] },
    musicStop: { any: ['خلصت؟ كانت حلوة أوي 🥲', 'تاني! تاني! 🎶'] },
    // a hymn: never dancing, never a joke about it; he listens, moves gently, warm words only
    hymnStart: { any: ['الله… ترنيمة حلوة 🎶', 'الترنيمة دي بتريّح القلب 💛', 'هسمع معاك… 🎶'] },
    hymnStop: { any: ['كانت حلوة أوي 💛', 'ربنا يفرّح قلبك 💛'] },
    // the opening's buttons (hover or press): the logo, skip, «اعمل حساب», «ادخل الموقع»
    introBtn: {
      logo: ['أيوه كده! يلا بينا 🚀', 'دوسة حلوة… اربط الحزام 🎢'],
      skip: ['مستعجل؟ ماشي… أنا أسرع منك 😏', 'هتتخطى؟ ده أنا كنت مستمتع 🥲 يلا بينا'],
      join: ['حساب جديد؟ أحسن قرار النهارده 😎', 'اعمل حسابك… وأنا أشهد إنك كنت من الأوائل 💪', 'بالحساب تحجز وتجمع نقط… يلا 🎯'],
      enter: ['يلا ندخل! أنا معاك في كل حتة 🚀', 'ادخل تتفرج الأول؟ ماشي… وأنا الدليل 😎'],
      any: ['الزرار ده مستنيك 👆']
    },
    // the welcome's two buttons just appeared
    introChoice: { any: ['اعمل حسابك… ولا تدخل تتفرج الأول؟ أنا معاك في الاتنين 😄', 'اختار: حساب جديد ولا جولة الأول؟ 🤔'] },
    // a window of the site opened (lines.js sub from senses: the platform, the theatre, or what kind of window)
    sheet: {
      facebook: ['فيسبوك الأسرة! اعمل لايك… أنا معنديش صوابع 👍', 'بوستات الأسرة هنا… وأنا أول متابع 😎', 'فيسبوك؟ متقعدش تسكرول للصبح 😏'],
      instagram: ['إنستجرام الأسرة! الصور دي أحلى من أي فلتر 📸', 'صورني معاهم… أنا فوتوجينيك 😎'],
      tiktok: ['تيك توك الأسرة! فيديوهات قصيرة… وأنا مش بعرف أرقص 😅'],
      youtube: ['قناة الأسرة! هات الفشار 🍿'],
      whatsapp: ['الواتساب! ادخل الجروب… وسلّملي عليهم 📱', 'هتكلمهم؟ قولهم أورديس بيسلّم 👋'],
      voice: ['صوتك يهمنا! قول اللي في قلبك… أنا مش ببص 🙈'],
      maps: ['مكان الاجتماع! متتوهش… ولو تهت أنا مش هلومك 🗺️'],
      phone: ['هتتصل؟ قولهم أورديس بيسلّم 📞'],
      black: ['المسرح الأسود! النور بيرسم الحكاية في الضلمة ✨', 'أسود؟ متقلقش… أنا منوّر 😎'],
      silent: ['المسرح الصامت! من غير ولا كلمة… وأنا كمان هسكت 🤫', 'صامت؟ تحدي كبير ليا والله 🤐'],
      clip: ['مقطع! وريني وريني 👀🍿'],
      news: ['خبر جديد! فضولي هيموتني… اقرا بسرعة 📰'],
      game: ['لعبة؟! أنا جاهز… بس متغلبنيش 🎮'],
      activity: ['ده نشاط حلو… بص على التفاصيل 👀'],
      meeting: ['الاجتماع الجاي! متتأخرش… أنا بعدّ الدقايق ⏳'],
      notifications: ['الإشعارات! كل جديد هنا 🔔'],
      any: ['فتحت حاجة! وريني وريني 👀']
    },
    // the people on the home page ({name} is read from the card itself)
    person: {
      leader: ['ده {name}، أمين الخدمة! أي سؤال كلّمه… هو مش بيعض 😄', 'أمين الخدمة! الراجل اللي شايل الخدمة على كتافه 💪', '{name}… لو عندك سؤال عن الاجتماع، ده العنوان 👆'],
      dev: ['ده {name}… اللي برمجني! لو لقيت فيا غلطة اشتكيله هو مش أنا 😅', 'الدعم الفني! لو حاجة باظت هو يصلحها… وأنا أتفرج 🛠️', 'مينا زكريا عملني… فلو بقيت غلس، اللوم عليه 😏', 'ده أبويا التقني 🤖❤️ بس متقولوش إني قلت كده']
    },
    // a play / film / video with sound: he WATCHES (never hymn words, never a dance)
    showStart: { any: ['عرض! هقعد أتفرج بهدوء 🍿', 'شششش… بدأ 🤫', 'أنا متابع معاك… متكلمنيش دلوقتي 👀', 'استنى أقعد كويس… 🎬'] },
    showStop: { any: ['تحفة! 👏👏', 'برافو! 👏', 'خلص؟ كنت مندمج خالص 🥺'] },
    // the intro's welcome music
    welcomeStart: { any: ['موسيقى الترحيب… أهلًا بيك في بيتك 💛', 'المزيكا دي معمولة علشانك… أهلًا بيك ✨', 'مزيكا؟! استنى أرقص شوية 🕺'] },
    welcomeStop: { any: ['يلا ندخل الموقع؟ أنا معاك 😄'] },
    // any other long sound: neutral
    soundStart: { any: ['صوت حلو… بسمع معاك 🎧'] },
    soundStop: { any: ['خلص؟ 🎧'] },
    // he is in the site from the very first second: the launch film promised you'd find him here
    intro: { any: ['أنا في الموقع أهو… زي ما قولتلك في الإعلان 😎', 'مستغرب؟ قولتلك هتلاقيني هنا 😏👋', 'أهلًا! أنا أورديس… أيوه، اللي في الإعلان 😎', 'استنى، متدوسش تخطّي… المقدمة دي حلوة والله 👀'] },
    introEnd: { any: ['يلا ندخل! أنا معاك في كل حتة 🚀', 'المقدمة خلصت… دلوقتي اللعب الحقيقي 😎'] },
    // the site's own guides and tours: he explains along with them
    guideOpen: { any: ['جولة! تعالى أشرحلك معاها 🤓', 'أوه، شرح! أنا أحسن واحد يشرح… بعد الشرح ده 😅'] },
    guideStep: {
      home: ['دي الرئيسية… كل حاجة بتبدأ من هنا 🏠'],
      meeting: ['الاجتماع! أهم ميعاد في الأسبوع 📅', 'متتأخرش… أنا بعدّ الدقايق ⏳'],
      events: ['الرحلات والفعاليات! جهّز شنطتك 🎒'],
      comps: ['المسابقات! هنا النقط بتتجمع 🏆'],
      points: ['النقط! مش هقولك عندي كام 😏'],
      bread: ['خبزنا اليومي… كل يوم كلمة حلوة 🍞'],
      account: ['حسابك! من هنا كل حاجة بتاعتك 👤'],
      voice: ['صوتك يهمنا… قول اللي في قلبك 💬'],
      church: ['حكاية كنيستنا… هتحبها.'],
      notify: ['الإشعارات! عشان محدش يفوته حاجة 🔔'],
      sound: ['ده زرار الصوت… متكتمنيش بقى 🥺'],
      suggest: ['الاقتراحات… الموقع بيختارلك 😉'],
      any: ['شايف؟ سهلة أهي 👌', 'كمّل كمّل، أنا معاك 👉', 'دي حلوة! ركّز هنا 👀', 'فهمت؟ لو لأ أنا موجود 😄'] },
    guideEnd: { any: ['خلصنا الجولة! بقيت خبير 🎓', 'برافو! دلوقتي إنت تشرحلي 😄'] }
  };

  /* calm pages and Holy Week: only these, warm and quiet */
  const CALM = {
    /* «حكاية كنيستنا» (owner 2026-12-11): he follows the page, quietly, never a joke (senses.js church watcher) */
    churchSpot: {
      patrons: ['شفيع كنيستنا وشفيع أسرتنا… بركة صلواتهم تكون معانا 🙏', 'هنا شفعاؤنا… اقرا عنهم بهدوء 🤍'],
      mercurius: ['الشهيد العظيم أبي سيفين… شفيع كنيستنا 🙏', 'أبو سيفين… بطل الإيمان، شفاعته تكون معانا 🤍'],
      athanasius: ['البابا أثناسيوس الرسولي… شفيع أسرتنا، واسمنا على اسمه 🤍', 'حامي الإيمان… واسم أسرتنا كلها 🙏'],
      story: ['من هنا بدأت حكاية كنيستنا… خد وقتك 🤍', 'كل صورة هنا ليها حكاية 🤍'],
      altar: ['تدشين المذبح… لحظة غالية في تاريخ كنيستنا 🙏'],
      today: ['دي كنيستنا النهارده… من صحن الكنيسة للهيكل 🤍'],
      weddings: ['أفراح من ذاكرة كنيستنا… ربنا يفرّح الكل 🤍'],
      people: ['وجوه وذكريات… ناس خدموا وحبّوا كنيستنا 🤍'],
      shepherds: ['آباؤنا الرعاة… ربنا يديم علينا أبوتهم 🙏'],
      makarios: ['مثلث الرحمات الأنبا مكاريوس… ذكراه عزيزة علينا 🤍'],
      theophilus: ['مثلث الرحمات الأنبا ثاؤفيلس… أبوة لا تُنسى 🤍'],
      ilarion: ['نيافة الأنبا إيلاريون، أسقف إيبارشية البحر الأحمر… ربنا يحفظه لينا 🙏'],
      fathers: ['آباء كنيستنا… ربنا يحفظهم ويديم كهنوتهم 🙏'],
      ibrahim: ['أبونا القمص إبراهيم إسراڤيم… ربنا يديم كهنوته 🙏'],
      ishaq: ['أبونا القمص إسحاق نبيه… ربنا يحفظه 🙏'],
      angelos: ['أبونا القس أنجيلوس مراد… ربنا يحفظه 🙏'],
      philopater: ['أبونا القس فيلوباتير روماني… راعي اجتماعنا 🤍 ربنا يحفظه', 'أبونا فيلوباتير… راعي اجتماع الشباب، ربنا يديم خدمته 🙏'],
      years: ['محطات في مسيرة كنيستنا… سنين من نعمة ربنا 🤍'],
      film: ['«حكاية أب»… فيلم يستاهل تتفرج عليه بهدوء 🤍'],
      keep: ['ذاكرة نحفظها للأجيال… وإنت منها 🤍'],
      share: ['عندك صورة قديمة لكنيستنا؟ شاركها… هتفرّح الكل 🤍']
    },
    musicStart: ['مزيكا هادية… هسمع معاك.'],
    musicStop: ['ربنا يفرح قلبك.'],
    hymnStart: ['ترنيمة حلوة… هسمع معاك.'],
    hymnStop: ['ربنا يفرح قلبك.'],
    showStart: ['هتفرج معاك بهدوء.', 'خد وقتك مع الفيلم.'],
    showStop: ['ربنا يبارك كنيستنا.'],
    soundStart: ['بسمع معاك بهدوء.'],
    soundStop: ['ربنا يفرح قلبك.'],
    welcomeStart: ['أهلًا بيك.'],
    sheet: { any: ['خد وقتك.'] },
    guideOpen: ['تعالى نشوف مع بعض.'],
    guideStep: { any: ['خد وقتك.'] },
    tabBack: ['أهلًا بيك تاني.'],
    linkClick: { external: ['هستناك هنا.'] },
    password: ['عيني مقفولة 🙈'],
    night: ['تصبح على خير… ربنا يحرسك.']
  };

  // how long before the same kind of reaction can fire again (ms)
  const GAP = { linkHover: 9000, button: 25000, image: 30000, linkClick: 4000, typing: 30000, password: 60000, scrollFast: 25000, scrollBottom: 60000, scrollTop: 60000,
    tabBack: 20000, copy: 30000, select: 40000, videoStart: 30000, soundOff: 8000, soundOn: 8000, offline: 10000, online: 10000, rotate: 20000, submit: 5000, night: 1e9, musicStart: 0, musicStop: 0, hymnStart: 0, hymnStop: 0, showStart: 0, showStop: 0, introBtn: 2500, introChoice: 1e9, sheet: 2500, person: 4000, welcomeStart: 0, welcomeStop: 0, soundStart: 0, soundStop: 0, intro: 1e9, introEnd: 1e9, guideOpen: 15000, guideStep: 900, guideEnd: 15000, spot: 4500, churchSpot: 7000 };
  // these may cut into a bubble that is still showing
  const URGENT = ['guideStep', 'guideOpen', 'guideEnd', 'introEnd', 'linkClick', 'password', 'submit', 'soundOff', 'soundOn', 'offline', 'online', 'tabBack', 'sheet', 'introBtn', 'introChoice'];

  /* ---------- the church year (Coptic Orthodox dates on the Gregorian calendar) ---------- */
  function easter(y) {                       // Orthodox Easter: Julian computus + 13 days (1900–2099)
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const m = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
    return new Date(y, m - 1, day + 13);
  }
  const DAY = 864e5;
  function season(now = new Date()) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()), y = t.getFullYear();
    const E = easter(y), dE = Math.round((t - E) / DAY);
    const md = (t.getMonth() + 1) * 100 + t.getDate();
    if (dE >= -6 && dE <= -1) return 'holyWeek';
    if (dE === -7) return 'palm';
    if (dE >= -55 && dE <= -8) return 'lent';
    if (dE >= 0 && dE <= 6) return 'easter';
    if (dE === 49) return 'pentecost';
    if (md === 107 || md === 108) return 'christmas';
    if (md === 119) return 'theophany';
    if (md >= 1125 || md <= 106) return 'nativityFast';
    if (dE >= 50 && md < 712) return 'apostlesFast';
    if (md === 712) return 'apostles';
    if (md >= 807 && md <= 821) return 'virginFast';
    if (md === 822) return 'assumption';
    if (md === 911) return 'nayrouz';
    if (md === 927) return 'cross';
    return null;
  }
  const SEASON = {
    nativityFast: { text: ['صيام الميلاد بدأ 🎄 العد التنازلي للعيد شغال!', 'صيام الميلاد! أنا كمان صايم… عن الشحن الزيادة 🔋😅'] },
    christmas: { text: ['عيد ميلاد مجيد! 🎄✨ كل سنة وإنت طيب', 'المسيح وُلد… هلليلويا! 🎄'] },
    theophany: { text: ['عيد الغطاس! كل سنة وإنت طيب 💧 القلقاس جاهز؟ 😄'] },
    lent: { text: ['الصوم الكبير… ربنا يقويك 💛', 'صوم مقبول! أنا معاك في الرحلة دي 🙏'] },
    palm: { text: ['أحد الشعانين! أوصنا 🌿 عملت الصليب الخوص؟'] },
    holyWeek: { text: ['أسبوع الآلام… أنا هنا بهدوء لو احتجتني.'] },
    easter: { text: ['المسيح قام! بالحقيقة قام ✨🎉', 'خريستوس آنستي! كل سنة وإنت طيب 🎉'] },
    pentecost: { text: ['عيد العنصرة! كل سنة وإنت طيب 🔥'] },
    apostlesFast: { text: ['صوم الرسل… صوم مقبول 💛'] },
    apostles: { text: ['عيد الرسل! كل سنة وإنت طيب ✨'] },
    virginFast: { text: ['صوم العدرا! صوم مقبول 💙'] },
    assumption: { text: ['عيد العدرا! كل سنة وإنت طيب 💙'] },
    nayrouz: { text: ['عيد النيروز! سنة قبطية جديدة سعيدة 🌴'] },
    cross: { text: ['عيد الصليب! كل سنة وإنت طيب ✝️'] }
  };
  // the one who built him is named once a visit at most, and not again (owner 2027-01-01)
  const MAKER = /مينا(?!ء)/;
  let told = false;
  try { told = sessionStorage.getItem('ordis-maker') === '1'; } catch { /* this page only */ }
  const pick = a => {
    const rest = told ? a.filter(t => !MAKER.test(String(t))) : a;
    const t = (rest.length ? rest : a)[Math.floor(Math.random() * (rest.length || a.length))];
    if (typeof t === 'string' && MAKER.test(t)) { told = true; try { sessionStorage.setItem('ordis-maker', '1'); } catch { /* this page only */ } }
    return t;
  };
  function seasonLine() { const k = season(); return k && SEASON[k] ? { key: k, text: pick(SEASON[k].text) } : null; }
  const calmNow = () => season() === 'holyWeek';      // Holy Week: calm on every page

  /* the line for an event, honoring the page and the mood */
  // which part of the site a guide step talks about, from its title
  const STEP = [[/الرئيسية/, 'home'], [/الاجتماع|اجتماع/, 'meeting'], [/الفعاليات|رحل/, 'events'], [/المسابق/, 'comps'], [/نق(ط|اط)/, 'points'],
    [/خبز/, 'bread'], [/حساب/, 'account'], [/صوتك/, 'voice'], [/كنيست/, 'church'], [/إشعار|تنبيه|الجرس/, 'notify'], [/الصوت/, 'sound'], [/اقتراح/, 'suggest']];
  const stepKind = text => { for (const [re, k] of STEP) if (re.test(text || '')) return k; return 'any'; };

  function line(kind, sub, page, mood) {
    if (mood === 'calm') {
      const c = CALM[kind];
      if (!c) return null;
      if (Array.isArray(c)) return pick(c);
      return c[sub] ? pick(c[sub]) : c.any ? pick(c.any) : null;
    }
    const own = PAGES[page] && PAGES[page].on && PAGES[page].on[kind];
    if (own && own.length && Math.random() < .7) return pick(own);
    const e = EVENTS[kind];
    if (!e) return null;
    const list = (sub && e[sub]) || e.any;
    return list && list.length ? pick(list) : null;
  }

  // he gets ignored: three calls, each funnier, then he gives up nicely
  const IGNORED = ['بس بس… أنا هنا! 👋', 'مش ناوي تدوس عليا؟ هتعبرني زي ما بتعبر الموقع ولا إيه؟ 😒', 'ماشي… أنا زعلت. لأ بهزر، أنا هنا لو احتجتني 😅'];
  // a new visitor at the opening: who he is, the launch film's promise, then a nudge to the logo
  const INTRO = [
    ['أهلًا بيك! شكلك جديد هنا 👀 أنا أورديس… وهكون معاك طول الرحلة 🚀', 'نوّرت! أنا أورديس، رفيقك في الموقع… من أول ثانية لآخر صفحة 🤖', 'أول مرة هنا؟ أهلًا بيك! أنا أورديس وهفضل جنبك طول الرحلة 💛'],
    ['مش قولتلك في الإعلان هتلاقيني هنا؟ أهو أنا 😎', 'أنا في الموقع أهو… زي ما قولتلك في الإعلان 😎', 'أيوه، أنا اللي في الإعلان! وعدتك ووفيت 😏'],
    ['دوس على اللوجو… يلا نبدأ الرحلة 👆', 'اللوجو مستنيك… دوسة واحدة وندخل 👆', 'متخافش… دوس على اللوجو وأنا معاك 😄']
  ];
  const BACK = ['رجعتلك! 😁', 'أنا هنا لو احتجت حاجة تانية'];

  /* page key from a site path: '/points/' → 'points' */
  function keyFor(pathname) {
    const p = (pathname || '/').replace(/^\/+/, '');
    if (!p || p === 'index.html') return 'home';
    if (/^(privacy|terms)\b/.test(p)) return 'legal';
    if (/^competition\/[^/]+/.test(p)) return 'competition-live';    // inside a competition: quiet
    if (/^competition\b/.test(p)) return 'competitions';
    if (/^404/.test(p)) return 'lost';
    const first = p.split('/')[0];
    if (PAGES[first]) return first;
    // anything else is a service page (page/main.js) or the 404 page that GitHub serves at a missing address
    const has = re => typeof document !== 'undefined' && [...document.scripts].some(x => re.test(x.src));
    if (has(/not-found\.js/)) return 'lost';
    if (first === 'services' || first === 'pages' || has(/\/page\/main\.js/)) return 'service';
    return 'home';
  }

  // what he says while being played with (short shouts first, GPT's longer jokes merged in below)
  const PLAY = {
    grab: ['إيه ده!', 'واخدني فين؟', 'براحة عليا!', 'يا ساتر!'],
    whee: ['وييييي!'],
    bump: ['آي!', 'أوبا!', 'بالراحة!'],
    dizzy: ['الدنيا بتلف…', 'يا مينا زكريا… تعالى شوف عملوا فيا إيه 😵‍💫'],
    show: ['هيييه! 🎉'],
    enough: ['خلاص يا عم كفاية 😅', 'كان يوم أسود يوم ما عملني مينا زكريا 😤', 'هشتكيك لمينا زكريا… هو اللي برمجني 😤', 'مينا زكريا مبرمجنيش على كده والله 😩'],
    tap: ['هاه؟ أنا صاحي! 😄', 'بتزغزغني كده 😆', 'أيوه، أنا هنا جنبك 👋', 'دوسة حلوة… كمان؟ 😁', 'أنا أورديس، رفيقك في الموقع 🤖', 'إيه؟ كنت بفكر في حاجة مهمة… نسيتها 😅']
  };

  /* merge the GPT lines (ordis-lines-gpt.js) into ours: arrays are added, never replaced */
  let ignoredSets = [IGNORED.slice()];
  ignoredSets.push(['بس بس… أنا هنا! 👋', 'هو أنا شفاف؟ ولا إيه؟ 👀', 'ماشي… هفتكرلك إنك مطنشني 😒']);
  const G = window.OrdisLinesGPT;
  if (G) {
    const add = (to, from) => { for (const t of from || []) if (!to.includes(t)) to.push(t); };
    for (const [k, p] of Object.entries(G.pages || {})) {
      const o = PAGES[k] || (PAGES[k] = { greet: [], idle: [] });
      add(o.greet || (o.greet = []), p.greet); add(o.idle || (o.idle = []), p.idle);
    }
    for (const [k, v] of Object.entries(G.events || {})) {
      const o = EVENTS[k] || (EVENTS[k] = {});
      if (Array.isArray(v)) add(o.any || (o.any = []), v);
      else for (const [s, a] of Object.entries(v)) add(o[s] || (o[s] = []), a);
    }
    for (const [k, a] of Object.entries(G.play || {})) add(PLAY[k] || (PLAY[k] = []), a);
    for (const [k, a] of Object.entries(G.season || {})) add((SEASON[k] || (SEASON[k] = { text: [] })).text, a);
    ignoredSets = ignoredSets.concat((G.ignored || []).filter(s => Array.isArray(s) && s.length === 3));
  }
  /* the parts of the page (lines-spots.js) and the day's fresh lines from his brain (chat.js → addFresh) */
  const addTo = (to, from) => { for (const t of from || []) if (typeof t === 'string' && t && !to.includes(t)) to.push(t); };
  function addFresh(F) {
    if (!F) return;
    // the server's day lines come flat ({ hero: [], idle: [], tap: [] }): the parts are spots
    if (!F.spot && !F.person) { const { idle, tap, pages, ...spot } = F; F = { spot, idle, tap, pages }; }
    const spot = EVENTS.spot || (EVENTS.spot = {});
    for (const [k, a] of Object.entries(F.spot || {})) addTo(spot[k] || (spot[k] = []), a);
    const person = EVENTS.person || (EVENTS.person = {});
    for (const [k, a] of Object.entries(F.person || {})) addTo(person[k] || (person[k] = []), a);
    addTo(PLAY.tap, F.tap);
    // idle quips: every fun page gets the general ones; greet/idle for one page when given
    for (const [k, p] of Object.entries(PAGES)) if (p.mood !== 'calm' && !p.noNag && p.idle) addTo(p.idle, F.idle);
    for (const [k, p] of Object.entries(F.pages || {})) if (PAGES[k] && PAGES[k].mood !== 'calm' && !PAGES[k].noNag) { addTo(PAGES[k].greet, p.greet); addTo(PAGES[k].idle, p.idle); }
  }
  addFresh(window.OrdisSpots);
  // one set of three ignored-calls per visit
  IGNORED.splice(0, IGNORED.length, ...pick(ignoredSets));
  // the visitor's first name (chat.js, signed in): about half his play lines use it
  let who = '';
  const setWho = n => { who = String(n || '').trim().split(/\s+/)[0].replace(/[{}<>]/g, '').slice(0, 20); };
  const NAMED = (window.OrdisSpots && window.OrdisSpots.named) || {};
  const named = kind => who && NAMED[kind] && NAMED[kind].length ? pick(NAMED[kind]).replace(/\{first\}/g, who) : null;
  // when upset he blames Mena now and then (lines-spots.js mena)
  const MENA = (window.OrdisSpots && window.OrdisSpots.mena) || [];
  PLAY.grumble = ((window.OrdisSpots && window.OrdisSpots.grumble) || []).slice();
  const play = kind => {
    if (who && NAMED[kind] && Math.random() < .5) return named(kind);
    if (!told && MENA.length && (kind === 'enough' || kind === 'grumble' || kind === 'dizzy') && Math.random() < .25) return pick(MENA);
    return PLAY[kind] && PLAY[kind].length ? pick(PLAY[kind]) : null;
  };

  window.OrdisLines = { PAGES, EVENTS, CALM, GAP, URGENT, IGNORED, BACK, INTRO, PLAY, play, keyFor, line, stepKind, season, seasonLine, calmNow, easter, addFresh, setWho, named };
})();
