/*
 * «المنارة» — the Quiz (docs/PHASE10-PLAN.md, step 2; BACKEND-MIGRATION §22.3.3): the flow of Kahoot.
 * content: { rounds: [{ text, choices: [2..4], right, seconds?, pic? }], seconds }      pic: games/pics.js; with one the text may be empty
 *
 *   read    the question alone for a moment, then the choices by themselves
 *   ask     the clock runs; it closes when it rings, when everyone answered, or when the host says
 *   shown   the right answer, how many chose each, who was right and what each of them earned
 *   board   every score now, and who moved
 *   podium  after the last question
 * The host may also skip a question that is being read or asked: nobody earns from it.
 *
 * The phones carry the shapes only; the question and the choices are on the screen. The host may put them on the phones
 * too (settings.phone = 'full'). Without it the words never leave the server for a phone.
 *
 * A right answer earns 500–1000 by its speed, a wrong one 0. The phone says how long it took from the moment its
 * buttons opened; the server believes it only within SLACK_MS of its own clock.
 */

import { no, PIC } from '../engine.js';
import { isFrame, isLook } from '../looks.js';

export const READ_MS = 3500;
export const SLACK_MS = 1500;
const SECONDS = { min: 5, max: 120, usual: 20 };

const round = g => g.content.rounds[g.mod.at];
const counts = (r, picks) => r.choices.map((_, i) => Object.values(picks).filter(p => p.choice === i).length);
const number = seat => Number(seat.id.slice(1));

function open(g, at) {
  const r = g.content.rounds[at];
  g.mod = { at, step: 'read', picks: {}, gains: {}, scores: g.mod ? g.mod.scores : {}, runs: g.mod ? g.mod.runs : {}, rights: g.mod ? g.mod.rights : {}, before: places(g), total: (r.seconds || g.content.seconds || SECONDS.usual) * 1000 };
  g.timer('read', READ_MS);
}

/* same score = same place (1, 2, 2, 4) */
function places(g) {
  if (!g.mod) return {};
  const s = id => g.mod.scores[id] || 0, out = {};
  for (const a of g.seats) out[a.id] = 1 + g.seats.filter(b => s(b.id) > s(a.id)).length;
  return out;
}

export const points = (ms, total) => Math.round(1000 - 500 * Math.min(1, Math.max(0, ms / total)));

function reveal(g) {
  g.stopTimer();
  const m = g.mod, r = round(g);
  m.step = 'shown';
  for (const s of g.seats) {
    const p = m.picks[s.id];
    if (p && p.choice === r.right) {
      m.gains[s.id] = points(p.ms, m.total);
      m.scores[s.id] = (m.scores[s.id] || 0) + m.gains[s.id];
      m.runs[s.id] = (m.runs[s.id] || 0) + 1;
      m.rights[s.id] = (m.rights[s.id] || 0) + 1;
    }
    else m.runs[s.id] = 0;
  }
}

function board(g) {
  const m = g.mod, now = places(g);
  return g.seats.map(s => ({ id: s.id, n: number(s), name: s.name, score: m.scores[s.id] || 0, gain: m.gains[s.id] || 0, place: now[s.id], was: m.before[s.id] || 0 }))
    .sort((a, b) => a.place - b.place || a.n - b.n);
}

