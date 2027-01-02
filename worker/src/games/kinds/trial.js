/*
 * The foundation's own test game (docs/PHASE10-PLAN.md, step 1): it exists to prove the engine — a timer, a secret
 * choice, a hidden right answer, a reveal — and is never offered in production (kinds/index.js).
 * content: { rounds: [{ text, choices: [2..4], right }] , seconds }
 */

import { no } from '../engine.js';

const round = g => g.content.rounds[g.mod.at];

function open(g, at) {
  g.mod = { at, step: 'ask', picks: {}, wins: g.mod ? g.mod.wins : {} };
  g.timer('ask', (g.content.seconds || 20) * 1000);
}

function reveal(g) {
  g.stopTimer();
  g.mod.step = 'shown';
  for (const [seat, pick] of Object.entries(g.mod.picks)) if (pick === round(g).right) g.mod.wins[seat] = (g.mod.wins[seat] || 0) + 1;
}

export default {
  kind: 'trial', label: 'لعبة تجربة', lateJoin: true, teams: true,

  check(c) {
    const out = [];
    if (!Array.isArray(c.rounds) || !c.rounds.length || c.rounds.length > 50) return ['محتاجة سؤال واحد على الأقل.'];
    c.rounds.forEach((r, i) => {
      if (!r || !String(r.text || '').trim()) out.push('السؤال رقم ' + (i + 1) + ' فاضي.');
      else if (!Array.isArray(r.choices) || r.choices.length < 2 || r.choices.length > 4 || r.choices.some(x => !String(x || '').trim())) out.push('السؤال رقم ' + (i + 1) + ' محتاج من ٢ لـ٤ اختيارات.');
      else if (!Number.isInteger(r.right) || r.right < 0 || r.right >= r.choices.length) out.push('السؤال رقم ' + (i + 1) + ' من غير إجابة صح.');
    });
    return out;
  },
  facts: c => ({ rounds: c.rounds.length }),

  start(g) { open(g, 0); },

  act(g, me, a) {
    if (a.type === 'pick') {
      if (me.role !== 'player') throw no('ده للاعبين.', 'denied');
      if (g.mod.step !== 'ask') throw no('الوقت خلص.');
      if (g.mod.picks[me.seat] !== undefined) throw no('إجابتك اتسجلت خلاص.');
      if (!Number.isInteger(a.choice) || a.choice < 0 || a.choice >= round(g).choices.length) throw no('الاختيار ده مش موجود.', 'invalid');
      g.mod.picks[me.seat] = a.choice;
      if (g.seats.every(s => g.mod.picks[s.id] !== undefined)) reveal(g);
      return;
    }
    if (me.role !== 'host') throw no('ده للخادم اللي بيدير اللعبة بس.', 'denied');
    if (a.type === 'reveal' && g.mod.step === 'ask') return reveal(g);
    if (a.type === 'next' && g.mod.step === 'shown') {
      if (g.mod.at + 1 >= g.content.rounds.length) return g.finish();
      return open(g, g.mod.at + 1);
    }
    throw no('ده مش وقته.');
  },

  ring(g) { reveal(g); },

  view(g, me) {
    const r = round(g), m = g.mod, shown = m.step === 'shown';
    const out = { step: m.step, at: m.at, of: g.content.rounds.length, text: r.text, choices: r.choices, answered: Object.keys(m.picks).length };
    if (shown) {
      out.right = r.right;
      out.counts = r.choices.map((_, i) => Object.values(m.picks).filter(p => p === i).length);
    }
    if (me.role === 'host') { out.picks = m.picks; out.right = r.right; out.wins = m.wins; }
    if (me.role === 'player') {
      out.mine = m.picks[me.seat] === undefined ? null : m.picks[me.seat];
      if (shown) out.wins = m.wins[me.seat] || 0;
    }
    return out;
  },

  result: g => ({ places: g.seats.map(s => ({ id: s.id, name: s.name, members: s.members, wins: g.mod.wins[s.id] || 0 })).sort((a, b) => b.wins - a.wins) })
};
