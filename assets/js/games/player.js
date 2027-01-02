/**
 * /games/ — who plays: the code, the name, then whatever the server shows this phone (docs/PHASE10-PLAN.md).
 * #preview = the admin's editor, in a frame: a player's phone as the editor describes it, and no session.
 */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { ar, button, link, message, note, runClocks, scene, playersText } from './ui.js';
import { goSignIn, readSession } from '../account/link.js';
import { drawing } from './kinds/index.js';
import { markArt, shipArt, words, world } from './world.js';

const root = document.getElementById('gm');
const given = new URLSearchParams(location.search).get('c') || '';
let line = null, servant = false;       // servant: this signed-in account may run a game too
const before = keep.get('seat');
const place = world({ horizon: .3, fleet: false, look: given && given !== before?.code ? null : before?.look, frame: before?.frame });      // (the code's own look comes with its name)
const step = name => { document.body.dataset.step = name; };

const field = (label, attrs) => h('label', { class: 'gm-field' }, h('span', {}, label), h('input', { class: 'gm-input', autocomplete: 'off', ...attrs }));

function form(key, title, text, fields, label, send, more = null) {
  const bad = h('p', { class: 'gm-bad', role: 'alert' });
  const go = h('button', { class: 'gm-btn gm-btn--main', type: 'submit' }, label);
  step('door');
  const f = h('form', { class: 'gm-card gm-card--door', novalidate: true }, h('h1', { class: 'gm-h' }, title), text ? h('p', { class: 'gm-p' }, text) : null, fields, bad, go, more);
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
  place.look();
  history.replaceState(null, '', location.pathname);
  form('code', 'يلا نلعب', say || 'اكتب الكود اللي على الشاشة.', field('كود اللعبة', { name: 'code', inputmode: 'numeric', maxlength: 9, class: 'gm-input gm-input--code', dir: 'ltr', placeholder: '------' }), 'ادخل', async data => look(data.get('code')),
    servant ? button('رجوع', 'quiet', choose) : readSession(localStorage, sessionStorage) ? null : button('خادم؟ ادخل بحسابك', 'quiet', () => goSignIn(new URL('../', location.href))));
}

/* a servant: play with a code like everyone, or run a game */
function choose() {
  step('door');
  const way = (img, title, text, attrs) => h(attrs.href ? 'a' : 'button', { class: 'gm-way', ...attrs }, h('img', { src: img, alt: '' }), h('b', {}, title), h('small', {}, text));
  const play = way(shipArt(2), 'ادخل بالكود', 'العب زي المخدومين', { type: 'button' });
  play.addEventListener('click', () => askCode());
  scene(root, 'choose', h('section', { class: 'gm-card gm-card--door gm-ways' }, h('h1', { class: 'gm-h' }, 'هتعمل إيه النهارده؟'), play, way(markArt(), 'إدارة لعبة', 'اختار لعبة وابدأها', { href: 'host/' })));
}

/* this phone's account, if it is signed in: { servant, name }. Asked once; the game never needs it */
let asked = null;
const account = () => asked ||= (me => (me ? call('/host/me', undefined, me.token).then(r => ({ ...r, token: me.token }), () => null) : Promise.resolve(null)))(readSession(localStorage, sessionStorage));

