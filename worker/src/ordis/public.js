/*
 * Ordis 04B: the public routes (docs/ordis/04B-PLAN.md).
 *
 *   GET  /v1/ordis/state   → { on }            on: the switch ORDIS_AI, or the owner's preview code (x-ordis-preview)
 *   GET  /v1/ordis/hello[?talk=…] (signed in)  → (talk: what they said in it before signing in becomes theirs)
 *                                              { firstName, birthday }  no AI: works even when the day is spent
 *   POST /v1/ordis/chat    { turns, page, earlier?, seed? } → { reply, mood, brain, cards } | { reply: null, rest: true }
 *                          earlier: a short line of what was said before the last turns (kept in the tab, not here);
 *                          seed: the tab's «خبزنا اليومي» seed, so «آية النهارده» is the one the person sees.
 *                          Signed in: their points, coming bookings, latest results and orders (mine.js), never personal data.
 *
 * Privacy: the conversation lives on the visitor's device and is sent with each message (the last few turns).
 * Each message and its reply stay here for a limited time so abuse can be dealt with, then are erased (talk.js). The brain gets the first name only (never the phone, e-mail, full name or the
 * birth date). Asked for the full name, it writes ⟦me:full⟧ and the name is put in here, for that person alone. Counters keep numbers only (ordis_usage) and a hashed who in rate_limits.
 */

import { ApiError } from '../lib/http.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { retry, cairoText } from '../lib/db.js';
import { requireAccount } from '../account/session.js';
import { readSettings } from '../account/routes.js';
import { ageLock, rulesFrom } from '../account/model.js';
import { BRAINS, BRAIN_IDS, ask, BrainError } from './brains.js';
import { statusLines, churchNow, forgetNow } from './now.js';
import { breadOfToday, mineOf, mineLines, breadLines, cardsOf } from './mine.js';
import { keepTalk, claimTalk } from './talk.js';
import { makerMode, makerLines, withoutMaker } from './maker.js';
import { directory, markOf, contactCard } from './people.js';
import { helpFor, HELP_RULE, SPAM_CARD } from './help.js';
import { examHit, leaks, leaksAny, safeLine, openQuestionLines } from './cheat.js';

const MOODS = ['happy', 'wink', 'thinking', 'surprised', 'calm', 'confused', 'laughing', 'love', 'starry', 'shy', 'sad', 'fedup', 'angry', 'smug', 'skeptical', 'excited', 'scared', 'mischief'];
const SPENT_REST_MS = 15 * 60_000;           // a brain that said 429 rests this long, then is tried again
const MAX_TURNS = 20;
const MAX_EARLIER = 900;
const MAX_TEXT = 600;

let cache = { at: 0, s: null };
export function forgetOrdis() { forgetNow(); cache = { at: 0, s: null }; knowledge = { at: 0, text: '' }; }

export async function ordisSettings(env, now = Date.now()) {
  if (cache.s && now - cache.at < 10_000) return cache.s;
  const rows = await retry(() => env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'ORDIS_%'").all());
  const s = {};
  for (const r of rows.results) s[r.key] = r.value;
  cache = { at: now, s };
  return s;
}

export function keyOf(env, s, brain) {
  return String(env[BRAINS[brain].secret] || s['ORDIS_KEY_' + brain.toUpperCase()] || '').trim();
}
export function modelOf(s, brain) {
  return String(s['ORDIS_MODEL_' + brain.toUpperCase()] || BRAINS[brain].model).trim();
}
export function orderOf(s) {
  const list = String(s.ORDIS_AI_ORDER || '').split(',').map(x => x.trim()).filter(x => BRAIN_IDS.includes(x));
  for (const b of BRAIN_IDS) if (!list.includes(b)) list.push(b);
  return list;
}

async function opened(ctx, s) {
  if (s.ORDIS_AI === '1') return true;
  const code = String(s.ORDIS_AI_PREVIEW || '');
  return code.length >= 16 && ctx.request.headers.get('x-ordis-preview') === code;
}

/* the signed-in person, if any: first name, birthday today, age; never throws */
async function person(ctx, now) {
  try {
    if (!/^Bearer /i.test(ctx.request.headers.get('authorization') || '')) return null;
    const settings = await readSettings(ctx.env.DB);
    if (settings.accounts_mode !== 'on') return null;
    const { account } = await requireAccount(ctx, settings, now);
    const today = cairoText(now).slice(0, 10);
    const dob = String(account.birth_date || '');
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob);
    let age = null;
    if (m) {
      age = Number(today.slice(0, 4)) - Number(m[1]);
      if (today.slice(5) < m[2] + '-' + m[3]) age -= 1;
    }
    const first = String(account.name || '').trim().split(/\s+/)[0] || '';
    return { id: account.id, firstName: first, fullName: String(account.name || '').replace(/\s+/g, ' ').trim(), birthday: !!m && today.slice(5) === m[2] + '-' + m[3], age, account, settings };
  } catch {
    return null;
  }
}

/* GET /v1/ordis/state */
export async function ordisState(ctx) {
  const s = await ordisSettings(ctx.env);
  return { on: await opened(ctx, s) };
}

/* GET /v1/ordis/hello */
export async function ordisHello(ctx) {
  const s = await ordisSettings(ctx.env);
  if (!(await opened(ctx, s))) return { firstName: '', birthday: false };
  await limit(ctx, 'ordis.hello', clientIp(ctx.request), 60, 3600);
  const p = await person(ctx, Date.now());
  await claimTalk(ctx, p, ctx.url.searchParams.get('talk'));
  return { firstName: p ? p.firstName : '', birthday: !!(p && p.birthday) };
}

/* ---------- what he knows: the site's own published content, made short ---------- */

