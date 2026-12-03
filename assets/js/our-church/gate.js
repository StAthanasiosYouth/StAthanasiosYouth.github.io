/*
 * P7 rev. 4 — the entrance of «حول كنيستنا» (owner 2026-12-02, after rev. 3): every visit, no skip. «ادخل كنيستنا» (sound
 * needs a tap: the browsers' rule) starts the opening of Abu Sefein's hymn. The words are simply written as they are
 * sung, line under line. Around us, our church's own moments appear faintly one after another and stay, all together:
 * the cymbals, the youth's Tasbeha, the candles, Fr Ibrahim praising with the youth, the people standing in praise.
 * At «فيلوباتير مرقوريوس» the saint himself comes slowly out of the light. Then the light opens onto the cover.
 * Reduced motion: the words and the cover, no movement.
 * Owner 2026-12-03: a double tap anywhere skips it («للتخطي اضغط مرتين», bottom right); the entrance then fades away
 * softly onto the page (the hymn fades too), never a cut.
 *   runGate({ hold })   hold = seconds after the tap: frozen there, for the screenshots
 */
const A = p => new URL(`../../../${p}`, import.meta.url).href;
const V = p => A(`assets/media/our-church/intro/${p}`);
const FROM = 3.65, END = 21.9, SAINT = 16.7, COVER = 21.2, BLOOM = 99;   // owner 2026-12-02: the page opens as the hymn ends
const LINES = [
  [['تعالوا', 4.05], ['نتهلل', 5.03], ['بالألحان', 6.53]], [['ونرتل', 8.11], ['للفادي', 9.93], ['الديان', 11.15]],
  [['في', 12.47], ['عيد', 12.87], ['الشهيد', 13.31], ['بطل', 14.87], ['الإيمان', 15.43]], [['فيلوباتير', 16.81], ['مرقوريوس', 19.15]]
];
/* our moments around us: [clip, when it appears (recording seconds), where] */
const MOMENTS = [
  ['c4', 4.1, 'ibrahim'], ['c1', 5.8, 'left'], ['c8', 7.6, 'right'], ['c6', 9.4, 'low1'], ['c7', 11.2, 'low2']
];

