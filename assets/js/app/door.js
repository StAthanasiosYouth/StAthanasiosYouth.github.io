/*
 * The way from the welcome to the app's page (owner, 2027-01-01: «دخل فجأة من غير أي مقدمات»). The family's logo leaves its
 * place in the welcome, puts on the app's icon and lands on a phone, with a line that says what is next; the page opens
 * on the same picture, and the icon goes from the phone to its own place there. Look: assets/css/app-door.css.
 *
 * From anywhere else on the site (owner, 2027-01-01: «عاوز دخلة حلوة لما أدوس») it is dive(): the card's light fills the
 * screen, its phones come out of it, and the visitor goes in through the middle one's screen.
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

/* From the home's card, its slide, or any link to the page: [from] is what was pressed. Resolves when it is time to go */
export async function dive(from, root) {
  const img = name => new URL(`assets/img/app/${name}-s.webp`, root).href;
  const el = document.createElement('div');
  el.className = 'adoor adoor--dive';
  el.popover = 'manual';   // over an open window too («المزيد»)
  el.innerHTML = MARKUP(new URL('assets/img/logo-512.png', root).href)
    .replace('<i class="adoor__sky"></i>', '<div class="adoor__bloom"><i class="adoor__sky"></i></div>' + '<i class="adoor__arch"></i>'.repeat(5))
    + ['events', 'bread', 'home'].map(n => `<figure class="adoor__ph" aria-hidden="true"><img src="${img(n)}" alt=""></figure>`).join('') + '<i class="adoor__light"></i>';
  el.style.visibility = 'hidden';   // not one frame of it before it moves
  document.body.append(el);
  el.showPopover?.();
  try { sessionStorage.setItem(KEY, `${Date.now()} dive`); } catch { /* the page opens as for anyone */ }
  const back = () => { el.remove(); try { sessionStorage.removeItem(KEY); } catch { /* none was kept */ } };
  const $ = q => el.querySelector(q), W = innerWidth, H = innerHeight;
  const go = (n, kf, duration, delay = 0, easing = EXPO) => (typeof n === 'string' ? $(n) : n).animate(kf, { duration, delay, easing, fill: 'both' });
  if (calm()) {
    el.classList.add('is-calm');
    el.style.visibility = '';
    go(el, [{ opacity: 0 }, { opacity: 1 }], 250);
    return { back, ready: wait(900) };
  }
  const phones = [...el.querySelectorAll('.adoor__ph')], card = from.closest('.appdoor, .app-slide') || from, r = card.getBoundingClientRect();
  await Promise.race([Promise.all(phones.map(n => n.firstChild.decode().catch(() => {}))), wait(350)]);
  // the card's own light, out of the card
  const t = Math.max(0, r.top), l = Math.max(0, r.left), b = Math.max(0, H - r.bottom), e = Math.max(0, W - r.right), round = Math.min(28, r.height / 2);
  go('.adoor__bloom', [{ opacity: 0 }, { opacity: 1 }], 200, 0, 'linear');
  go('.adoor__bloom', [{ clipPath: `inset(${t}px ${e}px ${b}px ${l}px round ${round}px)` }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], 820, 80, SOFT);
  // its three phones, from where they stand in it; from a link without phones, out of the link itself
  const own = ['events', 'bread', 'home'].map(n => card.querySelector(`.appdoor__ph img[src*="/${n}-s"]`)?.parentNode).map(n => n?.offsetWidth ? n : null);
  const p = phones[2], w = p.offsetWidth, h = p.offsetHeight, x0 = p.offsetLeft + w / 2, y0 = p.offsetTop + h / 2;
  const start = i => {
    const n = own[i] || own[2], q = (n || card).getBoundingClientRect(), s = n ? n.offsetWidth / w : .16;
    return { s, r: n ? parseFloat(getComputedStyle(n).rotate) || 0 : 0, t: `translate(${q.left + q.width / 2 - x0}px,${q.top + q.height / 2 - y0}px)` };
  };
  const side = Math.min(w * .92, W * .36);
  phones.forEach((n, i) => {
    const a = start(i), dir = i === 2 ? 0 : i ? 1 : -1, seen = own[i] ? 1 : 0;
    go(n, [
      { opacity: seen, transform: `${a.t} perspective(1400px) rotateY(0deg) rotate(${dir * 9 + (dir ? 0 : a.r)}deg) scale(${a.s})` },
      { opacity: 1, offset: .3 },
      { opacity: 1, transform: `translate(${dir * side}px,${dir ? 26 : 0}px) perspective(1400px) rotateY(${dir * -24}deg) rotate(${dir * 5}deg) scale(${dir ? .84 : 1})` }
    ], 820, 60 + (dir ? 50 : 0), SOFT);
    if (own[i]) own[i].style.visibility = 'hidden';
  });
  el.style.visibility = '';
  addEventListener('pageshow', () => own.forEach(n => { if (n) n.style.visibility = ''; }), { once: true });
  // in through the middle one: the two beside it pass by, its screen turns into light, and the light into the page's sky
  const IN = 'cubic-bezier(.7,0,.84,0)', T = 980;
  phones.slice(0, 2).forEach((n, i) => n.animate([{ translate: '0 0', scale: 1, opacity: 1 }, { translate: `${(i ? 1 : -1) * W * .9}px ${H * .12}px`, scale: 2.6, opacity: 1 }], { duration: 560, delay: T - 40, easing: IN, fill: 'forwards' }));
  const cover = Math.max(W / w, H / h) * 1.5;
  phones[2].animate([{ scale: 1 }, { scale: cover }], { duration: 560, delay: T, easing: IN, fill: 'forwards' });
  phones[2].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: T + 440, easing: 'linear', fill: 'forwards' });
  go('.adoor__light', [{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: 0 }], 760, T + 240, 'ease-in-out');
  el.querySelectorAll('.adoor__arch').forEach((n, i) => go(n, [{ opacity: 0, transform: 'scale(.06)' }, { opacity: .9, offset: .35 }, { opacity: 0, transform: 'scale(3.4)' }], 900, T + 420 + i * 110, 'cubic-bezier(.5,0,.75,.4)'));
  go('.adoor__icon', [{ opacity: 0, transform: 'scale(.04)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'scale(1)' }], 900, T + 480);
  return { back, ready: wait(T + 1300) };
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
  root.classList.remove('arriving', 'arriving--dive');
  el.remove();
}
