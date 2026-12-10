/*
 * ORDIS 04B — the chat (docs/ordis/04B-PLAN.md; the panel is the approved preview's, 04-preview/ordis-chat-mock).
 *
 * Asks the Worker whether his brain is on (GET /v1/ordis/state). Off: nothing here changes Stage 04A. On (for
 * everyone, or for the owner's preview link ?ordis-ai=<code>): a tap on Ordis opens the chat.
 *   - The conversation lives only in this tab (sessionStorage) and its last turns go with each message; the
 *     server keeps none of it.
 *   - Signed in: GET /v1/ordis/hello → the first name and «is today the birthday»: a birthday greeting once that
 *     day, and the name now and then (never in every line).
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
  var CHIPS = ['الاجتماع الجاي إمتى؟', 'إزاي أجمع نقط؟', 'إيه هو خبزنا اليومي؟', 'إنت مين يا أورديس؟'];
  var TURNS_KEY = 'ordis-chat';
  var turns = [];
  try { turns = JSON.parse(sessionStorage.getItem(TURNS_KEY) || '[]') || []; } catch (e) { turns = []; }
  var keep = function () { try { sessionStorage.setItem(TURNS_KEY, JSON.stringify(turns.slice(-16))); } catch (e) { /* fine */ } };

  var chat, log, faceBox, status, input, sendBtn, busy = false;

  function setFace(name) { if (FACE && faceBox) faceBox.innerHTML = FACE.faceSVG(name); }

  /* a line from Ordis: his words as text, a page path ⟦/x/⟧ becomes a link button (this site's paths only) */
  function ordisLine(text) {
    var d = document.createElement('div');
    d.className = 'ochat-msg o';
    var links = [];
    var names = {};
    var clean = String(text).replace(/⟦\s*(\/[\w\-/.#]*)\s*(?:\|\s*([^⟧]{1,60}))?⟧/g, function (_, p, name) {
      if (links.indexOf(p) < 0 && links.length < 2) links.push(p);
      if (name) names[p] = name.trim();
      return '';
    });
    d.appendChild(document.createTextNode(clean.replace(/\s{2,}/g, ' ').trim()));
    links.forEach(function (p) {
      var a = document.createElement('a');
      a.className = 'go';
      a.href = p;
      a.textContent = names[p] ? 'روح لـ«' + names[p] + '» ←' : 'روح للصفحة ←';
      d.appendChild(document.createElement('br'));
      d.appendChild(a);
    });
    log.appendChild(d);
    log.scrollTop = 1e6;
    return clean;
  }
  function userLine(text) {
    var d = document.createElement('div');
    d.className = 'ochat-msg u';
    d.textContent = text;
    log.appendChild(d);
    log.scrollTop = 1e6;
  }

  function build() {
    chat = document.createElement('section');
    chat.className = 'ochat';
    chat.dir = 'rtl';
    chat.setAttribute('aria-label', 'كلّم أورديس');
    chat.innerHTML = '<header><div class="ochat-face" aria-hidden="true"></div><div><b>أورديس</b><small class="ochat-status">متصل</small></div>' +
      '<button type="button" class="ochat-x" aria-label="اقفل">×</button></header>' +
      '<div class="ochat-log" role="log" aria-live="polite"></div><div class="ochat-chips"></div>' +
      '<form><input maxlength="500" autocomplete="off" enterkeyhint="send" aria-label="رسالتك لأورديس" placeholder="اكتب لأورديس أي حاجة…"><button type="submit" class="ochat-send" aria-label="ابعت">➤</button></form>' +
      '<div class="ochat-note">أورديس ممكن يغلط، وللحاجات المهمة كلّم أمين الخدمة · الكلام بيروح لمخ أورديس علشان يرد، ومش بيتحفظ.</div>';
    document.body.appendChild(chat);
    if (window.OrdisTop) OrdisTop.lift(chat);
    log = chat.querySelector('.ochat-log');
    faceBox = chat.querySelector('.ochat-face');
    status = chat.querySelector('.ochat-status');
    input = chat.querySelector('input');
    sendBtn = chat.querySelector('.ochat-send');
    var chips = chat.querySelector('.ochat-chips');
    CHIPS.forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = q;
      b.addEventListener('click', function () { send(q); });
      chips.appendChild(b);
    });
    chat.querySelector('.ochat-x').addEventListener('click', close);
    chat.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && chat.classList.contains('open')) close(); });
    turns.forEach(function (t) { if (t.role === 'user') userLine(t.text); else ordisLine(t.text); });
  }

  function open() {
    if (!chat) build();
    chat.classList.add('open');
    setFace('welcome');
    if (!turns.length && !log.childNodes.length) {
      ordisLine(me.birthday && me.firstName ? 'كل سنة وإنت طيب يا ' + me.firstName + '! 🎂 أورديس والخدمة فاكرينك. قولّي، أقدر أساعدك في إيه؟'
        : me.firstName ? 'أهلًا يا ' + me.firstName + '! 👋 أنا أورديس. اسألني عن أي حاجة في الموقع، أو تعالى نرغي شوية 😄'
          : 'أهلًا بيك! 👋 أنا أورديس. اسألني عن أي حاجة في الموقع، أو تعالى نرغي شوية 😄');
    }
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { /* fine */ } }, 300);
  }
  function close() {
    chat.classList.remove('open');
    widget.show();
  }

  function send(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true;
    input.value = '';
    sendBtn.disabled = true;
    userLine(text);
    turns.push({ role: 'user', text: text });
    keep();
    setFace('typing');
    status.textContent = 'بيكتب…';
    call('POST', '/v1/ordis/chat', { turns: turns.slice(-8), page: location.pathname }).then(function (r) {
      var d = r.data || {};
      if (r.status === 200 && d.reply) {
        var said = ordisLine(d.reply);
        turns.push({ role: 'ordis', text: d.reply });
        keep();
        setFace(d.mood || 'happy');
        if (widget.react) widget.react([[d.mood || 'happy', 1800]]);
        return said;
      }
      turns.pop();
      keep();
      if (r.status === 200 && d.rest) { setFace('confused'); ordisLine('دماغي سخنت النهارده من كتر الكلام 😅 تعالالي بكرة ونكمل.'); }
      else if (r.status === 429) { setFace('wink'); ordisLine('براحة عليا شوية 😅 استنى دقيقة ونكمل.'); }
      else { setFace('confused'); ordisLine('مش سامعك كويس… النت فيه حاجة؟ جرّب تاني 📶'); }
    }).catch(function () {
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
