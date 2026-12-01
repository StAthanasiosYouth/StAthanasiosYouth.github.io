/*
 * «خبزنا اليومي» P6 — the clickable preview of the admin's new «الإشعارات» tab: the three automatic notifications, the
 * gap, and «الإشعارات الجاية» with each one's state, the per-occasion time and stop. Inside the LIVE admin shell
 * (../p3/admin-shell.json, captured from /admin/ itself), styled by the real admin/admin.css and P3's approved layer.
 * Only components the admin already has: card, setcard / setrow / switch, seg, p8-list / p8-item / p8-tag, ba-push,
 * ba-note, the modal. Nothing is saved, nothing is sent.
 *
 * «الإشعارات الجاية» is computed HERE from the PUBLISHED files (daily-bread/data/occasions.json, feasts/2026-12.json)
 * with the site's own rules (assets/js/bread/occasions.js): every year by itself, «نحب نفكّرك» never on a day an
 * occasion covers. Today = 1 Dec 2026, 10:00 (the preview's), as if the switch were on and there were no program.
 *
 *   ?m=list (default)  the tab          &f=occ|feast|sent  a filter
 *   &m=time            «غيّر الميعاد» on Abu Sefein's day      &m=stop   «وقّف» on an occasion      &m=test   the test send
 *   &m=off             the main switch off (as on Production today)       &m=settings   «الإعدادات» (the pointer)
 *   &m=occasion        the occasion's own window («المناسبات»): the new «الإشعار» row
 */
