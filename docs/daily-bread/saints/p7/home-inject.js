// P7 step A: «حول كنيستنا» on the site's home — the proposed parts, added to the real home in the browser only.
// Used by home.html (the clickable preview: the home in a frame) and tools/home-mock.mjs (the shots). Nothing is built.
export const CSS = `
.p7c { --g1: #fff1c9; --g2: #e7bd5c; --g3: #a8721f; position: relative; padding: 0 !important; overflow: hidden; border: 0 !important;
  background: radial-gradient(120% 90% at 85% 0%, #4a3416 0%, #241708 45%, #140c05 100%) !important; border-radius: 28px !important;
  box-shadow: 0 0 0 1px rgba(231, 189, 92, .55), 0 0 0 6px rgba(231, 189, 92, .08), 0 40px 80px -40px rgba(0, 0, 0, .9) !important; isolation: isolate; }
.p7c::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: repeating-conic-gradient(from 0deg at 78% 30%, rgba(255, 228, 160, .07) 0 3deg, transparent 3deg 11deg);
  -webkit-mask-image: radial-gradient(60% 70% at 78% 30%, #000, transparent); mask-image: radial-gradient(60% 70% at 78% 30%, #000, transparent); animation: p7rays 7s ease-in-out infinite; }
/* the rays breathe in place: rotating the whole layer swung its corners and made the card look like it trembled */
@keyframes p7rays { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
.p7c__grid { display: grid; grid-template-columns: 1.08fr 1fr; align-items: center; gap: 34px; padding: 30px; }
.p7c__art { position: relative; border-radius: 20px; overflow: hidden; aspect-ratio: 16 / 9; box-shadow: 0 0 0 2px var(--g2), 0 0 0 7px rgba(231, 189, 92, .14), 0 30px 60px -24px #000; }
.p7c__art img { width: 100%; height: 100%; object-fit: cover; display: block; animation: p7kb 18s ease-in-out infinite alternate; transform-origin: 50% 30%; will-change: transform; backface-visibility: hidden; }
@keyframes p7kb { from { transform: translateZ(0) scale(1); } to { transform: translateZ(0) scale(1.05); } }
.p7c__doors a { color: inherit; text-decoration: none; display: contents; }
@media (prefers-reduced-motion: reduce) { .p7c::before, .p7c__art img, .p7c__art::after, .p7c__btn, .p7c__t { animation: none; } }
.p7c__art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgba(255, 240, 200, .28) 48%, transparent 60%); background-size: 260% 100%; animation: p7shine 5.5s ease-in-out infinite; mix-blend-mode: screen; }
@keyframes p7shine { 0%, 55% { background-position: 130% 0; } 100% { background-position: -60% 0; } }
.p7c__sound { position: absolute; inset-inline-start: 12px; bottom: 12px; display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; font-size: .78rem; font-weight: 800; color: #3a2508; background: linear-gradient(180deg, var(--g1), var(--g2)); box-shadow: 0 6px 16px -6px #000; }
.p7c__sound i { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; }
.p7c__sound i b { width: 3px; background: #3a2508; border-radius: 2px; animation: p7wave 1s ease-in-out infinite; }
.p7c__sound i b:nth-child(2) { animation-delay: .2s; } .p7c__sound i b:nth-child(3) { animation-delay: .4s; }
@keyframes p7wave { 0%, 100% { height: 4px; } 50% { height: 12px; } }
.p7c__k { display: flex; align-items: center; gap: 8px; color: var(--g2); font-weight: 800; font-size: .92rem; margin: 0 0 6px; }
.p7c__k::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(231, 189, 92, .6), transparent); }
.p7c__t { margin: 0; font-family: Amiri, 'Amiri', var(--font-display), serif; font-weight: 700; font-size: clamp(2rem, 3.4vw, 2.9rem); line-height: 1.7; padding: .18em .12em .06em; margin: -.18em -.12em 0; overflow: visible;
  background: linear-gradient(100deg, #b8862f 0%, #ffe7a6 30%, #fff8e0 40%, #e2b04f 55%, #a8721f 80%, #ffe7a6 100%); background-size: 220% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent; animation: p7gleam 6s ease-in-out infinite; filter: drop-shadow(0 2px 0 rgba(0, 0, 0, .45)); }
@keyframes p7gleam { 0%, 40% { background-position: 100% 0; } 100% { background-position: -20% 0; } }
.p7c__s { margin: 2px 0 14px; font-family: Amiri, var(--font-display), serif; color: #f3dfae; font-size: 1.15rem; }
.p7c__p { margin: 0 0 18px; color: rgba(255, 244, 222, .82); line-height: 1.9; font-size: .98rem; }
.p7c__doors { list-style: none; margin: 0 0 20px; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.p7c__doors li { display: grid; justify-items: center; gap: 6px; padding: 12px 6px 10px; border-radius: 16px; text-align: center; background: rgba(255, 236, 190, .06); border: 1px solid rgba(231, 189, 92, .28); color: #fff3d6; font-size: .8rem; font-weight: 800; transition: transform .25s, background .25s; }
.p7c__doors li:hover { transform: translateY(-3px); background: rgba(255, 236, 190, .12); }
.p7c__doors img { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; object-position: 50% 18%; box-shadow: 0 0 0 2px var(--g2); background: #3a2a14; }
.p7c__doors .p7c__yr { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; box-shadow: 0 0 0 2px var(--g2); color: var(--g1); font-weight: 900; font-size: .72rem; line-height: 1.1; }
.p7c__doors small { display: block; color: rgba(255, 236, 190, .6); font-weight: 700; font-size: .7rem; }
.p7c__go { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.p7c__btn { display: inline-flex; align-items: center; gap: 10px; padding: 14px 26px; border-radius: 999px; font-weight: 900; font-size: 1.05rem; color: #3a2508; text-decoration: none;
  background: linear-gradient(180deg, #ffe7a6, #e7bd5c 55%, #c48f32); box-shadow: 0 0 0 4px rgba(231, 189, 92, .18), 0 14px 30px -12px rgba(231, 189, 92, .6); animation: p7pulse 2.6s ease-in-out infinite; }
@keyframes p7pulse { 0%, 100% { box-shadow: 0 0 0 4px rgba(231, 189, 92, .18), 0 14px 30px -12px rgba(231, 189, 92, .6); } 50% { box-shadow: 0 0 0 9px rgba(231, 189, 92, .06), 0 14px 30px -12px rgba(231, 189, 92, .6); } }
.p7c__next { color: rgba(255, 236, 190, .75); font-size: .85rem; font-weight: 700; }
.p7c__next b { color: var(--g2); }
@media (max-width: 760px) {
  .p7c__grid { grid-template-columns: 1fr; gap: 18px; padding: 14px 14px 22px; }
  .p7c__t { font-size: 2.1rem; text-align: center; } .p7c__s { text-align: center; } .p7c__p { text-align: center; } .p7c__k { justify-content: center; } .p7c__k::after { display: none; }
  .p7c__doors { display: none; }
  .p7c__go { justify-content: center; } .p7c__btn { width: 100%; justify-content: center; } .p7c__next { width: 100%; text-align: center; }
}
.p7-slide .featured__art svg { width: 54%; height: 54%; color: #e7bd5c; }
.p7-slide .section-banner { aspect-ratio: 16 / 9 !important; height: auto !important; }
.p7-slide .section-banner__img, .p7-slide .section-banner img { width: 100% !important; height: 100% !important; object-fit: cover !important; object-position: 50% 50% !important; }
.p7c__doors img.p7c__film { object-position: 70% 30%; }
`;
const CH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4M5 21V11l7-5 7 5v10M9 21v-5a3 3 0 0 1 6 0v5M3 21h18"/></svg>';
const P7 = '/docs/daily-bread/saints/p7/';
const PAGE = P7 + 'church.html';   // the built site: /our-church/

