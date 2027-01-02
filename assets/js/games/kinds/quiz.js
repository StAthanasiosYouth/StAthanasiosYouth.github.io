/** «المنارة», the Quiz, drawn (worker/src/games/kinds/quiz.js): question · choices · who was right · every score now · the winners. */
import { h } from '../../dom.js';
import { ar, SIGNS, clock, button, count, fit, playersText } from '../ui.js';
import { picUrl } from '../net.js';
import { keyed } from '../stage.js';
import { markArt, shipArt, signArt, words } from '../world.js';

const num = n => ar(Number(n).toLocaleString('en-US').replace(/,/g, '٬'));
const pts = n => num(n) + ' نقطة';
const nth = n => (n === 1 ? 'الأول' : n === 2 ? 'التاني' : n === 3 ? 'التالت' : 'رقم ' + ar(n));
const where = g => `سؤال ${ar(g.at + 1)} من ${ar(g.of)}`;
const progress = g => (g.at + (g.step === 'read' || g.step === 'ask' ? 0 : 1)) / g.of;
const ship = n => h('img', { class: 'qz-ship', src: shipArt(n), alt: '', width: 420, height: 420 });

/* a number that runs up to its value (still at once with reduced motion) */
function runUp(el, from, to, wait = 500) {
  const say = n => { el.textContent = num(Math.round(n)); };
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { say(to); return el; }
  say(from);
  const t0 = performance.now() + wait;
  const step = now => { const k = Math.min(1, Math.max(0, (now - t0) / 900)); say(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  return el;
}

/* its answer is on the screen */
const isOpen = g => g.step === 'shown';

const size = (text, steps) => steps.findIndex(n => String(text).length <= n) + 1 || steps.length + 1;

const plaque = (g, text, i, tag = 'div', attrs = {}) => {
  const words = h('span', { class: 'qz-tile__t' }, text);
  return fit(h(tag, { class: `qz-tile qz-tile--${i}` + (isOpen(g) ? (i === g.right ? ' is-right' : ' is-out') : ''), 'data-size': size(text, [16, 30, 50]), ...attrs },
    words, g.counts && isOpen(g) ? h('b', { class: 'qz-tile__n' }, ar(g.counts[i])) : null), words, b => b.clientHeight * .7);
};

/* the question's picture, in its gold frame: whole, never cut, as large as its place lets its own shape be */
function picture(g) {
  if (!g.pic) return null;
  const img = h('img', { alt: 'صورة السؤال' });
  img.addEventListener('load', () => img.style.setProperty('--r', img.naturalWidth / img.naturalHeight));
  img.src = picUrl(g.pic);
  return h('figure', { class: 'qz-pic' }, img);
}

/* the next question as the screen will show it, small, for the host */
function soon(g) {
  const n = { ...g, ...g.coming, at: g.at + 1, step: 'ask', counts: null };
  return h('div', { class: 'hc-next' }, h('img', { class: 'hc-next__t', src: markArt(), alt: '' }), h('section', { class: 'qz-stage is-ask' + (n.pic ? ' has-pic' : '') + (n.text ? '' : ' is-pic') }, ask(n), picture(n), h('div', { class: 'qz-tiles' }, n.choices.map((t, i) => plaque(n, t, i)))));
}

/* one answer on a phone: its words when the host put them there, its shape alone when they are on the screen */
const mine = (g, i) => (g.choices ? plaque(g, g.choices[i], i) : h('div', { class: `qz-sign qz-sign--${i}`, role: 'img', 'aria-label': SIGNS[i].name }));

/* (a question may be its picture alone: then only its number stands over it) */
const ask = (g, small) => {
  if (!g.text && g.step !== 'shown') return h('p', { class: 'qz-only' }, where(g));
  const at = h('p', { class: 'qz-ask__at' }, where(g)), words = h('h1', { class: 'qz-ask__t', 'data-size': size(g.text || '', [34, 70, 120]) }, g.text || where(g));
  return fit(h('div', { class: 'qz-ask' + (small ? ' qz-ask--small' : '') }, at, words), words, b => b.clientHeight * (small ? .7 : .76) - at.offsetHeight);
};

/* the ships: the leader is as far as the questions are, the rest by their share of the leader's score */
function sail(w, g) {
  const top = Math.max(1, ...g.board.map(b => b.score)), far = g.step === 'podium' ? 1 : progress(g);
  if (g.step === 'podium') return w.fleet([]);          // they are on the stands now
  w.fleet(g.board.map(b => ({ id: b.n, n: b.n, name: b.name, at: b.score / top * far, tag: g.step === 'shown' ? b.gain > 0 : false })));
}

function winners(g) {
  const right = g.board.filter(b => b.gain > 0).sort((a, b) => b.gain - a.gain), max = right.length > 21 ? 20 : 21;
  return h('section', { class: 'qz-right' },
    h('h2', { class: 'qz-right__h' }, right.length ? `جاوب صح: ${right.length === g.board.length ? 'كلهم!' : ar(right.length) + ' من ' + ar(g.board.length)}` : 'محدش جابها المرة دي'),
    h('ul', { class: 'qz-right__l' + (right.length > 10 ? ' is-many' : '') }, right.slice(0, max).map(b => h('li', {}, ship(b.n), h('b', {}, b.name), h('span', {}, '+' + num(b.gain)))), right.length > max ? h('li', { class: 'is-more' }, `و${ar(right.length - max)} كمان`) : null));
}

let played = -1;       // the question whose scores have already moved (a redraw must not move them again)

function scores(g, max = 20) {
  const fresh = played !== g.at;
  played = g.at;
  const rows = g.board.slice(0, max), from = [...rows].sort((a, b) => (a.was || 99) - (b.was || 99) || a.n - b.n), two = rows.length > 5, half = Math.ceil(rows.length / 2);
  const spot = i => [two && i >= half ? 1 : 0, two && i >= half ? i - half : i];
  const list = h('ol', { class: 'qz-board' + (two ? ' is-two' : '') + (rows.length > 10 ? ' is-many' : '') }, rows.map((b, i) => {
    const up = b.was && b.was > b.place ? b.was - b.place : 0;
    const row = h('li', { class: 'qz-row' + (b.place === 1 && b.score ? ' is-first' : '') }, h('span', { class: 'qz-row__p' }, ar(b.place)), ship(b.n), h('b', { class: 'qz-row__t' }, b.name),
      h('span', { class: 'qz-row__g' }, b.gain ? '+' + num(b.gain) : '', up ? h('i', { class: 'qz-up', 'aria-label': 'طلع ' + ar(up) }) : null), runUp(h('strong', { class: 'qz-row__s' }), fresh ? b.score - b.gain : b.score, b.score));
    const put = k => { const [c, r] = spot(k); row.style.setProperty('--c', c); row.style.setProperty('--r', r); };
    put(fresh ? from.indexOf(b) : i);
    if (fresh) setTimeout(() => put(i), 1500);
    return row;
  }));
  list.style.setProperty('--rows', two ? half : rows.length);
  return [list, g.board.length > max ? h('p', { class: 'qz-more' }, `و${playersText(g.board.length - max)} كمان وراهم`) : null];
}

function podium(g) {
  const top = g.board.filter(b => b.score > 0).slice(0, 3);
  return h('section', { class: 'qz-podium' }, h('h1', { class: 'qz-title' }, words().all),
    h('ol', { class: 'qz-stand' }, top.map((b, i) => h('li', { class: 'qz-win qz-win--' + (i + 1) }, ship(b.n), h('div', {}, h('b', {}, b.name), h('span', {}, pts(b.score)))))),
    h('div', { class: 'qz-sparks', 'aria-hidden': 'true' }, Array.from({ length: 36 }, (_, i) => { const s = h('i'); s.style.setProperty('--x', (i * 37) % 100); s.style.setProperty('--d', ((i * 53) % 40) / 10 + 's'); return s; })));
}

/* when this phone's buttons opened: once for each question, however often the page is drawn again */
let opened = { at: -1, ms: 0 };

export default {
  world: true,
  screen(v, w) {
    const g = v.game, key = g.at + (g.pic && g.step === 'read' ? 'ask' : g.step);      // a picture's screen is whole from the start: only the clock joins it
    w.dawn(g.step === 'podium' ? 1 : progress(g) * .8);
    sail(w, g);
    if (g.step === 'podium') return { key, nodes: [podium(g)] };
    if (g.step === 'board') return { key, nodes: [h('section', { class: 'qz-scores' }, h('h1', { class: 'qz-title' }, 'النقط دلوقتي'), scores(g))] };
    const shown = isOpen(g), tiles = g.choices ? h('div', { class: 'qz-tiles' }, g.choices.map((t, i) => plaque(g, t, i))) : null;
    return { key, light: shown ? tiles.children[g.right] : null, nodes: [h('section', { class: 'qz-stage is-' + (shown ? 'shown' : g.step) + (g.pic && !shown ? ' has-pic' + (g.text ? '' : ' is-pic') : '') }, ask(g, shown), shown ? null : picture(g),
      v.timer && g.step === 'ask' ? h('div', { class: 'qz-dial' }, clock(v.timer, g.total), h('p', {}, h('b', {}, ar(g.answered)), ' من ', ar(v.players), ' جاوبوا')) : null,
      tiles, g.step === 'shown' ? winners(g) : null)] };
  },

  /* what the projector plays when the view changes: { play: [[sound, seconds later]], loop } */
  hear(was, g) {
    const fresh = !was || was.at !== g.at || was.step !== g.step, play = !fresh ? [] : g.step === 'read' ? [['ask']] : g.step === 'shown' ? [['right']] : g.step === 'board' ? [['scores']] : g.step === 'podium' ? [['win'], ['cheer', .9]] : [];
    return { play, loop: g.step === 'read' || g.step === 'ask' ? 'think' : null };
  },

  player(v, act, w) {
    const g = v.game, key = g.at + g.step, me = v.me;
    w.dawn(g.step === 'podium' ? 1 : progress(g) * .8);
    const boat = () => h('div', { class: 'qz-mine' }, ship(me.n), h('b', {}, me.name));
    if (g.step === 'read') return { key, nodes: [h('section', { class: 'qz-me' }, h('p', { class: 'qz-me__at' }, where(g)), h('h1', { class: 'qz-title' }, g.text || g.pic ? 'جاهز؟' : 'بص على الشاشة'), g.text ? h('p', { class: 'qz-words', 'data-size': size(g.text, [60, 120]) }, g.text) : picture(g), boat())] };
    if (g.step === 'ask') {
      if (opened.at !== g.at) opened = { at: g.at, ms: performance.now() };
      if (g.mine !== null) return { key: key + 'mine', nodes: [h('section', { class: 'qz-me' }, h('h1', { class: 'qz-title' }, 'إجابتك وصلت'), mine(g, g.mine), h('p', { class: 'qz-me__say' }, 'مستنيين الباقيين…'), boat())] };
      const tap = i => act({ type: 'pick', choice: i, ms: Math.round(performance.now() - opened.ms) }), top = h('header', { class: 'qz-top' }, h('p', {}, where(g), g.choices ? null : h('small', {}, 'اختار شكل الإجابة')), clock(v.timer, g.total));
      if (!g.choices) return { key, nodes: [top, h('div', { class: 'qz-signs' }, Array.from({ length: g.n }, (_, i) => h('button', { type: 'button', class: `qz-sign qz-sign--${i}`, 'aria-label': SIGNS[i].name, disabled: v.paused, onclick: () => tap(i) })))] };
      return { key, nodes: [top, g.text ? h('p', { class: 'qz-words', 'data-size': size(g.text, [60, 120]) }, g.text) : null, picture(g), h('div', { class: 'qz-tiles qz-tiles--phone' }, g.choices.map((t, i) => {
        const b = button('', '', () => tap(i), { 'aria-label': SIGNS[i].name + ': ' + t, 'data-size': size(t, [16, 30, 50]) });
        b.className = `qz-tile qz-tile--${i}`; b.replaceChildren(h('span', { class: 'qz-tile__t' }, t)); b.disabled = v.paused; return fit(b, b.firstChild, x => x.clientHeight * .74);
      }))] };
    }
    if (g.step === 'podium') return { key, nodes: [h('section', { class: 'qz-me' }, h('h1', { class: 'qz-title' }, g.place <= 3 && g.score ? `إنت ${nth(g.place)}!` : words().arrived), boat(), h('p', { class: 'qz-me__pts' }, pts(g.score)), h('p', { class: 'qz-me__say' }, 'ترتيبك ' + nth(g.place)))] };
    const ok = g.mine === g.right;
    return { key: g.at + 'after', nodes: [h('section', { class: 'qz-me ' + (ok ? 'is-right' : 'is-wrong') },
      h('h1', { class: 'qz-title' }, ok ? 'صح!' : g.mine === null ? 'الوقت سبقك' : 'المرة الجاية'),
      ok ? h('p', { class: 'qz-me__gain' }, '+' + num(g.gain)) : h('p', { class: 'qz-me__say' }, 'الإجابة الصح'), mine({ ...g, step: 'shown' }, g.right), boat(),
      h('p', { class: 'qz-me__pts' }, pts(g.score)), h('p', { class: 'qz-me__say' }, `ترتيبك ${nth(g.place)}` + (g.run > 1 ? ` · ${count(g.run, '', 'صح مرتين ورا بعض', 'صح ورا بعض', 'صح ورا بعض')}` : '')))] };
  },

  host(v, act) {
    const g = v.game, last = g.at + 1 >= g.of, go = type => () => act({ type });
    const main = { ask: ['اقفل التصويت واظهر الإجابة', 'reveal'], shown: [last ? 'اعرض الفايزين' : 'اعرض الترتيب', 'next'], board: ['السؤال اللي بعده', 'next'], podium: ['خلّص اللعبة', 'next'] }[g.step];
    return {
      key: g.at + g.step,
      main: main && { label: main[0], go: go(main[1]), sure: g.step === 'podium' },
      more: g.step === 'read' || g.step === 'ask' ? [button('عدّي السؤال', '', go('skip'), keyed('S', 'KeyS'))] : g.step === 'shown' && !last ? [button('السؤال اللي بعده على طول', '', go('on'), keyed('مسطرة', 'Space'))] : [],
      steps: { at: g.at, of: g.of, done: g.step === 'podium' },
      side: Object.fromEntries(g.board.map(b => [b.id, { place: b.place, score: num(b.score), gain: b.gain ? '+' + num(b.gain) : '', done: g.step === 'ask' && g.picked.includes(b.id) }])),
      notes: [
        g.step === 'podium' ? null : h('div', { class: 'hc-right' }, h('img', { src: signArt(g.right), alt: SIGNS[g.right].name, width: 78, height: 72 }), h('p', {}, h('small', {}, 'الإجابة الصح'), h('b', {}, g.choices[g.right]))),
        g.step === 'ask' ? h('div', { class: 'hc-meter' }, h('progress', { max: Math.max(1, v.players), value: g.answered, 'aria-label': 'اللي جاوبوا' }), h('p', {}, g.answered >= v.players ? 'كلهم جاوبوا' : `جاوب ${ar(g.answered)} من ${ar(v.players)}`)) : null,
        h('p', { class: 'hc-coming' }, h('b', {}, g.step === 'podium' ? 'الفايزين على الشاشة.' : g.coming ? 'السؤال الجاي' : 'ده آخر سؤال.')),
        g.coming && g.step !== 'podium' ? soon(g) : null]
    };
  }
};
