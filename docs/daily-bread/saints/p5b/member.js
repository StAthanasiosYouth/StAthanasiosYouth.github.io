/*
 * «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا»: the clickable preview on the member page (rev. 2, owner 2026-12-01:
 * reactions like Facebook, only the kind ones (no «أغضبني», «أضحكني», «أدهشني»; + 🙏), the commenter's own photo, a card that stays after its day).
 * The page is the LIVE /daily-bread/ AS BUILT IN P5 (tools/capture-page.mjs → page-shell.json: the real page on the real
 * Worker code), styled by the real main.css + nav.css + bread.css; the new parts are p5b.css (ot-*).
 * Nothing is saved, nothing is sent: the counts, names, photos and comments are samples.
 *
 *   ?s=patron|church|diocese|both   the screen (default patron = 4 Dec; both = 14 June with 9 June's card still there)
 *   &w=desktop|phone                the captured markup (default: by width)
 *   &me=1                           signed in (مارك سامي, with his photo)       &sheet=comments|share|signin   a sheet
 *   &mine=1                         my reaction (❤️) and my comment there      &pick=1    the reactions picker open
 *   &closed=1                       the card's time is over: read only          &empty=1   nobody wrote yet
 *   &err=link                       the link refusal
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

/* the reactions (owner 2026-12-01): Facebook's kind ones, and 🙏 (the owner's first ask). One per person a card */
const KINDS = [
  ['like', '👍', 'أعجبني'], ['love', '❤️', 'أحببته'], ['care', '🥰', 'أدعمه'], ['pray', '🙏', 'صلاة'],
  ['sad', '😢', 'أحزنني']
];
const K = Object.fromEntries(KINDS.map(([k, e, w]) => [k, { e, w }]));

const SHELL = await fetch('page-shell.json').then(r => r.json());
const scr = ['patron', 'church', 'diocese', 'both'].includes(q.get('s')) ? q.get('s') : 'patron';
const size = q.get('w') || (innerWidth <= 640 ? 'phone' : 'desktop');
const cap = SHELL.sizes[size][scr === 'both' ? 'diocese' : scr];

/* ---------- the live page, as captured ---------- */
for (const [k, v] of Object.entries(cap.htmlAttrs)) if (k !== 'style') html.setAttribute(k, v);
document.body.className = cap.bodyClass;
app.innerHTML = cap.app;
app.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || a.closest('.ot, .br-sheet')) return;
  const h = a.getAttribute('href');
  e.preventDefault();
  if (/s=church/.test(h)) go({ s: 'church' });
  else if (h === '?' || /from=signin/.test(h)) go({ s: scr === 'church' ? 'patron' : scr });
}, true);
function go(over) {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(over)) (v == null ? p.delete(k) : p.set(k, v));
  location.search = p.toString();
}

/* «both»: 9 June's card (Bishop Hilarion) is still shown on 14 June, under today's (the newest on top) */
if (scr === 'both') {
  const tmp = document.createElement('div');
  tmp.innerHTML = SHELL.sizes[size].bishop.app;
  const old = tmp.querySelector('.oc[data-key]');
  const t = old.querySelector('.oc__title');
  t.textContent = t.textContent.replace(/^النهارده /, '');
  t.id = 'oc-title-2'; old.setAttribute('aria-labelledby', 'oc-title-2');
  old.querySelector('.oc__kicker').insertAdjacentHTML('afterbegin', `<span class="ot-past">${si('clock')}خلصت من ٥ أيام</span>`);
  old.classList.add('ot-was');
  app.querySelector('.oc[data-key]').after(old);
}

