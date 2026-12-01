/*
 * «خبزنا اليومي» P7 rev. 2 — «حول كنيستنا» (/our-church/), the preview. Owner 2026-12-02: its own layout (not like the
 * other pages), the biggest effort of the site; an entrance with the hymn's voice; a designed banner with a gold title;
 * our patrons, our shepherds (reposed and living), compact years; the full hymn with its voice, each word lit as sung;
 * English digits; no sources on the page; the film with the family's logo inside it and the video's own cover.
 *
 *   ?gate=0            no entrance            ?gate=hold&gt=<s>  the entrance frozen at <s> seconds (shots)
 *   ?hymn=mercurius    the hymn sheet open    &ht=<s>            frozen at <s> seconds (shots)
 *   ?bio=theophilus    Bishop Theophilus's sheet          ?film=…&t=…   the player's states (film.js)
 *   ?at=<section id>   scroll there first     ?era=qena|theo|ilar  the years rail on that era
 */
import { cleanOccasions, upcoming } from '../../../../assets/js/bread/occasions.js';
import { toGregorian, MONTHS } from '../../../../assets/js/bread/coptic.js';
import { mountFilm, fi, clock } from './film.js';
import { ROOT, M, STORY, PATRONS, POPE, BISHOPS, FATHERS, THEOPHILUS, ERAS, YEARS, FILM, gDate, gShort, cDate } from './data.js';
import { openHymn } from './hymn.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TODAY = '2026-12-02';
const occ = cleanOccasions(await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json()));
const nextAt = id => (upcoming(occ, TODAY).find(x => x.o.id === id) || {}).at;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const left = n => (n === 0 ? 'النهارده' : n === 1 ? 'بكره' : `بعد ${n} ${n > 2 && n < 11 ? 'أيام' : 'يوم'}`);
const occHref = id => `${ROOT}daily-bread/?s=church&o=${id}`;
const year = iso => iso.slice(0, 4);
const app = document.getElementById('ak');

/* ---------- ornaments (inline, gold, no pictures) ---------- */
const CROSS = '<svg class="ak-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4v4h4v4h-4v12h-4V10H6V6h4z" fill="currentColor"/></svg>';
const head = (id, kicker, title, sub = '') => `<header class="ak-head"><p class="ak-kick"><i></i>${CROSS}<span>${kicker}</span>${CROSS}<i></i></p><h2 class="ak-h" id="${id}-t">${title}</h2>${sub ? `<p class="ak-sub">${sub}</p>` : ''}</header>`;
const sec = (id, body, cls = '') => `<section class="ak-sec ${cls}" id="${id}" aria-labelledby="${id}-t">${body}</section>`;

/* ---------- 1. the banner: a layered artwork (the altar's photo, our two patrons, the gold arch), the gold title ---------- */
const hero = `<section class="ak-hero" id="top" aria-label="حول كنيستنا">
  <div class="ak-hero__art" aria-hidden="true">
    <img class="ak-hero__photo" src="${M('7e55bbcd')}" alt="">
    <img class="ak-hero__saint ak-hero__saint--r" src="${M('f6438158')}" alt="">
    <img class="ak-hero__saint ak-hero__saint--l" src="${M('d6052d80')}" alt="">
    <span class="ak-hero__shade"></span><span class="ak-hero__grain"></span>
    <svg class="ak-hero__arch" viewBox="0 0 600 700" preserveAspectRatio="none"><path d="M40 700V300C40 150 160 40 300 40s260 110 260 260v400" fill="none" stroke="url(#akg)" stroke-width="1.6"/><path d="M62 700V302C62 166 170 62 300 62s238 104 238 240v398" fill="none" stroke="url(#akg)" stroke-width=".8" opacity=".6"/>
      <defs><linearGradient id="akg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a8"/><stop offset=".5" stop-color="#d7aa50"/><stop offset="1" stop-color="#d7aa50" stop-opacity="0"/></linearGradient></defs></svg>
  </div>
  <div class="ak-hero__words">
    <img class="ak-hero__seal" src="${ROOT}assets/img/bread/church-logo-256.webp" alt="" width="96" height="96">
    <p class="ak-hero__k">كنيسة الشهيد العظيم أبي سيفين · سفاجا</p>
    <h1 class="ak-title">حول كنيستنا</h1>
    <p class="ak-hero__lead">من أول كنيسة خشب، لحد النهارده</p>
    <a class="ak-hero__down" href="#patrons" aria-label="انزل">${fi('play')}</a>
  </div>
  <span class="ak-hero__ai">الأيقونات: صورة تعبيرية</span>
</section>`;

