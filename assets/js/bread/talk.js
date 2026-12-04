/*
 * «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا» on the member page (docs/daily-bread/saints/P5b-PLAN.md, rev. 2,
 * the approved preview docs/daily-bread/saints/p5b/: member.js → this file, p5b.css → bread.css «P5b — TALK»).
 *
 *   the bar at the foot of each card shown today: the counts line (the three most given reactions, the comments),
 *   «أعجبني · علّق · شارك» (a tap = 👍 or takes yours back; a long press / the mouse resting = the five), the latest
 *   two comments, «شوف التعليقات كلها», «اكتب تعليق…»; the comments sheet; the share sheet; the sign-in sheet.
 *   A card that stays after its day carries «خلصت من …» (pastPill), under today's (the newest on top).
 *
 * Off (BREAD_TALK ≠ 1, the Worker says `disabled`): nothing at all, the cards stay as P5 drew them.
 * The photos come from the Worker as blobs (the page's CSP keeps img-src as it is).
 */
import { iconSvg } from '../icons.js';
import { bi } from './icons.js';
import { api, post, session } from './api.js';
import { RETURN_KEY } from '../account/link.js';
import { AR } from './model.js';

const si = n => iconSvg(n);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const KINDS = [['like', '👍', 'أعجبني'], ['love', '❤️', 'أحببته'], ['care', '🥰', 'أدعمه'], ['pray', '🙏', 'صلاة'], ['sad', '😢', 'أحزنني']];
const K = Object.fromEntries(KINDS.map(([k, e, w]) => [k, { e, w }]));
const MAX = 300;
const ROOT = new URL('../../../', import.meta.url);

const T = {
  on: false, today: '', cards: new Map(), mine: {}, signedIn: false, seed: '', app: null, rerender: null,
  sheet: null, sheetKey: '', list: null, draft: '', err: '', pick: null, ask: null, fresh: '', faces: new Map(), host: null
};

/* ---------- talking to the Worker ---------- */
async function getJson(path) {
  try {
    const r = await fetch(api() + path, { credentials: 'omit', cache: 'no-cache' });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { status: r.status, body: body || {} };
  }
  catch { return { status: 0, body: { code: 'network' } }; }
}
const tok = () => { const s = session(); return s ? s.token : ''; };

