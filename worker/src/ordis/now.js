/*
 * Ordis: what is on and what is not, today (owner 2026-12-29): he said «yes, there are competitions» on a day with
 * none, since an empty list was simply left out of what he reads. So every empty corner is said in words here.
 *
 *   statusLines(content, now)   competitions (open / coming / ended), events, the next meeting and its topic
 *   churchNow(db, now)          «خبزنا اليومي» open or closed, the saint of the day (else the next one), the church's
 *                               nearest occasion and great feast → { lines, photos: saint, saint-next, occasion }
 *
 * Read from the published files only (the same the pages show); kept 2 minutes in memory, like the site's digest.
 */

import { retry, cairoText } from '../lib/db.js';
import { dayAdd, dayDiff, currentOf, nextOf } from '../bread/model.js';
import { datedPrograms } from '../bread/store.js';
import { publishedOccasions, isOn } from '../bread/talk.js';
import { toCoptic, easter, seasonsOn, SEASON_NAME } from '../bread/coptic.js';

const t = (x, n = 90) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
const WEEK = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const weekday = day => new Date(day + 'T00:00:00Z').getUTCDay();
const inDays = (day, today) => { const n = dayDiff(day, today); return n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : n === 2 ? 'بعد بكرة' : 'كمان ' + n + (n <= 10 ? ' أيام' : ' يوم'); };
const dated = (day, today) => WEEK[weekday(day)] + ' ' + day + '، ' + inDays(day, today);

/* ---------- the site's own content ---------- */

/* the next day the weekly meeting is held: never one the admin skipped, nor today's once it is over */
export function nextMeeting(m, now) {
  if (!m || !Number.isInteger(m.day)) return null;
  const wall = cairoText(now), today = wall.slice(0, 10);
  const [h, min] = String(m.time || '').split(':').map(Number);
  const end = (h * 60 + (min || 0)) + (Number(m.durationMinutes) || 120);
  const at = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const skipped = (m.skipDates || []).map(x => String(x && x.date || x).slice(0, 10));
  for (let k = 0; k < 60; k++) {
    const day = dayAdd(today, k);
    if (weekday(day) !== m.day || skipped.includes(day) || (k === 0 && at >= end)) continue;
    return day;
  }
  return null;
}

export function statusLines(c, now) {
  const wall = cairoText(now).replace(' ', 'T').slice(0, 16), today = wall.slice(0, 10);
  const shown = arr => (arr || []).filter(x => x && !x.hidden && x.published !== false);
  const out = [];
  const comps = shown(c.competitions).filter(x => x.slug);
  const stamp = s => String(s || '').replace(' ', 'T').slice(0, 16);
  const open = comps.filter(x => !(x.startAt && wall < stamp(x.startAt)) && !(x.endAt && wall >= stamp(x.endAt)));
  const soon = comps.filter(x => x.startAt && wall < stamp(x.startAt));
  const name = x => '«' + t(x.title, 60) + '»';
  out.push(open.length ? 'المسابقات الشغالة دلوقتي: ' + open.map(x => name(x) + (x.endAt ? ' (لحد ' + stamp(x.endAt).replace('T', ' ') + ')' : '') + ' ⟦/competition/' + x.slug + '/⟧').join(' | ')
    : 'المسابقات: مفيش أي مسابقة شغالة دلوقتي.');
  if (soon.length) out.push('مسابقات جاية لسه مبدأتش: ' + soon.map(x => name(x) + ' بتبدأ ' + stamp(x.startAt).replace('T', ' ')).join(' | '));
  const events = shown(c.events).filter(e => !(e.endAt || e.startAt) || stamp(e.endAt || e.startAt).slice(0, 10) >= today);
  if (!events.length) out.push('الفعاليات والرحلات: مفيش حاجة نازلة دلوقتي.');
  const meeting = nextMeeting(c.meeting, now);
  if (meeting) {
    out.push('ميعاد الاجتماع الجاي: ' + dated(meeting, today) + '.');
    const topic = (c.sessions || []).some(s => s && s.topic && s.date === meeting && !(s.visibleFrom && stamp(s.visibleFrom) > wall));
    if (!topic) out.push('موضوع الاجتماع الجاي: لسه متحددش (مش نازل على الموقع).');
  }
  return out;
}

/* ---------- the church's days ---------- */

const MEDIA = /^\/?media\/[\w\-/.]+\.(webp|jpe?g|png)$/i;
function photo(src, title, ai) {
  if (typeof src !== 'string' || !MEDIA.test(src)) return null;
  const full = src.startsWith('/') ? src : '/' + src;
  return { src: full, thumb: full, w: 0, h: 0, title: t(title, 70) + (ai ? ' (صورة تعبيرية)' : ''), href: '/daily-bread/', go: 'تفاصيل أكتر في «خبزنا اليومي»' };
}