export function inject(document) {
    const sh = new document.defaultView.CSSStyleSheet(); sh.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh];   // the site's CSP refuses a <style>; a constructed sheet is allowed
    /* 1. the first slide: the whole cover */
    const track = document.querySelector('.s2-sugg__track');
    const model = track.querySelector('.featured.has-banner') || track.firstElementChild;
    const s = model.cloneNode(true);
    s.classList.add('has-banner', 'p7-slide');
    const tag = s.querySelector('.s2-slide__tag'); if (tag) tag.innerHTML = CH + 'كنيستنا';
    const ban = s.querySelector('.section-banner');
    if (ban) ban.style.setProperty('--banner-ar', '1.7778');
    if (ban) ban.querySelectorAll('img').forEach(i => { i.src = P7 + 'local/cover-church-1280.webp'; i.removeAttribute('srcset'); i.removeAttribute('data-srcset'); i.removeAttribute('sizes'); });
    s.querySelectorAll('picture source').forEach(x => x.remove());
    const a = s.querySelector('.featured__title a'); a.textContent = 'تاريخ وحكاية كنيستنا'; a.href = PAGE;
    let t = s.querySelector('.featured__text'); if (!t) { t = document.createElement('p'); t.className = 'featured__text'; s.querySelector('.featured__title').after(t); }
    t.textContent = 'تاريخ من الإيمان... ومسيرة من المحبة';
    const cta = s.querySelector('.featured__cta'); if (cta) cta.firstChild.textContent = 'ادخل كنيستنا';
    const art = s.querySelector('.featured__art'); if (art) art.innerHTML = CH;
    track.prepend(s);
    const dots = document.querySelector('.s2-sugg__dots'); if (dots) { const d0 = dots.firstElementChild.cloneNode(true); dots.prepend(d0); }
    /* 2. the quick link */
    const chips = document.querySelector('.s2-chips');
    if (chips) { const m = chips.firstElementChild; const c = document.createElement('a'); c.className = m.className; c.href = PAGE; c.innerHTML = CH + '<span>كنيستنا</span>'; chips.prepend(c); }
    /* 3. its own section, under «خدماتنا» */
    const sv = document.querySelector('.s2-rail--sv')?.closest('.widget');
    const sec = document.createElement('section'); sec.className = 'widget p7c'; sec.id = 'p7c';
    sec.innerHTML = `<div class="p7c__grid">
      <div class="p7c__art"><img src="${P7}local/cover-church-1280.webp" alt=""></div>
      <div class="p7c__w">
        <p class="p7c__k">✝ كنيستنا</p>
        <h2 class="p7c__t">تاريخ وحكاية كنيستنا</h2>
        <p class="p7c__s">تاريخ من الإيمان... ومسيرة من المحبة</p>
        <p class="p7c__p">من الكنيسة الخشبية الأولى إلى يومنا هذا، نروي حكاية كنيستنا، ونتعرّف على شفعائنا وآبائنا الرعاة، ونستعيد محطات من تاريخها ومسيرتها عبر الأجيال.</p>
        <ul class="p7c__doors">
          <li><a href="${PAGE}?at=patrons"><img src="${P7}local/abusefein-cut.webp" alt="">شفعاؤنا<small>أبو سيفين · البابا أثناسيوس</small></a></li>
          <li><a href="${PAGE}?at=shepherds"><img src="/media/2026/img-bc3f23c3-480.webp" alt="">آباؤنا الرعاة<small>الأساقفة والكهنة</small></a></li>
          <li><a href="${PAGE}?at=years"><span class="p7c__yr">1965<br>2026</span>عبر السنين<small>محطات في مسيرتنا</small></a></li>
          <li><a href="${PAGE}?at=film"><img src="${P7}local/cover-1600.webp" alt="" class="p7c__film">«حكاية أب»<small>فيلم عن الأنبا ثاؤفيلس</small></a></li>
        </ul>
        <div class="p7c__go"><a class="p7c__btn" href="${PAGE}">ادخل كنيستنا ←</a><span class="p7c__next">عيد استشهاد أبي سيفين <b>بعد يومين</b></span></div>
      </div></div>`;
    (sv || document.querySelector('.s2-sugg')).after(sec);
}
