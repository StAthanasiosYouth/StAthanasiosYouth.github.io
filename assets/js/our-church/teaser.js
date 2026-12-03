// P7 (owner 2026-12-02): as the curtains open on «حكاية أب», the teaser plays inside the screen (our typed opening, then
// the film's real ME Sat promo, ending on the stairs to the sky), and the sky turns into the film's cover: the light
// settles into the cover, the play button rises. By itself once per visit of the page.
// Tap the teaser (or «تخطَّ») → the cover at once. Leaves the screen → the cover. Reduced motion / Save-Data → it does not
// start by itself. The family logo on the cover is a button: it plays the promo again (owner: for whoever was moved by it).
// Owner 2026-12-03: the logo plays the promo at any time, also once the film has begun; if the film is playing it asks
// first («سيتم تشغيل البرومو…»), and when the promo ends the film is back where it was (playing again if it was).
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
  let state = 'wait', vis = false, end = 0, ran = false;   // wait → play → out → done (→ play again from the logo)
  let volumeFrame = 0, volumeTarget = 1;
  const stopVolumeRamp = () => { cancelAnimationFrame(volumeFrame); volumeFrame = 0; };
  const rampVolume = (target, duration) => {
    if (volumeTarget === target) return;
    stopVolumeRamp();
    volumeTarget = target;
    const from = v.volume, begun = performance.now();
    const step = now => {
      if (state !== 'play') return;
      const progress = Math.min(1, (now - begun) / duration);
      const ease = progress * progress * (3 - 2 * progress);
      v.volume = from + (target - from) * ease;
      volumeFrame = progress < 1 ? requestAnimationFrame(step) : 0;
    };
    volumeFrame = requestAnimationFrame(step);
  };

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
    stopVolumeRamp();
    root.classList.remove('is-tz-pre'); wrap.classList.remove('is-pre');   // also when tapped before its first frame played (the logo and the bar stayed dim)
    root.classList.add('is-tz-out');
    root.classList.remove('is-tz', 'is-tz-mark');
    const fade = () => { const k = Math.max(0, v.volume - 0.08); v.volume = k; if (k > 0 && !v.paused) setTimeout(fade, 60); else v.pause(); };
    fade();
    end = setTimeout(() => {
      state = 'done'; wrap.hidden = true; root.classList.remove('is-tz-out'); root.classList.add('is-tz-done');
      if (back) { const b = back; back = null; player.seek(b.t, b.play); }   // the film, where it was
    }, fast ? 900 : 1700);
  };
  let back = null;   // the film's place while the promo plays over it: { t, play }
  const start = (byHand, over = false) => {
    if (state === 'play' || state === 'out' || (root.classList.contains('is-started') && !over)) return;
    if (!byHand && (state !== 'wait' || !vis || ran)) return;
    clearTimeout(end);
    stopVolumeRamp(); volumeTarget = 1;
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
  // over a film that has begun: ask first if it is playing, then the promo, then back to the same moment
  const ask = document.createElement('div');
  ask.className = 'ak-ask'; ask.hidden = true; ask.setAttribute('role', 'alertdialog'); ask.setAttribute('aria-label', 'تشغيل البرومو');
  ask.innerHTML = '<p>سيتم تشغيل البرومو، ثم يعود الفيلم إلى النقطة نفسها.</p><div><button type="button" class="ak-ask__yes" data-ask="1">شغّل البرومو</button><button type="button" class="ak-ask__no" data-ask="0">إلغاء</button></div>';
  stage.append(ask);
  let askT = 0;
  const closeAsk = () => { clearTimeout(askT); ask.classList.remove('is-on'); setTimeout(() => { if (!ask.classList.contains('is-on')) ask.hidden = true; }, 300); };
  const over = play => { back = { t: player.t, play }; player.pause(); start(true, true); };
  ask.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-ask]'); if (!b) return; closeAsk(); if (b.dataset.ask === '1') over(player.playing); });
  again.addEventListener('click', e => {
    e.stopPropagation();
    if (state === 'play' || state === 'out') return;
    if (!root.classList.contains('is-started')) { start(true); return; }
    if (!player.playing) { over(false); return; }
    ask.hidden = false; requestAnimationFrame(() => ask.classList.add('is-on'));
    clearTimeout(askT); askT = setTimeout(closeAsk, 7000);
  });
  root.addEventListener('fp:chapter', () => { if (root.classList.contains('is-started')) finish(true); });
  // the film started before the promo played by itself: the waiting first frame goes, the logo and the bar come back
  root.addEventListener('click', e => {
    if (state !== 'wait' || !e.target.closest('[data-play], [data-go]')) return;
    state = 'done'; clearTimeout(settling); wrap.hidden = true; wrap.classList.remove('is-pre'); root.classList.remove('is-tz-pre'); root.classList.add('is-tz-done');
  }, true);

  // fetch it as the section comes near; play it once the curtains have begun to part.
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
    else if (!e.isIntersecting && state === 'play') rampVolume(0.35, 700);
    else if (vis && state === 'play') rampVolume(1, 950);
  }), { threshold: [0, 0.75] });
  seen.observe(stage);
}
