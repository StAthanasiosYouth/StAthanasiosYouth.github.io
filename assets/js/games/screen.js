/**
 * /games/screen/ — the projector (docs/PHASE10-PLAN.md). It only watches, and the server sends it nothing secret.
 * Opened from the host's console (#code.token, which no server log ever sees), or on another computer with the number
 * the console shows. #preview = the admin's editor, in a frame: it draws what the editor sends, and no session.
 */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { digitsRow, door, fit, link, message, runClocks, scene, playersText } from './ui.js';
import { drawing } from './kinds/index.js';
import { world } from './world.js';
import { onWall } from './stage.js';
import { speaker, ears } from './sound.js';

const root = document.getElementById('gm');
let line = null, place = null;
const step = name => { document.body.dataset.step = name; };
/* the harbour before the game: two rows of ten, or three smaller rows of fifteen; past that the newest ones */
function harbour(seats) {
  const many = seats.length > 20, wide = many ? 15 : 10;
  return seats.slice(-45).map((s, i) => ({ id: s.n, n: s.n, name: s.name, at: (i % wide) / wide, row: Math.floor(i / wide), tag: true }));
}
const sea = (look, frame) => { if (!place) place = world({ sharp: copy ? .4 : 1, look: look || undefined, frame }); else if (look) place.look(look, frame); return place; };
const m = /^#(\d{6})\.(gd1\.[\w-]{43})(\.copy)?$/.exec(location.hash);
const preview = location.hash === '#preview' && parent !== window;
const copy = preview || !!(m && m[3]);          // the small copy inside the host's console: it only shows

const forget = () => { if (!copy) keep.drop('screen'); };

function pair(say = '') {
  sea().light(null);
  place.fleet([]);
  step('pair');
  const bad = h('p', { class: 'gm-bad', role: 'alert' }, say);
  const input = (name, label) => h('label', { class: 'gm-field' }, h('span', {}, label), h('input', { class: 'gm-input gm-input--code', name, inputmode: 'numeric', maxlength: 9, dir: 'ltr', autocomplete: 'off' }));
  const f = h('form', { class: 'gm-card', novalidate: true }, h('h1', { class: 'gm-h' }, 'شاشة العرض'), h('p', { class: 'gm-p' }, 'الرقمين دول عند الخادم اللي بيدير اللعبة، في «شاشة العرض».'), input('code', 'كود اللعبة'), input('pin', 'رقم الشاشة'), bad, h('button', { class: 'gm-btn gm-btn--main', type: 'submit' }, 'اعرض'));
  f.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(f);
    try { show(await call('/screen', { code: data.get('code'), pin: data.get('pin') })); } catch (err) { bad.textContent = err.message; }
  });
  scene(root, 'pair', f);
}

/* the way in, large over everything: a press on the code opens it, a press anywhere closes it (the console does the same) */
const flip = on => line?.act({ type: 'qr', on }).catch(() => {});
function large() {
  let box = null, count = null, moves = [];
  // it grows out of the code on the arch and goes back into it; with no arch in sight (a game is on) out of the middle
  const move = out => {
    moves.forEach(a => a.cancel());
    const card = box.firstElementChild, to = card.getBoundingClientRect(), small = document.querySelector('.gm-door svg')?.getBoundingClientRect();
    const at = small ? `translate(${small.left + small.width / 2 - to.left - to.width / 2}px, ${small.top + small.height / 2 - to.top - to.height / 2}px) scale(${small.width / to.width})` : 'scale(.3)';
    const how = { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : out ? 420 : 620, easing: out ? 'cubic-bezier(.5, 0, .3, 1)' : 'cubic-bezier(.2, .9, .25, 1)', fill: 'both', direction: out ? 'reverse' : 'normal' };
    moves = [card.animate([{ transform: at }, { transform: 'none' }], how), box.animate([{ backgroundColor: 'rgba(9, 5, 44, 0)' }, {}], how), ...[...box.children].slice(1).map(n => n.animate([{ opacity: 0, transform: 'translateY(30%)' }, {}], how))];
    return Promise.all(moves.map(a => a.finished));
  };
  let on = false;
  return v => {
    if (!v.qr) {
      if (on) { on = false; move(true).then(() => { if (!on) box.remove(); }).catch(() => {}); }      // (pressed again on its way back: it grows again)
      return;
    }
    if (!box) {
      count = h('p', { class: 'gm-big__n' });
      box = h('button', { class: 'gm-big', type: 'button', 'aria-label': 'صغّر كود الدخول', onclick: () => flip(false) }, h('span', { class: 'gm-big__qr' }, door(v.code).node.firstElementChild), digitsRow(v.code), count);
    }
    count.textContent = v.players ? playersText(v.players, v.mode === 'team') + (v.players === 1 ? ' دخل' : ' دخلوا') : 'مستنيين أول واحد يدخل';
    if (!box.isConnected) document.body.append(box);
    if (!on) { on = true; move(false).catch(() => {}); }
  };
}

