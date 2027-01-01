/*
 * «خبزنا اليومي» — its slide among the home's Suggestions (owner 2026-12-03; preview docs/daily-bread/home-slide/, cover
 * A3: the two seals, their names in the logos' lettering, «كلمة تحيينا... وكنيسة تجمعنا»).
 *
 * Only while the section is open (BREAD_MODULE = 1), with or without a program. Where it stands is the admin's («الصفحة ←
 * ترتيب الصفحة», slide.js); until that was saved once, `bread.slide` of /v1/films/state: first, after the featured, last, off.
 * Unreachable → first. The words under the title: the slogan while a program runs; on a day with no program, the next
 * occasion of «مناسبات كنيستنا» within two weeks («نحب نفكّرك: …»), else the slogan again.
 * Called by assets/js/home.js startHome() after «حول كنيستنا» placed its own slide; the slides turn after both.
 */
import { breadGate } from './gate.js';
import { AR, cairoDay, programsOn, dayDiff } from './model.js';
import { loadOccasions } from './api.js';
import { upcoming } from './occasions.js';
import { churchState } from '../our-church/state.js';
import { h } from '../dom.js';
import { ownSlide, slideOn, cardOf } from '../slide.js';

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

let styled = null;
function styles() {
  // the section wears «حول كنيستنا»'s look (the two sit near each other on the page, owner: «متناسقة»)
  return (styled ||= new Promise(ok => {
    if (document.querySelector('link[data-our-church]')) { ok(); return; }
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = ROOT + 'assets/css/our-church/home.css'; l.dataset.ourChurch = '';
    l.onload = l.onerror = () => ok();
    document.head.append(l);
  }));
}

/*
 * its own section on the home page (owner 2026-12-03): where «الصفحة ← ترتيب الصفحة» puts «خبزنا اليومي» (default:
 * above «خدماتنا»); content older than that section: above «خدماتنا»; switched off there: none.
 */
async function placeSection(main, live, file, day) {
  if (main.querySelector('#brs')) return;
  const slot = main.querySelector('[data-slot="bread"]');
  const known = (main.dataset.homeKeys || '').split(' ').includes('bread');
  const services = main.querySelector('.s2-rail--sv')?.closest('.widget');
  if (!slot && (known || !services)) return;
  await styles();
  if (!main.isConnected || main.querySelector('#brs')) return;
  const sec = document.createElement('section');
  sec.className = 'widget p7c br-sec'; sec.id = 'brs'; sec.setAttribute('aria-labelledby', 'brs-t');
  const line = slideText(live, file, day);
  const mine = cardOf('bread');
  sec.innerHTML = `<div class="p7c__grid">
      <a class="p7c__art" href="${PAGE}" tabindex="-1" aria-hidden="true"><img src="${IMG}home-slide-1280.webp" alt="" loading="lazy"></a>
      <div class="p7c__w">
        <p class="p7c__k">✝ خبزنا اليومي</p>
        <h2 class="p7c__t" id="brs-t">خبزنا اليومي</h2>
        <p class="p7c__s">${SLOGAN}</p>
        <p class="p7c__p">كل يوم كلمة من الإنجيل تقوّيك وموضوع تعيش بيه يومك، وتأمل قصير تكتبه، ومناسبات كنيستنا وأعياد قديسينا في يومها. ولو تحب، يفكّرك في الميعاد اللي يناسبك.</p>
        <ul class="p7c__doors">
          <li><a href="${PAGE}"><img src="${IMG}logo-b-512.webp" alt="" loading="lazy">كلمة النهارده<small>آية وموضوع كل يوم</small></a></li>
          <li><a href="${PAGE}?s=church"><img src="${IMG}church-logo-256.webp" alt="" loading="lazy">مناسبات كنيستنا<small>أعيادنا وذكرياتنا</small></a></li>
          <li><a href="${PAGE}?s=reminders"><img src="${IMG}mark-128.webp" alt="" loading="lazy">فكّرني<small>في الميعاد اللي يناسبك</small></a></li>
          <li><a href="${PAGE}#reflect"><img src="${IMG}family-seal.webp" alt="" loading="lazy">تأملك<small>اكتب اللي لمسك</small></a></li>
        </ul>
        <div class="p7c__go"><a class="p7c__btn" href="${PAGE}">ادخل خبزنا اليومي ←</a>${line !== SLOGAN ? `<span class="p7c__next">${line.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])}</span>` : ''}</div>
      </div></div>`;
  ownWords(sec, mine);
  if (slot) slot.replaceWith(sec);
  else services.before(sec);
}

/* the admin's own picture and words on a section of ours («خبزنا اليومي», «حول كنيستنا») */
export function ownWords(sec, mine) {
  const art = sec.querySelector('.p7c__art');
  if (mine.image) { art.querySelector('img').src = new URL(mine.image.src, ROOT).href; art.style.aspectRatio = `${mine.image.w} / ${mine.image.h}`; }
  if (mine.title) sec.querySelector('.p7c__t').textContent = mine.title;
  if (mine.text) sec.querySelector('.p7c__s').textContent = mine.text;
}

/** the slide into the home page `main`, after `before` (the church's own slide) settles; quiet when closed or off */
export async function placeSlide(main, before = Promise.resolve()) {
  const [gate, st] = await Promise.all([breadGate(), churchState()]);
  // open = BREAD_MODULE (st.bread is set only then), even with no program published at all (gate.js calls that
  // closed: its card and menu link need a program); the Worker unreachable → what gate.js knows
  const open = st.bread ? true : st.offline ? gate.on : false;
  if (!open) return;
  // «السبيشال» in «ترتيب الصفحة» has the last word; before it was ever saved, the old setting of the section
  const named = slideOn('bread');
  const where = named === undefined ? (st.bread && st.bread.slide) || 'first' : named ? 'first' : 'off';
  const day = cairoDay();
  const { live } = gate.index ? programsOn(gate.index, day) : { live: null };
  const file = live ? null : await loadOccasions().catch(() => null);
  await before.catch(() => {});
  if (!main.isConnected) return;
  await placeSection(main, live, file, day);
  if (where === 'off' || main.querySelector('.br-slide')) return;
  const track = main.querySelector('.s2-sugg__track');
  if (!track) return;

  // the cover carries the names; a tag would sit on its frame
  const s = ownSlide({ key: 'bread', cls: 'br-slide', title: 'خبزنا اليومي', text: slideText(live, file, day), cta: 'ادخل خبزنا اليومي', href: PAGE,
    img: IMG + 'home-slide-1280.webp', srcset: `${IMG}home-slide-640.webp 640w, ${IMG}home-slide-1280.webp 1280w, ${IMG}home-slide-1600.webp 1600w`,
    alt: 'خبزنا اليومي ومناسبات كنيستنا: كلمة تحيينا... وكنيسة تجمعنا', art: h('img', { class: 'br-slide__mark', src: IMG + 'mark-128.webp', alt: '', width: 64, height: 64 }) });

  placeIn(track, s, where);
}
