/*
 * «حول كنيستنا» (/our-church/) — the entry. While OUR_CHURCH ≠ 1 the page says it opens soon (and is not indexed);
 * once open, church.js builds the approved page (docs/daily-bread/saints/p7, rev. 3–12f).
 *
 * The site's CSP has no inline styles: the page's templates carry data-st="--i:3" and this applies them through the
 * CSSOM (allowed), for whatever is added to the page, before it is painted.
 */
import { churchState } from './state.js';

const html = document.documentElement;
const st = el => { el.style.cssText += ';' + el.dataset.st; el.removeAttribute('data-st'); };
const sweep = root => { if (root.dataset && root.dataset.st != null) st(root); for (const el of root.querySelectorAll('[data-st]')) st(el); };
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) sweep(n); })
  .observe(document.documentElement, { childList: true, subtree: true });

const state = await churchState();
if (state.church) await import('./church.js');
else soon();

function soon() {
  const robots = document.createElement('meta');
  robots.name = 'robots'; robots.content = 'noindex';
  document.head.append(robots);
  let theme = null;
  try { theme = localStorage.getItem('ak:theme'); } catch { /* */ }
  html.dataset.ak = theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  html.classList.add('ak-risen');
  const root = new URL('../../../', import.meta.url).href;
  document.getElementById('ak').innerHTML = `<section class="ak-end ak-soon in" data-anim="glow">
    <span class="ak-end__rays" aria-hidden="true"></span>
    <img src="${root}assets/img/bread/family-seal.webp" alt="" width="84" height="84">
    <h1 class="ak-end__t">حول كنيستنا</h1>
    <p>الصفحة دي هتفتح قريبًا: حكاية كنيستنا، وشفعاؤنا، وآباؤنا الرعاة، وفيلم «حكاية أب».</p>
    <a class="ak-btn ak-btn--gold" href="${root}">ارجع للرئيسية</a>
  </section>`;
  html.dataset.ready = '1';
}
