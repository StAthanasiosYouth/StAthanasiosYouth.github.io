/*
 * «خبزنا اليومي» P6 — how each notification looks: Android (the shade, with the big picture), iPhone (the site on the
 * Home Screen: no big picture, the app's own icon — iOS's limit) and Chrome on Windows, the stage approved in W1.
 * Plus the site's bell (assets/js/bell.js rows inside the real sheet, sheets.css) with the two new kinds.
 *
 *   ?d=occ     4 Dec 2026: a verse day AND our patron's day — «خبزنا اليومي» 8:00, then «مناسبات كنيستنا» 9:00
 *   ?d=feast   1 Dec 2026: no verse (no program), a saint's day — «نحب نفكّرك» 8:00
 *   ?d=gap     a youth who chose 9:10 for «خبزنا اليومي»: the occasion waits for the gap → 9:40, on that device only
 *   ?d=bell    the site's bell on 4 Dec: the occasion in the list, with its icon and kind
 * The texts are the published ones (daily-bread/data/occasions.json, feasts/2026-12.json); the verse is a sample topic.
 */
import { iconSvg } from '../../../../assets/js/icons.js';

const q = new URLSearchParams(location.search);
const app = document.getElementById('app');
const si = n => iconSvg(n);
const ROOT = '../../../../';
const D = ['occ', 'feast', 'gap', 'bell'].includes(q.get('d')) ? q.get('d') : 'occ';
const clip = (s, n) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const firstSentence = s => String(s).split('\n')[0].split(/(?<=[.!؟])\s/)[0];
// the word's first paragraph only repeats the day's name; the second carries its meaning
const secondSentence = s => (String(s).split('\n').filter(Boolean)[1] || '').split(/(?<=[.!؟])\s/)[0];
const noLead = s => s.replace(/^في مثل هذا اليوم، الموافق [^،]+، /, '');

const OCC = await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json());
const FEASTS = await fetch(ROOT + 'daily-bread/data/feasts/2026-12.json').then(r => r.json());
const occ = OCC.occasions.find(o => o.id === 'abusefeinmartyrdom');
const feast = FEASTS.feasts.find(f => f.date === '2026-12-01');
const IMG = {
  bread: ROOT + 'assets/img/bread/mark-192.png', breadBig: ROOT + 'assets/img/bread/push-image.webp', badge: ROOT + 'assets/img/push-badge.png',
  church: ROOT + 'assets/img/bread/church-logo-256.webp',
  occBig: ROOT + occ.pictures[0].img.slice(1), feast: ROOT + feast.img.slice(1).replace('.webp', '-480.webp'), feastBig: ROOT + feast.img.slice(1),
  app: ROOT + 'assets/img/icon-192.png'
};

/* the three notifications (the Worker's texts, decisions 1–3) */
const N = {
  bread: { app: 'خبزنا اليومي', icon: IMG.bread, big: IMG.breadBig, title: 'أنا هو خبز الحياة', body: '«أنا هو خبز الحياة. من يقبل إلي فلا يجوع، ومن يؤمن بي فلا…» — يوحنا ٦: ٣٥' },
  occ: { app: 'مناسبات كنيستنا', icon: IMG.church, big: IMG.occBig, title: occ.headline, body: clip(occ.who + ' · ' + noLead(firstSentence(occ.lead)), 110) },
  feast: { app: 'نحب نفكّرك', icon: IMG.feast, big: IMG.feastBig, title: 'نحب نفكّرك 🤍', body: clip('النهارده تذكار ' + feast.name + ' (' + feast.kind + '). ' + secondSentence(feast.word), 120) }
};

const aNote = (n, time, { big = true } = {}) => `<div class="nf-a"><div class="nf-a__top"><img src="${IMG.badge}" alt="" style="background:#0b2a4c;padding:3px"><span class="nf-a__app">أسرة البابا أثناسيوس</span> · ${n.app} · ${time}</div>
  <div class="nf-a__body"><div><b>${n.title}</b><p>${n.body}</p></div><img class="nf-a__thumb" src="${n.icon}" alt="" style="object-fit:cover"></div>${big ? `<img class="nf-a__big" src="${n.big}" alt="">` : ''}</div>`;