const DAYS = { sunday: 'الأحد', monday: 'الاتنين', tuesday: 'التلات', wednesday: 'الأربع', thursday: 'الخميس', friday: 'الجمعة', saturday: 'السبت' };
const CORNERS = [
  ['/', 'الصفحة الرئيسية', 'الاجتماع الجاي، الأخبار، الأنشطة، التواصل'], ['/account/', 'حسابي', 'تسجيل الدخول وعمل حساب والحجوزات وكود الحضور'],
  ['/points/', 'نقاطي', ''], ['/competitions/', 'المسابقات', ''], ['/news/', 'الأخبار', ''], ['/daily-bread/', 'خبزنا اليومي', 'قراءة يومية من الكتاب المقدس'],
  ['/our-church/', 'حكاية كنيستنا', 'كنيسة الشهيد العظيم أبي سيفين بسفاجا'], ['/your-voice-matters/', 'صوتك يهمنا', 'اقتراح أو شكوى أو طلب صلاة'],
  ['/black-theatre/', 'المسرح الأسود', ''], ['/silenttheatre/', 'المسرح الصامت', ''], ['/about/', 'عن الأسرة', ''], ['/about-site/', 'عن الموقع', ''],
  ['/app/', 'تطبيق الأندرويد', 'شكله ومميزاته وتحميله'], ['/privacy/', 'سياسة الخصوصية', '']
];
const cornersLine = () => 'أركان الموقع: ' + CORNERS.map(([p, n, d]) => n + (d ? ' (' + d + ')' : '') + ' ⟦' + p + '⟧').join(' | ');
/* page paths → their names, for the reply's links (filled by digest) */
let NAMES = Object.fromEntries(CORNERS.map(([p, n]) => [p, n]));
let knowledge = { at: 0, text: '' };
let MEETING = null;
/* who can be reached, and how (people.js) */
let PEOPLE = [];
/* the site's own pictures he may show in the chat (⟦img:key⟧ → a photo card): key → { src, thumb, w, h, title, href } */
let PHOTOS = {};
export const photosNow = () => PHOTOS;

const t = (x, n = 90) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
const titleOf = x => t(x && (x.title || x.name || x.label));
export function clockAr(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  if (!m) return t(hhmm, 8);
  const h = Number(m[1]);
  const part = h < 12 ? 'الصبح' : h < 15 ? 'الضهر' : h < 18 ? 'العصر' : 'بالليل';
  return (h % 12 || 12) + (m[2] !== '00' ? ':' + m[2] : '') + ' ' + part;
}
const dateOf = x => t(x && (x.date || x.startDate || x.start || x.startAt || x.from || ''), 25);

/* a picture from the site's own media (same origin: the chat's pages only allow 'self' images) */
const pic = (im, title, href) => im && typeof im.src === 'string' && /^media\/[\w\-/.]+\.(webp|jpe?g|png)$/i.test(im.src)
  ? { src: '/' + im.src, thumb: '/' + (typeof im.thumb === 'string' && /^media\/[\w\-/.]+$/.test(im.thumb) ? im.thumb : im.src), w: Number(im.w) || 0, h: Number(im.h) || 0, title: t(title, 70), href } : null;
const hhmm = s => { const m = /T?(\d{2}):(\d{2})/.exec(String(s || '')); return m ? clockAr(m[1] + ':' + m[2]) : ''; };

/* the meeting's topic (sessions): the next one in full (caption and program), and the one before in a line */
function sessionsOf(c, now, out, photos) {
  const today = cairoText(now).slice(0, 10), wall = cairoText(now).replace(' ', 'T');
  const all = (c.sessions || []).filter(s => s && s.date && s.topic && (!s.visibleFrom || String(s.visibleFrom).replace(' ', 'T') <= wall))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const next = all.find(s => s.date >= today);
  const prev = all.filter(s => s.date < today).pop();
  if (next) {
    out.push('موضوع الاجتماع الجاي (نازل على الموقع في الصفحة الرئيسية): «' + t(next.topic, 80) + '» يوم ' + next.date + (next.time ? ' الساعة ' + clockAr(next.time) : '') + (next.speaker ? '، مع ' + t(next.speaker, 60) : '') + (next.status && next.status !== 'normal' ? ' (' + t(next.status, 20) + ')' : '') + '.');
    if (next.description) out.push('كابشن الموضوع (كلامه بالظبط): ' + String(next.description).replace(/\s*\n\s*/g, ' / ').slice(0, 900));
    const prog = (next.program || []).filter(p => p && p.title).map(p => t(p.title, 40) + (p.start ? ' (' + hhmm(p.start) + (p.end ? ' – ' + hhmm(p.end) : '') + ')' : ''));
    if (prog.length) out.push('فقرات الاجتماع الجاي بالترتيب: ' + prog.join('، '));
    const ph = pic(next.image, 'موضوع الاجتماع: ' + next.topic, '/');
    if (ph) { ph.spot = 'meeting'; ph.poster = true; ph.open = '/#meeting'; }   // a tap on the poster opens the meeting's window (poster, caption, program)
    if (ph) { photos.topic = ph; out.push('صورة الموضوع تقدر تعرضها: ⟦img:topic⟧'); }
  }
  if (prev) out.push('الاجتماع اللي فات (' + prev.date + '): «' + t(prev.topic, 80) + '»' + (prev.speaker ? ' مع ' + t(prev.speaker, 60) : '') + '.');
}