/* ---------- 2. the section bar ---------- */
const NAV = [['patrons', 'شفعاؤنا'], ['story', 'الحكاية'], ['shepherds', 'رعاتنا'], ['years', 'عبر السنين'], ['film', 'حكاية أب']];
const nav = `<nav class="ak-nav" aria-label="أقسام الصفحة">${NAV.map(([k, w]) => `<a href="#${k}">${w}</a>`).join('')}</nav>`;

/* ---------- 3. our patrons ---------- */
function patrons() {
  const Y = 1743;
  const card = (p, file) => {
    const ds = file.days.map(d => { const [m, dd] = d.coptic.split('-').map(Number); let g = toGregorian(Y, m, dd); if (g < TODAY) g = toGregorian(Y + 1, m, dd); return { k: d.kind, c: `${dd} ${MONTHS[m - 1]}`, g }; }).sort((a, b) => (a.g < b.g ? -1 : 1));
    return `<article class="ak-pat ak-pat--${p.tone}">
      <figure class="ak-pat__icon"><img src="${p.pic}" alt="${esc(p.name)}" loading="lazy"><figcaption>صورة تعبيرية</figcaption></figure>
      <div class="ak-pat__w"><p class="ak-pat__k">${p.kicker}</p><h3 class="ak-pat__n">${p.name}</h3><p class="ak-pat__s">${p.sub}</p>
        <ul class="ak-pat__days">${ds.map((d, i) => `<li${i === 0 ? ' class="is-next"' : ''}><b>${d.c}</b><span>${d.k}</span><small>${gShort(d.g)} · ${left(days(TODAY, d.g))}</small></li>`).join('')}</ul>
        <div class="ak-pat__acts"><button class="ak-btn ak-btn--gold" type="button" data-hymn="${p.hymn}"><span class="ak-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>اسمع ${p.id === 'mercurius' ? 'المديح' : 'المديح'}</button>
          <button class="ak-btn" type="button" data-hymn="${p.hymn}" data-read>${fi('list')}الكلام كامل</button></div></div></article>`;
  };
  return sec('patrons', head('patrons', 'شفعاؤنا', 'شفيع كنيستنا وشفيع أسرتنا') + `<div class="ak-pats">${card(PATRONS[0], occ.patrons.patron)}${card(PATRONS[1], occ.patrons.family)}</div>`);
}

/* ---------- 4. the church's story: three windows, then the altar ---------- */
function story() {
  const win = s => `<li class="ak-win${s.soon ? ' ak-win--soon' : ''}"><span class="ak-win__n">${s.n}</span>
    <figure class="ak-arch">${s.soon ? `<div class="ak-arch__soon">${CROSS}<b>صورة الكنيسة النهارده</b><small>قريب</small></div>` : `<img src="${s.pic}" alt="${esc(s.cap)}" loading="lazy">`}</figure>
    <p class="ak-win__k">${s.k}</p><h3 class="ak-win__t">${s.title}</h3><p class="ak-win__p">${s.text}</p></li>`;
  const altar = STORY[3];
  return sec('story', head('story', 'حكاية كنيستنا', 'تلات كنايس على نفس الاسم', 'السنين مش مكتوبة في أي مصدر عندنا، فبنحكيها من غير سنين.')
    + `<ol class="ak-wins">${STORY.slice(0, 3).map(win).join('')}</ol>
    <article class="ak-altar"><figure class="ak-altar__pic"><img src="${altar.pic}" alt="${esc(altar.cap)}" loading="lazy"></figure>
      <div class="ak-altar__w"><p class="ak-win__k">${CROSS}${altar.k}</p><h3 class="ak-altar__t">${altar.title}</h3><p>${altar.text}</p><p class="ak-chip">السنة مش معروفة لينا لسه</p></div></article>`);
}

