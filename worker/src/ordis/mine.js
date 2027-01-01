/*
 * Ordis 04B: what he may know for one message, read fresh each time and never stored.
 *
 *   breadOfToday(db, seed, accountId) → today's «خبزنا اليومي» (title, verse, a bit of the meditation) or null
 *   mineOf(ctx, account, settings)    → the signed-in person's points, coming bookings, latest results, orders
 *
 * Never the phone, e-mail, full name, birth date, address or anything the account page keeps private: only
 * what the person already sees on their own account home. Each piece is short, so the brain's share stays small.
 */

import { retry } from '../lib/db.js';
import { SPAM_CARD } from './help.js';
import { ageLock, storeAccess, rulesFrom } from '../account/model.js';
import { HELD_SQL, activeSeason } from '../points/ledger.js';
import { accountBookings } from '../book/account.js';
import { historyOf } from '../comp/runtime.js';
import { wallOf } from '../comp/model.js';
import { redemptionsOf } from '../store/shop.js';
import { cairoDay, currentOf, topicFor, SEED } from '../bread/model.js';
import { datedPrograms } from '../bread/store.js';

const t = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);

/* today's reading: the member's own (their seed in this program), else this device's, else the program's first pick */
export async function breadOfToday(db, deviceSeed, accountId, now = Date.now()) {
  try {
    const on = await retry(() => db.prepare("SELECT value FROM settings WHERE key = 'BREAD_MODULE'").first('value'));
    if (on !== '1') return null;
    const day = cairoDay(now);
    const p = currentOf(await datedPrograms(db), day);
    if (!p) return null;
    let seed = SEED.test(String(deviceSeed || '')) ? String(deviceSeed) : 'ordis-guest';
    if (accountId) {
      const kept = await retry(() => db.prepare('SELECT seed FROM bread_members WHERE participant_id = ? AND program_id = ?').bind(accountId, p.id).first('seed'));
      if (kept) seed = kept;
    }
    const topic = topicFor(seed, p, day);
    const body = await retry(() => db.prepare("SELECT body FROM published_revisions WHERE kind = 'bread' AND key = ? AND live = 1").bind(p.id + '/' + topic.n).first('body'));
    if (!body) return null;
    const f = JSON.parse(body);
    return {
      program: t(p.name, 60), day: topic.d + 1, days: p.days,
      title: t(f.title, 80), verseRef: t(f.verseRef, 60), verse: t(f.verse, 400),
      readingRef: t(f.readingRef, 60), meditation: t(f.meditation, 700), question: t(f.question, 200)
    };
  } catch {
    return null;
  }
}

/* the person's own numbers, as their account home shows them */
export async function mineOf(ctx, account, settings) {
  const db = ctx.env.DB;
  const now = Date.now();
  const wall = wallOf(now);
  const today = wall.slice(0, 10);
  // outside the service's age: no attendance code, points or store (public.js attendanceRule says so)
  const out = { servant: !!account.is_servant, locked: !!ageLock(account, rulesFrom(settings), now), orders_off: storeAccess(account, rulesFrom(settings), now).why, points: null, season: '', bookings: [], results: [], orders: [] };
  const season = await activeSeason(db).catch(() => null);
  const [balance, history, orders, booked] = await Promise.all([
    season ? retry(() => db.prepare(`SELECT COALESCE(SUM(l.amount), 0) AS n FROM points_ledger l WHERE l.participant_id = ? AND l.season_id = ? AND ${HELD_SQL}`).bind(account.id, season.id).first('n')).catch(() => null) : null,
    historyOf(db, account.id, wall, 3).catch(() => []),
    redemptionsOf(db, account.id, season, settings, wall).catch(() => []),
    accountBookings(ctx, account).then(x => x.bookings).catch(() => [])
  ]);
  if (season) { out.points = Number(balance) || 0; out.season = t(season.name, 60); }
  out.bookings = booked.filter(b => ['pending', 'confirmed'].includes(b.status) && (!b.startAt || b.startAt.slice(0, 10) >= today)).slice(0, 3)
    .map(b => ({ event: t(b.event, 60), startAt: t(b.startAt, 16), status: b.status, left: Number(b.left) || 0 }));
  out.results = history.slice(0, 3).map(h => ({ title: t(h.title, 60), score: h.score, maxScore: h.maxScore, points: h.pointsAwarded }));
  out.orders = orders.slice(0, 3).map(o => ({ item: t(o.itemName, 50), cost: o.cost, status: o.status }));
  return out;
}

const STATUS = { pending: 'مستني التأكيد', confirmed: 'متأكد', approved: 'جاهز', rejected: 'اترفض', cancelled: 'اتلغى', delivered: 'اتسلّم' };

