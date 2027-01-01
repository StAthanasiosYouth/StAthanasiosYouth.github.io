/*
 * ORDIS 04B — the chat (docs/ordis/04B-PLAN.md; the panel grew from the approved preview, 04-preview/ordis-chat-mock).
 *
 * Asks the Worker whether his brain is on (GET /v1/ordis/state). Off: nothing here changes Stage 04A. On (for
 * everyone, or for the owner's preview link ?ordis-ai=<code>): a tap on Ordis opens the chat.
 *   - The conversation lives on this device (localStorage); the server keeps each message for a while, for safety
 *     (worker/src/ordis/talk.js), and the notices below say so. Closing the chat keeps it;
 *     after 7 hours in a row closed (or away from the site) it is gone. The person may wipe it any time (🗑).
 *   - Each message carries the last 20 turns and a short line of what was said before them, so he remembers
 *     the talk as far as he can.
 *   - Signed in: GET /v1/ordis/hello → the first name and «is today the birthday». The server also tells the brain
 *     the person's points, coming bookings and results (never personal data), so he can answer about them.
 *   - A reply may carry cards (today's verse, points, a booking, the meeting) and page buttons; a card for
 *     something on this very page scrolls to it instead of leaving.
 *   - The day's free share spent: «دماغي سخنت النهارده… تعالالي بكرة»; nothing else stops.
 * Text from people and from the brain is always put in as text, never as markup.
 */
