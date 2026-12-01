/*
 * «خبزنا اليومي» P7 — «حول كنيستنا» (/our-church/), the preview. The page is drawn by the site's REAL page renderer
 * (assets/js/page/view.js: the banner, the title, the about card, the section bar), styled by the real page.css; the
 * new parts (the sections, the film player) are this folder's p7.css / film.js (→ page.css, assets/js/film/ in the build).
 *
 *   ?film=resume|playing|quality|speed|full   the player's states (for the shots)     &t=1477  a deep link
 *   ?open=1   Bishop Theophilus's full timeline open      ?at=<id>  scroll to a section first
 */
import { createView } from '../../../../assets/js/page/view.js';
import { sanitizePage } from '../../../../assets/js/page/model.js';
import { cleanOccasions, upcoming } from '../../../../assets/js/bread/occasions.js';
import { toGregorian, MONTHS } from '../../../../assets/js/bread/coptic.js';
import { mountFilm, fi, clock } from './film.js';
import { ROOT, M, SOURCES, srcNo, STORY, YEARS, THEOPHILUS, FATHERS, BEFORE, FILM, gDate, cDate } from './data.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TODAY = '2026-12-02';
const occ = cleanOccasions(await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json()));
const nextOf = id => upcoming(occ, TODAY).find(x => x.o.id === id);
const occHref = id => `${ROOT}daily-bread/?s=church&o=${id}`;
const filmHref = t => `#film?t=${t}`;
const left = n => (n === 0 ? 'النهارده' : n === 1 ? 'بكره' : n < 11 ? `بعد ${AR(n)} أيام` : `بعد ${AR(n)} يوم`);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/* 1. the real page: banner, title, tagline, «عن كنيستنا» */
const page = sanitizePage({
  schema: 1, v: 'p7preview0001', id: 'pg-ourchurch', slug: 'our-church', title: 'حول كنيستنا',
  tagline: 'كنيسة الشهيد العظيم أبي سيفين بسفاجا · إيبارشية البحر الأحمر',
  description: 'هنا حكاية كنيستنا من أول كنيسة خشب لحد النهارده، وآباؤها، وإيبارشيتنا، وفيلم «حكاية أب» عن مثلث الرحمات الأنبا ثاؤفيلس. كل تاريخ هنا معاه مصدره، واللي منعرفش سنته بنحكيه من غير سنة.\n\nعندك صورة قديمة أو معلومة عن كنيستنا؟ ابعتهالنا من «صوتك يهمنا» في آخر الصفحة.',
  theme: '', cover: { src: 'media/2026/img-7e55bbcd.webp', thumb: 'media/2026/img-7e55bbcd.webp', w: 840, h: 630, alt: 'أثناء تدشين مذبح القديس العظيم أبي سيفين بسفاجا', color: '#3a2d20' },
  hero: null, partner: null, media: [], team: null, publishedAt: '2026-12-02T10:00'
});
const main = document.getElementById('page-main');
const view = createView({ main, live: document.getElementById('page-live'), rootUrl: new URL(ROOT, location.href), mediaUrl: s => new URL(s, new URL(ROOT, location.href)).href, onClip: () => {} });
view.page(page, { reduced: true });
const art = main.querySelector('article.svc');
art.querySelector('#about-title').textContent = 'عن كنيستنا';
const acts = art.querySelector('.svc-acts');
acts.insertAdjacentHTML('afterbegin', `<a class="btn btn--primary svc-play" href="#film"><span class="svc-ic svc-ic--round">${fi('play')}</span><span>اتفرّج على «حكاية أب»</span></a>`);
(art.querySelector('.phero__media') || art.querySelector('.phero'))?.insertAdjacentHTML('beforeend', '<span class="oc-cap">أثناء تدشين مذبح القديس العظيم أبي سيفين بسفاجا</span>');

/* 2. the sections */
const sec = (id, title, sub, body, cls = '') => `<section class="pg-section oc-sec ${cls}" id="${id}" aria-labelledby="${id}-t"><header class="oc-head"><h2 class="pg-head__title svc-h" id="${id}-t">${title}</h2>${sub ? `<p class="oc-sub">${sub}</p>` : ''}</header>${body}</section>`;
const srcPill = (k, more = []) => `<span class="oc-src" title="${esc([k, ...more].map(x => SOURCES[srcNo(x) - 1][1]).join(' · '))}">${[k, ...more].map(x => `<a href="#src-${srcNo(x)}">${AR(srcNo(x))}</a>`).join('')}</span>`;