import { cleanOccasions, upcoming, feastHidden, occasionsOnDay, copticDay } from '../../../../assets/js/bread/occasions.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = '../../../../';
const GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const WD = ['الحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const dText = iso => { const [, m, d] = iso.split('-').map(Number); return `${AR(d)} ${GM[m - 1]}`; };
const wText = iso => WD[new Date(iso + 'T00:00:00Z').getUTCDay()];
const addDays = (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const clock = t => { const [h, m] = t.split(':').map(Number); return `${AR((h % 12) || 12)}:${AR(String(m).padStart(2, '0'))} ${h < 12 ? 'ص' : 'م'}`; };

const SHELL = await fetch('../p3/admin-shell.json').then(r => r.json());
const ICONS = SHELL.desktop.icons;
const ic = n => ICONS[n] || ICONS.info;
for (const [k, v] of Object.entries(SHELL.desktop.htmlAttrs)) if (k !== 'class') html.setAttribute(k, v);
if (q.get('mode') === 'light') { html.dataset.mode = 'light'; html.dataset.theme = 'light'; }

const OCC = cleanOccasions(await fetch(ROOT + 'daily-bread/data/occasions.json').then(r => r.json()));
const FEASTS = await fetch(ROOT + 'daily-bread/data/feasts/2026-12.json').then(r => r.json());
const TODAY = '2026-12-01';
const NOW = '10:00';

const S = {
  m: q.get('m') || 'list', f: q.get('f') || 'all',
  on: q.get('m') !== 'off',
  kinds: { bread: true, feast: true, occ: true },
  time: { bread: '08:00', feast: '08:00', occ: '09:00' },
  gap: 30,
  // the per-occasion rules (bread_note_rules): a time of its own, or stopped (this year / always)
  rules: { theophilusrepose: { time: '19:00' }, ordination2021: { off: 'year' } }
};

/* ---------- «الإشعارات الجاية»: the next notes, from the published files ---------- */
const OCC_ORDER = ['patron', 'family', 'diocese', 'fathers', 'church', 'local'];
const titleOf = o => o.headline || o.who || o.id;
function notes() {
  const out = [];
  // the occasions: one notification a day (the most important leads, decision 10)
  const byDay = new Map();
  for (const { o, at } of upcoming(OCC, TODAY)) if (at <= addDays(TODAY, 140)) (byDay.get(at) || byDay.set(at, []).get(at)).push(o);
  for (const [day, list] of byDay) {
    list.sort((a, b) => OCC_ORDER.indexOf(a.type) - OCC_ORDER.indexOf(b.type));
    const o = list[0];
    const rule = S.rules[o.id] || {};
    out.push({ kind: 'occ', day, id: o.id, title: titleOf(o), more: list.length - 1, time: rule.time || S.time.occ, own: !!rule.time, off: rule.off || null });
  }
  // «نحب نفكّرك»: the published month only (December); no verse (no program); never a day an occasion covers
  for (const f of FEASTS.feasts) {
    if (f.date < TODAY) continue;
    const covered = feastHidden(f, occasionsOnDay(OCC, f.date));
    out.push({ kind: 'feast', day: f.date, title: 'النهارده تذكار ' + f.name, time: S.time.feast, covered });
  }
  return out.sort((a, b) => (a.day + a.time < b.day + b.time ? -1 : 1));
}
/* the state words (decision: what the admin reads) */
function state(n) {
  if (!S.on) return ['مش هيتبعت: الإشعارات التلقائية مقفولة', 'off'];
  if (!S.kinds[n.kind]) return ['مش هيتبعت: النوع ده مقفول', 'off'];
  if (n.kind === 'feast' && n.covered) return ['مش هيتبعت: المناسبة بتغطّيه', 'off'];
  if (n.off === 'always') return ['موقوف على طول', 'warn'];
  if (n.off === 'year') return ['موقوف السنة دي', 'warn'];
  if (n.day === TODAY && n.time <= NOW) return [`اتبعت ${clock(n.time)} لـ${AR(124)} جهاز`, 'ok'];
  if (n.day === '2026-12-04' && n.kind === 'occ') return [`متجدول · ${AR(14)} جهاز هيتأخروا للفاصل`, 'info'];
  return ['متجدول', 'info'];
}

/* ---------- the live shell ---------- */
const TABS = [['breadprograms', 'البرامج'], ['breadnew', 'برنامج جديد'], ['breadfeasts', 'الأعياد'], ['people', 'الشخصيات'], ['occasions', 'المناسبات'], ['breadstats', 'الإحصائيات'], ['breadrefl', 'التأملات'], ['breadtalk', 'التعليقات'], ['breadnotify', 'الإشعارات'], ['breadsettings', 'الإعدادات']];
function shell(view, cur) {
  let s = SHELL.desktop.shell.replaceAll('"../assets/', `"${ROOT}assets/`);
  s = s.replace(/<nav class="tabs" id="subtabs"[\s\S]*?<\/nav>/, `<nav class="tabs" id="subtabs" aria-label="الأقسام الفرعية">${TABS.map(([k, w]) => `<button class="tab" type="button" data-tab="${k}" ${k === cur ? 'aria-current="page"' : ''}>${w}</button>`).join('')}</nav>`);
  const a = s.indexOf('<main class="view"'), b = s.indexOf('</main>', a) + 7;
  return s.slice(0, a) + `<main class="view" id="view" data-area="bread"><div class="ba sa" style="--i: 0;">${view}</div></main>` + s.slice(b);
}
const card = (icon, title, hint, acts, body, cls = '') =>
  `<section class="card p8-card ${cls}"><div class="p8-card__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="p8-card__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div>${acts ? `<div class="p8-card__acts">${acts}</div>` : ''}</div>${body}</section>`;
const btn = (label, icon, kind = '', attrs = '') => `<button class="btn${kind ? ' ' + kind : ''}" type="button" ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
const tag = (t, tone = 'info') => `<span class="p8-tag p8-tag--${tone}">${t}</span>`;
const chip = (k, label) => `<button class="filter-chip seg__btn" type="button" data-f="${k}" aria-pressed="${S.f === k}">${label}</button>`;
const sw = (on, label, attrs = '') => `<label class="switch switch--bare"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${label}" ${attrs}><span class="switch__track" aria-hidden="true"></span></label>`;
const setrow = (label, hint, ctl, cls = '') => `<div class="setrow ${cls}"><div class="setrow__text"><b class="setrow__label">${label}</b>${hint ? `<small class="setrow__hint">${hint}</small>` : ''}</div><div class="setrow__ctl">${ctl}</div></div>`;
const setcard = (icon, title, hint, rows) => `<section class="card setcard"><div class="setcard__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="setcard__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div></div>${rows}</section>`;
const timeIn = (k, v) => `<input class="input ba-time" value="${clock(v)}" aria-label="الميعاد" inputmode="text" data-time="${k}" style="width:120px">`;
const push = (img, app, time, title, body) => `<div class="ba-push"><div class="ba-push__top"><img src="${img}" alt="">أسرة البابا أثناسيوس · ${app} · ${time}</div><b>${title}</b><p>${body}</p></div>`;

/* ---------- the tab ---------- */
const KINDS = {
  bread: { icon: 'bread', name: 'خبزنا اليومي', img: ROOT + 'assets/img/bread/mark-192.png',
    when: 'كل يوم فيه آية. كل شاب في المواعيد اللي اختارها (لحد ٣)، واللي مختارش في الميعاد ده',
    look: ['أنا هو خبز الحياة', '«أنا هو خبز الحياة. من يقبل إلي فلا يجوع…» — يوحنا ٦: ٣٥'] },
  feast: { icon: 'sparkle', name: 'نحب نفكّرك', img: ROOT + 'media/2026/img-2bb459b0-480.webp',
    when: 'بس في يوم مفيهوش آية، وفيه تذكار في «الأعياد» المنشورة. مش في يوم مناسبة بتغطّي نفس القديس',
    look: ['نحب نفكّرك 🤍', 'النهارده تذكار القديسان قزمان ودميان وإخوتهما وأمهم. تحتفل الكنيسة بتذكار استشهاد…'] },
  occ: { icon: 'church', name: 'مناسبات كنيستنا', img: ROOT + 'assets/img/bread/church-logo-128.webp',
    when: 'يوم كل مناسبة في «المناسبات»، كل سنة لوحدها. أي مناسبة تقدر تديها ميعاد خاص أو توقّفها من القايمة تحت',
    look: ['النهارده عيد استشهاد شفيع كنيستنا', 'الشهيد العظيم أبي سيفين (فيلوباتير مرقوريوس) · تحتفل كنيستنا بعيد استشهاد شفيعها…'] }
};
function kindCard(k) {
  const K = KINDS[k];
  const chosen = k === 'occ' ? `<p class="ba-note" style="margin:8px 0 0">${ic('info')}<span><b>الميعاد ده لسه بتختاره انت</b> (الخطة §٣): ٩:٠٠ ص هو المقترح. اختيارات تانية: ١٠:٠٠ ص، ١٢:٠٠ م، ٧:٠٠ م.</span></p>` : '';
  return setcard(K.icon, K.name, K.when,
    setrow('شغال', S.kinds[k] ? 'بيتبعت في ميعاده' : 'مقفول: محدش هيوصله النوع ده', sw(S.kinds[k], K.name, `data-kind="${k}"`))
    + setrow(k === 'bread' ? 'الميعاد الافتراضي' : 'الميعاد', k === 'bread' ? 'لأي حد مختارش مواعيد. نفس ميعاد «الإعدادات»' : k === 'feast' ? 'يوم «نحب نفكّرك» مفيهوش خبزنا، فمفيش تعارض' : 'الشاب اللي ميعاد خبزنا بتاعه قريب، المناسبة بتتأخر عنده بالفاصل', timeIn(k, S.time[k]))
    + `<div class="setrow ba-setrow--block"><div class="ba-gap">${push(K.img, K.name, clock(S.time[k]), K.look[0], K.look[1])}</div></div>`
    + setrow('جرّب', 'بيوصل أجهزة الأدمن بتاعتك بس', btn('ابعت تجربة لجهازي', 'send', 'btn--small', `data-test="${k}"`))
    + chosen);
}
function gapCard() {
  const opts = [15, 30, 45, 60].map(n => `<label class="seg__opt"><input type="radio" name="gap" ${S.gap === n ? 'checked' : ''} data-gap="${n}"><span>${AR(n)} د</span></label>`).join('');
  return setcard('clock', 'الفاصل بين الإشعارات', 'على كل جهاز لوحده: مفيش اتنين بيوصلوا ورا بعض',
    setrow('أقل وقت بين أي إشعارين', `لو ميعادين قربوا، التاني بيتأخر لحد ما الـ${AR(S.gap)} دقيقة يخلصوا. محدش بيتلغي. خبزنا دايمًا الأول`, `<div class="seg" role="radiogroup" aria-label="الفاصل">${opts}</div>`)
    + `<p class="ba-note" style="margin:8px 0 0">${ic('info')}<span>مثال: شاب مختار ٩:١٠ لخبزنا، والمناسبة ${clock(S.time.occ)}. عنده هو المناسبة بتوصل ${clock(addMin(9 * 60 + 10, S.gap))}. باقي الشباب ${clock(S.time.occ)}. الإشعارات اللي بتبعتها انت بإيدك مبتتأخرش.</span></p>`);
}
const addMin = (m, k) => { const t = m + k; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
function master() {
  return setcard('bell', 'الإشعارات التلقائية', 'خبزنا اليومي، ونحب نفكّرك، ومناسبات كنيستنا. بتوصل الموبايل والجرس',
    setrow('الإشعارات التلقائية على الموقع', S.on ? 'مفتوحة: كل نوع شغال بيتبعت في ميعاده' : 'مقفولة: مفيش ولا إشعار تلقائي بيتبعت. وكمان مفيش حاجة بتتبعت قبل ما «خبزنا اليومي» يتفتح للشباب', sw(S.on, 'الإشعارات التلقائية', 'data-master'))
    + setrow('بيوصل مين', 'أي جهاز مفعّل إشعارات الموقع، إلا اللي قفل النوع ده من «إعداداتي»', `<span class="chip chip--info">${AR(124)} جهاز</span>`));
}
const KIND_TAG = { occ: ['مناسبات كنيستنا', 'acc'], feast: ['نحب نفكّرك', 'info'] };
function row(n) {
  const [st, tone] = state(n);
  const c = copticDay(n.day, AR);
  const acts = n.kind === 'occ' && S.on ? (n.off ? btn('رجّعه', 'retry', 'btn--sm', `data-back="${n.id}"`) : btn('غيّر الميعاد', 'clock', 'btn--sm', `data-when="${n.id}"`) + btn('وقّف', 'pause', 'btn--sm btn--ghost', `data-stop="${n.id}"`)) : '';
  return `<li class="p8-item"><div class="p8-item__main"><b>${esc(n.title)}${n.more ? ` <small>ومعاها مناسبة تانية</small>` : ''}</b>
      <small>${n.day === TODAY ? 'النهارده · ' : ''}${wText(n.day)} ${dText(n.day)} · ${c} · ${clock(n.time)}${n.own ? ' (ميعاد خاص)' : ''}</small>
      <div class="p8-item__tags">${tag(KIND_TAG[n.kind][0], KIND_TAG[n.kind][1])}${tag(st, tone)}</div></div>
    ${acts ? `<div class="p8-item__acts">${acts}</div>` : ''}</li>`;
}
function upcomingCard() {
  let list = notes();
  if (S.f === 'occ' || S.f === 'feast') list = list.filter(n => n.kind === S.f);
  if (S.f === 'sent') list = list.filter(n => n.day === TODAY && n.time <= NOW);
  list = list.slice(0, S.f === 'occ' ? 12 : 16);
  const filters = `<div class="p8-card__filters" style="margin-block:4px 10px"><div class="seg p8-filter filter-chips" role="group" aria-label="الإشعارات">${chip('all', 'الكل')} ${chip('occ', 'المناسبات')} ${chip('feast', 'نحب نفكّرك')} ${chip('sent', 'اللي اتبعت')}</div></div>`;
  const tail = `<p class="ba-note" style="margin:12px 0 0">${ic('alert')}<span><b>يناير:</b> ملف «الأعياد» بتاع يناير لسه متنشرش، فمفيش «نحب نفكّرك» في يناير لحد ما يتنشر من «الأعياد». المناسبات مش محتاجاه.</span></p>
    <p class="ba-note" style="margin:8px 0 0">${ic('info')}<span><b>٢ شخصيات بياناتهم ناقصة</b> (أبونا عبد المسيح الحبشي، ومار إسحق السرياني) مش داخلين الإشعارات لحد ما يومهم يكمل ويتنشر. وقمصية أبونا إسحاق متسجلة بالسنة بس. <a href="#" data-tab="people">الشخصيات ← ناقصة</a></span></p>`;
  return card('history', 'الإشعارات الجاية', 'من الملفات المنشورة، كل سنة لوحدها. «غيّر الميعاد» و«وقّف» بيتحفظوا على طول، من غير «راجع وانشر»', '',
    filters + (list.length ? `<ul class="p8-list">${list.map(row).join('')}</ul>` : '<p class="ba-no">مفيش إشعارات بالفلتر ده.</p>') + tail);
}
function viewTab() {
  const top = `<p class="ba-private">${ic('info')}<span>الحالات في القايمة هنا <b>كأن المفتاح مفتوح ومفيش برنامج شغال</b> (النهارده ١ ديسمبر ١٠:٠٠ ص في المعاينة). الأسامي والأيام من الملفات المنشورة فعلًا.</span></p>`;
  return (S.on ? top : '') + `<div class="ba-cols ba-cols--even"><div class="ba-stack">${master()}${kindCard('occ')}${gapCard()}</div><div class="ba-stack">${kindCard('feast')}${kindCard('bread')}</div></div>` + upcomingCard();
}
/* «الإعدادات»: the bread card stays, with a pointer to the new tab */
function viewSettings() {
  return `<div class="ba-cols ba-cols--even"><div class="ba-stack">${setcard('bell', 'إشعارات الشباب', 'المواعيد بتوقيت مصر',
    setrow('الميعاد الافتراضي', 'أول ما حد يشغّل «فكّرني»', timeIn('bread', S.time.bread))
    + setrow('أقصى عدد مواعيد لكل شخص', '', `<div class="seg" role="radiogroup"><label class="seg__opt"><input type="radio" name="mx"><span>١</span></label><label class="seg__opt"><input type="radio" name="mx"><span>٢</span></label><label class="seg__opt"><input type="radio" name="mx" checked><span>٣</span></label></div>`)
    + setrow('الإشعارات التلقائية التانية', '«نحب نفكّرك» و«مناسبات كنيستنا» والفاصل بينهم', btn('الإشعارات', 'bell', 'btn--small', 'data-tab="breadnotify"')))}</div>
    <div class="ba-stack">${setcard('bread', 'القسم في الموقع', '', setrow('«خبزنا اليومي» على الموقع', 'بيتفتح يوم الإطلاق', '<span class="chip chip--off">مقفول</span>') + setrow('مناسبات كنيستنا على الموقع', 'الكارت فوق أول اليوم وتبويب «كنيستنا» ظاهرين للشباب', sw(true, 'مناسبات كنيستنا')))}</div></div>`;
}
/* the occasion's own window in «المناسبات» (P3/P5): one new row */
function viewOccasion() {
  const r = S.rules.abusefeinmartyrdom || {};
  return card('church', 'عيد استشهاد شفيع كنيستنا', '٢٥ هاتور · كل سنة · شفيع كنيستنا', btn('شوف الكارت', 'eye', 'btn--sm'),
    setrow('الإشعار', r.off ? 'موقوف' : `${r.time ? 'ميعاد خاص' : 'الميعاد الافتراضي'} ${clock(r.time || S.time.occ)} يوم المناسبة · الجاي الجمعة ٤ ديسمبر`, btn('غيّر الميعاد', 'clock', 'btn--sm', 'data-when="abusefeinmartyrdom"') + ' ' + btn('الإشعارات الجاية', 'history', 'btn--sm btn--ghost', 'data-tab="breadnotify"'))
    + `<p class="ba-note" style="margin:8px 0 0">${ic('info')}<span>باقي الشباك (العنوان، والكلمة، والصور، والتفاعل) زي ما هو في P5 وP5b. الإشعار بيتحفظ على طول، والكلام نفسه بييجي من الكارت المنشور.</span></p>`);
}

/* ---------- dialogs (the admin's own modal) ---------- */
function modal(inner, onYes, danger = false) {
  const d = document.createElement('dialog');
  d.className = 'modal' + (danger ? ' modal--danger' : '');
  d.innerHTML = inner;
  document.body.append(d);
  html.classList.add('has-modal');
  d.showModal();
  const close = () => { d.close(); d.remove(); html.classList.remove('has-modal'); };
  d.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) close();
    if (e.target.closest('[data-yes]')) { onYes(d); close(); render(); }
  });
}
const occName = id => titleOf(OCC.occasions.find(o => o.id === id) || { id });
function whenBox(id) {
  const r = S.rules[id] || {};
  modal(`<span class="modal__icon" aria-hidden="true">${ic('clock')}</span><h2 class="modal__title">ميعاد إشعار «${esc(occName(id))}»</h2>
    <p class="modal__text">بيتحفظ على طول ويمشي كل سنة. الكلام والصورة من الكارت المنشور.</p>
    <div class="ba-choices" role="radiogroup">
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="w" value="def" ${r.time ? '' : 'checked'}><b>الميعاد الافتراضي (${clock(S.time.occ)})</b></span><small>لو غيّرت الافتراضي بعدين، المناسبة دي بتمشي معاه</small></label>
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="w" value="own" ${r.time ? 'checked' : ''}><b>ميعاد خاص</b></span><small>مثلًا قبل التمجيد بالليل، أو الصبح بدري</small></label>
    </div>
    <label class="field" style="margin-top:10px"><span class="field__label">الميعاد الخاص</span><input class="input ba-time" value="${clock(r.time || '07:00')}" aria-label="الميعاد الخاص" style="width:140px"></label>
    <p class="ba-note" style="margin:10px 0 0">${ic('info')}<span>لو الميعاد قريب من ميعاد خبزنا عند حد، بيتأخر عنده بالفاصل (${AR(S.gap)} دقيقة).</span></p>
    <div class="modal__actions"><button class="btn" type="button" data-x>إلغاء</button><button class="btn btn--primary" type="button" data-yes>${ic('check')}احفظ</button></div>`,
  d => { const own = d.querySelector('input[value="own"]').checked; S.rules[id] = own ? { time: '07:00' } : {}; });
}
function stopBox(id) {
  modal(`<span class="modal__icon" aria-hidden="true">${ic('pause')}</span><h2 class="modal__title">توقّف إشعار «${esc(occName(id))}»؟</h2>
    <p class="modal__text">الكارت بيفضل على الموقع زي ما هو. اللي بيقف الإشعار بس (Push والجرس).</p>
    <div class="ba-choices" role="radiogroup">
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="s" value="year" checked><b>السنة دي بس</b></span><small>السنة الجاية بيرجع لوحده</small></label>
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="s" value="always"><b>على طول</b></span><small>لحد ما تدوس «رجّعه»</small></label>
    </div>
    <div class="modal__actions"><button class="btn" type="button" data-x>لأ</button><button class="btn btn--primary" type="button" data-yes>${ic('pause')}وقّف</button></div>`,
  d => { S.rules[id] = { off: d.querySelector('input[value="always"]').checked ? 'always' : 'year' }; });
}
function testBox(k) {
  const K = KINDS[k];
  modal(`<span class="modal__icon" aria-hidden="true">${ic('send')}</span><h2 class="modal__title">اتبعتت تجربة «${K.name}»</h2>
    <p class="modal__text">على جهازين متسجلين باسمك في الأدمن. لو موصلتش في دقيقة، بص على «إشعارات الموبايل» ← «أجهزتي».</p>
    <div class="ba-gap">${push(K.img, K.name, 'دلوقتي', '[تجربة] ' + K.look[0], K.look[1])}</div>
    <div class="modal__actions"><button class="btn btn--primary" type="button" data-x>تمام</button></div>`, () => {});
}

