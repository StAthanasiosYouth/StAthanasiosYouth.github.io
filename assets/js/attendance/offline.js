/*
 * THE ACCOUNT WITH NO CONNECTION (approved look: docs/attendance/shots/7-offline): the attendance code works, the
 * servant's scanner works and keeps what it scans; the rest says it needs the connection. As soon as the connection
 * is back the account opens as usual, on the section that was open.
 */

import { h } from '../dom.js';
import { ic, arch, row, rows, section } from '../account/parts.js';
import { readFace } from '../account/link.js';
import { cleanRoute } from '../account/model.js';
import { sheet } from './card.js';
import { readPass, watchQueue } from './store.js';
import { passView, scannerView } from './page.js';

export async function openOffline(main, { retry }) {
  await sheet();
  watchQueue();
  const pass = readPass();
  const face = readFace(localStorage, sessionStorage) || { firstName: (pass && pass.name || '').split(' ')[0], photo: '' };
  const bar = h('p', { class: 'at-off', role: 'status' }, ic('wifi'), pass && pass.code ? 'إنت من غير نت. كود حضورك شغال.' : 'إنت من غير نت.');
  const off = (icon, title) => row({ icon, title, sub: 'محتاج نت', attrs: { 'aria-disabled': 'true', 'data-off': '' } });
  const home = () => h('div', { class: 'ac-view', 'data-offline': '' },
    h('section', { class: 'ac-hero' }, arch({ firstName: face.firstName, photo: face.photo || '' }, { size: 'l' }),
      h('h1', { class: 'ac-hero__hi', tabindex: '-1' }, face.firstName ? (new Date().getHours() < 12 ? 'صباح الخير يا ' : 'مساء الخير يا ') + face.firstName : 'أهلاً بيك'), h('p', { class: 'ac-hero__sub' }, 'الباقي هيرجع لما النت يرجع')),
    rows(pass ? row({ icon: pass.lock ? 'lock' : 'check', title: 'كود حضوري', sub: pass.lock ? 'مقفول دلوقتي' : 'شغال من غير نت', href: '#me/attendance' }) : null,
      pass && pass.servant ? row({ icon: 'camera', title: 'سكانر الحضور', sub: 'بيحفظ على موبايلك لحد ما النت يرجع', href: '#me/scanner' }) : null),
    section('محتاج نت', rows(off('ticket', 'حجوزاتي'), off('trophy', 'مسابقاتي ونتايجي'), off('star', 'نقاطي والمتجر'))));

  let live = true;
  let turn = 0;
  const draw = async () => {
    if (!live) return;
    const mine = ++turn;
    const route = cleanRoute(location.hash);
    const view = pass && route === '#me/attendance' ? await passView({ offline: true })
      : pass && pass.servant && route === '#me/scanner' ? await scannerView({ offline: true }) : home();
    if (!live || mine !== turn) return;
    main.dataset.state = 'ready';
    main.replaceChildren(h('div', { class: 'ac-wrap' }, view));
    scrollTo({ top: 0 });
  };
  const back = () => {
    if (!live || document.querySelector('.at-dialog[open]')) return;   // a card in hand is finished first
    live = false;
    clearInterval(timer);
    removeEventListener('hashchange', draw);
    removeEventListener('online', back);
    bar.remove();
    retry();
  };
  document.querySelector('.at-off')?.remove();
  document.body.prepend(bar);
  addEventListener('hashchange', draw);
  addEventListener('online', back);
  // «online» doesn't fire when the connection was there all along and only bad: ask again now and then
  const timer = setInterval(() => { if (navigator.onLine !== false && !document.hidden && !document.querySelector('video')) back(); }, 20000);
  await draw();
}
