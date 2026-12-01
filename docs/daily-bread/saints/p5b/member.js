/*
 * «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا»: the clickable preview on the member page.
 * The page is the LIVE /daily-bread/ AS BUILT IN P5 (tools/capture-page.mjs → page-shell.json: the real page on the real
 * Worker code, on Abu Sefein's day and on the diocese's feast), styled by the real main.css + nav.css + bread.css; the
 * new bar and sheets are p5b.css (ot-*). Nothing is saved, nothing is sent: the counts and comments are samples.
 *
 *   ?s=patron|church|diocese   the captured screen (default patron = 4 Dec, «النهارده»)
 *   &w=desktop|phone           the captured markup (default: by width)
 *   &me=1                      signed in (مارك س.)            &sheet=comments|share|signin   a sheet open
 *   &closed=1                  8 days after: read only          &empty=1                       nobody wrote yet
 *   &mine=1                    my ❤️ and my comment there        &err=link                      the link refusal
 */
import { iconSvg } from '../../../../assets/js/icons.js';
import { bi } from '../../../../assets/js/bread/icons.js';

const q = new URLSearchParams(location.search);
const html = document.documentElement;
const app = document.getElementById('app');
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const si = n => iconSvg(n);
const MAX = 300;

const SHELL = await fetch('page-shell.json').then(r => r.json());
const scr = ['patron', 'church', 'diocese'].includes(q.get('s')) ? q.get('s') : 'patron';
const size = q.get('w') || (innerWidth <= 640 ? 'phone' : 'desktop');
const cap = SHELL.sizes[size][scr];

/* ---------- the live page, as captured ---------- */
for (const [k, v] of Object.entries(cap.htmlAttrs)) if (k !== 'style') html.setAttribute(k, v);
document.body.className = cap.bodyClass;
app.innerHTML = cap.app;
// the captured page's own links: today / «كنيستنا» switch the preview's screen; nothing else leaves
app.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || a.closest('.ot, .br-sheet')) return;
  const h = a.getAttribute('href');
  e.preventDefault();
  if (/s=church/.test(h)) go({ s: 'church' });
  else if (h === '?' || /from=signin/.test(h)) go({ s: scr === 'diocese' ? 'diocese' : 'patron' });
}, true);
function go(over) {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(over)) (v == null ? p.delete(k) : p.set(k, v));
  location.search = p.toString();
}

/* ---------- the sample state ---------- */
const card = app.querySelector('.oc[data-key]');
const KEY = card.dataset.key;                         // occ:<id>:<year> (P5's stable key)
const [, OID, YEAR] = KEY.split(':');
const ME = { short: 'مارك س.', first: 'م', face: 1 };
const S = {
  me: q.get('me') === '1' || q.get('mine') === '1',
  closed: q.get('closed') === '1',
  heart: { n: q.get('empty') ? 3 : 124, on: q.get('mine') === '1' },
  pray: { n: q.get('empty') ? 1 : 89, on: false },
  sheet: q.get('sheet') || '',
  ask: null,                                          // the comment whose «امسح» is asked
  err: q.get('err') === 'link' ? 'link' : '',
  draft: q.get('err') === 'link' ? 'شوفوا الفيديو ده www.example.com' : ''
};
const SAMPLE = [
  ['مارينا ع.', 3, 'كل سنة وكنيستنا طيبة 🙏 يا أبو سيفين اشفع فينا وفي كل بيت في سفاجا', 'من ٥ دقايق'],
  ['بيتر م.', 2, 'ربنا يخلّي لنا كنيستنا وآباءنا، وكل سنة وانتو طيبين', 'من ٢٠ دقيقة'],
  ['كيرلس ن.', 4, 'أول سنة أحضر التمجيد في الكنيسة بالليل… كان يوم حلو قوي', 'من ساعة'],
  ['مريم ج.', 3, 'صلّوا علشان امتحانات الترم ❤️', 'من ساعتين'],
  ['أبانوب ف.', 2, 'بشفاعة أبي سيفين ربنا يحافظ على شبابنا', 'من ٣ ساعات'],
  ['دميانة ر.', 3, 'التمجيد ده بفكّرني بأيام مدارس الأحد', 'الصبح'],
  ['جورج ص.', 1, 'كل سنة وانتو طيبين يا جماعة', 'الصبح'],
  ['ساندي ع.', 4, 'يا رب احفظ كنيستنا', 'امبارح بالليل']
].map(([name, face, text, time], i) => ({ id: 'c' + i, name, face, text, time }));
let COMMENTS = q.get('empty') ? [] : SAMPLE.slice();
let TOTAL = q.get('empty') ? 0 : 18;
if (q.get('mine') === '1') { COMMENTS.unshift({ id: 'mine0', name: ME.short, face: ME.face, text: 'كل سنة وانتو طيبين، صلّوا لي', time: 'من دقيقتين', me: true }); TOTAL++; }

