/**
 * /games/screen/ — the projector (docs/PHASE10-PLAN.md). It only watches, and the server sends it nothing secret.
 * Opened from the host's console (#code.token, which no server log ever sees), or on another computer with the number
 * the console shows. #preview = the admin's editor, in a frame: it draws what the editor sends, and no session.
 */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { digitsRow, door, link, message, runClocks, scene, playersText } from './ui.js';
import { drawing } from './kinds/index.js';
import { world } from './world.js';
import { onWall } from './stage.js';

const root = document.getElementById('gm');
let line = null, place = null;
const step = name => { document.body.dataset.step = name; };
/* the harbour before the game: two rows of ten, or three smaller rows of fifteen; past that the newest ones */
function harbour(seats) {
  const many = seats.length > 20, wide = many ? 15 : 10;
  return seats.slice(-45).map((s, i) => ({ id: s.n, n: s.n, name: s.name, at: (i % wide) / wide, row: Math.floor(i / wide), tag: true }));
}
const sea = () => (place = place || world({ sharp: copy ? .4 : 1 }));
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

function painter() {
  let kind = null, last = null, way = null;
  return async v => {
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
  if (!copy) { keep.set('screen', { code, token }, 12); stayAwake(); onWall(code); }
  const paint = painter();
  let last = null;
  const draw = v => { last = v; return paint(v); };
  line = connect({ code, token, onState: draw, onLink: link, onGone: () => { link('on'); if (copy) return; forget(); if (!last || last.phase !== 'ended') pair('الشاشة دي اتقفلت. هات رقم جديد من الخادم.'); } });
}

runClocks(() => (line ? line.now() : Date.now()));
if (m && !copy) history.replaceState(null, '', location.pathname);
const kept = m ? { code: m[1], token: m[2] } : keep.get('screen');
if (preview) { const paint = painter(); addEventListener('message', e => { if (e.origin === location.origin && e.source === parent && e.data && e.data.games === 'preview') paint(e.data.view); }); }
else if (kept) show(kept); else pair();
