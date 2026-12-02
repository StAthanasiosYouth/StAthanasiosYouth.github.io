/*
 * «خبزنا اليومي» P7 — the «كنيستنا» tab with the new link «اعرف أكتر عن كنيستنا» under «مناسباتنا الجاية»
 * (DECISIONS-2026-11-25 §4). The page is the LIVE /daily-bread/ «كنيستنا» tab AS BUILT (P5b's capture, p5b/page-shell.json,
 * 4 Dec 2026), styled by the real main.css + nav.css + bread.css; the new card is p7.css «oc-more».
 */
import { iconSvg } from '../../../../assets/js/icons.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const ROOT = '../../../../';
const SHELL = await fetch('../p5b/page-shell.json').then(r => r.json());
const size = q.get('w') || (innerWidth <= 640 ? 'phone' : 'desktop');
const cap = SHELL.sizes[size].church;
for (const [k, v] of Object.entries(cap.htmlAttrs)) if (k !== 'style') html.setAttribute(k, v);
document.body.className = cap.bodyClass;

const card = `<a class="oc-more" href="church.html">
  <img class="oc-more__pic" src="${ROOT}media/2026/img-7e55bbcd.webp" alt="">
  <span class="oc-more__w"><small>${iconSvg('church')}حول كنيستنا</small><b>تعرّف على كنيستنا</b><small>تاريخها منذ الكنيسة الخشبية الأولى، وآباؤها الرعاة، وفيلم «حكاية أب» عن الأنبا ثاؤفيلس</small></span>
  <span class="oc-more__go" aria-hidden="true">‹</span></a>`;

let a = cap.app.replaceAll('"/assets/', `"${ROOT}assets/`).replaceAll('"/media/', `"${ROOT}media/`);
const end = a.indexOf('</button>', a.indexOf('class="ch-next"')) + 9;
a = a.slice(0, end) + card + a.slice(end);
document.getElementById('app').innerHTML = a;
document.addEventListener('click', e => { const l = e.target.closest('a'); if (l && !l.classList.contains('oc-more')) e.preventDefault(); });
html.classList.remove('is-intro');
await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
html.dataset.ready = '1';
