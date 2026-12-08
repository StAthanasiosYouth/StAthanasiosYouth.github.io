/*
 * «حول كنيستنا» (/our-church/) — the page, as approved in the P7 preview (docs/daily-bread/saints/p7, rev. 3–12f).
 * Opened by main.js only while OUR_CHURCH = 1; the film plays only while FILMS = 1 and it is published. Owner 2026-12-02 (second feedback):
 * a luminous page (warm ivory, gold, wine; no gloomy navy), «beyond imagination»; every section with an animation of its
 * own that draws the church's history as you scroll; the cover made in Photoshop from the owner's parts (the two patrons
 * cut out with GPT); the entrance every visit, no skip, with the youth's own videos easing in under the hymn's words;
 * the Abu Sefein hymn written as it is sung; no YouTube button, no «صورة تعبيرية» on this page; the family's logo stays
 * on the video in full screen.
 *
 *   ?gate=0            no entrance (screens below)      ?gate=hold&gt=<s>  the entrance frozen at <s> s
 *   ?hymn=mercurius|athanasius &ht=<s>                  the hymn sheet, frozen at <s> s
 *   ?bio=theophilus    the bishop's sheet               ?film=…&t=…   the player's states (film.js)
 *   ?at=<section id>   scroll there (all animations shown)        ?era=qena|theo|ilar
 *   ?alb=past|altar|sons|faces   the album's group (P8)       ?lb=<set>:<n>   a photo of a set (data.js SETS), large
 */
import { cleanOccasions, upcoming } from '../bread/occasions.js';
import { toGregorian, toCoptic, MONTHS } from '../bread/coptic.js';
import { churchState } from './state.js';
import { mountFilm, fi, clock } from './film.js';
import { ROOT, M, L, ORIGIN, STORY, SETS, TODAY_TOUR, BEGIN, BEGIN_CAP, MAKARIOS, THEO, PRIESTS, PEOPLE, MEMORY, FATHER, ALBUM, WEDDING, PATRONS, POPE, BISHOPS, FATHERS, THEOPHILUS, ERAS, YEARS, FILM, gDate, gShort, cDate, filmFrom } from './data.js';
import { openHymn } from './hymn.js';
import { paper } from './paper.js';
import { runGate } from './gate.js';
import { mountTeaser } from './teaser.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ST = await churchState();
const live = ST.films && ST.list.find(f => f.slug === FILM.slug);
if (live) filmFrom(ST.api, live);
const occ = cleanOccasions(await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json()));
const nextAt = id => (upcoming(occ, TODAY).find(x => x.o.id === id) || {}).at;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// the count in correct Arabic: اليوم، غدًا، بعد يومين، بعد 3–10 أيام، بعد 11–99 يومًا، بعد 100 يوم، بعد 103 أيام، بعد 115 يومًا…
const dayWord = n => { const r = n % 100; return r >= 3 && r <= 10 ? 'أيام' : r >= 11 ? 'يومًا' : 'يوم'; };
const left = n => (n === 0 ? 'اليوم' : n === 1 ? 'غدًا' : n === 2 ? 'بعد يومين' : `بعد ${n} ${dayWord(n)}`);
// a person's next remembrance: the soonest of his own occasions, named for what it is (owner: not «عيده» for everyone)
const soonest = list => (list || []).map(([id, word]) => ({ id, word, at: nextAt(id) })).filter(x => x.at).sort((a, b) => a.at.localeCompare(b.at))[0];
const occHref = id => `${ROOT}daily-bread/?s=church&o=${id}`;
const year = iso => iso.slice(0, 4);
const app = document.getElementById('ak');

/* ---------- ornaments ---------- */
const CROSS = '<svg class="ak-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4v4h4v4h-4v12h-4V10H6V6h4z" fill="currentColor"/></svg>';
const ARCH = (cls = '') => `<svg class="ak-archline ${cls}" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M6 398V150C6 70 70 6 150 6s144 64 144 144v248"/></svg>`;
const head = (id, kicker, title, sub = '') => `<header class="ak-head" data-anim="head"><p class="ak-kick"><i></i>${CROSS}<span>${kicker}</span>${CROSS}<i></i></p><h2 class="ak-h" id="${id}-t">${title}</h2>${sub ? `<p class="ak-sub">${sub}</p>` : ''}</header>`;
const sec = (id, body, cls = '') => `<section class="ak-sec ak-sec--${id} ${cls}" id="${id}" aria-labelledby="${id}-t"><div class="ak-in">${body}</div></section>`;

/* ---------- 1. the cover (Photoshop, from the owner's parts), the gold title in the middle ---------- */
const hero = `<section class="ak-hero" id="top" aria-label="حول كنيستنا">
  <picture class="ak-hero__art"><source media="(max-width: 760px)" srcset="${L('cover-church-1280.webp')}"><img src="${L('cover-church-2560.webp')}" alt="شفيع كنيستنا أبي سيفين وشفيع أسرتنا البابا أثناسيوس، وآباؤنا البطاركة والأساقفة والكهنة"></picture>
  <span class="ak-hero__rays" aria-hidden="true"></span><span class="ak-hero__dust" aria-hidden="true"></span>
  <div class="ak-hero__words">
    <p class="ak-hero__k">كنيسة الشهيد العظيم أبي سيفين · سفاجا</p>
    <h1 class="ak-title"><span>حول كنيستنا</span></h1>
    <p class="ak-hero__lead">من الكنيسة الخشبية الأولى إلى اليوم</p>
  </div>
  <a class="ak-hero__down" href="#patrons" aria-label="إلى المحتوى"><i></i></a>
</section>`;

/* ---------- 2. the chapter rail: a gold thread that fills as you go, a cross for each chapter ---------- */
const NAV = [['patrons', 'شفعاؤنا'], ['story', 'تاريخ كنيستنا'], ['shepherds', 'رعاتنا'], ['father', 'أبونا إبراهيم'], ['years', 'عبر السنين'], ['film', 'حكاية أب']];
const nav = `<nav class="ak-rail2" aria-label="فصول الصفحة"><span class="ak-rail2__thread"><i data-progress></i></span>
  ${NAV.map(([k, w], i) => `<a href="#${k}" data-chap="${k}"><span class="ak-rail2__mark">${CROSS}</span><b>${w}</b><small>${['I', 'II', 'III', 'IV', 'V', 'VI'][i]}</small></a>`).join('')}</nav>
  <button class="ak-pill" type="button" data-pill aria-label="فصول الصفحة"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" pathLength="1"/><circle class="ak-pill__p" cx="18" cy="18" r="16" pathLength="1" data-pillp/></svg><b data-pillw>شفعاؤنا</b></button>`;

