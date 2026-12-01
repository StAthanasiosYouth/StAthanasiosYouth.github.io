/*
 * «خبزنا اليومي» P5b — التفاعل: the clickable preview of the admin's new «التعليقات» tab and its settings (rev. 2, owner
 * 2026-12-01: how long each card stays after its day, with a calm note when it would still be there on another occasion;
 * «امسح كل التعليقات» once an occasion is over; the commenter's photo).
 * Inside the LIVE admin shell (../p3/admin-shell.json, captured from /admin/ itself), styled by the real admin/admin.css
 * and P3's approved layer (../p3/p3-admin.css). Only components the admin already has: card, filter chips, the
 * reflections' item (ba-refl-item), notes, tags, the modal, setcard / setrow / switch. Nothing is saved: samples.
 *
 *   ?m=list (default)   the tab        &f=today|deleted   a filter       &stay=makarios   a long stay that meets the next
 *   &m=confirm          «امسح» on one comment                &m=clear         «امسح كل التعليقات» on an occasion that is over
 *   &m=settings         «الإعدادات» (the new card)           &m=denied        an admin without «تعليقات المناسبات»
 */
const q = new URLSearchParams(location.search);
const html = document.documentElement;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = '../../../../';
const GM = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const dText = iso => { const [, m, d] = iso.split('-').map(Number); return `${AR(d)} ${GM[m - 1]}`; };
const addDays = (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);

const SHELL = await fetch('../p3/admin-shell.json').then(r => r.json());
const ICONS = SHELL.desktop.icons;
const ic = n => ICONS[n] || ICONS.info;
for (const [k, v] of Object.entries(SHELL.desktop.htmlAttrs)) if (k !== 'class') html.setAttribute(k, v);
if (q.get('mode') === 'light') { html.dataset.mode = 'light'; html.dataset.theme = 'light'; }

const S = { m: q.get('m') || 'list', f: q.get('f') || 'all' };

/* how long a card stays after its day (0 = its day only); the default is the settings' (24 hours) */
const STAYS = [[0, 'يومها بس'], [1, '٢٤ ساعة بعدها'], [3, '٣ أيام'], [7, 'أسبوع'], [14, 'أسبوعين']];
const stayWord = n => STAYS.find(s => s[0] === n)[1];
/* today (the preview's): 4 Dec 2026, Abu Sefein's day; the next ones from the published occasions (samples here) */
const TODAY = '2026-12-04';
const OCCS = [
  { id: 'abusefeinmartyrdom', title: 'عيد استشهاد شفيع كنيستنا', day: '2026-12-04', stay: 1 },
  { id: 'makarios-repose', title: 'تذكار نياحة الأنبا مكاريوس', day: '2027-02-03', stay: q.get('stay') === 'makarios' ? 14 : 1 },
  { id: 'theophilus-repose', title: 'تذكار نياحة مثلث الرحمات الأنبا ثاؤفيلس', day: '2027-02-12', stay: 1 },
  { id: 'fathers-ordination', title: 'عيد رسامة أبونا أنجيلوس وأبونا فيلوباتير', day: '2027-03-20', stay: 1 }
];
/* the calm note: this card would still be there on another occasion's day → two on the page, the newest on top */
function meets(o) {
  const until = addDays(o.day, o.stay);
  return OCCS.filter(x => x !== o && x.day > o.day && x.day <= until);
}