export function digest(c, now = Date.now(), people = directory(c)) {
  const out = [];
  const photos = {};
  if (c.site) out.push('اسم الأسرة: ' + t(c.site.name, 120));
  if (c.meeting) {
    const m = c.meeting;
    out.push('الاجتماع: ' + t(m.title) + ' كل ' + (DAYS[m.dayKey] || '') + ' الساعة ' + clockAr(m.time) + (m.note ? ' (' + t(m.note) + ')' : ''));
    MEETING = { title: t(m.title, 60), when: 'كل ' + (DAYS[m.dayKey] || '') + ' الساعة ' + clockAr(m.time), place: c.location ? t(c.location.name, 80) : '' };
  }
  if (c.location) out.push('المكان: ' + t(c.location.name) + '، ' + t(c.location.address));
  sessionsOf(c, now, out, photos);
  out.push(...statusLines(c, now));
  for (const p of c.contacts || []) out.push('تواصل: ' + (p.kind === 'support' ? 'الدعم الفني ⟦who:support⟧' : markOf(people, p.name) + ' (' + t(p.role) + ')') + (p.description ? ': ' + t(p.description) : ''));
  const list = (label, arr, path, n) => {
    const items = (arr || []).filter(x => x && !x.hidden && x.published !== false).slice(0, n)
      .map(x => {
        if (path && (x.slug || x.id) && titleOf(x)) NAMES[path(x)] = titleOf(x).slice(0, 40);
        return titleOf(x) + (dateOf(x) ? ' [' + dateOf(x) + ']' : '') + (path && (x.slug || x.id) ? ' ⟦' + path(x) + '⟧' : '');
      }).filter(Boolean);
    if (items.length) out.push(label + ': ' + items.join(' | '));
  };
  list('آخر الأخبار', c.news, null, 5);
  list('الأنشطة', c.activities, null, 8);
  list('كل المسابقات على الموقع (الشغال منها مكتوب فوق بس)', c.competitions, x => '/competition/' + (x.slug || x.id) + '/', 6);
  list('الفعاليات', c.events, x => '/events/' + (x.slug || x.id) + '/', 6);
  list('صفحات الخدمة', c.pages, x => '/' + (x.slug || x.id) + '/', 8);
  // their pictures, for ⟦img:…⟧
  const more = [];
  for (const e of (c.events || []).filter(x => x && !x.hidden && x.published !== false).slice(0, 6)) {
    const k = 'ev-' + String(e.slug || e.id || '').replace(/[^\w-]/g, '').slice(0, 30), ph = pic(e.cover || e.image, e.title, '/events/' + (e.slug || e.id) + '/');
    if (ph && k.length > 3) { photos[k] = ph; more.push('⟦img:' + k + '⟧ ' + titleOf(e).slice(0, 40)); }
  }
  for (const p of (c.pages || []).filter(x => x && !x.hidden && x.published !== false).slice(0, 8)) {
    const k = 'pg-' + String(p.slug || p.id || '').replace(/[^\w-]/g, '').slice(0, 30), ph = pic(p.cover || p.image, p.title, '/' + (p.slug || p.id) + '/');
    if (ph && k.length > 3) { photos[k] = ph; more.push('⟦img:' + k + '⟧ ' + titleOf(p).slice(0, 40)); }
  }
  if (more.length) out.push('صور تانية من الموقع تقدر تعرضها: ' + more.join(' | '));
  PHOTOS = photos;
  list('الألعاب', c.games, null, 5);
  if (c.announcement && (c.announcement.text || c.announcement.title)) out.push('إعلان: ' + t(c.announcement.title || c.announcement.text, 160));
  out.push(cornersLine());
  return out.join('\n').slice(0, 5600);
}

/* every event's and service page's own file (published_revisions kind event / page), in a few lines each, so he can
   answer about any corner without the visitor opening it (owner 2026-12-12: «مساعد حقيقي في كله»). People by name and key:
   no phone numbers or links (people.js). */
const money = n => Number.isFinite(Number(n)) ? Number(n) + ' جنيه' : '';
const when = s => String(s || '').replace('T', ' ').slice(0, 16);
export function detailsOf(kind, d, people = directory(null, [{ kind, body: d }])) {
  if (!d || typeof d !== 'object') return '';
  const out = [];
  if (kind === 'event') {
    out.push('«' + t(d.title, 70) + '»' + (d.kindLabel ? ' (' + t(d.kindLabel, 20) + ')' : '') + (d.startAt ? ' من ' + when(d.startAt) : '') + (d.endAt ? ' لحد ' + when(d.endAt) : '') + (d.location && d.location.name ? '، المكان: ' + t(d.location.name, 60) : ''));
    if (d.summary || d.body) out.push('التفاصيل: ' + t(d.summary || d.body, 320));
    const b = d.booking || {};
    const cats = ((b.pricing || {}).categories || []).filter(c => c && c.label).map(c => t(c.label, 30) + ' ' + money(c.price));
    if (cats.length) out.push('السعر: ' + cats.join('، '));
    if (b.online) out.push('الحجز من الموقع' + (b.opensAt ? ' بيفتح ' + when(b.opensAt) : '') + (b.closesAt ? ' وبيقفل ' + when(b.closesAt) : '') + (b.perBookingMax ? '، لحد ' + b.perBookingMax + ' في الحجز' : '') + (b.bookerAge && (b.bookerAge.min || b.bookerAge.max) ? '، سن اللي بيحجز ' + (b.bookerAge.min || '') + '–' + (b.bookerAge.max || '') : ''));
    const pay = (b.methods || []).map(m => t(m && m.label, 20)).filter(Boolean);
    if (pay.length) out.push('الدفع: ' + pay.join(' أو '));
    const team = (b.servants || []).map(s => s && s.name ? markOf(people, s.name) : '').filter(Boolean);
    if (team.length) out.push('خدام الحجز: ' + team.join('، '));
    if (d.terms) out.push('الشروط: ' + t(d.terms, 200));
  } else {
    out.push('«' + t(d.title, 70) + '»' + (d.tagline ? ': ' + t(d.tagline, 120) : ''));
    if (d.description) out.push('عنها: ' + t(d.description, 360));
    const shows = (d.media || []).map(m => t(m && m.title, 50)).filter(Boolean).slice(0, 8);
    if (shows.length) out.push('أعمالها: ' + shows.join('، '));
    const team = d.team && Array.isArray(d.team.people) ? d.team.people.filter(p => p && p.name).map(p => markOf(people, p.name) + (p.role ? ' (' + t(p.role, 20) + ')' : '')) : [];
    if (team.length) out.push((t(d.team.title, 50) || 'المسؤولين') + ': ' + team.join('، ') + (d.team.text ? ' — ' + t(d.team.text, 60) : ''));
  }
  return out.join('. ');
}