const iNote = (n, when) => `<div class="nf-i"><img src="${IMG.app}" alt=""><div class="nf-i__top"><span class="nf-i__app">أسرة البابا أثناسيوس</span><span>${when}</span></div><b>${n.title}</b><p>${clip(n.body, 90)}</p></div>`;
const wNote = n => `<div class="nf-w"><div class="nf-w__top"><img src="${IMG.app}" alt="">Google Chrome</div><div class="nf-w__body"><img src="${n.icon}" alt="" style="object-fit:cover"><div><b>${n.title}</b><p>${n.body}</p><p class="nf-w__site">stathanasiosyouthsafaga.social</p></div></div></div>`;

function stage({ date, clock, android, ios, desk, capA, capI, gap }) {
  return `<div class="nf-stage">
    <div><p class="nf-cap">Android <small>${capA}</small></p><div class="nf-android"><div class="nf-android__clock"><span>${clock}</span><span>▾ ▴ ▮</span></div>${android}</div>${gap || ''}</div>
    <div><p class="nf-cap">iPhone <small>${capI}</small></p><div class="nf-ios nf-ios--two"><div class="nf-ios__date">${date}</div><div class="nf-ios__time">${clock}</div><div class="nf-ios__stack">${ios}</div><span class="nf-ios__bar"></span></div></div>
    <div><p class="nf-cap">الكمبيوتر <small>Chrome على Windows</small></p><div class="nf-desk">${desk}<div class="nf-desk__task"></div></div></div>
  </div>`;
}

const HEAD = {
  occ: ['يوم فيه آية ومناسبة', 'الجمعة ٤ ديسمبر (٢٥ هاتور): عيد استشهاد أبي سيفين. «خبزنا اليومي» ٨:٠٠ في ميعاده، وبعده «مناسبات كنيستنا» ٩:٠٠. الاتنين بيوصلوا، ومحدش بيلغي التاني.'],
  feast: ['يوم من غير آية', 'التلات ١ ديسمبر (٢٢ هاتور)، ومفيش برنامج شغال: «نحب نفكّرك» ٨:٠٠ بتذكار قديسي اليوم وصورتهم.'],
  gap: ['الفاصل على جهاز واحد', 'شاب مختار ٩:١٠ لـ«خبزنا اليومي». المناسبة ميعادها ٩:٠٠، فبتتأخر عنده هو بس لـ٩:٤٠ (الفاصل نص ساعة بعد خبزنا). باقي الشباب بيوصلهم ٩:٠٠.'],
  bell: ['في الجرس', 'المناسبة و«نحب نفكّرك» بيظهروا في جرس الموقع في ميعادهم، وبيفضلوا ٣ أيام زي أي إشعار. الضغط على المناسبة بيفتح «كنيستنا» على كارت اليوم، و«نحب نفكّرك» بيفتح «النهارده» على كارت التذكار.']
};

function page(body) {
  const tabs = [['occ', 'آية + مناسبة'], ['feast', 'نحب نفكّرك'], ['gap', 'الفاصل'], ['bell', 'الجرس']];
  return `<header class="p6-ph"><h1>${HEAD[D][0]}</h1><p>${HEAD[D][1]}</p><nav>${tabs.map(([k, w]) => `<a href="?d=${k}" ${k === D ? 'aria-current="page"' : ''}>${w}</a>`).join('')}</nav></header>${body}`;
}
const NOTE = `<p class="br-hint p6-note">${si('info')}<span>الصورة الكبيرة على Android بس. iPhone بيعرض أيقونة الموقع المتثبّت، والكمبيوتر بيعرض الأيقونة الصغيرة. الصوت صوت الجهاز نفسه (الويب مبيسمحش بصوت مخصوص). كل نوع ليه مكانه في الإشعارات، فمحدش بيستبدل التاني.</span></p>`;