function story() {
  const card = s => `<li class="oc-stage${s.soon ? ' oc-stage--now' : ''}">
    <span class="oc-stage__n" aria-hidden="true">${typeof s.n === 'number' ? AR(s.n) : s.n}</span>
    <div class="oc-stage__body"><h3 class="oc-stage__t">${s.title}</h3><p>${s.text}</p>
      ${s.noYear ? `<p class="oc-noyear">${fi('church')}${s.noYear}</p>` : ''}
      ${s.pics.length ? `<div class="oc-pics oc-pics--${s.pics.length}">${s.pics.map(([src, cap]) => `<figure><img src="${src}" alt="${esc(cap)}" loading="lazy"><figcaption>${cap}</figcaption></figure>`).join('')}</div>` : ''}
      ${s.soon ? `<div class="oc-soon"><span>${fi('church')}</span><b>${s.soon}</b><small>أول ما تتصوّر، بتتضاف هنا. مفيش صور متركّبة للكنيسة.</small></div>` : ''}
      ${s.src.length ? `<p class="oc-from">المصدر ${srcPill(s.src[0], s.src.slice(1))}</p>` : ''}</div></li>`;
  return sec('story', 'حكاية كنيستنا', 'من أول كنيسة خشب لحد النهارده. السنين مش مكتوبة في أي مصدر عندنا، فبنحكيها من غير سنين.', `<ol class="oc-stages">${STORY.map(card).join('')}</ol>`);
}

function film() {
  return sec('film', 'حكاية أب', 'الفيلم التسجيلي عن سيرة مثلث الرحمات الأنبا ثاؤفيلس أول أسقف لإيبارشيتنا. وفيه أبونا القمص إبراهيم إسراڤيم بيحكي عن كنيستنا.',
    `<div class="oc-film" data-film></div>
    <div class="fp-credit">
      <img class="fp-credit__logo fp-credit__logo--fam" src="${FILM.logos.right}" alt="أسرة البابا أثناسيوس">
      <div class="fp-credit__words"><b>${FILM.credit.made}</b><span>${FILM.credit.by}</span><span class="fp-credit__thanks">${FILM.credit.thanks}</span>
        <a href="${FILM.credit.youtube}" target="_blank" rel="noopener">الفيلم على يوتيوب ${fi('ext')}</a></div>
      <img class="fp-credit__logo fp-credit__logo--sat" src="${FILM.logos.left}" alt="قناة ME Sat">
    </div>
    <a class="oc-ours" href="${filmHref(1477)}" data-seek="1477"><img src="local/ch/c10.webp" alt=""><span><small>${fi('church')}كنيستنا في الفيلم</small><b>اسمع أبونا إبراهيم إسراڤيم بيحكي (٢٤:٣٧)</b><small>سفاجا كانت من أول ٤ كنايس في الإيبارشية</small></span><i>${fi('play')}</i></a>
    <div class="fp-chapters"><h3 class="oc-h3">${fi('list')}الفصول <small>${AR(18)} فصل</small></h3>
      <ol class="fp-chs">${FILM.chapters.map((c, i) => `<li><button type="button" class="fp-ch${c.ours ? ' is-ours' : ''}" data-seek="${c.t}" data-ch="${i}">
        <span class="fp-ch__img"><img src="${c.thumb}" alt="" loading="lazy"><span class="fp-ch__at">${clock(c.t)}</span></span>
        <span class="fp-ch__w"><b>${AR(i + 1)}. ${c.title}</b><small>${c.sub}</small>${c.ours ? '<em>كنيستنا</em>' : ''}</span></button></li>`).join('')}</ol></div>`);
}

function years() {
  const row = r => {
    const year = AR(r.d.slice(0, 4));
    const day = r.d.length > 4 ? gDate(r.d) : 'من غير يوم';
    const cop = cDate(r.d);
    return `<li class="oc-yr${r.ours ? ' is-ours' : ''}${r.big ? ' is-big' : ''}"><span class="oc-yr__dot" aria-hidden="true"></span>
      <b class="oc-yr__y">${year}</b>
      <div class="oc-yr__card">${r.pic ? `<img class="oc-yr__pic" src="${r.pic}" alt="" loading="lazy">` : ''}
        <div class="oc-yr__w"><small class="oc-yr__d">${day}${cop ? ` · ${cop}` : ''}</small><p>${r.t}</p>
          <div class="oc-yr__foot">${r.filmOnly ? '<span class="oc-tag oc-tag--film">من الفيلم بس</span>' : ''}${r.src === 'owner' ? '<span class="oc-tag">من غير مصدر مكتوب لسه</span>' : ''}
            ${r.occ ? `<a class="oc-link" href="${occHref(r.occ)}">${fi('church')}كارت المناسبة</a>` : ''}${r.film ? `<a class="oc-link" href="${filmHref(r.film)}" data-seek="${r.film}">${fi('play')}في الفيلم ${clock(r.film)}</a>` : ''}
            ${srcPill(r.src, r.more || [])}</div></div></div></li>`;
  };
  return sec('years', 'إيبارشيتنا وكنيستنا عبر السنين', 'التواريخ من السجل اللي بنحدّثه من الأدمن، والقبطي محسوب. الدهبي يخص كنيستنا.', `<ol class="oc-years">${YEARS.map(row).join('')}</ol>`);
}

