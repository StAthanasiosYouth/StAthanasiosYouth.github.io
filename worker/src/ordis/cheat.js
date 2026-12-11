/*
 * ORDIS — he never answers a question from a competition that is still open (owner 2026-12-11).
 *
 * Before any brain is asked, the visitor's last message is matched against the questions of the open competitions
 * (comp_live + comp_versions; closed ones are fair game). A match gets one of his own lines, no brain call:
 *   here   the visitor is on that competition's page: the question is in front of them
 *          («طب سمّي الله في قلبك كده وجاوب، بدل ما أبلّغ عليك»)
 *   away   they brought it from somewhere else («إنت فاكرني مش هعرف إن السؤال ده من المسابقة يا ذكي؟»)
 * Matching is on normalised Arabic: the whole question inside the message, or most of its words.
 */
import { retry, cairoText } from '../lib/db.js';

const TTL = 2 * 60_000;           // questions change: read again often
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
        if (q && q.text) list.push({ slug: r.slug, text: String(q.text).slice(0, 400), choices: (q.choices || []).map(c => ({ text: String((c && c.text) || '').slice(0, 120) })) });
      }
    }
  } catch { list = []; }
  cache = { at: now, list };
  return list;
}

const HERE = [
  'طب سمّي الله في قلبك كده وجاوب، بدل ما أبلّغ عليك 😏',
  'بتغش في الدين يا مؤمن؟ وكمان بالـAI بتاع الموقع؟ والسؤال قدامك على الشاشة! 😤',
  'السؤال قدامي وقدامك… وأنا مش هقولك 😏 ركّز إنت، إنت قدها 💪',
  'لأ يا حبيبي، أنا شايف المسابقة مفتوحة قدامك 👀 جاوب بنفسك بدل ما أقول لمينا',
  'إنت عايزني أغشّشك والسؤال لسه منوّر على الشاشة؟ 😂 لأ يا معلم، فكّر شوية'
];
const AWAY = [
  'إنت فاكرني مش هعرف إن السؤال ده من المسابقة يا ذكي؟ 😏 جاوب إنت، وأنا مستني أشوف نتيجتك',
  'آه… جايب سؤال المسابقة من صفحة تانية علشان مخدش بالي 😂 لأ يا معلم، جاوب بنفسك',
  'يعني أنا معرفتش إن السؤال ده من المسابقة؟ 😏 ذاكر وجاوب، وأنا هشجّعك من هنا',
  'سؤال مسابقة شغالة؟ 🤨 لا يا عم، أنا روبوت شريف… روح جاوب بنفسك'
];

/* the open questions for the brain's prompt, so it refuses them even asked in other words (owner 2026-12-11) */
export async function openQuestionLines(env, now = Date.now()) {
  const list = await openQuestions(env, now);
  return list.slice(0, 60).map(q => '- ' + q.text.replace(/\s+/g, ' ').slice(0, 160));
}

/* the reply when the last message asks an open competition's question, else null */
export async function cheatReply(env, text, page, now = Date.now(), rnd = Math.random) {
  const list = await openQuestions(env, now);
  const hit = list.find(q => asks(text, q));
  if (!hit) return null;
  const here = String(page || '').startsWith('/competition/' + hit.slug + '/');
  const pool = here ? HERE : AWAY;
  return { mood: here ? 'mischief' : 'smug', reply: pool[Math.floor(rnd() * pool.length)], cards: [], cheat: here ? 'here' : 'away' };
}