/* ---------- the bar ---------- */
const face = (name, n) => `<span class="ot-c__face${n > 1 ? ' ot-c__face--' + n : ''}" aria-hidden="true">${esc(name.charAt(0))}</span>`;
const react = (kind, small = false) => {
  const r = S[kind];
  const word = kind === 'heart' ? 'بحبه' : 'صلّي لنا';
  return `<button class="ot-react ot-react--${kind}" type="button" data-react="${kind}" aria-pressed="${r.on}" ${S.closed ? 'disabled' : ''}
    aria-label="${kind === 'heart' ? '❤️ محبة' : '🙏 صلاة'}، ${AR(r.n)}"><span class="ot-react__e" aria-hidden="true">${kind === 'heart' ? '❤️' : '🙏'}</span><span class="ot-react__n">${AR(r.n)}</span>${small ? '' : `<span class="ot-react__w">${word}</span>`}</button>`;
};
const comment = (c, isNew) => `<li class="ot-c${isNew ? ' is-new' : ''}" data-c="${c.id}">${face(c.name, c.face)}<div class="ot-c__bubble">
    <p class="ot-c__head"><b class="ot-c__name">${esc(c.name)}</b>${c.me ? '<span class="ot-c__me">انت</span>' : ''}<span class="ot-c__time">${esc(c.time)}</span>${c.me && !S.closed ? `<button class="ot-c__del" type="button" data-ask="${c.id}">امسح</button>` : ''}</p>
    <p class="ot-c__text">${esc(c.text)}</p>
    ${S.ask === c.id ? `<div class="ot-c__ask"><span>تمسح تعليقك؟ هيختفي من عند الكل.</span><button class="btn btn--small" type="button" data-del="${c.id}">امسح</button><button class="btn btn--small br-glass" type="button" data-ask="">لأ</button></div>` : ''}
  </div></li>`;
const countWord = n => (n === 1 ? 'تعليق واحد' : n === 2 ? 'تعليقين' : n <= 10 ? `${AR(n)} تعليقات` : `${AR(n)} تعليق`);

function bar(fresh = null) {
  const latest = COMMENTS.slice(0, 2);
  const writeBtn = S.closed ? '' : `<button class="ot-write" type="button" data-open="comments" data-focus="1">${S.me ? face(ME.short, ME.face) : ''}<span>اكتب تعليق…</span>${bi('pen')}</button>`;
  return `<div class="ot" data-key="${KEY}">
    <div class="ot__bar" role="group" aria-label="التفاعل مع المناسبة">
      ${react('heart')}${react('pray')}
      <button class="ot-pill" type="button" data-open="comments" aria-label="التعليقات، ${AR(TOTAL)}">${bi('heartchat')}<span class="ot-pill__n">${AR(TOTAL)}</span></button>
      <button class="ot-pill ot-pill--share" type="button" data-open="share">${si('share')}<span>شارك</span></button>
    </div>
    ${latest.length ? `<ul class="ot-list">${latest.map(c => comment(c, fresh === c.id)).join('')}</ul>` : S.closed ? '' : '<p class="ot__empty">لسه محدش كتب. اكتب أول تعليق، كلمة معايدة أو طلبة صلاة.</p>'}
    <div class="ot__foot">${TOTAL > latest.length ? `<button class="ot__all" type="button" data-open="comments">شوف ${TOTAL > 2 ? 'الـ' + countWord(TOTAL) : 'التعليقات'}</button>` : ''}${writeBtn}</div>
    ${S.closed ? `<p class="ot__closed">${si('clock')}<span>المناسبة عدّت من أكتر من ٣ أيام: التعليقات والتفاعل اتقفلوا، وتقدر تقراهم.</span></p>` : ''}
  </div>`;
}

