/**
 * /games/screen/ — the projector (docs/PHASE10-PLAN.md). It only watches, and the server sends it nothing secret.
 * Opened from the host's console (#code.token, which no server log ever sees), or on another computer with the number
 * the console shows.
 */
import { h } from '../dom.js';
import { qrSvg } from '../attendance/qr.js';
import { call, connect, keep, stayAwake } from './net.js';
import { digitsRow, link, message, runClocks, scene, playersText } from './ui.js';
import { drawing } from './kinds/index.js';
import { world } from './world.js';

const root = document.getElementById('gm');
let line = null, place = null;
const step = name => { document.body.dataset.step = name; };
/* the harbour before the game: two rows of ten, or three smaller rows of fifteen; past that the newest ones */
function harbour(seats) {
  const many = seats.length > 20, wide = many ? 15 : 10;
  return seats.slice(-45).map((s, i) => ({ id: s.n, n: s.n, name: s.name, at: (i % wide) / wide, row: Math.floor(i / wide), tag: true }));
}
const sea = () => (place = place || world());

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

function door(code) {
  const url = new URL('../', location.href);
  url.hash = '';
  url.search = '?c=' + code;
  const t = document.createElement('template');
  t.innerHTML = qrSvg(url.href, { logo: '../../assets/img/logo-128.webp' });
  return { url, node: h('div', { class: 'gm-door', role: 'img', 'aria-label': 'كود QR للدخول' }, t.content.firstElementChild) };
}

function show({ code, token }) {
  keep.set('screen', { code, token }, 12);
  stayAwake();
  let kind = null, last = null, way = null;
  const draw = async v => {
    last = v;
    if (!kind) { kind = await drawing(v.kind); if (last !== v) return; }
    sea();
    if (v.phase === 'lobby') {
      step('lobby');
      place.fleet(harbour(v.seats), v.seats.length > 20 ? 'harbour-many' : 'harbour');
      way = way || door(v.code);
      scene(root, 'lobby', h('section', { class: 'gm-lobby' },
        way.node,
        h('div', { class: 'gm-lobby__in' },
          h('h1', { class: 'gm-title' }, v.title),
          h('p', { class: 'gm-lobby__how' }, 'صوّر الكود بالموبايل،', h('br'), 'أو افتح ', h('bdi', { dir: 'ltr' }, way.url.host + way.url.pathname.replace(/\/$/, '')), ' واكتب:'),
          digitsRow(v.code),
          h('p', { class: 'gm-lobby__n' }, v.players ? playersText(v.players, v.mode === 'team') + ' دخلوا' : 'مستنيين أول واحد يدخل')
        )));
    }
    else if (v.phase === 'ended' && v.game && v.game.step === 'podium') keep.drop('screen');       // the winners stay on the wall
    else if (v.phase === 'ended') { keep.drop('screen'); step('ended'); place.light(null); scene(root, 'ended', message('خلصت اللعبة', 'شكرًا لكل اللي لعب.')); }
    else {
      step(v.game.step || 'live');
      const d = kind.screen(v, place);
      scene(root, d.key + (v.paused ? '-p' : ''), v.paused ? h('p', { class: 'gm-paused' }, 'وقفة صغيرة…') : null, d.nodes);
      place.light(d.light || null);
    }
  };
  line = connect({ code, token, onState: draw, onLink: link, onGone: () => { link('on'); keep.drop('screen'); if (!last || last.phase !== 'ended') pair('الشاشة دي اتقفلت. هات رقم جديد من الخادم.'); } });
}

runClocks(() => (line ? line.now() : Date.now()));
const m = /^#(\d{6})\.(gd1\.[\w-]{43})$/.exec(location.hash);
if (m) history.replaceState(null, '', location.pathname);
const kept = m ? { code: m[1], token: m[2] } : keep.get('screen');
if (kept) show(kept); else pair();
