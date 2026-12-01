/*
 * «خبزنا اليومي» P5b — التفاعل: the clickable preview of the admin's new «التعليقات» tab and its settings.
 * Inside the LIVE admin shell (../p3/admin-shell.json, captured from /admin/ itself), styled by the real admin/admin.css
 * and P3's approved layer (../p3/p3-admin.css). Only components the admin already has: card, filter chips, the
 * reflections' item (ba-refl-item), tags, the modal, setcard / setrow / switch. Nothing is saved: the data are samples.
 *
 *   ?m=list (default)   the comments, newest first, by occasion     &f=today|deleted   a filter
 *   &m=confirm          «امسح» asked on one comment                  &m=settings        «الإعدادات» (the new rows)
 *   &m=denied           an admin without «تعليقات المناسبات»          &mode=light        the panel's light mode
 */
const q = new URLSearchParams(location.search);
const html = document.documentElement;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = '../../../../';

const SHELL = await fetch('../p3/admin-shell.json').then(r => r.json());
const ICONS = SHELL.desktop.icons;
const ic = n => ICONS[n] || ICONS.info;
for (const [k, v] of Object.entries(SHELL.desktop.htmlAttrs)) if (k !== 'class') html.setAttribute(k, v);
if (q.get('mode') === 'light') { html.dataset.mode = 'light'; html.dataset.theme = 'light'; }

const S = { m: q.get('m') || 'list', f: q.get('f') || 'all', ask: q.get('m') === 'confirm' ? 'k2' : null, toast: '' };

/* the sample data: two occasions with comments (the names are samples; the admin sees the full name) */
const POSTS = [
  { key: 'occ:abusefeinmartyrdom:2026', title: 'عيد استشهاد شفيع كنيستنا', who: 'الشهيد العظيم أبي سيفين', day: 'الجمعة ٤ ديسمبر', open: 'التعليقات مفتوحة لحد ٧ ديسمبر', heart: 124, pray: 89, locked: false,
    comments: [
      ['k1', 'مارينا عادل سمير', 'مارينا ع.', '', '١٠:٤٢ ص', true, 'كل سنة وكنيستنا طيبة 🙏 يا أبو سيفين اشفع فينا وفي كل بيت في سفاجا'],
      ['k2', 'جون ماهر', 'جون م.', 'guest', '١٠:٣٠ ص', true, 'ادخلوا على صفحتي فيها حاجات حلوة كتير'],
      ['k3', 'بيتر مجدي رزق', 'بيتر م.', '', '١٠:٢٧ ص', true, 'ربنا يخلّي لنا كنيستنا وآباءنا، وكل سنة وانتو طيبين'],
      ['k4', 'كيرلس نبيل', 'كيرلس ن.', '', '٩:٤٨ ص', true, 'أول سنة أحضر التمجيد في الكنيسة بالليل… كان يوم حلو قوي'],
      ['k5', 'مريم جرجس', 'مريم ج.', '', '٨:٥٥ ص', true, 'صلّوا علشان امتحانات الترم ❤️']
    ] },
  { key: 'occ:pope-tawadros-enthronement:2026', title: 'عيد جلوس قداسة البابا تواضروس الثاني', who: 'قداسة البابا تواضروس الثاني', day: 'الأربع ١٨ نوفمبر', open: 'اتقفلت ٢١ نوفمبر', heart: 211, pray: 140, locked: true,
    comments: [
      ['k6', 'أبانوب فادي', 'أبانوب ف.', '', '١٨ نوفمبر · ٩:١٠ م', false, 'ربنا يحفظ لنا حياة قداسة البابا'],
      ['k7', 'ساندي عماد', 'ساندي ع.', 'guest', '١٨ نوفمبر · ٨:٠٢ م', false, '[اتمسح] كلام مش مناسب'],
      ['k8', 'دميانة رأفت', 'دميانة ر.', '', '١٨ نوفمبر · ٧:٣٠ م', false, 'كل سنة وقداسة البابا بخير']
    ] }
].map(p => ({ ...p, comments: p.comments.map(([id, name, short, state, time, today, text]) => ({ id, name, short, state, time, today, text, deleted: text.startsWith('[اتمسح]') ? { by: 'مينا (الأدمن الأساسي)', why: 'مش مناسب' } : null })) }));

