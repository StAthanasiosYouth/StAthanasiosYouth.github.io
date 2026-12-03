/*
 * «حول كنيستنا» on the home page (P7, approved shots 50-home and 51-home-church; the preview
 * docs/daily-bread/saints/p7/home-inject.js): the first slide (the cover), the «كنيستنا» chip first in the shortcuts,
 * and the page's own section under «خدماتنا». Only while OUR_CHURCH = 1 (state.js); its look (home.css) loads then.
 * The line under the button counts the days to the patron's nearest feast (occasions.json, Coptic dates in code).
 * Called by assets/js/home.js startHome() after every render of the home; the slides start turning after it.
 */
import { churchState } from './state.js';
import { cleanOccasions, nextDate } from '../bread/occasions.js';

const ROOT = new URL('../../../', import.meta.url).href;
const PAGE = ROOT + 'our-church/';
const MED = ROOT + 'assets/media/our-church/';
const CH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M10 4h4M5 21V11l7-5 7 5v10M9 21v-5a3 3 0 0 1 6 0v5M3 21h18"/></svg>';
// the feast's name by the kind of the day (occasions.json patrons.patron.days)
const FEAST = { 'استشهاده': 'عيد استشهاد أبي سيفين', 'نقل أعضائه': 'عيد نقل أعضاء أبي سيفين', 'تكريس كنيسته': 'عيد تكريس كنيسة أبي سيفين' };
const dayWord = n => { const r = n % 100; return r >= 3 && r <= 10 ? 'أيام' : r >= 11 ? 'يومًا' : 'يوم'; };
const left = n => (n === 0 ? 'النهارده' : n === 1 ? 'بكره' : n === 2 ? 'بعد يومين' : `بعد ${n} ${dayWord(n)}`);
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

let styled = null;
function styles() {
  return (styled ||= new Promise(ok => {
    if (document.querySelector('link[data-our-church]')) { ok(); return; }
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = ROOT + 'assets/css/our-church/home.css'; l.dataset.ourChurch = '';
    l.onload = l.onerror = () => ok();
    document.head.append(l);
  }));
}

let feast = null;
async function nextFeast() {
  if (feast) return feast;
  feast = (async () => {
    try {
      const file = cleanOccasions(await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json()));
      const today = cairoToday();
      const days = ((file.patrons && file.patrons.patron && file.patrons.patron.days) || [])
        .map(d => ({ kind: d.kind, at: nextDate(d, today) })).filter(x => x.at && FEAST[x.kind]).sort((a, b) => a.at.localeCompare(b.at));
      if (!days.length) return '';
      const n = Math.round((Date.parse(days[0].at) - Date.parse(today)) / 864e5);
      return `${FEAST[days[0].kind]} <b>${left(n)}</b>`;
    }
    catch { return ''; }
  })();
  return feast;
}

