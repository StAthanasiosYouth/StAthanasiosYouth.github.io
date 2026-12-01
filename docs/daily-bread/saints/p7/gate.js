/*
 * P7 rev. 2 — the entrance of «حول كنيستنا» (owner 2026-12-02: «دخلة مميزة… أصوات من الفيديوهات والتسابيح»).
 * A dark veil, the church's seal, «ادخل كنيستنا». The tap (sound only after a tap, the site's rule) starts the opening of
 * Abu Sefein's hymn (the recording the owner chose in P5, assets/media/bread/mercurius-open): its words light up one by
 * one as they are sung, the gold arch draws itself, then the veil opens onto the banner and the title rises.
 * Words and times are the recording's own (P5, faster-whisper). «تخطّى» at any moment. Reduced motion: no animation.
 * Once seen (localStorage), the next visits get a 2-second version without sound.
 *   runGate({ hold })   hold = seconds: frozen at that moment, for the screenshots
 */
const A = p => new URL(`../../../../${p}`, import.meta.url).href;
const FROM = 3.65, END = 21.85;
const LINES = [
  [['تعالوا', 4.05], ['نتهلل', 5.03], ['بالألحان', 6.53]], [['ونرتل', 8.11], ['للفادي', 9.93], ['الديان', 11.15]],
  [['في', 12.47], ['عيد', 12.87], ['الشهيد', 13.31], ['بطل', 14.87], ['الإيمان', 15.43]], [['فيلوباتير', 16.81], ['مرقوريوس', 19.15]]
];

export function runGate({ hold = null } = {}) {
  return new Promise(done => {
    const html = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const g = document.createElement('div');
    g.className = 'ak-gate';
    g.innerHTML = `<div class="ak-gate__veil"></div>
      <svg class="ak-gate__arch" viewBox="0 0 600 700" aria-hidden="true"><path pathLength="1" d="M40 700V300C40 150 160 40 300 40s260 110 260 260v400"/><path pathLength="1" d="M62 700V302C62 166 170 62 300 62s238 104 238 240v398"/></svg>
      <div class="ak-gate__c">
        <img class="ak-gate__seal" src="${A('assets/img/bread/church-logo-256.webp')}" alt="" width="132" height="132">
        <p class="ak-gate__k">كنيسة الشهيد العظيم أبي سيفين · سفاجا</p>
        <div class="ak-gate__hymn" aria-hidden="true">${LINES.map(l => `<p>${l.map(([w, s]) => `<span data-s="${s}">${w}</span>`).join(' ')}</p>`).join('')}</div>
        <button class="ak-gate__go" type="button"><span>ادخل كنيستنا</span><small>بصوت المديح · شغّل الصوت</small></button>
      </div>
      <button class="ak-gate__skip" type="button">تخطّى</button>`;
    document.body.append(g);
    html.classList.add('ak-gated');
    const words = [...g.querySelectorAll('[data-s]')];
    let audio = null, t0 = 0, raf = 0, ended = false;
    const paint = t => {   // t = the recording's own seconds
      g.style.setProperty('--p', Math.min(1, Math.max(0, (t - FROM) / (END - FROM))));
      for (const w of words) { const s = Number(w.dataset.s); w.classList.toggle('is-sung', t >= s); w.classList.toggle('is-now', t >= s && t < s + 1.1); }
      g.querySelectorAll('.ak-gate__hymn p').forEach(p => p.classList.toggle('is-on', [...p.children].some(w => w.classList.contains('is-sung'))));
    };
    function finish() {
      if (ended) return; ended = true;
      cancelAnimationFrame(raf);
      if (audio) { const a = audio; const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.08); if (a.volume <= 0.02) { clearInterval(fade); a.pause(); } }, 60); }
      try { localStorage.setItem('ak:gate', '1'); } catch { /* */ }
      g.classList.add('is-open'); html.classList.remove('ak-gated'); html.classList.add('ak-rise');
      setTimeout(() => { g.remove(); done(); }, reduced ? 0 : 1300);
    }
    function play() {
      g.classList.add('is-playing');
      const ext = document.createElement('audio').canPlayType('audio/ogg; codecs=opus') ? '.opus' : '.m4a';
      audio = new Audio(A('assets/media/bread/mercurius-open' + ext));
      audio.volume = 0.85;
      t0 = performance.now();
      audio.play().catch(() => { audio = null; });
      const tick = () => {
        const t = audio && !audio.paused ? FROM + audio.currentTime : FROM + (performance.now() - t0) / 1000;
        paint(t);
        if (t >= END - 0.1) { setTimeout(finish, 500); return; }
        raf = requestAnimationFrame(tick);
      };
      tick();
    }
    g.querySelector('.ak-gate__go').addEventListener('click', play);
    g.querySelector('.ak-gate__skip').addEventListener('click', finish);
    if (hold != null) { g.classList.add('is-playing'); paint(FROM + hold); return done(); }
    let seen = false; try { seen = localStorage.getItem('ak:gate') === '1'; } catch { /* */ }
    if (reduced || seen) { g.classList.add('is-short'); setTimeout(finish, reduced ? 0 : 1600); }
  });
}