(function () {
  'use strict';
  var widget = window.ordis;
  if (!widget || !widget.enableChat || window.OrdisChat) return;

  var API = 'https://athanasios-api.menazak-lab.workers.dev';
  var LOCAL = ['localhost', '127.0.0.1'];
  try {
    if (LOCAL.indexOf(location.hostname) >= 0) {
      var o = new URLSearchParams(location.search).get('api') || localStorage.getItem('athanasios.book.api') || '';
      if (/^https?:\/\/[\w.:-]+$/.test(o)) API = o.replace(/\/+$/, '');
    }
  } catch (e) { /* the default */ }

  // the owner's preview link: ?ordis-ai=<code> is kept on this device
  var PREVIEW_KEY = 'ordis-ai-preview';
  try {
    var code = new URLSearchParams(location.search).get('ordis-ai');
    if (code === 'off') localStorage.removeItem(PREVIEW_KEY);
    else if (code && /^op-[\w-]{8,60}$/.test(code)) localStorage.setItem(PREVIEW_KEY, code);
  } catch (e) { /* private mode */ }

  function token() {
    var stores = [];
    try { stores = [sessionStorage, localStorage]; } catch (e) { return ''; }
    for (var i = 0; i < stores.length; i++) {
      try {
        var v = JSON.parse(stores[i].getItem('athanasios.account.v1') || 'null');
        if (v && typeof v.token === 'string' && /^as1\./.test(v.token)) return v.token;
      } catch (e) { /* next */ }
    }
    return '';
  }
  function headers(json) {
    var h = {};
    if (json) h['content-type'] = 'application/json';
    try { var p = localStorage.getItem(PREVIEW_KEY); if (p) h['x-ordis-preview'] = p; } catch (e) { /* none */ }
    var t = token();
    if (t) h.authorization = 'Bearer ' + t;
    return h;
  }
  function call(method, path, body) {
    return fetch(API + path, { method: method, headers: headers(!!body), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, data: d }; }); });
  }

  var me = { firstName: '', birthday: false };
  var FACE = window.OrdisFace;
  var APP_Q = 'إزاي أحمّل التطبيق؟';
  var SITE_Q = 'إزاي أحط الموقع على الشاشة؟';
  // two different things (owner 2027-01-01): the Android app (an APK, /app/), and the site itself put on the screen
  var APP_CARD = { kind: 'app', title: 'تطبيق الأندرويد', sub: 'ملف APK، لموبايلات أندرويد' };
  var SITE_CARD = { kind: 'site', title: 'الموقع على شاشتك', sub: 'أيقونة تفتحه زي أي تطبيق، من غير ملفات' };
  var DEVICE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop';
  var CHIPS = [APP_Q, SITE_Q, 'آية النهارده إيه؟', 'معايا كام نقطة؟', 'الاجتماع الجاي إمتى؟', 'عندي حجز؟', 'إنت مين يا أورديس؟'];
  var NOTES = [
    'أورديس ممكن يغلط 🤖 — المواعيد والحاجات المهمة اتأكد منها مع الخدمة.',
    'متكتبش رقم تليفونك أو الباسورد أو أي بيانات شخصية هنا 🔒',
    'المحادثة بتتمسح من على جهازك بس، بعد 7 ساعات من قفلها 🕖',
    'أسئلة الإيمان والعقيدة مكانها أبونا وأمين الخدمة 🙏'
  ];

  /* ---------- the conversation on this device ---------- */
  var STORE = 'ordis-chat-v2';
  var KEEP_MS = 7 * 3600 * 1000;
  var SEND_TURNS = 20;
  var state = { turns: [], closedAt: 0 };
  try {
    sessionStorage.removeItem('ordis-chat');            // the older, tab-only store
    var kept = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (kept && Array.isArray(kept.turns)) {
      if (kept.closedAt && Date.now() - kept.closedAt > KEEP_MS) localStorage.removeItem(STORE);
      else state = { turns: kept.turns.slice(-60), closedAt: kept.closedAt || 0, id: kept.id || '', mine: !!kept.mine };
    }
  } catch (e) { /* a fresh talk */ }
  var turns = state.turns;
  /* this talk's random number: it keeps a visitor's messages together, and goes when the talk is wiped */
  if (!state.id) state.id = newId();
  /* signed in, the talk is the account's (the server moves what was said before to it). Signed out after that, a new
     number: what a visitor says next on this device is not that account's, and is not given to whoever signs in next */
  function whose() { var now = !!token(); if (state.mine && !now) state.id = newId(); state.mine = now; }
  whose();
  function newId() { return (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 't' + Date.now() + Math.random().toString(36).slice(2)).slice(0, 36); }
  function keep() {
    try { localStorage.setItem(STORE, JSON.stringify({ turns: turns.slice(-60), closedAt: state.closedAt, id: state.id, mine: !!state.mine })); } catch (e) { /* fine */ }
  }
  /* what was said before the turns that go with a message: the person's lines, newest last, short */
  function earlier() {
    var old = turns.slice(0, Math.max(0, turns.length - SEND_TURNS)).filter(function (x) { return x.role === 'user'; });
    return old.map(function (x) { return x.text.slice(0, 80); }).join(' · ').slice(-900);
  }
  function breadSeed() { try { return localStorage.getItem('bread.seed') || ''; } catch (e) { return ''; } }

  var chat, log, faceBox, status, input, sendBtn, wipeBtn, noteBox, newPill, busy = false, typing = null, noteT = 0, noteI = 0;
  var SND = function (name) { try { if (window.OrdisSound) OrdisSound.play(name); } catch (e) { /* quiet */ } };
  var STILL = function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function sparkAt(node, n) {
    if (!window.OrdisFX || STILL() || !node) return;
    var b = node.getBoundingClientRect();
    try { OrdisFX.sparks(b.left + b.width / 2, b.top + b.height / 2, n || 10, { speed: 2.4 }); } catch (e) { /* fine */ }
  }

  var faceName = 'welcome', showing = 0;
  function setFace(name) { faceName = name; if (FACE && faceBox && !showing) faceBox.innerHTML = FACE.faceSVG(name); }

  /* ---------- his screen plays along: numbers race up, a big ؟ while he thinks, a heart, HAHA ---------- */
  var DIG = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
  function numberIn(text) {
    var m = /\d[\d,]*/.exec(String(text).replace(/[٠-٩]/g, function (d) { return DIG[d]; }));
    if (!m) return null;
    var n = Number(m[0].replace(/,/g, ''));
    return isFinite(n) && n > 0 ? Math.min(n, 99999999) : null;
  }
  function screen(markup, ms) {
    if (!faceBox) return;
    clearTimeout(showing);
    faceBox.innerHTML = '<svg viewBox="0 0 72 40" class="ochat-led" aria-hidden="true">' + markup + '</svg>';
    showing = setTimeout(function () { showing = 0; faceBox.classList.remove('ochat-face--burst'); if (FACE) faceBox.innerHTML = FACE.faceSVG(faceName); }, ms || 1400);
  }
  function burst() {
    faceBox.classList.remove('ochat-face--burst');
    void faceBox.offsetWidth;
    faceBox.classList.add('ochat-face--burst');
    SND('burst');
    sparkAt(faceBox, 16);
  }
  function ledText(t, size) {
    return '<text x="36" y="21" text-anchor="middle" dominant-baseline="central" font-size="' + (size || 22) + '" class="ochat-led__t">' + t + '</text>';
  }
  function countUp(n) {
    if (STILL()) { screen(ledText(n.toLocaleString('en'), n > 9999 ? 13 : 20), 1600); return; }
    var t0 = performance.now(), dur = Math.min(1400, 600 + String(n).length * 120), ticks = 0;
    clearTimeout(showing); showing = 1;
    faceBox.classList.add('ochat-face--count');
    (function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      var v = Math.round(n * (1 - Math.pow(1 - p, 3)));
      var txt = v.toLocaleString('en');
      faceBox.innerHTML = '<svg viewBox="0 0 72 40" class="ochat-led" aria-hidden="true">' + ledText(txt, txt.length > 6 ? 12 : txt.length > 4 ? 15 : 22) + '</svg>';
      if (ticks++ % 3 === 0 && p < 1) SND('tick');
      if (p < 1) requestAnimationFrame(frame);
      else { faceBox.classList.remove('ochat-face--count'); burst(); screen(ledText(txt, txt.length > 6 ? 12 : txt.length > 4 ? 15 : 22), 1500); }
    })(t0);
  }
  function screenFor(text) {
    var n = numberIn(text);
    if (n !== null) { countUp(n); return true; }
    if (/حب|بحبك|❤|💙|♥/.test(text)) { screen('<path class="ochat-led__heart" d="M36 34 C 14 20 18 6 28 8 C 32 9 35 12 36 15 C 37 12 40 9 44 8 C 54 6 58 20 36 34 Z"/>', 1600); burst(); return true; }
    if (/ههه|😂|🤣|lol/i.test(text)) { screen(ledText('HAHA', 18), 1300); burst(); return true; }
    return false;
  }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  /* follow the talk unless the person scrolled up to read; then a «new message» pill */
  function nearEnd() { return log.scrollHeight - log.scrollTop - log.clientHeight < 80; }
  function down(force) {
    if (force || nearEnd()) { log.scrollTop = log.scrollHeight; if (newPill) newPill.classList.remove('show'); }
    else if (newPill) newPill.classList.add('show');
  }

  /* a page button: this site's paths only; a card for something on this page scrolls to it */
  function goTo(href, spot, label) {
    var a = el('a', 'ochat-go', label);
    a.href = href;
    a.addEventListener('click', function (e) {
      var here = location.pathname === href.split('#')[0];
      var target = here && spot ? document.querySelector('[data-area="' + spot + '"]') : null;
      if (here && !target && href.indexOf('#') > 0) close();   // a section of this page (the account's): out of its way
      if (!target) return;
      e.preventDefault();
      close();
      setTimeout(function () {
        target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        target.classList.add('ochat-spot');
        setTimeout(function () { target.classList.remove('ochat-spot'); }, 2200);
      }, 250);
    });
    return a;
  }

  var ICON = { bread: '📖', points: '⭐', booking: '🎟️', meeting: '⛪', scanner: '📷', pass: '🔳', app: '📲', site: '🏠', people: '💬', spam: '📬' };
  /* the full poster over everything: fits the screen, a tap on it zooms to its real size, a tap beside it,
     the close button or Esc closes it (the same as the site's own viewer in sheet.js) */
  function viewer(src, c) {
    var old = document.querySelector('dialog.ochat-viewer'); if (old) old.remove();
    var img = document.createElement('img');
    img.className = 'ochat-viewer__img'; img.src = src; img.alt = c.title || ''; img.decoding = 'async';
    if (c.w && c.h) { img.width = c.w; img.height = c.h; }
    var sc = el('div', 'ochat-viewer__scroll');
    sc.setAttribute('role', 'button'); sc.tabIndex = 0; sc.setAttribute('aria-label', 'تكبير وتصغير الصورة');
    sc.appendChild(img);
    var x = el('button', 'ochat-viewer__close', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'قفل الصورة');
    var d = document.createElement('dialog');
    d.className = 'ochat-viewer' + (c.w && c.h && c.w / c.h < 0.5 ? ' ochat-viewer--tall' : '');
    d.setAttribute('aria-label', c.title || 'الصورة');
    d.appendChild(sc); d.appendChild(x);
    // he and the chat live in the top layer too: out of sight while the poster is open, back when it closes
    function shut() { if (d.open) d.close(); d.remove(); document.documentElement.classList.remove('ochat-viewing'); }
    function zoom() {
      var z = !sc.classList.contains('is-zoomed');
      var fx = sc.scrollWidth ? (sc.scrollLeft + sc.clientWidth / 2) / sc.scrollWidth : 0.5, fy = sc.scrollHeight ? (sc.scrollTop + sc.clientHeight / 2) / sc.scrollHeight : 0.5;
      sc.classList.toggle('is-zoomed', z);
      sc.scrollLeft = fx * sc.scrollWidth - sc.clientWidth / 2; sc.scrollTop = fy * sc.scrollHeight - sc.clientHeight / 2;
    }
    sc.addEventListener('click', function (e) { if (e.target === img) zoom(); else shut(); });
    sc.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(); } });
    x.addEventListener('click', shut);
    d.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    document.documentElement.classList.add('ochat-viewing');
    document.body.appendChild(d);
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    x.focus({ preventScroll: true });
    SND('open');
  }

  /* the Android app: its page, with everything about it and its download (nav.js opens it with the entrance) */
  function appCard() {
    var d = el('div', 'ochat-card ochat-card--app');
    d.appendChild(cardTop(APP_CARD, ICON.app));
    var body = el('div', 'ochat-app');
    body.appendChild(goTo('/app/', '', DEVICE === 'android' ? 'حمّل التطبيق ←' : 'شوف صفحته ←'));
    d.appendChild(body);
    return d;
  }
  function cardTop(c, icon) {
    var top = el('div', 'ochat-card__top');
    top.appendChild(el('span', 'ochat-card__icon', icon));
    var head = el('div');
    head.appendChild(el('b', null, c.title));
    head.appendChild(el('small', null, c.sub));
    top.appendChild(head);
    return top;
  }

  /* «إزاي أحط الموقع على الشاشة؟»: the site itself as an app (assets/js/install.js). The browser's install dialog when it is ready
     (the home page only: the app's manifest covers it alone); else how to install it on this device */
  var onHome = function () { return /^\/(index\.html)?$/.test(location.pathname); };
  var mod = function (file) { return import('/assets/js/' + file); };
  /* Chrome's install event comes some 3 s after the page opens, and never in a private window: a short wait for it
     (short enough for the tap to still count as the person's own) */
  function dialogReady(app) {
    if (app.canPrompt()) return Promise.resolve(true);
    return new Promise(function (done) {
      var stop = app.onInstallChange(function () { if (app.canPrompt()) end(true); });
      var t = setTimeout(function () { end(false); }, 2500);
      function end(yes) { clearTimeout(t); stop(); done(yes); }
    });
  }
  function copyLink() {
    var b = el('button', 'ochat-go', 'انسخ لينك الموقع'); b.type = 'button';
    b.addEventListener('click', function () {
      var url = location.origin + '/?app=site';                 // opens on this card itself, never the bare home
      Promise.resolve().then(function () { return navigator.clipboard.writeText(url); })
        .then(function () { b.textContent = 'اتنسخ ✓'; }, function () { b.textContent = url; });
    });
    return b;
  }
  function siteCard() {
    var d = el('div', 'ochat-card ochat-card--app');
    d.appendChild(cardTop(SITE_CARD, ICON.site));
    var body = el('div', 'ochat-app');
    body.setAttribute('aria-live', 'polite');
    d.appendChild(body);
    function fill() { var stick = nearEnd(); body.textContent = ''; for (var i = 0; i < arguments.length; i++) body.appendChild(arguments[i]); down(stick); }
    function steps(list) { var o = el('ol', 'ochat-steps'); list.forEach(function (x) { o.appendChild(el('li', null, x)); }); return o; }
    Promise.all([mod('install.js'), mod('push-env.js')]).then(function (m) {
      var app = m[0], env = m[1], off = null, asked = false, turn = 0, asking = false, told = false;
      /* no install dialog here: the steps, and the site's link to open where it can be installed */
      function how(on, inapp) {
        if (inapp) return fill(el('p', null, 'إنت فاتح الموقع من جوه تطبيق تاني. افتحه في ' + (on === 'ios' ? 'Safari' : 'Chrome') + '، وبعدها دوس على السؤال ده تاني.'), copyLink());
        if (on === 'ios') return fill(steps(['افتح الموقع في Safari.', 'دوس زرار المشاركة (المربع اللي طالع منه سهم).', 'اختار «إضافة إلى الشاشة الرئيسية» ← «إضافة».']));
        // Chrome never says which: it offers no install in a private window, nor for an app already on the device
        fill(el('p', null, 'المتصفح مش عارض التثبيت هنا، وده غالبًا لسبب من دول:'),
          steps(['الموقع متثبت عندك أصلًا: ' + (on === 'android' ? 'دوّر على أيقونة «أسرة البابا أثناسيوس» وسط تطبيقات موبايلك.' : 'اكتب «أسرة البابا» في بحث جهازك وافتحه.'),
            'إنت في نافذة متخفية (Incognito)، والتاب الجديدة فيها متخفية برضه: ' + (on === 'android' ? 'افتح Chrome العادي' : 'افتح نافذة عادية (Ctrl+N)') + ' والصق فيها اللينك ده، وهيفتحلك على نفس الزرار.',
            'متصفحك مش بيثبّت تطبيقات: افتح اللينك في Chrome' + (on === 'android' ? '.' : ' أو Edge.')]), copyLink());
      }
      function paint() {
        if (asked && !d.isConnected) { if (off) off(); return; }      // the talk was wiped
        asked = true;
        if (asking) return;                                          // the browser's own dialog is open: its answer draws
        var mine = ++turn;
        app.installState().then(function (state) {
          if (mine !== turn || asking) return;                       // an older look at it
          if (state === 'running') return fill(el('p', null, 'الموقع على شاشتك، وإنت فاتحه منها دلوقتي ✓'));
          if (state === 'installed') return fill(el('p', null, 'الموقع على جهازك أصلًا ✓ افتحه من أيقونته «أسرة البابا أثناسيوس - سفاجا».'));
          if (told && state !== 'prompt') return;                    // the steps are open: they stay
          told = false;
          var on = env.platformOf(), inapp = env.pushSupport() === 'inapp';
          if (state !== 'prompt' && !inapp && on !== 'ios' && !onHome()) { var a = el('a', 'ochat-go', 'حط الموقع على الشاشة ←'); a.href = '/?app=site'; return fill(a); }
          // always a button (owner 2026-12-29): the browser's dialog when it has one, else the way for this device
          var b = el('button', 'ochat-go', 'حط الموقع على الشاشة'); b.type = 'button';
          b.addEventListener('click', function () {
            b.disabled = asking = true;
            (inapp || on === 'ios' ? Promise.resolve(false) : dialogReady(app)).then(function (ready) {
              if (!ready) { asking = false; turn++; told = true; return how(on, inapp); }
              return app.promptInstall().then(function (yes) { asking = false; turn++; if (yes) { fill(el('p', null, 'اتثبت ✓ هتلاقيه على شاشة جهازك.')); burst(); } else paint(); });
            });
          });
          fill(b);
        });
      }
      off = app.onInstallChange(paint);
      paint();
    }).catch(function () { fill(el('p', null, 'مش قادر أفتحه دلوقتي. جرّب تاني كمان شوية.')); });
    return d;
  }
  /* answered here, with no brain: it never costs the day's free share, and never mixes the two up */
  var SAY = {
    android: 'تطبيقنا جاهز لموبايلك 📲 دوس على الزرار، وصفحته فيها شكله وتحميله خطوة خطوة.',
    desktop: 'التطبيق لموبايلات أندرويد 📲 شوف صفحته من هنا، وافتحها من موبايلك علشان تحمّله.',
    ios: 'التطبيق لسه مش متاح للآيفون دلوقتي، هو للأندرويد بس 😅 بس تقدر تحط الموقع نفسه على شاشتك، ويفتح زي أي تطبيق:',
    friend: 'التطبيق لسه مش متاح للآيفون دلوقتي، هو للأندرويد بس 😅 اللي معاه آيفون يستعمل الموقع بداله: يفتحه في Safari، يدوس زرار المشاركة، ويختار «إضافة إلى الشاشة الرئيسية».',
    site: 'هنحط الموقع نفسه على شاشتك، أيقونة بتفتحه على طول 🏠'
  };
  function here(said, what) {
    if (busy) return;
    var key = what === 'app' ? DEVICE : what === 'iphone' ? (DEVICE === 'ios' ? 'ios' : 'friend') : 'site';
    var cards = key === 'friend' ? [] : [key === 'site' || key === 'ios' ? SITE_CARD : APP_CARD];
    userLine(said);
    turns.push({ role: 'user', text: said });
    ordisLine(SAY[key], cards);
    turns.push({ role: 'ordis', text: SAY[key], cards: cards });
    keep();
    setFace(key === 'ios' || key === 'friend' ? 'shy' : 'excited');
  }
  function askApp() { here(APP_Q, 'app'); }
  function askSite() { here(SITE_Q, 'site'); }
  /* typed in plain words: 'app' (the Android app), 'site' (the site on the screen), 'iphone', or '' (the brain's) */
  function wants(text) {
    var t = String(text || '').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ');
    if (t.length > 70 || /مش (شغال|راضي|بيفتح|بينزل|بيشتغل)|مشكل|بيقفل|امسح|احذف|اشيل|امان|فيروس|خطر|تحديث|حجم|مميز|فرق|ليه/.test(t)) return '';
    var app = /التطبيق|تطبيق (الاسره|الاندرويد|الموقع|الكنيسه|بتاع|لل?اندرويد|اندرويد|لل?ايفون|ايفون)|الابلي?كيشن|(^|[^a-z])apk([^a-z]|$)|اي بي كي/.test(t);
    var get = /حمل|نزل|تنزيل|تحميل|ثبت|تثبيت|سطب|لينك|رابط|فين|عايز|عاوز|محتاج|هات|ابعت|متاح|موجود|ينفع|في تطبيق|فيه تطبيق/.test(t);
    var screen = /شاش|(^| )(من )?(بره|برا)( |$|[؟?.!])|ايقون|اختصار/.test(t);
    if (app && /ايفون|iphone|ios|ابل ستور|app ?store/.test(t)) return get || /[؟?]/.test(t) ? 'iphone' : '';
    if (/الموقع/.test(t) && !app && ((screen && /حط|ضيف|ثبت|خلي|عمل|يبقي|يكون|نزل|حمل/.test(t)) || /(حمل|نزل|ثبت|سطب)\S* الموقع/.test(t))) return 'site';
    return app && get && !screen ? 'app' : '';
  }

  function card(c) {
    if (c.kind === 'site' || (c.kind === 'app' && DEVICE === 'ios')) return siteCard();
    if (c.kind === 'app') return appCard();
    // a picture from the site itself (the Worker sends only its own media paths; the pages allow 'self' images only)
    if (c.kind === 'photo' && /^\/media\/[\w\-/.]+\.(webp|jpe?g|png)$/i.test(String(c.thumb || ''))) {
      var ph = el('div', 'ochat-card ochat-card--photo');
      var im = document.createElement('img');
      im.src = c.thumb; im.alt = c.title || ''; im.loading = 'lazy'; im.decoding = 'async';
      if (c.w && c.h) { im.width = c.w; im.height = c.h; }
      im.addEventListener('error', function () { ph.remove(); });
      var full = /^\/media\/[\w\-/.]+$/.test(String(c.src || '')) ? c.src : c.thumb;
      // a tap opens its corner: the meeting's window for the topic poster (/#meeting), an event's or a page's own page
      var corner = /^\/[\w\-/.#]*$/.test(String(c.open || '')) ? c.open : (c.href && /^\/[\w\-/.#]*$/.test(c.href) ? c.href : '');
      var open;
      if (!corner) {
        // a poster: opens full size over the page, like the meeting's poster (owner 2026-12-12), never a new tab
        open = document.createElement('button');
        open.type = 'button';
        open.className = 'ochat-photo ochat-photo--poster';
        open.setAttribute('aria-label', 'افتح البوستر كامل: ' + (c.title || ''));
        open.addEventListener('click', function () { viewer(full, c); });
        open.appendChild(im);
        open.appendChild(el('span', 'ochat-photo__hint', 'البوستر كامل ⤢'));
      } else {
        open = el('a', 'ochat-photo' + (c.poster ? ' ochat-photo--poster' : ''));
        open.href = corner;
        open.addEventListener('click', function (e) {
          var at = corner.split('#'), here = location.pathname === at[0] || (at[0] === '/' && /^\/(index\.html)?$/.test(location.pathname));
          close();
          if (!here || !at[1]) return;                      // another page: the link loads it (its #… opens the window there)
          e.preventDefault();                               // this page: the hash opens the window (router.js)
          if (location.hash === '#' + at[1]) { history.replaceState(history.state, '', location.pathname + location.search); }
          setTimeout(function () { location.hash = at[1]; }, 200);
        });
        open.setAttribute('aria-label', 'افتح: ' + (c.title || ''));
        open.appendChild(im);
        if (c.poster) open.appendChild(el('span', 'ochat-photo__hint', 'افتح التفاصيل ⤢'));
      }
      ph.appendChild(open);
      if (c.title) ph.appendChild(el('b', 'ochat-photo__t', c.title));
      if (c.href && /^\/[\w\-/.#]*$/.test(c.href)) ph.appendChild(goTo(c.href, c.spot, (c.go || 'افتح') + ' ←'));
      return ph;
    }
    var d = el('div', 'ochat-card ochat-card--' + String(c.kind).replace(/\W/g, ''));
    var top = el('div', 'ochat-card__top');
    top.appendChild(el('span', 'ochat-card__icon', ICON[c.kind] || '✨'));
    var head = el('div');
    head.appendChild(el('b', null, c.title || ''));
    if (c.sub) head.appendChild(el('small', null, c.sub));
    top.appendChild(head);
    if (c.big) {
      var big = el('strong', 'ochat-card__big', c.big);
      top.appendChild(big);
      var target = Number(c.big);
      if (isFinite(target) && target > 0 && !STILL()) {
        big.textContent = '0';
        setTimeout(function () {
          var t0 = performance.now();
          (function f(now) { var p = Math.min(1, (now - t0) / 1100); big.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString('en'); if (p < 1) requestAnimationFrame(f); else big.classList.add('ochat-card__big--done'); })(t0);
        }, 350);
      }
    }
    d.appendChild(top);
    var mail = c.kind === 'spam' ? gmailTo(c.href) : null;
    if (mail ? mail.text : c.text) d.appendChild(el('p', null, mail ? mail.text : c.text));
    if (Array.isArray(c.people)) {
      var list = el('ul', 'ochat-people');
      c.people.slice(0, 6).forEach(function (p) {
        var b = p && outTo(p.href, p.way === 'call' ? 'اتصال' : 'واتساب', p.way === 'call' ? 'call' : 'wa');
        if (!b) return;
        b.setAttribute('aria-label', (p.way === 'call' ? 'اتصل بـ' : 'كلّم على واتساب: ') + (p.name || ''));
        var li = el('li'), who = el('div');
        who.appendChild(el('b', null, p.name || ''));
        if (p.role) who.appendChild(el('small', null, p.role));
        li.appendChild(who); li.appendChild(b); list.appendChild(li);
      });
      d.appendChild(list);
    }
    if (mail) mail.links.forEach(function (x) { var b = outTo(x[0], x[1] + ' ←', x[2]); if (b) d.appendChild(b); });
    else if (c.href && /^\/[\w\-/.#]*$/.test(c.href)) d.appendChild(goTo(c.href, c.spot, (c.go || 'افتح') + ' ←'));
    else if (c.href) { var away = outTo(c.href, (c.go || 'افتح') + ' ←', ''); if (away) d.appendChild(away); }
    return d;
  }
  /* Gmail's Spam. A computer: the folder itself. A phone: the Gmail app already on it, never a store; the app has no
     link to a folder, so the card says where to tap. Android without the app goes to Gmail in the browser by itself.
     Inside another app's own browser (Facebook, Instagram) such links fail: the web page is opened there. */
  var GMAIL_APP = 'intent:#Intent;action=android.intent.action.MAIN;package=com.google.android.gm;S.browser_fallback_url=';
  function gmailTo(web) {
    var ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua), inside = /; wv\)|FBAN|FBAV|Instagram/.test(ua);
    var tap = 'في تطبيق Gmail: دوس ☰ فوق، وانزل لحد «الرسائل غير المرغوب فيها» (Spam).';
    if (inside || !(apple || /Android/.test(ua))) return { text: inside ? tap : 'لو لقيت الرسالة هناك، افتحها ودوس «ليست رسالة غير مرغوب فيها».', links: [[web, 'افتح Spam في Gmail', '']] };
    if (apple) return { text: tap, links: [['googlegmail://', 'افتح تطبيق Gmail', ''], [web, 'من المتصفح', 'quiet']] };
    return { text: tap, links: [[GMAIL_APP + encodeURIComponent(web) + ';end', 'افتح تطبيق Gmail', '']] };
  }
  /* out of the site, to three places only: WhatsApp, a phone call, Gmail */
  var OUT = /^(?:https:\/\/(?:wa\.me|api\.whatsapp\.com|mail\.google\.com)\/|tel:\+?\d{8,15}$|googlegmail:\/\/$|intent:#Intent;action=android\.intent\.action\.MAIN;package=com\.google\.android\.gm;S\.browser_fallback_url=https%3A%2F%2Fmail\.google\.com%2F[\w%.\-]*;end$)/;
  function outTo(href, label, kind) {
    if (typeof href !== 'string' || !OUT.test(href)) return null;
    var a = el('a', 'ochat-go' + (kind ? ' ochat-go--' + kind : ''), label);
    a.href = href;
    if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
    a.addEventListener('click', function () { SND('send'); });
    return a;
  }

  /* a line from Ordis: his words as text; ⟦/x/|name⟧ becomes a page button, cards follow */
  function ordisLine(text, cards, quiet) {
    var d = el('div', 'ochat-msg o' + (quiet ? '' : ' ochat-in'));
    var links = [];
    var names = {};
    var clean = String(text).replace(/⟦\s*(\/[\w\-/.#]*)\s*(?:\|\s*([^⟧]{1,60}))?⟧/g, function (_, p, name) {
      if (links.indexOf(p) < 0 && links.length < 2) links.push(p);
      if (name) names[p] = name.trim();
      return '';
    }).replace(/⟦[^⟧]*⟧/g, '');
    var words = clean.replace(/\s{2,}/g, ' ').trim();
    var span = el('span', 'ochat-text');
    d.appendChild(span);
    var extras = [];
    // a card already carries its page's button: the same page is not offered twice
    links = links.filter(function (p) { return !(cards || []).some(function (c) { return c && c.href === p; }); });
    if (links.length) {
      var row = el('div', 'ochat-links');
      links.forEach(function (p) { row.appendChild(goTo(p, '', names[p] ? 'روح لـ«' + names[p] + '» ←' : 'روح للصفحة ←')); });
      extras.push(row);
    }
    (cards || []).slice(0, 2).forEach(function (c) { extras.push(card(c)); });
    log.appendChild(d);
    function finish() {
      var stick = quiet || nearEnd();
      span.textContent = words;
      d.classList.remove('ochat-typing-now');
      extras.forEach(function (x, i) {
        if (!quiet) { x.classList.add('ochat-pop'); x.style.animationDelay = (i * 0.12) + 's'; }
        d.appendChild(x);
      });
      if (!quiet && cards && cards.length) { SND('card'); setTimeout(function () { sparkAt(d.querySelector('.ochat-card'), 12); }, 200); }
      down(stick);
    }
    if (quiet || STILL()) { finish(); return clean; }
    // he types it out, letter by letter, in his own voice
    var chars = Array.from(words);
    var step = Math.max(1, Math.ceil(chars.length / 70));       // at most ~1.4 s whatever the length
    var i = 0;
    d.classList.add('ochat-typing-now');
    try { if (window.OrdisSound) OrdisSound.talk(words); } catch (e) { /* quiet */ }
    (function tick() {
      i = Math.min(chars.length, i + step);
      var follow = nearEnd();
      span.textContent = chars.slice(0, i).join('');
      if (follow) down(true);
      if (i < chars.length) setTimeout(tick, 20); else finish();
    })();
    return clean;
  }
  function userLine(text, quiet) {
    log.appendChild(el('div', 'ochat-msg u' + (quiet ? '' : ' ochat-in'), text));
    down(true);
  }
  function showTyping(on) {
    if (on && !typing) {
      typing = el('div', 'ochat-msg o ochat-typing ochat-in');
      typing.setAttribute('aria-label', 'أورديس بيكتب');
      for (var i = 0; i < 3; i++) typing.appendChild(el('i'));
      log.appendChild(typing);
      down();
    } else if (!on && typing) { typing.remove(); typing = null; }
  }
  var examWarned = false;
  function hello() {
    ordisLine(me.birthday && me.firstName ? 'كل سنة وإنت طيب يا ' + me.firstName + '! 🎂 أورديس والخدمة فاكرينك. قولّي، أقدر أساعدك في إيه؟'
      : me.firstName ? 'أهلًا يا ' + me.firstName + '! 👋 أنا أورديس. اسألني عن نقطك، آية النهارده، الاجتماع، أو تعالى نرغي شوية 😄'
        : 'أهلًا بيك! 👋 أنا أورديس. اسألني عن أي حاجة في الموقع، أو تعالى نرغي شوية 😄');
  }

  /* 🗑: two taps, so a slip never wipes the talk */
  var wipeArmed = 0;
  function wipe() {
    if (!wipeArmed) {
      wipeArmed = setTimeout(function () { wipeArmed = 0; wipeBtn.classList.remove('armed'); wipeBtn.setAttribute('aria-label', 'امسح المحادثة'); status.textContent = 'متصل'; }, 3000);
      wipeBtn.classList.add('armed');
      wipeBtn.setAttribute('aria-label', 'دوس تاني علشان تمسح المحادثة');
      status.textContent = 'دوس تاني علشان تمسح';
      return;
    }
    clearTimeout(wipeArmed); wipeArmed = 0;
    wipeBtn.classList.remove('armed');
    turns.length = 0;
    state.id = newId();
    try { localStorage.removeItem(STORE); } catch (e) { /* fine */ }
    SND('wipe');
    log.classList.add('ochat-wiping');
    setTimeout(function () {
      log.textContent = '';
      log.classList.remove('ochat-wiping');
      status.textContent = 'متصل';
      ordisLine('اتمسحت 🧹 نبدأ من الأول؟ أنا فاضيلك 😄');
      setFace('wink');
    }, 260);
  }

  function rotateNote() {
    noteBox.classList.remove('show');
    setTimeout(function () { noteBox.textContent = NOTES[noteI++ % NOTES.length]; noteBox.classList.add('show'); }, 250);
  }

  function build() {
    chat = el('section', 'ochat');
    chat.dir = 'rtl';
    chat.setAttribute('aria-label', 'كلّم أورديس');
    chat.innerHTML = '<div class="ochat-stars" aria-hidden="true"></div><div class="ochat-scan" aria-hidden="true"></div><div class="ochat-glow" aria-hidden="true"></div>' +
      '<header><div class="ochat-face" aria-hidden="true"></div><div class="ochat-who"><b>أورديس</b><small class="ochat-status">متصل</small></div>' +
      '<button type="button" class="ochat-wipe" aria-label="امسح المحادثة" title="امسح المحادثة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="ochat-x" aria-label="اقفل" title="اقفل"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header>' +
      '<div class="ochat-body"><div class="ochat-log" role="log" aria-live="polite"></div><button type="button" class="ochat-new">رسالة جديدة ↓</button></div><div class="ochat-chips"></div>' +
      '<form><input maxlength="500" autocomplete="off" enterkeyhint="send" aria-label="رسالتك لأورديس" placeholder="اكتب لأورديس أي حاجة…"><button type="submit" class="ochat-send" aria-label="ابعت"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12L4 4l3 8-3 8z" fill="currentColor"/></svg></button></form>' +
      '<footer><p class="ochat-note" aria-live="off"></p><p class="ochat-credit">تم برمجة الذكاء الاصطناعي ده بواسطة <b>شباب الأسرة</b> ✨</p></footer>';
    document.body.appendChild(chat);
    if (window.OrdisTop) OrdisTop.lift(chat);
    log = chat.querySelector('.ochat-log');
    faceBox = chat.querySelector('.ochat-face');
    status = chat.querySelector('.ochat-status');
    input = chat.querySelector('input');
    input.addEventListener('focus', function () { setTimeout(fit, 60); setTimeout(fit, 350); });
    input.addEventListener('blur', function () { setTimeout(fit, 60); });
    sendBtn = chat.querySelector('.ochat-send');
    wipeBtn = chat.querySelector('.ochat-wipe');
    noteBox = chat.querySelector('.ochat-note');
    newPill = chat.querySelector('.ochat-new');
    newPill.addEventListener('click', function () { log.scrollTo({ top: log.scrollHeight, behavior: STILL() ? 'auto' : 'smooth' }); newPill.classList.remove('show'); });
    log.addEventListener('scroll', function () { if (nearEnd()) newPill.classList.remove('show'); }, { passive: true });
    var chips = chat.querySelector('.ochat-chips');
    CHIPS.forEach(function (q) {
      var b = el('button', null, q);
      b.type = 'button';
      b.addEventListener('click', function () { if (q === APP_Q) askApp(); else if (q === SITE_Q) askSite(); else send(q); });
      chips.appendChild(b);
    });
    chat.querySelector('.ochat-x').addEventListener('click', close);
    wipeBtn.addEventListener('click', wipe);
    chat.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    // Esc closes the chat alone, never the window under it too (the bell…)
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && chat.classList.contains('open')) { e.preventDefault(); close(); } });
    // leaving the site with the chat open counts as closing it (the 7 hours start then)
    addEventListener('pagehide', function () { if (chat.classList.contains('open') && turns.length) { state.closedAt = Date.now(); keep(); } });
    turns.forEach(function (t) { if (t.role === 'user') userLine(t.text, true); else ordisLine(t.text, t.cards, true); });
  }

  function open() {
    if (!chat) build();
    clearTimeout(closeT); clearTimeout(showT);
    chat.classList.remove('closing');
    chat.classList.add('open');
    // the screen unfolds out of where Ordis was (measured once the panel is laid out, before it paints)
    try {
      var w = widget.el.getBoundingClientRect();
      var cx = w.left + w.width / 2, cy = w.top + w.height / 2;
      chat.classList.toggle('ochat--left', cx > 0 && cx < innerWidth / 2);     // the chat opens on Ordis's side
      var c = chat.getBoundingClientRect();
      var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
      chat.style.setProperty('--ox', Math.round(clamp(cx - c.left, 0, c.width)) + 'px');
      chat.style.setProperty('--oy', Math.round(clamp(cy - c.top, 0, c.height)) + 'px');
    } catch (e) { /* the corner */ }
    SND('chatOpen');
    state.closedAt = 0;
    keep();
    setFace('welcome');
    if (!log.childNodes.length) hello();
    // opened inside a competition (owner 2026-12-11): he knows, and says so once per page view
    if (/^\/competition\/[^/]+\//.test(location.pathname) && !examWarned) {
      examWarned = true;
      setTimeout(function () {
        ordisLine('أنا عارف إنك فاتح المسابقة 👀 فلو عامل حسابك على الغش… فأنا مش الـAI اللي هيقولك الإجابة 😏 بس أقدر أساعدك تفكّر وتوصل لوحدك.');
        setFace('smug');
      }, 450);
    }
    noteI = Math.floor(Math.random() * NOTES.length);
    rotateNote();
    clearInterval(noteT);
    noteT = setInterval(rotateNote, 9000);
    fit();                                            // the screen's full height, before any keyboard
    setTimeout(function () { down(true); }, 50);
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { /* fine */ } }, 350);
  }
  /* the screen folds back INTO Ordis (owner 2026-12-11): it shrinks toward where he waits, and he pops out
     only as it vanishes, never before */
  var closeT = 0, showT = 0;
  function aim() {
    try {
      var w = widget.el.getBoundingClientRect(), c = chat.getBoundingClientRect();
      var ox = w.left + w.width / 2 - c.left, oy = w.top + w.height * 0.4 - c.top;
      chat.style.setProperty('--ox', Math.round(ox) + 'px');
      chat.style.setProperty('--oy', Math.round(oy) + 'px');
      var far = 0;
      [[0, 0], [c.width, 0], [0, c.height], [c.width, c.height]].forEach(function (p) { far = Math.max(far, Math.hypot(p[0] - ox, p[1] - oy)); });
      chat.style.setProperty('--or', Math.ceil(far + 4) + 'px');
    } catch (e) { /* the corner */ }
  }
  /* a phone's keyboard (owner 2026-12-13): the panel sits exactly in the part of the screen the keyboard leaves,
     whatever the phone, so what is typed and his last line stay in sight; back to its usual size when it closes */
  var tallest = 0, wide = 0;
  function fit() {
    if (!chat) return;
    var vv = window.visualViewport, st = chat.style;
    var phone = innerWidth < 768 && vv;
    if (innerWidth !== wide) { wide = innerWidth; tallest = 0; }     // turned or resized: the keyboard never changes the width
    tallest = Math.max(tallest, innerHeight, phone ? vv.height : 0);
    var kb = phone && chat.classList.contains('open') && document.activeElement === input && vv.height < tallest - 120;
    chat.classList.toggle('ochat--kb', !!kb);
    if (kb) {
      var end = nearEnd();
      st.top = Math.round(vv.offsetTop) + 'px'; st.bottom = 'auto'; st.height = Math.round(vv.height) + 'px';
      if (end) down(true);
    } else { st.top = ''; st.bottom = ''; st.height = ''; }
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
  addEventListener('resize', fit);     // phones that shrink the page itself for the keyboard
  addEventListener('orientationchange', function () { setTimeout(fit, 300); });

  function close() {
    if (!chat.classList.contains('open')) return;
    aim();
    chat.classList.remove('open');
    chat.classList.add('closing');
    SND('chatClose');
    clearInterval(noteT);
    try { input.blur(); } catch (e) { /* fine */ }
    chat.classList.remove('ochat--kb'); chat.style.top = chat.style.bottom = chat.style.height = '';
    if (turns.length) { state.closedAt = Date.now(); keep(); }
    var quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    clearTimeout(closeT); clearTimeout(showT);
    showT = setTimeout(function () { widget.show(); }, quick ? 0 : 430);
    closeT = setTimeout(function () { chat.classList.remove('closing'); }, quick ? 0 : 560);
  }

  function send(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text || busy) return;
    var plain = wants(text);
    if (plain) { input.value = ''; SND('send'); return here(text, plain); }
    busy = true;
    whose();
    input.value = '';
    sendBtn.disabled = true;
    sendBtn.classList.add('fly');
    SND('send');
    sparkAt(sendBtn, 8);
    setTimeout(function () { sendBtn.classList.remove('fly'); }, 450);
    userLine(text);
    turns.push({ role: 'user', text: text });
    keep();
    setFace('typing');
    if (!screenFor(text) && /[؟?]/.test(text)) screen(ledText('؟', 30), 1200);
    status.textContent = 'بيكتب…';
    setTimeout(function () { if (busy) showTyping(true); }, 250);
    var body = {
      turns: turns.slice(-SEND_TURNS).map(function (x) { return { role: x.role, text: x.text }; }),
      earlier: earlier(), page: location.pathname, seed: breadSeed(), talk: state.id, device: DEVICE
    };
    call('POST', '/v1/ordis/chat', body).then(function (r) {
      showTyping(false);
      var d = r.data || {};
      if (r.status === 200 && d.reply) {
        var cards = Array.isArray(d.cards) ? d.cards.slice(0, 2) : [];
        ordisLine(d.reply, cards);
        turns.push({ role: 'ordis', text: d.reply, cards: cards });
        keep();
        setFace(d.mood || 'happy');
        if (widget.react) widget.react([[d.mood || 'happy', 1800]]);
        return;
      }
      turns.pop();
      keep();
      if (r.status === 200 && d.rest) { setFace('confused'); ordisLine('دماغي سخنت النهارده من كتر الكلام 😅 تعالالي بكرة ونكمل.'); }
      else if (r.status === 429) { setFace('wink'); ordisLine('براحة عليا شوية 😅 استنى دقيقة ونكمل.'); }
      else { setFace('confused'); ordisLine('مش سامعك كويس… النت فيه حاجة؟ جرّب تاني 📶'); }
    }).catch(function () {
      showTyping(false);
      turns.pop();
      keep();
      setFace('confused');
      ordisLine('مش سامعك كويس… النت فيه حاجة؟ جرّب تاني 📶');
    }).then(function () {
      busy = false;
      sendBtn.disabled = false;
      status.textContent = 'متصل';
    });
  }

  /* the birthday (once that day) and the name (now and then): no AI needed */
  function greetPerson() {
    if (!me.firstName) return;
    var day = new Date().toDateString();
    var key = 'ordis-bday-' + day;
    try {
      if (me.birthday && !localStorage.getItem(key)) {
        localStorage.setItem(key, '1');
        setTimeout(function () {
          widget.say('أورديس والخدمة فاكرينك يا ' + me.firstName + '… كل سنة وإنت طيب 🎂✨');
          if (widget.react) widget.react([['happy', 3000]]);
        }, 4000);
        return;
      }
      if (!sessionStorage.getItem('ordis-named') && Math.random() < 0.4) {
        sessionStorage.setItem('ordis-named', '1');
        setTimeout(function () { widget.say(['أهلًا يا ' + me.firstName + '! 👋', 'نوّرت يا ' + me.firstName + ' 😎', 'إيه الأخبار يا ' + me.firstName + '؟'][Math.floor(Math.random() * 3)]); }, 9000);
      }
    } catch (e) { /* private mode */ }
  }

  /* his fresh bubble lines of the day (GET /v1/ordis/lines, written by his brain once a day): kept in the tab for
     the day, merged into his own (lines.js addFresh) */
  function freshLines() {
    var KEY = 'ordis-fresh', add = function (l) { if (window.OrdisLines && OrdisLines.addFresh && l) OrdisLines.addFresh(l); };
    try {
      var kept = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (kept && Date.now() - kept.at < 3 * 3600 * 1000) { add(kept.lines); return; }
    } catch (e) { /* ask */ }
    call('GET', '/v1/ordis/lines').then(function (r) {
      if (r.status !== 200 || !r.data || !r.data.lines) return;
      add(r.data.lines);
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), lines: r.data.lines })); } catch (e) { /* fine */ }
    }).catch(function () { /* his own lines are enough */ });
  }

  /* /?app=1 or /#app: the chat opens on the app; /?app=site or /#app-site: on putting the site on the screen. Once the opening is over */
  function openForApp() {
    var q = (location.search.match(/[?&]app=(1|site)\b/) || [])[1], h = location.hash, site = q === 'site' || h === '#app-site';
    if (!onHome() || !(q || site || h === '#app')) return;
    var t = setInterval(function () {
      if (document.documentElement.hasAttribute('data-intro') || document.querySelector('div.ic:not([hidden]), dialog[open]')) return;
      clearInterval(t);
      history.replaceState(history.state, '', location.pathname + (/^#app(-site)?$/.test(h) ? '' : location.hash));
      widget.open();
      setTimeout(function () { if (chat) { if (site) askSite(); else askApp(); } }, 900);
    }, 400);
  }

  window.OrdisChat = { open: open, wants: wants };
  // «off» is remembered for 5 minutes in this tab, so a visitor's pages do not each ask the server
  var OFF_KEY = 'ordis-ai-off';
  var hasPreview = false;
  try { hasPreview = !!localStorage.getItem(PREVIEW_KEY); if (!hasPreview && Date.now() - Number(sessionStorage.getItem(OFF_KEY) || 0) < 300000) return; } catch (e) { /* ask */ }
  call('GET', '/v1/ordis/state').then(function (r) {
    if (!(r.status === 200 && r.data && r.data.on)) { try { sessionStorage.setItem(OFF_KEY, String(Date.now())); } catch (e) { /* fine */ } return; }
    widget.enableChat(open);
    openForApp();
    // the home's «حمّل التطبيق» (assets/js/share.js getApp): there only while he can be talked to
    window.OrdisChat.app = function () { widget.open(); setTimeout(function () { if (chat) { if (DEVICE === 'desktop') askSite(); else askApp(); } }, 900); };
    freshLines();
    if (token()) {
      call('GET', '/v1/ordis/hello?talk=' + encodeURIComponent(state.id)).then(function (h) {
        if (h.status === 200 && h.data) {
          me.firstName = String(h.data.firstName || '').slice(0, 40); me.birthday = !!h.data.birthday;
          if (window.OrdisLines && OrdisLines.setWho) OrdisLines.setWho(me.firstName);     // his bubbles call you by name
          greetPerson();
        }
      }).catch(function () { /* fine */ });
    }
  }).catch(function () { /* the brain is away: he stays as in 04A */ });
})();