function theophilus() {
  const st = { ok: ['مؤكد', 'ok'], film: ['من الفيلم', 'film'], conflict: ['فيه اختلاف', 'warn'] };
  const rows = THEOPHILUS.map(([d, t, s, note, ft]) => `<li><span class="oc-tl__d">${d ? (d.length > 4 ? gDate(d) : AR(d)) : '—'}${d.length > 4 ? `<small>${cDate(d)}</small>` : ''}</span>
    <span class="oc-tl__t"><b>${t}</b>${note ? `<small>${note}</small>` : ''}</span><span class="oc-tag oc-tag--${st[s][1]}">${st[s][0]}</span>${ft ? `<a class="oc-link" href="${filmHref(ft)}" data-seek="${ft}">${fi('play')}${clock(ft)}</a>` : '<i></i>'}</li>`).join('');
  return sec('theophilus', 'مثلث الرحمات الأنبا ثاؤفيلس', 'أول أسقف لإيبارشية البحر الأحمر، ١٤ يونيو ١٩٩٢ لحد نياحته ١٢ فبراير ٢٠١٩.',
    `<div class="oc-bishop"><img src="${M('cf1afea8')}" alt="مثلث الرحمات الأنبا ثاؤفيلس" loading="lazy"><div><p>اترسم أسقف على إيد البابا شنودة الثالث، وكانت الإيبارشية في الأول ٧ كهنة و٤ كنايس من الزعفرانة لحلايب وشلاتين، ومنهم كنيستنا. في حبريته اتبنت كنايس واترسم كهنة وشمامسة، واتدشّن مذبح كنيستنا.</p>
      <p class="oc-bishop__links"><a class="oc-link" href="${occHref('theophilusrepose')}">${fi('church')}ذكرى نياحته (${left(days(TODAY, nextOf('theophilusrepose').at))})</a><a class="oc-link" href="#film">${fi('play')}الفيلم</a></p></div></div>
    <details class="oc-tl"${q.get('open') ? ' open' : ''}><summary>${fi('list')}خطه الزمني كامل <small>${AR(12)} محطة</small></summary><ol>${rows}</ol>
      <p class="oc-tl__note">لو تاريخ مختلف بين المصادر، الفيلم هو اللي بيمشي، والاختلاف مكتوب جنبه. المحطات من سجل الشخصيات.</p></details>`);
}

function fathers() {
  const one = f => {
    const n = f.occ && nextOf(f.occ);
    return `<li class="oc-fa${f.lead ? ' oc-fa--lead' : ''}"><img class="oc-fa__pic" src="${f.pic}" alt="${esc(f.name)}" loading="lazy">
      <div class="oc-fa__w"><b>${f.name}</b><small>${f.role}</small>
        <dl>${f.rows.map(([k, d]) => `<div><dt>${k}</dt><dd>${gDate(d)}${d.length > 7 ? `<small>${cDate(d)}</small>` : '<small>اليوم مش معروف لسه</small>'}</dd></div>`).join('')}</dl>
        ${n ? `<a class="oc-fa__next" href="${occHref(f.occ)}">${fi('church')}عيده الجاي ${left(days(TODAY, n.at))}</a>` : ''}
        ${f.film ? `<a class="oc-link" href="${filmHref(f.film)}" data-seek="${f.film}">${fi('play')}بيتكلم في «حكاية أب»</a>` : ''}</div></li>`;
  };
  return sec('fathers', 'آباء كنيستنا', 'ربنا يحافظ عليهم ويديم رعايتهم.',
    `<ul class="oc-fas">${FATHERS.map(one).join('')}</ul>
    <h3 class="oc-h3">اللي سبقونا</h3><ul class="oc-before">${BEFORE.map(b => `<li><img src="${b.pic}" alt="" loading="lazy"><span><b>${b.name}</b><small>${b.role}</small></span><a class="oc-link" href="#${b.id === 'theophilus' ? 'theophilus' : 'years'}">${fi('list')}سيرته</a></li>`).join('')}</ul>`);
}