/* the brain's lines about the person */
export function mineLines(m) {
  if (!m) return [];
  const out = [m.servant ? 'اللي بيكلمك خادم في الأسرة (بيسجّل حضور المخدومين بسكانر الحضور).' : 'اللي بيكلمك مخدوم، مش خادم.'];
  if (m.locked) out.push(m.points ? 'ليه ' + m.points + ' نقطة قديمة متجمدة: محفوظة، بس مش بيقدر يستخدمها.' : 'مالوش نقط: النقط مقفولة عنده.');
  else if (m.points !== null) out.push('نقطه في موسم «' + m.season + '»: ' + m.points + ' نقطة (التفاصيل في «نقاطي» ⟦/points/⟧).');
  else out.push('مفيش موسم نقط شغال دلوقتي.');
  // open points, no orders: a Primary Admin's choice, or outside the age (model.js storeAccess)
  if (m.orders_off === 'blocked' || m.orders_off === 'outside') out.push('الطلب من المتجر مش متاح لحسابه دلوقتي: بيتفرج على الجوايز بس، ونقطه محفوظة. لو سأل قوله ده بلطف، ومتقولوش يطلب جايزة، ولو عايز يعرف أكتر يكلم الدعم الفني.');
  if (m.bookings.length) out.push('حجوزاته الجاية: ' + m.bookings.map(b => b.event + (b.startAt ? ' [' + b.startAt.slice(0, 10) + ']' : '') + ' — ' + (STATUS[b.status] || b.status) + (b.left ? '، باقي عليه ' + b.left + ' جنيه' : '')).join(' | ') + ' (في «حسابي» ⟦/account/⟧).');
  else out.push('معندوش حجوزات جاية.');
  if (m.results.length) out.push('آخر مسابقاته: ' + m.results.map(r => r.title + (r.score !== null && r.score !== undefined ? ' (' + r.score + ' من ' + r.maxScore + ')' : ' (النتيجة لسه)') + (r.points ? ' +' + r.points + ' نقطة' : '')).join(' | ') + '.');
  if (m.orders.length) out.push('طلباته من المتجر: ' + m.orders.map(o => o.item + ' (' + o.cost + ' نقطة، ' + (STATUS[o.status] || o.status) + ')').join(' | ') + '.');
  return out;
}

export function breadLines(b) {
  if (!b) return [];
  return [
    'خبزنا اليومي النهارده (اليوم ' + b.day + ' من ' + b.days + ' في «' + b.program + '»): «' + b.title + '».',
    'آية اليوم (' + b.verseRef + '): ' + b.verse,
    b.readingRef ? 'القراءة: ' + b.readingRef + '.' : '',
    b.meditation ? 'من التأمل: ' + b.meditation : '',
    b.question ? 'سؤال اليوم: ' + b.question : ''
  ].filter(Boolean);
}

/* the cards a reply may carry (⟦card:spam⟧ is help.js's, ⟦who:…⟧ people.js's): ⟦card:bread⟧ ⟦card:points⟧ ⟦card:booking⟧ ⟦card:meeting⟧
   ⟦card:scanner⟧ (a servant's only) ⟦card:pass⟧ (the person's own attendance code) → data the tab draws */
export function cardsOf(reply, { bread, mine, meeting, photos = {} }) {
  const cards = [];
  // a picture from the site (public.js digest): only keys it listed, at most one
  reply = String(reply).replace(/⟦\s*img:([\w-]{2,40})\s*⟧/g, (_, key) => {
    const p = photos[key];
    if (p && !cards.some(c => c.kind === 'photo')) cards.push({ kind: 'photo', title: p.title, src: p.src, thumb: p.thumb, w: p.w, h: p.h, href: p.href, spot: p.spot, poster: !!p.poster, open: p.open || '', go: p.go || 'شوفه في الموقع' });
    return '';
  });
  const text = String(reply).replace(/⟦\s*card:(\w+)\s*⟧/g, (_, kind) => {
    if (cards.some(c => c.kind === kind) || cards.length >= 2) return '';
    if (kind === 'bread' && bread) cards.push({ kind, title: bread.title, sub: bread.verseRef, text: bread.verse, href: '/daily-bread/', go: 'اقرا كلمة النهارده' });
    else if (kind === 'points' && mine && mine.points !== null && !mine.locked) cards.push({ kind, title: 'نقاطك', big: String(mine.points), sub: mine.season, href: '/points/', go: 'افتح نقاطي' });
    else if (kind === 'booking' && mine && mine.bookings.length) {
      const b = mine.bookings[0];
      cards.push({ kind, title: b.event, sub: (b.startAt ? b.startAt.slice(0, 10) + ' · ' : '') + (STATUS[b.status] || b.status), text: b.left ? 'باقي ' + b.left + ' جنيه' : '', href: '/account/', go: 'افتح حجوزاتي' });
    } else if (kind === 'scanner' && mine && mine.servant) cards.push({ kind, title: 'سكانر الحضور', sub: 'وجّه الكاميرا على كود المخدوم', href: '/account/#me/scanner', go: 'افتح السكانر' });
    // never the scanner for a member, whatever the brain wrote: their own code instead (none while it is locked)
    else if ((kind === 'pass' || kind === 'scanner') && mine && !mine.locked && !cards.some(c => c.kind === 'pass')) cards.push({ kind: 'pass', title: 'كود حضوري', sub: 'وريه للخادم وإنت داخل أو وإنت خارج', href: '/account/#me/attendance', go: 'افتح الكود' });
    else if (kind === 'spam') cards.push(SPAM_CARD);
    // the Android app, and the site itself on the screen: chat.js draws both by the device. A page opened before
    // it knew them draws a plain link, and takes no «?» in it
    else if (kind === 'app') cards.push({ kind, title: 'تطبيق الأندرويد', sub: 'شكله ومميزاته وتحميله', href: '/app/', go: 'افتح صفحة التطبيق' });
    else if (kind === 'site') cards.push({ kind, title: 'الموقع على شاشتك', sub: 'أيقونة تفتحه زي أي تطبيق', href: '/index.html#app-site', go: 'حط الموقع على الشاشة' });
    else if (kind === 'meeting' && meeting) cards.push({ kind, title: meeting.title, sub: meeting.when, text: meeting.place, href: '/', spot: 'meeting', go: 'شوفه في الصفحة' });
    return '';
  });
  return { text: text.replace(/\s{2,}/g, ' ').trim(), cards };
}
