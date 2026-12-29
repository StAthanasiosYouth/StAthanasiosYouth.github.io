/* Ordis senses — he watches the page he lives on and reacts to what you do.
   Only reads the page (never changes it, never sends anything anywhere).
   OrdisSenses.attach(widget): music/video, links, buttons, typing, scrolling, leaving and
   coming back, copying, selecting, the site's sound switch, connection, rotation, forms, night. */
(function () {
  const mine = t => t && t.closest && t.closest('.ow, .ochat, .ofx, .ofx-bubble');

  function linkKind(a) {
    const href = (a.getAttribute('href') || '').trim();
    let u; try { u = new URL(a.href); } catch { return 'internal'; }
    const host = u.hostname.replace(/^www\./, '');
    if (/^tel:/.test(href)) return 'phone';
    if (/^mailto:/.test(href)) return 'mail';
    if (/wa\.me|whatsapp/.test(host)) return 'whatsapp';
    if (/facebook|fb\.com|fb\.me|messenger/.test(host)) return 'facebook';
    if (/youtube|youtu\.be/.test(host)) return 'youtube';
    if (/instagram/.test(host)) return 'instagram';
    if (/tiktok/.test(host)) return 'tiktok';
    if (/google\.[a-z.]+$/.test(host) && /maps/.test(u.pathname + host) || /maps\.app\.goo\.gl|openstreetmap/.test(host)) return 'maps';
    if (/calendar\.google|\.ics$/.test(host + u.pathname)) return 'calendar';
    if (a.hasAttribute('download') || /\.(pdf|zip|docx?|pptx?|mp3|mp4)$/i.test(u.pathname)) return 'download';
    if (/st-takla|takla/.test(host)) return 'takla';
    if (u.origin !== location.origin) return 'external';
    if (/^\/?account/.test(u.pathname.replace(/^\//, ''))) return 'account';
    if (/points|competition/.test(u.pathname)) return 'points';
    if (/daily-bread/.test(u.pathname)) return 'bread';
    if (/our-church/.test(u.pathname)) return 'church';
    if (u.hash && u.pathname === location.pathname) return 'jump';
    return 'internal';
  }

  /* ears: installed as soon as this file loads (put it early in the page), so they catch audio
     graphs and players the page builds before Ordis appears */
  const media = new Set(), tracks = new Set();
  let hear = () => {};
  const changed = () => hear();
  // audio made in code (new Audio()) never reaches the document: watch play() itself
  const realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    media.add(this);
    const p = realPlay.apply(this, arguments);
    for (const t of ['playing', 'pause', 'ended', 'volumechange']) this.addEventListener(t, changed);
    return p;
  };
  // music played through Web Audio (the intro hymn): any decoded track longer than 6 s.
  // Short buffers are UI blips and Ordis's own sounds, never music.
  // where each audio node sends its sound, so a faded-out track (gain ≈ 0) counts as silent
  const edges = new WeakMap();
  if (window.AudioNode) {
    const realConnect = AudioNode.prototype.connect, realDisconnect = AudioNode.prototype.disconnect;
    AudioNode.prototype.connect = function (to) {
      if (to instanceof AudioNode) { let set = edges.get(this); if (!set) edges.set(this, set = new Set()); set.add(to); }
      return realConnect.apply(this, arguments);
    };
    AudioNode.prototype.disconnect = function (to) {
      const set = edges.get(this);
      if (set) { if (to instanceof AudioNode) set.delete(to); else if (!arguments.length) set.clear(); }
      return realDisconnect.apply(this, arguments);
    };
  }
  function loud(node, level = 1, depth = 0) {
    if (node instanceof AudioDestinationNode) return level > 0.03;
    if (depth > 10 || level <= 0.03) return false;
    if (node instanceof GainNode) level *= Math.abs(node.gain.value);
    const set = edges.get(node);
    if (!set || !set.size) return false;
    for (const n of set) if (loud(n, level, depth + 1)) return true;
    return false;
  }
  if (window.AudioBufferSourceNode) {
    const realStart = AudioBufferSourceNode.prototype.start, realStop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start = function () {
      if (this.buffer && this.buffer.duration > 6) {
        tracks.add(this);
        this.addEventListener('ended', () => { tracks.delete(this); changed(); });
        setTimeout(changed, 50);
      }
      return realStart.apply(this, arguments);
    };
    AudioBufferSourceNode.prototype.stop = function () {
      const r = realStop.apply(this, arguments);
      if (tracks.delete(this)) setTimeout(changed, 50);
      return r;
    };
  }

  /* WHAT is playing decides how he behaves (owner 2026-12-10: a play is not a hymn). The site's corners:
       hymn   «حكاية كنيستنا»'s hymns (its entrance, the tamgeed sheet), the patron hymn clips of «خبزنا اليومي»
       show   any video with sound: the theatres' plays (service pages' clips), the church film, a news video;
              and a soundtrack playing beside a video (a clip's own music) — he WATCHES: quiet, no notes, no dance
       music  only a file that says so (music/beat/game/bgm) or data-ordis-tune="music"
       sound  any other long sound: a neutral «بسمع معاك», never hymn words, never a dance
     The intro's welcome music (Web Audio) is 'welcome' (see tracks below). data-ordis-tune="hymn|show|music"
     on the player or a parent always wins. Short clips (< 6 s) are UI sounds and never count. */
  const HYMN_SRC = /our-church|hymn|tasbeha|tamgeed|praise|-open\b|ترنيم|تسبحة/i;
  function tuneOf(el) {
    const mark = el.closest && el.closest('[data-ordis-tune]');
    if (mark) { const t = mark.getAttribute('data-ordis-tune'); return ['hymn', 'show', 'music'].includes(t) ? t : 'sound'; }
    const src = el.currentSrc || el.src || '';
    if (HYMN_SRC.test(src)) return 'hymn';
    if (el instanceof HTMLVideoElement) return 'show';
    if (/music|beat|game|bgm/i.test(src)) return 'music';
    return 'sound';
  }
  const RANK = { hymn: 5, show: 4, welcome: 3, music: 2, sound: 1 };

  function attach(widget) {
    const N = (kind, info) => widget.notice(kind, info);

    /* music and video: anything audible playing = he grooves; a silent video = he is curious */
    const audible = m => !m.paused && !m.ended && !m.muted && m.volume > 0 && m.readyState > 1 && !(m.duration && m.duration < 6);
    const watching = m => m instanceof HTMLVideoElement && !m.paused && !m.ended && m.offsetWidth > 120 && !mine(m);
    function checkMedia(e) {
      const m = e && e.target;
      if (m && m instanceof HTMLMediaElement) media.add(m);
      for (const el of document.querySelectorAll('audio, video')) media.add(el);
      let kind = '';
      const take = k => { if (!kind || RANK[k] > RANK[kind]) kind = k; };
      const video = [...media].some(watching);
      for (const el of media) if (audible(el)) {
        const t = tuneOf(el);
        take(t === 'sound' && video ? 'show' : t);           // a clip's own soundtrack goes with the clip
      }
      for (const src of tracks) if (src.context.state === 'running' && loud(src)) take('welcome');   // the intro's welcome music
      widget.groove(!!kind, kind || 'sound');
      // a decorative wall (the opening's, a teaser: muted, looping, hidden from screen readers) is not a video to watch
      const decor = m => m.closest('.ic, [aria-hidden="true"]') || (m.loop && m.muted && m.getAttribute('aria-hidden') === 'true');
      if (e && e.type === 'playing' && m instanceof HTMLVideoElement && !audible(m) && m.offsetWidth > 120 && !mine(m) && !decor(m)) N('videoStart', { x: m.getBoundingClientRect().left + m.offsetWidth / 2 });
    }
    for (const t of ['play', 'playing', 'pause', 'ended', 'volumechange', 'emptied']) document.addEventListener(t, checkMedia, true);
    hear = checkMedia;
    setInterval(checkMedia, 2000);

    /* links and buttons: he leans over and comments when you hover a while, and when you click */
    let hoverT = 0;
    document.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse' || mine(e.target)) return;
      clearTimeout(hoverT);
      const a = e.target.closest('a[href]');
      const b = !a && e.target.closest('button, [role="button"]');
      const img = !a && !b && e.target.closest('img');
      if (!a && !b && !(img && img.offsetWidth > 180)) return;
      const el = a || b || img;
      hoverT = setTimeout(() => {
        const r = el.getBoundingClientRect();
        if (a) N('linkHover', { sub: linkKind(a), x: r.left + r.width / 2 });
        else if (b) N('button', { x: r.left + r.width / 2 });
        else N('image', { x: r.left + r.width / 2 });
      }, a ? 650 : 1400);
    }, true);
    document.addEventListener('pointerout', () => clearTimeout(hoverT), true);
    document.addEventListener('click', e => {
      if (mine(e.target)) return;
      const a = e.target.closest('a[href]');
      if (a) { const r = a.getBoundingClientRect(); N('linkClick', { sub: linkKind(a), x: r.left + r.width / 2 }); }
    }, true);

    /* typing: he notices, and politely looks away from passwords */
    let typedIn = null;
    document.addEventListener('input', e => {
      const t = e.target;
      if (mine(t) || !t.matches || !t.matches('input, textarea, [contenteditable]')) return;
      if (typedIn === t) return;
      typedIn = t;
      const type = (t.type || '').toLowerCase();
      const r = t.getBoundingClientRect();
      if (type === 'password') N('password', { x: r.left + r.width / 2 });
      else N('typing', { sub: t.tagName === 'TEXTAREA' ? 'long' : type === 'search' ? 'search' : type === 'email' ? 'email' : type === 'tel' ? 'phone' : 'short', x: r.left + r.width / 2 });
    }, true);
    document.addEventListener('focusout', e => { if (e.target === typedIn) typedIn = null; }, true);
    document.addEventListener('submit', e => { if (!mine(e.target)) N('submit'); }, true);

    /* scrolling: too fast makes him dizzy; the bottom of a long page surprises him; back to top */
    let lastY = scrollY, lastT = performance.now(), wentDeep = false;
    addEventListener('scroll', () => {
      const now = performance.now(), dy = Math.abs(scrollY - lastY), dt = now - lastT;
      if (dt > 60) {
        if (dy / dt > 6) N('scrollFast');
        lastY = scrollY; lastT = now;
      }
      const max = document.documentElement.scrollHeight - innerHeight;
      if (max > innerHeight * 2 && scrollY > max - 40) { wentDeep = true; N('scrollBottom'); }
      if (wentDeep && scrollY < 60) { wentDeep = false; N('scrollTop'); }
    }, { passive: true });

    /* leaving the tab and coming back */
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 8000) setTimeout(() => N('tabBack', { sub: Date.now() - hiddenAt > 300000 ? 'long' : 'short' }), 600);
    });

    /* copy / select */
    document.addEventListener('copy', e => { if (!mine(e.target)) N('copy'); }, true);
    let selT = 0;
    document.addEventListener('selectionchange', () => {
      clearTimeout(selT);
      selT = setTimeout(() => { const s = String(getSelection() || ''); if (s.trim().length > 25) N('select'); }, 900);
    });

    /* the site's own sound switch (same key Ordis uses) */
    const soundKey = 'athanasios.sound';
    const soundNow = () => { try { return localStorage.getItem(soundKey); } catch { return null; } };
    let snd = soundNow();
    setInterval(() => { const v = soundNow(); if (v !== snd) { N(v === 'off' || v === '0' || v === 'false' ? 'soundOff' : 'soundOn'); snd = v; } }, 800);

    /* connection, rotation */
    addEventListener('offline', () => N('offline'));
    addEventListener('online', () => N('online'));
    let wide = innerWidth > innerHeight;
    addEventListener('resize', () => { const w2 = innerWidth > innerHeight; if (w2 !== wide && matchMedia('(pointer: coarse)').matches) N('rotate'); wide = w2; });

    /* the site intro ends: he says let's go */
    const html = document.documentElement;
    let inIntro = html.hasAttribute('data-intro');
    new MutationObserver(() => {
      const now = html.hasAttribute('data-intro');
      if (inIntro && !now) setTimeout(() => N('introEnd'), 900);
      inIntro = now;
    }).observe(html, { attributes: true, attributeFilter: ['data-intro'] });

    /* the site's own guides and tours (dialogs): he comments on every step as it changes */
    let guide = null, lastStep = '', stepT = 0;
    // only the site's real guides (guide/engine.js: data-guide) and spotlight tours (tour/spotlight.js: data-spot);
    // a sheet (Facebook, a news item…) is a window, not a guide: senses' sheet reaction handles it
    const isGuide = d => d && !mine(d) && d.matches('dialog[open][data-guide], dialog[open][data-spot]') && d.offsetWidth > 0;
    const stepTitle = d => {
      const h = d.querySelector('h1, h2, h3, [class*="title"], [class*="head"]');
      return ((h && h.textContent) || d.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    };
    // what in the guide he must not cover: its text, buttons and pictures
    const blockers = d => [...d.querySelectorAll('h1, h2, h3, p, button, a, img, video, [class*="spot"]')].filter(n => !mine(n))
      .map(n => n.getBoundingClientRect()).filter(r => r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight);
    const dodge = d => setTimeout(() => d.isConnected && widget.avoid && widget.avoid(blockers(d)), 350);
    function watchGuide() {
      const d = [...document.querySelectorAll('dialog[open]')].find(isGuide) || null;
      if (d && d !== guide) { guide = d; lastStep = stepTitle(d); N('guideOpen'); dodge(d); }
      else if (!d && guide) { guide = null; lastStep = ''; setTimeout(() => N('guideEnd'), 1200); }
      else if (d) {
        const t = stepTitle(d);
        if (t && t !== lastStep) {
          lastStep = t;
          clearTimeout(stepT); dodge(d);
          stepT = setTimeout(() => {
            const L = window.OrdisLines;
            const spot = d.querySelector('[class*="spot"], [class*="focus"], [class*="hole"]');
            const r = spot && spot.getBoundingClientRect();
            N('guideStep', { sub: L ? L.stepKind(t) : 'any', x: r && r.width ? r.left + r.width / 2 : undefined });
          }, 450);
        }
      }
    }
    /* he never covers an open window of the site (the opening, the welcome, a guide, a sheet): while one is open
       he moves off its text and buttons, and comes back to his place when they are all closed */
    let covering = false;
    // an old browser throws on a selector it doesn't know (:popover-open), and he would then cover every window
    const POPOVER = window.CSS && CSS.supports && CSS.supports('selector(:popover-open)') ? ', [popover]:popover-open' : '';
    function watchCover() {
      const open = [...document.querySelectorAll('dialog[open]' + POPOVER + ', [role="dialog"], [aria-modal="true"], .ic')].filter(d => !mine(d) && d.offsetWidth > 0 && getComputedStyle(d).visibility !== 'hidden' && !(d.parentElement && d.parentElement.closest('dialog[open], [role="dialog"], .ic')));
      if (open.length) {
        covering = true;
        if (open.some(d => [...d.childNodes].some(n => !mine(n) && /أورديس/.test(n.textContent || '')))) return;   // the tour is showing HIM: he holds still in its light
        // text and controls only: the opening's moving picture wall must not chase him around
        //   and pictures too (never over a saint's icon), but not the big moving ones of the opening's wall
        const vw = document.documentElement.clientWidth;
        const rects = open.flatMap(d => [...d.querySelectorAll('h1, h2, h3, p, dt, dd, button, a, input, textarea, select, label, img, svg, picture')]
          .filter(n => !mine(n) && !n.closest('.ic__hall, [class*="wall"], [class*="marquee"]'))
          .map(n => n.getBoundingClientRect())
          .filter(r => r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.width < vw * 0.7));
        if (rects.length && widget.avoid) widget.avoid(rects);
      } else if (covering) { covering = false; widget.comeBack && widget.comeBack(); }
    }
    setInterval(() => { if (!document.hidden) watchCover(); }, 1200);
    let gRaf = 0;
    new MutationObserver(() => { if (!gRaf) gRaf = requestAnimationFrame(() => { gRaf = 0; watchGuide(); watchCover(); }); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['open'] });

    /* the site's own windows (sheets): a social link's mini-experience (#follow/facebook…), a news item, a game,
       an activity, the meeting, the bell, a service page's clip (#v/…). He reacts to WHAT opened, by its id and
       its title, and tells the two theatres apart. */
    const SHEET = [[/facebook|فيسبوك|فيس بوك/i, 'facebook'], [/instagram|إنستجرام|انستجرام|انستا/i, 'instagram'], [/tiktok|تيك ?توك/i, 'tiktok'],
      [/youtube|يوتيوب/i, 'youtube'], [/whatsapp|واتساب|واتس/i, 'whatsapp'], [/voice|صوتك يهمنا/i, 'voice'],
      [/المسرح الأسود|black-theatre/i, 'black'], [/صامت|silent/i, 'silent'], [/map|location|مكان|خريطة|الخريطة/i, 'maps'], [/call|اتصال|مكالمة/i, 'phone']];
    const sheetTitle = () => {
      const d = [...document.querySelectorAll('dialog[open], [role="dialog"]')].filter(x => !mine(x) && x.offsetWidth > 0).pop();
      const h = d && d.querySelector('h1, h2, h3, [class*="title"]');
      return ((h && h.textContent) || '').trim().slice(0, 80);
    };
    let lastSheet = '';
    function onHash() {
      const m = /^#(follow|news|game|activity|meeting|notifications|v)(?:\/([^?&]{1,80}))?/.exec(location.hash || '');
      if (!m) { lastSheet = ''; return; }
      if (location.hash === lastSheet) return;
      lastSheet = location.hash;
      setTimeout(() => {
        const text = (m[2] || '') + ' ' + sheetTitle() + (m[1] === 'v' ? ' ' + location.pathname : '');
        let sub = m[1] === 'follow' ? 'any' : m[1];
        for (const [re, k] of SHEET) if (re.test(text)) { sub = k; break; }
        if (m[1] === 'v' && !['black', 'silent'].includes(sub)) sub = 'clip';
        N('sheet', { sub });
      }, 700);
    }
    addEventListener('hashchange', onHash);
    setTimeout(onHash, 1500);

    /* the people on the home page: the service leader and the technical support (Mena Zakaria, who built the
       site and Ordis). Mouse: a short dwell; a phone: once per visit, when the card is well in view. Names come
       from the card itself, nothing invented. */
    const PEOPLE = [['[data-area="contacts"]', 'leader'], ['[data-area="support"]', 'dev'], ['.footer__credit', 'dev']];
    const who = el => { const n = el.querySelector('.person__name'); return n ? n.textContent.trim() : ''; };
    const metPeople = new Set();      // once per page view (owner 2026-12-11: he talks a lot more)
    function person(el, sub) {
      if (metPeople.has(sub)) return true;
      const r = el.getBoundingClientRect();
      if (!N('person', { sub, name: who(el), x: r.left + r.width / 2 })) return false;
      metPeople.add(sub);
      return true;
    }
    let personT = 0;
    document.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse' || mine(e.target)) return;
      for (const [sel, sub] of PEOPLE) {
        const el = e.target.closest && e.target.closest(sel);
        if (el) { clearTimeout(personT); personT = setTimeout(() => person(el, sub), 900); return; }
      }
    }, true);

    /* where the visitor is on the page (owner 2026-12-11): the part in the middle of the screen for a moment, after
       they scrolled to it, gets a line about that part (lines-spots.js). Each part once per page view; the people
       cards are the «person» lines. Never on calm pages or pages for reading (noNag). */
    const AREA = { hero: 'hero', featured: 'featured', 's2-join': 'join', meeting: 'meeting', location: 'location', place: 'location', contacts: 'contacts',
      support: 'support', share: 'share', 'tour-doors': 'doors', footer: 'footer', news: 'news', games: 'games', announcement: 'announcement',
      activities: 'activities', follow: 'follow', contact: 'contactUs', points: 'points', bookings: 'bookings' };
    const WORDS = [[/الدعم الفني|مينا زكريا/, 'support'], [/أمين الخدمة/, 'contacts'], [/اجتماع/, 'meeting'], [/مسابق/, 'comps'], [/فعاليات|رحل/, 'events'],
      [/خدمات/, 'services'], [/مكان|خريطة/, 'location'], [/تابعنا/, 'follow'], [/شارك/, 'share'], [/نق(ط|اط)/, 'points'], [/حجز|حجوز/, 'bookings'],
      [/أخبار|جديد الأسرة/, 'news'], [/ألعاب|الألعاب/, 'games'], [/أنشطة|الأنشطة/, 'activities'], [/تواصل|كلّمنا|كلمنا/, 'contactUs']];
    function spotOf(el) {
      const area = el.getAttribute('data-area') || '', cls = String(el.className || '');
      const head = ((el.querySelector('h1, h2, h3') || {}).textContent || '').trim();
      if (area === 'items') return /competitions/.test(cls) ? 'comps' : /services/.test(cls) ? 'services' : /فعاليات/.test(head) ? 'events' : null;
      if (area === 'section') return /تابعنا/.test(head) ? 'follow' : null;
      if (AREA[area]) return AREA[area];
      if (AREA[el.id]) return AREA[el.id];
      if (/^s2-(side|people|sugg)$/.test(area)) return null;          // wrappers of parts that have their own
      if (area) { for (const [re, k] of WORDS) if (re.test(head)) return k; return null; }
      // every other page's cards and parts (owner 2026-12-11): each card once, by its own title
      if (el.matches('.person')) { const n = clean(head).slice(0, 30); return n ? { k: 'p:' + n, sub: 'personCard', name: n } : null; }
      if (/\bteam\b/.test(cls)) return 'team';
      if (el.id === 'svc-shows') return 'shows';
      if (el.id === 'svc-about') return 'about';
      if (/svc-more/.test(cls)) return 'more';
      if (/legal-lead/.test(cls)) return 'lead';
      if (el.matches('.mcard')) return glance('show', head);
      if (el.matches('.ecard, .ncard, .card')) return glance('card', head);
      if (el.matches('.all-group')) return glance('month', head);
      for (const [re, k] of WORDS) if (re.test(head)) return k;
      return glance('part', head);
    }
    // never a joke on a sacred title: a show or card about one gets a line without its title; a part, none
    const SACRED = /الله|ربنا|يسوع|المسيح|المخل|العذراء|مريم|الصليب|قداس|صلا|تسبح|ترنيم|مديح|قديس|شهيد|كنيس|القيامة|الميلاد|الآلام|الإنجيل|المقدس|أبونا|الأنبا|البابا|الرب/;
    const clean = t => String(t || '').replace(/[^\p{L}\p{N}\s–\-]/gu, '').replace(/\s+/g, ' ').trim();
    function glance(sub, head) {
      const t = clean(head).slice(0, 40);
      if (!t) return null;
      if (SACRED.test(t)) return sub === 'part' || sub === 'month' ? null : { k: sub + ':' + t, sub };
      return { k: sub + ':' + t, sub: sub === 'part' || sub === 'month' ? sub : sub + 'T', title: t };
    }
    const spoken = new Set();
    let scrolledAt = 0, here = null, hereSince = 0;
    addEventListener('scroll', () => { if (Math.abs(scrollY) > 40) scrolledAt = Date.now(); }, { passive: true });
    setInterval(() => {
      const L = window.OrdisLines, p = L && L.PAGES[widget.page];
      if (!L || widget.mood === 'calm' || (p && (p.noNag || p.noSpots)) || document.hidden || Date.now() - scrolledAt > 9000) { here = null; return; }
      // the smallest part not yet talked about that crosses the middle of the screen (side by side: each in turn)
      const mid = innerHeight * 0.5;
      let best = null, bestH = Infinity;
      for (const el of document.querySelectorAll('[data-area], main section, main article, main .all-group')) {
        if (mine(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.height < 60 || r.top > mid || r.bottom < mid || r.height >= bestH) continue;
        const s = spotOf(el), k = s && (typeof s === 'string' ? s : s.k);
        if (k && !spoken.has(k)) { best = { el, k, s }; bestH = r.height; }
      }
      if (!best) { here = null; return; }
      if (!here || here.k !== best.k) { here = best; hereSince = Date.now(); return; }
      if (Date.now() - hereSince < 1300 || spoken.has(here.k)) return;
      const r = here.el.getBoundingClientRect();
      let said;
      if (here.k === 'support') said = person(here.el.matches('[data-area="support"]') ? here.el : (here.el.querySelector('[data-area="support"]') || here.el), 'dev');
      else if (here.k === 'contacts') said = person(here.el, 'leader');
      else if (typeof here.s === 'object') said = N('spot', { sub: here.s.sub, title: here.s.title, name: here.s.name, x: r.left + r.width / 2 });
      else said = N('spot', { sub: here.k, x: r.left + r.width / 2 });
      if (said) spoken.add(here.k);
    }, 500);

    /* «حكاية كنيستنا» (owner 2026-12-11): the page is calm, so the spots above stay quiet there; here he follows its
       parts and its fathers instead, with a quiet line each (lines.js CALM.churchSpot), once per page view */
    const CH = [[/شفيع كنيستنا وشفيع/, 'patrons'], [/أبي سيفين/, 'mercurius'], [/أثناسيوس/, 'athanasius'], [/كنيستنا عبر السنين|هنا بدأت الحكاية/, 'story'],
      [/تدشين/, 'altar'], [/جولة في كنيستنا/, 'today'], [/أفراح/, 'weddings'], [/وجوه وذكريات/, 'people'], [/آباؤنا الرعاة/, 'shepherds'],
      [/مكاريوس/, 'makarios'], [/ثاؤفيلس/, 'theophilus'], [/إيلاريون/, 'ilarion'], [/^آباء كنيستنا/, 'fathers'], [/إبراهيم/, 'ibrahim'], [/إسحاق/, 'ishaq'],
      [/أنجيلوس/, 'angelos'], [/فيلوباتير روماني/, 'philopater'], [/محطات/, 'years'], [/حكاية أب/, 'film'], [/ذاكرة نحفظها/, 'keep'], [/صورة قديمة/, 'share']];
    const chSaid = new Set();
    let chHere = null, chSince = 0;
    setInterval(() => {
      if (widget.page !== 'our-church' || document.hidden || Date.now() - scrolledAt > 9000) { chHere = null; return; }
      let best = null;
      for (const hd of document.querySelectorAll('main h2, main h3')) {
        if (mine(hd)) continue;
        const r = hd.getBoundingClientRect();
        if (r.top < innerHeight * .22 || r.top > innerHeight * .62 || !r.width) continue;
        const t = hd.textContent.trim();
        const hit = CH.find(([re]) => re.test(t));
        if (hit && !chSaid.has(hit[1])) { best = { k: hit[1], x: r.left + r.width / 2 }; break; }
      }
      if (!best) { chHere = null; return; }
      if (!chHere || chHere.k !== best.k) { chHere = best; chSince = Date.now(); return; }
      if (Date.now() - chSince < 1200) return;
      if (N('churchSpot', { sub: chHere.k, x: chHere.x })) chSaid.add(chHere.k);
    }, 600);

    /* the opening (intro-card.js, .ic): his reaction to each of its buttons, and to the welcome's two buttons
       appearing */
    const introKind = b => {
      const t = (b.textContent + ' ' + (b.getAttribute('aria-label') || '')).trim();
      if (/تخط/.test(t)) return 'skip';
      if (/اعمل حساب/.test(t)) return 'join';
      if (/ادخل الموقع/.test(t)) return 'enter';
      if (/ادخل|اللوجو/.test(t)) return 'logo';
      return 'any';
    };
    const onIntroBtn = e => {
      if (mine(e.target)) return;
      const b = e.target.closest && e.target.closest('.ic button, .ic [role="button"]');
      if (b) N('introBtn', { sub: introKind(b), x: b.getBoundingClientRect().left + b.offsetWidth / 2 });
    };
    document.addEventListener('pointerdown', onIntroBtn, true);
    let introHoverT = 0;
    document.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest && e.target.closest('.ic button, .ic [role="button"]');
      clearTimeout(introHoverT);
      if (b) introHoverT = setTimeout(() => onIntroBtn(e), 700);
    }, true);
    if (document.querySelector('.ic') || document.documentElement.hasAttribute('data-intro')) {
      const ctaMo = new MutationObserver(() => {
        const c = document.querySelector('.ic__cta.is-on');
        if (c) { ctaMo.disconnect(); N('introChoice', { x: c.getBoundingClientRect().left + c.offsetWidth / 2 }); }
        else if (!document.documentElement.hasAttribute('data-intro')) ctaMo.disconnect();   // only while the opening is on
      });
      ctaMo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    /* late at night, once per visit */
    const hr = new Date().getHours();
    if ((hr >= 23 || hr < 5)) setTimeout(() => { try { if (sessionStorage.getItem('ordis-night')) return; sessionStorage.setItem('ordis-night', '1'); } catch {} N('night'); }, 14000);
  }

  // for checking from the console: what he hears right now
  const hearing = () => [...tracks].map(s => ({ dur: Math.round(s.buffer.duration), state: s.context.state, loud: loud(s) }));
  window.OrdisSenses = { attach, linkKind, hearing };
})();
