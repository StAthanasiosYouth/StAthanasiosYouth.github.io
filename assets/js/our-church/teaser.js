// P7 (owner 2026-12-02): as the curtains open on «حكاية أب», the teaser plays inside the screen (our typed opening, then
// the film's real ME Sat promo, ending on the stairs to the sky), and the sky turns into the film's cover: the light
// settles into the cover, the play button rises. By itself once per visit of the page.
// Tap the teaser (or «تخطَّ») → the cover at once. Leaves the screen → the cover. Reduced motion / Save-Data → it does not
// start by itself. The family logo on the cover is a button: it plays the promo again (owner: for whoever was moved by it).
// Sound: on if the visitor has already tapped the page (the entrance button, or the logo), else muted with a sound button.
// The cuts: tools/teaser.mjs.
export function mountTeaser(player, film, section) {
  const root = player.root;
  const stage = root.querySelector('[data-stage]');
  if (!stage || !film.teaser) return;
  const saveData = navigator.connection && navigator.connection.saveData;
  const auto = !matchMedia('(prefers-reduced-motion: reduce)').matches && !saveData;
  const small = matchMedia('(max-width: 760px)').matches || /(^|-)(2g|3g)$/.test(navigator.connection?.effectiveType || '');
  const wrap = document.createElement('div');
  wrap.className = 'ak-tz';
  wrap.hidden = true;
  wrap.innerHTML = `<video class="ak-tz__v" muted playsinline preload="none" disablepictureinpicture${film.teaser.first ? ` poster="${film.teaser.first}"` : ''} src="${small ? film.teaser.sd : film.teaser.hd}"></video>
    <i class="ak-tz__line" aria-hidden="true"></i>
    <button class="ak-tz__snd" type="button" data-tz-snd aria-label="تشغيل الصوت"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path class="ak-tz__on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="ak-tz__off" d="m16 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
    <button class="ak-tz__skip" type="button" data-tz-skip>تخطَّ<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  stage.append(wrap);
  // while it waits to play by itself, its first frame (dark, before our logo rises) already fills the screen behind the
  // curtains: the cover is seen only after the teaser (owner 2026-12-02)
  if (auto) { wrap.hidden = false; wrap.classList.add('is-pre'); root.classList.add('is-tz-pre'); }
  const v = wrap.querySelector('video');
  let state = 'wait', vis = false, gone = 0, end = 0, ran = false;   // wait → play → out → done (→ play again from the logo)

  // the family logo becomes the «watch the promo again» button
  const img = root.querySelector('.fp-mark');
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'fp-mark ak-again';
  again.setAttribute('aria-label', 'شاهد البرومو مرة أخرى');
  again.title = 'شاهد البرومو';
  img.replaceWith(again);
  img.className = 'ak-again__logo';
  again.append(img);
  again.insertAdjacentHTML('beforeend', '<i class="ak-again__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></i>');

  const paintSound = () => { wrap.classList.toggle('is-loud', !v.muted); wrap.querySelector('[data-tz-snd]').setAttribute('aria-label', v.muted ? 'تشغيل الصوت' : 'كتم الصوت'); };
  const finish = (fast) => {
    if (state === 'wait' && wrap.classList.contains('is-pre')) { state = 'play'; root.classList.remove('is-tz-pre'); wrap.classList.remove('is-pre'); wrap.classList.add('is-on'); }   // tapped or failed before it began
    if (state !== 'play') return;
    state = 'out';
    root.classList.add('is-tz-out');
    root.classList.remove('is-tz', 'is-tz-mark');
    const fade = () => { const k = Math.max(0, v.volume - 0.08); v.volume = k; if (k > 0 && !v.paused) setTimeout(fade, 60); else v.pause(); };
    fade();
    end = setTimeout(() => { state = 'done'; wrap.hidden = true; root.classList.remove('is-tz-out'); root.classList.add('is-tz-done'); }, fast ? 900 : 1700);
  };
  const start = (byHand) => {
    if (state === 'play' || state === 'out' || root.classList.contains('is-started')) return;
    if (!byHand && (state !== 'wait' || !vis || ran)) return;
    clearTimeout(end);
    state = 'play'; ran = true;
    wrap.hidden = false; wrap.classList.remove('is-on');
    if (byHand) { wrap.classList.remove('is-pre'); root.classList.remove('is-tz-pre'); }   // seen only once the first frame really plays: no black blink
    root.classList.remove('is-tz-out', 'is-tz-done');
    if (v.preload !== 'auto') { v.preload = 'auto'; }
    try { v.currentTime = 0; } catch { /* not loaded yet: it starts at 0 anyway */ }
    v.volume = 1;
    v.muted = !(byHand || (navigator.userActivation && navigator.userActivation.hasBeenActive));
    paintSound();
    v.play().catch(() => { v.muted = true; paintSound(); return v.play(); }).catch(() => finish(true));
  };
  v.addEventListener('timeupdate', () => {
    if (state === 'play' && v.duration && v.currentTime >= v.duration - 1.1) finish(false);
    wrap.style.setProperty('--k', v.duration ? (v.currentTime / v.duration).toFixed(3) : 0);
    root.classList.toggle('is-tz-mark', state === 'play' && v.currentTime > 3.4);   // our logo at the side once our opening is over
  });
  v.addEventListener('playing', () => { if (state === 'play') { root.classList.add('is-tz'); wrap.classList.add('is-on'); wrap.classList.remove('is-pre'); root.classList.remove('is-tz-pre'); } });
  v.addEventListener('ended', () => finish(false));
  v.addEventListener('error', () => { if (state === 'play' || wrap.classList.contains('is-pre')) finish(true); });
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-tz-snd]')) { v.muted = !v.muted; if (!v.muted) v.volume = 1; paintSound(); return; }
    finish(true);
  });
  again.addEventListener('click', e => { e.stopPropagation(); start(true); });
  root.addEventListener('fp:chapter', () => { if (root.classList.contains('is-started')) finish(true); });

  // fetch it as the section comes near; play it once the curtains have begun to part; stop it when it leaves
  if (auto) {
    const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { v.preload = 'auto'; v.load(); near.disconnect(); } }, { rootMargin: '120% 0px' });
    near.observe(section);
  }
  // it starts only when the screen is well in view AND the visitor has stopped scrolling for a moment, so the first
  // second (our logo) is never missed while the page is still moving (owner 2026-12-02)
  let lastScroll = 0, settling = 0;
  addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
  const settle = wait => { clearTimeout(settling); settling = setTimeout(function again() { if (!vis || state !== 'wait') return; if (performance.now() - lastScroll < 450) { settling = setTimeout(again, 150); return; } start(false); }, wait); };
  const seen = new IntersectionObserver(es => es.forEach(e => {
    vis = e.isIntersecting && e.intersectionRatio >= 0.75;
    if (auto && vis && state === 'wait') settle(section.classList.contains('in') ? 900 : 1300);
    else if (!e.isIntersecting && state === 'play') { clearTimeout(gone); gone = setTimeout(() => { if (!vis && state === 'play') finish(true); }, 700); }
  }), { threshold: [0, 0.75] });
  seen.observe(stage);
}