/* ---------- the sample state, one per card ---------- */
const face = (a, b) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="25" r="11" fill="#fff" fill-opacity=".85"/><path d="M12 60c2-12 10-18 20-18s18 6 20 18" fill="#fff" fill-opacity=".85"/></svg>`);
const PHOTOS = [face('#7aa6d8', '#2d4f7c'), face('#e3a2b0', '#8c3d55'), face('#9fd3b5', '#2f6b4c'), face('#e7c27d', '#8a5a1c')];
const ME = { short: 'مارك سامي', photo: PHOTOS[0] };
const SAMPLE = [
  ['مارينا عادل', PHOTOS[1], 'كل سنة وكنيستنا طيبة 🙏 يا أبو سيفين اشفع فينا وفي كل بيت في سفاجا', 'من ٥ دقايق'],
  ['بيتر مجدي', null, 'ربنا يخلّي لنا كنيستنا وآباءنا، وكل سنة وانتو طيبين', 'من ٢٠ دقيقة'],
  ['كيرلس نبيل', PHOTOS[2], 'أول سنة أحضر التمجيد في الكنيسة بالليل… كان يوم حلو قوي', 'من ساعة'],
  ['مريم جرجس', null, 'صلّوا علشان امتحانات الترم ❤️', 'من ساعتين'],
  ['أبانوب فادي', PHOTOS[3], 'بشفاعة أبي سيفين ربنا يحافظ على شبابنا', 'من ٣ ساعات'],
  ['دميانة رأفت', null, 'التمجيد ده بفكّرني بأيام مدارس الأحد', 'الصبح'],
  ['جورج صبحي', PHOTOS[1], 'كل سنة وانتو طيبين يا جماعة', 'الصبح']
].map(([name, photo, text, time], i) => ({ id: 'c' + i, name, photo, text, time }));
const ST = new Map();
function stateOf(key, i) {
  if (ST.has(key)) return ST.get(key);
  const was = i > 0;
  const s = {
    counts: q.get('empty') ? { like: 2, love: 1 } : was ? { like: 61, love: 44, pray: 38, care: 9 } : { love: 96, like: 71, pray: 52, care: 18, sad: 3 },
    mine: !was && q.get('mine') === '1' ? 'love' : null,
    comments: q.get('empty') ? [] : (was ? SAMPLE.slice(2, 5).map(c => ({ ...c, id: c.id + 'w', time: '٩ يونيو' })) : SAMPLE.slice()),
    total: q.get('empty') ? 0 : was ? 9 : 18,
    closed: q.get('closed') === '1'
  };
  if (s.mine) { s.comments.unshift({ id: 'mine0', name: ME.short, photo: ME.photo, text: 'كل سنة وانتو طيبين، صلّوا لي', time: 'من دقيقتين', me: true }); s.total++; }
  ST.set(key, s);
  return s;
}
const S = {
  me: q.get('me') === '1' || q.get('mine') === '1',
  sheet: q.get('sheet') || '', sheetKey: null, ask: null, pick: q.get('pick') === '1' ? 0 : null,
  err: q.get('err') === 'link' ? 'link' : '', draft: q.get('err') === 'link' ? 'شوفوا الفيديو ده www.example.com' : ''
};
const cards = [...app.querySelectorAll('.oc[data-key]')];
cards.forEach((c, i) => stateOf(c.dataset.key, i));

/* ---------- pieces ---------- */
const total = s => Object.values(s.counts).reduce((a, b) => a + b, 0);
const top3 = s => Object.entries(s.counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
const avatar = c => c.photo ? `<img class="ot-c__face ot-c__face--img" src="${c.photo}" alt="">` : `<span class="ot-c__face" aria-hidden="true">${esc(c.name.charAt(0))}</span>`;
const countWord = n => (n === 1 ? 'تعليق واحد' : n === 2 ? 'تعليقين' : n <= 10 ? `${AR(n)} تعليقات` : `${AR(n)} تعليق`);
function summary(s, key) {
  const n = total(s);
  const icons = top3(s).map(k => `<span class="ot-sum__e">${K[k].e}</span>`).join('');
  const who = s.mine ? (n > 1 ? `انت و${AR(n - 1)} غيرك` : 'انت') : AR(n);
  return `<div class="ot__sum">${n ? `<button class="ot-sum" type="button" data-open="comments" data-key="${key}" aria-label="التفاعل: ${AR(n)}"><span class="ot-sum__icons">${icons}</span><span>${who}</span></button>` : '<span></span>'}
    ${s.total ? `<button class="ot-sum ot-sum--c" type="button" data-open="comments" data-key="${key}">${countWord(s.total)}</button>` : ''}</div>`;
}
function reactBtn(s, key, i) {
  const m = s.mine ? K[s.mine] : null;
  return `<div class="ot-likewrap">
    <button class="ot-act ot-act--like${m ? ' is-' + s.mine : ''}" type="button" data-like="${key}" aria-pressed="${!!m}" ${s.closed ? 'disabled' : ''}>
      ${m ? `<span class="ot-act__e" aria-hidden="true">${m.e}</span>` : `<span class="ot-act__e ot-act__e--off" aria-hidden="true">👍</span>`}<span>${m ? m.w : 'أعجبني'}</span></button>
    ${S.pick === i && !s.closed ? `<div class="ot-pick" role="menu" aria-label="اختار تفاعلك">${KINDS.map(([k, e, w]) => `<button class="ot-pick__b${s.mine === k ? ' is-on' : ''}" type="button" role="menuitem" data-kind="${k}" data-key="${key}" aria-label="${w}"><span class="ot-pick__e">${e}</span><span class="ot-pick__w">${w}</span></button>`).join('')}</div>` : ''}
  </div>`;
}
function comment(c, isNew) {
  return `<li class="ot-c${isNew ? ' is-new' : ''}" data-c="${c.id}">${avatar(c)}<div class="ot-c__main"><div class="ot-c__bubble">
      <b class="ot-c__name">${esc(c.name)}</b>${c.me ? '<span class="ot-c__me">انت</span>' : ''}
      <p class="ot-c__text">${esc(c.text)}</p></div>
    <p class="ot-c__under"><span class="ot-c__time">${esc(c.time)}</span>${c.me ? `<button class="ot-c__del" type="button" data-ask="${c.id}">امسح</button>` : ''}</p>
    ${S.ask === c.id ? `<div class="ot-c__ask"><span>تمسح تعليقك؟ هيختفي من عند الكل.</span><button class="btn btn--small" type="button" data-del="${c.id}">امسح</button><button class="btn btn--small br-glass" type="button" data-ask="">لأ</button></div>` : ''}
  </div></li>`;
}
function bar(card, i, fresh) {
  const key = card.dataset.key;
  const s = stateOf(key, i);
  const latest = s.comments.slice(0, 2);
  return `<div class="ot" data-key="${key}">
    ${summary(s, key)}
    <div class="ot__acts" role="group" aria-label="التفاعل مع المناسبة">
      ${reactBtn(s, key, i)}
      <button class="ot-act" type="button" data-open="comments" data-key="${key}" ${s.closed ? '' : 'data-focus="1"'}>${bi('heartchat')}<span>${s.closed ? 'التعليقات' : 'علّق'}</span></button>
      <button class="ot-act" type="button" data-open="share" data-key="${key}">${si('share')}<span>شارك</span></button>
    </div>
    ${latest.length ? `<ul class="ot-list">${latest.map(c => comment(c, fresh === c.id)).join('')}</ul>` : s.closed ? '' : '<p class="ot__empty">لسه محدش كتب. اكتب أول تعليق، كلمة معايدة أو طلبة صلاة.</p>'}
    ${s.total > latest.length ? `<button class="ot__all" type="button" data-open="comments" data-key="${key}">شوف التعليقات كلها</button>` : ''}
    ${s.closed ? '' : `<button class="ot-write" type="button" data-open="comments" data-key="${key}" data-focus="1">${S.me ? avatar({ name: ME.short, photo: ME.photo }) : ''}<span>اكتب تعليق…</span>${bi('pen')}</button>`}
    ${s.closed ? `<p class="ot__closed">${si('clock')}<span>المناسبة خلصت: التعليقات والتفاعل اتقفلوا، وتقدر تقراهم.</span></p>` : ''}
  </div>`;
}

/* ---------- the sheets (the page's own br-sheet) ---------- */
const cardOf = key => cards.find(c => c.dataset.key === key) || cards[0];
const title = key => cardOf(key).querySelector('.oc__title').textContent.replace(/^النهارده /, '');
const linkOf = key => { const [, id, y] = key.split(':'); return `https://stathanasiosyouthsafaga.social/daily-bread/?s=church&o=${id}&y=${y}`; };
function commentsSheet(key) {
  const s = stateOf(key);
  const compose = s.closed ? '' : S.me
    ? `<div class="ot-compose"><div class="ot-compose__row">${avatar({ name: ME.short, photo: ME.photo })}<textarea id="ot-text" rows="1" maxlength="${MAX}" placeholder="اكتب تعليقك… معايدة، أو طلبة صلاة" aria-label="تعليقك">${esc(S.draft)}</textarea>
        <button class="ot-send" type="button" data-send="${key}" aria-label="ابعت" ${S.draft.trim() ? '' : 'disabled'}>${si('arrow')}</button></div>
        ${S.err ? `<p class="ot-compose__err" role="alert">${S.err === 'link' ? 'مينفعش روابط في التعليق. اكتب كلامك بس.' : S.err === 'phone' ? 'مينفعش أرقام تليفونات في التعليق، علشان خصوصيتك.' : 'كتبت ٣ تعليقات على المناسبة دي خلاص.'}</p>` : ''}
        <p class="ot-compose__meta"><span>بيظهر للكل باسمك واسم والدك وصورة حسابك. الخدام بيمسحوا أي تعليق مش مناسب.</span><span>${AR(MAX - S.draft.length)}</span></p></div>`
    : `<div class="ot-compose ot-compose--out"><p>ادخل بحسابك علشان تكتب تعليق. القراية والتفاعل من غير حساب.</p>
        <button class="btn btn--primary" type="button" data-open="signin" data-key="${key}">${si('user')}ادخل بحسابك</button></div>`;
  const chips = Object.entries(s.counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="ot-chip${s.mine === k ? ' is-mine' : ''}" title="${K[k].w}"><span>${K[k].e}</span>${AR(n)}</span>`).join('');
  return `<div class="br-scrim" data-close></div><div class="br-sheet ot-sheet" role="dialog" aria-modal="true" aria-labelledby="ot-h" tabindex="-1"><div class="br-sheet__grip"></div>
    <header class="ot-sheet__head"><h2 id="ot-h">التعليقات · ${AR(s.total)}<small>${esc(title(key))}</small></h2><button class="oc-view__btn" type="button" data-close aria-label="اقفل">${si('close')}</button></header>
    <div class="ot-sheet__sum">${chips}</div>
    <ul class="ot-sheet__list">${s.comments.length ? s.comments.map(c => comment(c, S.fresh === c.id)).join('') + (s.total > s.comments.length ? '<li class="ot-sheet__more"><button class="btn btn--small br-glass" type="button" data-older>التعليقات الأقدم</button></li>' : '') : '<li class="ot__empty">لسه محدش كتب. اكتب أول تعليق.</li>'}</ul>
    ${compose}</div>`;
}
function shareSheet(key) {
  const img = cardOf(key).querySelector('.oc__pics img, .oc-seal img');
  return `<div class="br-scrim" data-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="شارك المناسبة" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>شارك المناسبة</h2><p>اللي هيفتح الرابط هيشوف الكارت ده بعينه في «كنيستنا».</p>
    <div class="ot-share">${img ? `<img src="${esc(img.getAttribute('src'))}" alt="">` : '<span></span>'}<div><b>${esc(title(key))}</b><small>${esc(cardOf(key).querySelector('.oc__date').textContent)}</small><code>${esc(linkOf(key))}</code></div></div>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-share="${key}">${si('share')}شارك</button><button class="btn" type="button" data-copy="${key}">${si('copy')}انسخ الرابط</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(title(key) + '\n' + linkOf(key))}" target="_blank" rel="noopener">${si('phone')}ابعته واتساب</a></div></div>`;
}
const signinSheet = () => `<div class="br-scrim" data-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="ادخل بحسابك" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>ادخل علشان تكتب تعليق</h2><p>بعد ما تدخل هترجع لنفس الكارت والتعليقات مفتوحة. بيظهر اسمك واسم والدك، وصورة حسابك لو حاطط صورة.</p>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-signin>${si('user')}ادخل بحسابك</button><button class="btn" type="button" data-signin>اعمل حساب في دقيقة</button></div>
    <p class="br-keep">مفيش حساب؟ عادي، تقدر تقرا التعليقات وتتفاعل من غير حساب.</p></div>`;