/* the photo of a comment's author: fetched once, shown as a blob (img-src 'self' data: blob:) */
function face(id, v) {
  const k = id + ':' + v;
  if (!T.faces.has(k)) {
    T.faces.set(k, '');
    fetch(api() + '/v1/bread/talk/face/' + id + '?v=' + v, { credentials: 'omit' }).then(r => (r.ok ? r.blob() : null)).then(b => {
      if (!b || !/^image\//.test(b.type)) return;
      const url = URL.createObjectURL(b);
      T.faces.set(k, url);
      document.querySelectorAll(`[data-face="${k}"]`).forEach(n => { n.outerHTML = `<img class="ot-c__face ot-c__face--img" src="${url}" alt="">`; });
    }).catch(() => {});
  }
  return T.faces.get(k);
}

/* ---------- start: the feed, then my reactions and comments ---------- */
export async function talkStart({ seed, app, rerender, today }) {
  T.seed = seed; T.app = app; T.rerender = rerender; T.today = today;
  const r = await getJson('/v1/bread/talk/feed');
  if (r.status !== 200 || !Array.isArray(r.body.cards)) { T.on = false; return false; }
  T.on = true;
  T.today = r.body.today || today;
  T.cards = new Map(r.body.cards.map(c => [c.key, c]));
  const m = await post('/v1/bread/talk/mine', { seed }, { token: tok() });
  if (m.ok) { T.mine = m.body.mine || {}; T.signedIn = !!m.body.signedIn; }
  return true;
}
export const talkOn = () => T.on;
/* the cards shown today that are not today's (the newest first): [{ occasion, day }] */
export const talkPast = () => (T.on ? [...T.cards.values()].filter(c => c.past).map(c => ({ occasion: c.occasion, day: c.day, key: c.key })) : []);
export const talkShown = key => T.on && T.cards.has(key);

/* «خلصت امبارح» / «خلصت من ٥ أيام» in the card's kicker */
export function pastPill(html, day, today) {
  const n = Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
  const t = n <= 1 ? 'خلصت امبارح' : n === 2 ? 'خلصت من يومين' : n < 11 ? `خلصت من ${AR(n)} أيام` : `خلصت من ${AR(n)} يوم`;
  return html.replace('<p class="oc__kicker">', `<p class="oc__kicker"><span class="ot-past">${si('clock')}${t}</span>`).replace(/^(\s*<section class="oc )/, '$1ot-was ');
}

/* ---------- pieces ---------- */
const total = c => Object.values(c.counts).reduce((a, b) => a + b, 0);
const top3 = c => Object.entries(c.counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
const mineOf = key => T.mine[key] || { kind: null, comments: [] };
const countWord = n => (n === 1 ? 'تعليق واحد' : n === 2 ? 'تعليقين' : n <= 10 ? `${AR(n)} تعليقات` : `${AR(n)} تعليق`);
function ago(ms) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return 'دلوقتي';
  if (m < 60) return m === 1 ? 'من دقيقة' : m === 2 ? 'من دقيقتين' : m < 11 ? `من ${AR(m)} دقايق` : `من ${AR(m)} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : h < 11 ? `من ${AR(h)} ساعات` : `من ${AR(h)} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? 'امبارح' : d === 2 ? 'من يومين' : d < 11 ? `من ${AR(d)} أيام` : `من ${AR(d)} يوم`;
}
function avatar(c) {
  if (c.face != null) {
    const k = c.id + ':' + c.face;
    const url = face(c.id, c.face);
    if (url) return `<img class="ot-c__face ot-c__face--img" src="${url}" alt="">`;
    return `<span class="ot-c__face" aria-hidden="true" data-face="${k}">${esc(String(c.name || '؟').charAt(0))}</span>`;
  }
  return `<span class="ot-c__face" aria-hidden="true">${esc(String(c.name || '؟').charAt(0))}</span>`;
}
const myFace = () => { const s = session(); const n = (s && s.firstName) || ''; return n ? `<span class="ot-c__face" aria-hidden="true">${esc(n.charAt(0))}</span>` : ''; };

function summary(c) {
  const n = total(c);
  const k = mineOf(c.key).kind;
  const who = k ? (n > 1 ? `انت و${AR(n - 1)} غيرك` : 'انت') : AR(n);
  return `<div class="ot__sum">${n ? `<button class="ot-sum" type="button" data-ot-open="comments" data-key="${c.key}" aria-label="التفاعل: ${AR(n)}"><span class="ot-sum__icons">${top3(c).map(x => `<span class="ot-sum__e">${K[x].e}</span>`).join('')}</span><span>${who}</span></button>` : '<span></span>'}
    ${c.comments ? `<button class="ot-sum ot-sum--c" type="button" data-ot-open="comments" data-key="${c.key}">${countWord(c.comments)}</button>` : ''}</div>`;
}
function likeBtn(c, closed) {
  const k = mineOf(c.key).kind;
  const m = k ? K[k] : null;
  return `<div class="ot-likewrap">
    <button class="ot-act ot-act--like${m ? ' is-' + k : ''}" type="button" data-ot-like="${c.key}" aria-pressed="${!!m}" aria-haspopup="menu" ${closed ? 'disabled' : ''}>
      <span class="ot-act__e${m ? '' : ' ot-act__e--off'}" aria-hidden="true">${m ? m.e : '👍'}</span><span>${m ? m.w : 'أعجبني'}</span></button>
    ${T.pick === c.key && !closed ? pickerHtml(c.key) : ''}
  </div>`;
}
function comment(c, key) {
  const mine = mineOf(key).comments.includes(c.id);
  return `<li class="ot-c${T.fresh === c.id ? ' is-new' : ''}" data-c="${c.id}">${avatar(c)}<div class="ot-c__main"><div class="ot-c__bubble">
      <b class="ot-c__name">${esc(c.name)}</b>${mine ? '<span class="ot-c__me">انت</span>' : ''}
      <p class="ot-c__text">${esc(c.text)}</p></div>
    <p class="ot-c__under"><span class="ot-c__time">${esc(ago(c.at))}</span>${mine ? `<button class="ot-c__del" type="button" data-ot-ask="${c.id}">امسح</button>` : ''}</p>
    ${T.ask === c.id ? `<div class="ot-c__ask"><span>تمسح تعليقك؟ هيختفي من عند الكل.</span><button class="btn btn--small" type="button" data-ot-del="${c.id}" data-key="${key}">امسح</button><button class="btn btn--small br-glass" type="button" data-ot-ask="">لأ</button></div>` : ''}
  </div></li>`;
}
function bar(c, { closed = false } = {}) {
  const latest = (c.latest || []).slice(0, 2);
  return `<div class="ot" data-key="${c.key}">
    ${summary(c)}
    <div class="ot__acts" role="group" aria-label="التفاعل مع المناسبة">
      ${likeBtn(c, closed)}
      <button class="ot-act" type="button" data-ot-open="comments" data-key="${c.key}" ${closed ? '' : 'data-focus="1"'}>${bi('heartchat')}<span>${closed ? 'التعليقات' : 'علّق'}</span></button>
      <button class="ot-act" type="button" data-ot-open="share" data-key="${c.key}">${si('share')}<span>شارك</span></button>
    </div>
    ${latest.length ? `<ul class="ot-list">${latest.map(x => comment(x, c.key)).join('')}</ul>` : closed ? '' : '<p class="ot__empty">لسه محدش كتب. اكتب أول تعليق، كلمة معايدة أو طلبة صلاة.</p>'}
    ${c.comments > latest.length ? `<button class="ot__all" type="button" data-ot-open="comments" data-key="${c.key}">شوف التعليقات كلها</button>` : ''}
    ${closed || c.locked ? '' : `<button class="ot-write" type="button" data-ot-open="comments" data-key="${c.key}" data-focus="1">${T.signedIn ? myFace() : ''}<span>اكتب تعليق…</span>${bi('pen')}</button>`}
    ${closed ? `<p class="ot__closed">${si('clock')}<span>المناسبة خلصت: التعليقات والتفاعل اتقفلوا، وتقدر تقراهم.</span></p>` : c.locked ? `<p class="ot__closed">${si('lock')}<span>التعليقات على المناسبة دي اتقفلت.</span></p>` : ''}
  </div>`;
}

/* ---------- mounting: after every page render, and in a sheet opened from a shared link ---------- */
export function talkMount(root) {
  if (!T.on) return;
  root.querySelectorAll('.oc[data-key]').forEach(card => {
    const c = T.cards.get(card.dataset.key);
    if (!c) return;
    const old = card.querySelector(':scope > .ot');
    const n = document.createElement('div');
    n.innerHTML = bar(c);
    if (old) old.replaceWith(n.firstElementChild); else card.append(n.firstElementChild);
  });
  bind();
}
/* a card opened from a link after its time: read only (its counts and comments, if any) */
export async function talkMountClosed(root, key) {
  if (!T.on || T.cards.has(key)) { talkMount(root); return; }
  const r = await getJson('/v1/bread/talk/' + encodeURIComponent(key) + '/comments');
  if (r.status !== 200) return;
  const c = { key, counts: r.body.counts, comments: r.body.total, latest: r.body.comments, locked: true };
  if (!total(c) && !c.comments) return;
  T.closed = T.closed || new Map();
  T.closed.set(key, { ...c, list: r.body });
  const card = root.querySelector(`.oc[data-key="${key}"]`);
  if (card && !card.querySelector('.ot')) card.insertAdjacentHTML('beforeend', bar(c, { closed: true }));
  bind();
}
function redrawBars(key) {
  document.querySelectorAll(`.oc[data-key="${key}"]`).forEach(card => {
    const c = T.cards.get(key);
    const old = card.querySelector(':scope > .ot');
    if (!c || !old) return;
    const n = document.createElement('div');
    n.innerHTML = bar(c);
    old.replaceWith(n.firstElementChild);
  });
}

/* ---------- reacting ---------- */
async function react(key, kind) {
  const c = T.cards.get(key);
  if (!c) return;
  const was = mineOf(key).kind;
  const next = kind && kind !== was ? kind : null;
  const before = { ...c.counts };
  if (was) c.counts[was] = Math.max(0, c.counts[was] - 1);
  if (next) c.counts[next] = (c.counts[next] || 0) + 1;
  T.mine[key] = { ...mineOf(key), kind: next };
  T.pick = null;
  redrawBars(key);
  if (T.sheet === 'comments' && T.sheetKey === key) drawSheet();
  if (next && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll(`.ot[data-key="${key}"] .ot-act--like`).forEach(b => {
      b.classList.add('is-pop');
      const f = document.createElement('span');
      f.className = 'ot-burst'; f.textContent = K[next].e;
      b.append(f); setTimeout(() => f.remove(), 1000);
    });
  }
  const r = await post('/v1/bread/talk/react', { key, seed: T.seed, kind: next }, { token: tok() });
  if (r.ok) {
    const same = r.body.mine === next && JSON.stringify(r.body.counts) === JSON.stringify(c.counts);
    c.counts = r.body.counts; T.mine[key] = { ...mineOf(key), kind: r.body.mine };
    if (!same) redrawBars(key);
  }
  else {
    c.counts = before; T.mine[key] = { ...mineOf(key), kind: was };
    toast(r.body.code === 'session' ? 'ادخل بحسابك علشان تتفاعل.' : (r.body.message || 'النت فاصل؟ جرّب تاني.'));
    redrawBars(key);
  }
}

/* ---------- the sheets (the page's own br-sheet) ---------- */
function host() {
  if (!T.host || !T.host.isConnected) { T.host = document.createElement('div'); T.host.id = 'ot-sheets'; document.body.append(T.host); }
  return T.host;
}
const cardEl = key => document.querySelector(`.oc[data-key="${key}"]`);
const titleOf = key => { const t = cardEl(key)?.querySelector('.oc__title'); return t ? t.textContent.replace(/^النهارده /, '').trim() : 'مناسبات كنيستنا'; };
const linkOf = key => { const [, id, y] = key.split(':'); return new URL(`daily-bread/?s=church&o=${id}&y=${y}`, ROOT).href; };

async function openSheet(type, key, focus = false) {
  T.sheet = type; T.sheetKey = key; T.focus = focus; T.err = '';
  if (type === 'comments') {
    const closed = T.closed && T.closed.get(key);
    T.list = closed ? { key, comments: closed.list.comments, more: closed.list.more, loading: false } : { key, comments: (T.cards.get(key) || {}).latest || [], more: false, loading: true };
    drawSheet();
    if (!closed) {
      const r = await getJson('/v1/bread/talk/' + encodeURIComponent(key) + '/comments');
      if (T.sheetKey !== key) return;
      if (r.status === 200) T.list = { key, comments: r.body.comments, more: r.body.more, loading: false };
      else T.list.loading = false;
    }
  }
  drawSheet();
}
let closeTimer = null;
function closeSheet() {
  T.sheet = null; T.ask = null;
  document.documentElement.classList.remove('ot-open');
  if (!T.host) return;
  const scrim = T.host.querySelector('.br-scrim'), sheet = T.host.querySelector('.br-sheet');
  if (!sheet || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    T.host.innerHTML = ''; delete T.host.dataset.sheet; return;
  }
  scrim?.classList.add('is-closing');
  sheet.classList.add('is-closing');
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    if (!T.sheet && T.host) { T.host.innerHTML = ''; delete T.host.dataset.sheet; }
  }, 230);
}
function commentsSheet(key) {
  const c = T.cards.get(key) || (T.closed && T.closed.get(key)) || { key, counts: {}, comments: 0 };
  const closed = !T.cards.has(key);
  const s = session();
  const compose = closed ? '' : c.locked ? `<div class="ot-compose ot-compose--out"><p>التعليقات على المناسبة دي اتقفلت.</p></div>` : s
    ? `<div class="ot-compose"><div class="ot-compose__row">${myFace()}<textarea id="ot-text" rows="1" maxlength="${MAX}" placeholder="اكتب تعليقك… معايدة، أو طلبة صلاة" aria-label="تعليقك">${esc(T.draft)}</textarea>
        <button class="ot-send" type="button" data-ot-send="${key}" aria-label="ابعت" ${T.draft.trim() ? '' : 'disabled'}>${si('arrow')}</button></div>
        ${T.err ? `<p class="ot-compose__err" role="alert">${esc(T.err)}</p>` : ''}
        <p class="ot-compose__meta"><span>بيظهر للكل باسمك واسم والدك وصورة حسابك. الخدام بيمسحوا أي تعليق مش مناسب.</span><span>${AR(MAX - T.draft.length)}</span></p></div>`
    : `<div class="ot-compose ot-compose--out"><p>ادخل بحسابك علشان تكتب تعليق. القراية والتفاعل من غير حساب.</p>
        <button class="btn btn--primary" type="button" data-ot-open="signin" data-key="${key}">${si('user')}ادخل بحسابك</button></div>`;
  const chips = Object.entries(c.counts || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="ot-chip${mineOf(key).kind === k ? ' is-mine' : ''}" title="${K[k].w}"><span>${K[k].e}</span>${AR(n)}</span>`).join('');
  const L = T.list && T.list.key === key ? T.list : { comments: [], more: false, loading: true };
  const items = L.comments.length ? L.comments.map(x => comment(x, key)).join('') + (L.more ? '<li class="ot-sheet__more"><button class="btn btn--small br-glass" type="button" data-ot-older>التعليقات الأقدم</button></li>' : '')
    : `<li class="ot__empty">${L.loading ? 'لحظة…' : closed ? 'مفيش تعليقات.' : 'لسه محدش كتب. اكتب أول تعليق.'}</li>`;
  return `<div class="br-scrim" data-ot-close></div><div class="br-sheet ot-sheet" role="dialog" aria-modal="true" aria-labelledby="ot-h" tabindex="-1"><div class="br-sheet__grip"></div>
    <header class="ot-sheet__head"><h2 id="ot-h">التعليقات · ${AR(c.comments || 0)}<small>${esc(titleOf(key))}</small></h2><button class="oc-view__btn" type="button" data-ot-close aria-label="اقفل">${si('close')}</button></header>
    <div class="ot-sheet__sum">${chips}</div>
    <ul class="ot-sheet__list">${items}</ul>
    ${compose}</div>`;
}
function shareSheet(key) {
  const img = cardEl(key)?.querySelector('.oc__pics img, .oc-seal img');
  const date = cardEl(key)?.querySelector('.oc__date');
  return `<div class="br-scrim" data-ot-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="شارك المناسبة" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>شارك المناسبة</h2><p>اللي هيفتح الرابط هيشوف الكارت ده بعينه في «كنيستنا».</p>
    <div class="ot-share">${img ? `<img src="${esc(img.getAttribute('src'))}" alt="">` : '<span></span>'}<div><b>${esc(titleOf(key))}</b><small>${esc(date ? date.textContent : '')}</small><code>${esc(linkOf(key))}</code></div></div>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-ot-share="${key}">${si('share')}شارك</button><button class="btn" type="button" data-ot-copy="${key}">${si('copy')}انسخ الرابط</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(titleOf(key) + '\n' + linkOf(key))}" target="_blank" rel="noopener">${si('phone')}ابعته واتساب</a></div></div>`;
}
const signinSheet = () => `<div class="br-scrim" data-ot-close></div><div class="br-sheet" role="dialog" aria-modal="true" aria-label="ادخل بحسابك" tabindex="-1"><div class="br-sheet__grip"></div>
    <h2>ادخل علشان تكتب تعليق</h2><p>بعد ما تدخل هترجع لنفس الكارت والتعليقات مفتوحة. بيظهر اسمك واسم والدك، وصورة حسابك لو حاطط صورة.</p>
    <div class="br-sheet__acts"><button class="btn btn--primary" type="button" data-ot-signin>${si('user')}ادخل بحسابك</button><button class="btn" type="button" data-ot-signin>اعمل حساب في دقيقة</button></div>
    <p class="br-keep">مفيش حساب؟ عادي، تقدر تقرا التعليقات وتتفاعل من غير حساب.</p></div>`;

function drawSheet() {
  const h = host();
  clearTimeout(closeTimer);
  if (!T.sheet) { h.innerHTML = ''; delete h.dataset.sheet; return; }
  const keepScroll = h.querySelector('.ot-sheet__list')?.scrollTop || 0;
  const markup = T.sheet === 'comments' ? commentsSheet(T.sheetKey) : T.sheet === 'share' ? shareSheet(T.sheetKey) : signinSheet();
  const existing = h.querySelector('.br-sheet:not(.is-closing)');
  if (existing && h.dataset.sheet === T.sheet) {
    const tmp = document.createElement('div');
    tmp.innerHTML = markup;
    const next = tmp.querySelector('.br-sheet');
    if (next) existing.innerHTML = next.innerHTML;
  } else {
    h.innerHTML = markup;
    h.dataset.sheet = T.sheet;
  }
  document.documentElement.classList.add('ot-open');
  const list = h.querySelector('.ot-sheet__list'); if (list) list.scrollTop = keepScroll;
  const ta = h.querySelector('#ot-text');
  if (ta) { autosize(ta); if (T.focus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); T.focus = false; } }
  else if (!existing) h.querySelector('.br-sheet')?.focus();
}
const autosize = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight + 2) + 'px'; };
function toast(t) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = t; el.classList.add('is-on');
  clearTimeout(toast.k); toast.k = setTimeout(() => el.classList.remove('is-on'), 2400);
}

