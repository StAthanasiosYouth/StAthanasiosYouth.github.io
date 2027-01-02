/** /games/host/ — the console of who runs a game (docs/PHASE10-PLAN.md): sign in, choose, preview, open, run. */
import { h } from '../dom.js';
import { call, connect, keep, stayAwake } from './net.js';
import { ar, questionsText, button, digitsRow, door, link, message, note, runClocks, scene } from './ui.js';
import { goSignIn, readSession } from '../account/link.js';
import { drawing } from './kinds/index.js';
import { keyed, onKeys, onScreens, openOn, screens, screensNow, talk } from './stage.js';
import { artOf, frameArt, markArt, shipArt, signArt, tileArt, world } from './world.js';
import { FRAMES, LOOKS, frameOf } from './looks.js';

const root = document.getElementById('gm');
const behind = world({ tower: false, fleet: false, moving: false, horizon: .16 });
// the sign-in: one the admin made for the games, or the servant's own account on the site
const mine = () => { const s = readSession(localStorage, sessionStorage); return s && { token: s.token, account: true }; };
let me = keep.get('host') || mine(), line = null;
const api = (path, body) => call('/host' + path, body, me && me.token).catch(err => {
  if (me && (err.code === 'session' || (me.account && err.code === 'denied' && path === '/library'))) { me = null; keep.drop('host'); signin(err.code === 'denied' ? err.message : 'الدخول انتهى. ادخل تاني.'); }
  throw err;
});

let leave = () => {};       // ends what the open session keeps running on this page