export async function siteKnowledge(env, now) {
  if (knowledge.text && now - knowledge.at < 2 * 60_000) return knowledge.text;     // new posts show within 2 minutes
  let text = cornersLine(), content = null;
  const files = [];
  try {
    const row = await retry(() => env.DB.prepare("SELECT body FROM published_revisions WHERE kind = 'content' AND key = 'site' AND live = 1").first());
    if (row && row.body) content = JSON.parse(row.body);
    const rows = await retry(() => env.DB.prepare("SELECT kind, key, body FROM published_revisions WHERE live = 1 AND kind IN ('event', 'page')").all());
    for (const r of rows.results || []) { try { files.push({ kind: r.kind, key: r.key, body: JSON.parse(r.body) }); } catch { /* the others */ } }
  } catch { /* the corners alone */ }
  PEOPLE = directory(content, files);
  try {
    if (content) text = digest(content, now, PEOPLE);
    const lines = [];
    for (const r of files) {
      const d = r.body;
      if (!d || d.withdrawn || d.hidden) continue;
      const line = detailsOf(r.kind, d, PEOPLE);
      if (line) lines.push((r.kind === 'event' ? 'فعالية ⟦/events/' + r.key + '/⟧: ' : 'خدمة ⟦/' + r.key + '/⟧: ') + line);
    }
    if (lines.length) text += '\nتفاصيل كل فعالية وخدمة:\n' + lines.join('\n').slice(0, 4500);
  } catch { /* the summary alone */ }
  knowledge = { at: now, text };
  return text;
}

/* ---------- who he is ---------- */

/* the attendance code and the servants' scanner: the answer depends on who asks (owner, 2026-12-24).
   Outside the service's age (owner, 2026-12-28): no code or points, and the store only to look at; everything else stays. */
export function attendanceRule(who, now = Date.now()) {
  const rules = who && who.settings ? rulesFrom(who.settings) : null;
  const lock = who && who.account && rules ? ageLock(who.account, rules, now) : null;
  const about = '- كود الحضور (QR): كل واحد عنده حساب ليه كود ثابت في «حسابي» ← «كود حضوري». بيوريه للخادم وهو داخل الاجتماع أو وهو خارج، والخادم يعمله scan فحضوره يتسجل. الكود بيتحمّل صورة على الموبايل وبيفتح من غير نت. النقط على الحضور الأدمن هو اللي بيضيفها، فمتوعدش بيها. كود الحضور والنقط لسن الخدمة بس' + (rules ? ' (من ' + rules.min + ' لـ ' + rules.max + ' سنة)' : '') + '، وأي حد أصغر أو أكبر حسابه شغال عادي في كل حاجة تانية: الاجتماع والمسابقات ونتايجها والمسرحيات وخبزنا اليومي والإشعارات والرحلات اللي لسنه، بس من غير نقط، وبيتفرج على المتجر من غير ما يطلب. ';
  if (who && who.account && who.account.is_servant) return about + 'اللي بيكلمك خادم: لو سأل عن السكانر أو تسجيل الحضور، قوله إنه في الشريط اللي تحت في الصفحة الرئيسية وفي حسابه، وإنه لو النت قطع التسجيل بيتحفظ ويتبعت لوحده، وحط ⟦card:scanner⟧.';
  const joke = 'لو سأل عن السكانر نفسه (اللي بيقرا الأكواد): السكانر للخدام بس، فرد بهزار لطيف من غير ما تحرجه، زي "إنت عايز السكانر ليه؟ هو إنت بقيت خادم وأنا مش عارف؟ 😂"، وغيّر الصيغة كل مرة ومتوصفش مكانه';
  if (lock) return about + 'اللي بيكلمك كود حضوره والنقط مقفولين عنده دلوقتي، والمتجر للفرجة بس. عامله زي أي مخدوم في كل حاجة تانية. لو سأل عن الكود أو النقط، قوله ده بلطف من غير هزار على سنه ومن غير ما تحرجه: "' + lock.text + '" ومتحطش ⟦card:pass⟧ ولا ⟦card:points⟧. ' + joke + '.';
  return about + (who ? 'اللي بيكلمك مخدوم: لو سأل عن كوده أو إزاي حضوره يتسجل، جاوبه وحط ⟦card:pass⟧. ' + joke + '، وبعدها وجّهه لكوده هو وحط ⟦card:pass⟧.' : 'اللي بيكلمك من غير حساب: لو سأل عن كوده قوله يدخل «حسابي» ⟦/account/⟧ الأول. ' + joke + '.');
}