async function send(key) {
  const text = T.draft.trim();
  if (!text || T.sending) return;
  T.sending = true;
  const r = await post('/v1/bread/talk/comment', { key, text }, { token: tok() });
  T.sending = false;
  if (!r.ok) { T.err = r.status === 0 ? 'النت فاصل؟ جرّب تاني.' : r.body.message || 'التعليق مااتبعتش. جرّب تاني.'; drawSheet(); return; }
  const c = T.cards.get(key);
  const x = r.body.comment;
  T.mine[key] = { ...mineOf(key), comments: [...mineOf(key).comments, x.id] };
  T.signedIn = true;
  if (c) { c.comments = r.body.total; c.latest = [x, ...(c.latest || [])].slice(0, 2); }
  if (T.list && T.list.key === key) T.list.comments = [x, ...T.list.comments];
  T.draft = ''; T.err = ''; T.fresh = x.id;
  drawSheet(); redrawBars(key);
  toast('اتبعت تعليقك');
}
async function remove(id, key) {
  const r = await post('/v1/bread/talk/comment/delete', { id }, { token: tok() });
  T.ask = null;
  if (!r.ok) { toast(r.body.message || 'مااتمسحش. جرّب تاني.'); drawSheet(); redrawBars(key); return; }
  const c = T.cards.get(key);
  if (c) { c.comments = r.body.total; c.latest = (c.latest || []).filter(x => x.id !== id); }
  if (T.list && T.list.key === key) T.list.comments = T.list.comments.filter(x => x.id !== id);
  T.mine[key] = { ...mineOf(key), comments: mineOf(key).comments.filter(x => x !== id) };
  if (c && c.latest.length < 2 && c.comments > c.latest.length) {
    const g = await getJson('/v1/bread/talk/' + encodeURIComponent(key) + '/comments');
    if (g.status === 200) c.latest = g.body.comments.slice(0, 2);
  }
  drawSheet(); redrawBars(key);
  toast('اتمسح تعليقك');
}
async function older() {
  const L = T.list;
  if (!L || !L.comments.length) return;
  const before = L.comments[L.comments.length - 1].at;
  const r = await getJson('/v1/bread/talk/' + encodeURIComponent(L.key) + '/comments?before=' + before);
  if (r.status === 200 && T.list === L) { L.comments = [...L.comments, ...r.body.comments]; L.more = r.body.more; drawSheet(); }
}
function signIn(key) {
  try { sessionStorage.setItem(RETURN_KEY, location.pathname + '?from=signin&talk=' + encodeURIComponent(key)); } catch { /* the page still works */ }
  location.href = new URL('account/', ROOT).href;
}
/* back from signing in: the comments sheet of that card, the field ready */
export function talkResume(key) {
  if (key && T.cards.has(key)) openSheet('comments', key, true);
}