/* ---------- the sheets (the page's own br-sheet) ---------- */
const title = () => card.querySelector('.oc__title').textContent.replace(/^النهارده /, '');
const shareLink = `https://stathanasiosyouthsafaga.social/daily-bread/?s=church&o=${OID}&y=${YEAR}`;
function commentsSheet() {
  const left = MAX - S.draft.length;
  const compose = S.closed ? '' : S.me
    ? `<div class="ot-compose"><div class="ot-compose__row"><textarea id="ot-text" rows="1" maxlength="${MAX}" placeholder="اكتب تعليقك… معايدة، أو طلبة صلاة" aria-label="تعليقك">${esc(S.draft)}</textarea>
        <button class="ot-send" type="button" data-send aria-label="ابعت" ${S.draft.trim() ? '' : 'disabled'}>${si('arrow')}</button></div>
        ${S.err ? `<p class="ot-compose__err" role="alert">${S.err === 'link' ? 'مينفعش روابط في التعليق. اكتب كلامك بس.' : S.err === 'phone' ? 'مينفعش أرقام تليفونات في التعليق، علشان خصوصيتك.' : 'كتبت ٣ تعليقات على المناسبة دي خلاص.'}</p>` : ''}
        <p class="ot-compose__meta"><span>بيظهر للكل باسمك الأول. الخدام بيمسحوا أي تعليق مش مناسب.</span><span>${AR(left)}</span></p></div>`
    : `<div class="ot-compose ot-compose--out"><p>ادخل بحسابك علشان تكتب تعليق. القراية والـ❤️ والـ🙏 من غير حساب.</p>
        <button class="btn btn--primary" type="button" data-open="signin">${si('user')}ادخل بحسابك</button></div>`;
  return `<div class="br-scrim" data-close></div><div class="br-sheet ot-sheet" role="dialog" aria-modal="true" aria-labelledby="ot-h" tabindex="-1"><div class="br-sheet__grip"></div>
    <header class="ot-sheet__head"><h2 id="ot-h">التعليقات · ${AR(TOTAL)}<small>${esc(title())}</small></h2><button class="oc-view__btn" type="button" data-close aria-label="اقفل">${si('close')}</button></header>
    <div class="ot-sheet__sum">${react('heart', true)}${react('pray', true)}</div>
    <ul class="ot-sheet__list">${COMMENTS.length ? COMMENTS.map(c => comment(c, S.fresh === c.id)).join('') + (TOTAL > COMMENTS.length ? '<li class="ot-sheet__more"><button class="btn btn--small br-glass" type="button" data-older>التعليقات الأقدم</button></li>' : '') : '<li class="ot__empty">لسه محدش كتب. اكتب أول تعليق.</li>'}</ul>
    ${compose}</div>`;
}
function shareSheet() {
  const img = card.querySelector('.oc__pics img, .oc-seal img');
  return `<div class="br-scrim" data-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="شارك المناسبة" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>شارك المناسبة</h2><p>اللي هيفتح الرابط هيشوف الكارت ده بعينه في «كنيستنا».</p>
    <div class="ot-share">${img ? `<img src="${esc(img.getAttribute('src'))}" alt="">` : '<span></span>'}<div><b>${esc(title())}</b><small>${esc(card.querySelector('.oc__date').textContent)}</small><code>${esc(shareLink)}</code></div></div>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-share>${si('share')}شارك</button><button class="btn" type="button" data-copy>${si('copy')}انسخ الرابط</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(title() + '\n' + shareLink)}" target="_blank" rel="noopener">${si('phone')}ابعته واتساب</a></div></div>`;
}
function signinSheet() {
  return `<div class="br-scrim" data-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="ادخل بحسابك" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>ادخل علشان تكتب تعليق</h2><p>بعد ما تدخل هترجع لنفس الكارت، والتعليقات مفتوحة. اسمك الأول بس هو اللي بيظهر.</p>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-signin>${si('user')}ادخل بحسابك</button><button class="btn" type="button" data-signin>اعمل حساب في دقيقة</button></div>
    <p class="br-keep">مفيش حساب؟ عادي، تقدر تقرا التعليقات وتعمل ❤️ و🙏 من غير حساب.</p></div>`;
}