/** the three parts, into the home page `main`; quiet while the page is closed. Resolves when done (or not shown). */
export async function placeChurch(main) {
  const st = await churchState();
  if (!st.church || !main.isConnected) return;
  const [line] = await Promise.all([nextFeast(), styles()]);
  if (main.querySelector('#p7c')) return;

  /* 1. the first slide: the whole cover */
  const track = main.querySelector('.s2-sugg__track');
  const model = track && (track.querySelector('.featured.has-banner') || track.firstElementChild);
  if (model) {
    const s = model.cloneNode(true);
    s.classList.add('has-banner', 'p7-slide');
    s.classList.remove('is-cur');
    s.dataset.kind = 'church';
    const tag = s.querySelector('.s2-slide__tag'); if (tag) tag.innerHTML = CH + 'كنيستنا';
    const ban = s.querySelector('.section-banner');
    if (ban) {
      ban.style.setProperty('--banner-ar', '1.7778');
      ban.querySelectorAll('img').forEach(i => { i.src = MED + 'cover-church-1280.webp'; i.alt = 'تاريخ وحكاية كنيستنا'; ['srcset', 'data-srcset', 'sizes'].forEach(a => i.removeAttribute(a)); });
    }
    s.querySelectorAll('picture source').forEach(x => x.remove());
    const a = s.querySelector('.featured__title a');
    if (a) { a.textContent = 'تاريخ وحكاية كنيستنا'; a.href = PAGE; a.removeAttribute('target'); a.removeAttribute('rel'); }
    let t = s.querySelector('.featured__text');
    if (!t) { t = document.createElement('p'); t.className = 'featured__text'; s.querySelector('.featured__title')?.after(t); }
    t.textContent = 'تاريخ من الإيمان... ومسيرة من المحبة';
    s.querySelectorAll('.featured__meta, .featured__tags').forEach(x => x.remove());
    const cta = s.querySelector('.featured__cta');
    if (cta) { if (cta.tagName === 'A') cta.href = PAGE; if (cta.firstChild) cta.firstChild.textContent = 'ادخل كنيستنا'; }
    const art = s.querySelector('.featured__art'); if (art) art.innerHTML = CH;
    track.prepend(s);
    const dots = main.querySelector('.s2-sugg__dots');
    if (dots && dots.firstElementChild) {
      dots.prepend(dots.firstElementChild.cloneNode(true));
      const n = dots.children.length;
      [...dots.children].forEach((d, i) => { d.className = i ? '' : 'on'; d.setAttribute('aria-label', `شريحة ${i + 1} من ${n}`); });
      dots.hidden = n < 2;
    }
  }

  /* 2. the quick link, first */
  const chips = main.querySelector('.s2-chips');
  if (chips && chips.firstElementChild) {
    const c = document.createElement('a');
    c.className = chips.firstElementChild.className; c.href = PAGE; c.innerHTML = CH + '<span>كنيستنا</span>';
    chips.prepend(c);
  }

  /* 3. its own section, under «خدماتنا» */
  const year = cairoToday().slice(0, 4);
  const sv = main.querySelector('.s2-rail--sv')?.closest('.widget');
  const sec = document.createElement('section');
  sec.className = 'widget p7c'; sec.id = 'p7c'; sec.setAttribute('aria-labelledby', 'p7c-t');
  sec.innerHTML = `<div class="p7c__grid">
      <a class="p7c__art" href="${PAGE}" tabindex="-1" aria-hidden="true"><img src="${MED}cover-church-1280.webp" alt="" loading="lazy"></a>
      <div class="p7c__w">
        <p class="p7c__k">✝ كنيستنا</p>
        <h2 class="p7c__t" id="p7c-t">تاريخ وحكاية كنيستنا</h2>
        <p class="p7c__s">تاريخ من الإيمان... ومسيرة من المحبة</p>
        <p class="p7c__p">من الكنيسة الخشبية الأولى إلى يومنا هذا، نروي حكاية كنيستنا، ونتعرّف على شفعائنا وآبائنا الرعاة، ونستعيد محطات من تاريخها ومسيرتها عبر الأجيال.</p>
        <ul class="p7c__doors">
          <li><a href="${PAGE}?at=patrons"><img src="${MED}abusefein-cut.webp" alt="" loading="lazy">شفعاؤنا<small>أبو سيفين · البابا أثناسيوس</small></a></li>
          <li><a href="${PAGE}?at=shepherds"><img src="${ROOT}media/2026/img-bc3f23c3-480.webp" alt="" loading="lazy">آباؤنا الرعاة<small>الأساقفة والكهنة</small></a></li>
          <li><a href="${PAGE}?at=years"><span class="p7c__yr">1965<br>${year}</span>عبر السنين<small>محطات في مسيرتنا</small></a></li>
          <li><a href="${PAGE}?at=film"><img src="${MED}cover-1600.webp" alt="" class="p7c__film" loading="lazy">«حكاية أب»<small>فيلم عن الأنبا ثاؤفيلس</small></a></li>
        </ul>
        <div class="p7c__go"><a class="p7c__btn" href="${PAGE}">ادخل كنيستنا ←</a>${line ? `<span class="p7c__next">${line}</span>` : ''}</div>
      </div></div>`;
  // where «ترتيب الصفحة» put it; content older than that section: under «خدماتنا», as before; switched off there: none
  const slot = main.querySelector('[data-slot="church"]');
  const known = (main.dataset.homeKeys || '').split(' ').includes('church');
  if (slot) slot.replaceWith(sec);
  else if (!known) { const after = sv || main.querySelector('.s2-sugg'); if (after) after.after(sec); }
}
