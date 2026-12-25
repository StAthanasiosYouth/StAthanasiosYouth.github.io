/*
 * «الأعياد»: the big church feasts the site greets people on, their days in any year, and the greeting each one starts
 * with (docs/GREETINGS.md). Pure: no database, no clock. Separate from «نحب نفكّرك» (the saints' days) and «مناسبات
 * كنيستنا» (the church's own occasions), both in «خبزنا اليومي».
 *
 * Only the big feasts (owner 2026-12-25): the seven major feasts of the Lord, the two new years, the Virgin's and, off
 * until the admin turns them on, the Cross and the Apostles. The minor feasts of the Lord are left out on purpose.
 *
 * `day(y)`: the feast's day in the Gregorian year y → 'YYYY-MM-DD'.
 */
import { toCoptic, toGregorian, easter } from '../bread/coptic.js';
import { dayAdd } from '../bread/model.js';

export const DEFAULT_TIME = '10:00';     // clear of «خبزنا اليومي» (08:00) and «مناسبات كنيستنا» (09:00)

/* a Coptic day-of-year inside the Gregorian year y */
const coptic = (m, d) => y => {
  const first = toCoptic(`${y}-01-01`).y;
  const a = toGregorian(first, m, d);
  return a.slice(0, 4) === String(y) ? a : toGregorian(first + 1, m, d);
};
const fixed = md => y => `${y}-${md}`;
const fromEaster = k => y => dayAdd(easter(y), k);

export const FEASTS = [
  { id: 'newyear', name: 'رأس السنة الميلادية', day: fixed('01-01'), on: true,
    title: 'سنة جديدة سعيدة 🎉', body: 'كل سنة وانتوا طيبين. ربنا يبارك السنة الجديدة، ويملاها خير وسلام ليكم ولبيوتكم.' },
  // always 7 January: 29 كيهك, and 28 كيهك in the year after a Coptic leap year
  { id: 'nativity', name: 'عيد الميلاد المجيد', day: fixed('01-07'), on: true,
    title: 'عيد ميلاد مجيد 🌟', body: 'المسيح وُلد، بالحقيقة وُلد. كل سنة وانتوا طيبين، وربنا يملا قلوبكم وبيوتكم فرح وسلام.' },
  { id: 'theophany', name: 'عيد الغطاس المجيد', day: coptic(5, 11), on: true,
    title: 'عيد غطاس مجيد 💧', body: 'كل سنة وانتوا طيبين بعيد الظهور الإلهي. ربنا يجدد حياتنا، ويفرّح قلوبكم.' },
  // not kept when it falls from the Friday before Lazarus Saturday to Easter Monday
  { id: 'annunciation', name: 'عيد البشارة المجيد', day: coptic(7, 29), on: true, notInHolyWeek: true,
    title: 'عيد بشارة مجيد 🕊️', body: 'النهارده بُشرى الخلاص للعالم كله. كل سنة وانتوا طيبين، وربنا يفرّحكم بكل خبر حلو.' },
  { id: 'palm', name: 'أحد الشعانين', day: fromEaster(-7), on: true,
    title: 'أحد شعانين مبارك 🌿', body: 'أوصنا في الأعالي، مبارك الآتي باسم الرب. كل سنة وانتوا طيبين، وأسبوع آلام مبارك عليكم.' },
  { id: 'easter', name: 'عيد القيامة المجيد', day: fromEaster(0), on: true,
    title: 'المسيح قام، بالحقيقة قام ✨', body: 'عيد قيامة مجيد. كل سنة وانتوا طيبين، وفرح القيامة يملا قلوبكم وبيوتكم.' },
  { id: 'ascension', name: 'عيد الصعود المجيد', day: fromEaster(39), on: true,
    title: 'عيد صعود مجيد ☁️', body: 'صعد إلى السموات، وهو معانا كل الأيام. كل سنة وانتوا طيبين.' },
  { id: 'pentecost', name: 'عيد العنصرة المجيد', day: fromEaster(49), on: true,
    title: 'عيد عنصرة مجيد 🔥', body: 'النهارده عيد حلول الروح القدس وميلاد الكنيسة. كل سنة وانتوا طيبين ومليانين بفرح الروح.' },
  { id: 'apostles', name: 'عيد الرسل', day: coptic(11, 5), on: false,
    title: 'عيد رسل مبارك 🙏', body: 'كل سنة وانتوا طيبين بعيد استشهاد القديسين بطرس وبولس. بركة صلواتهم تكون معانا.' },
  { id: 'virgin', name: 'عيد السيدة العذراء', day: coptic(12, 16), on: true,
    title: 'عيد السيدة العذراء 🤍', body: 'كل سنة وانتوا طيبين بعيد صعود جسد أم النور. شفاعتها تكون معانا كلنا.' },
  { id: 'nayrouz', name: 'عيد النيروز', day: coptic(1, 1), on: true,
    title: 'سنة قبطية سعيدة 🌾', body: 'النهارده رأس السنة القبطية وعيد الشهداء. كل سنة وانتوا طيبين، وبركة الشهداء تكون معانا.' },
  { id: 'cross', name: 'عيد الصليب المجيد', day: coptic(1, 17), on: false,
    title: 'عيد صليب مجيد ✝️', body: 'كل سنة وانتوا طيبين بعيد الصليب. قوته تحفظكم وتبارك بيوتكم.' }
];
export const feastById = id => FEASTS.find(f => f.id === id) || null;

/* the year's own reason not to greet on this feast, or null */
export function notKept(f, day) {
  if (!f.notInHolyWeek) return null;
  const e = easter(Number(day.slice(0, 4)));
  return day >= dayAdd(e, -9) && day <= dayAdd(e, 1) ? 'بييجي في أسبوع الآلام السنة دي، فالكنيسة مش بتعيّد بيه' : null;
}

/* the feasts of one day */
export const feastsOn = day => FEASTS.filter(f => f.day(Number(day.slice(0, 4))) === day);

/* a feast's next day, today included */
export function nextDay(f, today) {
  const y = Number(today.slice(0, 4));
  const d = f.day(y);
  return d >= today ? d : f.day(y + 1);
}