/* the sample comments (names and photos are samples; the admin sees the full name) */
const face = (a, b) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="25" r="11" fill="#fff" fill-opacity=".85"/><path d="M12 60c2-12 10-18 20-18s18 6 20 18" fill="#fff" fill-opacity=".85"/></svg>`);
const PH = [face('#e3a2b0', '#8c3d55'), face('#9fd3b5', '#2f6b4c'), face('#e7c27d', '#8a5a1c')];
const POSTS = [
  { key: 'occ:abusefeinmartyrdom:2026', title: 'عيد استشهاد شفيع كنيستنا', day: 'الجمعة ٤ ديسمبر', state: 'ظاهرة لحد آخر يوم ٥ ديسمبر', over: false, reacts: '❤️ ٩٦ · 👍 ٧١ · 🙏 ٥٢ · 🥰 ١٨ · 😢 ٣', locked: false,
    comments: [
      ['k1', 'مارينا عادل سمير', 'مارينا عادل', PH[0], '', '١٠:٤٢ ص', true, 'كل سنة وكنيستنا طيبة 🙏 يا أبو سيفين اشفع فينا وفي كل بيت في سفاجا'],
      ['k2', 'جون ماهر', 'جون ماهر', null, 'guest', '١٠:٣٠ ص', true, 'ادخلوا على صفحتي فيها حاجات حلوة كتير'],
      ['k3', 'بيتر مجدي رزق', 'بيتر مجدي', null, '', '١٠:٢٧ ص', true, 'ربنا يخلّي لنا كنيستنا وآباءنا، وكل سنة وانتو طيبين'],
      ['k4', 'كيرلس نبيل', 'كيرلس نبيل', PH[1], '', '٩:٤٨ ص', true, 'أول سنة أحضر التمجيد في الكنيسة بالليل… كان يوم حلو قوي'],
      ['k5', 'مريم جرجس', 'مريم جرجس', null, '', '٨:٥٥ ص', true, 'صلّوا علشان امتحانات الترم ❤️']
    ] },
  { key: 'occ:pope-tawadros-enthronement:2026', title: 'عيد جلوس قداسة البابا تواضروس الثاني', day: 'الأربع ١٨ نوفمبر', state: 'خلصت · كانت ظاهرة لحد ١٩ نوفمبر', over: true, reacts: '❤️ ١٤٠ · 👍 ١١٢ · 🙏 ٩٩', locked: false,
    comments: [
      ['k6', 'أبانوب فادي', 'أبانوب فادي', PH[2], '', '١٨ نوفمبر · ٩:١٠ م', false, 'ربنا يحفظ لنا حياة قداسة البابا'],
      ['k7', 'ساندي عماد', 'ساندي عماد', null, 'guest', '١٨ نوفمبر · ٨:٠٢ م', false, '[اتمسح] كلام مش مناسب'],
      ['k8', 'دميانة رأفت', 'دميانة رأفت', PH[0], '', '١٨ نوفمبر · ٧:٣٠ م', false, 'كل سنة وقداسة البابا بخير']
    ] }
].map(p => ({ ...p, comments: p.comments.map(([id, name, short, photo, state, time, today, text]) => ({ id, name, short, photo, state, time, today, text, deleted: text.startsWith('[اتمسح]') ? { by: 'مينا (الأدمن الأساسي)', why: 'مش مناسب' } : null })) }));

/* ---------- the live shell ---------- */
const TABS = [['breadprograms', 'البرامج'], ['breadnew', 'برنامج جديد'], ['breadfeasts', 'الأعياد'], ['people', 'الشخصيات'], ['occasions', 'المناسبات'], ['breadstats', 'الإحصائيات'], ['breadrefl', 'التأملات'], ['breadtalk', 'التعليقات'], ['breadsettings', 'الإعدادات']];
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
const sw = (on, label) => `<label class="switch switch--bare"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${label}"><span class="switch__track" aria-hidden="true"></span></label>`;
const setrow = (label, hint, ctl) => `<div class="setrow"><div class="setrow__text"><b class="setrow__label">${label}</b>${hint ? `<small class="setrow__hint">${hint}</small>` : ''}</div><div class="setrow__ctl">${ctl}</div></div>`;
const setcard = (icon, title, hint, rows) => `<section class="card setcard"><div class="setcard__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="setcard__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div></div>${rows}</section>`;
const stayPick = (val, attrs = '') => `<select class="input" style="width:auto" ${attrs}>${STAYS.map(([n, w]) => `<option value="${n}" ${n === val ? 'selected' : ''}>${w}${n === 1 ? ' (الأصل)' : ''}</option>`).join('')}</select>`;

/* ---------- «الكارت بيفضل ظاهر لحد امتى» ---------- */
function viewStay() {
  const rows = OCCS.map(o => {
    const m = meets(o);
    const now = o.day === TODAY;
    const until = addDays(o.day, o.stay);
    const note = m.length ? `<p class="ba-note" style="grid-column:1/-1;margin:6px 0 0">${ic('info')}<span>خلي بالك: كده الكارت ده هيفضل ظاهر لحد ${dText(until)}، فيوم ${dText(m[0].day)} (${esc(m[0].title)}) الصفحة هيبقى فيها مناسبتين: الجديدة فوق، ودي تحتها وعليها «خلصت».</span></p>` : '';
    return `<div class="setrow" style="flex-wrap:wrap"><div class="setrow__text"><b class="setrow__label">${esc(o.title)}</b><small class="setrow__hint">${now ? 'النهارده · ' : ''}${dText(o.day)} · ظاهر لحد آخر يوم ${dText(until)}</small></div>
      <div class="setrow__ctl">${stayPick(o.stay, `data-stay="${o.id}" aria-label="يفضل ظاهر قد إيه"`)}</div>${note}</div>`;
  }).join('');
  return card('clock', 'الكارت بيفضل ظاهر لحد امتى', 'بعد يوم المناسبة، الكارت بيفضل في الصفحة وعليه «خلصت»، والتعليقات مفتوحة. الأحدث دايمًا فوق.', '', rows);
}