function render() {
  if (D === 'occ') {
    app.innerHTML = page(stage({ date: 'الجمعة ٤ ديسمبر', clock: '9:00', capA: 'المناسبة فوق، وخبزنا من ساعة تحت', capI: 'الموقع متثبّت على الشاشة الرئيسية',
      android: aNote(N.occ, '٩:٠٠ ص') + aNote(N.bread, '٨:٠٠ ص', { big: false }),
      ios: iNote(N.occ, 'الآن') + iNote(N.bread, 'من ساعة'), desk: wNote(N.occ) }) + NOTE);
  } else if (D === 'feast') {
    app.innerHTML = page(stage({ date: 'التلات ١ ديسمبر', clock: '8:00', capA: 'بصورة القديسين', capI: 'الموقع متثبّت على الشاشة الرئيسية',
      android: aNote(N.feast, '٨:٠٠ ص'), ios: iNote(N.feast, 'الآن'), desk: wNote(N.feast) }) + NOTE);
  } else if (D === 'gap') {
    const g = `<div class="p6-gap"><span>٩:٠٠ — المناسبة لكل الشباب</span><span><b>٩:١٠</b> — «خبزنا اليومي» عند الشاب ده (ميعاده هو)</span><span><b>٩:٤٠</b> — المناسبة عنده هو، بعد الفاصل (٣٠ دقيقة)</span></div>`;
    app.innerHTML = page(stage({ date: 'الجمعة ٤ ديسمبر', clock: '9:40', capA: 'جهاز الشاب اللي مختار ٩:١٠', capI: 'نفس الشاب على iPhone', gap: g,
      android: aNote(N.occ, '٩:٤٠ ص', { big: false }) + aNote(N.bread, '٩:١٠ ص', { big: false }),
      ios: iNote(N.occ, 'الآن') + iNote(N.bread, 'من ٣٠ دقيقة'), desk: wNote(N.occ) }) + NOTE);
  } else bell();
  document.documentElement.dataset.ready = '1';
}

/* the bell: the real sheet (sheets.css) and rows (bell.js notificationRow), with the two new kinds */
function bell() {
  app.innerHTML = page('<div class="p6-bellpage"></div>');
  const row = (cls, icon, title, msg, label, thumb, isNew) => `<li><a class="note-item note-item--${cls}${isNew ? ' is-new' : ''}" href="#"><span class="note-item__icon" aria-hidden="true">${icon}</span>
    <span class="note-item__text"><span class="note-item__title">${title}</span><span class="note-item__message">${msg}</span><span class="note-item__time">${label}</span></span>${thumb ? `<span class="note-item__thumb"><img src="${thumb}" alt=""></span>` : ''}</a></li>`;
  const d = document.createElement('dialog');
  d.className = 'sheet sheet--panel';
  d.innerHTML = `<div class="sheet__panel"><div class="sheet__grip" aria-hidden="true"></div><div class="sheet__head"><h2 class="sheet__title">الإشعارات</h2><button class="sheet__close" type="button" aria-label="قفل">${si('close')}</button></div>
    <div class="sheet__body"><div class="inbox"><section class="inbox__group"><h3 class="inbox__day">النهارده</h3><ul class="inbox__list">
      ${row('occasion', `<img src="${IMG.church}" alt="" style="width:30px;height:30px;object-fit:contain">`, N.occ.title, clip(N.occ.body, 80), 'مناسبات كنيستنا · من ١٠ دقايق', IMG.occBig, true)}
      ${row('meeting', si('church'), 'اجتماع الشباب الجمعة ٧ بالليل', 'موضوع الأسبوع: الصلاة في الضيق', 'الاجتماع · من ٣ ساعات', '', false)}
    </ul></section><section class="inbox__group"><h3 class="inbox__day">امبارح</h3><ul class="inbox__list">
      ${row('feast', si('sparkle'), 'نحب نفكّرك 🤍', 'النهارده تذكار القديسة مارينا: تكريس كنيستها', 'نحب نفكّرك · امبارح', ROOT + 'media/2026/img-862523a6-480.webp', false)}
    </ul></section></div></div></div>`;
  document.body.append(d);
  d.showModal();
}
render();