/* ---------- 5. our shepherds: the Pope, the three bishops in turn, the fathers of our church ---------- */
function shepherds() {
  const bishop = b => `<li class="ak-bp${b.reposed ? ' is-reposed' : ' is-living'}"><span class="ak-bp__ring"><img src="${b.pic}" alt="${esc(b.name)}" loading="lazy"></span>
    <p class="ak-bp__y"><b>${year(b.from)}</b><i></i><b>${b.to ? year(b.to) : 'لحد النهارده'}</b></p>
    <h3 class="ak-bp__n">${b.name}</h3><p class="ak-bp__r">${b.role}</p><p class="ak-bp__note">${b.note}</p>
    <p class="ak-bp__tag">${b.reposed ? `نياحته ${gDate(b.to)}` : 'ربنا يحافظ عليه'}</p>
    ${b.more ? `<button class="ak-link" type="button" data-bio="${b.id}">${fi('list')}سيرته في 12 محطة</button>` : `<a class="ak-link" href="${occHref(b.occ)}">${fi('church')}${b.reposed ? 'ذكرى نياحته' : 'عيده'} ${left(days(TODAY, nextAt(b.occ)))}</a>`}</li>`;
  const father = f => {
    const n = nextAt(f.occ);
    return `<li class="ak-fa"><figure class="ak-arch ak-arch--sm"><img src="${f.pic}" alt="${esc(f.name)}" loading="lazy"></figure><h3 class="ak-fa__n">${f.name}</h3>
      <dl class="ak-fa__d">${f.rows.map(([k, d]) => `<div><dt>${k}</dt><dd>${gDate(d)}${d.length > 7 ? `<small>${cDate(d)}</small>` : ''}</dd></div>`).join('')}</dl>
      ${n ? `<a class="ak-fa__next" href="${occHref(f.occ)}">${fi('church')}عيده ${left(days(TODAY, n))}</a>` : ''}${f.film ? `<button class="ak-link" type="button" data-seek="${f.film}">${fi('play')}بيحكي في «حكاية أب»</button>` : ''}</li>`;
  };
  return sec('shepherds', head('shepherds', 'رعاتنا', 'آباؤنا الأساقفة والكهنة', 'اللي سبقونا، واللي ربنا يحافظ عليهم.')
    + `<div class="ak-pope"><img src="${POPE.pic}" alt="" loading="lazy"><div><b>${POPE.name}</b><small>${POPE.role} · جلوسه ${gDate(POPE.since)}</small></div></div>
    <ol class="ak-bps">${BISHOPS.map(bishop).join('')}</ol>
    <h3 class="ak-h3">${CROSS}آباء كنيستنا</h3><ul class="ak-fas">${FATHERS.map(father).join('')}</ul>`);
}