/* ---------- events (once) ---------- */
let bound = false;
let hold = null, held = false, openHover = null, closeHover = null;
function pickerHtml(key) {
  const k = mineOf(key).kind;
  return `<div class="ot-pick" role="menu" aria-label="اختار تفاعلك">${KINDS.map(([x, e, w]) => `<button class="ot-pick__b${k === x ? ' is-on' : ''}" type="button" role="menuitem" data-ot-kind="${x}" data-key="${key}" aria-label="${w}"><span class="ot-pick__e">${e}</span><span class="ot-pick__w">${w}</span></button>`).join('')}</div>`;
}
function openPick(key, kb = false) {
  clearTimeout(openHover); clearTimeout(closeHover);
  if (T.pick && T.pick !== key) closePick(T.pick, true);
  T.pick = key;
  document.querySelectorAll(`.ot[data-key="${key}"] .ot-likewrap`).forEach(w => {
    let p = w.querySelector('.ot-pick');
    if (!p) { w.insertAdjacentHTML('beforeend', pickerHtml(key)); p = w.querySelector('.ot-pick'); }
    else p.classList.remove('is-out');
  });
  if (kb) document.querySelector(`.ot[data-key="${key}"] .ot-pick__b`)?.focus({ preventScroll: true });
}
function closePick(key, instant = false) {
  clearTimeout(openHover); clearTimeout(closeHover);
  if (T.pick === key) T.pick = null;
  document.querySelectorAll(`.ot[data-key="${key}"] .ot-pick`).forEach(p => {
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { p.remove(); return; }
    p.classList.add('is-out');
    setTimeout(() => { if (p.classList.contains('is-out')) p.remove(); }, 160);
  });
}
function bind() {
  if (bound) return;
  bound = true;
  // the keyboard's way in moves the focus into the five; a long press or the mouse leaves it where it is
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-ot-like]');
    if (!b || b.disabled) return;
    held = false;
    clearTimeout(hold);
    hold = setTimeout(() => { held = true; openPick(b.dataset.otLike); }, 450);
  });
  document.addEventListener('pointerup', () => clearTimeout(hold));
  document.addEventListener('pointercancel', () => clearTimeout(hold));
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-ot-like], .ot-pick')) e.preventDefault(); });
  document.addEventListener('mouseover', e => {
    if (matchMedia('(hover: none)').matches) return;
    const w = e.target.closest('.ot-likewrap');
    if (w) clearTimeout(closeHover);
    const b = e.target.closest('[data-ot-like]');
    if (!b || b.disabled) return;
    clearTimeout(openHover);
    openHover = setTimeout(() => { if (T.pick !== b.dataset.otLike) openPick(b.dataset.otLike); }, 380);
  });
  document.addEventListener('mouseout', e => {
    const w = e.target.closest('.ot-likewrap');
    if (!w || (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.ot-likewrap'))) return;
    clearTimeout(openHover);
    if (T.pick) {
      const k = T.pick;
      clearTimeout(closeHover);
      closeHover = setTimeout(() => { if (T.pick === k) closePick(k); }, 320);
    }
  });
  document.addEventListener('click', e => {
    const t = e.target;
    const kb = t.closest('[data-ot-kind]');
    if (kb) { react(kb.dataset.key, kb.dataset.otKind); return; }
    const lb = t.closest('[data-ot-like]');
    if (lb) {
      if (lb.disabled) return;
      if (held) { held = false; return; }
      react(lb.dataset.otLike, mineOf(lb.dataset.otLike).kind ? null : 'like');
      return;
    }
    if (T.pick && !t.closest('.ot-pick')) closePick(T.pick);
    const o = t.closest('[data-ot-open]');
    if (o) { e.preventDefault(); openSheet(o.dataset.otOpen, o.dataset.key, !!o.dataset.focus); return; }
    if (t.closest('[data-ot-close]')) { closeSheet(); return; }
    if (t.closest('[data-ot-signin]')) { signIn(T.sheetKey); return; }
    const a = t.closest('[data-ot-ask]');
    if (a) { T.ask = a.dataset.otAsk || null; drawSheet(); if (T.sheet !== 'comments') redrawBars(a.closest('.ot')?.dataset.key || ''); else redrawBars(T.sheetKey); return; }
    const d = t.closest('[data-ot-del]');
    if (d) { remove(d.dataset.otDel, d.dataset.key); return; }
    const sd = t.closest('[data-ot-send]');
    if (sd) { send(sd.dataset.otSend); return; }
    if (t.closest('[data-ot-older]')) { older(); return; }
    const cp = t.closest('[data-ot-copy]');
    if (cp) { navigator.clipboard?.writeText(linkOf(cp.dataset.otCopy)).then(() => toast('اتنسخ الرابط'), () => toast(linkOf(cp.dataset.otCopy))); return; }
    const sh = t.closest('[data-ot-share]');
    if (sh) {
      const url = linkOf(sh.dataset.otShare);
      if (navigator.share) navigator.share({ title: titleOf(sh.dataset.otShare), url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => toast('اتنسخ الرابط: ابعته لأي حد'), () => toast(url));
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'ot-text') return;
    T.draft = e.target.value; T.err = '';
    autosize(e.target);
    const b = host().querySelector('[data-ot-send]'); if (b) b.disabled = !T.draft.trim();
    const n = host().querySelector('.ot-compose__meta span:last-child'); if (n) n.textContent = AR(MAX - T.draft.length);
    host().querySelector('.ot-compose__err')?.remove();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (T.pick || T.sheet)) {
      e.stopPropagation();
      if (T.pick) closePick(T.pick); else closeSheet();
      return;
    }
    const lb = e.target.closest && e.target.closest('[data-ot-like]');
    if (lb && e.key === 'ArrowUp') { e.preventDefault(); openPick(lb.dataset.otLike, true); }
    if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'ot-text' && matchMedia('(hover: hover)').matches) { e.preventDefault(); send(T.sheetKey); }
  }, true);
}