function signin(say = '') {
  leave();
  const bad = h('p', { class: 'gm-bad', role: 'alert' }, say);
  const f = h('form', { class: 'gm-card gm-card--door', novalidate: true }, h('h1', { class: 'gm-h' }, 'إدارة الألعاب'), button('ادخل بحسابك في الموقع', 'main', () => goSignIn(new URL('../../', location.href))), h('p', { class: 'gm-p' }, 'لو حسابك حساب خادم، هتدخل على طول. أو بحساب الألعاب اللي عمله لك الأدمن:'),
    h('label', { class: 'gm-field' }, h('span', {}, 'اسم المستخدم'), h('input', { class: 'gm-input', name: 'username', dir: 'ltr', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' })),
    h('label', { class: 'gm-field' }, h('span', {}, 'الباسورد'), h('input', { class: 'gm-input', name: 'password', type: 'password', dir: 'ltr', autocomplete: 'current-password' })),
    bad, h('button', { class: 'gm-btn', type: 'submit' }, 'ادخل'));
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
  leave();
  const L = await api('/library');
  behind.look();
  scene(root, 'library',
    h('header', { class: 'gm-head' }, h('h1', { class: 'gm-h' }, 'أهلًا ' + L.host.name), me.account ? button('رجوع', 'quiet', () => { location.href = '../'; }) : button('اخرج', 'quiet', async () => { await api('/signout', {}).catch(() => {}); me = null; keep.drop('host'); signin(); })),
    L.sessions.length ? h('section', { class: 'hc-box' }, h('h2', { class: 'gm-h2' }, 'جلسات مفتوحة'), h('ul', { class: 'gm-list' }, L.sessions.map(s => h('li', { class: 'gm-item' }, h('div', {}, h('b', {}, s.title), h('small', {}, 'كود ', h('bdi', { dir: 'ltr' }, s.code))), button('ارجعلها', 'main', () => run(s.id)))))) : null,
    h('section', {}, h('h2', { class: 'gm-h2' }, 'الألعاب الجاهزة'),
      L.games.length ? h('ul', { class: 'hc-games' }, L.games.map(g => h('li', { class: 'hc-game' }, g.look ? h('img', { src: artOf(g.look, 'thumb'), alt: '', width: 640, height: 360 }) : null, h('div', {}, h('b', {}, g.title), h('small', {}, g.kindLabel + (g.facts.rounds ? ' · ' + questionsText(g.facts.rounds) : ''))), button('افتح', 'main', () => setup(g)))))
        : h('p', { class: 'gm-p' }, 'لسه مفيش ألعاب منشورة لحسابك. الأدمن بينشرها من «الألعاب».')));
}

async function setup(g) {
  const { game } = await api('/games/' + g.id);
  const set = { mode: 'solo', phone: 'signs', look: g.look, frame: g.frame };
  const pad = (cls, kids) => () => h('i', { class: 'hc-phone ' + cls, 'aria-hidden': 'true' }, kids());
  const phoneArt = {
    phonesigns: pad('', () => [0, 1, 2, 3].map(i => h('img', { src: signArt(i), alt: '' }))),
    phonefull: pad('is-full', () => [h('u'), ...[0, 1, 2, 3].map(i => h('img', { src: tileArt(i), alt: '' }))])
  };
  const pick = (name, key, label, text) => h('label', { class: 'gm-mode' }, phoneArt[name + key] ? phoneArt[name + key]() : null, h('input', { type: 'radio', name, value: key, checked: key === set[name], onchange: () => { set[name] = key; } }), h('span', {}, h('b', {}, label), h('small', {}, text)));
  // the two looks: what is behind, and what the words stand in (the first one's own, until another is chosen)
  const shown = () => frameOf(set.frame, set.look);
  const looks = (name, title, list, now, art, take) => h('fieldset', { class: 'gm-modes hc-looks' }, h('legend', { class: 'gm-h2' }, title), Object.entries(list).map(([id, k]) => h('label', { class: 'hc-look' },
    h('input', { type: 'radio', name, value: id, checked: id === now, onchange: () => { take(id); root.querySelector(`[name=frame][value=${shown()}]`).checked = true; behind.look(set.look, set.frame); } }),
    h('img', { src: art(id), alt: '', width: 640, height: 360, loading: 'lazy' }), h('span', {}, h('b', {}, k.name), k.line ? h('small', {}, k.line) : null))));
  scene(root, 'setup',
    h('header', { class: 'gm-head' }, h('h1', { class: 'gm-h' }, game.title), button('رجوع', 'quiet', library)),
    ...(g.look ? [looks('look', 'خلفية اللعبة', LOOKS, set.look, id => artOf(id, 'thumb'), id => { set.look = id; }), looks('frame', 'شكل السؤال والاختيارات', FRAMES, shown(), id => frameArt(id, 'thumb'), id => { set.frame = id; })] : []),
    g.teams ? h('fieldset', { class: 'gm-modes' }, h('legend', { class: 'gm-h2' }, 'هنلعب إزاي؟'), pick('mode', 'solo', 'فردي', 'كل واحد بموبايله'), pick('mode', 'team', 'فرق', 'موبايل واحد لكل فريق')) : null,
    g.phones ? h('fieldset', { class: 'gm-modes' }, h('legend', { class: 'gm-h2' }, 'يظهر إيه على الموبايلات؟'), pick('phone', 'signs', 'الأشكال بس', 'السؤال والإجابات على الشاشة الكبيرة'), pick('phone', 'full', 'السؤال والإجابات كمان', 'لو الشاشة بعيدة أو مفيش شاشة')) : null,
    h('div', { class: 'gm-acts' }, button('افتح الجلسة', 'main', async () => { const { session } = await api('/sessions', { gameId: g.id, ...set }); await run(session.id); })),
    h('details', { class: 'gm-block' }, h('summary', { class: 'gm-h2' }, 'بص على المحتوى (فيه الإجابات)'),
      h('ol', { class: 'gm-preview' }, (game.content.rounds || []).map(r => h('li', {}, h('b', {}, r.text || 'سؤال بصورة'), h('ul', {}, r.choices.map((c, i) => h('li', { class: i === r.right ? 'is-right' : '' }, c, i === r.right ? ' ✓' : ''))))))));
}

/**
 * The open session: a presenter's view, the same for every game. A live copy of the projector,
 * beside it what only the host may see, and the one next step always at the bottom.
 */
async function run(id) {
  leave();
  const { token, code } = await api(`/sessions/${id}/ticket`, { role: 'host' });
  const ticket = async name => {             // one for the copy and one for the projector's window, kept: each new one pushes the oldest out
    const kept = keep.get(name + id);
    if (kept) return kept.token;
    const t = await api(`/sessions/${id}/ticket`, { role: 'display' });
    keep.set(name + id, { token: t.token }, 12);
    return t.token;
  };
  const wallAt = async () => new URL('../screen/', location.href).href + '#' + code + '.' + await ticket('wall-');
  const copyAt = new URL('../screen/', location.href).href + '#' + code + '.' + await ticket('copy-') + '.copy';
  stayAwake();
  let kind = null, last = null, pin = null, sure = 0, now = {}, wall = null, other = window.opener;
  const act = a => line.act(a), out = {};
  const tell = err => note(err.message || 'حصلت مشكلة. جرّب تاني.', true);

  /* ----- the projector's window on this computer ----- */
  const bar = () => stage.say({ t: 'bar', main: now.main ? now.main.label : '', live: last && last.phase === 'live', paused: !!(last && last.paused) });
  const stage = talk(code, m => {
    if (m.t === 'hello') stage.say({ t: 'who' });
    else if (m.t === 'here') { const was = wall; wall = m; fit(); bar(); if (!was || was.full !== m.full || was.heard !== m.heard) where(); }
    else if (m.t === 'bye') { wall = null; fit(); where(); }
    else if (m.t === 'press') { if (m.what === 'key') byKey(m.code); else if (m.what === 'main') now.main?.go()?.catch?.(tell); else if (m.what === 'pause') act({ type: 'pause' }).catch(tell); else window.focus(); }
  });
  const heard = e => { if (e.origin === location.origin && e.data === 'games-wall') other = e.source; };
  const lend = () => { if (wall && !wall.full && other && !other.closed) try { other.postMessage('games-full', { targetOrigin: location.origin, delegate: 'fullscreen' }); } catch { /* it fills on its own click */ } };
  addEventListener('message', heard);
  addEventListener('click', lend);

  async function project(front) {
    const s = screensNow() === 2 ? await screens() : null, url = await wallAt();
    if (front && front !== true) return opened(openOn(url, front));
    if (!front) return opened(openOn(url, s ? s.others[0] : screensNow() === 1 ? { availLeft: 0, availTop: 0, availWidth: screen.availWidth, availHeight: screen.availHeight } : null));
    // the projector here, the console there: this page becomes the projector
    if (!opened(openOn(new URL('#s=' + id, location.href).href, s ? s.others[0] : null))) return;
    leave();
    location.replace(url);
  }
  const opened = w => { if (w) other = w; else note('المتصفح محتاج إذنك. دوس عليها مرة كمان.'); return !!w; };
  async function swap() {
    const url = await wallAt();
    stage.say({ t: 'swap', id });
    leave();
    location.replace(url);
  }

  /* ----- the parts of the page; they stay, only what is in them changes ----- */
  const part = (tag, cls, attrs = {}) => h(tag, { class: cls, ...attrs });
  const steps = part('ol', 'hc-steps'), notes = part('section', 'hc-box hc-notes'), place = part('section', 'hc-box'), people = part('section', 'hc-box hc-people'), foot = part('div', 'hc-foot'), nav = part('nav', 'hc-bar', { 'aria-label': 'التحكم في اللعبة' }), codeTag = part('button', 'hc-code', { type: 'button', onclick: () => flip() });
  const flip = () => act({ type: 'qr', on: !last?.qr }).catch(tell);
  const frame = h('iframe', { title: 'اللي معروض على الشاشة دلوقتي', tabindex: '-1' }), peek = h('div', { class: 'hc-peek' }, frame);
  // a press on the code in the copy is a press on the projector's: larger, and small again
  const onCode = e => { const r = peek.getBoundingClientRect(), k = peek.clientWidth / (wall ? wall.w : 1600); return !!frame.contentDocument?.elementFromPoint((e.clientX - r.left) / k, (e.clientY - r.top) / k)?.closest('.gm-door, .gm-big'); };
  peek.addEventListener('click', e => { if (onCode(e)) flip(); });
  peek.addEventListener('mousemove', e => peek.classList.toggle('is-code', onCode(e)));
  let shell = null;
  const alone = () => kind.wall === false, way = part('section', 'hc-box hc-way');       // a game without a projector: the way in is here
  const fit = () => { const w = wall ? wall.w : 1600, t = wall ? wall.h : 900; peek.style.setProperty('--w', w); peek.style.setProperty('--h', t); peek.style.setProperty('--k', peek.clientWidth / w); };
  const size = new ResizeObserver(fit);
  size.observe(peek);

  /* where it is shown */
  const sound = () => act({ type: 'sound', on: last?.sound === false }).catch(tell);
  const where = () => {
    const n = screensNow(), on = last?.sound !== false;
    const elsewhere = button('على جهاز تاني', 'quiet', async () => { pin = (await api(`/sessions/${id}/pin`, {})).pin; where(); });
    place.replaceChildren(h('h2', { class: 'gm-h2' }, 'شاشة المخدومين'), ...(wall ? [
      h('p', { class: 'hc-live' }, wall.full ? 'شغالة ومالية الشاشة' : 'مفتوحة. هتملى الشاشة مع أول دوسة ليك هنا'),
      h('div', { class: 'gm-acts' }, n === 1 ? null : button('بدّل الشاشتين', '', swap), button('اقفلها', 'quiet', () => stage.say({ t: 'close' })))]
      : n === 2 ? [h('p', { class: 'gm-p' }, 'متوصل بالجهاز أكتر من شاشة. تعرض على أنهي واحدة؟'),
        h('div', { class: 'hc-screens' }, button('الشاشة التانية', 'main', () => project()), button('الشاشة اللي قدامي', '', () => project(true))), elsewhere]
      : n === 1 ? [h('p', { class: 'gm-p' }, 'متوصل شاشة واحدة بس. العرض هيملاها، وتكمّل بالمسطرة أو الريموت، ولو حرّكت الماوس الزراير تظهر.'),
        h('div', { class: 'gm-acts' }, button('اعرض', 'main', () => project()), elsewhere)]
      : [h('p', { class: 'gm-p' }, 'افتحها واسحبها للشاشة التانية.'), h('div', { class: 'gm-acts' }, button('افتح شاشة العرض', 'main', () => project()), elsewhere)]),
    ...(pin && !wall ? [h('p', { class: 'gm-p' }, 'على الجهاز التاني افتح ', h('bdi', { dir: 'ltr' }, new URL('../screen', location.href).href.replace(/^https?:\/\//, '')), '، واكتب كود اللعبة ورقم الشاشة ده. بيتستعمل مرة واحدة، في خلال ١٠ دقايق.'), h('bdi', { class: 'gm-pin', dir: 'ltr' }, pin)] : []),
    h('div', { class: 'hc-sound' }, h('p', { class: 'gm-p' }, !on ? 'الصوت مقفول' : wall && !wall.heard ? 'الصوت مستني دوسة واحدة على شاشة العرض' : 'الصوت بيطلع من شاشة العرض'), button(on ? 'اقفل الصوت' : 'شغّل الصوت', '', sound, keyed('M', 'KeyM'))));
  };

  /* everyone in the room, in the order of their places once there are any */
  const list = (v, side = {}) => {
    const of = s => side[s.id] || {}, all = [...v.seats].sort((a, b) => (of(a).place || 0) - (of(b).place || 0) || a.n - b.n);
    people.replaceChildren(h('h2', { class: 'gm-h2' }, v.players ? (v.mode === 'team' ? 'الفرق: ' : 'اللاعبين: ') + ar(v.players) : 'لسه محدش دخل'),
      h('ul', {}, all.map(s => { const k = of(s); return h('li', { class: (s.online ? 'is-on' : 'is-away') + (k.done ? ' is-done' : '') },
        k.place ? h('span', { class: 'hc-place' }, ar(k.place)) : null,
        h('img', { src: shipArt(s.n), alt: '', width: 40, height: 40 }),
        h('span', { class: 'hc-name' }, h('b', {}, s.name), !s.online ? h('small', {}, 'النت قاطع عنده') : k.done ? h('small', { class: 'is-ok' }, 'جاوب') : s.with ? h('small', {}, 'معاه ' + ar(s.with) + ' بحسابهم') : s.members.length ? h('small', {}, s.members.join('، ')) : null, k.tag ? h('small', { class: 'hc-tag' }, k.tag) : null),
        k.score ? h('span', { class: 'hc-score' }, h('b', {}, k.score), k.gain ? h('small', {}, k.gain) : null) : null,
        button(Date.now() - (out[s.id] || 0) < 5000 ? 'متأكد؟' : 'خرّجه', 'quiet', async b => {
          if (Date.now() - (out[s.id] || 0) < 5000) return act({ type: 'remove', seat: s.id });
          out[s.id] = Date.now(); b.textContent = 'متأكد؟';
        }, { 'aria-label': 'خرّج ' + s.name })); })));
  };
  const closing = () => foot.replaceChildren(button(Date.now() - sure < 5000 ? 'متأكد؟ اقفلها' : 'اقفل الجلسة', 'danger', async () => { if (Date.now() - sure < 5000) return act({ type: 'end' }); sure = Date.now(); closing(); }));

  /* the keys: the space bar is the quick way on, Enter and a presenter's remote are the big button */
  let fresh = 0;
  const mainKeys = (d, v) => (d.main.sure && !v.paused ? {} : !v.paused && (d.more || []).some(b => b.dataset.codes === 'Space') ? keyed('Enter', 'Enter', 'PageDown') : keyed('مسطرة', 'Space', 'Enter', 'PageDown', ...(v.paused ? ['KeyP'] : [])));
  const byKey = code => {
    if (code === 'KeyM') return sound();
    if (code === 'KeyQ') { if (!alone()) flip(); return; }
    if (Date.now() - fresh < 700) return;      // the voting closed by itself as the key went down: that press was meant for the step before
    nav.querySelector(`[data-codes~="${code}"]:not(:disabled)`)?.click();
  };

  const draw = async v => {
    const loud = last && last.sound;
    last = v;
    if (shell && loud !== v.sound) where();
    behind.look(v.look, v.frame);
    if (!kind) { kind = await drawing(v.kind); if (last !== v) return; }
    if (v.phase === 'ended') {
      shell = null; now = {}; bar(); delete document.body.dataset.step;
      return scene(root, 'ended', message('الجلسة خلصت', 'النتيجة محفوظة عند الأدمن.', button('ارجع للألعاب', 'main', library)));
    }
    if (!shell) {
      document.body.dataset.step = 'run';
      shell = h('div', { class: 'hc' }, ...(alone()
        ? [h('div', { class: 'hc__main' }, steps, way, notes), h('div', { class: 'hc__side' }, people, foot)]
        : [h('div', { class: 'hc__main' }, h('h2', { class: 'gm-h2' }, 'المعروض دلوقتي على الشاشة'), peek, steps), h('div', { class: 'hc__side' }, notes, place, people, foot)]));
      scene(root, 'run', h('header', { class: 'gm-head' }, h('span', { class: 'hc-marks' }, ...[...document.querySelectorAll('.gm-bar img')].map(n => n.cloneNode())), h('h1', { class: 'hc-title' }, v.title), codeTag, button('كل الألعاب', 'quiet', library)), shell, nav);
      if (!alone()) frame.src = copyAt;
      where(); closing(); fit();
    }
    const lobby = v.phase === 'lobby';
    way.hidden = !lobby;
    if (alone() && lobby && !way.firstChild) way.append(door(v.code).node, h('div', {}, h('p', { class: 'gm-p' }, 'خليهم يصوّروا الكود، أو يكتبوا الرقم:'), digitsRow(v.code)));
    const d = now = lobby ? { key: 'lobby', main: { label: v.players ? 'ابدأ اللعبة' : 'مستنيين حد يدخل', go: () => act({ type: 'start' }) }, notes: null } : { ...kind.host(v, act) };
    if (v.paused) d.main = { label: 'كمّل اللعبة', go: () => act({ type: 'resume' }) };
    codeTag.replaceChildren('كود الدخول ', h('bdi', { dir: 'ltr' }, v.code), ...(alone() ? [] : [h('small', {}, v.qr ? 'صغّره' : 'كبّره'), h('kbd', {}, 'Q')]));
    codeTag.disabled = alone();
    shell.classList.toggle('is-door', !alone() && (v.qr || (lobby && !!wall)));       // who came in so far stands first
    steps.hidden = !d.steps;
    if (d.steps) steps.replaceChildren(...Array.from({ length: d.steps.of }, (_, k) => h('li', { class: k === d.steps.at && !d.steps.done ? 'is-now' : k <= d.steps.at ? 'is-past' : '' }, ar(k + 1))));
    notes.hidden = !d.notes;
    if (d.notes) notes.replaceChildren(h('h2', { class: 'gm-h2' }, 'ليك إنت بس'), ...d.notes.filter(Boolean));
    list(v, d.side);
    // the same buttons stay the same elements: answers pour in, and a press must not fall on a button that was just replaced
    const same = [d.key, d.main && d.main.label, v.paused, !!v.timer, lobby && !v.players].join();
    if (nav.dataset.same !== same) nav.replaceChildren(...[
      d.main ? button(d.main.label, 'main', () => now.main.go(), { ...mainKeys(d, v), ...(lobby && !v.players ? { disabled: true } : {}) }) : h('p', { class: 'hc-wait' }, 'الإجابات هتظهر لوحدها…'),
      h('div', { class: 'hc-bar__more' }, v.timer ? button('زوّد ١٥ ثانية', '', () => act({ type: 'extend', seconds: 15 }), keyed('T', 'KeyT')) : null, v.paused ? null : d.more, !lobby && !v.paused ? button('وقفة', '', () => act({ type: 'pause' }), keyed('P', 'KeyP')) : null)]);
    if (nav.dataset.same !== same) fresh = Date.now();
    nav.dataset.same = same;
    bar();
  };

  const offKeys = onKeys(byKey);
  onScreens(where);
  leave = () => { leave = () => {}; delete document.body.dataset.step; line?.close(); line = null; stage.close(); size.disconnect(); removeEventListener('message', heard); removeEventListener('click', lend); offKeys(); };
  stage.say({ t: 'who' });
  line = connect({ code, token, onState: draw, onLink: link, onGone: () => { link('on'); if (last && last.phase === 'ended') return; library().catch(tell); } });
}

runClocks(() => (line ? line.now() : Date.now()));
const back = /^#s=(ses-[\w-]+)$/.exec(location.hash);       // the two screens were swapped: this window is the console now
if (back) history.replaceState(null, '', location.pathname);
if (me) (back ? run(back[1]) : library()).catch(err => { if (me) scene(root, 'bad', message('مش قادرين نوصل', err.message, button('جرّب تاني', 'main', () => location.reload()))); }); else signin();
