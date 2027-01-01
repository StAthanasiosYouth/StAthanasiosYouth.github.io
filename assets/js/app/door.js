/*
 * The way from the welcome to the app's page (owner, 2027-01-01: «دخل فجأة من غير أي مقدمات»). The family's logo leaves its
 * place in the welcome, puts on the app's icon and lands on a phone, with a line that says what is next; the page opens
 * on the same picture, and the icon goes from the phone to its own place there. Look: assets/css/app-door.css.
 *
 * leave() runs on the welcome (intro-card.js), arrive() on /app/ (main.js). The first paint of /app/ is from.js's.
 */

const KEY = 'athanasios.app.from', EXPO = 'cubic-bezier(.16,1,.3,1)', SOFT = 'cubic-bezier(.65,0,.25,1)';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));

const MARKUP = logo => `<i class="adoor__sky"></i>
<div class="adoor__phone" aria-hidden="true"><b></b>${'<i></i>'.repeat(12)}</div>
<div class="adoor__icon" aria-hidden="true"><img src="${logo}" alt=""></div>
<p class="adoor__t" role="status"><b>تطبيق الأسرة على موبايلك</b><span>اتفرج عليه الأول، وبعدين دوس «حمّل التطبيق»</span></p>`;

/* → resolves when it is time to go. [from]: the welcome's logo; back() puts the welcome as it was */
export function leave(root, from, logo) {
  const el = document.createElement('div');
  el.className = 'adoor';
  el.innerHTML = MARKUP(logo);
  root.append(el);
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* the page opens as for anyone */ }
  const back = () => { el.remove(); try { sessionStorage.removeItem(KEY); } catch { /* none was kept */ } };
  const $ = q => el.querySelector(q), icon = $('.adoor__icon');
  const go = (q, kf, duration, delay = 0, easing = EXPO) => (typeof q === 'string' ? $(q) : q).animate(kf, { duration, delay, easing, fill: 'both' });
  if (calm()) {
    go(el, [{ opacity: 0 }, { opacity: 1 }], 250);
    return { back, ready: wait(1500) };
  }
  const a = from.getBoundingClientRect(), b = icon.getBoundingClientRect();
  const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
  // the same arch the family's pages open with, out of the logo itself
  go('.adoor__sky', [{ transform: `translate(${dx}px,${dy}px) scale(.02)` }, { transform: 'none' }], 950, 60, SOFT);
  go(icon, [{ transform: `translate(${dx}px,${dy}px) scale(${a.width / b.width / .84})`, '--ground': 0 }, { transform: 'translate(0,-34%) scale(1.3)', '--ground': 1, offset: .62 }, { transform: 'none', '--ground': 1 }], 1250, 0, SOFT);
  go('.adoor__phone', [{ opacity: 0, transform: 'perspective(1200px) translateY(60%) rotateX(38deg)' }, { opacity: 1, transform: 'perspective(1200px) none' }], 900, 380);
  el.querySelectorAll('.adoor__phone i').forEach((n, i) => go(n, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], 420, 820 + i * 28));
  go('.adoor__phone b', [{ opacity: 0, transform: 'scale(.9)' }, { opacity: .9, transform: 'scale(1)', offset: .25 }, { opacity: 0, transform: 'scale(1.7)' }], 900, 1180, 'ease-out');
  go('.adoor__t b', [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 620, 760);
  go('.adoor__t span', [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], 620, 900);
  return { back, ready: wait(2350) };
}

/* On /app/: the picture the welcome ended with opens onto the page. Resolves when the page is the visitor's */
export async function arrive() {
  const root = document.documentElement;
  if (!root.classList.contains('arriving')) return;
  const el = document.querySelector('[data-door]'), $ = q => document.querySelector(q);
  const icon = el.querySelector('.adoor__icon'), real = $('.hero .icon'), all = [];
  const go = (q, kf, duration, delay = 0, easing = EXPO) => { const n = typeof q === 'string' ? $(q) : q; if (n) all.push(n.animate(kf, { duration, delay, easing, fill: 'both' }).finished); };
  // the page's own words and pictures first, so that nothing changes under the icon as it lands
  await Promise.race([Promise.all([document.fonts?.ready, real.querySelector('img').decode?.().catch(() => {})]), wait(1500)]);
  await wait(250);
  if (calm()) go(el, [{ opacity: 1 }, { opacity: 0 }], 250);
  else {
    const a = icon.getBoundingClientRect(), b = real.getBoundingClientRect();
    go(icon, [{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})` }], 950, 60, SOFT);
    go(el.querySelector('.adoor__phone'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.5)' }], 620, 60, 'ease-in');
    go(el.querySelector('.adoor__t'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-26px)' }], 320, 0, 'ease-in');
    go(el.querySelector('.adoor__sky'), [{ opacity: 1 }, { opacity: 0 }], 800, 260, 'ease-in-out');
    go('.hero .fan', [{ opacity: 0, transform: 'translateY(90px) scale(.72)' }, { opacity: 1, transform: 'none' }], 1000, 620);
    for (const [i, n] of [...$('.hero__text').children].entries()) go(n, [{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], 700, 720 + i * 90);
    for (const q of ['.hint', '.bar', '.guide']) go(q, [{ opacity: 0 }, { opacity: 1 }], 600, 1000, 'ease-out');
  }
  await Promise.race([Promise.all(all).catch(() => {}), wait(2600)]);
  for (const n of document.querySelectorAll('.hero .fan, .hero__text > *, .hint, .bar, .guide')) n.getAnimations().forEach(x => x.effect?.getTiming().fill === 'both' && x.cancel());
  root.classList.remove('arriving');
  el.remove();
}
