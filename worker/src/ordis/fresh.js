/*
 * Ordis's fresh lines of the day (owner 2026-12-11): once a day his brain writes new bubble lines for the parts of
 * the page, so the outside bubbles are not the same fixed set every visit. The site merges them into its own
 * (assets/ordis/lines.js addFresh); the fixed lines stay, so a day without fresh ones changes nothing.
 *
 *   freshTick(env, now)      cron, every hour: makes today's lines once (Cairo day), retries next hour on failure.
 *   GET /v1/ordis/lines      → { day, lines }   public; empty while the brain is off.
 *   Admin (admin.js): today's lines, drop one, write new ones now.
 *
 * Safety: every line is checked here before it is kept: short, no digits (no invented dates or numbers), no links,
 * no sacred words (he never jokes about sacred things, so a fun bubble never names them), no requests for data.
 * One message of the day's free share a day (two at most with a retry).
 */

import { retry, cairoText } from '../lib/db.js';
import { ask } from './brains.js';
import { ordisSettings, keyOf, modelOf, orderOf, countUsage, siteKnowledge, forgetOrdis } from './public.js';
import { logLine } from '../lib/log.js';

export const FRESH_KEYS = ['hero', 'featured', 'join', 'meeting', 'comps', 'events', 'services', 'location', 'follow', 'share', 'doors', 'footer',
  'news', 'points', 'bookings', 'activities', 'idle', 'tap'];
const WHAT = {
  hero: 'أول الصفحة الرئيسية', featured: 'الكروت اللي بتلف لوحدها فوق (أهم الحاجات)', join: 'زرار اعمل حساب وانضم لينا', meeting: 'كارت اجتماع الشباب وميعاده',
  comps: 'المسابقات والنقط', events: 'الفعاليات والرحلات الجاية', services: 'خدمات الأسرة (مسرح، كورال، إلخ)', location: 'مكان الكنيسة والخريطة',
  follow: 'صفحاتنا على السوشيال (تابعنا)', share: 'شارك الصفحة مع أصحابك', doors: 'شرح الموقع والجولة', footer: 'آخر الصفحة خالص', news: 'جديد الأسرة والأخبار',
  points: 'نقاطك في صفحة النقط', bookings: 'حجوزاتك', activities: 'أنشطة الأسرة', idle: 'وهو قاعد فاضي مستني حد يدوس عليه', tap: 'لما حد يدوس عليه'
};
const SACRED = /الله|ربنا|(^|\s)رب(\s|$)|يسوع|المسيح|العدرا|العذراء|مريم|قديس|القديس|الشهيد|أبي سيفين|ابو سيفين|صلا|صلّ|إنجيل|الكتاب المقدس|آية|قداس|تناول|صليب|الروح القدس|البابا|أبونا|الأنبا|ملاك|شيطان|جهنم|الجنة|كنيس/;
const BAD = /https?:|www\.|\.com|@|⟦|⟧|[0-9٠-٩]|رقم|تليفون|موبايل|باسورد|كلمة السر|عنوان|إيميل|ايميل/i;

export function freshPrompt(site, today) {
  return [
    'إنت «أورديس»: روبوت صغير طاير في موقع أسرة البابا أثناسيوس الرسولي للشباب في سفاجا. شخصيتك غلسة وطيبة وبتهزر بالعامية المصرية، فضولي وبتعلّق على كل حاجة.',
    'اللي برمجك هو مينا زكريا (الدعم الفني)، وبتحبه وبتشتكي منه بهزار.',
    'اكتب جمل جديدة النهارده (' + today + ') هتظهر في فقاعة فوق راسك لما الزائر يقف عند جزء من الصفحة.',
    'قواعد صارمة لكل جملة:',
    '- عامية مصرية، قصيرة جدًا (من ٣ لـ ١٢ كلمة)، فيها هزار وروح، وفي آخرها إيموجي واحد بيعبّر عن إحساسك (😤 😩 🥺 😭 💛 🤩 😳 😱 😏 🤨 🎉 😈 😂 😎).',
    '- ممنوع تمامًا أي كلمة عن ربنا أو الدين أو الكنيسة أو القديسين أو الصلاة أو الآيات: الفقاعات دي للهزار بس.',
    '- ممنوع أي رقم أو ميعاد أو تاريخ أو سعر أو اسم شخص غير مينا. متألفش معلومات.',
    '- ممنوع تطلب أي بيانات من حد، وممنوع أي لينك.',
    '- متكررش نفس الفكرة، وكل جملة لوحدها مفهومة.',
    'الأجزاء (المفتاح: الجزء):',
    ...FRESH_KEYS.map(k => '- ' + k + ': ' + WHAT[k]),
    'اكتب ٤ جمل لكل مفتاح.',
    'رد بـ JSON بس، من غير أي كلام قبله أو بعده ومن غير ```، بالشكل ده:',
    '{"hero":["...","..."],"meeting":["..."], ...}',
    '',
    'معلومات الموقع (علشان تفهم بس، متاخدش منها أرقام):',
    String(site || '').slice(0, 2500)
  ].join('\n');
}