/* ---------- the live shell ---------- */
const TABS = [['breadprograms', 'البرامج'], ['breadnew', 'برنامج جديد'], ['breadfeasts', 'الأعياد'], ['people', 'الشخصيات'], ['occasions', 'المناسبات'], ['breadstats', 'الإحصائيات'], ['breadrefl', 'التأملات'], ['breadtalk', 'التعليقات'], ['breadsettings', 'الإعدادات']];
function shell(view, cur) {
  let s = SHELL.desktop.shell.replaceAll('"../assets/', `"${ROOT}assets/`);
  s = s.replace(/<nav class="tabs" id="subtabs"[\s\S]*?<\/nav>/, `<nav class="tabs" id="subtabs" aria-label="الأقسام الفرعية">${TABS.map(([k, w]) => `<button class="tab" type="button" data-tab="${k}" ${k === cur ? 'aria-current="page"' : ''}>${w}${k === 'breadtalk' ? ' <span class="p8-tag p8-tag--warn">٥ جديد</span>' : ''}</button>`).join('')}</nav>`);
  const a = s.indexOf('<main class="view"'), b = s.indexOf('</main>', a) + 7;
  return s.slice(0, a) + `<main class="view" id="view" data-area="bread"><div class="ba sa" style="--i: 0;">${view}</div></main>` + s.slice(b);
}
const card = (icon, title, hint, acts, body, cls = '') =>
  `<section class="card p8-card ${cls}"><div class="p8-card__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="p8-card__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div>${acts ? `<div class="p8-card__acts">${acts}</div>` : ''}</div>${body}</section>`;
const btn = (label, icon, kind = '', attrs = '') => `<button class="btn${kind ? ' ' + kind : ''}" type="button" ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
const tag = (t, tone = 'info') => `<span class="p8-tag p8-tag--${tone}">${t}</span>`;
const chip = (k, label) => `<button class="filter-chip seg__btn" type="button" data-f="${k}" aria-pressed="${S.f === k}">${label}</button>`;
const sw = (on, label, disabled = false) => `<label class="switch switch--bare"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${label}" ${disabled ? 'disabled' : ''}><span class="switch__track" aria-hidden="true"></span></label>`;
const setrow = (label, hint, ctl) => `<div class="setrow"><div class="setrow__text"><b class="setrow__label">${label}</b>${hint ? `<small class="setrow__hint">${hint}</small>` : ''}</div><div class="setrow__ctl">${ctl}</div></div>`;
const setcard = (icon, title, hint, rows) => `<section class="card setcard"><div class="setcard__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="setcard__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div></div>${rows}</section>`;

/* ---------- «التعليقات» ---------- */
function item(c, p) {
  const del = c.deleted;
  return `<article class="ba-refl-item"${del ? ' style="opacity:.62"' : ''}>
    <span class="ba-arch" aria-hidden="true">${esc(c.name.charAt(0))}</span>
    <header><b>${esc(c.name)}</b><small>بيظهر «${esc(c.short)}»</small>${c.state === 'guest' ? tag('ضيف', 'acc') : ''}<small>${esc(c.time)}</small>
      ${del ? tag('اتمسح', 'warn') : `<span style="margin-inline-start:auto">${btn('امسح', 'trash', 'btn--sm btn--danger', `data-del="${c.id}"`)}</span>`}</header>
    <p>${del ? `<small style="color:var(--text-3)">مسحه ${esc(del.by)} · السبب: ${esc(del.why)}. الكلام نفسه مش متحفظ.</small>` : esc(c.text)}</p>
  </article>`;
}
function post(p) {
  const list = p.comments.filter(c => S.f === 'deleted' ? c.deleted : !c.deleted && (S.f !== 'today' || c.today));
  if (!list.length) return '';
  const live = p.comments.filter(c => !c.deleted).length;
  return card('church', esc(p.title), `${esc(p.day)} · ❤️ ${AR(p.heart)} · 🙏 ${AR(p.pray)} · 💬 ${AR(live)} · ${esc(p.open)}`,
    `${btn('شوف الكارت', 'eye', 'btn--sm', 'data-card')}${p.locked ? tag('مقفولة', 'off') : btn('اقفل التعليقات', 'lock', 'btn--sm', `data-lock="${p.key}"`)}`,
    `<div class="ba-refl">${list.map(c => item(c, p)).join('')}</div>`);
}
function viewList() {
  if (S.m === 'denied') return card('lock', 'التعليقات', '', '', `<div class="empty"><span class="empty__icon">${ic('lock')}</span><p class="empty__title">التعليقات محتاجة صلاحية «تعليقات المناسبات»</p><p class="empty__text">اطلبها من الأدمن الأساسي في «الفريق والصلاحيات». هي جزء من «مسؤول خبزنا اليومي».</p></div>`);
  const privacy = `<p class="ba-private">${ic('shield')}<span><b>التعليقات دي ظاهرة للكل على الموقع، بالاسم الأول والحرف الأول من اسم الأب بس.</b> هنا بتشوف الاسم كامل علشان تعرف مين كتب. أي مسح بيختفي من عند الكل على طول، وبيتسجل في «سجل النشاط» (مين مسح وإمتى، من غير الكلام).</span></p>`;
  const posts = POSTS.map(post).join('');
  return privacy + `<div class="p8-card__filters" style="margin-block:4px 2px"><div class="seg p8-filter filter-chips" role="group" aria-label="التعليقات">${chip('all', 'الكل')}${chip('today', 'النهارده')}${chip('deleted', 'اتمسحت')}</div></div>`
    + (posts || card('heartchat', 'التعليقات', '', '', '<p class="ba-no">مفيش تعليقات بالفلتر ده.</p>'));
}

