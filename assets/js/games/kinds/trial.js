/** The foundation's test game, drawn (worker/src/games/kinds/trial.js). Never offered on the real site. */
import { h } from '../../dom.js';
import { ar, sign, SIGNS, clock, button, count } from '../ui.js';

const key = g => g.at + g.step;
const head = (v, total = 20000) => h('header', { class: 'gm-round' }, h('span', { class: 'gm-round__n' }, `سؤال ${ar(v.game.at + 1)} من ${ar(v.game.of)}`), v.timer ? clock(v.timer, total) : null);
const answered = g => h('p', { class: 'gm-p gm-answered' }, g.answered === 0 ? 'لسه مفيش إجابات' : count(g.answered, 'إجابة واحدة وصلت', 'إجابتين وصلوا', 'إجابات وصلت', 'إجابة وصلت'));

const choices = (g, tile) => h('div', { class: 'gm-choices', 'data-n': String(g.choices.length) }, g.choices.map(tile));
const shown = (g, i) => (g.step === 'shown' ? (i === g.right ? ' is-right' : ' is-wrong') : '');
const board = g => choices(g, (text, i) => h('div', { class: `gm-choice gm-choice--${i}${shown(g, i)}` }, sign(i), h('span', {}, text), g.counts ? h('b', { class: 'gm-choice__n' }, ar(g.counts[i])) : null));

export default {
  wall: false,          // the host's screen only: it shows what each one chose, which nobody else may see
  player(v, act) {
    const g = v.game;
    if (g.step === 'shown') {
      const ok = g.mine === g.right;
      return { key: key(g), nodes: [h('section', { class: 'gm-verdict ' + (ok ? 'is-right' : 'is-wrong') }, h('h1', { class: 'gm-h' }, g.mine === null ? 'الوقت سبقك' : ok ? 'صح!' : 'المرة الجاية أحلى'), h('p', { class: 'gm-p' }, 'الإجابة: ' + g.choices[g.right]))] };
    }
    return { key: key(g), nodes: [head(v), choices(g, (text, i) => {
      const b = button([sign(i), h('span', {}, text)], '', () => act({ type: 'pick', choice: i }), { 'aria-label': SIGNS[i].name + ': ' + text, 'aria-pressed': String(g.mine === i) });
      b.className = `gm-choice gm-choice--${i}` + (g.mine === null ? '' : g.mine === i ? ' is-mine' : ' is-off');
      b.disabled = g.mine !== null || v.paused;
      return b;
    }), g.mine === null ? null : h('p', { class: 'gm-p' }, 'إجابتك وصلت. بص على الشاشة.')] };
  },
  screen(v) {
    const g = v.game;
    return { key: key(g), nodes: [head(v), h('h1', { class: 'gm-ask' }, g.text), board(g), g.step === 'ask' ? answered(g) : null] };
  },
  host(v, act) {
    const g = v.game;
    return {
      key: key(g),
      main: g.step === 'ask' ? { label: 'اظهر الإجابة', go: () => act({ type: 'reveal' }) } : { label: g.at + 1 < g.of ? 'السؤال اللي بعده' : 'خلّص اللعبة', go: () => act({ type: 'next' }) },
      more: [],
      steps: { at: g.at, of: g.of },
      side: Object.fromEntries(Object.entries(g.picks || {}).map(([id, c]) => [id, { tag: 'اختار ' + g.choices[c] }])),
      notes: [h('h2', { class: 'gm-h' }, g.text), h('p', { class: 'hc-coming' }, h('b', {}, 'الإجابة الصح: '), g.choices[g.right]), answered(g)]
    };
  }
};
