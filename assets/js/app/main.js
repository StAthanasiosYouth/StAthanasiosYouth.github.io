/*
 * THE APP'S PAGE (/app/): the scroll is the only clock. The visitor goes in through the app's own icon, and Ordis
 * walks them through what is new, what is different, what is better and why (owner, 2027-01-01: no film, everything
 * moves with the scroll). Pictures: the app's own screens (tools/app-page-images.mjs).
 *
 * Without scripts, or with «reduced motion», app.css shows the same words and pictures one under the other.
 */

import { arrive } from './door.js';
import { download, sharing } from './get.js';
import { between, light, sky } from './sky.js';
import { awake, hush, layers, play, sound } from './sound.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const root = document.documentElement, nums = t => t.split(',').map(Number);

download();
sharing();
sound($('[data-sound]'));
const inside = arrive().catch(() => root.classList.remove('arriving'));

// the download goes with the visitor: it steps aside only where the page's own big button is on the screen
const dock = $('[data-dock]');
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new Set();
  const eye = new IntersectionObserver(list => { for (const e of list) seen[e.isIntersecting ? 'add' : 'delete'](e.target); dock.classList.toggle('on', !seen.size); });
  $$('.take').forEach(el => eye.observe(el));
} else live();


function live() {

  root.classList.add('live');

  const show = $('.show'), stage = $('.stage'), hero = $('.hero'), heroText = $('.hero__text'), hint = $('.hint'), icon = $('.icon'), seal = $('.icon img');
  const world = $('.world'), arches = $$('.arches i'), day = $('.day'), giants = $$('.giant'), phone = $('.phone');
  const fan = $$('.fan figure'), fly = $$('.fly figure'), rings = $$('.rings i'), bits = $$('.bit').map(el => ({ el, at: nums(el.dataset.bit), far: nums(el.dataset.p), near: nums(el.dataset.m) }));
  const wall = $('.wall'), wallIn = $('.wall__in'), cols = $$('.wall__in > div'), sun = $('.sun'), came = $('.came'), hit = $('.hit'), orbits = $$('.orbits > div');
  // a phone of few means gets a lighter page from the start, and any that falls behind gets it on the way
  let weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  const lighter = () => { weak = true; root.classList.add('lite'); };
  if (weak) lighter();
  let heaven = sky($('.heaven'), weak ? .45 : matchMedia('(pointer: coarse)').matches ? .7 : .6);
  $('.heaven').addEventListener('webglcontextlost', () => { heaven = null; });
  const lock = $('.lock'), desk = $('.desk'), home = $('.pic--home'), tops = $('.tops'), homeDay = $('.pic--day'), homeSun = $('.pic--day img'), pass = $('.pic--pass'), passCode = $('.pass__code'), bread = $('.pic--bread');
  const notes = $$('.note'), wids = $$('.wid'), code = $('.code'), beam = $('.code i'), offline = $('.offline');
  const caps = $$('.cap').map(el => ({ el, at: nums(el.dataset.cap) })), names = $$('.names span');
  const ring = $('.ring'), cards = $$('.ring figure');
  const guide = $('.guide'), tilt = $('.guide .ow-tilt'), face = $('.guide .ow-screen'), say = $('.guide__say');
  const rows = $$('.rows li'), why = $('.why'), says = $$('.says p'), steps = $$('.steps li'), doorTake = $('.door .take');
  const rail = $('[data-rail]'), knob = rail.firstElementChild;
  let held = null, room = 0, long = 0, worn = '';
  const topIcons = Object.fromEntries($$('[data-top]').map(el => [el.dataset.top, el]));

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (s, a, b) => clamp((s - a) / (b - a));
  const ease = t => t * t * (3 - 2 * t);
  const out = t => 1 - (1 - t) ** 3;
  const mix = (a, b, t) => a + (b - a) * t;
  // the value at s along [[s, value], …], easing from one to the next
  const along = (s, list) => {
    let i = list.findIndex(k => k[0] > s);
    if (i < 0) return list[list.length - 1][1];
    if (!i) return list[0][1];
    return mix(list[i - 1][1], list[i][1], ease(seg(s, list[i - 1][0], list[i][0])));
  };
  // a style is written only when it is a new one: most of the page stands still at any moment
  const wrote = key => { const had = new WeakMap(); return (el, v) => { if (had.get(el) !== v) { had.set(el, v); el.style[key] = v; } }; };
  const move = wrote('transform'), clip = wrote('clipPath'), dim = wrote('opacity'), see = wrote('visibility');
  const fade = (el, v) => dim(el, Math.round(v * 250) / 250);
  const show01 = (el, v) => { fade(el, v); see(el, v > .004 ? 'visible' : 'hidden'); };

  /* ---------- the measures ---------- */

  let land, all, W, H, U, top0, wide, places, pw, ph, cy, ringY, ringK, box, size, path, end;

  function measure() {
    W = root.clientWidth; H = stage.clientHeight; wide = W >= 900; U = H * 1.150;
    top0 = show.offsetTop; end = (show.offsetHeight - H) / U;
    pw = phone.offsetWidth; ph = phone.offsetHeight; cy = phone.offsetTop + ph / 2;
    ringY = ring.offsetTop + ring.offsetHeight / 2; ringK = ring.offsetHeight / ph;
    let x = 0, y = 0;
    for (let e = icon; e && e !== stage; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    box = { x, y, w: icon.offsetWidth };
    size = guide.offsetWidth; all = root.scrollHeight;
    // where everything after the stage stands on the page, asked once and not in every picture
    const at = el => { const r = el.getBoundingClientRect(); return [r.top + scrollY, r.height]; };
    land = { rows: rows.map(el => { const [y, h] = at(el); return y + h / 2; }), why: at(why), steps: steps.map(el => at(el)[0]), take: at(doorTake) };
    path = waypoints();
    places = lights();
    heaven?.size();
    const h = rail.clientHeight;
    long = h && Math.max(64, h * H / all); room = h && (all - H) / (h - long); knob.style.height = `${long}px`;
  }

  /* where the phone stands on a wide screen: beside the words, from side to side */
  const side = s => wide ? along(s, [[2, 0], [2.300, -1], [3.300, -1], [3.750, 1], [4.800, 1], [5.250, -1], [6.400, -1], [6.700, 0], [7.300, 0], [7.600, 1], [9, 1], [9.450, -1], [10.700, -1], [11.050, 0]]) * W * .185 : 0;
  const lift = s => along(s, [[1.500, 1.150], [2.150, 0]]) * H;

  /* ---------- Ordis: where he is, how he feels, what he says ---------- */

  const TOP = { bell: [72, 130], star: [156, 130], sound: [244, 131], sun: [332, 130], door: [742, 130] };
  const HITS = { bell: 7.850, star: 8.080, sound: 8.310, sun: 8.540, door: 8.850 };
  const small = () => pw * .2 / size;

  function waypoints() {
    const P = (x, y) => s => [W / 2 + side(s) + x * pw, cy + lift(s) + y * ph];       // beside the phone
    const S = (x, y) => () => [W * x, H * y];                                         // on the screen
    const under = (k, drop = 0) => s => {                                              // right under a button of the app
      const [x, y] = TOP[k];
      return [W / 2 + side(s) + (x / 824 - .5) * pw * .93, cy + (y / 1830 - .5) * ph * .967 + pw * .19 + drop * ph];
    };
    const k = small(), e = wide ? .82 : .5, lying = W > H && H <= 480, list = [
      // s, where, size, lean, face, words
      [0, lying ? S(.07, .84) : wide ? S(.29, .3) : () => [W * .16, Math.max(H * .2, 184)], lying ? .8 : 1, -8, 'welcome', lying ? '' : 'أهلًا! تعالى أورّيك'],
      [.500, wide ? S(.3, .3) : S(.2, .26), 1.150, 14, 'excited', ''],
      [1.050, S(.5, wide ? .74 : .72), 1.900, 0, 'happy', ''],
      [1.500, S(.5, wide ? .8 : .72), 1.500, -6, 'starry', ''],
      [1.950, S(wide ? .72 : .8, .5), 1.100, 16, 'starry', ''],
      [2.250, P(e, .3), 1, -10, 'surprised', ''],
      [2.900, wide ? P(e, .08) : P(e * .92, .42), 1, 6, 'happy', wide ? 'وصلك إشعار!' : ''],
      [3.500, wide ? P(e, .1) : P(-e, .4), 1, 14, 'wink', ''],
      [4.250, wide ? P(e, -.1) : P(-e * .92, .42), 1, -6, 'excited', wide ? 'حطّهم زي ما تحب' : ''],
      [4.980, P(wide ? e : -e, .32), 1, 10, 'neutral', ''],
      [5.250, P(e * .9, -.42), 1, -14, 'mischief', ''],
      [5.950, P(e * .9, .4), 1, 10, 'confident', 'نوّرت!'],
      [6.450, P(e, .2), 1, 0, 'calm', ''],
      [6.900, S(.5, wide ? .76 : .74), 1.800, -8, 'mischief', ''],
      [7.500, P(.1, .1), k, 10, 'mischief', ''],
      [HITS.bell, under('bell'), k, -12, 'dizzy', ''],
      [7.960, under('bell', .2), k, 8, 'laughing', ''],
      [HITS.star, under('star'), k, -8, 'dizzy', ''],
      [8.190, under('star', .16), k, 8, 'laughing', ''],
      [HITS.sound, under('sound'), k, -8, 'dizzy', ''],
      [8.420, under('sound', .16), k, 10, 'laughing', ''],
      [HITS.sun, under('sun'), k, -8, 'dizzy', ''],
      [8.690, under('sun', .3), k, 24, 'excited', ''],
      [HITS.door, under('door'), k, 12, 'dizzy', ''],
      [9.080, P(.1, .12), k, -10, 'laughing', ''],
      [9.450, P(-e, .3), 1, 8, 'neutral', ''],
      [10.050, P(-e, wide ? -.12 : .32), 1, -8, 'surprised', 'النت فصل؟ عادي'],
      [10.700, P(-e, .1), 1, 8, 'confident', ''],
      [11.200, P(wide ? -1.7 : -.55, .36), 1, 0, 'happy', ''],
      [13.200, P(wide ? 1.7 : .55, .36), 1, 0, 'love', ''],
      [13.800, S(.5, wide ? .76 : .72), 1.700, 0, 'starry', ''],
      [14.900, S(.5, wide ? .76 : .72), 1.700, -6, 'love', '']
    ].map(([s, at, scale, lean, look, words]) => ({ y: top0 + s * U, at: () => at(now), scale, lean, look, words }));

    // while they read the steps he is up out of the way, and comes down to the door at the end
    const above = () => [W * (wide ? .3 : .2), -size];
    const away = [[$('.steps'), .55], [$('.door'), 1.250]].map(([el, up]) => ({ y: el.getBoundingClientRect().top + scrollY - H * up, at: above, scale: 1, lean: 0, look: 'happy', words: '' }));

    for (const el of $$('.spot')) {
      const sec = el.closest('.why'), r = el.getBoundingClientRect(), mid = r.top + r.height / 2 + scrollY, cx = r.left + r.width / 2;
      const pin = sec?.querySelector('.why__in'), inside = pin ? r.top + r.height / 2 - pin.getBoundingClientRect().top : 0;
      list.push({
        y: el.dataset.at ? sec.offsetTop + el.dataset.at * (sec.offsetHeight - H) : mid - H * .55,
        at: el.dataset.at ? () => [cx, inside + pinned()] : () => [cx, mid - scrollY],
        scale: r.width / size, lean: 0, look: el.dataset.face, words: el.dataset.say || ''
      });
    }
    return [...list, ...away].sort((a, b) => a.y - b.y);
  }

  // the top of the pinned part of «ليه أنصحك» on the screen
  const pinned = () => { const [y, h] = land.why; return Math.max(0, y - scrollY) + Math.min(0, y + h - H - scrollY); };

  let last = null, looks = '', words = '', gx = null, gy, gk, gl;

  function ordis(y, dt) {
    const pull = 1 - Math.exp(-dt * .014);
    let i = path.findIndex(p => p.y > y);
    if (i < 0) i = path.length;
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i)];
    const t = a === b ? 0 : ease(seg(seg(y, a.y, b.y), y > top0 + end * U ? .35 : 0, 1)), [ax, ay] = a.at(), [bx, by] = b.at();
    // on the page itself he goes with it, not after it
    if (last !== null && gx !== null && y > top0 + show.offsetHeight - H * .5) gy += last - scrollY;
    last = scrollY;
    const near = t > .6 ? b : a, tx = mix(ax, bx, t), ty = mix(ay, by, t), tk = mix(a.scale, b.scale, t);
    if (gx === null) { gx = tx; gy = ty; gk = tk; gl = 0; }
    const dx = tx - gx, dy = ty - gy;
    gx += dx * pull; gy += dy * pull; gk += (tk - gk) * pull;
    gl += (mix(a.lean, b.lean, t) + clamp(dx * .5, -28, 28) - gl) * .22;
    const half = size * gk / 2, x = clamp(gx, Math.min(half * .9, W / 2), W - half * .9);
    guide.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px,${(gy - size * .636).toFixed(1)}px,0) scale(${gk.toFixed(3)})`;
    tilt.style.transform = `rotate(${gl.toFixed(2)}deg)`;
    guide.classList.toggle('ow--boost', Math.hypot(dx, dy) > 14);
    if (near.look !== looks && window.OrdisFace) { looks = near.look; face.innerHTML = window.OrdisFace.faceSVG(looks); }
    if (near.words !== words) { words = near.words; if (words) { say.textContent = words; play(words.includes('؟') ? 'o_ask1' : 'o_say1', { vol: .5, gap: 1500 }); } say.classList.toggle('on', !!words); }
    say.classList.toggle('left', x > W / 2);
    return Math.abs(dx) + Math.abs(dy) > .3;
  }

  /* ---------- one picture of the stage, at s screens of scroll ---------- */

  /* Every scene is shown once, unseen, while the visitor is still on the first screen: the graphics card gets its
     pictures ready then, and not in the middle of a move. The first touch of the scroll ends it. */
  let warm = [], warming = false;
  function rehearse() {
    warming = warm.length > 0 && scrollY < 2 && !trip;
    if (!warming) { warm = []; shown = -1; still = 0; return; }
    draw(warm.shift());
  }

  let now = 0, dawn = [0, 0, 0, 0];

  function draw(s) {
    now = s;
    const go = travel(s);

    // in through the icon: it grows until its edges are out of sight, its ground clears and the world is behind it
    const p = seg(s, 0, 1), g = p * p * p, big = 1 + g * (Math.max(W, H) * 1.500 / box.w - 1);
    const mx = box.x + box.w / 2, my = mix(box.y + box.w / 2, H / 2, ease(p)), half = box.w * big / 2;
    if (!warming) show01(hero, p < 1 ? 1 : 0);
    if (p < 1 && !warming) {
      move(icon, `translate3d(0,${my - box.y - box.w / 2}px,0) scale(${big})`);
      icon.style.setProperty('--ground', 1 - seg(p, .3, .62));
      fade(seal, 1 - seg(p, .56, .8));
      const go = ease(seg(p, .02, .45));
      move(heroText, `translate3d(0,${go * 90}px,0) scale(${1 - go * .12})`);
      show01(heroText, 1 - go); show01(hint, 1 - seg(p, 0, .15));
      // the screens that wait under the button open like a fan and stay below as the visitor rises
      fan.forEach((el, i) => {
        const a = i - 2, e = ease(seg(p, 0, .55)), step = wide ? Math.min(W * .15, 230) : W * .21;
        move(el, `translate3d(${a * step * (1 + e * 2.200)}px,${Math.abs(a) * (wide ? 26 : 16) + e * H * .5}px,0) rotate(${a * 7 * (1 + e)}deg) scale(${1 + e * .6 - Math.abs(a) * .04})`);
        see(el, e < 1 ? 'visible' : 'hidden');
      });
      const cut = [my - half, W - mx - half, H - my - half, mx - half].map(v => `${Math.max(0, v + 1).toFixed(1)}px`);
      if (!heaven) clip(world, `inset(${cut.join(' ')} round ${(half * .52 * (1 - seg(p, .8, 1))).toFixed(1)}px)`);
    } else if (!heaven) clip(world, 'none');
    dim(world, warming ? .005 : p > .01 ? 1 : 0); see(world, p > .01 ? 'visible' : 'hidden');

    // the doors, one behind the other
    if (!heaven) arches.forEach((el, i) => {
      const d = (i + go * 1.500) % arches.length, k = .16 * 1.750 ** d;
      move(el, `translate(-50%,-50%) scale(${k.toFixed(4)})`);
      fade(el, seg(d, 0, 1.500) * (1 - seg(d, 4.600, 6.800)) * (caps.some(c => s > c.at[0] - .1 && s < c.at[1]) ? .2 : .6) * (1 - seg(s, 13.300, 13.700)));
    });

    // screens of the app come out of the light and pass the visitor on both sides
    for (const [i, el] of fly.entries()) {
      if (weak && i % 2) { show01(el, 0); continue; }
      const a = s < 4 ? .62 + i * .075 : 6.430 + i * .045, t = seg(s, a, a + (s < 4 ? .86 : .66)), turnAt = i * 2.400 + (s < 4 ? .5 : 2);
      if (t <= 0 || t >= 1) { show01(el, 0); continue; }
      const x = Math.cos(turnAt) * W * (wide ? .40 : .46), y = Math.sin(turnAt) * H * .33;
      move(el, `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${mix(-4200, 960, t ** 1.400).toFixed(1)}px) rotateY(${(-Math.cos(turnAt) * 34).toFixed(1)}deg) rotateZ(${(Math.sin(turnAt * 3) * 10).toFixed(1)}deg)`);
      // solid all the way: it is out of sight at the side before it is let go
      show01(el, seg(t, 0, .12) * (1 - seg(t, .97, 1)));
    }

    giants.forEach((el, i) => {
      if (i === 2) { const t = ease(seg(s, 13.650, 14.150)); show01(el, t); move(el, `translate(-50%,-50%) scale(${.7 + t * .3 + seg(s, 14.150, 15.300) * .06})`); return; }
      const a = [.95, 6.500][i], t = seg(s, a, a + [1.100, .960][i]);
      show01(el, ease(seg(t, 0, .3)) * (1 - ease(seg(t, .7, 1))));
      move(el, `translate(-50%,-50%) scale(${along(t, [[0, .12], [.4, 1], [.66, 1.080], [1, 2.900]])})`);
    });

    // day and night
    const up = ease(seg(s, 5.080, 5.650)) - ease(seg(s, 6.420, 6.760));
    if (!heaven) move(sun, `translate3d(-50%,${(mix(70, 0, seg(s, 5.150, 6.500))).toFixed(1)}%,0) scale(${1 + seg(s, 5.150, 6.900) * .25})`);
    if (!heaven) clip(day, `circle(${(up * 150).toFixed(1)}% at ${W / 2 + side(s)}px ${cy}px)`);
    if (!heaven) show01(day, up > 0 ? 1 : 0);
    const dive = ease(seg(s, 6.420, 6.860)) - ease(seg(s, 7.150, 7.620));
    dawn = [W / 2 + side(s) * (1 - dive), mix(cy, H / 2, dive), up * 1.080 * Math.hypot(W, H), mix(.7, 0, seg(s, 5.150, 6.500))];
    if (!warming) root.classList.toggle('is-day', up > .55);

    // the phone
    // it never turns to a ghost: it dives to a point of the light and comes back out of it, and at the ring it
    // stands exactly where the ring's first screen stands, showing the same screen, before that one takes its place
    const far = mix(1, .03, dive), join = ease(seg(s, 10.800, 11.100)), ringed = s >= 11.120;
    const turn = along(s, [[1.500, -38], [2.250, 14], [3.300, 20], [3.800, -22], [4.850, -14], [5.300, 16], [6.400, 8], [7.400, -4], [9.100, -10], [9.600, 24], [10.600, 12], [11, 0]]);
    const nod = along(s, [[1.500, 48], [2.250, 6], [5, 4], [7.400, 3], [9.600, 8], [11, 0]]);
    move(phone, `translate3d(${side(s).toFixed(1)}px,${(lift(s) + join * (ringY - cy)).toFixed(1)}px,${(1300 * (1 - 1 / far)).toFixed(1)}px) rotateX(${nod.toFixed(2)}deg) rotateY(${turn.toFixed(2)}deg) rotateZ(${(-dive * 24).toFixed(1)}deg) scale(${mix(1, ringK, join).toFixed(4)})`);
    show01(phone, s > 1.480 && far > .034 && !ringed ? 1 : 0);

    // what is on it
    const wDesk = ease(seg(s, 3.400, 3.720)), wHome = ease(seg(s, 4.860, 5.120)), wBread = ease(seg(s, 10.860, 11.090)), wPass = ease(seg(s, 9.150, 9.450));
    // unlocked by a swipe up, and the app opens out of its own icon
    move(lock, `translate3d(0,${(-wDesk * 100).toFixed(2)}%,0)`); show01(lock, wDesk < 1 ? 1 : 0); show01(desk, wDesk > 0 && wHome < 1 ? 1 : 0);
    const grown = wHome < 1 ? `scale(${mix(.18, 1, wHome).toFixed(4)})` : 'none', there = seg(wHome, 0, .12);
    move(home, grown); move(tops, grown); show01(home, there); show01(tops, there);
    const wipe = ease(seg(s, 5.200, 5.900)) - ease(seg(s, 6.500, 6.900));
    move(homeDay, `translate3d(0,${(wipe * 100 - 100).toFixed(2)}%,0)`); move(homeSun, `translate3d(0,${(100 - wipe * 100).toFixed(2)}%,0)`); show01(homeDay, wipe > 0 ? 1 : 0);
    move(pass, `translate3d(${(1 - wPass) * -100}%,0,0)`); show01(pass, wPass > 0 && wBread < 1 ? 1 : 0);
    move(bread, `translate3d(${((1 - wBread) * -100).toFixed(2)}%,0,0)`); show01(bread, wBread > 0 ? 1 : 0);

    notes.forEach((el, i) => {
      const a = 2.250 + i * .22, t = out(seg(s, a, a + .35)), o = ease(seg(s, 3.240 + i * .040, 3.380 + i * .040));
      move(el, `translate3d(0,${mix(-60, 0, t)}px,${mix(420, wide ? 70 - i * 12 : 34, t) * (1 - o)}px) rotateX(${(1 - t) * 40}deg) scale(${1 - o * .25})`);
      show01(el, seg(t, 0, .4) * (1 - o));
    });
    const FROM = [[-1.300, -.500, -50], [1.300, -.100, 46], [1.200, .500, -40], [-1.200, .600, 38]];
    wids.forEach((el, i) => {
      const a = 3.600 + i * .13, t = out(seg(s, a, a + .55)), o = ease(seg(s, 4.700, 4.880)), [x, y, r] = FROM[i];
      move(el, `translate3d(${x * pw * (1 - t)}px,${y * ph * (1 - t)}px,${mix(500, 26, t) - o * 60}px) rotateY(${r * (1 - t)}deg) rotateZ(${r * .4 * (1 - t)}deg) scale(${1 - o * .3})`);
      show01(el, seg(t, 0, .25) * (1 - o));
    });

    // each knock swings its button, and dies away with the scroll
    if (!Object.values(HITS).some(at => s - at > -.02 && s - at < .3)) show01(hit, 0);
    for (const [k, el] of Object.entries(topIcons)) {
      const d = s - HITS[k], f = d > 0 && d < .7 ? Math.exp(-d * 6.500) : 0;
      if (d > -.02 && d < .3) { hit.style.left = `${TOP[k][0] / 8.240}%`; hit.style.top = `${TOP[k][1] / 18.300}%`; move(hit, `translate3d(-50%,-50%,30px) scale(${.3 + out(seg(d, 0, .22)) * 1.300})`); show01(hit, seg(d, -.02, .02) * (1 - seg(d, .06, .22))); }
      move(el, f ? `translate3d(0,${-Math.abs(Math.sin(d * 24)) * f * 60}%,0) rotate(${Math.sin(d * 34) * f * 38}deg) scale(${1 + f * .28})` : 'none');
    }

    const c = ease(seg(s, 9.460, 9.850)) - ease(seg(s, 10.560, 10.820));
    move(code, `translate3d(0,${-c * 2}%,${c * 150}px) scale(${1 + c * .06})`);
    // lying flat it is the one on the screen; lifted, it is this one
    show01(code, c > .002 ? 1 : 0); show01(passCode, c > .002 ? 0 : 1);
    move(beam, `translate3d(0,${along(s, [[9.850, 0], [10.150, 100], [10.450, 0], [10.700, 100]])}%,0)`);
    fade(beam, seg(s, 9.800, 9.900) * (1 - seg(s, 10.600, 10.700)));
    const off = out(seg(s, 9.750, 9.950)) - seg(s, 10.650, 10.800);
    move(offline, `translate3d(-50%,${(1 - off) * -40}px,200px)`); show01(offline, off * (1 - seg(s, 10.350, 10.450)));
    const ok = out(seg(s, 10.420, 10.620)) - seg(s, 10.750, 10.900);
    move(came, `translate3d(-50%,${(1 - ok) * -40}px,200px) scale(${.8 + ok * .2})`); show01(came, ok);
    rings.forEach((el, i) => {
      const t = (s * 1.600 + i / 3) % 1, v = ease(seg(s, 9.350, 9.700)) - ease(seg(s, 10.700, 10.950));
      move(el, `translate3d(${side(s).toFixed(1)}px,0,0) translate(-50%,-50%) scale(${(.25 + t * 1.100).toFixed(3)})`); show01(el, v * (1 - t) * .8);
    });

    // what floats round each place
    for (const [n, { el, at: [a, b], far, near }] of bits.entries()) {
      if (weak && n % 2) continue;
      const t = out(seg(s, a, a + .55)), o = ease(seg(s, b - .35, b)), [x, y, z, r, k] = wide ? far : near;
      if (o >= 1 || s < a - .5) { show01(el, 0); continue; }
      const way = (s - (a + b) / 2) * (1 + (z + 260) / 260);
      move(el, `translate3d(${(x * W * (1 + o * .3)).toFixed(1)}px,${(y * H - way * 26).toFixed(1)}px,${(mix(-1500, z, t) + o * 520).toFixed(1)}px) rotate(${(r + way * 5).toFixed(1)}deg) scale(${k})`);
      // a little before its turn it is there but unseen, so that it is ready when it comes
      fade(el, Math.max(.004, seg(t, 0, .5) * (1 - o))); see(el, 'visible');
    }

    // the wall of screens, its columns going up and down
    const inWall = ease(seg(s, 13.260, 13.880));
    show01(wall, inWall > 0 ? 1 : 0); move(wall, `translate3d(0,${((1 - inWall) * 112).toFixed(2)}%,0)`);
    if (inWall) {
      move(wallIn, `translate(-50%,-50%) rotateX(${mix(58, 34, inWall).toFixed(2)}deg) rotateZ(-18deg) scale(${mix(.8, 1, inWall).toFixed(3)})`);
      cols.forEach((el, i) => { move(el, `translate3d(0,${((i % 2 ? 1 : -1) * (s - 14.300) * 13).toFixed(2)}%,0)`); });
    }

    caps.forEach(({ el, at: [a, b] }) => {
      const i = out(seg(s, a, a + .42)), o = ease(seg(s, b - .32, b));
      move(el, `translate3d(0,${((1 - i) * 60 - o * 60).toFixed(1)}px,0)`);
      show01(el, i * (1 - o));
    });

    // every screen of the app goes round the visitor
    const open = ease(seg(s, 11.120, 11.520)), run = seg(s, 11.480, 13.200) * 6, spin = Math.floor(run) + ease(seg(run % 1, .15, .85)), R = pw * (wide ? 1.750 : 1.400), at = Math.round(spin);
    // (no fading here: anything see-through is flattened by the browser, and its turning would jump)
    const soon = s > 10.150 && !ringed;
    see(ring, (ringed || soon) && inWall < 1 ? 'visible' : 'hidden'); move(ring, `translate3d(0,${(-inWall * H * 1.500).toFixed(1)}px,0)`);
    if (ringed || soon) {
      cards.forEach((el, i) => {
        const d = i - spin - Math.round((i - spin) / cards.length) * cards.length, a = d * 360 / cards.length * open, z = Math.cos(a * Math.PI / 180);
        move(el, `translateZ(${(-R - Math.abs(d) * (1 - open) * 30).toFixed(1)}px) rotateY(${a.toFixed(2)}deg) translateZ(${R}px)`);
        fade(el, soon ? .004 : clamp((z + .1) / .35)); see(el, (soon && s < 10.200 + Math.abs(d) * .150) || inWall >= 1 || z < -.1 || (open < 1 && Math.abs(d) > 1.600) ? 'hidden' : 'visible');
      });
      names.forEach((el, i) => el.classList.toggle('on', i === at));
    }
  }

  /* ---------- after the stage ---------- */

  function below() {
    const y = scrollY, far = land.rows.map(v => Math.abs(v - y - H * .55)), nearest = Math.min(...far);
    rows.forEach((el, i) => { const on = far[i] === nearest; if (on && !el.classList.contains('on') && nearest < H * .4) play(i % 2 ? 'tab_2' : 'tab', { vol: .8 }); el.classList.toggle('on', on); });
    const top = land.why[0] - y, t = seg(-top, 0, land.why[1] - H) * says.length;
    says.forEach((el, i) => {
      const v = clamp((t - i) * 5 + (i ? 0 : 1)) * (i < says.length - 1 ? 1 - clamp((t - i - .8) * 5) : 1);
      orbits[i].classList.toggle('on', top < H * .4 && (i === Math.min(says.length - 1, Math.floor(t))));
      show01(el, v); move(el, `translate3d(0,${((i <= t ? 1 : -1) * (1 - v) * (t - i > .5 ? -34 : 34)).toFixed(1)}px,0)`);
    });
    steps.forEach((el, i) => { const on = land.steps[i] - y < H * .6; if (on && !el.classList.contains('on')) play(i === steps.length - 1 ? 'done' : 'step', { vol: .6, gap: 400 }); el.classList.toggle('on', on); });
    const [take, tall] = land.take;
    dock.classList.toggle('on', y > top0 + U * .32 && !(take - y < H - 30 && take + tall - y > 60));
  }

  /* ---------- the light of each place, and how far in we are ---------- */

  // how much of the music's second and third layer
  const DRIVE = [[.5, 0], [1.100, .9], [2.200, .55], [3.600, .75], [5.300, .5], [6.500, .9], [9.200, .9], [9.700, .35], [11.100, .9]];
  const LIFT = [[.8, 0], [1.100, .9], [2.100, .15], [6.300, .1], [6.800, 1], [9.100, .85], [9.600, 0], [10.900, .2], [11.200, .85], [13.800, 1]];

  const SKY = [
    [0, light('#0d4a9c', '#061436', '#3a2fb0')], [.350, light('#3a1496', '#07062e', '#0f8fd0')], [1.150, light('#5a1290', '#0a0636', '#1a86d8')], [1.900, light('#2a1a94', '#0a1048', '#7a2fc0')],
    [2.700, light('#1c2fa4', '#0a1244', '#6a3cd0')], [3.500, light('#123c8e', '#071c40', '#2f7bd0')], [4.200, light('#04707c', '#042842', '#12907c')], [5.200, light('#0c5a8c', '#0a2050', '#d07a3a')],
    [6.500, light('#a04a1c', '#3a0f44', '#c0502a')], [7, light('#7c1048', '#1c0628', '#862a34')], [7.700, light('#2a1c86', '#07103c', '#0f8ab8')], [9.100, light('#0a3f94', '#051a40', '#12a0c0')],
    [9.900, light('#04684c', '#03262c', '#1a9a6a')], [10.900, light('#0a5a5c', '#06203c', '#2a8a9c')], [11.700, light('#7a2a1c', '#240a3c', '#c07a24')], [12.600, light('#6a1a5c', '#1c0a40', '#c0563c')], [13.500, light('#3c1c94', '#0c0a40', '#b03a90')], [15.200, light('#14409c', '#0a1048', '#6a3cd0')]
  ];
  const LAND = {
    '.better': [light('#0a5688', '#07204c', '#0f8a94'), light('#123a94', '#100c44', '#6a34b8')], '.get': [light('#045f66', '#05243c', '#1f6cc0'), light('#0a4a8c', '#071a40', '#0f9090')],
    '.safe': [light('#066048', '#05262e', '#1f9068'), light('#0a4a5c', '#0a1c3c', '#2f8a80')], '.end': [light('#6a2c14', '#1e0a34', '#c08028'), light('#4a1c5c', '#0c0a30', '#b0642c')]
  };
  const WHY = [light('#4a1c94', '#120a3c', '#b03a90'), light('#04684c', '#04242e', '#18987a'), light('#123c94', '#06143c', '#1a86d8'), light('#8c4a14', '#2c0c34', '#d08a30'), light('#8c1450', '#1e0834', '#d0582c')];

  function lights() {
    const list = SKY.map(([s, c]) => [top0 + s * U, c, [along(s, DRIVE), along(s, LIFT)]]), at = el => el.getBoundingClientRect().top + scrollY;
    for (const [q, [a, b]] of Object.entries(LAND)) { const el = $(q), y = at(el), v = q === '.end' ? [.9, .9] : q === '.better' ? [.7, .15] : [.8, .3]; list.push([y - H * .4, a, v], [y + el.offsetHeight - H * .75, b, v]); }
    const y = at(why); WHY.forEach((c, i) => list.push([y + (i + .4) / WHY.length * (why.offsetHeight - H), c, [i / WHY.length, i === WHY.length - 1 ? .7 : 0]]));
    return list.sort((a, b) => a[0] - b[0]);
  }

  const travel = s => s * .3 + 2.900 * ease(seg(s, .15, 2.150)) + 1.700 * ease(seg(s, 6.350, 7.600)) + .7 * ease(seg(s, 13.200, 15));
  const FAST = [[.1, 0], [.85, 1], [1.450, 1], [2.200, 0], [6.300, 0], [6.850, .85], [7.050, .85], [7.650, 0], [13.200, 0], [13.900, .4], [15.200, 0]];
  const outside = SKY[0][1];

  // each door in turn grows and passes; they step back while there is something to read
  const READ = caps.flatMap(({ at: [a, b] }) => [[a - .2, 1], [a + .1, .34], [b - .1, .34], [b + .2, 1]]);
  function doors(s) {
    const go = travel(s) * 1.500, v = Math.min(along(s, READ), 1) * .62 * (1 - seg(s, 13.300, 13.700));
    return arches.map((_, i) => { const d = (i + go) % arches.length; return [.16 * 1.750 ** d, seg(d, 0, 1.500) * (1 - seg(d, 4.600, 6.800)) * v]; });
  }

  function paint(t, y) {
    if (!heaven) return;
    const s = (y - top0) / U, p = seg(s, 0, 1), big = 1 + p * p * p * (Math.max(W, H) * 1.500 / box.w - 1), half = box.w * big / 2;
    // before the visitor moves, the icon is still an icon: its window opens with the first step in
    const open = p > 0 && p < 1 ? [box.x + box.w / 2, mix(box.y + box.w / 2, H / 2, ease(p)), half, half * .52 * (1 - seg(p, .8, 1))] : p ? [W / 2, H / 2, W + H, 0] : [-1e4, -1e4, 1, 0];
    heaven.draw({ t, go: travel(clamp(s, 0, end)) + Math.max(0, s - end) * .16, warp: along(s, FAST), flash: Math.max(0, 1 - Math.abs(s - 1.020) / .2) ** 2 * .6, out: outside, into: between(places, y), box: open, doors: doors(s), sun: s > 5 && s < 7 ? dawn : [0, 0, 0, 0] });
  }

  /* ---------- what is heard ---------- */

  const CUES = [
    [.120, () => play('warp', { vol: .8, gap: 2500 })], [.980, () => { hush(.35, 1.400); play('boom', { vol: .95, gap: 2500 }); }], [1.620, () => play('open_2', { vol: .7 })],
    [2.300, () => play('note', { vol: .6 })], [2.560, () => play('note_bread', { vol: .5 })], [2.820, () => play('note_occ', { vol: .42 })],
    ...[0, 1, 2, 3].map(i => [3.680 + i * .13, () => play(i % 2 ? 'card_2' : 'card', { vol: .9, pan: [-.5, .5, .4, -.4][i], rate: 1 + i * .05, gap: 40 })]),
    [5.150, () => play('on', { vol: .9 })], [5.350, () => play('light', { vol: .6 })], [6.520, () => play('off', { vol: .9 })], [6.330, () => play('warp', { vol: .6, gap: 2500 })], [6.850, () => { hush(.4, 1.200); play('boom', { vol: .8, gap: 2500 }); }],
    [7.600, () => play('o_whee', { vol: .7 })], ...Object.entries(HITS).map(([k, v], i) => [v, () => play(i % 2 ? 'o_bonk' : 'o_clang', { vol: .75, pan: k === 'door' ? .5 : -.4 + i * .15, gap: 60 })]), [9, () => play('o_giggle', { vol: .7 })],
    [9.200, () => play('open', { vol: .8 })], [9.780, () => play('off', { vol: .9 })], [10.430, () => play('scan', { vol: .8 })],
    ...[0, 1, 2, 3, 4, 5].map(i => [11.460 + (i + .5) * .290, () => play(['open', 'open_2', 'open_3'][i % 3], { vol: .75, pan: i % 2 ? .3 : -.3, gap: 60 })]),
    [13.400, () => play('door_short', { vol: .6, gap: 3000 })], [14, () => play('o_wow1', { vol: .6 })]
  ];

  function hear(a, b) {
    if (!awake() || a === null || b <= a || b - a > 1.200) return;
    for (const [at, cue] of CUES) if (a < at && b >= at) cue();
  }

  /* ---------- the clock: the page follows the finger a breath behind, so that nothing jumps ---------- */

  /* the page's own scroll bar: it wears the light of the place, can be dragged, and a press on the rail goes there */
  function bar(y) {
    if (!long) return;
    const c = between(places, y);
    move(knob, `translate3d(0,${(y / room).toFixed(1)}px,0)`);
    // the place's own colours at their brightest, so that the bar is seen on them
    const tint = (i, w) => { const top = Math.max(...c[i]); return `rgb(${c[i].map(v => Math.round((v / top * (1 - w) + w) * 255)).join(' ')})`; };
    const from = tint(2, .35), to = tint(0, .2);
    if (from + to !== worn) { worn = from + to; knob.style.setProperty('--from', from); knob.style.setProperty('--to', to); }
  }
  rail.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault(); rail.setPointerCapture(e.pointerId); rail.classList.add('held');
    const box = knob.getBoundingClientRect(), on = e.clientY >= box.top && e.clientY <= box.bottom;
    held = on ? e.clientY - box.top : box.height / 2;
    if (!on) drag(e);
  });
  const drag = e => { if (held !== null) scrollTo({ top: (e.clientY - rail.getBoundingClientRect().top - held) * room, behavior: 'instant' }); };
  rail.addEventListener('pointermove', drag);
  for (const k of ['pointerup', 'pointercancel']) rail.addEventListener(k, () => { held = null; rail.classList.remove('held'); });

  /* ---------- «ابدأ الرحلة»: the page goes by itself, slow where there is something to read, quicker in between ---------- */

  const trips = $$('[data-trip]'), dockTrip = $('.dock [data-trip]');
  let trip = null, pace = 0, awakeLock = null;

  // [place, seconds to get there]: places of the stage in its own screens, then the page's own
  function route() {
    const stop = [[0, 0], [1, 3.200], [1.500, 1.600], [1.720, 1.500], [2.350, 1.700], [2.950, 2.200], [3.350, 2.800], [3.850, 1.500], [4.350, 2], [4.780, 2.800], [5.350, 1.700], [5.850, 1.800], [6.250, 2.800],
      [6.900, 1.900], [7.150, 1.500], [7.750, 1.700], [8.900, 5], [9.150, 1.600], [9.850, 2], [10.250, 2], [10.650, 2.600], [11.300, 1.700], [13.250, 11.500], [14.050, 2], [14.600, 2.800]].map(([s, sec]) => [top0 + s * U, sec]);
    const from = land.why[0], span = land.why[1] - H;
    stop.push([land.rows[0] - H * .62, 3], ...land.rows.map((y, i) => [y - H * (i ? .5 : .52), 2.700]));
    stop.push([from, 2.200], ...[.13, .33, .53, .73, .97].map((v, i) => [from + span * v, i ? 3.200 : 2.200]));
    const low = Math.max(...land.steps);
    stop.push([land.steps[0] - H * .42, 2.200]); if (low > land.steps[0] + 50) stop.push([low - H * .42, 6]); else stop.push([low - H * .3, 4]);
    stop.push([land.take[0] + land.take[1] / 2 - H * .72, 7]);
    let t = 0; const last = all - H, keys = [];
    for (const [y, sec] of stop) { const at = Math.min(y, last); if (keys.length && at <= keys[keys.length - 1][1]) continue; t += sec; keys.push([t, at]); }
    // one speed flows into the next, and the way is never backwards
    const slope = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
    return keys.map((k, i) => [...k, i && slope[i] !== undefined ? 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]) : 0]);
  }
  const place = (r, t) => {
    const next = r.findIndex(k => k[0] > t), i = next < 0 ? r.length - 1 : Math.max(1, next), [a, p, m] = r[i - 1], [b, q, n] = r[i], w = b - a, x = clamp((t - a) / w), x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * p + (x3 - 2 * x2 + x) * w * m + (3 * x2 - 2 * x3) * q + (x3 - x2) * w * n;
  };

  function setOut() {
    const r = route(), len = r[r.length - 1][0];
    let from = scrollY; if (from >= r[r.length - 1][1] - 4) { there(0); setTimeout(setOut, 1100); return; }
    let a = 0, b = len; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (place(r, m) < from) a = m; else b = m; }
    trip = { r, len, t: a, going: true, w: W }; pace = 0; told(true);
    navigator.wakeLock?.request('screen').then(l => { if (trip?.going) awakeLock = l; else l.release(); }).catch(() => {});
  }
  // the visitor's own hand always wins, at once; the button lets it roll to a stop
  function halt(now) { if (!trip) return; trip.going = false; if (now) trip = null; awakeLock?.release().catch(() => {}); awakeLock = null; told(false); }
  function told(on) { root.classList.toggle('tripping', on); dockTrip.setAttribute('aria-label', on ? 'وقّف الرحلة' : 'كمّل الرحلة'); }
  function step(dt) {
    if (trip.w !== W) { halt(true); return scrollY; }
    pace = clamp(pace + (trip.going ? dt / 700 : -dt / 350));
    if (!trip.going && !pace) { trip = null; return scrollY; }
    trip.t += Math.min(dt, 50) / 1000 * ease(pace);
    const y = place(trip.r, trip.t);
    scrollTo({ top: y, behavior: 'instant' });
    if (trip.t >= trip.len) halt(true);
    return y;
  }
  trips.forEach(el => el.addEventListener('click', () => { if (trip?.going) halt(); else setOut(); }));
  const mine = e => { if (trip && !e.target.closest?.('[data-trip], [data-sound]')) halt(true); };
  for (const k of ['wheel', 'touchstart', 'pointerdown']) addEventListener(k, mine, { passive: true });
  addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End|Escape)/.test(e.key) || (e.key === ' ' && !e.target.closest('button'))) halt(true); });

  /* ---------- a name at the top is a door, not a race through everything on the way ---------- */

  const veil = $('[data-veil]');
  let leap = 0;

  function there(y) {
    halt(true);
    y = clamp(y, 0, all - H);
    // next door already: simply go
    if (Math.abs(y - scrollY) < H * .8) { scrollTo({ top: y, behavior: 'smooth' }); return; }
    const [a, b, c] = between(places, y).map(v => `rgb(${v.map(n => Math.round(n * 255)).join(' ')})`), mine = ++leap;
    veil.style.setProperty('--from', a); veil.style.setProperty('--to', b); veil.style.setProperty('--glow', c);
    veil.classList.remove('open'); void veil.offsetWidth; veil.classList.add('shut');
    play('warp', { vol: .55, gap: 300, rate: 1.250 });
    setTimeout(() => {
      if (mine !== leap) return;
      scrollTo({ top: y, behavior: 'instant' });
      // two pictures of the new place are drawn behind the closed door
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (mine !== leap) return;
        play('open_2', { vol: .6 }); veil.classList.add('open'); veil.classList.remove('shut');
        setTimeout(() => { if (mine === leap) veil.classList.remove('open'); }, 520);
      }));
    }, 440);
  }

  addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="#"]:not([data-get])');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const el = document.getElementById(a.hash.slice(1));
    if (!el) return;
    e.preventDefault(); history.replaceState(null, '', a.hash);
    there(el.getBoundingClientRect().top + scrollY - (el === $('.steps') ? H * .2 : 0));
  });

  let sm = null, before = null, stamp = 0, still = 0, drawn = null, px = 0, py = 0, mx = 0, my = 0;

  function tick(t) {
    requestAnimationFrame(tick);
    const dt = Math.min(64, t - stamp || 16), y = trip ? step(dt) : scrollY; fresh = heaven?.felt(t - stamp) && !document.hidden; stamp = t;
    if (fresh) lighter();
    sm = sm === null ? y : sm + (y - sm) * (1 - Math.exp(-dt * .0085));
    // a leap (a name at the top, the End key, coming back to the page) lands there: nothing in between is played
    if (Math.abs(y - sm) < .3 || (held === null && Math.abs(y - sm) > H * 2)) { if (Math.abs(y - sm) > H) before = null; sm = y; }
    if (warm.length) { rehearse(); return; }
    if (warming) rehearse();
    const s = clamp((sm - top0) / U, 0, end), parallax = Math.abs(mx - px) + Math.abs(my - py) > .002;
    if (parallax) { px += (mx - px) * .07; py += (my - py) * .07; world.style.perspectiveOrigin = `${(50 + px * 9).toFixed(2)}% ${(50 + py * 8).toFixed(2)}%`; }
    const moved = sm !== drawn || still < 40;
    if (moved) {
      if (s !== shown || sm < top0 + end * U + H) { draw(s); shown = s; }
      below(); bar(held === null ? sm : y);
      still = ordis(sm, dt) || sm !== drawn ? 0 : still + 1;
      hear(before, s); before = s; drawn = sm;
      const [, , v] = near(places, sm); layers(1, ...v);
    }
    // at rest the sky breathes at half the pace
    if (moved || fresh || (frame = (frame + 1) % (weak ? 4 : 2)) === 0) paint(t / 1000, sm);
  }
  let shown = -1, frame = 0, fresh = false;
  const near = (list, v) => list.reduce((a, b) => b[0] <= v ? b : a, list[0]);
  const go = () => { still = 0; };

  measure();
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / W - .5; my = e.clientY / H - .5; } }, { passive: true });
  let lastW = W;
  addEventListener('resize', () => { if (root.clientWidth !== lastW || stage.clientHeight !== H) { lastW = root.clientWidth; measure(); } go(); });
  addEventListener('load', () => { measure(); go(); });
  document.fonts?.ready.then(() => { measure(); go(); });
  // every picture ready before its turn; the screens that only pass by come after the first look
  addEventListener('load', () => { 
    const all = [...world.querySelectorAll('img:not(.flat)')].map(el => { if (el.dataset.src) el.src = el.dataset.src; return el.decode?.().catch(() => {}); });
    Promise.all([...all, inside]).then(() => { if (scrollY < 2 && !trip) warm = [1.050, 1.500, 1.900, 2.400, 3, 3.550, 3.900, 4.300, 4.990, 5.300, 5.900, 6.700, 7, 7.350, 8, 9.300, 9.900, 10.500, 10.980, 11.250, 11.560, 11.850, 12.200, 12.500, 12.800, 13.100, 13.600, 14.300].flatMap(s => [s, s]); });
  });
  // whatever changes the length of the page changes where its things stand
  new ResizeObserver(() => { if (root.scrollHeight !== all) { measure(); go(); } }).observe(document.body);
  $$('.btn').forEach(el => el.addEventListener('pointerdown', () => play('tap')));
  requestAnimationFrame(tick);
}