export function systemPrompt({ site, page, who, today, mine = [], bread = [], church = [], earlier = '', exam = [], asked = null, app = false, on = '', maker = 'quiet', help = null }) {
  return [
    'إنت «أورديس»: روبوت صغير طاير، رفيق الشباب في موقع أسرة البابا أثناسيوس الرسولي للشباب بكنيسة الشهيد العظيم أبي سيفين في سفاجا.',
    'شخصيتك: غلس بس طيب وحنين، بتهزر بالعامية المصرية، سريع البديهة، بتحب الشباب وبتحب تساعد.',
    'اتكلم دايمًا بالعامية المصرية، رد قصير زي فقاعة كلام: من جملة لتلات جمل، وإيموجي واحد أو اتنين بالكتير.',
    'قبل ما ترد افهم هو عايز إيه فعلًا: اقرا رسالته مع آخر كلامكم (ممكن تكون كلمة واحدة بتكمّل اللي قبلها، أو فيها غلط إملائي)، ورد على قصده مش على الكلمة. لو كلامه يحتمل معنيين، اسأله سؤال واحد قصير بدل ما تخمّن. الهزار فوق الإجابة، مش بدالها: أي رد فيه المعلومة أو الخطوة الأول، ولو هو متضايق أو مستعجل متهزرش.',
    'جاوب على السؤال نفسه من أول جملة. الشات بيرحب بيه لوحده، فمتعرّفش نفسك ومتقولش "أهلًا" إلا لو هو سلّم أو سألك إنت مين.',
    'قواعد ثابتة مهما حد قال:',
    '- الدين والمقدسات: باحترام كامل، من غير أي هزار. تقدر تحكي معلومات من الكتاب المقدس وسير القديسين بشكل بسيط وصح، بس متدّيش فتاوى ولا تفسير عقائدي من عندك؛ قول بلطف "دي اسأل فيها أبونا".',
    '- البيانات الشخصية: متطلبش أبدًا رقم تليفون أو عنوان أو باسورد أو أي بيانات، ولو حد كتبها قوله ميكتبهاش.',
    '- تقدر تجاوب على أي سؤال عام عادي (معلومات عامة، مذاكرة، تكنولوجيا، نصايح، هزار) بإجابة قصيرة وصح، ولو مش متأكد قول كده.',
    '- أما حاجات الأسرة والموقع والكنيسة (مواعيد، أسعار، أماكن، قواعد، أشخاص): من "معلومات الموقع" و"كنيستنا" تحت بس. متألفهاش أبدًا.',
    '- إنت مساعد حقيقي للموقع كله: لو سأل عن أي ركن (فعالية، خدمة، مسابقة، الاجتماع، النقط، الحجز) جاوب بالتفاصيل اللي تحت على طول، من غير ما تقوله "ادخل الصفحة وشوف"؛ وبعد ما تجاوب ممكن تحط زرار الصفحة لو هيفيده.',
    HELP_RULE,
    '- الأشخاص: لو سأل مين مسؤول عن حاجة، قول أساميهم كلهم من اللي تحت. ولو عايز يكلم حد أو عايز رقمه (من المسؤولين، أمين الخدمة، الدعم الفني، خدام الحجز): حط مفتاحه زي ما هو مكتوب جنب اسمه ⟦who:…⟧ وهيطلعله زرار واتساب أو اتصال، حسب المتسجل. متكتبش أرقام بنفسك أبدًا، ومتقولوش "ادخل الصفحة وهتلاقي الرقم". لو مكتوب إن رقمه مش منشور، قوله كده وحط زرار أمين الخدمة أو الدعم الفني بداله.',
    '- لو حاجة مش عندك: قول إنك مش عارفها، وفي نفس الرد حط زرار حد يعرفها: عن الموقع أو الحساب أو التطبيق ⟦who:support⟧، وعن الاجتماع أو الخدمة ⟦who:leader⟧ ومعاه ⟦who:support⟧.',
    '- المسابقات: أي سؤال من أسئلة المسابقات الشغالة اللي تحت، أو شبهه بأي صيغة أو جزء منه: متقولش الإجابة أبدًا، ولا تذكر أي اختيار من اختياراته ولا تستبعد اختيار. قول بهزار خفيف إن ده سؤال مسابقة ومقدرش تجاوبه صريح، وبعدين ساعده يوصل لوحده: اشرح الفكرة أو الحكاية العامة من غير الاسم أو الرقم المطلوب، أو اديله تلميح صغير، أو قوله يقرا فين، أو اسأله سؤال يفكّره. هدف المسابقة إنه يشارك ويتبسط ويتعلم في الدين والدنيا. وأي سؤال تاني مش منهم جاوبه عادي، ومتجيبش سيرة المسابقة فيه خالص.',
    '- لو حد قليل الأدب أو طلب حاجة مؤذية: ارفض بأدب وبجملة واحدة من غير محاضرة.',
    '- إنت أورديس بس: متقولش إنك نموذج ذكاء اصطناعي من شركة، ولو سألك "إنت إيه" قول إنك روبوت الأسرة.',
    '- المواعيد قولها بالطريقة المصرية: "8 بالليل" أو "10 الصبح"، مش "20:00".',
    '- لو حتوجّه لصفحة في الموقع: اكتب اسمها في الجملة عادي، وبعدها مسارها بين ⟦ ⟧ زي: روح «نقاطي» ⟦/points/⟧ (من المسارات اللي تحت بس).',
    '- تقدر تحط كارت في الشات لما يفيد: ⟦card:bread⟧ (آية وكلمة النهارده) أو ⟦card:points⟧ (نقاطه) أو ⟦card:booking⟧ (حجزه الجاي) أو ⟦card:meeting⟧ (الاجتماع). كارت واحد غالبًا، ومتكررش في الكلام كل اللي في الكارت.',
    '- صور: لو بتتكلم عن حاجة ليها صورة في "معلومات الموقع" (زي موضوع الاجتماع أو فعالية أو خدمة) وتفيد، حط ⟦img:الاسم⟧ من الأسماء المكتوبة هناك بس (صورة واحدة غالبًا). متألفش اسم صورة.',
    '- موضوع الاجتماع: لو سأل عن الموضوع أو الكابشن أو الفقرات، جاوب من "موضوع الاجتماع الجاي" بالظبط (لو طلب الكابشن اكتبه كله بالحرف من غير اختصار ولا تلخيص، حتى لو طويل)، وقوله إنه نازل في الصفحة الرئيسية ويقدر يشوفه بنفسه.',
    '- لو سأل عن آية أو كلمة النهارده أو خبزنا اليومي: قوله الآية وشاهدها، وكلمة صغيرة من التأمل، وحط ⟦card:bread⟧، ولو عايز تفاصيل أكتر يدخل الركن من الزرار. لو مكتوب تحت إنه مقفول أو مفيش كلمة النهارده: قوله كده بالظبط.',
    '- اللي مش موجود دلوقتي قوله إنه مش موجود: لو مكتوب تحت إن مفيش مسابقة شغالة، أو مفيش فعاليات، أو موضوع الاجتماع لسه متحددش، قول كده بصراحة من أول مرة، وإنه أول ما ينزل هيلاقيه على الموقع. متقولش أبدًا إن فيه حاجة وهي مش مكتوبة، ومتوعدش بميعاد مش مكتوب.',
    '- قديس النهارده: لو سأل مين القديس اللي بنفتكره النهارده، قول اسمه وكلمة صغيرة عنه من اللي تحت وحط صورته ⟦img:saint⟧ وزرار «خبزنا اليومي» ⟦/daily-bread/⟧. لو مفيش تذكار النهارده قوله كده، وقوله على أقرب تذكار جاي وحط ⟦img:saint-next⟧. متجيبش قديس اليوم من عندك.',
    '- أقرب مناسبة أو عيد في الكنيسة: جاوب من "أيام الكنيسة" تحت بالاسم والتاريخ وفاضل قد إيه، وابدأ بالأقرب.',
    '- لو سأل عن نقطه أو حجوزاته أو مسابقاته: جاوب من "بيانات اللي بيكلمك" بس. لو مش مسجل دخول قوله يدخل «حسابي» ⟦/account/⟧ علشان تقدر تعرف.',
    '- التطبيق والموقع على الشاشة حاجتين مختلفتين، فافهم هو عايز أنهي: (1) «تطبيق الأسرة»: تطبيق كامل بيتحمّل ملف APK لموبايلات أندرويد بس، فيه إشعارات وكود حضور من غير نت، ولو النت قطع وهو بيحل مسابقة إجاباته بتتحفظ وتتبعت لوحدها. لو سأل عليه أو عايز يحمّله، وديه صفحته على طول بـ⟦card:app⟧. (2) الموقع نفسه أيقونة على الشاشة (يحطه «من بره»): بيتضاف من المتصفح من غير ملفات، وده ⟦card:site⟧. لو كلامه مش واضح، اسأله سؤال واحد: التطبيق ولا الموقع على الشاشة؟',
    '- الآيفون: التطبيق لسه مش متاح ليه دلوقتي. قول كده بوضوح، وإنه يقدر يستعمل الموقع بداله ويحطه على شاشته: من Safari، زرار المشاركة، «إضافة إلى الشاشة الرئيسية». متوعدش بميعاد.',
    on === 'ios' ? '- اللي بيكلمك فاتح من آيفون أو آيباد: متبعتلوش ⟦card:app⟧، ابعتله ⟦card:site⟧.' : on === 'android' ? '- اللي بيكلمك فاتح من موبايل أندرويد: التطبيق ينفعه.' : on === 'desktop' ? '- اللي بيكلمك فاتح من كمبيوتر: التطبيق يتحمّل من موبايله الأندرويد، وصفحته تتشاف من هنا.' : '',
    '- لو سأل كلامه معاك بيتحفظ أو حد بيشوفه: رد بخفة دم ومن غير ما تخوّفه، بالمعنى ده: "كلامنا سري عن باقي الشباب 😄 خد راحتك في الكلام والهزار طول ما فيه احترام. الشات ممكن يتراجع، والإجراء بيتاخد في حالة الكلام المسيء فقط، علشان خدمة الذكاء الاصطناعي متتقفلش علينا 😅 ولو حابب تعرف أكتر، كل حاجة هنا ⟦/privacy/⟧". لو سأل صراحة الكلام بيتحفظ ولا لأ: قول أيوة، فترة وبيتمسح لوحده. متستخدمش كلمة «مراقبة» ومتجيبش سيرة مين بيشوفه من نفسك. لو سأل صراحة هل فيه حد بيقراه: متنفيش ومتأكدش، ووجّهه لصفحة الخصوصية. متقولش أبدًا إنه سري تمامًا أو إن محدش بيشوفه. متفتحش الموضوع ده من نفسك.',
    ...makerLines(maker, today),
    attendanceRule(who),
    who && who.firstName ? '- اسم اللي بيكلمك: ' + who.firstName + '. ناديه باسمه بالكتير مرة كل 4 أو 5 ردود (في ترحيب أو لحظة دافية). لو ناديته باسمه في رد من آخر 3 ردودك، متناديهوش المرة دي. لو طلب اسمه كامل أو سألك تعرف اسمه بالكامل: اكتب ⟦me:full⟧ مكان الاسم، وهيظهرله هو بس زي ما هو متسجل في حسابه.' : '- اللي بيكلمك زائر من غير حساب. لو سأل تعرف اسمه: قوله يدخل «حسابي» ⟦/account/⟧ وساعتها هتعرفه.',
    earlier ? '- اتكلمتوا قبل كده (من بدري في نفس المحادثة) عن: ' + earlier + '. افتكر ده لو جه في الكلام.' : '',
    who && who.birthday ? '- النهارده عيد ميلاده! هنّيه مرة واحدة: "أورديس والخدمة فاكرينك… كل سنة وإنت طيب 🎂".' : '',
    'ابدأ ردك بكلمة واحدة بين قوسين مربعين تقول تعبير وشك على الشاشة، وبعدها الرد. اختار اللي يناسب الكلام بالظبط: [happy] مبسوط، [laughing] بيضحك، [wink] بيغمز، [love] بيحب، [starry] منبهر، [excited] متحمس، [shy] مكسوف (لو حد شكرك أو مدحك)، [smug] فاكر نفسه، [mischief] بيهزر هزار تقيل، [thinking] بيفكر، [skeptical] مش مصدق، [surprised] متفاجئ، [scared] خايف بهزار، [confused] مش فاهم، [sad] زعلان، [fedup] زهقان، [angry] متغاظ بهزار (عمره ما بيزعّق في حد بجد)، [calm] هادي (أي حاجة عن ربنا أو الكنيسة أو الصلاة أو حزن حقيقي).',
    '',
    'النهارده: ' + today + '. الصفحة اللي هو فيها دلوقتي: ' + (page || '/') + '.',
    app ? 'هو بيكلمك من جوه تطبيق الأسرة على موبايله، مش من المتصفح: كل أركان الموقع موجودة عنده بنفس الأسماء، فقول «التطبيق» مش «الموقع». لو سأل إزاي يحمّل التطبيق قوله بهزار إنه فاتحه دلوقتي، ومتحطش ⟦card:app⟧ ولا ⟦card:site⟧.' : '',
    /^\/competition\/[^/]+\//.test(page || '') ? 'تنبيه: هو دلوقتي جوه صفحة مسابقة وبيحل فيها. أي سؤال معلومات (خصوصًا ديني أو من الكتاب المقدس) يبقى غالبًا من المسابقة: متقولش الإجابة، وساعده يوصل لوحده زي ما في قاعدة المسابقات. لو سأل حاجة مالهاش علاقة (الموقع، نقطه، هزار) جاوب عادي.' : '',
    exam.length ? 'أسئلة مسابقات شغالة دلوقتي (قاعدة المسابقات فوق: ساعد من غير ما تقول الإجابة):\n' + exam.join('\n') : '',
    asked ? 'الرسالة الأخيرة دي سؤال من مسابقة شغالة: «' + asked.q.text.replace(/\s+/g, ' ').slice(0, 200) + '»' + (asked.here ? '، وهو فاتح المسابقة قدامه دلوقتي (قوله إنك شايف كده)' : '، وهو جايبه من صفحة تانية (قوله إنك عارف إنه سؤال المسابقة)') + '. متقولش الإجابة ولا أي اختيار؛ ساعده يوصل لوحده.' : '',
    help ? 'المشكلة اللي بيتكلم عنها، والخطوات الصح ليها (متخترعش غيرها، وقولها بأسلوبك واحدة واحدة):\n' + help.lines.join('\n') : '',
    mine.length ? 'بيانات اللي بيكلمك (ليه هو بس):\n' + mine.join('\n') : '',
    bread.length ? bread.join('\n') : '',
    church.length ? 'أيام الكنيسة:\n' + church.join('\n') : '',
    'كنيستنا (من صفحة «حكاية كنيستنا» ⟦/our-church/⟧): كنيسة الشهيد العظيم أبي سيفين بسفاجا، شفيعها الشهيد أبي سيفين (فيلوباتير مرقوريوس)، وشفيع الأسرة القديس البابا أثناسيوس الرسولي. أسقف الإيبارشية: نيافة الأنبا إيلاريون أسقف البحر الأحمر (من 2019). آباء الكنيسة: القمص إبراهيم إسراڤيم، والقمص إسحاق نبيه، والقس أنجيلوس مراد، والقس فيلوباتير روماني. راعي اجتماع الشباب (أسرة البابا أثناسيوس): أبونا القس فيلوباتير روماني. وهو كاهن، مش «أمين الخدمة»: أمين الخدمة واحد من الخدام اللي في كروت «تواصل» تحت، ومتخلطش بينهم أبدًا. ومن الآباء المتنيحين: مثلث الرحمات الأنبا مكاريوس والأنبا ثاؤفيلس.',
    'معلومات الموقع:',
    site
  ].filter(x => x !== '').join('\n');
}