/* ---------- 3. our patrons: two doors open, each saint rises in his arch ---------- */
function patrons() {
  const Y = toCoptic(TODAY).y;   // this Coptic year (a day already past moves to the next)
  const card = (p, file, cut) => {
    const ds = file.days.map(d => { const [m, dd] = d.coptic.split('-').map(Number); let g = toGregorian(Y, m, dd); if (g < TODAY) g = toGregorian(Y + 1, m, dd); return { k: d.kind, c: `${dd} ${MONTHS[m - 1]}`, g }; }).sort((a, b) => (a.g < b.g ? -1 : 1));
    return `<article class="ak-pat ak-pat--${p.tone}" data-anim="doors">
      <div class="ak-pat__stage"><span class="ak-pat__door ak-pat__door--a"></span><span class="ak-pat__door ak-pat__door--b"></span><span class="ak-pat__halo"></span><img class="ak-pat__cut" src="${cut}" alt="${esc(p.name)}" loading="lazy">${ARCH()}</div>
      <div class="ak-pat__w"><p class="ak-pat__k">${p.kicker}</p><h3 class="ak-pat__n">${p.name}</h3><p class="ak-pat__s">${p.sub}</p>
        <ul class="ak-pat__days">${ds.map((d, i) => `<li data-st="--i:${i}"${i === 0 ? ' class="is-next"' : ''}><b>${d.c}</b><span>${d.k}</span><small>${gShort(d.g)} · ${left(days(TODAY, d.g))}</small></li>`).join('')}</ul>
        <div class="ak-pat__acts"><button class="ak-btn ak-btn--gold" type="button" data-hymn="${p.hymn}"><span class="ak-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>استمع إلى المديح</button>
          <button class="ak-btn" type="button" data-hymn="${p.hymn}" data-read>${fi('list')}نص المديح</button></div></div></article>`;
  };
  return sec('patrons', head('patrons', 'شفعاؤنا', 'شفيع كنيستنا وشفيع أسرتنا') + `<div class="ak-pats">${card(PATRONS[0], occ.patrons.patron, L('abusefein-cut.webp'))}${card(PATRONS[1], occ.patrons.family, L('athanasius-cut.webp'))}</div>`);
}

/* ---------- P8: the old prints. A row of paper prints that fills its width and keeps every photo whole (no crop): the
   rows are balanced (a 5 + 1 never happens) and each row's height follows its photos (justify(), below). A tap opens the
   set large (lightbox). `from` is the first photo's place in its set. ---------- */
const prints = (key, list, cls = '', from = 0) => `<ul class="ak-jr ${cls}" data-anim="develop" data-jr>${list.map((p, i) => `<li class="ak-print" data-ar="${(p.w / p.h).toFixed(4)}" data-st="--i:${i}"><button type="button" data-lb="${key}:${i + from}" aria-label="${esc(p.alt || p.cap || 'صورة')}"><img src="${p.small}" alt="${esc(p.alt || p.cap)}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async"></button></li>`).join('')}</ul>`;
const more = (key, n, word) => `<button class="ak-link" type="button" data-lb="${key}:0">${fi('list')}${word}<small class="ak-n">${n}</small></button>`;

/* ---------- 4. the story: the arches draw themselves in gold, then the pictures rise into them ---------- */
function story() {
  const win = (s, i) => `<li class="ak-win${s.soon ? ' ak-win--soon' : ''}" data-anim="draw" data-st="--i:${i}"><span class="ak-win__n">${s.n}</span>
    <figure class="ak-photo">${s.soon ? `<div class="ak-arch__soon">${CROSS}<b>صورة الكنيسة الحالية</b><small>تُضاف قريبًا</small></div>` : `<button type="button" class="ak-photo__go" data-lb="${s.set}:0" aria-label="${esc(s.setCap)}"><img src="${s.pic}" alt="${esc(s.cap)}" loading="lazy"></button>`}</figure>
    <p class="ak-win__k">${s.k}</p><h3 class="ak-win__t">${s.title}</h3><p class="ak-win__p">${s.text}</p>${s.set ? more(s.set, SETS[s.set].length, s.setCap) : ''}</li>`;
  const altar = STORY[3];
  const block = (cls, key, T) => `<article class="ak-mem ${cls}"><div class="ak-mem__w" data-anim="rise"><p class="ak-win__k">${CROSS}${T.kicker || 'من ذاكرة كنيستنا'}</p><h3 class="ak-mem__t">${T.title}</h3><p class="ak-mem__p">${T.text}</p></div>${prints(key, SETS[key])}</article>`;
  return sec('story', head('story', ORIGIN.kicker, ORIGIN.title, ORIGIN.intro)
    + `<ol class="ak-wins" data-anim="thread">${STORY.slice(0, 3).map(win).join('')}</ol>
    <article class="ak-altar" data-anim="light"><figure class="ak-altar__pic"><img src="${altar.pic}" alt="${esc(altar.cap)}" loading="lazy"><span class="ak-altar__sweep"></span></figure>
      <div class="ak-altar__w"><p class="ak-win__k">${CROSS}${altar.k}</p><h3 class="ak-altar__t">${altar.title}</h3><p>${altar.text}</p></div></article>
    ${block('ak-mem--today', 'today', TODAY_TOUR)}${block('ak-mem--wed', 'weddings', { ...WEDDING, kicker: 'من أرشيف كنيستنا' })}${block('ak-mem--people', 'people', { ...PEOPLE, kicker: 'من أرشيف كنيستنا' })}`);
}

