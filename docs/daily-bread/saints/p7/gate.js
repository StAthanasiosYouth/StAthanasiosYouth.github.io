/*
 * P7 rev. 3 — the entrance of «حول كنيستنا» (owner 2026-12-02: every visit, no skip; the youth's own videos under the
 * hymn, easing in, never popping). «ادخل كنيستنا» (sound needs a tap: the browsers' rule) starts the opening of Abu
 * Sefein's hymn (the recording the owner chose in P5). Each line of the hymn has its moment from our church: the cymbals,
 * the Tasbeha of the youth, the candles, Fr Ibrahim praising with the youth. Each one dissolves into the next inside a
 * gold arch that draws itself, the words light up as they are sung, and at the name the arch fills with light and opens
 * onto the cover, the gold title rising. Reduced motion: the words and the cover, no movement.
 *   runGate({ hold })   hold = seconds: frozen at that moment, for the screenshots
 */
const A = p => new URL(`../../../../${p}`, import.meta.url).href;
const V = p => new URL(`local/intro/${p}`, import.meta.url).href;
const FROM = 3.65, END = 21.85;
const LINES = [
  { clip: 'c1', at: 4.05, w: [['تعالوا', 4.05], ['نتهلل', 5.03], ['بالألحان', 6.53]] },
  { clip: 'c2', at: 8.11, w: [['ونرتل', 8.11], ['للفادي', 9.93], ['الديان', 11.15]] },
  { clip: 'c3', at: 12.47, w: [['في', 12.47], ['عيد', 12.87], ['الشهيد', 13.31], ['بطل', 14.87], ['الإيمان', 15.43]] },
  { clip: 'c4', at: 16.81, w: [['فيلوباتير', 16.81], ['مرقوريوس', 19.15]] }
];
const BLOOM = 20.4;   // the light fills the arch, then opens onto the cover

export function runGate({ hold = null } = {}) {
  return new Promise(done => {
    const html = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const g = document.createElement('div');
    g.className = 'ak-gate';
    g.innerHTML = `<div class="ak-gate__veil"></div><span class="ak-gate__leak" aria-hidden="true"></span>
      <div class="ak-gate__win" aria-hidden="true">
        ${LINES.map((l, i) => `<video class="ak-gate__v" data-v="${i}" src="${V(l.clip + '.mp4')}" muted playsinline preload="auto" poster="${V(l.clip + '.jpg')}"></video>`).join('')}
        <span class="ak-gate__vig"></span><span class="ak-gate__bloom"></span>
        <svg class="ak-gate__arch" viewBox="0 0 300 400" preserveAspectRatio="none"><path pathLength="1" d="M4 398V150C4 70 68 4 150 4s146 66 146 146v248"/><path pathLength="1" d="M16 398V152C16 79 76 16 150 16s134 63 134 136v246"/></svg>
      </div>
      <div class="ak-gate__c">
        <img class="ak-gate__seal" src="${A('assets/img/bread/church-logo-256.webp')}" alt="" width="132" height="132">
        <p class="ak-gate__k">كنيسة الشهيد العظيم أبي سيفين · سفاجا</p>
        <button class="ak-gate__go" type="button"><span>ادخل كنيستنا</span><small>بصوت المديح</small></button>
      </div>
      <div class="ak-gate__hymn" aria-hidden="true">${LINES.map((l, i) => `<p data-l="${i}">${l.w.map(([w, s]) => `<span data-s="${s}">${w}</span>`).join(' ')}</p>`).join('')}</div>`;
    document.body.append(g);
    html.classList.add('ak-gated');
    const vids = [...g.querySelectorAll('video')];
    const words = [...g.querySelectorAll('[data-s]')];
    const lines = [...g.querySelectorAll('[data-l]')];
    let audio = null, t0 = 0, raf = 0, ended = false, shown = -1;
    function paint(t) {   // t = the recording's own seconds
      g.style.setProperty('--p', Math.min(1, Math.max(0, (t - FROM) / (BLOOM - FROM))));
      for (const w of words) { const s = Number(w.dataset.s); w.classList.toggle('is-sung', t >= s); w.classList.toggle('is-now', t >= s && t < s + 1.1); }
      let k = -1; LINES.forEach((l, i) => { if (t >= l.at - 0.35) k = i; });
      lines.forEach((p, i) => p.classList.toggle('is-on', i === k));
      if (k !== shown) {
        shown = k;
        vids.forEach((v, i) => { v.classList.toggle('is-on', i === k); if (i === k && hold == null) { v.currentTime = 0.2; v.play().catch(() => {}); } });
      }
      g.classList.toggle('is-bloom', t >= BLOOM);
    }
    function finish() {
      if (ended) return; ended = true;
      cancelAnimationFrame(raf);
      if (audio) { const a = audio; const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.06); if (a.volume <= 0.02) { clearInterval(fade); a.pause(); } }, 70); }
      g.classList.add('is-open'); html.classList.remove('ak-gated');
      setTimeout(() => { vids.forEach(v => v.pause()); g.remove(); done(); }, reduced ? 0 : 1500);
    }
    function play() {
      g.classList.add('is-playing');
      const ext = document.createElement('audio').canPlayType('audio/ogg; codecs=opus') ? '.opus' : '.m4a';
      audio = new Audio(A('assets/media/bread/mercurius-open' + ext));
      audio.volume = 0.9;
      t0 = performance.now();
      audio.play().catch(() => { audio = null; });
      vids.forEach(v => v.load());
      const tick = () => {
        const t = audio && !audio.paused ? FROM + audio.currentTime : FROM + (performance.now() - t0) / 1000;
        paint(t);
        if (t >= END - 0.15) { finish(); return; }
        raf = requestAnimationFrame(tick);
      };
      tick();
    }
    g.querySelector('.ak-gate__go').addEventListener('click', play);
    if (hold != null) {   // the shots: the moment <hold> seconds after the tap
      g.classList.add('is-playing');
      const t = FROM + hold;
      LINES.forEach((l, i) => { if (t >= l.at - 0.35) { vids[i].currentTime = Math.min(3, t - l.at + 0.6); } });
      paint(t);
      Promise.all(vids.map(v => new Promise(r => (v.readyState >= 2 ? r() : v.addEventListener('loadeddata', r, { once: true }))))).then(() => done());
    }
  });
}