function patrons() {
  const Y = 1743;
  const box = (p, kicker, cls, more) => {
    const ds = p.days.map(d => { const [m, dd] = d.coptic.split('-').map(Number); let g = toGregorian(Y, m, dd); if (g < TODAY) g = toGregorian(Y + 1, m, dd); return [d.kind, `${AR(dd)} ${MONTHS[m - 1]}`, g]; }).sort((a, b) => (a[2] < b[2] ? -1 : 1));
    return `<article class="oc-pat ${cls}"><img class="oc-pat__pic" src="${ROOT}${p.img.slice(1)}" alt="" loading="lazy">${p.ai ? '<span class="oc-pat__ai">صورة تعبيرية</span>' : ''}
      <div class="oc-pat__w"><small class="oc-pat__k">${kicker}</small><b>${p.name}</b>
      <ul>${ds.map(([k, c, g]) => `<li><span>${k}</span><b>${c}</b><small>${gDate(g)} · ${left(days(TODAY, g))}</small></li>`).join('')}</ul>
      ${more}</div></article>`;
  };
  return sec('patrons', 'شفيع كنيستنا وشفيع أسرتنا', '',
    `<div class="oc-pats">${box(occ.patrons.patron, 'شفيع كنيستنا', 'oc-pat--church', `<details class="oc-praise"><summary>${fi('list')}تمجيد الشهيد العظيم أبي سيفين</summary><ol>${occ.patrons.patron.praise.verses.slice(0, 4).map(v => `<li>${v.map(esc).join('<br>')}</li>`).join('')}<li>…</li></ol></details>`)}
    ${box(occ.patrons.family, 'شفيع أسرتنا', 'oc-pat--family', '<p class="oc-pat__note">حامي الإيمان، وشفيع أسرة البابا أثناسيوس للشباب.</p>')}</div>
    <p class="oc-note">«تذكار تكريس كنيسة الشهيد فيلوباتير» (٢٥ أبيب) عيد كنسي لكل كنايس أبي سيفين، مش تاريخ تدشين كنيستنا.</p>`);
}

function sources() {
  return sec('sources', 'المصادر', 'الأرقام اللي جنب كل سطر بتوديك هنا.',
    `<ol class="oc-srcs">${SOURCES.map(([k, t, u], i) => `<li id="src-${i + 1}"><span>${AR(i + 1)}</span>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t} ${fi('ext')}</a>` : `<b>${t}</b>`}</li>`).join('')}</ol>
    <a class="oc-voice" href="${ROOT}your-voice-matters/"><span>${fi('church')}</span><b>عندك صورة قديمة أو معلومة عن كنيستنا؟</b><small>ابعتهالنا من «صوتك يهمنا»، ونضيفها هنا بمصدرها.</small><i>‹</i></a>`);
}

const about = art.querySelector('#svc-about');
about.insertAdjacentHTML('beforebegin', `<nav class="svc-tabs oc-tabs" aria-label="أقسام الصفحة">${[['story', 'الحكاية'], ['film', 'الفيلم'], ['years', 'عبر السنين'], ['fathers', 'الآباء'], ['patrons', 'الشفعاء'], ['sources', 'المصادر']].map(([k, w]) => `<a href="#${k}">${w}</a>`).join('')}</nav>`);
about.insertAdjacentHTML('afterend', story() + film() + years() + theophilus() + fathers() + patrons() + sources());
art.querySelector('.svc-more')?.remove();

/* the player */
const show = q.get('film') || '';
const player = mountFilm(art.querySelector('[data-film]'), FILM, { show, at: q.get('t') ? Number(q.get('t')) : null });
if (show === 'full') document.body.append(player.root);   // the browser's full screen, drawn over everything for the shot
const chs = [...art.querySelectorAll('.fp-ch')];
player.root.addEventListener('fp:chapter', e => chs.forEach((b, i) => b.classList.toggle('is-on', i === e.detail && player.root.classList.contains('is-started'))));
player.root.dispatchEvent(new CustomEvent('fp:chapter', { detail: FILM.chapters.findLastIndex(c => player.t >= c.t) }));
art.addEventListener('click', e => {
  const s = e.target.closest('[data-seek]');
  if (!s) return;
  e.preventDefault();
  document.getElementById('film').scrollIntoView({ behavior: 'smooth' });
  player.seek(Number(s.dataset.seek), true);
});

/* the section bar (the real one's behaviour) */
const links = [...art.querySelectorAll('.oc-tabs a')];
const mark = () => { let cur = links[0]; for (const a of links) { const s = document.getElementById(a.getAttribute('href').slice(1)); if (s && s.getBoundingClientRect().top < 160) cur = a; } links.forEach(a => a.classList.toggle('on', a === cur)); };
addEventListener('scroll', mark, { passive: true }); mark();
document.documentElement.style.setProperty('--svc-top', `${Math.floor(document.querySelector('.pbar').getBoundingClientRect().height)}px`);

// the preview's screenshots are full pages: every picture now (the build keeps loading=lazy)
for (const img of document.querySelectorAll('img[loading=lazy]')) img.loading = 'eager';
await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
if (q.get('at')) document.getElementById(q.get('at'))?.scrollIntoView();
html.classList.remove('is-intro');
html.dataset.ready = '1';
