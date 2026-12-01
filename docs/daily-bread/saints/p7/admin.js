/*
 * «خبزنا اليومي» P7 — the admin, clickable preview: «الصور والملفات» ← «الأفلام» (new), «حول كنيستنا» ← «الأقسام» (new tab in
 * the page editor), and the «يوم الإطلاق» card in «خبزنا اليومي» ← «الإعدادات». Inside the LIVE admin shell
 * (../p3/admin-shell.json, captured from /admin/ itself), styled by the real admin/admin.css and P3's approved layer.
 * Only components the admin already has: card, setcard / setrow / switch, seg, p8-list / p8-item / p8-tag, field, ba-note, modal.
 * Nothing is saved, nothing is uploaded.
 *
 *   ?m=list (default)  «الأفلام»          m=film      the film's details        m=chapters  the chapters
 *   m=files            the files (R2)     m=where     «مكان الملفات» (baseUrl)  m=page      «حول كنيستنا» ← «الأقسام»
 *   m=launch           «يوم الإطلاق» (the switches as on Production today)
 */
import { FILM, YEARS, STORY, gDate } from './data.js';
import { clock } from './film.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = '../../../../';
const SHELL = await fetch('../p3/admin-shell.json').then(r => r.json());
const ICONS = SHELL.desktop.icons;
const ic = n => ICONS[n] || ICONS.info;
for (const [k, v] of Object.entries(SHELL.desktop.htmlAttrs)) if (k !== 'class') html.setAttribute(k, v);
const S = { m: q.get('m') || 'list', films: false, base: 'worker' };

