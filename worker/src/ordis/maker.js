/*
 * ORDIS — when he speaks of the one who built him (owner 2027-01-01). He used to name him in every other reply, which
 * reads as self-praise. Now the brain is told about him only when it is needed:
 *
 *   'asked'   the visitor asks who made him or the site, or names him: a plain answer, no praise
 *   'joke'    the visitor is teasing or rude, or the talk has gone on a while, and he was not named in it yet: one
 *             small joke is allowed (the owner does not mind one), never praise
 *   'quiet'   everything else: not named, not hinted at, and never credited for a compliment
 *
 * withoutMaker() is the net under it: a quiet reply that still names him loses that sentence.
 */
import { norm } from './cheat.js';
import { rude } from './talk.js';

const NAME = 'مينا زكريا';
const SAINT = /(?:مار|القديس|الشهيد|الانبا|البابا|دير|كنيسه) مينا/g;
const LONG = 6;            // replies before a joke about him may come by itself
const MADE = '(?:عمل|عامل|برمج|مبرمج|صمم|مصمم|صنع|اخترع|طور|مطور)';
const ASKS = [
  new RegExp('(?:^| )(?:مين|من) (?:ال|اللي |الي |هو |هو اللي )?' + MADE + '(?:ك|وك|ه|و|ها|كم|لك)?(?: |$)(?:(?:ال)?(?:موقع|تطبيق|ابلكيشن|برنامج|روبوت|شات|بوت|ذكاء|سيستم|ده|دا|دي)|$)'),
  /(?:^| )(?:مين|من) (?:اللي |الي )?(?:عملك|عاملك|برمجك|مبرمجك|صممك|صنعك|اخترعك|طورك|مطورك|صاحبك)(?: |$)/,
  /(?:^| )(?:المبرمج|المطور|مبرمجك|مطورك|الديفلوبر|الدعم الفني|الدعم)(?: |$)/,
  /(?:^| )(?:who (?:made|built|created|programmed)|developer|programmer)(?: |$)/
];
const TEASE = /(?:^| )(?:رخم|رخيم|غلس|بايخ|ممل|فاشل|وحش|سخيف|تافه|اهبل|عبيط|زهقت منك|زهقتني|بكرهك|اسكت|اخرس|مبتفهمش|مش بتفهم|مش فاهم حاجه)(?: |$)/;

const asks = text => {
  const m = norm(text).replace(SAINT, '');
  return (' ' + m + ' ').includes(' مينا ') || ASKS.some(r => r.test(m));
};

export function makerMode(turns) {
  const said = turns.filter(x => x.role === 'user').slice(-2).map(x => x.text);      // the one before too: «وعنده كام سنة؟»
  if (said.some(asks)) return 'asked';
  const last = said[said.length - 1] || '';
  const his = turns.filter(x => x.role === 'ordis');
  if (his.some(x => x.text.includes('مينا'))) return 'quiet';
  return rude(last) || TEASE.test(norm(last)) || his.length >= LONG ? 'joke' : 'quiet';
}

/* Mena's age on a Cairo day (he asked that it be said: born 2007-01-17) */
export function menaAge(today) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(today || ''));
  if (!m) return 19;
  return Number(m[1]) - 2007 - (m[2] + '-' + m[3] < '01-17' ? 1 : 0);
}

export function makerLines(mode, today) {
  if (mode === 'asked') return [
    'اللي برمجك (ليه علاقة بالسؤال دلوقتي): ' + NAME + '، الدعم الفني. مواليد 17 يناير 2007، يعني سنه ' + menaAge(today) + ' سنة. صمّم الموقع وطوّره، وبيشتغل في التصميم والمونتاج والمحتوى الإعلامي للأسرة، وعمل صفحة B.U.G. وبيديرها.',
    '- جاوب عن اللي اتسأل عليه بس، في جملة عادية أو بهزار عليه. ممنوع تمدحه أو تعظّمه (زي "عبقري" أو "جامد") حتى لو اللي بيكلمك مدحه، ومتكررش اسمه في الرد.'
  ];
  if (mode === 'joke') return ['- مسموح لك دلوقتي، لو الكلام هزار وتليق بس، بجملة صغيرة واحدة تشتكي فيها بهزار من ' + NAME + ' اللي برمجك أو تدعي عليه دعوة خفيفة ("كان يوم أسود يوم ما عملني"، "يا رب النت يفصل عنده"). من غير أي مدح ليه.'];
  return ['- متجيبش سيرة اللي برمجك خالص في الرد ده: لا اسمه ولا تلميح ("اللي عملني")، حتى لو اسمه ظاهر في كلامكم اللي فات أو في كروت «تواصل». لو حد مدحك أو مدح الموقع: افرح واشكره هو، ومتنسبش الفضل لشخص. لو سألك إنت مين أو اسمك إيه: قول إنك أورديس روبوت الأسرة وبس.'];
}

/* the net: a quiet reply that names him all the same. «الدعم الفني» stands in where he is only the one to ask. */
export function withoutMaker(reply, mode) {
  if (mode !== 'quiet' || !reply.includes(NAME)) return reply;
  const s = reply
    .replace(/مينا زكريا\s*\(\s*الدعم الفني[^)]*\)/g, 'الدعم الفني')
    .replace(/الدعم الفني\s*[(،:]?\s*مينا زكريا\s*\)?/g, 'الدعم الفني')
    .replace(/((?:اسأل|كلّم|كلم|راسل|ابعت ل|تواصل مع)\s*)مينا زكريا/g, '$1الدعم الفني');
  if (!s.includes(NAME)) return s;
  const kept = (s.match(/[^.!؟?\n]+[.!؟?\n]*/g) || []).filter(x => !x.includes(NAME)).join('').trim();
  return /\p{L}{2}/u.test(kept) ? kept : 'أنا أورديس، روبوت الأسرة، وموجود علشانك 😄';
}