/* ---------- render ---------- */
const host = document.createElement('div');
host.id = 'ot-sheets';
app.append(host);
function render(fresh = null) {
  cards.forEach((card, i) => {
    const old = card.querySelector('.ot');
    const n = document.createElement('div');
    n.innerHTML = bar(card, i, fresh);
    if (old) old.replaceWith(n.firstElementChild); else card.append(n.firstElementChild);
  });
  const k = S.sheetKey || cards[0].dataset.key;
  host.innerHTML = S.sheet === 'comments' ? commentsSheet(k) : S.sheet === 'share' ? shareSheet(k) : S.sheet === 'signin' ? signinSheet() : '';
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
function setReaction(key, kind) {
  const s = stateOf(key);
  if (s.mine) s.counts[s.mine]--;
  s.mine = kind && kind !== s.mine ? kind : null;
  if (s.mine) s.counts[s.mine] = (s.counts[s.mine] || 0) + 1;
  S.pick = null;
  render();
  if (s.mine && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const b = document.querySelector(`.ot[data-key="${key}"] .ot-act--like`);
    b.classList.add('is-pop');
    const f = document.createElement('span');
    f.className = 'ot-burst'; f.textContent = K[s.mine].e;
    b.append(f); setTimeout(() => f.remove(), 1000);
  }
}

/* the like button: a tap = 👍 (or takes yours away); a long press (phone) or resting the mouse on it = the picker */
let hold = null, held = false;
const idxOf = key => cards.findIndex(c => c.dataset.key === key);
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-like]');
  if (!b || b.disabled) return;
  held = false;
  hold = setTimeout(() => { held = true; S.pick = idxOf(b.dataset.like); render(); }, 450);
});
document.addEventListener('pointerup', () => clearTimeout(hold));
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-like], .ot-pick')) e.preventDefault(); });
let hover = null;
document.addEventListener('mouseover', e => {
  const b = e.target.closest('[data-like]');
  if (!b || b.disabled || matchMedia('(hover: none)').matches) return;
  clearTimeout(hover);
  hover = setTimeout(() => { if (S.pick !== idxOf(b.dataset.like)) { S.pick = idxOf(b.dataset.like); render(); } }, 550);
});
document.addEventListener('mouseout', e => { if (e.target.closest('[data-like]') && !e.relatedTarget?.closest?.('.ot-likewrap')) clearTimeout(hover); });

