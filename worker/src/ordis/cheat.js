/*
 * ORDIS — he never answers a question from a competition that is still open (owner 2026-12-11).
 *
 * The visitor's last message is matched against the questions of the open competitions (comp_live + comp_versions,
 * read again every 2 minutes; closed ones are fair game). A match still goes to a brain, told the question is from a
 * competition: he says he can't give the answer, then helps without it (the idea, a hint, where to read), because the
 * point is to take part, enjoy it and learn (owner 2026-12-11). The reply is checked: one that names a choice or the
 * key's answer is replaced by a safe line. Matching is on normalised Arabic: the whole question, or most of its words.
 */
import { retry, cairoText } from '../lib/db.js';

const TTL = 2 * 60_000;           // questions change (the admin edits them): read again often
let cache = { at: 0, list: [] };
export function forgetCheat() { cache = { at: 0, list: [] }; }

// words that say nothing about which question it is
const STOP = new Set(['مين', 'من', 'ما', 'ماذا', 'ايه', 'اي', 'هو', 'هي', 'في', 'علي', 'على', 'عن', 'الي', 'الى', 'اللي', 'التي', 'الذي', 'كم',
  'كام', 'هل', 'ده', 'دي', 'دا', 'كان', 'كانت', 'يا', 'و', 'او', 'ثم', 'مع', 'لما', 'امتي', 'متي', 'فين', 'اين', 'ازاي', 'كيف', 'ليه', 'لماذا',
  'السؤال', 'سؤال', 'اجابه', 'الاجابه', 'جاوب', 'قولي', 'عارف', 'تعرف', 'بتاع', 'بتاعه', 'اختار', 'الصح', 'صح', 'غلط']);

export function norm(s) {
  return String(s || '')
    .replace(/[ً-ٰٟـ]/g, '')          // the marks and the tatweel
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}
const words = s => norm(s).split(' ').filter(w => w.length >= 2 && !STOP.has(w));

/* does this message ask this question? */
export function asks(message, q) {
  const m = norm(message), nq = norm(q.text);
  if (!m || !nq) return false;
  if (nq.length >= 8 && m.includes(nq)) return true;
  const qw = [...new Set(words(q.text))];
  if (qw.length < 2) return nq.length >= 5 && m.includes(nq);
  const mw = new Set(words(message));
  const same = qw.filter(w => mw.has(w) || [...mw].some(m => m.length >= 3 && (m.includes(w) || w.includes(m)))).length;
  if (same >= 2 && same / qw.length >= 0.6) return true;
  // the question in other words, with its choices pasted in
  const choices = (q.choices || []).map(c => norm(c.text)).filter(c => c.length >= 2);
  const named = choices.filter(c => (' ' + m + ' ').includes(' ' + c + ' ')).length;
  return named >= 2 || (named >= 1 && same >= 1 && same / qw.length >= 0.5);
}

async function openQuestions(env, now) {
  if (now - cache.at < TTL) return cache.list;
  let list = [];
  const wall = cairoText(now).replace(' ', 'T');
  try {
    const rows = await retry(() => env.DB.prepare(
      `SELECT l.slug, v.def FROM comp_live l JOIN comp_versions v ON v.comp_id = l.comp_id AND v.version = l.version
       WHERE l.closed_at IS NULL OR l.closed_at = '' OR l.closed_at > ?`).bind(wall).all());
    for (const r of rows.results || []) {
      let def;
      try { def = JSON.parse(r.def); } catch { continue; }
      if (def && def.endAt && wall > String(def.endAt).replace(' ', 'T')) continue;     // its time is over: fair game
      for (const q of (def && def.questions) || []) {
        if (!q || !q.text) continue;
        const one = { slug: r.slug, text: String(q.text).slice(0, 400), choices: (q.choices || []).map(c => ({ id: c && c.id, text: String((c && c.text) || '').slice(0, 120) })), correct: q.correct };
        one.secrets = secretsOf(one); delete one.correct;
        list.push(one);
      }
    }
  } catch { list = []; }
  cache = { at: now, list };
  return list;
}

/* never in a reply about it: its choices (no hint by naming or ruling one out) and a written answer from its key */
function secretsOf(q) {
  const out = new Set();
  for (const c of q.choices || []) { const t = norm(c.text); if (t.length >= 3) out.add(t); }
  const k = q.correct;
  for (const v of Array.isArray(k) ? k : [k]) {
    if (v == null || (q.choices || []).some(c => c.id === v)) continue;
    const t = norm(v); if (t.length >= 2) out.add(t);
  }
  return [...out];
}

/* a reply that gives away a question's answer or names one of its choices */
export function leaks(reply, q) {
  const m = ' ' + norm(reply) + ' ';
  return (q.secrets || []).some(t => m.includes(' ' + t + ' ') || m.includes(' ال' + t + ' ') || m.includes(' و' + t + ' '));
}

/* what he says when the brain's help gave too much away, or no brain answered */
const SAFE = [
  'ده سؤال من المسابقة 😏 مقدرش أقولك الإجابة صريحة… بس اقرا السؤال تاني بهدوء وافتكر الحكاية، وإنت هتوصلها 💪',
  'لأ لأ، الإجابة دي عليك إنت 😄 المسابقة معمولة علشان تتعلم وتتبسط… فكّر فيها شوية وأنا بشجعك 📣',
  'سؤال مسابقة؟ 🤐 مش هقول الإجابة… بس لو عايز تفهم الموضوع نفسه بعد المسابقة، أنا موجود 😎'
];
export const safeLine = (rnd = Math.random) => SAFE[Math.floor(rnd() * SAFE.length)];

/* the open questions for the brain's prompt, so it never answers them, even asked in other words (owner 2026-12-11) */
export async function openQuestionLines(env, now = Date.now()) {
  const list = await openQuestions(env, now);
  return list.slice(0, 60).map(q => '- ' + q.text.replace(/\s+/g, ' ').slice(0, 160));
}

/* the open question the last message asks, if any: { q, here } (here: on that competition's own page) */
export async function examHit(env, text, page, now = Date.now()) {
  const list = await openQuestions(env, now);
  const q = list.find(x => asks(text, x));
  return q ? { q, here: String(page || '').startsWith('/competition/' + q.slug + '/') } : null;
}

/* on a competition page, a reply that names any open question's secret is a leak too (a question asked in words the
   match missed) */
export async function leaksAny(env, reply, now = Date.now()) {
  const list = await openQuestions(env, now);
  return list.some(q => leaks(reply, q));
}