export default {
  kind: 'quiz', label: 'أسئلة واختيارات', lateJoin: true, teams: true, phones: true, looks: true,

  check(c) {
    const out = [], sec = s => s === undefined || (Number.isInteger(s) && s >= SECONDS.min && s <= SECONDS.max);
    if (!Array.isArray(c.rounds) || !c.rounds.length) return ['محتاجة سؤال واحد على الأقل.'];
    if (c.rounds.length > 60) return ['أقصى عدد ٦٠ سؤال.'];
    if (c.look !== undefined && !isLook(c.look)) out.push('خلفية اللعبة مش موجودة. اختار واحدة تانية.');
    if (c.frame !== undefined && !isFrame(c.frame)) out.push('شكل السؤال والاختيارات مش موجود. اختار واحد تاني.');
    if (!sec(c.seconds)) out.push('وقت السؤال من ٥ لـ١٢٠ ثانية.');
    c.rounds.forEach((r, i) => {
      const n = 'السؤال رقم ' + (i + 1);
      if (!r || (!String(r.text || '').trim() && !r.pic)) out.push(n + ' فاضي.');
      else if (String(r.text || '').length > 220) out.push(n + ' طويل على الشاشة (أقصاه ٢٢٠ حرف).');
      else if (r.pic !== undefined && !PIC.test(r.pic)) out.push(n + ': الصورة مش سليمة. ارفعها تاني.');
      else if (r.pic && String(r.text || '').length > 120) out.push(n + ' معاه صورة، فأقصاه ١٢٠ حرف.');
      else if (!Array.isArray(r.choices) || r.choices.length < 2 || r.choices.length > 4 || r.choices.some(x => !String(x || '').trim())) out.push(n + ' محتاج من ٢ لـ٤ اختيارات.');
      else if (r.choices.some(x => String(x).length > 80)) out.push(n + ' فيه اختيار طويل (أقصاه ٨٠ حرف).');
      else if (!Number.isInteger(r.right) || r.right < 0 || r.right >= r.choices.length) out.push(n + ' من غير إجابة صح.');
      else if (!sec(r.seconds)) out.push(n + ': الوقت من ٥ لـ١٢٠ ثانية.');
    });
    return out;
  },
  facts: c => ({ rounds: c.rounds.length }),

  start(g) { open(g, 0); },

  act(g, me, a) {
    const m = g.mod;
    if (a.type === 'pick') {
      if (me.role !== 'player') throw no('ده للاعبين.', 'denied');
      if (m.step !== 'ask') throw no(m.step === 'read' ? 'لسه ثانية.' : 'الوقت خلص.');
      if (m.picks[me.seat]) throw no('إجابتك اتسجلت خلاص.');
      if (!Number.isInteger(a.choice) || a.choice < 0 || a.choice >= round(g).choices.length) throw no('الاختيار ده مش موجود.', 'invalid');
      const t = g.room.timer, here = Math.max(0, m.total + (t.addedMs || 0) - (t.endsMs - g.now));
      const said = Number.isFinite(a.ms) ? a.ms : here;
      m.picks[me.seat] = { choice: a.choice, ms: Math.round(Math.min(here, Math.max(said, here - SLACK_MS, 0))) };
      if (g.seats.every(s => m.picks[s.id])) reveal(g);
      return;
    }
    if (me.role !== 'host') throw no('ده للخادم اللي بيدير اللعبة بس.', 'denied');
    if (a.type === 'reveal' && m.step === 'ask') return reveal(g);
    if (a.type === 'on' && m.step === 'shown' && m.at + 1 < g.content.rounds.length) return open(g, m.at + 1);      // past the scores
    if (a.type === 'skip' && (m.step === 'read' || m.step === 'ask')) {
      g.stopTimer();
      if (m.at + 1 < g.content.rounds.length) return open(g, m.at + 1);
      m.picks = {}; m.step = 'podium';
      return;
    }
    if (a.type === 'next') {
      const last = m.at + 1 >= g.content.rounds.length;
      if (m.step === 'shown') { m.step = last ? 'podium' : 'board'; return; }
      if (m.step === 'board') return open(g, m.at + 1);
      if (m.step === 'podium') return g.finish();
    }
    throw no('ده مش وقته.');
  },

  ring(g, name) {
    if (name === 'read') { g.mod.step = 'ask'; g.timer('ask', g.mod.total); }
    else reveal(g);
  },

  /* someone removed while the rest had all answered: nothing is left to wait for */
  left(g) { if (g.mod.step === 'ask' && g.seats.length && g.seats.every(s => g.mod.picks[s.id])) reveal(g); },

  view(g, me) {
    const m = g.mod, r = round(g), after = m.step === 'shown' || m.step === 'board' || m.step === 'podium';
    const out = { step: m.step, at: m.at, of: g.content.rounds.length, n: r.choices.length, total: m.step === 'read' ? READ_MS : m.total };
    if (me.role !== 'player') out.answered = Object.keys(m.picks).length;      // a phone is not redrawn under its owner's finger each time someone answers
    if (me.role !== 'player' || g.settings.phone === 'full') {
      out.text = r.text || '';
      out.pic = r.pic || null;
      if (m.step !== 'read' || r.pic || me.role === 'host') out.choices = r.choices;
    }
    if (after) {
      out.right = r.right;
      out.counts = counts(r, m.picks);
    }
    if (me.role === 'host') { out.right = r.right; out.picked = Object.keys(m.picks); const c = g.content.rounds[m.at + 1]; out.coming = c ? { text: c.text || '', choices: c.choices, pic: c.pic || null } : null; }
    if (me.role !== 'player') out.board = after ? board(g) : g.seats.map(s => ({ id: s.id, n: number(s), name: s.name, score: m.scores[s.id] || 0 }));
    else {
      const p = m.picks[me.seat];
      out.mine = p ? p.choice : null;
      out.score = m.scores[me.seat] || 0;
      if (after) Object.assign(out, { gain: m.gains[me.seat] || 0, run: m.runs[me.seat] || 0, place: places(g)[me.seat], was: m.before[me.seat] || 0 });
    }
    return out;
  },

  result: g => ({ rounds: g.content.rounds.length, places: board(g).map(b => { const s = g.seats.find(x => x.id === b.id); return { id: s.id, name: s.name, members: s.members, place: b.place, score: b.score, rights: g.mod.rights[s.id] || 0 }; }) })
};