export function runGate({ hold = null } = {}) {
  return new Promise(done => {
    const html = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const g = document.createElement('div');
    g.className = 'ak-gate';
    g.innerHTML = `<div class="ak-gate__veil"></div>
      <div class="ak-gate__moments" aria-hidden="true">${MOMENTS.map(([c, , pos], i) => `<video class="ak-gate__m ak-gate__m--${pos}" data-m="${i}" src="${V(c + '.mp4')}" muted playsinline preload="none" poster="${V(c + '.jpg')}"></video>`).join('')}</div>
      <div class="ak-gate__saint" aria-hidden="true"><span class="ak-gate__halo"></span><img src="${V('../abusefein-full.webp')}" alt=""></div>
      <div class="ak-gate__c">
        <img class="ak-gate__seal" src="${A('assets/img/bread/church-logo-256.webp')}" alt="" width="132" height="132">
        <p class="ak-gate__k">كنيسة الشهيد العظيم أبي سيفين · سفاجا</p>
        <button class="ak-gate__go" type="button"><span>ادخل إلى كنيستنا</span></button>
      </div>
      <div class="ak-gate__words" aria-hidden="true">${LINES.map((l, i) => `<p${i === 3 ? ' class="ak-gate__name"' : ''}>${l.map(([w, s]) => `<span data-s="${s}">${w}</span>`).join(' ')}</p>`).join('')}</div>
      <span class="ak-gate__light" aria-hidden="true"></span>
      <p class="ak-gate__skip" aria-hidden="true">للتخطي اضغط مرتين</p>`;
    document.body.append(g);
    html.classList.add('ak-gated');
    // no scrolling under the entrance (owner 2026-12-02): wheel, touch and the scrolling keys are held while it plays
    const KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);
    const stopScroll = e => { if (e.type !== 'keydown' || (KEYS.has(e.key) && !e.target.closest?.('button'))) e.preventDefault(); };
    for (const t of ['wheel', 'touchmove', 'keydown']) addEventListener(t, stopScroll, { passive: false });
    const release = () => { for (const t of ['wheel', 'touchmove', 'keydown']) removeEventListener(t, stopScroll, { passive: false }); removeEventListener('pageshow', onPageShow); };
    scrollTo(0, 0);
    const vids = [...g.querySelectorAll('video')];
    const words = [...g.querySelectorAll('[data-s]')];
    const button = g.querySelector('.ak-gate__go');
    const sources = [A('assets/media/bread/mercurius-open.m4a'), A('assets/media/bread/mercurius-open.opus')];
    let source = 0;
    let audio = hold == null ? new Audio(sources[source]) : null;
    if (audio) audio.preload = 'auto';
    if (hold == null && navigator.serviceWorker?.getRegistration) {
      navigator.serviceWorker.getRegistration('/').then(reg => reg?.update?.()).catch(() => {});
    }
    let raf = 0, ended = false, starting = false, started = false;
    function paint(t) {   // t = the recording's own seconds
      for (const w of words) w.classList.toggle('is-in', t >= Number(w.dataset.s) - 0.05);
      MOMENTS.forEach(([, at], i) => { const on = t >= at; if (on && !vids[i].classList.contains('is-in')) { vids[i].classList.add('is-in'); if (hold == null) vids[i].play().catch(() => {}); } });
      g.classList.toggle('is-saint', t >= SAINT);
      g.classList.toggle('is-cover', t >= COVER);
      if (t >= COVER) html.classList.add('ak-risen');
      g.classList.toggle('is-bloom', t >= BLOOM);
    }
    function finish(skip = false) {
      if (ended) return; ended = true;
      if (skip) {   // a double tap: the page rises under it and the entrance fades away slowly
        cancelAnimationFrame(raf);
        if (audio) { const a = audio; const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.05); if (a.volume <= 0.02) { clearInterval(fade); a.pause(); } }, 60); }
        html.classList.add('ak-risen', 'ak-skip-ready'); html.classList.remove('ak-gated'); release();
        g.classList.add('is-skip');
        setTimeout(() => { vids.forEach(v => v.pause()); g.remove(); html.classList.remove('ak-skip-ready'); done(); }, reduced ? 0 : 500);
        return;
      }
      cancelAnimationFrame(raf);
      if (audio) { const a = audio; const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.06); if (a.volume <= 0.02) { clearInterval(fade); a.pause(); } }, 70); }
      g.classList.add('is-open'); html.classList.remove('ak-gated'); release();
      setTimeout(() => { vids.forEach(v => v.pause()); g.remove(); done(); }, reduced ? 0 : 700);
    }
    function tick() {
      if (ended || !audio) return;
      const t = FROM + audio.currentTime;
      paint(t);
      if (t >= END - 0.15) { finish(); return; }
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (starting || started || ended) return;
      starting = true;
      button.disabled = true;
      button.querySelector('span').textContent = 'جارٍ تشغيل الصوت…';
      if (audio.error) audio.load();
      audio.volume = 0.9;
      audio.play().then(() => {
        if (ended) { audio.pause(); return; }
        starting = false;
        started = true;
        g.classList.add('is-playing');
        tick();
      }).catch(error => {
        if (ended) return;
        if (source === 0 && error.name !== 'NotAllowedError') {
          source = 1;
          audio = new Audio(sources[source]);
          audio.preload = 'auto';
          starting = false;
          play();
          return;
        }
        starting = false;
        button.disabled = false;
        button.querySelector('span').textContent = 'الصوت ما اشتغلش — اضغط للمحاولة';
      });
    }
    button.addEventListener('click', play);
    // If restored from bfcache while the gate was still active, reset to a fresh clickable state
    const onPageShow = e => {
      if (!e.persisted || ended || !g.isConnected) return;
      cancelAnimationFrame(raf);
      starting = false;
      started = false;
      button.disabled = false;
      button.querySelector('span').textContent = 'ادخل إلى كنيستنا';
      g.classList.remove('is-playing', 'is-saint', 'is-cover', 'is-bloom');
      words.forEach(w => w.classList.remove('is-in'));
      vids.forEach(v => { v.pause(); v.classList.remove('is-in'); });
      if (audio) { audio.pause(); try { audio.currentTime = 0; } catch { /* */ } }
    };
    addEventListener('pageshow', onPageShow);
    let lastTap = 0;   // two taps (or clicks) within 350 ms, anywhere on the entrance
    if (hold == null) g.addEventListener('pointerup', e => { if (e.button > 0) return; const now = performance.now(); if (now - lastTap < 350) finish(true); lastTap = now; });
    if (hold != null) {
      g.classList.add('is-playing', 'is-held');
      paint(FROM + hold);
      vids.forEach(v => v.load());
      Promise.all(vids.map(v => new Promise(r => (v.readyState >= 2 ? r() : v.addEventListener('loadeddata', r, { once: true }))))).then(() => done());
    }
  });
}
