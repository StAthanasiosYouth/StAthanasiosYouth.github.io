// P7 (owner 2026-12-02): as the curtains open on «حكاية أب», a 13-second teaser cut from the film itself plays inside the
// screen (our family's logo first, then the film's strongest moments, ending on the stairs to the sky), and the sky
// turns into the film's cover: the light settles into the cover, the play button rises. Once per visit of the page.
// Tap the teaser (or «تخطَّ») → the cover at once. Leaves the screen → the cover. Reduced motion / Save-Data → no teaser.
// Sound: on if the visitor has already tapped the page (the entrance button), else muted with a «الصوت» button.
// The cuts: tools/teaser.mjs.
export function mountTeaser(player, film, section) {
  const stage = player.root.querySelector('[data-stage]');
  if (!stage || !film.teaser) return;
  const saveData = navigator.connection && navigator.connection.saveData;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || saveData) return;
  const small = matchMedia('(max-width: 760px)').matches || /(^|-)(2g|3g)$/.test(navigator.connection?.effectiveType || '');
  const wrap = document.createElement('div');
  wrap.className = 'ak-tz';
  wrap.innerHTML = `<video class="ak-tz__v" muted playsinline preload="none" disablepictureinpicture src="${small ? film.teaser.sd : film.teaser.hd}"></video>
    <i class="ak-tz__line" aria-hidden="true"></i>
    <button class="ak-tz__snd" type="button" data-tz-snd aria-label="تشغيل الصوت"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path class="ak-tz__on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="ak-tz__off" d="m16 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
    <button class="ak-tz__skip" type="button" data-tz-skip>تخطَّ<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  stage.append(wrap);
  const v = wrap.querySelector('video');
  const root = player.root;
  let state = 'wait', vis = false, gone = 0;   // wait → play → out → done

  const paintSound = () => { wrap.classList.toggle('is-loud', !v.muted); wrap.querySelector('[data-tz-snd]').setAttribute('aria-label', v.muted ? 'تشغيل الصوت' : 'كتم الصوت'); };
  const finish = (fast) => {
    if (state === 'out' || state === 'done') return;
    state = 'out';
    root.classList.add('is-tz-out');
    root.classList.remove('is-tz');
    const fade = () => { const k = Math.max(0, v.volume - 0.08); v.volume = k; if (k > 0 && !v.paused) setTimeout(fade, 60); else v.pause(); };
    fade();
    setTimeout(() => { state = 'done'; wrap.remove(); root.classList.remove('is-tz-out'); root.classList.add('is-tz-done'); }, fast ? 900 : 1700);
  };
  const start = () => {
    if (state !== 'wait' || !vis || root.classList.contains('is-started')) return;
    state = 'play';
    root.classList.add('is-tz');
    v.muted = !(navigator.userActivation && navigator.userActivation.hasBeenActive);
    paintSound();
    v.play().catch(() => { v.muted = true; paintSound(); return v.play(); }).catch(() => finish(true));
  };
  v.addEventListener('timeupdate', () => {
    if (state === 'play' && v.duration && v.currentTime >= v.duration - 1.1) finish(false);
    wrap.style.setProperty('--k', v.duration ? (v.currentTime / v.duration).toFixed(3) : 0);
    root.classList.toggle('is-tz-mark', state === 'play' && v.currentTime > 3.4);   // our logo at the side once our opening is over
  });
  v.addEventListener('ended', () => finish(false));
  v.addEventListener('error', () => { if (state === 'play') finish(true); else { state = 'done'; wrap.remove(); } });
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-tz-snd]')) { v.muted = !v.muted; if (!v.muted) v.volume = 1; paintSound(); return; }
    finish(true);
  });
  root.addEventListener('fp:chapter', () => { if (root.classList.contains('is-started')) finish(true); });

  // fetch it as the section comes near; play it once the curtains have begun to part; stop it when it leaves
  const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { v.preload = 'auto'; v.load(); near.disconnect(); } }, { rootMargin: '120% 0px' });
  near.observe(section);
  const seen = new IntersectionObserver(es => es.forEach(e => {
    vis = e.isIntersecting && e.intersectionRatio >= 0.55;
    if (e.isIntersecting && e.intersectionRatio >= 0.55 && state === 'wait') setTimeout(start, section.classList.contains('in') ? 900 : 1300);
    else if (!e.isIntersecting && state === 'play') { clearTimeout(gone); gone = setTimeout(() => { if (!vis && state === 'play') finish(true); }, 700); }
  }), { threshold: [0, 0.55] });
  seen.observe(stage);
}
