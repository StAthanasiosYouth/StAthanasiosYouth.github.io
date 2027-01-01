/*
 * ORDIS — when he speaks of the one who built him (owner 2027-01-01). He used to name him in every other reply, which
 * reads as self-praise. Now the brain is told about him only when it is needed:
 *
 *   'asked'   the visitor asks straight out who made him or the site, or names him: his name, and always that a group
 *             of the family's servants worked on it, not one person (owner 2027-01-01, later the same day)
 *   'joke'    the visitor is teasing or rude, or the talk has gone on a while, and he was not named in it yet: one
 *             small joke about «اللي برمجني» is allowed, without the name, never praise
 *   'quiet'   everything else: never named. Who to ask for help is «الدعم الفني», with a button (people.js)
 *
 * withoutMaker() is the net under it: what still names him says «الدعم الفني» or «اللي برمجني», or loses that sentence.
 * The site's own credit (/about-site/) is not touched.
 */
import { norm } from './cheat.js';
import { rude } from './talk.js';

const NAME = 'مينا زكريا';
const SAINT = /(?:مار|القديس|الشهيد|الانبا|البابا|دير|كنيسه) مينا/g;
const LONG = 6;            // replies before a joke about him may come by itself
const MADE = '(?:عمل|عامل|برمج|مبرمج|صمم|مصمم|صنع|اخترع|طور|مطور)';
const ASKS = [
  new RegExp('(?:^| )(?:مين|من) (?:ال|اللي |الي |هو |هو اللي )?' + MADE + '(?:ك|وك|ه|و|ها|كم|لك)?(?: |$)(?:(?:ال)?(?:موقع|تطبيق|ابلكيشن|برنامج|روبوت|شات|بوت|ذكاء|سيستم|حوار|حاجات|شغل|كله|ده|دا|دي)|$)'),
  /(?:^| )(?:مين|من) (?:اللي |الي )?(?:عملك|عاملك|برمجك|مبرمجك|صممك|صنعك|اخترعك|طورك|مطورك|صاحبك)(?: |$)/,
  /(?:^| )(?:مين|من|اسم) (?:هو )?(?:ال)?(?:مبرمج|مطور|مصمم|ديفلوبر)(?:ك|ه)?(?: |$)/,
  /(?:^| )(?:الموقع|التطبيق|البرنامج|الحوار)(?: ده| دا)? (?:مين|من) (?:اللي )?(?:عمله|عامله|برمجه|صممه|مبرمجه|مصممه)(?: |$)/,
  /(?:^| )(?:who (?:made|built|created|programmed)|developer|programmer)(?: |$)/
];
const TEASE = /(?:^| )(?:رخم|رخيم|غلس|بايخ|ممل|فاشل|وحش|سخيف|تافه|اهبل|عبيط|زهقت منك|زهقتني|بكرهك|اسكت|اخرس|مبتفهمش|مش بتفهم|مش فاهم حاجه)(?: |$)/;

const OWN = /(?:^| )(?:انا|اسمي|معاك|معاكم) مينا(?: |$)/g;      // a visitor called Mena
const plain = text => norm(text).replace(SAINT, '').replace(OWN, ' ');
const whoMade = text => ASKS.some(r => r.test(plain(text)));
const asks = text => (' ' + plain(text) + ' ').includes(' مينا ') || whoMade(text);

export function makerMode(turns) {
  const said = turns.filter(x => x.role === 'user').slice(-2).map(x => x.text);      // the one before too: «وعنده كام سنة؟»
  if (said.some(asks)) return 'asked';
  const last = said[said.length - 1] || '';
  const his = turns.filter(x => x.role === 'ordis');
  if (his.some(x => /مينا|برمجني|عملني/.test(x.text))) return 'quiet';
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
    '- لو سأل مين عمل الموقع أو عملك: قول إن مجموعة من خدام الأسرة اشتغلوا عليه مع بعض مش شخص واحد، واللي صمّمه وبرمجه منهم ' + NAME + '. الاتنين في نفس الرد دايمًا. لو عايز يكلمه: ⟦who:support⟧.',
    '- جاوب عن اللي اتسأل عليه بس، في جملة عادية أو بهزار عليه. ممنوع تمدحه أو تعظّمه (زي "عبقري" أو "جامد") حتى لو اللي بيكلمك مدحه، ومتكررش اسمه في الرد.'
  ];
  if (mode === 'joke') return ['- مسموح لك دلوقتي، لو الكلام هزار وتليق بس، بجملة صغيرة واحدة تشتكي فيها بهزار من "اللي برمجني" أو تدعي عليه دعوة خفيفة ("كان يوم أسود يوم ما عملني"، "يا رب النت يفصل عنده"). من غير اسمه ومن غير أي مدح ليه.'];
  return ['- متقولش اسم اللي برمجك ولا تجيب سيرته من نفسك، حتى لو اسمه ظاهر في كلامكم اللي فات. لو الكلام لمس مين ورا الموقع من غير سؤال مباشر: "مجموعة من خدام وشباب الأسرة". اللي محتاج مساعدة يكلم «الدعم الفني» (كده، من غير اسم) ⟦who:support⟧. لو حد مدحك أو مدح الموقع: افرح واشكره هو، ومتنسبش الفضل لشخص. لو سألك إنت مين أو اسمك إيه: قول إنك أورديس روبوت الأسرة وبس.'];
}

/* the net. last: what the person just said; people: the site's directory, so a team's list that has him in it stays whole */
const HELP = /الدعم|اسأل|إسأل|كلّم|كلم|راسل|ابعت|تواصل|ارجع ل|يساعدك|هيساعد/;
const TEAM = 'وده شغل مجموعة من خدام الأسرة مع بعض، مش شخص واحد 💙';
export function withoutMaker(reply, mode, { last = '', people = [] } = {}) {
  if (mode === 'asked') return whoMade(last) && !/مجموع|خدام|فريق/.test(reply) ? reply.replace(/\s+$/, '') + ' ' + TEAM : reply;
  if (!reply.includes(NAME)) return reply;
  const others = people.map(p => p.name).filter(n => n && n !== NAME);
  const kept = (reply.match(/[^.!؟?\n]+[.!؟?\n]*/g) || []).map(x => {
    if (!x.includes(NAME) || others.some(n => x.includes(n)) || /مسؤول|مسئول|مسؤل/.test(x)) return x;
    if (HELP.test(x)) return x.replace(new RegExp(NAME + '\\s*\\(?\\s*(?:من )?الدعم الفني\\s*\\)?', 'g'), NAME).replace(new RegExp('ل' + NAME, 'g'), 'للدعم الفني').split(NAME).join('الدعم الفني');
    return mode === 'joke' ? x.replace(new RegExp('ل' + NAME, 'g'), 'للي برمجني').split(NAME).join('اللي برمجني').replace(/اللي برمجني (?:هو )?اللي (?:برمجني|عملني)/g, 'اللي برمجني') : '';
  }).join('').trim();
  return /\p{L}{2}/u.test(kept) ? kept : 'أنا أورديس، روبوت الأسرة، وموجود علشانك 😄';
}
