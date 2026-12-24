/* Attendance: the proposed member and servant screens (?s=<key>), on the site's own CSS. Example data only. */
import { h } from '../../../assets/js/dom.js';
import { ic, arch, row, rows, section, head, note } from '../../../assets/js/account/parts.js';
import { qrSvg } from '../../../assets/js/attendance/qr.js';

const FACE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#7f97ad"/><circle cx="50" cy="40" r="19" fill="#e9d2bb"/><path d="M12 104c2-28 18-38 38-38s36 10 38 38z" fill="#21405f"/><path d="M30 38c0-28 40-28 40 0-6-9-14-11-20-11s-14 2-20 11z" fill="#2b2320"/></svg>');
const PERSON = { firstName: 'كيرلس', photo: FACE };

const LINK = 'https://stathanasiosyouthsafaga.social/#att/examplecode23456';
function qr() {
  const box = h('div', { class: 'at-qr', role: 'img', 'aria-label': 'كود الحضور' });
  box.innerHTML = qrSvg(LINK, { logo: '../../../assets/img/logo-256.webp' });
  return box;
}

const bar = () => h('header', { class: 'cbar' },
  h('a', { class: 'cbar__brand', href: '#' }, h('img', { src: '../../../assets/img/logo-128.webp', width: 34, height: 34, alt: '' }), h('span', { class: 'cbar__name' }, 'أسرة البابا أثناسيوس')),
  h('a', { class: 'cbar__home', href: '#' }, 'ارجع للموقع'));
const page = (...kids) => [bar(), h('main', { class: 'ac-main' }, h('div', { class: 'ac-wrap' }, h('div', { class: 'ac-view' }, kids)))];
const btn = (text, primary) => h('button', { type: 'button', class: 'btn ' + (primary ? 'btn--primary' : '') }, text);
const off = el => { el.classList.add('at-row--off'); return el; };
const hero = sub => h('section', { class: 'ac-hero' }, arch(PERSON, { size: 'l' }), h('h1', { class: 'ac-hero__hi' }, 'مساء الخير يا كيرلس'), h('p', { class: 'ac-hero__sub' }, sub));

const pass = (...under) => page(head('كود حضوري'),
  h('section', { class: 'at-pass' }, h('p', { class: 'at-pass__name' }, 'كيرلس سامي'), h('div', { class: 'at-qrframe' }, qr()), h('p', { class: 'at-pass__hint' }, 'وريه للخادم وإنت داخل الاجتماع أو وإنت خارج')),
  under);

const fact = (k, v, ltr) => h('div', { class: 'ac-fact' }, h('dt', {}, k), h('dd', { dir: ltr ? 'ltr' : null }, v));
const check = on => h('label', { class: 'at-check' }, h('input', { type: 'checkbox', checked: on ? '' : null }), 'سجّل على طول المرات الجاية من غير ما أدوس');
const card = (...foot) => [
  h('img', { class: 'at-home', src: '../shots/0-home.png', alt: '' }),
  h('div', { class: 'at-veil' }, h('section', { class: 'at-card' },
    h('div', { class: 'at-card__who' }, arch(PERSON, { size: 'l' }), h('h1', { class: 'at-card__name' }, 'كيرلس سامي عادل')),
    h('dl', { class: 'ac-facts' }, fact('الموبايل', '010 0000 0000', true), fact('الإيميل', 'example@mail.com', true), fact('تاريخ الميلاد', '١٤ مارس ٢٠٠٦')),
    foot))];

const SCREENS = {
  account: () => page(hero('كود حضورك جاهز'),
    rows(row({ icon: 'check', title: 'كود حضوري', sub: 'وريه للخادم وإنت داخل أو وإنت خارج', href: '#' })),
    section('نشاطي', rows(row({ icon: 'ticket', title: 'حجوزاتي', sub: 'مفيش حجوزات جاية', href: '#' }), row({ icon: 'trophy', title: 'مسابقاتي ونتايجي', sub: 'لسه ما شاركتش', href: '#' }), row({ icon: 'star', title: 'نقاطي والمتجر', sub: '١٢٠ نقطة', href: '#' })))),
  pass: () => pass(btn('حمّل الكود على موبايلك', true), note('الكود ثابت، وبيفتح من غير نت.', { icon: 'wifi' })),
  done: () => [h('div', { class: 'at-push' }, h('img', { src: '../../../assets/img/logo-128.webp', alt: '' }), h('p', {}, h('b', {}, 'أسرة البابا أثناسيوس'), h('span', {}, 'تم تسجيل حضورك في الاجتماع اليوم'))),
    ...pass(h('div', { class: 'at-done' }, ic('check'), h('p', {}, h('b', {}, 'تم تسجيل حضورك'), h('span', {}, 'الأحد ٢٧ ديسمبر، ٧:١٢ م'))))],
  confirm: () => card(h('div', { class: 'at-btns' }, btn('سجّل الحضور', true), btn('تراجع')), check(false)),
  auto: () => card(h('p', { class: 'at-ok' }, ic('check'), 'تم تسجيل الحضور'), h('div', { class: 'at-btns' }, btn('تمام', true), btn('تراجع')), check(true)),
  scanner: () => page(head('سكانر الحضور'),
    h('div', { class: 'at-cam' }, h('div', { class: 'at-cam__phone' }, qr()), h('span', { class: 'at-cam__frame' })),
    h('p', { class: 'ac-lead' }, 'وجّه الكاميرا على كود المخدوم.'), btn('سجّل بالاسم من غير كود')),
  offline: () => [h('p', { class: 'at-off' }, ic('wifi'), 'إنت من غير نت. كود حضورك شغال.'), ...page(hero('الباقي هيرجع لما النت يرجع'),
    rows(row({ icon: 'check', title: 'كود حضوري', sub: 'شغال من غير نت', href: '#' })),
    section('محتاج نت', rows(off(row({ icon: 'ticket', title: 'حجوزاتي', sub: 'محتاج نت' })), off(row({ icon: 'trophy', title: 'مسابقاتي ونتايجي', sub: 'محتاج نت' })), off(row({ icon: 'star', title: 'نقاطي والمتجر', sub: 'محتاج نت' })))))]
};

const key = new URLSearchParams(location.search).get('s') || 'pass';
document.body.append(...(SCREENS[key] || SCREENS.pass)().flat(9).filter(Boolean));
document.body.dataset.ready = '1';