/* ---------- 6. the years: a short rail, one era at a time ---------- */
function years() {
  const era = q.get('era') || 'theo';
  const tile = r => `<li class="ak-yr${r.ours ? ' is-ours' : ''}${r.big ? ' is-big' : ''}"><b class="ak-yr__y">${year(r.d)}</b>
    <small class="ak-yr__d">${r.d.length > 7 ? gShort(r.d) : r.d.length > 4 ? gDate(r.d).split(' ')[0] : 'من غير يوم'}${r.d.length > 7 ? ` · ${cDate(r.d).split(' ').slice(0, 2).join(' ')}` : ''}</small>
    <p class="ak-yr__t">${r.t}</p>
    <div class="ak-yr__foot">${r.pic ? `<img src="${r.pic}" alt="" loading="lazy">` : `<span class="ak-yr__film">${fi('play')}</span>`}
      ${r.occ ? `<a href="${occHref(r.occ)}" aria-label="كارت المناسبة">${fi('church')}</a>` : ''}${r.film ? `<button type="button" data-seek="${r.film}" aria-label="في الفيلم">${fi('play')}</button>` : ''}${r.note ? `<em>${r.note}</em>` : ''}</div></li>`;
  return sec('years', head('years', 'عبر السنين', 'إيبارشيتنا وكنيستنا')
    + `<div class="ak-eras" role="tablist">${ERAS.map(e => `<button type="button" role="tab" aria-selected="${e.k === era}" data-era="${e.k}"><b>${e.span}</b><small>${e.title}</small></button>`).join('')}</div>
    <div class="ak-rail"><button class="ak-rail__go ak-rail__go--prev" type="button" data-rail="-1" aria-label="اللي قبله">‹</button>
      <ol class="ak-yrs" data-yrs>${YEARS.filter(r => r.era === era).map(tile).join('')}</ol>
      <button class="ak-rail__go ak-rail__go--next" type="button" data-rail="1" aria-label="اللي بعده">›</button></div>
    <p class="ak-legend"><i></i>الدهبي يخص كنيستنا. كل تاريخ من سجل الشخصيات، والقبطي محسوب.</p>`);
}

/* ---------- 7. the film ---------- */
function film() {
  return sec('film', head('film', 'فيلم تسجيلي', 'حكاية أب', 'سيرة مثلث الرحمات الأنبا ثاؤفيلس أول أسقف لإيبارشيتنا. وفيه أبونا القمص إبراهيم إسراڤيم بيحكي عن كنيستنا.')
    + `<div class="ak-film"><div data-film></div></div>
    <div class="ak-thanks"><img class="ak-thanks__sat" src="${FILM.logos.mesat}" alt="قناة ME Sat"><p>${FILM.credit.thanks} 🤍</p>
      <a class="ak-btn ak-btn--yt" href="${FILM.credit.youtube}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .6 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15.1V8.9l5.8 3.1Z" fill="currentColor"/></svg>شوفه على يوتيوب</a></div>
    <button class="ak-ours" type="button" data-seek="1477"><img src="local/ch/c10.webp" alt=""><span><small>${CROSS}كنيستنا في الفيلم</small><b>اسمع أبونا إبراهيم بيحكي</b><small>24:37 · سفاجا من أول 4 كنايس في الإيبارشية</small></span><i>${fi('play')}</i></button>
    <div class="ak-strip"><h3 class="ak-h3">${fi('list')}الفصول <small>18</small></h3><ol class="ak-chs">${FILM.chapters.map((c, i) => `<li><button type="button" class="ak-ch${c.ours ? ' is-ours' : ''}" data-seek="${c.t}" data-ch="${i}"><span class="ak-ch__img"><img src="${c.thumb}" alt="" loading="lazy"><em>${clock(c.t)}</em>${c.ours ? '<i>كنيستنا</i>' : ''}</span><b>${i + 1}. ${c.title}</b></button></li>`).join('')}</ol></div>`);
}

/* ---------- 8. the close ---------- */
const close = `<section class="ak-end"><img src="${ROOT}assets/img/bread/family-seal.webp" alt="" width="76" height="76"><h2 class="ak-end__t">عندك صورة قديمة أو معلومة عن كنيستنا؟</h2><p>ابعتهالنا، ونضيفها هنا.</p><a class="ak-btn ak-btn--gold" href="${ROOT}your-voice-matters/">صوتك يهمنا</a></section>`;

app.innerHTML = hero + nav + patrons() + story() + shepherds() + years() + film() + close;

/* the player */
const show = q.get('film') || '';
const player = mountFilm(app.querySelector('[data-film]'), FILM, { show, at: q.get('t') ? Number(q.get('t')) : null });
if (show === 'full') document.body.append(player.root);
const chs = [...app.querySelectorAll('.ak-ch')];
player.root.addEventListener('fp:chapter', e => chs.forEach((b, i) => b.classList.toggle('is-on', i === e.detail && player.root.classList.contains('is-started'))));