/* ---------- «التعليقات» ---------- */
const arch = c => c.photo ? `<span class="ba-arch" aria-hidden="true" style="padding:0;overflow:hidden"><img src="${c.photo}" alt="" style="width:100%;height:100%;object-fit:cover"></span>` : `<span class="ba-arch" aria-hidden="true">${esc(c.name.charAt(0))}</span>`;
function item(c) {
  const del = c.deleted;
  return `<article class="ba-refl-item"${del ? ' style="opacity:.62"' : ''}>
    ${arch(c)}
    <header><b>${esc(c.name)}</b><small>بيظهر «${esc(c.short)}»${c.photo ? ' بصورته' : ''}</small>${c.state === 'guest' ? tag('ضيف', 'acc') : ''}<small>${esc(c.time)}</small>
      ${del ? tag('اتمسح', 'warn') : `<span style="margin-inline-start:auto">${btn('امسح', 'trash', 'btn--sm btn--danger', `data-del="${c.id}"`)}</span>`}</header>
    <p>${del ? `<small style="color:var(--text-3)">مسحه ${esc(del.by)} · السبب: ${esc(del.why)}. الكلام نفسه مش متحفظ.</small>` : esc(c.text)}</p>
  </article>`;
}
function post(p) {
  const list = p.comments.filter(c => S.f === 'deleted' ? c.deleted : !c.deleted && (S.f !== 'today' || c.today));
  const live = p.comments.filter(c => !c.deleted).length;
  if (!list.length && !(p.over && p.cleared)) return '';
  const acts = btn('شوف الكارت', 'eye', 'btn--sm', 'data-card')
    + (p.over ? (live ? btn('امسح كل التعليقات', 'trash', 'btn--sm btn--danger', `data-clear="${p.key}"`) : '') : p.locked ? tag('مقفولة', 'off') : btn('اقفل التعليقات', 'lock', 'btn--sm', `data-lock="${p.key}"`));
  return card('church', esc(p.title), `${esc(p.day)} · ${esc(p.state)}<br>${esc(p.reacts)} · 💬 ${AR(live)}`, acts,
    list.length ? `<div class="ba-refl">${list.map(item).join('')}</div>` : `<p class="ba-no">التعليقات اتمسحت كلها. الأرقام فاضلة.</p>`);
}
function viewList() {
  if (S.m === 'denied') return card('lock', 'التعليقات', '', '', `<div class="empty"><span class="empty__icon">${ic('lock')}</span><p class="empty__title">التعليقات محتاجة صلاحية «تعليقات المناسبات»</p><p class="empty__text">اطلبها من الأدمن الأساسي في «الفريق والصلاحيات». هي جزء من «مسؤول خبزنا اليومي».</p></div>`);
  const privacy = `<p class="ba-private">${ic('shield')}<span><b>التعليقات دي ظاهرة للكل على الموقع، بالاسم الأول واسم الأب، وصورة الحساب لو صاحبه حاطط صورة.</b> هنا بتشوف الاسم كامل علشان تعرف مين كتب. أي مسح بيختفي من عند الكل على طول، وبيتسجل في «سجل النشاط» (مين مسح وإمتى، من غير الكلام).</span></p>`;
  const posts = POSTS.map(post).join('');
  return privacy + viewStay() + `<div class="p8-card__filters" style="margin-block:4px 2px"><div class="seg p8-filter filter-chips" role="group" aria-label="التعليقات">${chip('all', 'الكل')}${chip('today', 'النهارده')}${chip('deleted', 'اتمسحت')}</div></div>`
    + (posts || card('heartchat', 'التعليقات', '', '', '<p class="ba-no">مفيش تعليقات بالفلتر ده.</p>'));
}

/* ---------- «الإعدادات»: the new card (the other cards as they are) ---------- */
function viewSettings() {
  return setcard('heartchat', 'التفاعل على مناسبات كنيستنا', 'التفاعل والتعليقات والمشاركة على كارت المناسبة',
    setrow('التفاعل على الموقع', 'مقفول: الكارت زي ما هو من غير تفاعل. افتحه لما تكون جاهز', sw(false, 'التفاعل على الموقع'))
    + setrow('التفاعل', 'زي الفيسبوك: تفاعل واحد للشخص على الكارت، يغيّره أو يشيله. أعجبني، أحببته، أدعمه، صلاة، أحزنني (من غير «أغضبني» و«أضحكني» و«أدهشني»). أي حد بيفتح الكارت، على الجهاز أو على الحساب لو داخل', `<span class="chip chip--info">الكل</span>`)
    + setrow('مين يكتب تعليق', 'اللي داخل بحسابه بس (المخدوم والضيف)، والحساب الموقوف لأ. بيظهر اسمه واسم والده، وصورة حسابه لو حاطط صورة', `<span class="chip chip--info">بالحساب</span>`)
    + setrow('الكارت بيفضل ظاهر بعد يومه', 'الأصل لكل مناسبة. وكل مناسبة تقدر تغيّرها لوحدها في «التعليقات». التفاعل والتعليقات مفتوحين طول ما الكارت ظاهر', stayPick(1, 'aria-label="الأصل"'))
    + setrow('بتتحفظ لحد امتى', 'التعليقات بتتمسح لوحدها بعد سنة من المناسبة، أو انت تمسحها كلها مرة واحدة بعد ما المناسبة تخلص. الأرقام بتفضل', `<span class="chip chip--info">سنة</span>`)
    + setrow('مين يمسح التعليقات', 'صلاحية «تعليقات المناسبات» (جزء من «مسؤول خبزنا اليومي»)', btn('الفريق والصلاحيات', 'users', 'btn--small')));
}