/* ---------- the live shell, set to an area ---------- */
const AREAS = {
  media: { crumb: 'الصور والملفات', title: 'الأفلام', tabs: [['library', 'مكتبة الصور'], ['films', 'الأفلام']] },
  pages: { crumb: 'الفعاليات والصفحات', title: 'حول كنيستنا', tabs: [['svcpages', 'صفحات الخدمة'], ['events', 'الفعاليات'], ['servants', 'الخدام']] },
  bread: { crumb: 'خبزنا اليومي', title: 'الآيات والقراءات اليومية', tabs: [['breadprograms', 'البرامج'], ['breadnew', 'برنامج جديد'], ['breadfeasts', 'الأعياد'], ['people', 'الشخصيات'], ['occasions', 'المناسبات'], ['breadstats', 'الإحصائيات'], ['breadrefl', 'التأملات'], ['breadtalk', 'التعليقات'], ['breadnotify', 'الإشعارات'], ['breadsettings', 'الإعدادات']] }
};
function shell(area, cur, view) {
  const A = AREAS[area];
  let s = SHELL.desktop.shell.replaceAll('"../assets/', `"${ROOT}assets/`);
  s = s.replace(/<span class="rail__light[^>]*><\/span>/, '').replace(/aria-current="page" data-area="bread"/, 'data-area="bread"').replace(`data-area="${area}"`, `aria-current="page" data-area="${area}"`);
  s = s.replace(/(<p class="topbar__crumb" id="crumb">)[^<]*/, `$1${A.crumb}`).replace(/(<h1 class="topbar__heading" id="page-title">)[^<]*/, `$1${A.title}`);
  s = s.replace(/<nav class="tabs" id="subtabs"[\s\S]*?<\/nav>/, `<nav class="tabs" id="subtabs" aria-label="الأقسام الفرعية">${A.tabs.map(([k, w]) => `<button class="tab" type="button" data-tab="${k}" ${k === cur ? 'aria-current="page"' : ''}>${w}</button>`).join('')}</nav>`);
  const a = s.indexOf('<main class="view"'), b = s.indexOf('</main>', a) + 7;
  return s.slice(0, a) + `<main class="view" id="view" data-area="${area}"><div class="ba sa" style="--i: 0;">${view}</div></main>` + s.slice(b);
}
const card = (icon, title, hint, acts, body, cls = '') =>
  `<section class="card p8-card ${cls}"><div class="p8-card__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="p8-card__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div>${acts ? `<div class="p8-card__acts">${acts}</div>` : ''}</div>${body}</section>`;
const btn = (label, icon, kind = '', attrs = '') => `<button class="btn${kind ? ' ' + kind : ''}" type="button" ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
const tag = (t, tone = 'info') => `<span class="p8-tag p8-tag--${tone}">${t}</span>`;
const sw = (on, label, attrs = '') => `<label class="switch switch--bare"><input type="checkbox" ${on ? 'checked' : ''} aria-label="${label}" ${attrs}><span class="switch__track" aria-hidden="true"></span></label>`;
const setrow = (label, hint, ctl, cls = '') => `<div class="setrow ${cls}"><div class="setrow__text"><b class="setrow__label">${label}</b>${hint ? `<small class="setrow__hint">${hint}</small>` : ''}</div><div class="setrow__ctl">${ctl}</div></div>`;
const setcard = (icon, title, hint, rows, cls = '') => `<section class="card setcard ${cls}"><div class="setcard__head"><span class="chipico" aria-hidden="true">${ic(icon)}</span><div class="setcard__titles"><h2 class="card__title">${title}</h2>${hint ? `<p class="card__hint">${hint}</p>` : ''}</div></div>${rows}</section>`;
const field = (label, value, attrs = '', hint = '') => `<label class="field"><span class="field__label">${label}</span><input class="input" value="${esc(value)}" ${attrs}>${hint ? `<small class="field__hint">${hint}</small>` : ''}</label>`;
const note = (t, i = 'info') => `<p class="ba-note" style="margin:10px 0 0">${ic(i)}<span>${t}</span></p>`;
const GB = b => AR((b / 1e9).toFixed(2));
const MB = b => AR(Math.round(b / 1e6));

/* ---------- «الأفلام» ---------- */
const R = [[1080, 1328e6, 4500], [720, 848e6, 2700], [540, 476e6, 1500], [360, 259e6, 750]];
const TOTAL = R.reduce((s, r) => s + r[1], 0) + 42e6;
function filmRow() {
  return `<li class="p8-item"><img class="p8-item__thumb" src="${FILM.poster}" alt="" style="width:120px;height:68px;object-fit:cover;border-radius:10px">
    <div class="p8-item__main"><b>${FILM.title}</b><small>${esc(FILM.subtitle)}</small>
      <small>${clock(FILM.duration)} · ${AR(18)} فصل · ${AR(4)} جودات · ${GB(TOTAL)} جيجا · بيظهر في «حول كنيستنا»</small>
      <div class="p8-item__tags">${tag('الملفات كاملة ✓', 'ok')}${tag('منشور', 'acc')}${tag(S.films ? 'شغال على الموقع' : 'مقفول: المفتاح FILMS', S.films ? 'ok' : 'warn')}</div>
      <div style="display:flex;gap:8px;margin-top:8px">${btn('افتح', 'edit', 'btn--sm', 'data-go="film"')}${btn('شوفه على الموقع', 'eye', 'btn--sm btn--ghost')}</div></div></li>`;
}
function whereCard() {
  const views = 23, cap = 80;
  return setcard('globe', 'مكان الملفات والمشاهدات', 'بيخص كل الأفلام. الأدمن الأساسي بس',
    setrow('الأفلام على الموقع', S.films ? 'شغالة: المشغّل بيجيب المقاطع' : 'مقفولة: المشغّل بيعرض البوستر و«الفيلم قريب»، والـWorker مبيبعتش مقاطع', sw(S.films, 'الأفلام', 'data-films'))
    + setrow('مكان الملفات', S.base === 'worker' ? 'الـWorker بيقرا من R2 ويبعت (من غير تغيير في الدومين)' : 'media.stathanasiosyouthsafaga.social (مباشر من R2)', `<code class="mono" dir="ltr" style="font-size:.8rem">${S.base === 'worker' ? 'athanasios-api…workers.dev/films/' : 'media.…social/films/'}</code> ${btn('غيّر', 'edit', 'btn--sm', 'data-go="where"')}`)
    + setrow('مشاهدات النهارده', `حد طريق الـWorker حوالي ${AR(100)}–${AR(165)} مشاهدة كاملة في اليوم. لما نقرب من ${AR(cap)}، وقت النقل لـ<b>media.</b>`, `<div style="display:grid;gap:4px;min-width:180px"><b>${AR(views)} <small style="color:var(--text-3)">من ${AR(cap)}</small></b><span style="display:block;height:6px;border-radius:6px;background:var(--line,rgba(255,255,255,.1))"><span style="display:block;height:6px;width:${views / cap * 100}%;border-radius:6px;background:var(--ok)"></span></span><small style="color:var(--text-3)">طلبات الـWorker النهارده ${AR('18,420')} من ${AR('100,000')}</small></div>`)
    + setrow('المساحة', 'R2 مجاني لحد ١٠ جيجا', `<span class="chip chip--info">${GB(TOTAL)} من ${AR(10)} جيجا</span>`));
}
function viewList() {
  return `<div class="ba-cols ba-cols--even"><div class="ba-stack">${card('video', 'الأفلام', 'أفلام تسجيلية بتتعرض بمشغّل الموقع (من غير يوتيوب). أي فيلم يتحط في أي صفحة كقسم «فيلم»', btn('فيلم جديد', 'plus', 'btn--primary btn--small'),
    `<ul class="p8-list">${filmRow()}</ul>${note('الفيلم الجديد: البيانات من هنا، والملفات (الجودات الأربعة) بتترفع من جهاز الأدمن بأداة الرفع، والحالة بتبان هنا. الرفع مبيعدّيش من المتصفح.')}`)}</div>
    <div class="ba-stack">${whereCard()}</div></div>`;
}

/* ---------- the film ---------- */
const FT = [['film', 'البيانات'], ['chapters', 'الفصول'], ['files', 'الملفات'], ['subs', 'الترجمة']];
const filmTabs = cur => `<div class="seg p8-filter filter-chips" role="tablist" style="margin-bottom:14px">${FT.map(([k, w]) => `<button class="filter-chip seg__btn" type="button" data-go="${k}" aria-pressed="${k === cur}">${w}</button>`).join('')}</div>`;
const filmHead = cur => `<div class="p8-card__head" style="margin-bottom:6px">${btn('الأفلام', 'arrow', 'btn--sm btn--ghost', 'data-go="list"')}<div class="p8-card__titles"><h2 class="card__title">${FILM.title}</h2><p class="card__hint">منشور · آخر تعديل النهارده ١٠:٤٠ ص</p></div><div class="p8-card__acts">${btn('معاينة', 'eye', 'btn--small')}${btn('انشر التعديل', 'upload', 'btn--primary btn--small')}</div></div>${filmTabs(cur)}`;
function viewFilm() {
  const logo = (side, src, name) => `<div class="setrow"><div class="setrow__text"><b class="setrow__label">${side}</b><small class="setrow__hint">${name}</small></div><div class="setrow__ctl"><img src="${src}" alt="" style="height:40px;background:#0b1626;border-radius:8px;padding:4px"> ${btn('من المكتبة', 'photos', 'btn--sm')}</div></div>`;
  return filmHead('film') + `<div class="ba-cols ba-cols--even"><div class="ba-stack">
    ${card('edit', 'البيانات', '', '', `<div style="display:grid;gap:12px">${field('اسم الفيلم', FILM.title)}${field('تحت الاسم', FILM.subtitle)}
      ${field('الرابط', 'hekayet-ab', 'disabled dir="ltr"', 'بيتقفل بعد أول نشر')}${field('المدة', clock(FILM.duration), 'disabled', 'من الملفات اللي اترفعت')}
      ${field('الأصل (اختياري)', FILM.credit.youtube, 'dir="ltr"', 'بيظهر رابط صغير «الفيلم على يوتيوب»')}</div>`)}
    ${card('photos', 'البوستر', 'من مكتبة الصور. من غير لوجو فوقه', btn('غيّر', 'photos', 'btn--sm'), `<img src="${FILM.poster}" alt="" style="width:100%;max-width:420px;aspect-ratio:16/9;object-fit:cover;border-radius:12px">`)}</div>
    <div class="ba-stack">${setcard('heart', 'الإنتاج والشكر', 'تحت المشغّل في سطر واحد',
      logo('على الشمال', FILM.logos.left, 'قناة ME Sat') + logo('على اليمين', FILM.logos.right, 'أسرة البابا أثناسيوس')
      + `<div style="display:grid;gap:12px;margin-top:8px">${field('الإنتاج', FILM.credit.made)}${field('التترات', FILM.credit.by)}${field('سطر الشكر', FILM.credit.thanks)}</div>`
      + note('مفيش طلب إذن: شكر عام، واللوجو زي ما هو في الفيلم (قرار P1).'))}
    ${setcard('layers', 'فين بيظهر', '', setrow('«حول كنيستنا»', 'قسم «حكاية أب»', tag('ظاهر', 'ok')) + setrow('كارت ذكرى نياحة الأنبا ثاؤفيلس', '«اتفرّج على الفيلم» من الفصل ١٧', tag('رابط', 'info')))}</div></div>`;
}
function viewChapters() {
  const rows = FILM.chapters.map((c, i) => `<li class="p8-item"><span class="p8-iconbtn" aria-hidden="true">${ic('grip')}</span><img src="${c.thumb}" alt="" style="width:96px;aspect-ratio:16/9;object-fit:cover;border-radius:8px">
    <div class="p8-item__main" style="display:grid;grid-template-columns:96px minmax(0,1fr);gap:8px;align-items:center"><input class="input" value="${clock(c.t)}" dir="ltr" aria-label="البداية" style="text-align:center">
      <div style="display:grid;gap:4px"><input class="input" value="${esc(c.title)}" aria-label="العنوان"><small>${esc(c.sub)}</small></div></div>
    <div class="p8-item__acts">${c.ours ? tag('كنيستنا', 'acc') : ''}${btn('خد الوقت من المعاينة', 'clock', 'btn--sm btn--ghost')}${btn('', 'trash', 'btn--sm btn--ghost', 'aria-label="امسح"')}</div></li>`).join('');
  return filmHead('chapters') + `<div class="ba-cols" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)"><div class="ba-stack">${card('history', 'الفصول', `${AR(18)} فصل. الوقت = بداية الفصل. بيظهروا تحت المشغّل وعلامات على شريط الوقت`, btn('ضيف فصل', 'plus', 'btn--small'), `<ul class="p8-list">${rows}</ul>`)}</div>
    <div class="ba-stack">${card('eye', 'المعاينة', 'وقّف الفيلم عند أول الفصل، ودوس «خد الوقت من المعاينة» جنب الفصل', '', `<img src="local/frame-24-40.jpg" alt="" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px"><div style="display:flex;align-items:center;gap:8px;margin-top:8px">${btn('', 'play', 'btn--sm', 'aria-label="شغّل"')}<b dir="ltr">${clock(1477)} / ${clock(FILM.duration)}</b><span style="flex:1;height:4px;border-radius:4px;background:linear-gradient(270deg,var(--acc-hi,#d7aa50) 42%,rgba(255,255,255,.15) 42%)"></span></div>
      ${note('<b>كنيستنا:</b> علّم الفصل اللي يخص كنيستنا، وبيبان بلون مختلف على الشريط وفي القايمة.')}`)}</div></div>`;
}
function viewFiles() {
  const rows = R.map(([h, b, k]) => `<li class="p8-item"><div class="p8-item__main"><b>${AR(h)}p</b><small>${MB(b)} ميجا · حوالي ${AR(590)} مقطع (٦ ثواني) · ${AR(k)} كيلوبت</small><div class="p8-item__tags">${tag('اترفع ✓', 'ok')}</div></div></li>`).join('')
    + `<li class="p8-item"><div class="p8-item__main"><b>الصوت</b><small>AAC ${AR(96)}k · ${MB(42e6)} ميجا · مسار لوحده لكل الجودات</small><div class="p8-item__tags">${tag('اترفع ✓', 'ok')}</div></div></li>`
    + `<li class="p8-item"><div class="p8-item__main"><b>القايمة الرئيسية</b><small dir="ltr" style="text-align:end">films/hekayet-ab/v1/master.m3u8</small><div class="p8-item__tags">${tag('اترفع ✓', 'ok')}</div></div></li>`;
  return filmHead('files') + `<div class="ba-cols ba-cols--even"><div class="ba-stack">${card('upload', 'الملفات على R2', `النسخة v1 · ${GB(TOTAL)} جيجا · ${AR('2,402')} ملف · آخر رفع النهارده`, '', `<ul class="p8-list">${rows}</ul>`)}</div>
    <div class="ba-stack">${card('device', 'إزاي بترفع فيلم', 'من جهاز الأدمن، مرة واحدة لكل فيلم', '', `<ol style="display:grid;gap:8px;padding-inline-start:20px;margin:0;line-height:1.8">
      <li>التحويل للجودات الأربعة: <code dir="ltr">node tools/film-encode.mjs &lt;الفيلم.mp4&gt; hekayet-ab</code> (ffmpeg، حوالي ساعة)</li>
      <li>الرفع: <code dir="ltr">node tools/film-upload.mjs hekayet-ab</code>. بيرفع عن طريق الـWorker بمفتاح الأدمن، وبيكمّل لو النت قطع</li>
      <li>الحالة بتبان هنا، وبعدها «انشر»</li></ol>
      ${note('لو غيّرت الفيلم نفسه، بيترفع نسخة جديدة (v2) والقديمة بتتمسح بعد النشر. الصفحات مش محتاجة تتعدّل.')}`)}</div></div>`;
}
function viewSubs() {
  return filmHead('subs') + card('sheet', 'الترجمة العربية', 'ملف VTT متراجع. لحد ما يترفع، زرار «الترجمة» في المشغّل مقفول', btn('ارفع ملف ترجمة', 'upload', 'btn--small'), `<p class="ba-no">مفيش ترجمة لسه. التفريغ من P1 موجود بس محتاج مراجعة بشرية للأسماء.</p>`);
}

/* ---------- «حول كنيستنا» ← «الأقسام» ---------- */
const SEC = [['story', 'حكاية', 'حكاية كنيستنا', `${AR(STORY.length)} مراحل · ${AR(4)} صور`], ['film', 'فيلم', 'حكاية أب', 'الفيلم «حكاية أب» · من الفصل الأول'], ['years', 'خط زمني', 'إيبارشيتنا وكنيستنا عبر السنين', `${AR(YEARS.length)} سطر · ${AR(11)} من السجل`], ['theophilus', 'شخص', 'مثلث الرحمات الأنبا ثاؤفيلس', 'من السجل: ١٢ محطة'], ['fathers', 'آباء', 'آباء كنيستنا', 'من السجل: ٥ + اللي سبقونا ٢'], ['patrons', 'شفعاء', 'شفيع كنيستنا وشفيع أسرتنا', 'من «مناسبات كنيستنا»'], ['sources', 'مصادر', 'المصادر', 'بتتجمع لوحدها من الأقسام']];
function viewPage() {
  const tabs = `<div class="seg p8-filter filter-chips" role="tablist" style="margin-bottom:14px">${['البيانات', 'البانر', 'الأقسام', 'النشر'].map(w => `<button class="filter-chip seg__btn" type="button" aria-pressed="${w === 'الأقسام'}">${w}</button>`).join('')}</div>`;
  const rows = SEC.map(([k, type, title, sub]) => `<li class="p8-item${k === 'years' ? ' is-open' : ''}"><span class="p8-iconbtn" aria-hidden="true">${ic('grip')}</span>
    <div class="p8-item__main"><b>${title}</b><small>${sub}</small><div class="p8-item__tags">${tag(type, 'acc')}${k === 'years' || k === 'theophilus' || k === 'fathers' ? tag('بيتحدّث من السجل', 'info') : ''}</div></div>
    <div class="p8-item__acts">${btn('عدّل', 'edit', 'btn--sm', k === 'years' ? 'aria-expanded="true"' : '')}${btn('', 'eye-off', 'btn--sm btn--ghost', 'aria-label="خبّي"')}</div></li>`
    + (k === 'years' ? `<li class="p8-item" style="display:block;background:rgba(255,255,255,.03)"><ul class="p8-list" style="margin:0">${YEARS.map(y => `<li class="p8-item" style="padding-block:6px"><div class="p8-item__main"><b style="font-size:.88rem">${gDate(y.d)}</b><small>${esc(y.t)}</small></div><div class="p8-item__acts">${y.who ? tag('من السجل', 'info') : tag('مكتوب هنا', 'warn')}</div></li>`).join('')}</ul>
      <div style="display:flex;gap:8px;margin-top:8px">${btn('اسحب من السجل', 'retry', 'btn--sm')}${btn('سطر بإيدك', 'plus', 'btn--sm btn--ghost')}</div></li>` : '')).join('');
  const head = `<div class="p8-card__head" style="margin-bottom:6px">${btn('صفحات الخدمة', 'arrow', 'btn--sm btn--ghost')}<div class="p8-card__titles"><h2 class="card__title">حول كنيستنا</h2><p class="card__hint"><span dir="ltr">/our-church/</span> · مسودة: لسه متنشرتش</p></div><div class="p8-card__acts">${btn('معاينة', 'eye', 'btn--small')}${btn('انشر', 'upload', 'btn--primary btn--small')}</div></div>`;
  return head + tabs + `<div class="ba-cols" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)"><div class="ba-stack">${card('layers', 'الأقسام', 'بالترتيب اللي بيظهر في الصفحة. اسحب علشان ترتّب', btn('ضيف قسم', 'plus', 'btn--small', 'data-add'), `<ul class="p8-list">${rows}</ul>`)}</div>
    <div class="ba-stack">${card('info', 'أنواع الأقسام', 'أي صفحة تقدر تاخدهم', '', `<ul class="p8-list">${[['حكاية', 'عنوان وكلام وصور، ومرحلة من غير سنة لو مفيش'], ['خط زمني', 'سطور بتاريخ (من السجل أو بإيدك) ومصدر'], ['فيلم', 'أي فيلم من «الأفلام»، ومن أي فصل'], ['صور', 'ألبوم من مكتبة الصور بوصف'], ['آباء / شخص', 'من سجل الشخصيات بصورهم ومحطاتهم'], ['شفعاء', 'من «مناسبات كنيستنا»'], ['مصادر', 'بتتجمع لوحدها']].map(([t, d]) => `<li class="p8-item"><div class="p8-item__main"><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul>`)}
    ${note('<b>من السجل:</b> لو تاريخ اتصلح في «الشخصيات» واتعمل «راجع وانشر»، الصفحة بتتنشر تاني لوحدها بالتاريخ الجديد.')}${note('<b>الصور اللي فيها ناس عاديين</b> (صور الفرح والصور الجماعية) مش في الصفحة. تقدر تضيفها من «صور» لو حبيت.', 'alert')}</div></div>`;
}

/* ---------- «يوم الإطلاق» (the switches as on Production today, 2 Dec 2026) ---------- */
const STEPS = [
  ['pre', 'قبل اليوم', [
    ['سجل الشخصيات اتفتح واتنشر أول مرة', 'BREAD_SAINTS = 0 · «راجع وانشر» لسه', 'todo'],
    ['«الأعياد»: ديسمبر ويناير وفبراير منشورين', 'ديسمبر منشور · يناير وفبراير لسه', 'todo'],
    ['برنامج شغال يوم الإطلاق', 'مفيش برنامج شغال دلوقتي', 'todo'],
    ['صلاحية «تعليقات المناسبات» للخدام', '«الفريق والصلاحيات»', 'todo'],
    ['تجربة الإشعار على Android وiPhone', '«الإشعارات» ← «ابعت تجربة لجهازي»', 'todo'],
    ['جهاز الأدمن متسجّل', 'جهازين متسجلين', 'ok']]],
  ['day', 'يوم الإطلاق، بالترتيب', [
    ['١. افتح «خبزنا اليومي» للشباب', 'BREAD_MODULE', 'off', 'BREAD_MODULE'],
    ['٢. «فكّرني» (إشعار خبزنا)', 'BREAD_PUSH', 'off', 'BREAD_PUSH'],
    ['٣. الإشعارات التلقائية', 'BREAD_NOTIFY', 'off', 'BREAD_NOTIFY'],
    ['٤. التفاعل (❤️ 🙏 والتعليقات)', 'BREAD_TALK', 'off', 'BREAD_TALK'],
    ['٥. الأفلام', 'FILMS', 'off', 'FILMS'],
    ['٦. انشر «حول كنيستنا»', '«الصفحات» ← «حول كنيستنا» ← «انشر»', 'todo'],
    ['«مناسبات كنيستنا»', 'BREAD_OCCASIONS: مفتوح من P5', 'ok']]]
];
function viewLaunch() {
  const line = ([t, h, st, key]) => `<li class="p8-item"><div class="p8-item__main"><b>${t}</b><small>${key ? `<code dir="ltr">${key}</code> · ` : ''}${key ? 'مقفول دلوقتي. اقفله تاني لو حصلت مشكلة، ومحدش بيخسر حاجة' : h}</small>
    <div class="p8-item__tags">${st === 'ok' ? tag('تمام ✓', 'ok') : st === 'off' ? tag('مقفول', 'warn') : tag('ناقص', 'danger')}</div></div>
    <div class="p8-item__acts">${key ? sw(false, t) : st === 'todo' ? btn('روح', 'arrow', 'btn--sm btn--ghost') : ''}</div></li>`;
  return `<div class="ba-cols" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)"><div class="ba-stack">${card('sparkle', 'يوم الإطلاق', 'كل اللي اتبنى ومقفول، بالترتيب. كل مفتاح ليك انت بس (الأدمن الأساسي)', tag('ميعاد الإطلاق: لسه', 'info'),
    STEPS.map(([k, h, list]) => `<h3 class="card__title" style="font-size:.95rem;margin:12px 0 6px">${h}</h3><ul class="p8-list">${list.map(line).join('')}</ul>`).join('')
    + note('<b>الرجوع:</b> أي مفتاح يتقفل تاني في ثانية، والقسم بيرجع زي ما كان. الرجوع بالكود (لو احتجنا) مكتوب في P7-PROGRESS.'))}</div>
    <div class="ba-stack">${card('bell', 'إشعار الإطلاق (مقترح)', 'انت اللي تبعته من «إشعارات الموبايل»، بعد الخطوات', '', `<div class="ba-push"><div class="ba-push__top"><img src="${ROOT}assets/img/bread/mark-192.png" alt="">أسرة البابا أثناسيوس · دلوقتي</div><b>«خبزنا اليومي» بدأ 🤍</b><p>كل يوم آية وكلمة ليك، ومناسبات كنيستنا في يومها. ادخل وشغّل «فكّرني».</p></div>`)}
    ${card('chart', 'أول ٢٤ ساعة', 'بتابعها وبقولك', '', `<ul class="p8-list">${[['CPU الـcron', 'تحت ١٠ ms'], ['الإشعارات اللي اتبعتت', 'من «الإشعارات الجاية»'], ['طلبات الـWorker', 'من ١٠٠ ألف في اليوم'], ['الأخطاء', '«سجل النشاط»']].map(([a, b]) => `<li class="p8-item"><div class="p8-item__main"><b>${a}</b><small>${b}</small></div></li>`).join('')}</ul>`)}</div></div>`;
}

/* ---------- the «where» window ---------- */
function whereBox() {
  const d = document.createElement('dialog');
  d.className = 'modal';
  d.innerHTML = `<span class="modal__icon" aria-hidden="true">${ic('globe')}</span><h2 class="modal__title">مكان ملفات الأفلام</h2>
    <p class="modal__text">الملفات نفسها في R2 ومبتتحركش. ده بس العنوان اللي المشغّل بيجيب منه.</p>
    <div class="ba-choices" role="radiogroup">
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="b" checked><b>عن طريق الـWorker (دلوقتي)</b></span><small>من غير أي تغيير في الدومين. حوالي ١٠٠–١٦٥ مشاهدة كاملة في اليوم</small></label>
      <label class="ba-choice"><span class="ba-choice__top"><input type="radio" name="b"><b>media.stathanasiosyouthsafaga.social</b></span><small>بعد نقل الدومين لـCloudflare وربط media. مفيش حد عملي</small></label>
    </div>${note('تغييره بيعيد نشر ملفات الأفلام لوحده، والصفحات بتمشي معاه. ولو العنوان الجديد مش شغال، الحفظ بيترفض.')}
    <div class="modal__actions"><button class="btn" type="button" data-x>إلغاء</button><button class="btn btn--primary" type="button" data-x>${ic('check')}احفظ</button></div>`;
  document.body.append(d); html.classList.add('has-modal'); d.showModal();
  d.addEventListener('click', e => { if (e.target.closest('[data-x]')) { d.close(); d.remove(); html.classList.remove('has-modal'); } });
}

function render() {
  const m = S.m;
  const [area, cur, view] = m === 'page' ? ['pages', 'svcpages', viewPage()] : m === 'launch' ? ['bread', 'breadsettings', viewLaunch()]
    : ['media', 'films', m === 'film' ? viewFilm() : m === 'chapters' ? viewChapters() : m === 'files' ? viewFiles() : m === 'subs' ? viewSubs() : viewList()];
  document.body.innerHTML = shell(area, cur, view);
  html.classList.remove('is-intro');
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { if (g.dataset.go === 'where') { whereBox(); return; } S.m = g.dataset.go; render(); scrollTo(0, 0); }
});
document.addEventListener('change', e => { if (e.target.closest('[data-films]')) { S.films = e.target.checked; render(); } });
if (S.m === 'where') S.m = 'list';
render();
if (q.get('m') === 'where') whereBox();
await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
html.dataset.ready = '1';