/* ---------- 5. the shepherds: a gold line runs from one bishop to the next, their rings close, the fathers turn in ---------- */
function shepherds() {
  const bishop = (b, i) => `<li class="ak-bp${b.reposed ? ' is-reposed' : ' is-living'}" data-st="--i:${i}"><span class="ak-bp__ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" pathLength="1"/></svg><img src="${b.pic}" alt="${esc(b.name)}" loading="lazy"></span>
    <p class="ak-bp__y"><b data-count="${year(b.from)}">${year(b.from)}</b><i></i><b ${b.to ? `data-count="${year(b.to)}"` : ''}>${b.to ? year(b.to) : 'حتى الآن'}</b></p>
    <h3 class="ak-bp__n">${b.name}</h3><p class="ak-bp__r">${b.role}</p><p class="ak-bp__note">${b.note}</p>
    <p class="ak-bp__tag">${b.reposed ? `تنيّح في ${gDate(b.to)}` : 'أدام الرب حياته وثبّت رئاسته سنين عديدة وأزمنة سالمة'}</p>
    ${b.more ? `<button class="ak-link" type="button" data-bio="${b.id}">${fi('list')}سيرته في 12 محطة</button>` : (x => x ? `<a class="ak-link" href="${occHref(x.id)}">${fi('church')}${x.word} ${left(days(TODAY, x.at))}</a>` : '')(soonest(b.occs))}</li>`;
  const father = (f, i) => {
    const x = soonest(f.occs);
    return `<li class="ak-fa" data-st="--i:${i}"><figure class="ak-arch ak-arch--sm"><img src="${f.pic}" alt="${esc(f.name)}" loading="lazy"></figure><h3 class="ak-fa__n">${f.name}</h3>
      <dl class="ak-fa__d">${f.rows.map(([k, d]) => `<div><dt>${k}</dt><dd>${gDate(d)}${d.length > 7 ? `<small>${cDate(d)}</small>` : ''}</dd></div>`).join('')}</dl>
      ${x ? `<a class="ak-fa__next" href="${occHref(x.id)}">${fi('church')}${x.word} ${left(days(TODAY, x.at))}</a>` : ''}${f.id === 'ibrahimisravim' ? `<a class="ak-link" href="#father">${fi('list')}${FATHER.albumWord}</a>` : ''}${f.film ? `<button class="ak-link" type="button" data-seek="${f.film}">${fi('play')}<span>شهادته في فيلم <span class="ak-nw">«حكاية أب»</span></span></button>` : ''}</li>`;
  };
  // the two bishops of our beginnings, each with his photos (owner 2026-12-03: a proper place for the bishops' photos)
  const mk = MAKARIOS, th = THEO;
  const memories = `<div class="ak-bmem">
    <article class="ak-bmem__p ak-bmem__p--mk" data-anim="rise"><header><p class="ak-win__k">${CROSS}${mk.kicker}</p><h3 class="ak-mem__t">${mk.title}</h3><p class="ak-bmem__sub">${mk.sub}</p></header>
      <p class="ak-mem__p">${mk.text}</p>${prints('makarios', SETS.makarios, 'ak-jr--s')}</article>
    <article class="ak-bmem__p ak-bmem__p--th" data-anim="rise"><header><p class="ak-win__k">${CROSS}${th.kicker}</p><h3 class="ak-mem__t">${th.title}</h3></header>
      <p class="ak-mem__p">${th.text}</p><h4 class="ak-bmem__h">${th.setTitle}</h4><p class="ak-bmem__sub">${th.setText}</p>${prints('theophilus', SETS.theophilus, 'ak-jr--s')}
      <p class="ak-bmem__acts"><button class="ak-link" type="button" data-seek="${th.film}">${fi('play')}<span>من فيلم <span class="ak-nw">«حكاية أب»</span></span></button><button class="ak-link" type="button" data-bio="theophilus">${fi('list')}سيرته في 12 محطة</button></p></article></div>`;
  return sec('shepherds', head('shepherds', 'رعاتنا', 'آباؤنا الرعاة', 'آباء حملوا أمانة الرعاية والخدمة عبر الأجيال، نذكر بمحبة من رقدوا على رجاء القيامة، ونصلّي من أجل من يواصلون المسيرة.')
    + `<div class="ak-pope" data-anim="rise"><img src="${POPE.pic}" alt="" loading="lazy"><div><b>${POPE.name}</b><small>${POPE.role}، تجلّس على الكرسي المرقسي في ${gDate(POPE.since)}</small></div></div>
    <ol class="ak-bps" data-anim="line">${BISHOPS.map(bishop).join('')}</ol>${memories}
    <h3 class="ak-h3" data-anim="head">${CROSS}آباء كنيستنا</h3><p class="ak-sub ak-sub--fas" data-anim="rise">آباء نعتز بخدمتهم، ونشكر الله من أجل محبتهم وتعبهم في رعاية شعب كنيستنا.</p><ul class="ak-fas" data-anim="turn">${FATHERS.map(father).join('')}</ul>
    <article class="ak-mem ak-mem--priests"><div class="ak-mem__w" data-anim="rise"><p class="ak-win__k">${CROSS}من أرشيف كنيستنا</p><h3 class="ak-mem__t">${PRIESTS.title}</h3><p class="ak-mem__p">${PRIESTS.text}</p></div>${prints('priests', SETS.priests)}</article>`);
}

/* ---------- 5b. P8: Fr Ibrahim. His portrait rises in a gold arch with the verse written on his picture; then the
   beginning of his priesthood (before, the ordination, the first liturgy) on a gold thread; then his album, four groups,
   every group's name on screen (no hidden tabs on a phone). Each print «develops» from sepia like a print in the tray. ---------- */