function painter(ear = null) {
  let kind = null, last = null, way = null;
  const big = large();
  return async v => {
    last = v;
    big(v);
    if (!kind) { kind = await drawing(v.kind); if (last !== v) return; }
    ear?.(v, kind);
    sea(v.look, v.frame);
    if (v.phase === 'lobby') {
      step('lobby');
      place.dawn(0);
      place.fleet(harbour(v.seats), v.seats.length > 20 ? 'harbour-many' : 'harbour');
      if (!way) { way = door(v.code); way.node.addEventListener('click', () => flip(true)); }
      const title = h('h1', { class: 'gm-title' }, v.title);
      scene(root, 'lobby', h('section', { class: 'gm-lobby' },
        way.node,
        fit(h('div', { class: 'gm-lobby__in' },
          title,
          h('p', { class: 'gm-lobby__how' }, 'صوّر الكود بالموبايل،', h('br'), 'أو افتح ', h('bdi', { dir: 'ltr' }, way.url.host + way.url.pathname.replace(/\/$/, '')), ' واكتب:'),
          digitsRow(v.code),
          h('p', { class: 'gm-lobby__n' }, v.players ? playersText(v.players, v.mode === 'team') + (v.players === 1 ? ' دخل' : ' دخلوا') : 'مستنيين أول واحد يدخل')
        ), title, b => b.clientWidth * .42)));
    }
    else if (v.phase === 'ended' && v.game && v.game.step === 'podium') forget();       // the winners stay on the wall
    else if (v.phase === 'ended') { forget(); step('ended'); place.light(null); scene(root, 'ended', message('خلصت اللعبة', 'شكرًا لكل اللي لعب.')); }
    else {
      step(v.game.step || 'live');
      const d = kind.screen(v, place);
      scene(root, d.key + (v.paused ? '-p' : ''), v.paused ? h('p', { class: 'gm-paused' }, 'وقفة صغيرة…') : null, d.nodes);
      place.light(d.light || null);
    }
  };
}

function show({ code, token }) {
  let ear = null;
  if (!copy) {
    keep.set('screen', { code, token }, 12);
    stayAwake();
    const wall = onWall(code);
    try { ear = ears(speaker(wall.sound), () => (line ? line.now() : Date.now())); } catch { /* a browser with no sound plays the game all the same */ }
  }
  const paint = painter(ear);
  let last = null;
  const draw = v => { last = v; return paint(v); };
  line = connect({ code, token, onState: draw, onLink: link, onGone: () => { link('on'); if (copy) return; forget(); if (!last || last.phase !== 'ended') pair('الشاشة دي اتقفلت. هات رقم جديد من الخادم.'); } });
}

runClocks(() => (line ? line.now() : Date.now()));
if (m && !copy) history.replaceState(null, '', location.pathname);
const kept = m ? { code: m[1], token: m[2] } : keep.get('screen');
if (preview) { const paint = painter(); addEventListener('message', e => { if (e.origin === location.origin && e.source === parent && e.data && e.data.games === 'preview') paint(e.data.view); }); }
else if (kept) show(kept); else pair();