/* the shepherd's sheet (Bishop Theophilus's 12 milestones) */
function bio() {
  const d = document.createElement('dialog');
  d.className = 'ak-sheet';
  d.innerHTML = `<button class="ak-sheet__x" type="button" data-x aria-label="اقفل">✕</button>
    <div class="ak-bio"><img src="${M('cf1afea8')}" alt=""><div><p class="ak-kick ak-kick--s">${CROSS}<span>سيرته</span></p><h2 class="ak-h ak-h--s">مثلث الرحمات الأنبا ثاؤفيلس</h2><p class="ak-sub">1942 – 2019 · أول أسقف للبحر الأحمر</p></div></div>
    <ol class="ak-mile">${THEOPHILUS.map(([dt, t, note, ft]) => `<li><b>${dt ? (dt.length > 4 ? gDate(dt) : dt) : '—'}</b><span>${t}${note ? `<small>${note}</small>` : ''}</span>${ft ? `<button type="button" class="ak-link ak-link--s" data-seek="${ft}" data-x>${fi('play')}${clock(ft)}</button>` : '<i></i>'}</li>`).join('')}</ol>
    <p class="ak-legend">لو المصادر اختلفت، الفيلم هو اللي بيمشي.</p>`;
  document.body.append(d); d.showModal();
  d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === d) { d.close(); d.remove(); } });
}

/* clicks */
app.addEventListener('click', e => {
  const s = e.target.closest('[data-seek]');
  if (s) { e.preventDefault(); document.getElementById('film').scrollIntoView({ behavior: 'smooth' }); player.seek(Number(s.dataset.seek), true); return; }
  const h = e.target.closest('[data-hymn]');
  if (h) { openHymn(h.dataset.hymn, { autoplay: !h.hasAttribute('data-read') }); return; }
  if (e.target.closest('[data-bio]')) { bio(); return; }
  const er = e.target.closest('[data-era]');
  if (er) { const u = new URL(location.href); u.searchParams.set('era', er.dataset.era); history.replaceState(null, '', u); app.querySelector('#years').outerHTML = years(); return; }
  const r = e.target.closest('[data-rail]');
  if (r) { const yrs = app.querySelector('[data-yrs]'); yrs.scrollBy({ left: -Number(r.dataset.rail) * yrs.clientWidth * 0.8, behavior: 'smooth' }); }
});
document.addEventListener('click', e => { const s = e.target.closest('dialog [data-seek]'); if (s) { document.getElementById('film').scrollIntoView(); player.seek(Number(s.dataset.seek), true); } });

/* the section bar follows the scroll */
const links = [...app.querySelectorAll('.ak-nav a')];
const mark = () => { let cur = null; for (const a of links) { const el = document.getElementById(a.getAttribute('href').slice(1)); if (el && el.getBoundingClientRect().top < 180) cur = a; } links.forEach(a => a.classList.toggle('on', a === cur)); };
addEventListener('scroll', mark, { passive: true }); mark();

/* the preview's screenshots are full pages: every picture now (the build keeps loading=lazy) */
for (const img of document.querySelectorAll('img[loading=lazy]')) img.loading = 'eager';
await Promise.all([...document.images].map(i => i.decode().catch(() => {})));

/* the entrance (first visit; ?gate=0 skips) */
const { runGate } = await import('./gate.js');
if (q.get('gate') !== '0' && !q.get('at') && !q.get('hymn') && !q.get('bio') && !show) runGate({ hold: q.get('gate') === 'hold' ? Number(q.get('gt') || 9) : null });
if (q.get('at')) document.getElementById(q.get('at'))?.scrollIntoView();
if (q.get('hymn')) await openHymn(q.get('hymn'), { hold: q.get('ht') ? Number(q.get('ht')) : null });
if (q.get('bio')) bio();
html.dataset.ready = '1';