function render() {
  const view = S.m === 'settings' ? viewSettings() : S.m === 'occasion' ? viewOccasion() : viewTab();
  document.body.innerHTML = shell(view, S.m === 'settings' ? 'breadsettings' : S.m === 'occasion' ? 'occasions' : 'breadnotify');
  html.classList.remove('is-intro');
  html.dataset.ready = '1';
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-f]');
  if (f) { S.f = f.dataset.f; render(); return; }
  const w = e.target.closest('[data-when]');
  if (w) { whenBox(w.dataset.when); return; }
  const s = e.target.closest('[data-stop]');
  if (s) { stopBox(s.dataset.stop); return; }
  const b = e.target.closest('[data-back]');
  if (b) { delete S.rules[b.dataset.back]; render(); return; }
  const t = e.target.closest('[data-test]');
  if (t) { testBox(t.dataset.test); return; }
  const tab = e.target.closest('[data-tab]');
  if (tab) { e.preventDefault(); S.m = tab.dataset.tab === 'breadsettings' ? 'settings' : tab.dataset.tab === 'occasions' ? 'occasion' : 'list'; render(); }
});
document.addEventListener('change', e => {
  const k = e.target.closest('[data-kind]');
  if (k) { S.kinds[k.dataset.kind] = k.checked; render(); return; }
  if (e.target.closest('[data-master]')) { S.on = e.target.checked; render(); return; }
  const g = e.target.closest('[data-gap]');
  if (g) { S.gap = Number(g.dataset.gap); render(); }
});
render();
if (S.m === 'time') whenBox('abusefeinmartyrdom');
if (S.m === 'stop') stopBox('makariosrepose');
if (S.m === 'test') testBox('occ');