async function look(code) {
  const [game, me] = await Promise.all([call('/peek?code=' + encodeURIComponent(code)), account()]);
  place.look(game.look, game.frame);
  const team = game.mode === 'team', again = () => look(game.code);
  const signIn = words => button(words, 'quiet', () => { history.replaceState(null, '', '?c=' + game.code); goSignIn(new URL('../', location.href)); });
  // a member whose team plays from another phone: one press, nothing to write; also after the game has begun
  const mates = team && game.teams ? h('div', { class: 'gm-with' },
    h('h2', { class: 'gm-h2' }, game.teams.length ? 'فريقك دخل قبلك؟' : 'مستني فريقك؟'),
    !me ? [h('p', { class: 'gm-p' }, 'سجّل نفسك معاه، عشان الخدام يعرفوا إنك كنت فيه.'), signIn('ادخل بحسابك')]
      : [h('p', { class: 'gm-p' }, game.teams.length ? 'دوس على اسمه وخلاص، من غير كتابة.' : 'أول ما حد منكم يدخّل الفريق، اسمه هيظهر هنا.'),
        h('div', { class: 'gm-acts' }, game.teams.map(t => button(t.name, '', () => beWith(game, t, me))), button('حدّث الفرق', 'quiet', again))]) : null;
  if (!game.open && mates) return scene(root, 'late', h('section', { class: 'gm-card gm-card--door' }, h('h1', { class: 'gm-h' }, game.title), mates));
  if (!game.open) return scene(root, 'late', message('اللعبة بدأت خلاص', 'استنى الجلسة الجاية، وادخل بالكود الجديد.', button('كود تاني', '', () => askCode())));
  const fields = team
    ? [mates, h('h2', { class: 'gm-h2' }, 'أو دخّل فريق جديد'), field('اسم الفريق', { name: 'name', maxlength: 24 }), h('p', { class: 'gm-p' }, 'واحد بس يعملها، والفريق كله يلعب من موبايله.')]
    : [field('اسمك', { name: 'name', maxlength: 24, autocomplete: 'given-name', value: me ? me.name.split(/\s+/).slice(0, 2).join(' ').slice(0, 24) : '' })];
  // whose points they may become is the admin's to say: here the account only says who is playing
  if (me) fields.push(h('label', { class: 'gm-mine' }, h('input', { type: 'checkbox', name: 'mine', value: '1', checked: true }), h('span', {}, 'سجّل إني لعبت بحسابي ', h('b', {}, me.name))));
  const more = team || me ? null : signIn('عندك حساب؟ ادخل بيه عشان الخدام يعرفوا إنك لعبت');
  form('name', game.title, team ? null : 'الاسم ده هيظهر على الشاشة.', fields, 'دخّلني', async data => {
    const mine = !!(me && data.get('mine'));
    const got = await call('/join', { code: game.code, name: data.get('name'), ...(mine ? { mine } : {}) }, mine ? me.token : undefined);
    keep.set('seat', { code: got.code, token: got.token, look: game.look, frame: game.frame }, 12);
    play(got);
  }, more);
}

async function beWith(game, t, me) {
  try { await call('/with', { code: game.code, team: t.id }, me.token); } catch (err) { return note(err.message, true); }
  scene(root, 'with', message('اتسجلت مع ' + t.name, 'العبوا سوا من موبايل الفريق، وبص على الشاشة الكبيرة.', button('ده مش فريقي', 'quiet', () => look(game.code).catch(err => note(err.message, true)))));
}

function play({ code, token }) {
  stayAwake();
  let kind = null, last = null;
  const draw = async v => {
    last = v;
    place.look(v.look, v.frame);
    if (v.phase === 'live' && !kind) { kind = await drawing(v.kind); if (last !== v) return; }
    if (v.phase === 'lobby') {
      step('lobby');
      scene(root, 'lobby', h('section', { class: 'qz-me' }, h('p', { class: 'qz-me__at' }, v.title), h('h1', { class: 'qz-title' }, words().ready), h('div', { class: 'qz-mine' }, h('img', { class: 'qz-ship', src: shipArt(v.me.n), alt: '', width: 420, height: 420 }), h('b', {}, v.me.name)),
        v.me.members.length ? h('p', { class: 'gm-p' }, v.me.members.join('، ')) : null,
        h('p', { class: 'qz-me__say' }, `إنت جوه. في الجلسة ${playersText(v.players, v.mode === 'team')}، ومستنيين البداية.`),
        v.mode === 'team' ? h('p', { class: 'gm-mates' }, h('b', {}, v.me.with ? `اتسجل معاك ${ar(v.me.with)}` : 'باقي الفريق؟'), ' كل واحد يصوّر نفس الكود من موبايله ويدوس على اسم الفريق.') : null));
    }
    else if (v.phase === 'ended') {
      keep.drop('seat');
      step('ended');
      scene(root, 'ended', message('خلصت اللعبة', 'شكرًا إنك لعبت معانا. بص على الشاشة للنتيجة.', button('العب تاني', 'main', () => { line.close(); askCode(); })));
    }
    else {
      step(v.game.step || 'live');
      const d = kind.player(v, a => line.act(a), place);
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

const preview = location.hash === '#preview' && parent !== window;
runClocks(() => (line ? line.now() : Date.now()));
if (preview) addEventListener('message', async e => {
  if (e.origin !== location.origin || e.source !== parent || e.data?.games !== 'preview') return;
  const v = e.data.view, kind = await drawing(v.kind);
  place.look(v.look, v.frame);
  step(v.game.step);
  scene(root, 'preview', kind.player(v, () => {}, place).nodes);
});
else (async () => {
  const seat = keep.get('seat');
  if (seat && (!given || given === seat.code)) return play(seat);
  if (!given) {
    servant = !!(await account())?.servant;
    return servant ? choose() : askCode();
  }
  try { await look(given); } catch (err) { askCode(err.message); }
})().catch(err => note(err.message, true));