function father() {
  const F = FATHER, B = BEGIN;
  const step = (p, i) => `<li class="ak-step" data-st="--i:${i}"><span class="ak-step__n">${i + 1}</span><figure class="ak-print"><button type="button" data-lb="begin:${i}" aria-label="${esc(p.cap)}"><img src="${p.small}" alt="${esc(p.cap)}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async"></button></figure>
    <p class="ak-step__c">${p.cap}</p>${p.date ? `<p class="ak-step__d"><b>${gDate(p.date)}</b><small>${cDate(p.date)}</small></p>` : ''}</li>`;
  const tab = (g, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-alb="${g.k}"><b>${g.title}</b><small>${g.pics.length}</small></button>`;
  const group = (g, gi) => `<div class="ak-alb__g" data-alb-at="${g.k}"${gi ? ' hidden' : ''}><p class="ak-alb__sub">${g.sub}</p>${prints(g.k, g.pics)}</div>`;
  return sec('father', head('father', F.kicker, F.name, F.intro)
    + `<div class="ak-fr" data-anim="draw"><figure class="ak-fr__pic"><span class="ak-arch"><img src="${F.pic}" alt="${esc(F.alt)}" loading="eager"></span>${ARCH('ak-fr__line')}</figure>
      <div class="ak-fr__w"><blockquote class="ak-fr__verse"><p>«${F.verse}»</p><cite>${F.verseRef}</cite></blockquote>
        <dl class="ak-fr__d">${F.rows.map(([k, d]) => `<div><dt>${k}</dt><dd><b>${gDate(d)}</b><small>${cDate(d)}</small></dd></div>`).join('')}</dl>
        <button class="ak-btn ak-btn--gold" type="button" data-seek="${F.film}">${fi('play')}${F.filmWord}<small class="ak-fr__t">24:37</small></button></div></div>
    <div class="ak-begin"><header class="ak-begin__h" data-anim="head"><p class="ak-win__k">${CROSS}من ذاكرة كنيستنا</p><h3 class="ak-mem__t">${B.title}</h3><p class="ak-mem__p">${B.text}</p></header>
      <ol class="ak-steps" data-anim="develop">${B.steps.map(step).join('')}</ol>
      <p class="ak-begin__more">${BEGIN_CAP}</p>${prints('begin', B.more, '', B.steps.length)}</div>
    <div class="ak-alb"><h3 class="ak-h3" data-anim="head">${CROSS}${F.albumWord}</h3><div class="ak-alb__tabs" role="tablist">${ALBUM.map(tab).join('')}</div>${ALBUM.map(group).join('')}</div>`);
}

/* the photo, large (owner 2026-12-03): the print lifts from its place in the album and flies to the middle; on close it
   flies back into its place. Next / previous: the photo is thrown aside (owner: «لما اقلب ناحية اليمين الصورة تترمي ناحية
   الشمال») and the next one is there under it. While it is open the page does not move: the wheel (or two fingers)
   zooms into the photo, and a zoomed photo can be dragged. The owner's two sounds: 2 going (open, the right button),
   1 coming back (close, the left button). Keys, swipe and the little prints walk the set too. */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2, .8, .2, 1)';
function lightbox(key, from) {
  const [k, n] = key.split(':');
  const list = SETS[k];
  if (!list) return;
  let i = Math.min(list.length - 1, Number(n) || 0), busy = false;
  const d = document.createElement('dialog');
  d.className = 'ak-lb';
  const many = list.length > 1;
  d.innerHTML = `<button class="ak-sheet__x ak-lb__x" type="button" data-x aria-label="إغلاق">✕</button><figure class="ak-lb__f"><div class="ak-lb__stage"><div class="ak-lb__zoom"><img alt="" draggable="false"></div></div><figcaption><span data-cap></span><small data-d></small><small data-n></small></figcaption></figure>
    ${many ? `<button class="ak-lb__go ak-lb__go--prev" type="button" data-go="-1" aria-label="السابقة">›</button><button class="ak-lb__go ak-lb__go--next" type="button" data-go="1" aria-label="التالية">‹</button>
    <ol class="ak-lb__th">${list.map((p, j) => `<li><button type="button" data-to="${j}" aria-label="${j + 1}"><img src="${p.small}" alt="" loading="lazy" decoding="async"></button></li>`).join('')}</ol>` : ''}`;
  const img = d.querySelector('.ak-lb__f img'), stage = d.querySelector('.ak-lb__stage'), zoomBox = d.querySelector('.ak-lb__zoom');
  const cap = d.querySelector('[data-cap]'), dt = d.querySelector('[data-d]'), num = d.querySelector('[data-n]');
  const words = d.querySelector('figcaption');
  const ths = [...d.querySelectorAll('[data-to]')];
  // the photo's size on screen, known before it loads (its width and height are in the data), so it can fly at once
  const fit = p => {
    const phone = innerWidth <= 760, B = phone ? 10 : 16;
    const mw = Math.min(1100, innerWidth - (phone ? 24 : 140)) - B, mh = innerHeight - (phone ? 270 : 250) - B;
    const s = Math.min(mw / p.w, mh / p.h);
    img.style.width = Math.round(p.w * s) + 'px'; img.style.height = Math.round(p.h * s) + 'px';
  };
  const show = () => {
    const p = list[i];
    fit(p); img.src = p.small; img.alt = p.alt || p.cap || '';
    const big = new Image(); big.src = p.pic; big.decode().then(() => { if (list[i] === p) img.src = p.pic; }).catch(() => {});
    cap.textContent = p.cap || ''; cap.hidden = !p.cap;
    dt.textContent = p.date ? `${gDate(p.date)} · ${cDate(p.date)}` : '';
    num.textContent = many ? `${i + 1} من ${list.length}` : '';
    ths.forEach((b, j) => { b.toggleAttribute('aria-current', j === i); if (j === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  };

  /* zoom: the wheel or two fingers, around the pointer; drag when zoomed; double click / double tap in and out */
  let z = 1, tx = 0, ty = 0;
  const paint = () => { zoomBox.style.transform = z === 1 ? '' : `translate(${tx}px, ${ty}px) scale(${z})`; d.classList.toggle('is-zoomed', z > 1); };
  const clampPan = () => {
    const w = zoomBox.offsetWidth, h = zoomBox.offsetHeight;
    tx = Math.min(0, Math.max(w - w * z, tx)); ty = Math.min(0, Math.max(h - h * z, ty));
  };
  const zoomAt = (nz, cx, cy) => {
    nz = Math.min(5, Math.max(1, nz));
    const r = stage.getBoundingClientRect(), ox = cx - r.left - zoomBox.offsetLeft, oy = cy - r.top - zoomBox.offsetTop;
    tx = ox - (ox - tx) * (nz / z); ty = oy - (oy - ty) * (nz / z); z = nz;
    if (z === 1) { tx = 0; ty = 0; } else clampPan();
    paint();
  };
  const unzoom = () => { z = 1; tx = 0; ty = 0; paint(); };
  d.addEventListener('wheel', e => { e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY); }, { passive: false });
  d.addEventListener('dblclick', e => { if (!e.target.closest('.ak-lb__stage')) return; zoomAt(z > 1 ? 1 : 2.5, e.clientX, e.clientY); });
  const pts = new Map(); let pinch = null, pan = null, tapT = 0, moved = false;
  stage.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); stage.setPointerCapture(e.pointerId); moved = false;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; pan = null; }
    else if (z > 1) pan = { x: e.clientX - tx, y: e.clientY - ty };
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoomAt(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); moved = true; }
    else if (pan) { tx = e.clientX - pan.x; ty = e.clientY - pan.y; clampPan(); paint(); moved = true; }
  });
  const up = e => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) pan = null;
    if (e.pointerType === 'touch' && !moved && e.type === 'pointerup') { const now = performance.now(); if (now - tapT < 300) { zoomAt(z > 1 ? 1 : 2.5, e.clientX, e.clientY); tapT = 0; } else tapT = now; }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

  // the print on the page for photo j of this set (the one that was tapped, else any print of it in view)
  const printOf = j => {
    if (j === Number(n) && from && from.isConnected && from.querySelector('img')) return from;
    return [...app.querySelectorAll(`[data-lb="${k}:${j}"]:has(img)`)].find(b => { const r = b.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; }) || null;
  };
  // the move from a print's rectangle to the photo's: translate + scale + the print's own tilt
  const flight = src => {
    const a = src.querySelector('img').getBoundingClientRect(), b = img.getBoundingClientRect();
    const m = new DOMMatrix(getComputedStyle(src.closest('.ak-print') || src).transform), deg = Math.atan2(m.b, m.a) * 180 / Math.PI;
    const sx = a.width / b.width, sy = a.height / b.height;
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    return [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) rotate(${deg}deg)`, borderWidth: '3px', boxShadow: '0 6px 14px -8px rgba(0,0,0,.6)' },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 30}px) scale(${(sx + 1) / 2 * 1.02}) rotate(-1.5deg)`, offset: 0.55 },
      { transform: 'none', borderWidth: getComputedStyle(img).borderTopWidth, boxShadow: '0 30px 70px -20px #000' }];
  };
  let hiddenPrint = null;
  const hide = el => { if (hiddenPrint) hiddenPrint.style.visibility = ''; hiddenPrint = el; if (el) el.style.visibility = 'hidden'; };

  const lock = html.style.overflow;
  html.style.overflow = 'hidden';   // the page stays where it is while a photo is open
  show(); document.body.append(d); d.showModal();
  const src0 = printOf(i);
  paper.go();
  if (!still()) {
    d.animate([{ backgroundColor: 'rgba(25, 16, 8, 0)' }, { backgroundColor: 'rgba(25, 16, 8, .95)' }], { duration: 520, easing: 'ease-out' });
    for (const el of d.querySelectorAll('.ak-lb__x, .ak-lb__go, .ak-lb__th, figcaption')) el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 380, easing: 'ease-out', fill: 'backwards' });
    if (src0) { hide(src0); img.animate(flight(src0), { duration: 760, easing: EASE }); }
    else img.animate([{ opacity: 0, transform: 'scale(.85) rotate(-2deg)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: EASE });
  }

  // next / previous: the photo is thrown to one side (a copy of it flies off), the other is already there under it.
  // side −1 = thrown to the left (the right button, «السابقة» in RTL), +1 = thrown to the right.
  const go = (s, side = s > 0 ? 1 : -1) => {
    if (busy || !many) return;
    (side < 0 ? paper.go : paper.back)();
    unzoom(); hide(null);
    i = (i + s + list.length) % list.length;
    if (!still()) {
      const r = img.getBoundingClientRect(), fly = img.cloneNode();
      fly.className = 'ak-lb__fly'; fly.removeAttribute('draggable');
      Object.assign(fly.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      d.append(fly);
      const far = side * (innerWidth * 0.75 + r.width / 2);
      fly.animate([{ transform: 'none', opacity: 1 },
        { transform: `translate(${far * 0.18}px, -26px) rotate(${side * 5}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${far}px, 50px) rotate(${side * 24}deg)`, opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.4, 0, .7, .4)' }).finished.then(() => fly.remove(), () => fly.remove());
      show();
      stage.animate([{ transform: 'scale(.94)', opacity: 0.4, filter: 'brightness(.7)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 420, easing: EASE });
      words.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 120, easing: 'ease-out', fill: 'both' });
    } else show();
  };
  const jump = j => { if (j !== i) go(j - i); };

  // close: the photo flies back into its print, which then shows again
  const shut = async () => {
    if (busy) return; busy = true;
    paper.back(); unzoom();
    const dest = printOf(i);
    if (!still()) {
      const back = dest ? flight(dest).reverse().map((f, j) => ({ ...f, offset: j === 1 ? 0.45 : undefined })) : [{ opacity: 1 }, { opacity: 0, transform: 'scale(.9)' }];
      if (dest) hide(dest);
      for (const el of d.querySelectorAll('.ak-lb__x, .ak-lb__go, .ak-lb__th, figcaption')) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
      d.animate([{ backgroundColor: 'rgba(25, 16, 8, .95)' }, { backgroundColor: 'rgba(25, 16, 8, 0)' }], { duration: 600, easing: 'ease-in', fill: 'forwards' });
      await img.animate(back, { duration: 640, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' }).finished.catch(() => {});
    }
    hide(null);
    const landed = dest && dest.closest('.ak-print');
    if (landed && !still()) landed.animate([{ transform: 'translateY(-3px) scale(1.015)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out', composite: 'add' });
    d.close(); d.remove(); html.style.overflow = lock;
  };
  d.addEventListener('cancel', e => { e.preventDefault(); shut(); });   // Esc flies it back too
  d.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { go(Number(g.dataset.go)); return; } const t = e.target.closest('[data-to]'); if (t) { jump(Number(t.dataset.to)); return; } if (e.target.closest('[data-x]') || e.target === d) shut(); });
  d.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(1); else if (e.key === 'ArrowRight') go(-1); });   // RTL: left is the next one
  // a swipe throws the photo the way the finger goes (not while zoomed or with two fingers)
  let x0 = null;
  d.addEventListener('touchstart', e => { x0 = e.touches.length === 1 && z === 1 ? e.touches[0].clientX : null; }, { passive: true });
  d.addEventListener('touchmove', e => { if (e.touches.length > 1) x0 = null; }, { passive: true });
  d.addEventListener('touchend', e => { if (x0 == null || z > 1) { x0 = null; return; } const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx > 0 ? 1 : -1, dx > 0 ? 1 : -1); x0 = null; });
}

/* the rows of prints: split into balanced rows (the fewest rows near the target height, then the split whose rows are
   closest in width), each row exactly as wide as the page, every photo whole. A row of one tall photo is capped. */
function justify(ul) {
  const lis = [...ul.children]; if (!lis.length) return;
  const W0 = ul.clientWidth; if (!W0 || W0 === ul._w) return; ul._w = W0;
  const W = W0 - 12;   // room for the tilt and the shadow at the two ends
  const phone = matchMedia('(max-width: 760px)').matches, gap = phone ? 10 : 18, pad = phone ? 10 : 16, H = phone ? 150 : 250, MAXH = phone ? 260 : 380;   // pad: the print's paper border (archive.css)
  const ar = lis.map(li => Number(li.dataset.ar));
  const sum = ar.reduce((a, b) => a + b, 0);
  const k = Math.max(1, Math.min(lis.length, Math.round(sum * H / W)));
  // split ar[] into k runs whose widths are as even as possible (n ≤ 12: a small DP)
  const n = ar.length, pre = [0]; ar.forEach(a => pre.push(pre[pre.length - 1] + a));
  const avg = sum / k, cost = Array.from({ length: k + 1 }, () => Array(n + 1).fill(Infinity)), cut = cost.map(r => r.map(() => 0));
  cost[0][0] = 0;
  for (let r = 1; r <= k; r++) for (let j = r; j <= n; j++) for (let s = r - 1; s < j; s++) {
    const c = cost[r - 1][s] + (pre[j] - pre[s] - avg) ** 2;
    if (c < cost[r][j]) { cost[r][j] = c; cut[r][j] = s; }
  }
  const rows = []; for (let r = k, j = n; r > 0; r--) { const s = cut[r][j]; rows.unshift([s, j]); j = s; }
  ul.style.setProperty('--gap', gap + 'px');
  for (const [s, j] of rows) {
    const m = j - s, w = W - m * pad - (m - 1) * gap - 1;
    const h = Math.min(MAXH, w / (pre[j] - pre[s]));
    const side = (w - h * (pre[j] - pre[s])) / 2;   // a capped row is centred: its two ends take the rest, so the next row starts below
    for (let x = s; x < j; x++) { const st = lis[x].style; st.width = (ar[x] * h + pad) + 'px'; st.marginInlineStart = x === s && side > 1 ? side + 'px' : ''; st.marginInlineEnd = x === j - 1 && side > 1 ? side + 'px' : ''; }
  }
}
const jrs = () => app.querySelectorAll('[data-jr]');
const jro = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => justify(e.target))) : null;

/* ---------- 6. the years: the era's thread draws, the years count up, the cards cascade in ---------- */
// rev. 9c: the round faces load their small 480 copy (the full picture made them appear late)
const small = u => u.replace(/(img-[0-9a-f]{8}).webp$/, '$1-480.webp');
function years() {
  const era = q.get('era') || 'qena';
  const tile = (r, i) => `<li class="ak-yr${r.ours ? ' is-ours' : ''}${r.big ? ' is-big' : ''}" data-st="--i:${i}"><b class="ak-yr__y" data-count="${year(r.d)}">${year(r.d)}</b>
    <small class="ak-yr__d">${r.d.length > 7 ? gShort(r.d) : r.d.length > 4 ? gDate(r.d).split(' ')[0] : ''}${r.d.length > 7 ? ` · ${cDate(r.d).split(' ').slice(0, 2).join(' ')}` : ''}</small>
    <p class="ak-yr__t">${r.t}</p>
    <div class="ak-yr__foot">${r.pic ? `<span class="ak-yr__pics"><img src="${small(r.pic)}" alt="" decoding="async">${r.pic2 ? `<img src="${small(r.pic2)}" alt="" decoding="async">` : ''}</span>` : `<span class="ak-yr__film">${fi('play')}</span>`}
      ${r.occ ? `<a href="${occHref(r.occ)}" aria-label="صفحة المناسبة">${fi('church')}</a>` : ''}${r.film ? `<button type="button" data-seek="${r.film}" aria-label="شاهد في الفيلم">${fi('play')}</button>` : ''}${r.note ? `<em>${r.note}</em>` : ''}</div></li>`;
  return sec('years', head('years', 'عبر السنين', 'محطات في مسيرة كنيستنا', 'رحلة عبر الزمن، نستعيد فيها أبرز المحطات في تاريخ كنيستنا وإيبارشيتنا، منذ البدايات وحتى اليوم.')
    + `<div class="ak-eras" role="tablist">${ERAS.map(e => `<button type="button" role="tab" aria-selected="${e.k === era}" data-era="${e.k}"><b>${e.span}</b><small>${e.title}</small></button>`).join('')}</div>
    <div class="ak-rail" data-anim="cascade"><button class="ak-rail__go ak-rail__go--prev" type="button" data-rail="-1" aria-label="السابق">‹</button>
      <ol class="ak-yrs" data-yrs>${ERAS.map(e => `<li class="ak-yr-era" data-era-at="${e.k}"><b>${e.span}</b><small>${e.title}</small></li>` + YEARS.filter(r => r.era === e.k).map(tile).join('')).join('')}</ol>
      <button class="ak-rail__go ak-rail__go--next" type="button" data-rail="1" aria-label="التالي">›</button></div>
    <p class="ak-legend"><i></i>الأحداث المميزة باللون الذهبي تخص كنيستنا مباشرةً.</p>`);
}

/* ---------- 7. the film: the curtains open on the screen ---------- */
function film() {
  return sec('film', head('film', 'فيلم تسجيلي', 'حكاية أب', '<b class="ak-sub__who">مثلث الرحمات الأنبا ثاؤفيلس</b>أول أسقف لإيبارشية البحر الأحمر')
    + `<div class="ak-film" data-anim="curtain"><span class="ak-curtain ak-curtain--a"></span><span class="ak-curtain ak-curtain--b"></span><div class="ak-screen">${["a", "b", "c"].map(k => `<svg class="ak-screen__x ak-screen__x--${k}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 1h4v5.2l2.6-2.6 2.8 2.8L16.8 9H23v4h-6.2l2.6 2.6-2.8 2.8-2.6-2.6V23h-4v-7.2l-2.6 2.6-2.8-2.8L7.2 13H1V9h6.2L4.6 6.4l2.8-2.8L10 6.2z"/></svg>`).join("")}<div data-film></div></div></div>
    <div class="ak-thanks" data-anim="rise"><img class="ak-thanks__sat" src="${FILM.logos.mesat}" alt="قناة ME Sat"><p>${FILM.credit.thanks} 🤍</p></div>
    <button class="ak-ours" type="button" data-seek="1477" data-anim="rise"><img src="${L('ch/c10.webp')}" alt="" loading="lazy"><span><small>${CROSS}كنيستنا في الفيلم</small><b>شهادة من تاريخ كنيستنا</b><em class="ak-ours__who">القمص إبراهيم إسراڤيم</em><small>يروي لنا جانبًا من تاريخ كنيستنا، باعتبارها إحدى الكنائس الأربع عند تأسيس إيبارشية البحر الأحمر.</small><small class="ak-ours__go">شاهد المقطع من الفيلم · 24:37</small></span><i>${fi('play')}</i></button>
    <div class="ak-strip" data-anim="cascade"><h3 class="ak-h3">${fi('list')}فصول الفيلم <small>18</small></h3><ol class="ak-chs">${FILM.chapters.map((c, i) => `<li data-st="--i:${i}"><button type="button" class="ak-ch${c.ours ? ' is-ours' : ''}" data-seek="${c.t}" data-ch="${i}"><span class="ak-ch__img"><img src="${c.thumb}" alt="" loading="lazy"><em>${clock(c.t)}</em>${c.ours ? '<i>كنيستنا</i>' : ''}</span><b>${i + 1}. ${c.title}</b></button></li>`).join('')}</ol></div>`);
}

/* ---------- 8. the close ---------- */
const close = `<section class="ak-end" data-anim="glow"><span class="ak-end__rays" aria-hidden="true"></span><img src="${ROOT}assets/img/bread/family-seal.webp" alt="" width="84" height="84">
  <div class="ak-keep"><h2 class="ak-end__t">${MEMORY.title}</h2>${MEMORY.text.map(p => `<p>${p}</p>`).join('')}<p class="ak-keep__thanks">${MEMORY.thanks}</p></div>
  <span class="ak-keep__rule" aria-hidden="true">${CROSS}</span><h3 class="ak-end__q">هل لديك صورة قديمة أو معلومة عن كنيستنا؟</h3><p>شاركنا بها، لنضيفها إلى تاريخ كنيستنا.</p><a class="ak-btn ak-btn--gold" href="${ROOT}your-voice-matters/">صوتك يهمنا</a></section>`;

const THEME = (() => { try { return localStorage.getItem('ak:theme'); } catch { return null; } })() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
html.dataset.ak = q.get('theme') || THEME;
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>';
const themeBtn = () => `<button class="ak-theme" type="button" data-theme aria-label="${html.dataset.ak === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق'}">${html.dataset.ak === 'dark' ? SUN : MOON}</button>`;
document.body.insertAdjacentHTML('beforeend', themeBtn());
document.addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (!b) return; html.dataset.ak = html.dataset.ak === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('ak:theme', html.dataset.ak); } catch {} b.outerHTML = themeBtn(); });
app.innerHTML = hero + nav + patrons() + story() + shepherds() + father() + years() + film() + close;

/* the player */
const show = q.get('film') || '';
const player = mountFilm(app.querySelector('[data-film]'), FILM, { show, at: q.get('t') ? Number(q.get('t')) : null, onView: () => { try { fetch(FILM.viewUrl, { method: 'POST', body: '{}', headers: { 'content-type': 'text/plain' }, credentials: 'omit', keepalive: true }).catch(() => {}); } catch { /* the count only */ } } });
if (show === 'full') document.body.append(player.root);
else if (!show && !q.get('t') && !FILM.soon) mountTeaser(player, FILM, app.querySelector('.ak-film'));   // the teaser as the curtains open (owner 2026-12-02)
const chs = [...app.querySelectorAll('.ak-ch')];
player.root.addEventListener('fp:chapter', e => chs.forEach((b, i) => b.classList.toggle('is-on', i === e.detail && player.root.classList.contains('is-started'))));

/* the shepherd's sheet (Bishop Theophilus's 12 milestones) */
function bio() {
  const d = document.createElement('dialog');
  d.className = 'ak-sheet';
  d.innerHTML = `<button class="ak-sheet__x" type="button" data-x aria-label="إغلاق">✕</button>
    <div class="ak-bio"><img src="${M('cf1afea8')}" alt=""><div><p class="ak-kick ak-kick--s">${CROSS}<span>سيرته</span></p><h2 class="ak-h ak-h--s">مثلث الرحمات الأنبا ثاؤفيلس</h2><p class="ak-sub">1942 – 2019 · أول أسقف للبحر الأحمر</p></div></div>
    <ol class="ak-mile">${THEOPHILUS.map(([dt, t, note, ft], i) => `<li data-st="--i:${i}"><b>${dt ? (dt.length > 4 ? gDate(dt) : dt) : '—'}</b><span>${t}${note ? `<small>${note}</small>` : ''}</span>${ft ? `<button type="button" class="ak-link ak-link--s" data-seek="${ft}" data-x>${fi('play')}${clock(ft)}</button>` : '<i></i>'}</li>`).join('')}</ol>`;
  document.body.append(d); d.showModal();
  d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === d) { d.close(); d.remove(); } });
}

/* clicks */
app.addEventListener('click', e => {
  const s = e.target.closest('[data-seek]');
  if (s) { e.preventDefault(); document.getElementById('film').scrollIntoView({ behavior: 'smooth' }); player.seek(Number(s.dataset.seek), true); return; }
  const h = e.target.closest('[data-hymn]');
  if (h) { openHymn(h.dataset.hymn, { autoplay: !h.hasAttribute('data-read'), from: h.closest('.ak-pat')?.querySelector('.ak-pat__cut') }); return; }
  if (e.target.closest('[data-bio]')) { bio(); return; }
  const lb = e.target.closest('[data-lb]');
  if (lb) { lightbox(lb.dataset.lb, lb); return; }
  const al = e.target.closest('[data-alb]');
  if (al) {   // another group: its prints develop again one after the other
    if (al.getAttribute('aria-selected') === 'true') return;
    app.querySelectorAll('[data-alb]').forEach(b => b.setAttribute('aria-selected', String(b === al)));
    app.querySelectorAll('[data-alb-at]').forEach(g => { const on = g.dataset.albAt === al.dataset.alb; g.hidden = !on; if (on) { const ul = g.querySelector('[data-anim]'); ul.classList.remove('in'); void ul.offsetWidth; ul.classList.add('in'); } });
    return;
  }
  const er = e.target.closest('[data-era]');
  if (er) { app.querySelectorAll('[data-era]').forEach(b => b.setAttribute('aria-selected', String(b === er))); const at = app.querySelector(`[data-era-at="${er.dataset.era}"]`); const yrs = app.querySelector('[data-yrs]'); if (at) yrs.scrollTo({ left: at.offsetLeft - yrs.clientWidth + at.offsetWidth + 8, behavior: 'smooth' }); return; }
  const r = e.target.closest('[data-rail]');
  if (r) { const yrs = app.querySelector('[data-yrs]'); yrs.scrollBy({ left: -Number(r.dataset.rail) * yrs.clientWidth * 0.8, behavior: 'smooth' }); return; }
  if (e.target.closest('[data-pill]')) { html.classList.toggle('ak-pill-open'); }
});
document.addEventListener('click', e => { const s = e.target.closest('dialog [data-seek]'); if (s) { document.getElementById('film').scrollIntoView(); player.seek(Number(s.dataset.seek), true); } });

/* ---------- the animations: each section its own, played once as it comes into view ---------- */
function countUp(root) {
  for (const el of root.querySelectorAll('[data-count]')) {
    if (el.dataset.done) continue; el.dataset.done = '1';
    const to = Number(el.dataset.count), from = to - 40, t0 = performance.now();
    const step = t => { const k = Math.min(1, (t - t0) / 1400); el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); countUp(e.target); io.unobserve(e.target); } }), { threshold: 0.18, rootMargin: '0px 0px -8% 0px' }) : null;
function watch(root) { for (const el of root.querySelectorAll('[data-anim]')) io ? io.observe(el) : el.classList.add('in'); }
watch(app);
for (const ul of jrs()) { justify(ul); jro?.observe(ul); }

/* the era buttons follow the years rail as it scrolls (RTL: an era is on once its heading reaches the rail's middle) */
function eraFollow() {
  const yrs = app.querySelector('[data-yrs]'); if (!yrs) return;
  const on = () => {
    const r = yrs.getBoundingClientRect(), mid = r.left + r.width / 2; let cur = null;
    for (const h of yrs.querySelectorAll('[data-era-at]')) if (h.getBoundingClientRect().right >= mid) cur = h.dataset.eraAt;
    if (cur) app.querySelectorAll('[data-era]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.era === cur)));
  };
  yrs.addEventListener('scroll', on, { passive: true }); on();
}
eraFollow();

/* the chapter rail follows the scroll; its thread fills with the reading */
const marks = [...app.querySelectorAll('[data-chap]')];
let railFrame = 0;
const stopRailScroll = () => { if (railFrame) cancelAnimationFrame(railFrame); railFrame = 0; };
function scrollToChapter(id) {
  const section = document.getElementById(id);
  if (!section) return;
  stopRailScroll();
  const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
  const max = document.documentElement.scrollHeight - innerHeight;
  const target = Math.max(0, Math.min(max, scrollY + section.getBoundingClientRect().top - margin));
  const from = scrollY, distance = target - from;
  if (Math.abs(distance) < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) { scrollTo(0, target); return; }
  const duration = Math.min(1600, Math.max(450, Math.sqrt(Math.abs(distance)) * 18));
  const begun = performance.now();
  const tick = now => {
    const p = Math.min(1, (now - begun) / duration);
    const eased = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    scrollTo(0, from + distance * eased);
    railFrame = p < 1 ? requestAnimationFrame(tick) : 0;
  };
  railFrame = requestAnimationFrame(tick);
}
app.querySelector('.ak-rail2').addEventListener('click', e => {
  const link = e.target.closest('[data-chap]');
  if (!link) return;
  e.preventDefault();
  html.classList.remove('ak-pill-open');
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  scrollToChapter(link.dataset.chap);
});
for (const type of ['wheel', 'touchstart']) addEventListener(type, stopRailScroll, { passive: true });
addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) stopRailScroll(); });
addEventListener('popstate', () => { const id = decodeURIComponent(location.hash.slice(1)); if (marks.some(a => a.dataset.chap === id)) scrollToChapter(id); });
const prog = app.querySelector('[data-progress]'), pillp = app.querySelector('[data-pillp]'), pillw = app.querySelector('[data-pillw]');
const heroImg = app.querySelector('.ak-hero__art img');
const onScroll = () => {
  let cur = null;
  for (const a of marks) { const el = document.getElementById(a.dataset.chap); if (el && el.getBoundingClientRect().top < innerHeight * 0.45) cur = a; }
  marks.forEach(a => a.classList.toggle('on', a === cur));
  const max = document.documentElement.scrollHeight - innerHeight, p = Math.max(0, Math.min(1, scrollY / max));
  prog.style.transform = `scaleY(${p})`; pillp.style.strokeDashoffset = String(1 - p);
  if (cur) pillw.textContent = cur.querySelector('b').textContent;
  html.classList.toggle('ak-past-hero', scrollY > innerHeight * 0.6);
  // the cover drifts slower than the page (owner liked it, rev. 9 brings it back). It moves the picture inside the frame,
  // which has no transition: rev. 8 moved the frame, whose 2.4 s rise transition made it lag and left the top empty.
  heroImg.style.transform = `translateY(${Math.min(scrollY, innerHeight) * 0.18}px)`;
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();
let scrollT = 0;   // the phone rail's chapter name: shown while the page moves, gone 1.2 s after it stops
addEventListener('scroll', () => { html.classList.add('ak-scrolling'); clearTimeout(scrollT); scrollT = setTimeout(() => html.classList.remove('ak-scrolling'), 1200); }, { passive: true });
// the phone rail comes out only on a quick scroll (owner 2026-12-02): over 1400 px/s across the last ~120 ms
let fastT = 0, lastY = scrollY, lastT = performance.now(), speed = 0;
addEventListener('scroll', () => {
  const now = performance.now(), dt = Math.max(1, now - lastT);
  speed = speed * 0.5 + (Math.abs(scrollY - lastY) / dt * 1000) * 0.5; lastY = scrollY; lastT = now;
  if (speed > 1400) html.classList.add('ak-scroll-fast');
  clearTimeout(fastT); fastT = setTimeout(() => { html.classList.remove('ak-scroll-fast'); speed = 0; }, 1400);
}, { passive: true });

/* rev. 9c (owner: «زي سهم لقدام يفهمه إنه يقدر يروح… بدل ما إنت بتحركه بداله»): every side-scrolling row on a phone gets
   arrows on its edges — the one toward the rest of the row breathes softly; a tap moves one card. Nothing moves on its own.
   The line under the row says it can be swiped, and fades once the row has been moved. */
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function swipeHints() {
  if (!matchMedia('(pointer: coarse), (max-width: 760px)').matches) return;   // the desktop has its own buttons
  for (const row of app.querySelectorAll('.ak-yrs, .ak-chs, .ak-wins')) {
    if (row.scrollWidth - row.clientWidth < 24) continue;
    const box = document.createElement('div'); box.className = 'ak-rowbox';
    row.before(box); box.append(row);
    const mk = (dir, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = `ak-rowarrow ak-rowarrow--${dir}`; b.setAttribute('aria-label', label); b.innerHTML = ARROW; box.append(b); return b; };
    const next = mk('next', 'التالي'), prev = mk('prev', 'السابق');
    const hint = document.createElement('p'); hint.className = 'ak-swipe'; hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = '<svg class="ak-swipe__ic" viewBox="0 0 32 16"><path d="M7 3 2 8l5 5M25 3l5 5-5 5M2 8h28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>اسحب يمينًا أو يسارًا، أو اضغط على السهم</span>';
    box.after(hint);
    const step = () => Math.max(200, (row.firstElementChild?.getBoundingClientRect().width || row.clientWidth * .8) + 16);
    const rtl = getComputedStyle(row).direction === 'rtl';
    next.onclick = () => row.scrollBy({ left: (rtl ? -1 : 1) * step(), behavior: 'smooth' });
    prev.onclick = () => row.scrollBy({ left: (rtl ? 1 : -1) * step(), behavior: 'smooth' });
    const sync = () => {
      const x = Math.abs(row.scrollLeft), max = row.scrollWidth - row.clientWidth;
      prev.classList.toggle('is-off', x < 60);   // the row may rest a little in (its own scroll padding)
      next.classList.toggle('is-off', x > max - 8);
      if (x > 30) hint.classList.add('is-done');
    };
    row.addEventListener('scroll', sync, { passive: true }); sync();
  }
}
swipeHints();
let swW = innerWidth;   // the phone's address bar resizes the height all the time: only a new width redoes the arrows
addEventListener('resize', () => {
  if (innerWidth === swW) return; swW = innerWidth;
  app.querySelectorAll('.ak-swipe, .ak-rowarrow').forEach(h => h.remove());
  app.querySelectorAll('.ak-rowbox').forEach(b => b.replaceWith(...b.childNodes));
  swipeHints();
}, { passive: true });

/* the cover is ready before the entrance lifts (the other pictures load as they come near) */
await Promise.race([app.querySelector('.ak-hero__art img').decode().catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

/* the entrance: every visit (owner 2026-12-02); the shots skip it with ?gate=0 or open a section */
// a reload starts at the top of the page, not where the visitor was (owner 2026-12-02); a link to a section still goes there
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// owner 2026-12-03: a door from the home page (?at=) plays the entrance too, then goes to its section
const atGate = q.get('at') && q.get('gate') !== '0' && !q.get('hymn') && !q.get('bio') && !show;
if (!q.get('at') || atGate) scrollTo(0, 0);
const direct = q.get('gate') === '0' || (q.get('at') && !atGate) || q.get('hymn') || q.get('bio') || show;
if (direct) { html.classList.add('ak-risen'); for (const el of app.querySelectorAll('[data-anim]')) if (q.get('at') || q.get('gate') === '0') { el.classList.add('in'); countUp(el); } }
else runGate({ hold: q.get('gate') === 'hold' ? Number(q.get('gt') || 9) : null }).then(() => { html.classList.add('ak-risen'); if (atGate) document.getElementById(q.get('at'))?.scrollIntoView({ behavior: 'smooth' }); });
if (q.get('alb')) app.querySelector(`[data-alb="${q.get('alb')}"]`)?.click();
if (q.get('at') && !atGate) document.getElementById(q.get('at'))?.scrollIntoView();
if (q.get('lb')) lightbox(q.get('lb'));
if (q.get('hymn')) await openHymn(q.get('hymn'), { hold: q.get('ht') ? Number(q.get('ht')) : null });
if (q.get('bio')) bio();
html.dataset.ready = '1';
// USER GUIDES (Stage 02): after the entrance, once; «شرح حول كنيستنا» after the page's close
import('../guide/engine.js').then(m => m.autoGuide('church', { replay: app, tone: 'church', delay: 1200, ctx: () => ({ film: !FILM.soon }) })).catch(() => {});
