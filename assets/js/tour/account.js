/*
 * THE ACCOUNT'S SPOTLIGHT TOUR (owner 2026-12-09: «نظام جولة في حتة الحساب … المكان دا مهم للمخدوم»).
 *
 * The same player as the home page's tour (tour/spotlight.js): the screen dims, one real part of the account's first
 * page («حسابي», #me) stays lit, and a card says what it is and where it leads. It lights what this person has on
 * the screen now: on a phone the rows of «نشاطي» and «حسابي», on a computer the same sections in the side rail.
 * Steps whose part isn't shown (no «محتاج منك», no «تبدأ منين؟» for someone who already has activity) are left out.
 * No stand-ins: everything here is the person's own.
 *
 *   ACCOUNT_PLAN   its version: raise v whenever a step is added, removed or reworded; news as in tour/plan.js.
 *   ACCOUNT        the tour (spotlight.js reads key, steps, plan, label, news, root, ready, hash).
 *   accountTour()  the account's first page asks once it is drawn (account/guides.js): once for everyone, after the
 *                  account's own picture walkthrough when that is due; a refresh resumes the same step.
 *   openAccountTour(o)   «جولة في حسابك» (the end of «حسابي», «الدعم الفني»): all of it, from the start.
 *
 * The rule (docs/USER-GUIDES.md): a new, changed or removed part of «حسابي» updates these steps and ACCOUNT_PLAN in
 * the same change, like the home page's tour. ctx: { guest, lock } (a guest has no points;
 * lock: { why, text }, outside the service's age: no attendance code either, and the store only to look at).
 */

import { shown } from './steps.js';

export const ACCOUNT_PLAN = { v: 4, news: [2] };   // 2: «كود حضوري» · 3: its words, and the points', outside the service's age · 4: what an admin gives there is usable

const root = () => document.getElementById('acct-main');
const home = () => root()?.querySelector('[data-home]') || null;
/* the first shown match: in the page's order, so on a computer the rail's link, on a phone the row */
const pick = sel => {
  const r = root();
  if (!r) return null;
  for (const el of r.querySelectorAll(sel)) if (shown(el)) return el;
  return null;
};
/* a section of the first page by its heading */
const sec = title => {
  const v = home();
  if (!v) return null;
  for (const s of v.querySelectorAll('section.ac-sec')) if (s.querySelector('.ac-sec__h')?.textContent.trim() === title && shown(s)) return s;
  return null;
};
const on = () => !!home();

