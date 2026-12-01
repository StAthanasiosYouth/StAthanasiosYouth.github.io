/*
 * «خبزنا اليومي» P6 — the member's «إعداداتي» with the new card «إشعارات تانية»: «مناسبات كنيستنا» and «نحب نفكّرك»,
 * each on its own switch (on by default, like «فكّرني», W6), independent of «فكّرني».
 * The page is the LIVE /daily-bread/?s=reminders AS BUILT (tools/capture-page.mjs → page-shell.json), styled by the real
 * main.css + nav.css + bread.css; «فكّرني» is shown on at 8:00 (as on a device with the site's notifications on). New: p6.css.
 *
 *   &w=desktop|phone   the captured markup (default: by width)     &off=1   the site's notifications are off on this device
 *   &occ=0 / &feast=0  that kind turned off                         nothing is saved
 */
import { iconSvg } from '../../../../assets/js/icons.js';
import { bi } from '../../../../assets/js/bread/icons.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const app = document.getElementById('app');
const si = n => iconSvg(n);
const ROOT = '../../../../';
const SHELL = await fetch('page-shell.json').then(r => r.json());
const size = q.get('w') || (innerWidth <= 640 ? 'phone' : 'desktop');
const cap = SHELL.sizes[size].reminders;
for (const [k, v] of Object.entries(cap.htmlAttrs)) if (k !== 'style') html.setAttribute(k, v);
document.body.className = cap.bodyClass;

const S = { off: q.get('off') === '1', occ: q.get('occ') !== '0', feast: q.get('feast') !== '0', remind: q.get('off') !== '1' };

/* «فكّرني» as the real page draws it with the site's notifications on (renderReminders, one time: the default 8:00) */
const TIMES = `<div class="br-times"><div class="br-time"><span class="br-time__clock">${si('clock')}</span><div><b>٨:٠٠ <small class="br-time__ap">ص</small></b><small>الصبح</small></div></div>
  <label class="br-add">${bi('plus')}ضيف ميعاد (لحد ٣)<input class="br-add__time" type="time" step="900" aria-label="ميعاد جديد"></label></div>`;

/* the new card */
function others() {
  const row = (k, ic, name, hint, on) => `<div class="br-remind p6-kind"><span class="br-remind__ic p6-kind__ic${k === 'occ' ? ' p6-kind__ic--occ' : ''}">${ic}</span><div><b>${name}</b><small>${hint}</small></div>
    <button class="br-switch" role="switch" aria-checked="${on && !S.off}" aria-label="${name}" data-kind="${k}" ${S.off ? 'disabled' : ''}></button></div>`;
  return `<section class="widget br-card p6-others"><h2 class="br-kicker">${si('bell')}إشعارات تانية</h2>
    ${row('occ', `<img src="${ROOT}assets/img/bread/church-logo-128.webp" alt="">`, 'مناسبات كنيستنا', 'عيد شفيع كنيستنا، وأعياد البابا أثناسيوس، وأعياد آبائنا. الساعة ٩:٠٠ الصبح يوم المناسبة', S.occ)}
    ${row('feast', bi('sun'), 'نحب نفكّرك', 'تذكار قديس اليوم، في الأيام اللي مفيهاش آية. الساعة ٨:٠٠ الصبح', S.feast)}
    <p class="br-hint br-gap">${si('info')}<span>${S.off ? '<b>إشعارات الموقع مقفولة على الجهاز ده.</b> شغّل «فكّرني» فوق الأول، وبعدها تقدر تختار هنا.' : 'كل واحد مستقل عن «فكّرني». ومفيش اتنين بيوصلوا ورا بعض: بينهم نص ساعة على الأقل، وخبزنا دايمًا الأول.'}</span></p></section>`;
}

function render() {
  let a = cap.app.replaceAll('"/assets/', `"${ROOT}assets/`).replaceAll('"/media/', `"${ROOT}media/`);
  if (S.remind) {
    a = a.replace('<small>مقفولة دلوقتي</small>', '<small>شغالة على الجهاز ده</small>').replace('aria-checked="false" aria-label="فكّرني كل يوم"', 'aria-checked="true" aria-label="فكّرني كل يوم"');
    a = a.replace(/<p class="br-hint br-gap14">[\s\S]*?<\/p>/, TIMES);
  }
  // the new card right under «فكّرني كل يوم» (before «شكل القراءة»)
  const at = a.indexOf('<section class="widget br-card"><h2 class="br-kicker">', a.indexOf('فكّرني كل يوم'));
  a = a.slice(0, at) + others() + a.slice(at);
  app.innerHTML = a;
  html.classList.remove('is-intro');
  html.dataset.ready = '1';
}
document.addEventListener('click', e => {
  const k = e.target.closest('[data-kind]');
  if (k && !S.off) { S[k.dataset.kind] = !S[k.dataset.kind]; render(); }
  if (e.target.closest('a')) e.preventDefault();
});
render();
