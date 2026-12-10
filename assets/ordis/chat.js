/*
 * ORDIS 04B — the chat (docs/ordis/04B-PLAN.md; the panel grew from the approved preview, 04-preview/ordis-chat-mock).
 *
 * Asks the Worker whether his brain is on (GET /v1/ordis/state). Off: nothing here changes Stage 04A. On (for
 * everyone, or for the owner's preview link ?ordis-ai=<code>): a tap on Ordis opens the chat.
 *   - The conversation lives only on this device (localStorage), never on the server. Closing the chat keeps it;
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
  var CHIPS = ['آية النهارده إيه؟', 'معايا كام نقطة؟', 'الاجتماع الجاي إمتى؟', 'عندي حجز؟', 'إنت مين يا أورديس؟'];
  var NOTES = [
    'أورديس ممكن يغلط 🤖 — المواعيد والحاجات المهمة اتأكد منها مع الخدمة.',
    'متكتبش رقم تليفونك أو الباسورد أو أي بيانات شخصية هنا 🔒',
    'المحادثة على جهازك بس، وبتتمسح لوحدها بعد 7 ساعات من قفلها 🕖',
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
      else state = { turns: kept.turns.slice(-60), closedAt: kept.closedAt || 0 };
    }
  } catch (e) { /* a fresh talk */ }
  var turns = state.turns;
  function keep() {
    try { localStorage.setItem(STORE, JSON.stringify({ turns: turns.slice(-60), closedAt: state.closedAt })); } catch (e) { /* fine */ }
  }
  /* what was said before the turns that go with a message: the person's lines, newest last, short */
  function earlier() {
    var old = turns.slice(0, Math.max(0, turns.length - SEND_TURNS)).filter(function (x) { return x.role === 'user'; });
    return old.map(function (x) { return x.text.slice(0, 80); }).join(' · ').slice(-900);
  }
  function breadSeed() { try { return localStorage.getItem('bread.seed') || ''; } catch (e) { return ''; } }

  var chat, log, faceBox, status, input, sendBtn, wipeBtn, noteBox, busy = false, typing = null, noteT = 0, noteI = 0;

  function setFace(name) { if (FACE && faceBox) faceBox.innerHTML = FACE.faceSVG(name); }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function down() { log.scrollTop = log.scrollHeight; }

  /* a page button: this site's paths only; a card for something on this page scrolls to it */
  function goTo(href, spot, label) {
    var a = el('a', 'ochat-go', label);
    a.href = href;
    a.addEventListener('click', function (e) {
      var here = location.pathname === href.split('#')[0];
      var target = here && spot ? document.querySelector('[data-area="' + spot + '"]') : null;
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

  var ICON = { bread: '📖', points: '⭐', booking: '🎟️', meeting: '⛪' };
  function card(c) {
    var d = el('div', 'ochat-card ochat-card--' + String(c.kind).replace(/\W/g, ''));
    var top = el('div', 'ochat-card__top');
    top.appendChild(el('span', 'ochat-card__icon', ICON[c.kind] || '✨'));
    var head = el('div');
    head.appendChild(el('b', null, c.title || ''));
    if (c.sub) head.appendChild(el('small', null, c.sub));
    top.appendChild(head);
    if (c.big) top.appendChild(el('strong', 'ochat-card__big', c.big));
    d.appendChild(top);
    if (c.text) d.appendChild(el('p', null, c.text));
    if (c.href && /^\/[\w\-/.#]*$/.test(c.href)) d.appendChild(goTo(c.href, c.spot, (c.go || 'افتح') + ' ←'));
    return d;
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
    d.appendChild(el('span', null, clean.replace(/\s{2,}/g, ' ').trim()));
    if (links.length) {
      var row = el('div', 'ochat-links');
      links.forEach(function (p) { row.appendChild(goTo(p, '', names[p] ? 'روح لـ«' + names[p] + '» ←' : 'روح للصفحة ←')); });
      d.appendChild(row);
    }
    (cards || []).slice(0, 2).forEach(function (c) { d.appendChild(card(c)); });
    log.appendChild(d);
    down();
    return clean;
  }
  function userLine(text, quiet) {
    log.appendChild(el('div', 'ochat-msg u' + (quiet ? '' : ' ochat-in'), text));
    down();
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
    try { localStorage.removeItem(STORE); } catch (e) { /* fine */ }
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
    chat.innerHTML = '<div class="ochat-glow" aria-hidden="true"></div>' +
      '<header><div class="ochat-face" aria-hidden="true"></div><div class="ochat-who"><b>أورديس</b><small class="ochat-status">متصل</small></div>' +
      '<button type="button" class="ochat-wipe" aria-label="امسح المحادثة" title="امسح المحادثة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="ochat-x" aria-label="اقفل" title="اقفل"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header>' +
      '<div class="ochat-log" role="log" aria-live="polite"></div><div class="ochat-chips"></div>' +
      '<form><input maxlength="500" autocomplete="off" enterkeyhint="send" aria-label="رسالتك لأورديس" placeholder="اكتب لأورديس أي حاجة…"><button type="submit" class="ochat-send" aria-label="ابعت"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12L4 4l3 8-3 8z" fill="currentColor"/></svg></button></form>' +
      '<footer><p class="ochat-note" aria-live="off"></p><p class="ochat-credit">تم برمجة الذكاء الاصطناعي ده بواسطة <b>مينا زكريا</b> ✨</p></footer>';
    document.body.appendChild(chat);
    if (window.OrdisTop) OrdisTop.lift(chat);
    log = chat.querySelector('.ochat-log');
    faceBox = chat.querySelector('.ochat-face');
    status = chat.querySelector('.ochat-status');
    input = chat.querySelector('input');
    sendBtn = chat.querySelector('.ochat-send');
    wipeBtn = chat.querySelector('.ochat-wipe');
    noteBox = chat.querySelector('.ochat-note');
    var chips = chat.querySelector('.ochat-chips');
    CHIPS.forEach(function (q) {
      var b = el('button', null, q);
      b.type = 'button';
      b.addEventListener('click', function () { send(q); });
      chips.appendChild(b);
    });
    chat.querySelector('.ochat-x').addEventListener('click', close);
    wipeBtn.addEventListener('click', wipe);
    chat.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && chat.classList.contains('open')) close(); });
    // leaving the site with the chat open counts as closing it (the 7 hours start then)
    addEventListener('pagehide', function () { if (chat.classList.contains('open') && turns.length) { state.closedAt = Date.now(); keep(); } });
    turns.forEach(function (t) { if (t.role === 'user') userLine(t.text, true); else ordisLine(t.text, t.cards, true); });
  }

  function open() {
    if (!chat) build();
    // he flies out of where Ordis was
    try {
      var w = widget.el.getBoundingClientRect();
      var c = chat.getBoundingClientRect();
      chat.style.transformOrigin = Math.round(w.left + w.width / 2 - c.left) + 'px ' + Math.round(w.top + w.height / 2 - c.top) + 'px';
    } catch (e) { /* the corner */ }
    chat.classList.remove('closing');
    chat.classList.add('open');
    state.closedAt = 0;
    keep();
    setFace('welcome');
    if (!log.childNodes.length) hello();
    noteI = Math.floor(Math.random() * NOTES.length);
    rotateNote();
    clearInterval(noteT);
    noteT = setInterval(rotateNote, 9000);
    setTimeout(down, 50);
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { /* fine */ } }, 350);
  }
  function close() {
    if (!chat.classList.contains('open')) return;
    chat.classList.remove('open');
    chat.classList.add('closing');
    clearInterval(noteT);
    setTimeout(function () { chat.classList.remove('closing'); }, 320);
    if (turns.length) { state.closedAt = Date.now(); keep(); }
    widget.show();
  }

  function send(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true;
    input.value = '';
    sendBtn.disabled = true;
    sendBtn.classList.add('fly');
    setTimeout(function () { sendBtn.classList.remove('fly'); }, 450);
    userLine(text);
    turns.push({ role: 'user', text: text });
    keep();
    setFace('typing');
    status.textContent = 'بيكتب…';
    setTimeout(function () { if (busy) showTyping(true); }, 250);
    var body = {
      turns: turns.slice(-SEND_TURNS).map(function (x) { return { role: x.role, text: x.text }; }),
      earlier: earlier(), page: location.pathname, seed: breadSeed()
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

  window.OrdisChat = { open: open };
  // «off» is remembered for 5 minutes in this tab, so a visitor's pages do not each ask the server
  var OFF_KEY = 'ordis-ai-off';
  var hasPreview = false;
  try { hasPreview = !!localStorage.getItem(PREVIEW_KEY); if (!hasPreview && Date.now() - Number(sessionStorage.getItem(OFF_KEY) || 0) < 300000) return; } catch (e) { /* ask */ }
  call('GET', '/v1/ordis/state').then(function (r) {
    if (!(r.status === 200 && r.data && r.data.on)) { try { sessionStorage.setItem(OFF_KEY, String(Date.now())); } catch (e) { /* fine */ } return; }
    widget.enableChat(open);
    if (token()) {
      call('GET', '/v1/ordis/hello').then(function (h) {
        if (h.status === 200 && h.data) { me.firstName = String(h.data.firstName || '').slice(0, 40); me.birthday = !!h.data.birthday; greetPerson(); }
      }).catch(function () { /* fine */ });
    }
  }).catch(function () { /* the brain is away: he stays as in 04A */ });
})();