export const ACCOUNT_STEPS = [
  {
    key: 'hello', group: 'top', icon: 'user',
    find: () => { const v = home(); const el = v && v.querySelector('.ac-hero'); return shown(el) ? el : null; },
    kicker: 'حسابي',
    title: 'ده حسابك في الأسرة',
    text: 'كل اللي يخصك في مكان واحد: حجوزاتك، ومسابقاتك، ونقطك، وبياناتك. وبيفتح ليك إنت بس. تعالى نلف فيه لفة سريعة.',
    next: 'يلا نبدأ'
  },
  {
    key: 'photo', group: 'top', icon: 'photos',
    find: () => on() ? pick('[data-arch]:not(.ac-arch--static)') : null,
    kicker: 'صورتك',
    title: 'حط صورتك',
    text: 'اختيارية. دوس على الصورة عشان تضيفها أو تغيّرها أو تمسحها. بتظهر ليك وللخدام المسؤولين عن حسابات الشباب بس.'
  },
  {
    key: 'attendance', group: 'top', icon: 'check', since: 2,
    find: () => on() ? pick('[data-nav="attendance"]') : null,
    kicker: 'الاجتماع',
    title: 'كود حضوري',
    text: (ctx) => ctx.lock ? ctx.lock.text
      : 'كود QR بتاعك إنت. وريه للخادم وإنت داخل الاجتماع أو وإنت خارج، وحضورك يتسجل. بيفتح من غير نت، وتقدر تنزّله على موبايلك.',
    go: 'كود حضوري'
  },
  {
    key: 'now', group: 'top', icon: 'bell',
    find: () => { const v = home(); const el = v && v.querySelector('[data-now]'); return shown(el) ? el : null; },
    kicker: 'مستنياك',
    title: 'محتاج منك',
    text: 'هنا بيظهر أي حاجة مستنياك: باقي فلوس على حجز، نتيجة مسابقة ظهرت، أو هدية جاهزة تستلمها. دوس عليها تروح لها على طول.'
  },
  {
    key: 'start', group: 'top', icon: 'sparkle',
    find: () => sec('تبدأ منين؟'),
    kicker: 'أول خطوة',
    title: 'تبدأ منين؟',
    text: 'أول خطوات حسابك: حط صورتك، ولو في مسابقة شغالة أو حجز مفتوح دلوقتي هتلاقيه هنا على طول.'
  },
  {
    key: 'band', group: 'top', icon: 'star',
    find: () => { const v = home(); const el = v && v.querySelector('.ac-band'); return shown(el) ? el : null; },
    kicker: 'ملخصك',
    title: 'حسابك في سطر',
    text: (ctx) => ctx.guest
      ? 'حجوزاتك الجاية، وعدد المسابقات اللي شاركت فيها. دوس على أي رقم يوديك على تفاصيله.'
      : 'نقطك، وحجوزاتك الجاية، وعدد المسابقات اللي شاركت فيها. دوس على أي رقم يوديك على تفاصيله.'
  },
  {
    key: 'recent', group: 'top', icon: 'clock',
    find: () => { const v = home(); const el = v && v.querySelector('.ac-deskrow'); return shown(el) ? el : null; },
    kicker: 'الجاي وآخر نشاط',
    title: 'اللي جاي واللي فات',
    text: 'حجوزاتك الجاية، وآخر مسابقات وطلبات ليك، قدامك من غير ما تدوّر عليهم.'
  },
  {
    key: 'bookings', group: 'top', icon: 'ticket',
    find: () => on() ? pick('[data-nav="bookings"]') : null,
    kicker: 'نشاطي',
    title: 'حجوزاتي',
    text: 'كل رحلة أو مؤتمر حجزته: اتأكد ولا لسه، ودفعت كام وباقي كام. ومن هنا تدفع الباقي من غير ما تدوّر على الرابط.',
    go: 'حجوزاتي'
  },
  {
    key: 'results', group: 'top', icon: 'trophy',
    find: () => on() ? pick('[data-nav="results"]') : null,
    kicker: 'نشاطي',
    title: 'مسابقاتي ونتايجي',
    text: (ctx) => ctx.guest
      ? 'كل مسابقة بتشارك فيها، ونتيجتها أول ما تتصحح.'
      : 'كل مسابقة بتشارك فيها، ونتيجتها، والنقط اللي كسبتها منها.',
    go: 'مسابقاتي ونتايجي'
  },
  {
    key: 'points', group: 'top', icon: 'star',
    find: () => on() ? pick('[data-nav="points"]') : null,
    kicker: 'نشاطي',
    title: 'نقاطي والمتجر',
    text: (ctx) => ctx.lock
      ? 'النقط لسن الخدمة، فمش بتتجمعلك دلوقتي. وتقدر تتفرج على جوايز المتجر براحتك. ولو كان ليك نقط قبل كده، محفوظة زي ما هي. ولو الأدمن ضافلك نقط بنفسه، دي تقدر تطلب بيها عادي.'
      : ctx.guest
      ? 'النقط والمتجر للمخدومين. حسابك حساب خادم، فبتشارك من غير نقط.'
      : 'رصيد نقطك وكسبتها منين. ومن هنا تفتح المتجر وتبدّل النقط بهدايا.',
    go: 'نقاطي والمتجر'
  },
  {
    key: 'orders', group: 'top', icon: 'gift',
    find: () => on() ? pick('[data-nav="orders"]') : null,
    kicker: 'نشاطي',
    title: 'طلباتي',
    text: 'الهدايا اللي طلبتها من المتجر: لسه بتتجهز ولا جاهزة تستلمها. وتقدر تلغي طلب لسه ما اتجهزش.',
    go: 'طلباتي'
  },
  {
    key: 'profile', group: 'top', icon: 'user',
    find: () => on() ? pick('[data-nav="profile"]') : null,
    kicker: 'حسابي',
    title: 'بياناتي',
    text: 'اسمك وإيميلك وموبايلك. مقفولة عشان تفضل صحيحة في الحجوزات والمسابقات، ولو في حاجة غلط الدعم الفني بيصلّحها.',
    go: 'بياناتي'
  },
  {
    key: 'notifications', group: 'top', icon: 'bell',
    find: () => on() ? pick('[data-nav="notifications"]') : null,
    kicker: 'حسابي',
    title: 'الإشعارات',
    text: 'تختار الإيميلات اللي تحب توصلك عن حسابك. عمرنا ما هنبعتلك إعلانات.',
    go: 'الإشعارات'
  },
  {
    key: 'tint', group: 'top', icon: 'sparkle',
    find: () => on() ? pick('[data-nav="tint"]') : null,
    kicker: 'حسابي',
    title: 'لون الموقع',
    text: 'اختار اللون اللي يريحك، والموقع يفتح بيه على أي جهاز تدخل منه بحسابك.'
  },
  {
    key: 'security', group: 'top', icon: 'check',
    find: () => on() ? pick('[data-nav="security"]') : null,
    kicker: 'حسابي',
    title: 'أمان الحساب',
    text: 'الأجهزة اللي حسابك مفتوح عليها، والباسورد. لو لقيت جهاز مش بتاعك، اخرج من كل الأجهزة من هنا.',
    go: 'أمان الحساب'
  },
  {
    key: 'support', group: 'top', icon: 'phone',
    find: () => on() ? pick('[data-nav="support"]') : null,
    kicker: 'حسابي',
    title: 'الدعم الفني',
    text: 'مشكلة في الدخول أو في حسابك، أو بيانات محتاجة تتصلح؟ كلّم الدعم الفني على واتساب أو مكالمة أو إيميل.',
    go: 'الدعم الفني'
  },
  {
    key: 'signout', group: 'top', icon: 'arrow',
    find: () => on() ? pick('[data-logout]') : null,
    kicker: 'لما تخلص',
    title: 'خروج',
    text: 'لو الجهاز بتاعك مش لازم تخرج. ولو جهاز حد تاني، اخرج لما تخلص.'
  },
  {
    key: 'doors', group: 'top', icon: 'info',
    find: () => { const v = home(); const el = v && v.querySelector('[data-gd-again]'); return shown(el) ? el : null; },
    kicker: 'دايمًا هنا',
    title: 'الشرح والجولة',
    text: 'في آخر صفحة حسابك: «شرح حسابي» بالصور، و«جولة في حسابك» ترجّعلك الجولة دي. وهتلاقيهم كمان في «الدعم الفني».',
    next: 'تمام، خلصنا'
  }
];