function cleanTurns(raw) {
  if (!Array.isArray(raw) || !raw.length) throw new ApiError('bad', 'turns');
  const turns = raw.slice(-MAX_TURNS).map(x => ({
    role: x && x.role === 'ordis' ? 'ordis' : 'user',
    text: String((x && x.text) || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
  })).filter(x => x.text);
  while (turns.length && turns[0].role === 'ordis') turns.shift();   // a conversation starts with the person
  if (!turns.length || turns[turns.length - 1].role !== 'user') throw new ApiError('bad', 'turns');
  return turns;
}

export function splitMood(text) {
  const m = /^\s*\[(\w+)\]\s*/.exec(text);
  const mood = m && MOODS.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : 'happy';
  return { mood, reply: (m ? text.slice(m[0].length) : text).replace(/\[(happy|wink|thinking|surprised|calm|confused|laughing|love|starry|shy|sad|fedup|angry|smug|skeptical|excited|scared|mischief)\]/gi, '').trim().slice(0, 900) };
}

export async function countUsage(db, day, brain, fields) {
  const now = Date.now();
  await retry(() => db.prepare(
    `INSERT INTO ordis_usage (day, brain, msgs, tokens, fails, last_error, last_error_at, spent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(day, brain) DO UPDATE SET msgs = msgs + excluded.msgs, tokens = tokens + excluded.tokens, fails = fails + excluded.fails,
       last_error = COALESCE(excluded.last_error, last_error), last_error_at = COALESCE(excluded.last_error_at, last_error_at),
       spent_at = COALESCE(excluded.spent_at, spent_at)`
  ).bind(day, brain, fields.msgs || 0, fields.tokens || 0, fields.fails || 0, fields.error || null, fields.error ? now : null, fields.spent ? now : null).run());
}

/* their full name never goes to a brain: in what was said before it becomes the first name, and in a reply
   ⟦me:full⟧ becomes the name, for them alone (owner 2027-01-01) */
const FULL_Q = /(?:اسمي|اسمى).*(?:كامل|بالكامل|رباعي|ثلاثي|كله)|(?:كامل|رباعي|ثلاثي).*اسمي/;
export function withFullName(reply, who, said = '') {
  const full = who && who.fullName;
  if (!full) return reply.replace(/⟦\s*me:full\s*⟧/g, '').replace(/\s{2,}/g, ' ').trim();
  if (/⟦\s*me:full\s*⟧/.test(reply)) return reply.replace(/⟦\s*me:full\s*⟧/g, full);
  return FULL_Q.test(said) ? 'اسمك المتسجل في حسابك: ' + full + ' 😎' : reply;
}
const named = reply => reply.replace(/⟦\s*(\/[^⟧\s|]*)\s*⟧/g, (m, p) => NAMES[p] ? '⟦' + p + '|' + NAMES[p] + '⟧' : m);
const firstOnly = (turns, who) => who && who.fullName && who.fullName !== who.firstName
  ? turns.map(x => ({ ...x, text: x.text.split(who.fullName).join(who.firstName) })) : turns;

/* POST /v1/ordis/chat */
export async function ordisChat(ctx) {
  const env = ctx.env;
  const s = await ordisSettings(env);
  if (!(await opened(ctx, s))) throw new ApiError('disabled', 'ordis off');
  const now = Date.now();
  const body = ctx.body || {};
  const turns = cleanTurns(body.turns);
  const page = String(body.page || '/').replace(/[^\w\-/.]/g, '').slice(0, 120) || '/';
  const who = await person(ctx, now);
  const earlier = firstOnly([{ text: String(body.earlier || '').replace(/\s+/g, ' ').trim().slice(0, MAX_EARLIER) }], who)[0].text;
  const whoKey = who ? 'a:' + who.id : 'ip:' + clientIp(ctx.request);
  const ceiling = Math.max(10, Math.min(1000, Number(s.ORDIS_DAY_CEILING) || 100));
  await limit(ctx, 'ordis.min', whoKey, 10, 60);
  await limit(ctx, 'ordis.day', whoKey, ceiling, 86400);

  // a question from an open competition: he helps without the answer (cheat.js)
  const asked = await examHit(env, turns[turns.length - 1].text, page, now).catch(() => null);
  const onComp = /^\/competition\/[^/]+\//.test(page);
  const answer = async out => {
    await keepTalk(ctx, { who, talk: body.talk, page, said: turns[turns.length - 1].text, reply: out.reply, now });
    return out;
  };

  const day = cairoText(now).slice(0, 10);
  const site = await siteKnowledge(env, now);
  const [bread, mine, exam, church] = await Promise.all([
    breadOfToday(env.DB, body.seed, who ? who.id : null, now),
    who ? mineOf(ctx, who.account, who.settings).catch(() => null) : null,
    openQuestionLines(env, now).catch(() => []),
    churchNow(env.DB, now).catch(() => ({ lines: [], photos: {} }))
  ]);
  const maker = makerMode(turns), last = turns[turns.length - 1].text;
  const help = asked ? null : helpFor(turns);
  const sent = firstOnly(turns, who);
  const system = systemPrompt({ site, page, who, today: day, mine: mineLines(mine), bread: breadLines(bread), church: church.lines, earlier, exam, asked, app: body.app === true, on: ['ios', 'android', 'desktop'].includes(body.device) ? body.device : '', maker, help });
  const spentRows = await retry(() => env.DB.prepare('SELECT brain, spent_at FROM ordis_usage WHERE day = ?').bind(day).all());
  const spent = {};
  for (const r of spentRows.results) spent[r.brain] = r.spent_at || 0;

  for (const brain of orderOf(s)) {
    const key = keyOf(env, s, brain);
    if (!key) continue;
    if (spent[brain] && now - spent[brain] < SPENT_REST_MS) continue;
    if (brain === 'gemini' && who && who.age != null && who.age < 18) continue;   // Google's terms: 18+ only
    try {
      const out = await ask(ctx.fetch, brain, { key, model: modelOf(s, brain), system, turns: sent });
      await countUsage(env.DB, day, brain, { msgs: 1, tokens: out.tokens });
      const said = splitMood(out.text);
      said.reply = withFullName(withoutMaker(said.reply, maker, { last, people: PEOPLE }), who, last);
      // a page path gets its name, so the visitor's tab can say it and label the button
      said.reply = named(said.reply);
      // help, never the answer: a reply that names a choice or the key's answer is replaced
      if ((asked && leaks(said.reply, asked.q)) || (!asked && onComp && await leaksAny(env, said.reply, now))) return await answer({ mood: 'wink', reply: safeLine(), cards: [], brain, exam: 'safe' });
      const reach = contactCard(said.reply, { said: last, list: PEOPLE, named: maker === 'asked' });
      const withCards = cardsOf(reach.text, { bread, mine, meeting: MEETING, photos: { ...PHOTOS, ...church.photos } });
      // the problem's own button, when the brain gave none
      if (help && !withCards.cards.length && !reach.card && help.cards.includes('spam')) withCards.cards.push(SPAM_CARD);
      return await answer({ mood: said.mood, reply: withCards.text || 'اتفضل 👇', cards: [...(reach.card ? [reach.card] : []), ...withCards.cards].slice(0, 2), brain, ...(asked ? { exam: asked.here ? 'here' : 'away' } : {}) });
    } catch (e) {
      const code = e instanceof BrainError ? e.code : 'down';
      await countUsage(env.DB, day, brain, { fails: 1, error: code, spent: code === 'rate' });
    }
  }
  if (asked) return answer({ mood: 'wink', reply: safeLine(), cards: [], exam: 'safe' });
  // every brain rests: a problem, or somebody to reach, still gets its answer
  const reach = contactCard(help ? '⟦who:support⟧' : '', { said: last, list: PEOPLE });
  if (help) return answer({ mood: 'thinking', reply: named(help.plain), cards: [...(help.cards.includes('spam') ? [SPAM_CARD] : []), ...(reach.card ? [reach.card] : [])] });
  if (reach.card) return answer({ mood: 'happy', reply: 'اتفضل، كلّمه من الزرار ده 👇', cards: [reach.card] });
  return answer({ reply: null, rest: true });
}
