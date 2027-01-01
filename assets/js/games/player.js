/** /games/ — who plays: the code, the name, then whatever the server shows this phone (docs/PHASE10-PLAN.md). */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { button, link, message, note, runClocks, scene, playersText } from './ui.js';
import { drawing } from './kinds/index.js';

const root = document.getElementById('gm');
const given = new URLSearchParams(location.search).get('c') || '';
let line = null;

const field = (label, attrs) => h('label', { class: 'gm-field' }, h('span', {}, label), h('input', { class: 'gm-input', autocomplete: 'off', ...attrs }));

function form(key, title, text, fields, label, send) {
  const bad = h('p', { class: 'gm-bad', role: 'alert' });
  const go = h('button', { class: 'gm-btn gm-btn--main', type: 'submit' }, label);
  const f = h('form', { class: 'gm-card', novalidate: true }, h('h1', { class: 'gm-h' }, title), text ? h('p', { class: 'gm-p' }, text) : null, fields, bad, go);
  f.addEventListener('submit', async event => {
    event.preventDefault();
    go.disabled = true;
    bad.textContent = '';
    try { await send(new FormData(f)); }
    catch (err) { bad.textContent = err.message; f.querySelector(`[name="${err.field}"]`)?.focus(); }
    go.disabled = false;
  });
  scene(root, key, f);
  if (matchMedia('(pointer: fine)').matches) f.querySelector('input')?.focus();
}

function askCode(say = '') {
  history.replaceState(null, '', location.pathname);
  form('code', 'يلا نلعب', say || 'اكتب الكود اللي على الشاشة.', field('كود اللعبة', { name: 'code', inputmode: 'numeric', maxlength: 9, class: 'gm-input gm-input--code', dir: 'ltr', placeholder: '------' }), 'ادخل', async data => look(data.get('code')));
}

async function look(code) {
  const game = await call('/peek?code=' + encodeURIComponent(code));
  if (!game.open) return scene(root, 'late', message('اللعبة بدأت خلاص', 'استنى الجلسة الجاية، وادخل بالكود الجديد.', button('كود تاني', '', () => askCode())));
  const team = game.mode === 'team';
  const fields = team
    ? [field('اسم الفريق', { name: 'name', maxlength: 24 }), h('label', { class: 'gm-field' }, h('span', {}, 'مين في الفريق؟'), h('textarea', { class: 'gm-input', name: 'members', rows: 4, placeholder: 'كل اسم في سطر' }))]
    : field('اسمك', { name: 'name', maxlength: 24, autocomplete: 'given-name' });
  form('name', game.title, team ? 'موبايل واحد للفريق كله، واسم الفريق هو اللي هيظهر.' : 'الاسم ده هيظهر على الشاشة.', fields, 'دخّلني', async data => {
    const got = await call('/join', { code: game.code, name: data.get('name'), members: String(data.get('members') || '').split(/[\n،,]/) });
    keep.set('seat', { code: got.code, token: got.token }, 12);
    play(got);
  });
}

function play({ code, token }) {
  stayAwake();
  let kind = null, last = null;
  const draw = async v => {
    last = v;
    if (v.phase === 'live' && !kind) { kind = await drawing(v.kind); if (last !== v) return; }
    if (v.phase === 'lobby') {
      scene(root, 'lobby', h('section', { class: 'gm-card gm-card--say' }, h('p', { class: 'gm-p' }, v.title), h('h1', { class: 'gm-h gm-h--name' }, v.me.name),
        v.me.members.length ? h('p', { class: 'gm-p' }, v.me.members.join('، ')) : null,
        h('p', { class: 'gm-wait' }, h('i'), h('i'), h('i')), h('p', { class: 'gm-p' }, `إنت جوه. في الجلسة ${playersText(v.players, v.mode === 'team')}، ومستنيين البداية.`)));
    }
    else if (v.phase === 'ended') {
      keep.drop('seat');
      scene(root, 'ended', message('خلصت اللعبة', 'شكرًا إنك لعبت معانا. بص على الشاشة للنتيجة.', button('العب تاني', 'main', () => { line.close(); askCode(); })));
    }
    else {
      const d = kind.player(v, a => line.act(a));
      scene(root, d.key + (v.paused ? '-p' : ''), v.paused ? h('p', { class: 'gm-paused' }, 'وقفة صغيرة…') : null, d.nodes);
    }
  };
  line = connect({ code, token, onState: draw, onLink: link, onGone: why => {
    link('on');
    if (why === 'elsewhere') return scene(root, 'else', message('اللعبة اتفتحت في صفحة تانية', 'كل لاعب له صفحة واحدة. تقدر ترجّعها هنا.', button('كمّل من هنا', 'main', () => play({ code, token }))));
    if (last && last.phase === 'ended') return;
    keep.drop('seat');
    askCode('خرجت من الجلسة دي. لو لسه عايز تلعب، اكتب الكود تاني.');
  } });
}

runClocks(() => (line ? line.now() : Date.now()));
(async () => {
  const seat = keep.get('seat');
  if (seat && (!given || given === seat.code)) return play(seat);
  if (!given) return askCode();
  try { await look(given); } catch (err) { askCode(err.message); }
})().catch(err => note(err.message, true));
