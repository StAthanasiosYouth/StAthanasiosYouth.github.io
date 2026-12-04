/*
 * «خبزنا اليومي» P7 — the site's own film player (preview of assets/js/film/player.js). Reusable: one call per film,
 * all it needs is the published film file (films/<slug>.json). No YouTube, nothing loads before the tap.
 *
 *   mountFilm(root, film, { show, at, onShare })
 *     show: '' (real: poster, then a tap plays) | 'resume' | 'playing' | 'quality' | 'speed' | 'full'
 *     at:   seconds (the deep link ?t=)
 *
 * The media: HLS (4 qualities, 6 s fMP4 segments) from the Worker. Safari / iPhone play it natively; elsewhere
 * hls.js (assets/vendor/hls, Apache-2.0) is loaded on the first tap only. onView: once, when the film first plays.
 */
const AR = n => String(n);   // owner 2026-12-02: English digits on «حول كنيستنا»
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return AR(h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`); };

/* the player's icons (24 grid, stroke) */
const P = {
  play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z" fill="currentColor" stroke="none"/>',
  fwd: '<path d="M13 5.5a7 7 0 1 1-7 7"/><path d="m13 2.5 3 3-3 3"/><text x="12.6" y="15.6" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="Cairo,sans-serif">10</text>',
  back: '<path d="M11 5.5a7 7 0 1 0 7 7"/><path d="m11 2.5-3 3 3 3"/><text x="11.4" y="15.6" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="Cairo,sans-serif">10</text>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  unfull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  gear: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  cc: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M10 10.2a2.2 2.2 0 1 0 0 3.6M17 10.2a2.2 2.2 0 1 0 0 3.6"/>',
  pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="11.5" y="11" width="7" height="5.5" rx="1" fill="currentColor" stroke="none"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>',
  share: '<path d="M15.5 5.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM3.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM15.5 18.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z"/><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  church: '<path d="M12 2.5v4M10 4.5h4M6 21V11l6-4.5 6 4.5v10M4 21h16M10 21v-4a2 2 0 0 1 4 0v4"/>'
};
export const fi = (n, c = '') => `<svg class="fp-ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const QUALITIES = [['auto', 'تلقائي'], ['1080', '1080p', 'HD'], ['720', '720p'], ['540', '540p'], ['360', '360p', 'استهلاك أقل']];
// v1 media may already be in a visitor's immutable browser cache without CORS headers.
// Change the URL once for every HLS request; the Worker keeps R2 paths unchanged.
const mediaUrl = url => { const next = new URL(url, location.href); next.searchParams.set('cors', '1'); return next.href; };

export function mountFilm(root, film, { show = '', at = null, onView = null } = {}) {
  const KEY = `film:${film.slug}:pos`;
  const S = { t: at ?? 0, playing: false, speed: 1, q: 'auto', menu: '', full: show === 'full', started: false, chap: -1 };
  let saved = null;
  try { saved = Number(localStorage.getItem(KEY)) || null; } catch { /* private mode */ }
  if (show === 'resume') saved = 1477;
  if (show === 'playing' || show === 'quality' || show === 'speed' || show === 'full') { S.started = true; S.t = at ?? 1477; }
  if (show === 'quality') S.menu = 'q';
  if (show === 'speed') S.menu = 's';
  const chapAt = t => { let k = 0; film.chapters.forEach((c, i) => { if (t >= c.t) k = i; }); return k; };

  root.classList.add('fp');
  root.innerHTML = `
    <div class="fp-stage" data-stage>
      <video class="fp-video" playsinline preload="none" aria-label="${esc(film.title)}" data-video></video>
      <img class="fp-frame" alt="" data-frame hidden>
      <div class="fp-poster" data-poster>
        <img class="fp-poster__img" src="${esc(film.poster)}" alt="">
        <div class="fp-poster__shade"></div>
        <span class="fp-poster__k">فيلم تسجيلي · ${clock(film.duration)}</span>
        ${film.soon ? '<span class="fp-soon">الفيلم هيتعرض هنا قريبًا</span>' : `<button class="fp-big" type="button" data-play aria-label="تشغيل الفيلم">${fi('play')}</button>`}
        <div class="fp-resume" data-resume hidden></div>
      </div>
      <img class="fp-mark" src="${esc(film.logos.family)}" alt="أسرة البابا أثناسيوس">
      <div class="fp-toast" data-toast hidden></div>
      <div class="fp-seek-flash" data-seek-flash hidden aria-live="polite"></div>
      <div class="fp-chip" data-chip hidden></div>
    </div>
    <div class="fp-bar" data-bar>
      <div class="fp-track" data-track role="slider" tabindex="0" aria-label="موضع التشغيل" aria-valuemin="0" aria-valuemax="${film.duration}">
        <span class="fp-track__buf" data-buf></span><span class="fp-track__fill" data-fill></span>
        ${film.chapters.map(c => `<i class="fp-track__tick${c.ours ? ' is-ours' : ''}" data-st="--x:${(c.t / film.duration * 100).toFixed(3)}%"></i>`).join('')}
        <span class="fp-track__knob" data-knob></span>
        <span class="fp-track__tip" data-tip hidden></span>
      </div>
      <div class="fp-row">
        <button class="fp-btn fp-btn--main" type="button" data-play aria-label="تشغيل">${fi('play')}</button>
        <button class="fp-btn" type="button" data-skip="10" aria-label="تقديم 10 ثوانٍ">${fi('fwd')}</button>
        <button class="fp-btn" type="button" data-skip="-10" aria-label="إرجاع 10 ثوانٍ">${fi('back')}</button>
        <span class="fp-time" data-time></span>
        <span class="fp-now" data-now></span>
        <span class="fp-gap"></span>
        <button class="fp-btn fp-btn--txt" type="button" data-menu="s" aria-label="سرعة التشغيل" aria-haspopup="menu"><b data-speed>1×</b></button>
        <button class="fp-btn" type="button" data-menu="q" aria-label="الجودة" aria-haspopup="menu">${fi('gear')}<span class="fp-hd" data-hd>تلقائي</span></button>
        <button class="fp-btn" type="button" disabled aria-label="الترجمة (قريبًا)" title="الترجمة العربية قريبًا">${fi('cc')}</button>
        <button class="fp-btn fp-btn--wide" type="button" data-pip aria-label="صورة داخل صورة">${fi('pip')}</button>
        <button class="fp-btn" type="button" data-full aria-label="ملء الشاشة">${fi('full')}</button>
      </div>
      <div class="fp-menu" data-menu-box role="menu" hidden></div>
    </div>`;

  const $ = s => root.querySelector(s);
  const video = $('[data-video]');
  const stage = $('[data-stage]');
  let lastStagePointerType = '';
  let controlsTimer = 0, tapTimer = 0, lastTap = null, seekFlashTimer = 0, suppressTouchClickUntil = 0;
  let menuSignature = '';
  const portraitPhone = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;
  function showControls() {
    root.classList.remove('is-controls-hidden');
    clearTimeout(controlsTimer);
    if (S.full && S.playing && !S.menu && !root.querySelector(':focus-visible')) {
      controlsTimer = setTimeout(() => root.classList.add('is-controls-hidden'), 2600);
    }
  }
  function syncRotation() { root.classList.toggle('is-rotated', S.full && portraitPhone()); }
  async function setFull(full) {
    if (!full && S.full && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('is-full-exiting');
      await new Promise(resolve => setTimeout(resolve, 180));
      root.classList.remove('is-full-exiting');
    }
    S.full = full;
    document.documentElement.classList.toggle('fp-has-full', full);
    syncRotation();
    paint();
    showControls();
    if (full) {
      try { if (root.requestFullscreen && !show) await root.requestFullscreen(); } catch { /* CSS fills the screen */ }
      try { if (screen.orientation?.lock && portraitPhone()) await screen.orientation.lock('landscape'); } catch { /* rotate the player instead */ }
      syncRotation();
    } else {
      if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
      try { screen.orientation?.unlock?.(); } catch { /* optional browser API */ }
      root.classList.remove('is-controls-hidden');
    }
  }
  // Safari (and the iPhone) play HLS themselves; every other browser through hls.js (MSE)
  const native = !!video.canPlayType('application/vnd.apple.mpegurl') && (/^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent) || !('MediaSource' in window || 'ManagedMediaSource' in window));
  let hls = null;

  function paint() {
    const t = S.t;
    $('[data-fill]').style.width = (t / film.duration * 100) + '%';
    $('[data-knob]').style.setProperty('--x', (t / film.duration * 100) + '%');
    $('[data-buf]').style.width = (Math.min(film.duration, t + 30) / film.duration * 100) + '%';
    $('[data-time]').innerHTML = `<b>${clock(t)}</b> / ${clock(film.duration)}`;
    const k = chapAt(t);
    $('[data-now]').textContent = S.started ? `${AR(k + 1)}. ${film.chapters[k].title}` : '';
    for (const b of root.querySelectorAll('[data-play]')) {
      if (b.classList.contains('fp-big')) continue;
      const icon = S.playing ? 'pause' : 'play';
      if (b.dataset.icon !== icon) { b.innerHTML = fi(icon); b.dataset.icon = icon; b.setAttribute('aria-label', S.playing ? 'إيقاف مؤقت' : 'تشغيل'); }
    }
    $('[data-speed]').textContent = AR(String(S.speed)) + '×';
    $('[data-hd]').textContent = S.q === 'auto' ? 'تلقائي' : AR(S.q) + 'p';
    $('[data-poster]').hidden = S.started;
    root.classList.toggle('is-started', S.started);
    root.classList.toggle('is-playing', !!S.playing);
    root.classList.toggle('is-full', S.full);
    const fullButton = $('[data-full]'), fullIcon = S.full ? 'unfull' : 'full';
    if (fullButton.dataset.icon !== fullIcon) { fullButton.innerHTML = fi(fullIcon); fullButton.dataset.icon = fullIcon; fullButton.setAttribute('aria-label', S.full ? 'تصغير الشاشة' : 'ملء الشاشة'); }
    const r = $('[data-resume]');
    if (!S.started && saved && saved > 30) { r.hidden = false; r.innerHTML = `<button class="fp-resume__go" type="button" data-go="${saved}">${fi('play')}استكمل من ${clock(saved)}</button><button class="fp-resume__no" type="button" data-go="0">من البداية</button>`; }
    else r.hidden = true;
    if (k !== S.chap) { S.chap = k; root.dispatchEvent(new CustomEvent('fp:chapter', { detail: k })); }
    paintMenu();
    // a still frame for the screenshots (no real playback in the shots)
    const fr = $('[data-frame]');
    if (S.started && !S.realPlay) { fr.hidden = false; fr.src = film.frameAt(t); } else fr.hidden = true;
  }
  function paintMenu() {
    const box = $('[data-menu-box]');
    box.hidden = !S.menu;
    for (const b of root.querySelectorAll('[data-menu]')) b.setAttribute('aria-expanded', String(S.menu === b.dataset.menu));
    const signature = [S.menu, S.speed, S.q, S.level, S.hlsjs].join('|');
    if (signature === menuSignature) return;
    menuSignature = signature;
    const heading = title => `<div class="fp-menu__head"><p class="fp-menu__h">${title}</p><button type="button" class="fp-menu__close" data-menu-close aria-label="إغلاق القائمة">إغلاق</button></div>`;
    if (S.menu === 's') box.innerHTML = heading('سرعة التشغيل') + SPEEDS.map(v => `<button type="button" role="menuitemradio" aria-checked="${S.speed === v}" data-speedv="${v}">${S.speed === v ? fi('check') : '<i></i>'}${v === 1 ? 'عادية' : AR(String(v)) + '×'}</button>`).join('');
    if (S.menu === 'q') box.innerHTML = heading('الجودة') + QUALITIES.map(([v, w, n]) => `<button type="button" role="menuitemradio" aria-checked="${S.q === v}" data-qv="${v}">${S.q === v ? fi('check') : '<i></i>'}${AR(w)}${v === 'auto' ? ` <small>حسب سرعة الاتصال${S.level ? ` · الآن ${AR(S.level)}p` : ''}</small>` : n ? ` <small>${n}</small>` : ''}</button>`).join('') + (native && !S.hlsjs ? '<p class="fp-menu__note">على الآيفون الجودة بتتظبط لوحدها حسب النت.</p>' : '');
  }
  let toastT = 0;
  function toast(msg) { const el = $('[data-toast]'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3200); }

  /* the real media (preview: the sample from 21:30) */
  const OFF = film.sample ? film.sample.from : 0, END = film.sample ? film.sample.to : film.duration;
  const loadHls = () => window.Hls ? Promise.resolve(window.Hls) : new Promise(ok => {
    const s = document.createElement('script');
    s.src = new URL('../../vendor/hls/hls.light.min.js', import.meta.url).href;
    s.onload = () => ok(window.Hls || null); s.onerror = () => ok(null);
    document.head.append(s);
  });
  // set the time once the film's length is known (before that, a browser may drop it)
  const setAt = t => { if (video.readyState >= 1) video.currentTime = t; else video.addEventListener('loadedmetadata', () => { video.currentTime = t; }, { once: true }); };
  let srcP = null;
  function ensureSrc() {
    if (srcP) return srcP;
    srcP = (async () => {
      if (native) { video.src = mediaUrl(film.hls); return; }
      const Hls = await loadHls();
      if (!Hls || !Hls.isSupported()) { video.src = mediaUrl(film.hls); return; }
      hls = new Hls({ capLevelToPlayerSize: true, startPosition: S.t - OFF, maxBufferLength: 30,
        xhrSetup: (xhr, url) => xhr.open('GET', mediaUrl(url), true) });
      S.hlsjs = true;
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => { S.level = hls.levels[d.level] && hls.levels[d.level].height; if (S.menu === 'q') paintMenu(); });
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
        else toast('حصلت مشكلة في تشغيل الفيلم. جرّب تاني بعد شوية.');
      });
      hls.loadSource(film.hls);
      hls.attachMedia(video);
    })();
    return srcP;
  }
  function seek(t, play = false) {
    t = Math.max(0, Math.min(film.duration - 1, t));
    S.t = t;
    if (film.sample && (t < OFF || t >= END)) {
      if (S.realPlay) { video.pause(); S.realPlay = false; S.playing = false; }
      toast(`تعرض المعاينة مقطعًا من الفيلم من ${clock(OFF)} إلى ${clock(END)}، أما على الموقع فيُعرض الفيلم كاملًا.`);
    }
    else if (S.realPlay || play) { if (play) { start(); return; } ensureSrc().then(() => setAt(t - OFF)); }
    paint();
  }
  let starting = false;
  async function start() {
    if (film.soon) { toast('الفيلم هيتعرض هنا قريبًا.'); return; }
    if (starting) return;
    starting = true;
    S.started = true;
    if (film.sample && (S.t < OFF || S.t >= END)) { S.t = OFF; }
    paint();
    try {
      await ensureSrc();
      setAt(S.t - OFF); video.playbackRate = S.speed;
      await video.play();
      S.realPlay = true; S.playing = true; paint(); showControls();
    } catch { S.playing = false; paint(); }
    finally { starting = false; }
  }
  video.addEventListener('playing', () => { if (!S.viewed) { S.viewed = true; if (onView) onView(); } });
  video.addEventListener('timeupdate', () => {
    if (!S.realPlay) return;
    S.t = OFF + video.currentTime;
    const done = S.t >= END - 0.3;
    if (done) { video.pause(); S.playing = false; if (film.sample) toast('انتهى مقطع المعاينة.'); }
    try { if (done) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(Math.floor(S.t))); } catch { /* */ }
    paint();
  });
  video.addEventListener('pause', () => { S.playing = false; paint(); });

  root.addEventListener('click', e => {
    const pressed = e.target.closest('.fp-btn');
    if (pressed && !pressed.disabled) {
      pressed.classList.remove('is-tapped');
      void pressed.offsetWidth;
      pressed.classList.add('is-tapped');
      clearTimeout(pressed.tapTimer);
      pressed.tapTimer = setTimeout(() => pressed.classList.remove('is-tapped'), 300);
    }
    const go = e.target.closest('[data-go]');
    if (e.target.closest('[data-menu-close]')) { S.menu = ''; paint(); showControls(); return; }
    if (go) { S.t = Number(go.dataset.go); start(); return; }
    if (e.target.closest('[data-play]')) { if (S.playing) { video.pause(); S.playing = false; paint(); } else start(); return; }
    const sk = e.target.closest('[data-skip]');
    if (sk) { seek(S.t + Number(sk.dataset.skip)); return; }
    const m = e.target.closest('[data-menu]');
    if (m) { S.menu = S.menu === m.dataset.menu ? '' : m.dataset.menu; paint(); showControls(); return; }
    const sv = e.target.closest('[data-speedv]');
    if (sv) { S.speed = Number(sv.dataset.speedv); video.playbackRate = S.speed; S.menu = ''; paint(); return; }
    const qv = e.target.closest('[data-qv]');
    if (qv) {
      S.q = qv.dataset.qv; S.menu = '';
      if (hls) hls.currentLevel = S.q === 'auto' ? -1 : hls.levels.findIndex(l => String(l.height) === S.q);
      else if (native && video.src) { const cur = video.currentTime, was = S.playing; video.src = mediaUrl(S.q === 'auto' ? film.hls : film.hls.replace('master.m3u8', `v${S.q}/index.m3u8`)); setAt(cur); if (was) video.play().catch(() => {}); }
      paint(); return;
    }
    if (e.target.closest('[data-full]')) { setFull(!S.full); return; }
    if (e.target.closest('[data-pip]')) { if (video.requestPictureInPicture && S.realPlay) video.requestPictureInPicture().catch(() => {}); else toast('تعمل خاصية «صورة داخل صورة» أثناء المشاهدة.'); return; }
    if (S.menu && !e.target.closest('[data-menu-box]')) { S.menu = ''; paint(); }
    if (e.target.closest('[data-stage]') && !e.target.closest('button, .ak-tz, .ak-ask, .fp-toast')) {
      if (performance.now() < suppressTouchClickUntil) return;
      if (!S.playing) start();
      else if (S.full) showControls();
    }
  });
  stage.addEventListener('dblclick', e => {
    if (e.target.closest('button, .ak-tz, .ak-ask') || lastStagePointerType === 'touch' || matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    setFull(!S.full);
  });
  stage.addEventListener('pointerdown', e => { lastStagePointerType = e.pointerType; });
  const track = $('[data-track]');
  const tAt = ev => { const r = track.getBoundingClientRect(); return (r.right - ev.clientX) / r.width * film.duration; };   // RTL: the start is the right end
  let drag = false;
  const preview = t => { S.t = Math.max(0, Math.min(film.duration - 1, t)); paint(); };
  track.style.touchAction = 'none';
  track.addEventListener('pointerdown', ev => { drag = true; root.classList.add('is-scrubbing'); track.setPointerCapture(ev.pointerId); preview(tAt(ev)); });
  track.addEventListener('pointermove', ev => { if (drag) preview(tAt(ev)); });
  const drop = ev => { if (!drag) return; drag = false; root.classList.remove('is-scrubbing'); seek(tAt(ev)); };
  track.addEventListener('pointerup', drop);
  track.addEventListener('pointercancel', () => { drag = false; root.classList.remove('is-scrubbing'); });
  track.addEventListener('mousemove', ev => { const tip = $('[data-tip]'); const t = Math.max(0, Math.min(film.duration, tAt(ev))); tip.hidden = false; tip.style.setProperty('--x', (t / film.duration * 100) + '%'); tip.innerHTML = `<b>${clock(t)}</b>${esc(film.chapters[chapAt(t)].title)}`; });
  track.addEventListener('mouseleave', () => { $('[data-tip]').hidden = true; });
  root.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea')) return;
    if (e.key === ' ') { e.preventDefault(); $('[data-play]').click(); }
    if (e.key === 'ArrowLeft') seek(S.t + 10);     // RTL: left = forward
    if (e.key === 'ArrowRight') seek(S.t - 10);
    if (e.key === 'f' || e.key === 'F') $('[data-full]').click();
  });
  root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && S.full) showControls(); });
  root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && S.full) showControls(); });
  root.addEventListener('focusin', () => { clearTimeout(controlsTimer); root.classList.remove('is-controls-hidden'); });
  root.addEventListener('focusout', () => setTimeout(showControls, 0));
  root.addEventListener('pointerdown', e => { if (S.full && e.target.closest('[data-bar]')) showControls(); });
  stage.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch' || !S.full || !S.started || e.target.closest('button, .ak-tz, .ak-ask')) return;
    const rect = stage.getBoundingClientRect();
    const ratio = root.classList.contains('is-rotated') ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
    const side = ratio < .35 ? 'left' : ratio > .65 ? 'right' : 'middle';
    const now = performance.now();
    if (side !== 'middle' && lastTap?.side === side && now - lastTap.at < 420) {
      clearTimeout(tapTimer);
      suppressTouchClickUntil = now + 500;
      lastTap = { side, at: now };
      const amount = side === 'left' ? 5 : -5;
      seek(S.t + amount);
      const flash = $('[data-seek-flash]');
      flash.textContent = `${amount > 0 ? '+' : '−'}5 ثوانٍ`;
      flash.dataset.side = side;
      flash.hidden = false;
      clearTimeout(seekFlashTimer);
      seekFlashTimer = setTimeout(() => { flash.hidden = true; }, 650);
      showControls();
      return;
    }
    lastTap = side === 'middle' ? null : { side, at: now };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => {
      if (root.classList.contains('is-controls-hidden')) showControls();
      else if (S.playing && !S.menu) { clearTimeout(controlsTimer); root.classList.add('is-controls-hidden'); }
    }, side === 'middle' ? 0 : 420);
  });
  addEventListener('resize', syncRotation);
  addEventListener('orientationchange', syncRotation);
  addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && S.full && !show && document.fullscreenEnabled) {
      S.full = false; document.documentElement.classList.remove('fp-has-full'); root.classList.remove('is-controls-hidden'); syncRotation(); paint();
      try { screen.orientation?.unlock?.(); } catch { /* optional browser API */ }
    }
  });
  video.addEventListener('play', showControls);
  video.addEventListener('pause', () => { clearTimeout(controlsTimer); root.classList.remove('is-controls-hidden'); });

  paint();
  if (S.full) { document.documentElement.classList.add('fp-has-full'); syncRotation(); }
  return { seek: (t, play) => { if (play) { S.t = t; start(); } else seek(t); }, get t() { return S.t; }, get playing() { return !!S.playing; }, pause: () => { if (S.playing) { video.pause(); S.playing = false; paint(); } }, root };
}
