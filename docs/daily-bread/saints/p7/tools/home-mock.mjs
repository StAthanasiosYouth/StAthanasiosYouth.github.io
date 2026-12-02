// P7 step A: «حول كنيستنا» on the site's home. The real home is served locally and the proposed parts are added in the
// browser only, nothing is built:
//   · the first slide of the top carousel, with the WHOLE cover (16:9), not a band of it (owner 2026-12-02)
//   · «كنيستنا» first among the quick links
//   · its own section on the home, under «خدماتنا» here (the admin can move it), made to draw people in (owner)
// Usage: node docs/daily-bread/saints/p7/tools/home-mock.mjs [port=4341]
//   → p7/shots/50-home-{d,m}.webp (the top), 51-home-church-{d,m}.webp (the section)
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');
const PORT = process.argv[2] || '4341';
const P7 = '/docs/daily-bread/saints/p7/';

const CSS = `
.p7c { --g1: #fff1c9; --g2: #e7bd5c; --g3: #a8721f; position: relative; padding: 0 !important; overflow: hidden; border: 0 !important;
  background: radial-gradient(120% 90% at 85% 0%, #4a3416 0%, #241708 45%, #140c05 100%) !important; border-radius: 28px !important;
  box-shadow: 0 0 0 1px rgba(231, 189, 92, .55), 0 0 0 6px rgba(231, 189, 92, .08), 0 40px 80px -40px rgba(0, 0, 0, .9) !important; isolation: isolate; }
.p7c::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: repeating-conic-gradient(from 0deg at 78% 30%, rgba(255, 228, 160, .07) 0 3deg, transparent 3deg 11deg);
  -webkit-mask-image: radial-gradient(60% 70% at 78% 30%, #000, transparent); mask-image: radial-gradient(60% 70% at 78% 30%, #000, transparent); animation: p7spin 80s linear infinite; }
@keyframes p7spin { to { transform: rotate(360deg); } }
.p7c__grid { display: grid; grid-template-columns: 1.08fr 1fr; align-items: center; gap: 34px; padding: 30px; }
.p7c__art { position: relative; border-radius: 20px; overflow: hidden; aspect-ratio: 16 / 9; box-shadow: 0 0 0 2px var(--g2), 0 0 0 7px rgba(231, 189, 92, .14), 0 30px 60px -24px #000; }
.p7c__art img { width: 100%; height: 100%; object-fit: cover; display: block; animation: p7kb 18s ease-in-out infinite alternate; transform-origin: 50% 30%; }
@keyframes p7kb { from { transform: scale(1); } to { transform: scale(1.06); } }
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
`;

const CH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4M5 21V11l7-5 7 5v10M9 21v-5a3 3 0 0 1 6 0v5M3 21h18"/></svg>';

const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const p = await b.newPage(); await p.setBypassCSP(true); await p.setViewport(vp);   // the site's CSP refuses the mock's own style
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' });
  await p.waitForSelector('.s2-sugg__track', { timeout: 15000 });
  await p.evaluate(({ CSS, CH, P7 }) => {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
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
    const a = s.querySelector('.featured__title a'); a.textContent = 'تاريخ وحكاية كنيستنا'; a.removeAttribute('href');
    let t = s.querySelector('.featured__text'); if (!t) { t = document.createElement('p'); t.className = 'featured__text'; s.querySelector('.featured__title').after(t); }
    t.textContent = 'تاريخ من الإيمان... ومسيرة من المحبة';
    const cta = s.querySelector('.featured__cta'); if (cta) cta.firstChild.textContent = 'ادخل كنيستنا';
    const art = s.querySelector('.featured__art'); if (art) art.innerHTML = CH;
    track.prepend(s);
    const dots = document.querySelector('.s2-sugg__dots'); if (dots) { const d0 = dots.firstElementChild.cloneNode(true); dots.prepend(d0); }
    /* 2. the quick link */
    const chips = document.querySelector('.s2-chips');
    if (chips) { const c = chips.firstElementChild.cloneNode(true); c.lastChild.textContent = 'كنيستنا'; const ic = c.querySelector('svg'); if (ic) ic.outerHTML = CH; chips.prepend(c); }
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
          <li><img src="${P7}local/abusefein-cut.webp" alt="">شفعاؤنا<small>أبو سيفين · البابا أثناسيوس</small></li>
          <li><img src="/media/2026/img-bc3f23c3-480.webp" alt="">آباؤنا الرعاة<small>الأساقفة والكهنة</small></li>
          <li><span class="p7c__yr">1965<br>2026</span>عبر السنين<small>محطات في مسيرتنا</small></li>
          <li><img src="${P7}local/cover-1600.webp" alt="" style="object-position:70% 30%">«حكاية أب»<small>فيلم عن الأنبا ثاؤفيلس</small></li>
        </ul>
        <div class="p7c__go"><a class="p7c__btn">ادخل كنيستنا ←</a><span class="p7c__next">عيد استشهاد أبي سيفين <b>بعد يومين</b></span></div>
      </div></div>`;
    (sv || document.querySelector('.s2-sugg')).after(sec);
  }, { CSS, CH, P7 });
  await new Promise(r => setTimeout(r, 1200));
  if (process.env.P7DBG) console.log(await p.evaluate(() => { const g = document.querySelector('.p7c__grid'), a = document.querySelector('.p7c__art'); return { sec: document.getElementById('p7c').getBoundingClientRect().width, gd: getComputedStyle(g).display, cols: getComputedStyle(g).gridTemplateColumns, art: a.getBoundingClientRect().toJSON(), artPos: getComputedStyle(a).position, img: getComputedStyle(a.querySelector('img')).position }; }));
  // the top: the carousel on our slide
  await p.evaluate(() => { const t = document.querySelector('.s2-sugg__track'); t.scrollLeft = 0; window.scrollTo(0, 0);
    document.querySelectorAll('.s2-sugg__dots button').forEach((d, i) => d.classList.toggle('on', i === 0)); });
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: join(HERE, '..', 'shots', `50-home-${k}.webp`), type: 'webp', quality: 82 });
  // the section, with «خدماتنا» above it
  await p.evaluate(() => { const s = document.getElementById('p7c'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - (innerWidth < 760 ? 90 : 150)); });
  await new Promise(r => setTimeout(r, 900));
  await p.screenshot({ path: join(HERE, '..', 'shots', `51-home-church-${k}.webp`), type: 'webp', quality: 82 });
  await p.close();
}
await b.close(); console.log('ok');