/* the brain's answer → { key: [lines] } of lines that pass every rule */
export function cleanFresh(text) {
  let raw = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let obj;
  try { obj = JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
  const out = {};
  let n = 0;
  for (const k of FRESH_KEYS) {
    const list = Array.isArray(obj[k]) ? obj[k] : [];
    const keep = [];
    for (const t of list) {
      const s = String(t || '').replace(/\s+/g, ' ').trim();
      if (s.length < 6 || s.length > 90 || SACRED.test(s) || BAD.test(s) || keep.includes(s)) continue;
      keep.push(s);
      if (keep.length >= 5) break;
    }
    if (keep.length) { out[k] = keep; n += keep.length; }
  }
  return n >= 8 ? out : null;
}

async function readFresh(env) {
  const row = await retry(() => env.DB.prepare("SELECT value FROM settings WHERE key = 'ORDIS_FRESH'").first());
  try { return row && row.value ? JSON.parse(row.value) : null; } catch { return null; }
}
export async function saveFresh(env, fresh, by = 'cron') {
  await retry(() => env.DB.prepare(
    'INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  ).bind('ORDIS_FRESH', JSON.stringify(fresh), Date.now(), by).run());
  forgetOrdis();
}
export { readFresh };

/* write today's lines now (force: even if today has some) → the saved fresh, or null */
export async function makeFresh(env, now = Date.now(), { force = false, fetch = globalThis.fetch.bind(globalThis), by = 'cron' } = {}) {
  const s = await ordisSettings(env, now);
  if (s.ORDIS_AI !== '1' && !force) return null;
  const day = cairoText(now).slice(0, 10);
  const had = await readFresh(env);
  if (!force && had && had.day === day) return had;
  if (!force && had && had.triedAt && now - had.triedAt < 50 * 60_000) return null;
  const site = await siteKnowledge(env, now);
  const system = freshPrompt(site, day);
  for (const brain of orderOf(s)) {
    const key = keyOf(env, s, brain);
    if (!key) continue;
    try {
      const out = await ask(fetch, brain, { key, model: modelOf(s, brain), system, turns: [{ role: 'user', text: 'اكتب جمل النهارده.' }], max: 3000 });
      await countUsage(env.DB, day, brain, { msgs: 1, tokens: out.tokens });
      const lines = cleanFresh(out.text);
      if (!lines) { logLine({ lvl: 'warn', kind: 'cron', job: 'ordis.fresh', brain, err: 'unusable' }); continue; }
      const fresh = { day, brain, at: now, lines };
      await saveFresh(env, fresh, by);
      return fresh;
    } catch (e) {
      await countUsage(env.DB, day, brain, { fails: 1, error: e.code || 'down', spent: e.code === 'rate' }).catch(() => {});
    }
  }
  await saveFresh(env, { ...(had || {}), triedAt: now }, by).catch(() => {});
  return null;
}

/* cron (every hour): today's lines once */
export async function freshTick(env, now = Date.now()) {
  const r = await makeFresh(env, now);
  if (r && r.at === now) logLine({ kind: 'cron', job: 'ordis.fresh', brain: r.brain, n: Object.values(r.lines).reduce((x, a) => x + a.length, 0) });
}

/* GET /v1/ordis/lines */
export async function ordisLines(ctx) {
  const s = await ordisSettings(ctx.env);
  if (s.ORDIS_AI !== '1') return { day: '', lines: {} };
  let f = null;
  try { f = s.ORDIS_FRESH ? JSON.parse(s.ORDIS_FRESH) : null; } catch { f = null; }
  const day = cairoText(Date.now()).slice(0, 10);
  // yesterday's lines are still good until today's are written
  return f && f.lines && f.day ? { day: f.day, lines: f.lines, today: f.day === day } : { day: '', lines: {} };
}