/* ---------- «الإعدادات»: the new card (the other cards as they are) ---------- */
function viewSettings() {
  return setcard('heartchat', 'التفاعل على مناسبات كنيستنا', '❤️ و🙏 والتعليقات والمشاركة على كارت المناسبة',
    setrow('التفاعل على الموقع', 'مقفول: الكارت زي ما هو من غير تفاعل. افتحه لما تكون جاهز', sw(false, 'التفاعل على الموقع'))
    + setrow('مين يعمل ❤️ و🙏', 'أي حد بيفتح الكارت، مرة لكل نوع على الجهاز (أو على الحساب لو داخل)', `<span class="chip chip--info">الكل</span>`)
    + setrow('مين يكتب تعليق', 'اللي داخل بحسابه بس (المخدوم والضيف)، والحساب الموقوف لأ', `<span class="chip chip--info">بالحساب</span>`)
    + setrow('التعليقات مفتوحة لحد', 'من يوم المناسبة لحد كام يوم بعدها، للي فاتح الكارت من الرابط. بعدها بتتقري بس', `<select class="input" style="width:auto" aria-label="المدة"><option>يومها بس</option><option selected>٣ أيام</option><option>٧ أيام</option><option>١٤ يوم</option></select>`)
    + setrow('بتتحفظ لحد إمتى', 'التعليقات بتتمسح لوحدها بعد سنة من المناسبة. الأرقام (❤️ 🙏 💬) بتفضل', `<span class="chip chip--info">سنة</span>`)
    + setrow('مين يمسح التعليقات', 'صلاحية «تعليقات المناسبات» (جزء من «مسؤول خبزنا اليومي»)', btn('الفريق والصلاحيات', 'users', 'btn--small')));
}

/* ---------- the delete dialog (the admin's own modal) ---------- */
function confirmBox(id) {
  const c = POSTS.flatMap(p => p.comments).find(x => x.id === id);
  const d = document.createElement('dialog');
  d.className = 'modal modal--danger';
  d.innerHTML = `<span class="modal__icon" aria-hidden="true">${ic('trash')}</span><h2 class="modal__title">تمسح تعليق ${esc(c.name)}؟</h2>
    <p class="modal__text">هيختفي من عند الكل على طول، ومش هيرجع. صاحبه مش بيوصله إشعار.</p>
    <blockquote style="margin:0 0 12px;padding:10px 14px;border-inline-start:3px solid var(--line-strong);border-radius:10px;background:rgb(var(--tint) / .04);color:var(--text-2)">${esc(c.text)}</blockquote>
    <label class="field"><span class="field__label">السبب (للخدام بس)</span><select class="input"><option>مش مناسب</option><option>إعلان أو spam</option><option>بيانات شخصية (رقم، عنوان…)</option><option>تاني</option></select></label>
    <div class="modal__actions"><button class="btn" type="button" data-x>لأ</button><button class="btn btn--danger-solid" type="button" data-yes="${id}">${ic('trash')}امسح</button></div>`;
  document.body.append(d);
  document.documentElement.classList.add('has-modal');
  d.showModal();
  d.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) { d.close(); d.remove(); document.documentElement.classList.remove('has-modal'); }
    const y = e.target.closest('[data-yes]');
    if (y) { c.deleted = { by: 'انت', why: d.querySelector('select').value }; d.close(); d.remove(); document.documentElement.classList.remove('has-modal'); render(); }
  });
}

function render() {
  const settings = S.m === 'settings';
  document.body.innerHTML = shell(settings ? viewSettings() : viewList(), settings ? 'breadsettings' : 'breadtalk');
  html.classList.remove('is-intro');
  if (S.ask) { const id = S.ask; S.ask = null; confirmBox(id); }
  html.dataset.ready = '1';
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-f]');
  if (f) { S.f = f.dataset.f; render(); return; }
  const d = e.target.closest('[data-del]');
  if (d) { confirmBox(d.dataset.del); return; }
  const l = e.target.closest('[data-lock]');
  if (l) { POSTS.find(p => p.key === l.dataset.lock).locked = true; render(); return; }
  if (e.target.closest('[data-card]')) { window.open('member.html?w=phone', '_blank'); return; }
  const t = e.target.closest('[data-tab]');
  if (t && (t.dataset.tab === 'breadtalk' || t.dataset.tab === 'breadsettings')) { S.m = t.dataset.tab === 'breadsettings' ? 'settings' : 'list'; render(); }
});
render();
