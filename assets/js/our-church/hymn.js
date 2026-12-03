/*
 * P7 rev. 2 — the full hymn with its voice (owner 2026-12-02: «صوت التمجيد… مع الكلمة البتتقال الكلمة تروح تنور»).
 * A full-screen sheet over the saint's icon: every stanza; the stanza being sung comes to the middle, its words light up
 * one by one with the voice (times from the recording itself: faster-whisper large-v3, local, aligned to the approved text
 * by tools/hymn-sync.mjs). A tap on a stanza jumps there. Sound only after a tap; «الكلام كامل» opens it silent.
 *   openHymn(id, { autoplay, hold })   hold = seconds: frozen there (screenshots)
 * The sync file: local/<id>-sync.json = { title, by, audio, dur, stanzas: [[ { w: [[word, start], …] }, … ], …] }
 */
import { fi, clock } from './film.js';

import { M, L } from './data.js';
const ICON = { mercurius: M('f6438158'), athanasius: M('d6052d80') };

export async function openHymn(id, { autoplay = false, hold = null, from = null } = {}) {
  const S = await fetch(L(`${id}-sync.json`)).then(r => r.json());
  const d = document.createElement('dialog');
  d.className = `ak-hymn ak-hymn--${id}`;
  const words = [];
  d.innerHTML = `<img class="ak-hymn__bg" src="${ICON[id]}" alt="" aria-hidden="true">
    <header class="ak-hymn__top"><button class="ak-hymn__x" type="button" data-x aria-label="إغلاق">✕</button>
      <div><b>${S.title}</b></div><img class="ak-hymn__pic" src="${ICON[id]}" alt=""></header>
    <div class="ak-hymn__body" data-body>${S.stanzas.map((st, i) => `<section class="ak-st" data-st="${i}" data-s="${st[0].w[0][1]}">${st.map(l => `<p>${l.w.map(([w, s]) => `<span data-s="${s}">${w}</span>`).join(' ')}</p>`).join('')}</section>`).join('')}
      <p class="ak-hymn__end">✠</p></div>
    <footer class="ak-hymn__bar"><button class="ak-hymn__play" type="button" data-play aria-label="تشغيل">${fi('play')}</button>
      <div class="ak-hymn__track" data-track><span data-fill></span></div><span class="ak-hymn__time" data-time>0:00 / ${clock(S.dur)}</span></footer>`;
  document.body.append(d); d.showModal(); document.documentElement.classList.add('ak-locked');
  // rev. 9 (owner: «حل جذري»): the saint's picture glides from where it was tapped into the sheet's corner picture.
  // It is a fixed layer of its own (rev. 8 put it in the sheet's grid, which pushed every row while it flew).
  if (from && hold == null && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const r = from.getBoundingClientRect(), pic = d.querySelector('.ak-hymn__pic'), t = pic.getBoundingClientRect();
    const fly = document.createElement('img'); fly.src = from.currentSrc || from.src; fly.alt = ''; fly.className = 'ak-hymn__fly';
    Object.assign(fly.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    d.append(fly); pic.style.opacity = '0';
    const s = Math.min(t.width / r.width, t.height / r.height);
    d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
    fly.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .75 },
      { transform: `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.top - r.height / 2}px) scale(${s})`, opacity: 0 }],
      { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })
      .finished.then(() => fly.remove());
    setTimeout(() => { pic.style.opacity = ''; }, 650);
    d.querySelector('[data-body]').animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 350, easing: 'ease-out', fill: 'backwards' });
  }
  words.push(...d.querySelectorAll('.ak-st span'));
  const sts = [...d.querySelectorAll('.ak-st')];
  const body = d.querySelector('[data-body]');
  const audio = new Audio(L(S.audio.replace(/^local\//, '')));
  let cur = -1, raf = 0, first = true;
  function paint(t) {
    // Advance the highlight slightly to compensate for display and audio output latency.
    const sungAt = t + 0.35;
    for (const w of words) { const s = Number(w.dataset.s); w.classList.toggle('is-sung', sungAt >= s); }
    // the word being sung: the last one started
    let now = null; for (const w of words) if (Number(w.dataset.s) <= sungAt) now = w;
    words.forEach(w => w.classList.toggle('is-now', w === now && sungAt - Number(w.dataset.s) < 2.2));
    let k = 0; sts.forEach((s, i) => { if (Number(s.dataset.s) <= t + 0.4) k = i; });
    if (k !== cur) { cur = k; sts.forEach((s, i) => { s.classList.toggle('is-on', i === k); s.classList.toggle('is-past', i < k); }); const s = sts[k]; body.scrollTo({ top: s.offsetTop - body.clientHeight / 2 + s.clientHeight / 2, behavior: hold == null && !first ? 'smooth' : 'instant' }); first = false; }
    d.querySelector('[data-fill]').style.width = (t / S.dur * 100) + '%';
    d.querySelector('[data-time]').textContent = `${clock(t)} / ${clock(S.dur)}`;
  }
  const btn = d.querySelector('[data-play]');
  const setBtn = () => { btn.innerHTML = fi(audio.paused ? 'play' : 'pause'); btn.setAttribute('aria-label', audio.paused ? 'تشغيل' : 'إيقاف مؤقت'); d.classList.toggle('is-playing', !audio.paused); };
  const loop = () => { paint(audio.currentTime); raf = requestAnimationFrame(loop); };
  audio.addEventListener('play', () => { setBtn(); loop(); });
  audio.addEventListener('pause', () => { setBtn(); cancelAnimationFrame(raf); });
  function close() { audio.pause(); cancelAnimationFrame(raf); d.close(); d.remove(); document.documentElement.classList.remove('ak-locked'); }
  d.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return close();
    if (e.target.closest('[data-play]')) return audio.paused ? audio.play() : audio.pause();
    const tr = e.target.closest('[data-track]');
    if (tr) { const r = tr.getBoundingClientRect(); audio.currentTime = (r.right - e.clientX) / r.width * S.dur; paint(audio.currentTime); return; }
    const st = e.target.closest('[data-st]');
    if (st) { audio.currentTime = Math.max(0, Number(st.dataset.s) - 0.3); paint(audio.currentTime); if (audio.paused) audio.play(); }
  });
  d.addEventListener('cancel', close);
  paint(hold ?? 0);
  if (hold != null) { d.classList.add('is-playing'); btn.innerHTML = fi('pause'); return; }
  if (autoplay) audio.play().catch(() => {});
}