document.addEventListener('click', e => {
  const t = e.target;
  const kb = t.closest('[data-kind]');
  if (kb) { setReaction(kb.dataset.key, kb.dataset.kind); return; }
  const lb = t.closest('[data-like]');
  if (lb && !lb.disabled) {
    if (held) { held = false; return; }
    const s = stateOf(lb.dataset.like);
    setReaction(lb.dataset.like, s.mine ? null : 'like');
    return;
  }
  if (S.pick !== null && !t.closest('.ot-pick')) { S.pick = null; render(); }
  const o = t.closest('[data-open]');
  if (o) { S.sheet = o.dataset.open; S.sheetKey = o.dataset.key || S.sheetKey; S.focus = !!o.dataset.focus; render(); return; }
  if (t.closest('[data-close]')) { S.sheet = ''; render(); return; }
  if (t.closest('[data-signin]')) { S.me = true; S.sheet = 'comments'; S.focus = true; render(); toast('أهلًا يا مارك، اكتب تعليقك'); return; }
  const a = t.closest('[data-ask]');
  if (a) { S.ask = a.dataset.ask || null; render(); return; }
  const d = t.closest('[data-del]');
  if (d) { for (const s of ST.values()) { const before = s.comments.length; s.comments = s.comments.filter(c => c.id !== d.dataset.del); if (s.comments.length < before) s.total--; } S.ask = null; render(); toast('اتمسح تعليقك'); return; }
  const sd = t.closest('[data-send]');
  if (sd) { send(sd.dataset.send); return; }
  if (t.closest('[data-older]')) { toast('(المعاينة) هنا بيتحمّل الأقدم، ٢٠ في المرة'); return; }
  const cp = t.closest('[data-copy]');
  if (cp) { navigator.clipboard?.writeText(linkOf(cp.dataset.copy)).catch(() => {}); toast('اتنسخ الرابط'); return; }
  const sh = t.closest('[data-share]');
  if (sh) {
    const url = linkOf(sh.dataset.share);
    if (navigator.share) navigator.share({ title: title(sh.dataset.share), url }).catch(() => {});
    else { navigator.clipboard?.writeText(url).catch(() => {}); toast('اتنسخ الرابط: ابعته لأي حد'); }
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
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.pick !== null) S.pick = null; else S.sheet = ''; render(); } });

/* the server's rules, as the build will answer them (here in the page only) */
function send(key) {
  const s = stateOf(key);
  const text = S.draft.replace(/\r\n?/g, '\n').trim();
  if (!text) return;
  if (/https?:\/\/|www\.|\.(com|net|org|me|ly)\b/i.test(text)) S.err = 'link';
  else if (/(?:\d[\s-]?){8,}|[٠-٩]{8,}/.test(text)) S.err = 'phone';
  else if (s.comments.filter(c => c.me).length >= 3) S.err = 'max';
  if (S.err) { render(); return; }
  const c = { id: 'n' + Date.now(), name: ME.short, photo: ME.photo, text, time: 'دلوقتي', me: true };
  s.comments.unshift(c); s.total++; S.draft = ''; S.fresh = c.id;
  render(c.id);
  toast('اتبعت تعليقك');
}

render();
