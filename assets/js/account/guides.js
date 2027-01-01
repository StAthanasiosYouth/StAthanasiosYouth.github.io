/*
 * YOUTH ACCOUNT — Stage 02 (loaded apart from the account's first bytes: tests/account-page.e2e.mjs budget).
 *
 *   guideFor(view, route, replayTour, o)   each section of the account explains itself the first time it opens
 *                                       (guide/guides/my-*.js) and ends with its «شرح …» button; the first page's
 *                                       button replays the account's own walkthrough (onboard.js).
 *   openNow(list, step, eligible)       a new member's first steps: after the photo and the hello message, only what is
 *                                       open right now (owner): a competition running now, an event whose booking is open.
 */

const GUIDE_OF = { attendance: 'my-attendance', scanner: 'my-scanner', bookings: 'my-bookings', results: 'my-results', points: 'my-points', orders: 'my-orders', profile: 'my-profile', notifications: 'my-notify', security: 'my-security', support: 'my-support' };

import { HELLO, helloProps } from './hello.js';

export function guideFor(view, route, replayTour, { guest = false, lock = null, onboarded = true } = {}) {
  const parts = route.split('/');
  const part = parts[1] || 'home';
  if (parts.length > 2 && part !== 'bookings') return;   // one result or order: its list has the guide
  // locked (outside the service's age): the screen itself says why, and its guide waits for the day it opens
  if (lock && (part === 'attendance' || part === 'points')) return;
  import('../guide/engine.js').then(m => {
    if (!view.isConnected) return;   // the member already moved on: this screen's guide is not theirs any more
    if (part === 'home') {
      const box = m.replayButton(view, 'شرح «حسابي»', 'اتفرّج على شرح حسابك تاني', replayTour);
      // the account's spotlight tour (tour/account.js): its door beside the guide's, and once by itself
      // (after the picture walkthrough when that is still due: it asks again when the walkthrough ends)
      import('../tour/account.js').then(t => {
        t.spotDoor(box || view.querySelector('[data-gd-again]'), { guest, lock });
        if (onboarded) t.accountTour({ guest, lock });
      }).catch(() => {});
    }
    // the first visit: the guide comes before the section is read (owner, 2026-12-09), and only on its own screen
    else if (GUIDE_OF[part]) m.autoGuide(GUIDE_OF[part], { replay: view, hash: true, delay: 0, quick: true });
  }).catch(() => {});
}

export async function openNow(list, step, eligible, email) {
  list.append(step(2, false, HELLO.title, HELLO.sub, helloProps(email)));
  const [C, T] = await Promise.all([import('../content.js'), import('../schedule.js')]);
  let c = C.readCached();
  try { c = await C.fetchContent(); } catch { /* the kept copy */ }
  if (!c || !list.isConnected) return;
  const now = T.stamp(T.zonedNow());
  const comp = (c.competitions || []).find(x => x.startAt && x.startAt <= now && (!x.endAt || now < x.endAt));
  const ev = (c.events || []).find(e => e.booking && (!e.booking.opensAt || e.booking.opensAt <= now) && now < (e.booking.closesAt || e.startAt));
  let n = 2;
  if (comp) list.append(step(++n, false, 'شارك في «' + (comp.shortTitle || comp.title) + '»', eligible ? 'مفتوحة دلوقتي، وبتكسب منها نقط تبدّلها بهدايا' : 'مفتوحة دلوقتي، ونتيجتك بتوصلك هنا', { href: new URL('../competition/' + comp.slug + '/', location.href).href, 'data-suggest': 'competition' }));
  if (ev) list.append(step(++n, false, 'احجز «' + (ev.shortTitle || ev.title) + '»', 'الحجز مفتوح دلوقتي', { href: new URL('../events/' + ev.slug + '/', location.href).href, 'data-suggest': 'event' }));
}