export const ACCOUNT = {
  key: 'account',
  steps: ACCOUNT_STEPS,
  plan: ACCOUNT_PLAN,
  label: 'جولة في حسابك',
  news: 'جديد في حسابك',
  root: 'acct-main',
  ready: () => !!home() && !home().querySelector('.ac-sk'),
  hash: '#me'
};

export function accountTour(ctx) {
  import('../guide/state.js').then(state => {
    const s = state.spotState('account');
    const at = state.spotAt('account');
    if (!at && s.v >= ACCOUNT_PLAN.v) return;
    if (!at && !s.v) state.spotDue('account');
    return import('./spotlight.js').then(m => m.autoTour(ctx, ACCOUNT));
  }).catch(() => {});
}

/* from another screen of the account («الدعم الفني»): to «حسابي» first, then the tour once it is drawn */
export function openAccountTour(o = {}) {
  if (!ACCOUNT.ready() || (location.hash && location.hash !== '#me')) location.hash = '#me';
  return new Promise(resolve => {
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > 40) { clearInterval(timer); resolve('busy'); return; }
      if (!ACCOUNT.ready()) return;
      clearInterval(timer);
      import('./spotlight.js').then(m => resolve(m.openTour({ ...o, tour: ACCOUNT })));
    }, 150);
  });
}

/* «جولة في حسابك»: the second door beside «شرح حسابي» at the end of the account's first page */
export function spotDoor(box, ctx) {
  if (!box || box.querySelector('[data-spot-open]')) return;
  import('../dom.js').then(({ h }) => import('../icons.js').then(({ iconNode }) => {
    const svg = iconNode('sparkle');
    box.append(h('button', { type: 'button', class: 'gd-again__btn gd-again__btn--spot', 'data-quiet': '', 'data-spot-open': '', onclick: () => openAccountTour({ manual: true, ctx }) },
      svg, h('span', {}, h('b', {}, 'جولة في حسابك'), h('small', {}, 'نوّرلك أجزاء حسابك واحدة واحدة'))));
  })).catch(() => {});
}
