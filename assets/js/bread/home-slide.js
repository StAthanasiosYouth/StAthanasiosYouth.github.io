/*
 * «خبزنا اليومي» — its slide among the home's Suggestions (owner 2026-12-03; preview docs/daily-bread/home-slide/, cover
 * A3: the two seals, their names in the logos' lettering, «كلمة تحيينا... وكنيسة تجمعنا»).
 *
 * Only while the section is open (BREAD_MODULE = 1), with or without a program. Where it stands is the admin's («خبزنا اليومي ← الإعدادات»), read with the
 * page's other switches from /v1/films/state (`bread.slide`): first of all, after the featured slides, last, or off.
 * Unreachable → first. The words under the title: the slogan while a program runs; on a day with no program, the next
 * occasion of «مناسبات كنيستنا» within two weeks («نحب نفكّرك: …»), else the slogan again.
 * Called by assets/js/home.js startHome() after «حول كنيستنا» placed its own slide; the slides turn after both.
 */
import { breadGate } from './gate.js';
import { AR, cairoDay, programsOn, dayDiff } from './model.js';
import { loadOccasions } from './api.js';
import { upcoming } from './occasions.js';
import { churchState } from '../our-church/state.js';

const ROOT = new URL('../../../', import.meta.url).href;
const PAGE = ROOT + 'daily-bread/';
const IMG = ROOT + 'assets/img/bread/';
export const SLOGAN = 'كلمة تحيينا... وكنيسة تجمعنا';
const SOON = 14;
const dayWord = n => { const r = n % 100; return r >= 3 && r <= 10 ? 'أيام' : r >= 11 ? 'يومًا' : 'يوم'; };
export const left = n => (n === 0 ? 'النهارده' : n === 1 ? 'بكره' : n === 2 ? 'بعد يومين' : `بعد ${AR(n)} ${dayWord(n)}`);

/* the words under the title: the slogan, or on a day with no program the next occasion (file = cleanOccasions) */
export function slideText(live, file, day) {
  if (live || !file) return SLOGAN;
  const next = upcoming(file, day)[0];
  if (!next) return SLOGAN;
  const n = dayDiff(next.at, day);
  return n <= SOON ? `نحب نفكّرك: ${next.o.headline.replace(/^النهارده /, "")} ${left(n)}` : SLOGAN;
}

/* where it goes in the track: first, after the last featured slide, last */
export function placeIn(track, slide, where) {
  if (where === 'last') { track.append(slide); return; }
  if (where === 'after') {
    const featured = [...track.children].filter(x => x.dataset.kind === 'featured');
    const last = featured[featured.length - 1];
    if (last) { last.after(slide); return; }
  }
  track.prepend(slide);
}

/* one dot per slide again, the first marked */
function dots(main, n) {
  const box = main.querySelector('.s2-sugg__dots');
  if (!box || !box.firstElementChild) return;
  while (box.children.length < n) box.append(box.firstElementChild.cloneNode(true));
  [...box.children].forEach((d, i) => { d.className = i ? '' : 'on'; d.setAttribute('aria-label', `شريحة ${AR(i + 1)} من ${AR(n)}`); });
  box.hidden = n < 2;
}

/** the slide into the home page `main`, after `before` (the church's own slide) settles; quiet when closed or off */
export async function placeSlide(main, before = Promise.resolve()) {
  const [gate, st] = await Promise.all([breadGate(), churchState()]);
  // open = BREAD_MODULE (st.bread is set only then), even with no program published at all (gate.js calls that
  // closed: its card and menu link need a program); the Worker unreachable → what gate.js knows
  const open = st.bread ? true : st.offline ? gate.on : false;
  if (!open) return;
  const where = (st.bread && st.bread.slide) || 'first';
  if (where === 'off') return;
  const day = cairoDay();
  const { live } = gate.index ? programsOn(gate.index, day) : { live: null };
  const file = live ? null : await loadOccasions().catch(() => null);
  await before.catch(() => {});
  if (!main.isConnected || main.querySelector('.br-slide')) return;
  const track = main.querySelector('.s2-sugg__track');
  const model = track && (track.querySelector('.featured.has-banner:not(.p7-slide)') || track.firstElementChild);
  if (!model) return;

  const s = model.cloneNode(true);
  s.classList.add('has-banner', 'br-slide');
  s.classList.remove('is-cur', 'p7-slide');
  s.dataset.kind = 'bread';
  s.querySelector('.s2-slide__tag')?.remove();   // the cover carries the names; a tag would sit on its frame
  const ban = s.querySelector('.section-banner');
  if (ban) {
    ban.style.setProperty('--banner-ar', '1.7778');
    ban.querySelectorAll('img').forEach(i => {
      i.src = IMG + 'home-slide-1280.webp';
      i.srcset = `${IMG}home-slide-640.webp 640w, ${IMG}home-slide-1280.webp 1280w, ${IMG}home-slide-1600.webp 1600w`;
      i.sizes = '(max-width: 760px) 100vw, 640px';
      i.alt = 'خبزنا اليومي ومناسبات كنيستنا: كلمة تحيينا... وكنيسة تجمعنا';
      i.removeAttribute('data-srcset');
    });
  }
  s.querySelectorAll('picture source').forEach(x => x.remove());
  const a = s.querySelector('.featured__title a');
  if (a) { a.textContent = 'خبزنا اليومي'; a.href = PAGE; a.removeAttribute('target'); a.removeAttribute('rel'); }
  let t = s.querySelector('.featured__text');
  if (!t) { t = document.createElement('p'); t.className = 'featured__text'; s.querySelector('.featured__title')?.after(t); }
  t.textContent = slideText(live, file, day);
  s.querySelectorAll('.featured__meta, .featured__tags').forEach(x => x.remove());
  const cta = s.querySelector('.featured__cta');
  if (cta) {
    if (cta.tagName === 'A') { cta.href = PAGE; cta.removeAttribute('target'); cta.removeAttribute('rel'); }
    if (cta.firstChild) cta.firstChild.textContent = 'ادخل خبزنا اليومي';
  }
  const art = s.querySelector('.featured__art');
  if (art) art.innerHTML = `<img class="br-slide__mark" src="${IMG}mark-128.webp" alt="" width="64" height="64">`;

  placeIn(track, s, where);
  dots(main, track.children.length);
}