/* ---------- render ---------- */
const host = document.createElement('div');
host.id = 'ot-sheets';
app.append(host);
function render(fresh = null) {
  const old = card.querySelector('.ot');
  const n = document.createElement('div');
  n.innerHTML = bar(fresh);
  if (old) old.replaceWith(n.firstElementChild); else card.append(n.firstElementChild);
  host.innerHTML = S.sheet === 'comments' ? commentsSheet() : S.sheet === 'share' ? shareSheet() : S.sheet === 'signin' ? signinSheet() : '';
  document.documentElement.style.overflow = S.sheet ? 'hidden' : '';
  const ta = host.querySelector('#ot-text');
  if (ta) { autosize(ta); if (S.focus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); S.focus = false; } }
}
const autosize = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight + 2) + 'px'; };
function toast(t) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = t; el.classList.add('is-on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('is-on'), 2200);
}
function burst(btn, kind) {
  btn.classList.remove('is-pop'); void btn.offsetWidth; btn.classList.add('is-pop');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('span');
    s.className = 'ot-burst'; s.textContent = kind === 'heart' ? '❤️' : '🙏';
    s.style.setProperty('--dx', (i - 1) * 16 + 'px'); s.style.animationDelay = i * 70 + 'ms';
    btn.append(s); setTimeout(() => s.remove(), 1100);
  }
}

document.addEventListener('click', e => {
  const t = e.target;
  const b = t.closest('[data-react]');
  if (b && !b.disabled) {
    const k = b.dataset.react; const r = S[k];
    r.on = !r.on; r.n += r.on ? 1 : -1;
    render();
    if (r.on) document.querySelectorAll(`[data-react="${k}"]`).forEach(x => burst(x, k));
    return;
  }
  const o = t.closest('[data-open]');
  if (o) { S.sheet = o.dataset.open; S.focus = !!o.dataset.focus; render(); return; }
  if (t.closest('[data-close]')) { S.sheet = ''; render(); return; }
  if (t.closest('[data-signin]')) { S.me = true; S.sheet = 'comments'; S.focus = true; render(); toast('أهلًا يا مارك، اكتب تعليقك'); return; }
  const a = t.closest('[data-ask]');
  if (a) { S.ask = a.dataset.ask || null; render(); return; }
  const d = t.closest('[data-del]');
  if (d) { COMMENTS = COMMENTS.filter(c => c.id !== d.dataset.del); TOTAL--; S.ask = null; render(); toast('اتمسح تعليقك'); return; }
  if (t.closest('[data-send]')) { send(); return; }
  if (t.closest('[data-older]')) { toast('(المعاينة) هنا بيتحمّل الأقدم، ٢٠ في المرة'); return; }
  if (t.closest('[data-copy]')) { navigator.clipboard?.writeText(shareLink).catch(() => {}); toast('اتنسخ الرابط'); return; }
  if (t.closest('[data-share]')) {
    if (navigator.share) navigator.share({ title: title(), text: title(), url: shareLink }).catch(() => {});
    else { navigator.clipboard?.writeText(shareLink).catch(() => {}); toast('اتنسخ الرابط: ابعته لأي حد'); }
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'ot-text') return;
  S.draft = e.target.value; S.err = '';
  autosize(e.target);
  host.querySelector('[data-send]').disabled = !S.draft.trim();
  host.querySelector('.ot-compose__meta span:last-child').textContent = AR(MAX - S.draft.length);
  host.querySelector('.ot-compose__err')?.remove();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sheet) { S.sheet = ''; render(); } });

/* the server's rules, as the build will answer them (here in the page only) */
function send() {
  const text = S.draft.replace(/\r\n?/g, '\n').trim();
  if (!text) return;
  if (/https?:\/\/|www\.|\.(com|net|org|me|ly)\b/i.test(text)) S.err = 'link';
  else if (/(?:\d[\s-]?){8,}|[٠-٩]{8,}/.test(text)) S.err = 'phone';
  else if (COMMENTS.filter(c => c.me).length >= 3) S.err = 'max';
  if (S.err) { render(); return; }
  const c = { id: 'n' + Date.now(), name: ME.short, face: ME.face, text, time: 'دلوقتي', me: true };
  COMMENTS.unshift(c); TOTAL++; S.draft = ''; S.fresh = c.id;
  render(c.id);
  toast('اتبعت تعليقك');
}

render();
if (q.get('sheet') === 'comments' && S.me && q.get('focus')) host.querySelector('#ot-text')?.focus();
