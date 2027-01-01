/** /games/host/ — the console of who runs a game (docs/PHASE10-PLAN.md): sign in, choose, preview, open, run. */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { questionsText, button, digitsRow, link, message, note, runClocks, scene, playersText } from './ui.js';
import { drawing } from './kinds/index.js';

const root = document.getElementById('gm');
let me = keep.get('host'), line = null;
const api = (path, body) => call('/host' + path, body, me && me.token).catch(err => {
  if (err.code === 'session' && me) { me = null; keep.drop('host'); signin('الدخول انتهى. ادخل تاني.'); }
  throw err;
});

function signin(say = '') {
  if (line) { line.close(); line = null; }
  const bad = h('p', { class: 'gm-bad', role: 'alert' }, say);
  const f = h('form', { class: 'gm-card', novalidate: true }, h('h1', { class: 'gm-h' }, 'إدارة الألعاب'), h('p', { class: 'gm-p' }, 'الحساب ده بيعمله الأدمن. لو مش معاك، اطلبه منه.'),
    h('label', { class: 'gm-field' }, h('span', {}, 'اسم المستخدم'), h('input', { class: 'gm-input', name: 'username', dir: 'ltr', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' })),
    h('label', { class: 'gm-field' }, h('span', {}, 'الباسورد'), h('input', { class: 'gm-input', name: 'password', type: 'password', dir: 'ltr', autocomplete: 'current-password' })),
    bad, h('button', { class: 'gm-btn gm-btn--main', type: 'submit' }, 'ادخل'));
  f.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(f);
    bad.textContent = '';
    try {
      const got = await call('/host/signin', { username: data.get('username'), password: data.get('password') });
      me = { token: got.token };
      keep.set('host', me, 24);
      await library();
    } catch (err) { bad.textContent = err.message; }
  });
  scene(root, 'signin', f);
}

async function library() {
  if (line) { line.close(); line = null; }
  const L = await api('/library');
  scene(root, 'library',
    h('header', { class: 'gm-head' }, h('h1', { class: 'gm-h' }, 'أهلًا ' + L.host.name), button('اخرج', 'quiet', async () => { await api('/signout', {}).catch(() => {}); me = null; keep.drop('host'); signin(); })),
    L.sessions.length ? h('section', { class: 'gm-block' }, h('h2', { class: 'gm-h2' }, 'جلسات مفتوحة'), h('ul', { class: 'gm-list' }, L.sessions.map(s => h('li', { class: 'gm-item' }, h('div', {}, h('b', {}, s.title), h('small', {}, 'كود ', h('bdi', { dir: 'ltr' }, s.code))), button('ارجعلها', 'main', () => run(s.id)))))) : null,
    h('section', { class: 'gm-block' }, h('h2', { class: 'gm-h2' }, 'الألعاب الجاهزة'),
      L.games.length ? h('ul', { class: 'gm-list' }, L.games.map(g => h('li', { class: 'gm-item' }, h('div', {}, h('b', {}, g.title), h('small', {}, g.kindLabel + (g.facts.rounds ? ' · ' + questionsText(g.facts.rounds) : ''))), button('افتح', '', () => setup(g)))))
        : h('p', { class: 'gm-p' }, 'لسه مفيش ألعاب منشورة لحسابك. الأدمن بينشرها من «الألعاب».')));
}

async function setup(g) {
  const { game } = await api('/games/' + g.id);
  const set = { mode: 'solo', phone: 'signs' };
  const pick = (name, key, label, text) => h('label', { class: 'gm-mode' }, h('input', { type: 'radio', name, value: key, checked: key === set[name], onchange: () => { set[name] = key; } }), h('span', {}, h('b', {}, label), h('small', {}, text)));
  scene(root, 'setup',
    h('header', { class: 'gm-head' }, h('h1', { class: 'gm-h' }, game.title), button('رجوع', 'quiet', library)),
    g.teams ? h('fieldset', { class: 'gm-modes' }, h('legend', { class: 'gm-h2' }, 'هنلعب إزاي؟'), pick('mode', 'solo', 'فردي', 'كل واحد بموبايله'), pick('mode', 'team', 'فرق', 'موبايل واحد لكل فريق')) : null,
    g.phones ? h('fieldset', { class: 'gm-modes' }, h('legend', { class: 'gm-h2' }, 'يظهر إيه على الموبايلات؟'), pick('phone', 'signs', 'الأشكال بس', 'السؤال والإجابات على الشاشة الكبيرة'), pick('phone', 'full', 'السؤال والإجابات كمان', 'لو الشاشة بعيدة أو مفيش شاشة')) : null,
    h('div', { class: 'gm-acts' }, button('افتح الجلسة', 'main', async () => { const { session } = await api('/sessions', { gameId: g.id, ...set }); await run(session.id); })),
    h('details', { class: 'gm-block' }, h('summary', { class: 'gm-h2' }, 'بص على المحتوى (فيه الإجابات)'),
      h('ol', { class: 'gm-preview' }, (game.content.rounds || []).map(r => h('li', {}, h('b', {}, r.text), h('ul', {}, r.choices.map((c, i) => h('li', { class: i === r.right ? 'is-right' : '' }, c, i === r.right ? ' ✓' : ''))))))));
}

async function run(id) {
  const { token, code } = await api(`/sessions/${id}/ticket`, { role: 'host' });
  stayAwake();
  let kind = null, last = null, pin = null, sure = 0;
  const act = a => line.act(a);

  const screens = () => h('section', { class: 'gm-block' }, h('h2', { class: 'gm-h2' }, 'شاشة العرض'),
    h('div', { class: 'gm-acts' },
      button('افتحها على الجهاز ده', '', async () => {
        const tab = open('', '_blank');        // opened on the press itself, or the browser blocks it
        try {
          const t = await api(`/sessions/${id}/ticket`, { role: 'display' });
          const to = new URL('../screen/', location.href).href + '#' + t.code + '.' + t.token;
          if (tab) { tab.opener = null; tab.location.replace(to); } else location.href = to;
        } catch (err) { tab?.close(); throw err; }
      }),
      button('على جهاز تاني', '', async () => { pin = (await api(`/sessions/${id}/pin`, {})).pin; draw(last); })),
    pin ? h('p', { class: 'gm-p' }, 'افتح هناك ', h('bdi', { dir: 'ltr' }, new URL('../screen', location.href).href.replace(/^https?:\/\//, '')), '، واكتب كود اللعبة ورقم الشاشة ده. بيتستعمل مرة واحدة، في خلال ١٠ دقايق.') : null,
    pin ? h('bdi', { class: 'gm-pin', dir: 'ltr' }, pin) : null);

  const people = v => h('section', { class: 'gm-block' }, h('h2', { class: 'gm-h2' }, v.players ? playersText(v.players, v.mode === 'team') : 'لسه محدش دخل'),
    h('ul', { class: 'gm-people' }, v.seats.map(s => h('li', { class: s.online ? 'is-on' : '' }, h('span', {}, h('b', {}, s.name), h('small', {}, s.online ? (s.members.join('، ') || 'معانا') : 'النت قاطع عنده')),
      button('خرّجه', 'quiet', async b => {
        if (b.dataset.sure) return act({ type: 'remove', seat: s.id });
        b.dataset.sure = '1'; b.textContent = 'متأكد؟';
      }, { 'aria-label': 'خرّج ' + s.name })))));

  const controls = v => h('div', { class: 'gm-acts gm-acts--foot' },
    v.phase === 'live' ? button(v.paused ? 'كمّل' : 'وقفة', '', () => act({ type: v.paused ? 'resume' : 'pause' })) : null,
    v.phase === 'live' && v.timer ? button('زوّد ١٥ ثانية', '', () => act({ type: 'extend', seconds: 15 })) : null,
    button(Date.now() - sure < 5000 ? 'متأكد؟ اقفلها' : 'اقفل الجلسة', 'danger', async () => { if (Date.now() - sure < 5000) return act({ type: 'end' }); sure = Date.now(); draw(last); }));

  const draw = async v => {
    last = v;
    if (v.phase === 'live' && !kind) { kind = await drawing(v.kind); if (last !== v) return; }
    const top = h('header', { class: 'gm-head' }, h('div', {}, h('h1', { class: 'gm-h' }, v.title), h('p', { class: 'gm-p' }, 'كود ', h('bdi', { dir: 'ltr' }, v.code))), button('كل الألعاب', 'quiet', library));
    if (v.phase === 'ended') return scene(root, 'ended', message('الجلسة خلصت', 'النتيجة محفوظة عند الأدمن.', button('ارجع للألعاب', 'main', library)));
    if (v.phase === 'lobby') return scene(root, 'lobby', top, digitsRow(v.code), h('div', { class: 'gm-acts' }, button('ابدأ اللعبة', 'main', () => act({ type: 'start' }))), screens(), people(v), controls(v));
    const d = kind.host(v, act);
    scene(root, d.key, top, v.paused ? h('p', { class: 'gm-paused' }, 'اللعبة واقفة') : null, d.nodes, controls(v), people(v), screens());
  };
  line = connect({ code, token, onState: draw, onLink: link, onGone: () => { link('on'); if (last && last.phase === 'ended') return; library().catch(err => note(err.message, true)); } });
}

runClocks(() => (line ? line.now() : Date.now()));
if (me) library().catch(err => { if (me) scene(root, 'bad', message('مش قادرين نوصل', err.message, button('جرّب تاني', 'main', () => location.reload()))); }); else signin();