/* the great feasts: the Nativity and the Epiphany by their day, the rest counted from Easter */
export function greatFeast(today) {
  const y = Number(today.slice(0, 4)), all = [];
  for (const year of [y, y + 1]) {
    const e = easter(year);
    all.push([year + '-01-07', 'عيد الميلاد المجيد'], [dayAdd(e, -7), 'أحد الشعانين'], [e, 'عيد القيامة المجيد'], [dayAdd(e, 39), 'عيد الصعود'], [dayAdd(e, 49), 'عيد حلول الروح القدس (العنصرة)']);
    for (let d = 18; d <= 21; d++) { const day = year + '-01-' + d, c = toCoptic(day); if (c.m === 5 && c.d === 11) all.push([day, 'عيد الغطاس المجيد']); }
  }
  return all.filter(([day]) => day >= today).sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
}

/* a day's occasions stand in for the saint they are about (the page's rule, notes.js) */
const hiddenBy = (f, occs) => occs.flatMap(o => (Array.isArray(o.hides) ? o.hides : []))
  .some(([p, k, name]) => (f.person ? f.person === p && (!f.kind || f.kind === k) : !!name && f.name === name));
const word = f => t(String(f.word || '').replace(/^في مثل هذا اليوم،? (?:الموافق [^،]+، )?/, ''), 420);

let kept = { at: 0, day: '', value: null };
export const forgetNow = () => { kept = { at: 0, day: '', value: null }; };

export async function churchNow(db, now = Date.now()) {
  const today = cairoText(now).slice(0, 10);
  if (kept.value && kept.day === today && now >= kept.at && now - kept.at < 2 * 60_000) return kept.value;
  const lines = [], photos = {};
  const [y, m] = today.split('-').map(Number);
  const months = [today.slice(0, 7), m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0')];
  const { results: set } = await retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('BREAD_MODULE', 'BREAD_OCCASIONS')").all());
  const s = Object.fromEntries(set.map(r => [r.key, r.value]));
  if (s.BREAD_MODULE !== '1') lines.push('«خبزنا اليومي»: مقفول دلوقتي، ومفيش كلمة ولا آية نازلة فيه. متحطش زراره.');
  else {
    const programs = await datedPrograms(db);
    if (!currentOf(programs, today)) {
      const next = nextOf(programs, today);
      lines.push('«خبزنا اليومي»: مفيش كلمة نازلة النهارده' + (next ? '، والبرنامج الجاي «' + t(next.name, 60) + '» بيبدأ ' + dated(next.starts_on, today) : '') + '.');
    }
    const occasions = s.BREAD_OCCASIONS === '1' ? await publishedOccasions(db) : [];
    const { results: files } = await retry(() => db.prepare("SELECT body FROM published_revisions WHERE kind = 'bread' AND live = 1 AND key IN (?, ?)").bind(...months.map(x => 'feasts/' + x)).all());
    const feasts = files.flatMap(r => { try { return JSON.parse(r.body).feasts || []; } catch { return []; } })
      .filter(f => f && f.name && f.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
    const occToday = occasions.filter(o => isOn(o, today));
    const saint = feasts.find(f => f.date === today && !hiddenBy(f, occToday));
    if (saint) {
      lines.push('قديس النهارده (الكنيسة بتفتكره النهارده): ' + t(saint.name, 80) + (saint.title ? ' — ' + t(saint.title, 120) : '') + '. الكلمة: ' + word(saint));
      const ph = photo(saint.img, saint.name, saint.imgAi === true);
      if (ph) { photos.saint = ph; lines.push('صورة قديس النهارده تقدر تعرضها: ⟦img:saint⟧'); }
    } else if (!occToday.length) lines.push('قديس النهارده: مفيش تذكار مسجل عندنا النهارده.');
    const next = feasts.find(f => f.date > today);
    if (next) {
      lines.push('أقرب تذكار قديس جاي: ' + t(next.name, 80) + (next.title ? ' — ' + t(next.title, 120) : '') + ' (' + dated(next.date, today) + ').');
      const ph = photo(next.img, next.name, next.imgAi === true);
      if (ph) { photos['saint-next'] = ph; lines.push('صورته تقدر تعرضها: ⟦img:saint-next⟧'); }
    }
    let near = null;
    for (let k = 0; k <= 366 && !near && occasions.length; k++) {
      const day = dayAdd(today, k), c = toCoptic(day), o = occasions.find(x => isOn(x, day, c));
      if (o) near = { day, o };
    }
    if (near) {
      const what = t(near.o.headline, 100).replace(/^النهارده\s+/, '');
      lines.push('أقرب مناسبة لكنيستنا وإيبارشيتنا: ' + what + (near.o.who ? ' (' + t(near.o.who, 90) + ')' : '') + '، ' + dated(near.day, today) + '.');
      const p = (near.o.pictures || []).find(x => x && MEDIA.test(String(x.img || '')));
      const ph = p && photo(p.img, near.o.who || what, p.ai === true);
      if (ph) { photos.occasion = ph; lines.push('صورتها تقدر تعرضها: ⟦img:occasion⟧'); }
    }
  }
  const [day, feast] = greatFeast(today);
  lines.push('أقرب عيد كبير في الكنيسة: ' + feast + '، ' + dated(day, today) + '.');
  const seasons = seasonsOn(today).map(k => SEASON_NAME[k]);
  if (seasons.length) lines.push('إحنا دلوقتي في: ' + seasons.join(' و') + '.');
  kept = { at: now, day: today, value: { lines, photos } };
  return kept.value;
}