/* ---------- dialogs (the admin's own modal) ---------- */
function modal(inner, onYes) {
  const d = document.createElement('dialog');
  d.className = 'modal modal--danger';
  d.innerHTML = inner;
  document.body.append(d);
  document.documentElement.classList.add('has-modal');
  d.showModal();
  const close = () => { d.close(); d.remove(); document.documentElement.classList.remove('has-modal'); };
  d.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) close();
    if (e.target.closest('[data-yes]')) { onYes(d); close(); render(); }
  });
}
function confirmBox(id) {
  const c = POSTS.flatMap(p => p.comments).find(x => x.id === id);
  modal(`<span class="modal__icon" aria-hidden="true">${ic('trash')}</span><h2 class="modal__title">تمسح تعليق ${esc(c.name)}؟</h2>
    <p class="modal__text">هيختفي من عند الكل على طول، ومش هيرجع. صاحبه مش بيوصله إشعار.</p>
    <blockquote style="margin:0 0 12px;padding:10px 14px;border:1px solid var(--line-strong);border-radius:12px;background:rgb(var(--tint) / .04);color:var(--text-2)">${esc(c.text)}</blockquote>
    <label class="field"><span class="field__label">السبب (للخدام بس)</span><select class="input"><option>مش مناسب</option><option>إعلان أو spam</option><option>بيانات شخصية (رقم، عنوان…)</option><option>تاني</option></select></label>
    <div class="modal__actions"><button class="btn" type="button" data-x>لأ</button><button class="btn btn--danger-solid" type="button" data-yes>${ic('trash')}امسح</button></div>`,
  d => { c.deleted = { by: 'انت', why: d.querySelector('select').value }; });
}
function clearBox(key) {
  const p = POSTS.find(x => x.key === key);
  const n = p.comments.filter(c => !c.deleted).length;
  modal(`<span class="modal__icon" aria-hidden="true">${ic('trash')}</span><h2 class="modal__title">تمسح كل التعليقات على «${esc(p.title)}»؟</h2>
    <p class="modal__text">${AR(n)} تعليقات هيتمسحوا من عند الكل مرة واحدة، ومش هيرجعوا. الأرقام (التفاعل وعدد التعليقات) بتفضل. المناسبة خلصت، فمحدش هيقدر يكتب تاني.</p>
    <div class="modal__actions"><button class="btn" type="button" data-x>لأ</button><button class="btn btn--danger-solid" type="button" data-yes>${ic('trash')}امسحهم كلهم</button></div>`,
  () => { p.comments.forEach(c => { if (!c.deleted) c.deleted = { by: 'انت', why: 'المسح بعد المناسبة' }; }); p.cleared = true; });
}

function render() {
  const settings = S.m === 'settings';
  document.body.innerHTML = shell(settings ? viewSettings() : viewList(), settings ? 'breadsettings' : 'breadtalk');
  html.classList.remove('is-intro');
  html.dataset.ready = '1';
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-f]');
  if (f) { S.f = f.dataset.f; render(); return; }
  const d = e.target.closest('[data-del]');
  if (d) { confirmBox(d.dataset.del); return; }
  const c = e.target.closest('[data-clear]');
  if (c) { clearBox(c.dataset.clear); return; }
  const l = e.target.closest('[data-lock]');
  if (l) { POSTS.find(p => p.key === l.dataset.lock).locked = true; render(); return; }
  if (e.target.closest('[data-card]')) { window.open('member.html?w=phone', '_blank'); return; }
  const t = e.target.closest('[data-tab]');
  if (t && (t.dataset.tab === 'breadtalk' || t.dataset.tab === 'breadsettings')) { S.m = t.dataset.tab === 'breadsettings' ? 'settings' : 'list'; render(); }
});
document.addEventListener('change', e => {
  const s = e.target.closest('[data-stay]');
  if (s) { OCCS.find(o => o.id === s.dataset.stay).stay = Number(s.value); render(); }
});
render();
if (S.m === 'confirm') confirmBox('k2');
if (S.m === 'clear') clearBox('occ:pope-tawadros-enthronement:2026');
