/**
 * «نقاطي» — the participant portal and rewards store (points/index.html)
 *
 * One stable page, no per-participant URLs, for the signed-in account (§18). The
 * dashboard: name, balance and ledger (wallet on), competition history (+ «شوف
 * إجاباتك»), the store and the requests (shop on). shopRedeem carries a requestKey
 * made once per confirmed request and reused on every retry of it.
 * v2 (§18.3, §18.4): the store's schedule (open / scheduled / closed),
 * «إلغاء الطلب» (shopCancel), the season bar and the past seasons.
 * Contract: docs/COMPETITIONS.md §5.1, §7.4, §8, §9, §18.
 */

import { h } from '../dom.js';
import { createView } from './view.js';
import { sanitizeResult, resultSummary, countPoints, eligibility } from './flow.js';
import {
  sanitizeMe, formatAmount, dateText, historyLines, groupShop, itemAvailability, redeemPreview,
  sanitizeRedeem, redeemError, KEEP_KEY, KIND_LABELS, REDEMPTION_LABELS, HISTORY_LABELS,
  storeWords, seasonDates, seasonProgress, pastSeasonLine, cancelPreview, cancelError, applyCancel, withoutCancel, storeClosed
} from './portal-model.js';
import { zonedNow, stamp } from '../schedule.js';
import { arabicDigits } from '../words.js';
import { soundToggle, uiSounds, cue } from '../ui-sound.js';
import { accountBadge } from '../account/link.js';
import { mountNav, homeLink } from '../nav.js';
import { createWorkerApi, goSignIn, accountSession, dropAccountSession } from './accounts.js';

const ROOT = new URL('../../../', import.meta.url);
const main = document.getElementById('comp-main');
const live = document.getElementById('comp-live');

const view = createView({ main, live, timer: null, net: null, rootUrl: ROOT, mediaUrl: src => new URL(src, ROOT).href });
const { icon, picture, btn, heading, errorBox, reviewList, homeHref } = view.parts;

const api = createWorkerApi();

const S = {
  screen: 'loading',
  error: '',
  busy: false,
  me: null,
  review: null,
  reviewTitle: '',
  notice: '',
  ordering: null,       // the item in the confirm sheet
  orderError: '',
  cancelling: null,     // the request in the cancel sheet
  cancelError: '',
  alert: '',            // a warning on the dashboard (the store just closed…)
  pendingKeys: new Map(), // itemId → requestKey of a request that may have landed
  tab: ''               // the dashboard's open tab (#prizes, #orders, #comps, #points); '' = the first one
};

let lastScreen = '';

function announce(message) {
  view.announce(message);
}

function render({ focus = true } = {}) {
  const changed = S.screen !== lastScreen;
  main.dataset.state = S.screen;
  const scroll = window.scrollY;
  // a quiet refresh keeps the focus on the message the person is reading
  const active = document.activeElement;
  const kept = active && main.contains(active) ? ['portal__notice', 'portal__alert'].find(c => active.classList.contains(c)) : '';
  main.replaceChildren(screens[S.screen]());
  if (kept && !changed) {
    const again = main.querySelector(`.${kept}`);
    if (again) again.focus({ preventScroll: true });
  }
  // the store's confirm sheet is a real modal dialog (focus kept inside, Esc closes)
  const sheet = main.querySelector('dialog.order');
  if (sheet && !sheet.open && typeof sheet.showModal === 'function') {
    sheet.showModal();
    const alert = sheet.querySelector('.alert');
    if (alert) alert.focus();
  }
  if (changed && focus) {
    const target = main.querySelector('[data-focus]');
    window.scrollTo(0, 0);
    if (target) target.focus({ preventScroll: true });
  }
  else if (!changed) window.scrollTo(0, scroll);
  lastScreen = S.screen;
  // USER GUIDES (Stage 02): «نقاطي» explains itself once, on the signed-in page; «شرح نقاطي» at its end
  // locked: it would explain a store that isn't there; it waits for the day it opens
  if (S.screen === 'dashboard' && !S.me.locked) import('../guide/engine.js').then(m => m.autoGuide('points', { replay: main })).catch(() => {});
}


function uuid() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

function logout() {
  dropAccountSession();
  goSignIn(ROOT);
}

/** a reply that says the login is over (or the page is off) */
function handled(reply) {
  if (reply.code === 'session') {
    logout();
    return true;
  }
  if (reply.code === 'disabled') {
    S.screen = 'unavailable';
    render();
    return true;
  }
  return false;
}


/* =========================================================
   DASHBOARD
========================================================= */

async function loadMe({ quiet = false } = {}) {
  if (!accountSession()) {
    goSignIn(ROOT);
    return;
  }
  if (!quiet) {
    S.screen = 'loading';
    render({ focus: false });
  }
  const reply = await api.call('portalMe', {});
  if (!reply.ok) {
    if (handled(reply)) return;
    if (quiet) return;
    S.screen = 'failed';
    S.error = reply.code === 'network' ? 'مش قادرين نوصل دلوقتي، اتأكد من النت وجرّب تاني.' : (reply.message || 'حصلت مشكلة، جرّب تاني.');
    render();
    return;
  }
  const me = sanitizeMe(reply);
  if (!me) {
    S.screen = 'failed';
    S.error = 'حصلت مشكلة، جرّب تاني.';
    render();
    return;
  }
  S.me = me;
  if (!quiet || S.screen === 'dashboard') {
    S.screen = 'dashboard';
    render({ focus: !quiet });
  }
}

async function openReview(item) {
  S.screen = 'loading';
  render({ focus: false });
  const reply = await api.call('portalReview', { submissionId: item.submissionId });
  if (!reply.ok) {
    if (handled(reply)) return;
    S.screen = 'dashboard';
    S.notice = reply.code === 'network' ? 'النت فاصل، جرّب تاني.' : (reply.message || 'الإجابات مش متاحة دلوقتي.');
    render();
    return;
  }
  S.review = sanitizeResult(reply.result) || { status: 'submitted' };
  S.reviewTitle = item.title;
  S.screen = 'review';
  render();
}


/* =========================================================
   STORE
========================================================= */

function openOrder(item) {
  S.ordering = item;
  S.orderError = '';
  S.notice = '';
  render({ focus: false });
}

function closeOrder() {
  const item = S.ordering;
  S.ordering = null;
  S.orderError = '';
  render({ focus: false });
  const back = item && main.querySelector(`[data-item="${item.id}"] [data-order]`);
  if (back) back.focus();
}

async function confirmOrder() {
  const item = S.ordering;
  if (!item || S.busy) return;
  // one key per confirmed request; a request that may have landed keeps its key
  const requestKey = S.pendingKeys.get(item.id) || uuid();
  S.pendingKeys.set(item.id, requestKey);
  S.busy = true;
  S.orderError = '';
  render({ focus: false });
  const reply = await api.call('shopRedeem', { itemId: item.id, requestKey });
  S.busy = false;
  if (!reply.ok && KEEP_KEY.has(reply.code)) {
    S.orderError = redeemError(reply);
    render({ focus: false });
    return;
  }
  S.pendingKeys.delete(item.id);
  if (!reply.ok) {
    if (reply.code === 'session') {
      handled(reply);
      return;
    }
    if (reply.code === 'shop_closed' && S.me) {
      // the store closed meanwhile: show it closed, then the server's truth
      S.me = storeClosed(S.me);
      S.ordering = null;
      showAlert(redeemError(reply));
      loadMe({ quiet: true });
      return;
    }
    if (reply.code === 'not_eligible' && S.me) {
      // §19.3: outside the age range — no orders; the server's words
      S.me = { ...S.me, eligible: false, notice: redeemError(reply) };
      S.ordering = null;
      showAlert(redeemError(reply));
      return;
    }
    S.orderError = redeemError(reply);
    render({ focus: false });
    return;
  }
  const done = sanitizeRedeem(reply);
  if (done && S.me) {
    if (done.balance !== null) S.me = { ...S.me, balance: done.balance };
    S.me = { ...S.me, redemptions: [{ ...done.redemption, requestedAt: '' }, ...S.me.redemptions] };
  }
  S.ordering = null;
  S.notice = `تم طلب «${(done && done.redemption.itemName) || item.name}» ✓ هتستلمها من الخدام لما تبقى جاهزة.`;
  cue('success');
  render({ focus: false });
  const notice = main.querySelector('.portal__notice');
  if (notice) notice.focus();
  announce(S.notice);
  // the truth (stock, ledger, limits) from the server, quietly
  loadMe({ quiet: true });
}


function showAlert(message) {
  S.alert = message;
  S.notice = '';
  render({ focus: false });
  const box = main.querySelector('.portal__alert');
  if (box) box.focus();
}


/* =========================================================
   CANCEL A REQUEST (shopCancel, §18.3)
========================================================= */

function openCancel(redemption) {
  S.cancelling = redemption;
  S.cancelError = '';
  S.notice = '';
  S.alert = '';
  render({ focus: false });
}

function closeCancel() {
  const r = S.cancelling;
  S.cancelling = null;
  S.cancelError = '';
  render({ focus: false });
  const back = r && main.querySelector(`[data-redemption="${r.id}"] [data-cancel]`);
  if (back) back.focus();
}

async function confirmCancel() {
  const r = S.cancelling;
  if (!r || S.busy) return;
  S.busy = true;
  S.cancelError = '';
  render({ focus: false });
  const reply = await api.call('shopCancel', { redemptionId: r.id });
  S.busy = false;
  if (!reply.ok) {
    if (handled(reply)) return;
    if (reply.code === 'shop_closed' && S.me) {
      S.me = storeClosed(S.me);
      S.cancelling = null;
      showAlert(cancelError(reply));
      loadMe({ quiet: true });
      return;
    }
    if ((reply.code === 'not_allowed' || reply.code === 'not_found') && S.me) {
      S.me = withoutCancel(S.me, r.id);
      S.cancelling = null;
      showAlert(cancelError(reply));
      loadMe({ quiet: true });
      return;
    }
    S.cancelError = cancelError(reply);
    render({ focus: false });
    return;
  }
  S.me = applyCancel(S.me, r.id, reply);
  S.cancelling = null;
  S.alert = '';
  S.notice = `اتلغى طلب «${r.itemName}» ✓ ورجعلك ${countPoints(r.cost)}.`;
  cue('pop');
  render({ focus: false });
  const notice = main.querySelector('.portal__notice');
  if (notice) notice.focus();
  announce(S.notice);
  loadMe({ quiet: true });
}


/* =========================================================
   THE STORE'S CLOCK
   The countdown's words follow the device's clock (every 30 s, text only:
   focus and scroll stay); once the opening / closing time passes, the
   server is asked again (it decides).
========================================================= */

const nowStamp = () => stamp(zonedNow('Africa/Cairo'));
let asked = '';

function tickStore() {
  if (S.screen !== 'dashboard' || !S.me || !S.me.store || document.hidden) return;
  const words = storeWords(S.me.store, nowStamp());
  const slot = main.querySelector('[data-countdown]');
  if (slot && slot.textContent !== words.countdown) slot.textContent = words.countdown;
  const key = `${S.me.store.state}|${S.me.store.opensAt}|${S.me.store.closesAt}`;
  if (words.due && asked !== key && !S.busy && !S.ordering && !S.cancelling) {
    asked = key;
    loadMe({ quiet: true });
  }
}

setInterval(tickStore, 30000);
document.addEventListener('visibilitychange', tickStore);


/* =========================================================
   SCREENS
========================================================= */


const section = (id, title, ...children) => h('section', { class: 'card portal__section', 'aria-labelledby': id },
  h('h2', { class: 'portal__h2', id }, title), ...children);

function historySection(me) {
  if (!me.history.length) return section('p-history', 'مسابقاتي', h('p', { class: 'muted' }, 'لسه مشاركتش في مسابقات.'));
  return section('p-history', 'مسابقاتي', h('ul', { class: 'plist' }, me.history.map(item => h('li', { class: 'prow', 'data-history': item.submissionId || item.compId },
    h('div', { class: 'prow__main' },
      h('p', { class: 'prow__title' }, item.title),
      h('p', { class: 'prow__meta' }, [dateText(item.submittedAt), HISTORY_LABELS[item.status]].filter(Boolean).join(' · ')),
      historyLines(item).map(line => h('p', { class: `prow__line${line === 'مستني مراجعة' ? ' is-pending' : ''}` }, line))
    ),
    item.canReview ? btn('شوف إجاباتك', () => openReview(item), { kind: 'small', 'data-review-btn': '' }) : null
  ))));
}

function ledgerSection(me) {
  return section('p-ledger', me.season ? 'حركة النقاط في الموسم ده' : 'حركة النقاط', me.ledger.length
    ? h('ul', { class: 'plist' }, me.ledger.map(l => h('li', { class: 'prow prow--ledger', 'data-kind': l.kind },
      h('div', { class: 'prow__main' },
        h('p', { class: 'prow__title' }, KIND_LABELS[l.kind], l.compTitle ? ` — ${l.compTitle}` : ''),
        l.note ? h('p', { class: 'prow__meta' }, l.note) : null,
        l.createdAt ? h('p', { class: 'prow__meta' }, dateText(l.createdAt)) : null
      ),
      h('p', { class: `prow__amount ${l.amount < 0 ? 'is-minus' : 'is-plus'}`, dir: 'ltr' }, formatAmount(l.amount))
    )))
    : h('p', { class: 'muted' }, 'لسه مفيش حركة.'));
}

function redemptionsSection(me) {
  if (!me.features.shop && !me.redemptions.length) return null;
  return section('p-orders', 'طلباتي', me.redemptions.length
    ? h('ul', { class: 'plist' }, me.redemptions.map(r => h('li', { class: 'prow', 'data-redemption': r.id },
      h('div', { class: 'prow__main' },
        h('p', { class: 'prow__title' }, r.itemName),
        h('p', { class: 'prow__meta' }, [countPoints(r.cost), dateText(r.requestedAt)].filter(Boolean).join(' · '))
      ),
      h('p', { class: `pstatus pstatus--${r.status}` }, REDEMPTION_LABELS[r.status]),
      r.canCancel ? btn('إلغاء الطلب', () => openCancel(r), { kind: 'small', 'data-cancel': '', 'aria-label': `إلغاء طلب ${r.itemName}` }) : null
    )))
    : h('p', { class: 'muted' }, 'لسه مطلبتش جوايز.'));
}

function storeBanner(store) {
  const words = storeWords(store, nowStamp());
  if (!words.headline && !words.countdown) return null;
  return h('div', { class: `store-state store-state--${store.state}`, 'data-store': store.state },
    icon(store.state === 'open' ? 'clock' : 'lock', 'store-state__icon'),
    h('div', { class: 'store-state__text' },
      words.headline ? h('p', { class: 'store-state__headline' }, words.headline) : null,
      h('p', { class: 'store-state__countdown', 'data-countdown': '' }, words.countdown)
    )
  );
}

/*
 * open: order; preview (§19.1): the prizes on show, the order button off
 * with its reason; scheduled and closed: no prizes, only the sentence
 * (the requests below stay); a servant (§19.3): no orders; outside the service's age: no store at all,
 * lockedStore() says why.
 */
function shopSection(me) {
  if (!me.features.shop || me.locked) return null;
  const store = me.store || { state: 'open' };
  const banner = storeBanner(store);
  if (store.state === 'closed' || store.state === 'scheduled') return section('p-shop', 'الجوايز', banner);
  if (!me.shop.length) return section('p-shop', 'الجوايز', banner, h('p', { class: 'muted' }, 'مفيش جوايز دلوقتي، استنى الجديد.'));
  const preview = store.state === 'preview';
  const ineligible = me.eligible === false;
  const readOnly = preview || ineligible;
  // site redesign S7: every prize in one grid (two on a phone, three wider), filter chips by kind, the kind on
  // each card, a picture per kind, and «فاضلك N نقطة» with a bar where the balance can't cover it yet
  const groups = groupShop(me.shop);
  const kinds = groups.length > 1 ? groups.map(g => g.category).filter(Boolean) : [];
  if (!kinds.includes(shopKind)) shopKind = 'الكل';
  const items = groups.flatMap(group => group.items.map(item => {
    const kind = groups.length > 1 ? group.category : '';
    const state = preview ? { canOrder: false, reason: 'preview', label: 'الطلب لسه مفتحش', notes: itemAvailability(item, me.balance).notes }
      : ineligible ? { canOrder: false, reason: 'not_eligible', label: 'الطلب مش متاح ليك', notes: [] }
        : itemAvailability(item, me.balance);
    const need = state.reason === 'insufficient' && me.balance !== null && item.cost > me.balance;
    let bar = null;
    if (need) {
      bar = h('i');
      bar.style.width = `${Math.round((Math.max(0, me.balance) / item.cost) * 100)}%`;   // CSSOM: the CSP blocks style=""
    }
    return h('li', { class: `shop__item${state.canOrder ? '' : ' is-off'}${readOnly ? ' is-soon' : ''}`, 'data-item': item.id, 'data-kind': kind, hidden: shopKind !== 'الكل' && kind !== shopKind ? '' : null },
      item.image ? h('figure', { class: 'shop__media' }, picture(item.image, { sizes: '(min-width: 760px) 320px, 46vw' }))
        : h('div', { class: 'shop__media shop__media--art', 'aria-hidden': 'true' },
          PRIZE_ART[kind] ? h('span', { class: 'shop__art' }, icon(PRIZE_ART[kind])) : icon('trophy', 'shop__icon')),
      h('div', { class: 'shop__body' },
        kind ? h('span', { class: 'shop__kind' }, kind) : null,
        h('h3', { class: 'shop__name' }, item.name),
        item.description ? h('p', { class: 'shop__desc' }, item.description) : null,
        h('p', { class: 'shop__cost' }, countPoints(item.cost)),
        state.notes.length ? h('p', { class: 'shop__note' }, state.notes.join(' · ')) : null,
        state.canOrder
          ? btn('اطلب', () => openOrder(item), { kind: 'primary', 'data-order': '', 'aria-label': `اطلب ${item.name}` })
          : state.reason === 'preview'
            // the order button is there, off, and says why
            ? btn(state.label, null, { kind: 'primary', disabled: true, 'data-off': 'preview', 'aria-label': `${state.label}: ${item.name}` })
            : need
              ? h('div', { class: 'shop__need', 'data-off': state.reason },
                h('span', { class: 'shop__need-bar', 'aria-hidden': 'true' }, bar),
                h('span', { class: 'shop__need-t' }, `فاضلك ${countPoints(item.cost - me.balance)}`))
              : h('p', { class: 'shop__off', 'data-off': state.reason }, state.label)
      )
    );
  }));
  const grid = h('ul', { class: 'shop shop--grid' }, items);
  const chips = kinds.length ? h('div', { class: 'shop-kinds', role: 'group', 'aria-label': 'الأنواع' }, ['الكل', ...kinds].map(k => h('button', {
    type: 'button', class: k === shopKind ? 'on' : '', 'aria-pressed': String(k === shopKind),
    onclick: event => {
      shopKind = k;
      for (const b of event.currentTarget.parentNode.children) {
        b.classList.toggle('on', b === event.currentTarget);
        b.setAttribute('aria-pressed', String(b === event.currentTarget));
      }
      for (const li of grid.children) li.hidden = k !== 'الكل' && li.dataset.kind !== k;
    }
  }, k))) : null;
  return section('p-shop', 'الجوايز', banner, chips, grid);
}

/* S7: a picture per kind of prize (the store's own category names) until the servants upload one */
const PRIZE_ART = { 'هدايا': 'prize-gift', 'كتب': 'prize-book', 'لبس': 'prize-wear', 'خصومات': 'prize-off' };
let shopKind = 'الكل';

function orderDialog(me) {
  const item = S.ordering;
  if (!item) return null;
  const preview = redeemPreview(item, me.balance);
  const dialog = h('dialog', { class: 'order card', 'aria-labelledby': 'order-t', 'aria-describedby': 'order-d', oncancel: event => { event.preventDefault(); if (!S.busy) closeOrder(); } },
    h('h2', { class: 'order__title', id: 'order-t' }, `تطلب «${item.name}»؟`),
    h('p', { class: 'order__text', id: 'order-d' }, preview.text),
    S.orderError ? errorBox(S.orderError) : null,
    h('div', { class: 'actions' },
      btn(S.busy ? 'بنطلب…' : (S.orderError && S.pendingKeys.has(item.id) ? 'جرّب تاني' : 'أيوه، اطلب'), confirmOrder, { kind: 'primary', 'data-confirm-order': '', disabled: S.busy || !preview.enough || null }),
      btn('لا', closeOrder, { disabled: S.busy || null })
    )
  );
  return dialog;
}

function cancelDialog(me) {
  const r = S.cancelling;
  if (!r) return null;
  return h('dialog', { class: 'order card', 'aria-labelledby': 'cancel-t', 'aria-describedby': 'cancel-d', 'data-cancel-sheet': '', oncancel: event => { event.preventDefault(); if (!S.busy) closeCancel(); } },
    h('h2', { class: 'order__title', id: 'cancel-t' }, `تلغي طلب «${r.itemName}»؟`),
    h('p', { class: 'order__text', id: 'cancel-d' }, cancelPreview(r, me.balance)),
    S.cancelError ? errorBox(S.cancelError) : null,
    h('div', { class: 'actions' },
      btn(S.busy ? 'بنلغي…' : 'أيوه، الغي الطلب', confirmCancel, { kind: 'primary', 'data-confirm-cancel': '', disabled: S.busy || null }),
      btn('لا، سيبه', closeCancel, { disabled: S.busy || null })
    )
  );
}

/* the active season, in the summary card: its name, dates and how far you got */
function seasonBlock(me) {
  const s = me.season;
  if (!s) return null;
  const progress = seasonProgress(s);
  return h('div', { class: 'season', 'aria-labelledby': 'p-season', role: 'group' },
    h('div', { class: 'season__head' },
      h('h2', { class: 'season__name', id: 'p-season' }, `الموسم: ${s.name}`),
      seasonDates(s) ? h('p', { class: 'muted season__dates' }, seasonDates(s)) : null),
    progress && progress.ratio !== null
      ? h('meter', { class: 'season__meter', min: '0', max: String(s.maxTheoretical), value: String(Math.max(0, Math.min(s.earned, s.maxTheoretical))), 'aria-label': progress.text })
      : null,
    progress ? h('p', { class: 'season__earned', 'data-earned': String(s.earned) }, progress.text) : null
  );
}

/* the past seasons, folded (under «حركة النقاط») */
function pastSeasons(me) {
  if (!me.seasons.length) return null;
  return h('details', { class: 'seasons' },
    h('summary', { class: 'seasons__summary' }, `المواسم اللي فاتت (${arabicDigits(me.seasons.length)})`),
    h('ul', { class: 'plist' }, me.seasons.map(p => h('li', { class: 'prow', 'data-season': p.id },
      h('div', { class: 'prow__main' },
        h('p', { class: 'prow__title' }, p.name),
        seasonDates(p) ? h('p', { class: 'prow__meta' }, seasonDates(p)) : null,
        h('p', { class: 'prow__line' }, pastSeasonLine(p))
      )
    ))));
}

/*
 * The dashboard's parts as tabs (Phase 8 track P, owner 2026-11-04): one place at a time instead of one long
 * column. Each tab has a real address (#prizes …) that opens it directly; switching keeps the history as it
 * was (replaceState), so Back still leaves the page. A tab shows only when it has something to say.
 */
const TABS = [
  { key: 'prizes', word: 'الجوايز', icon: 'gift' },
  { key: 'orders', word: 'طلباتي', icon: 'bag' },
  { key: 'comps', word: 'مسابقاتي', icon: 'trophy' },
  { key: 'points', word: 'الحركة', icon: 'list' }
];

function panels(me) {
  const ledger = me.features.wallet ? ledgerSection(me) : null;
  if (ledger) {
    const past = pastSeasons(me);
    if (past) ledger.append(past);
  }
  return { prizes: shopSection(me), orders: redemptionsSection(me), comps: historySection(me), points: ledger };
}

function openTab(key, { focus = false } = {}) {
  S.tab = key;
  try { history.replaceState(history.state, '', `#${key}`); } catch { /* the address stays */ }
  for (const tab of main.querySelectorAll('[data-tab]')) {
    const on = tab.dataset.tab === key;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on && focus) tab.focus();
  }
  for (const panel of main.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== key;
}

function tabList(shown, active, me) {
  const pending = me.redemptions.filter(r => r.status === 'pending').length;
  const counts = { orders: pending };
  const list = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': 'أقسام نقاطي' }, shown.map(t => h('button', {
    type: 'button', class: 'ptabs__tab', role: 'tab', id: `tab-${t.key}`, 'aria-controls': `panel-${t.key}`,
    'aria-selected': String(t.key === active), tabindex: t.key === active ? '0' : '-1', 'data-tab': t.key,
    onclick: () => openTab(t.key)
  }, icon(t.icon, 'ptabs__icon'), h('span', { class: 'ptabs__word' }, t.word),
  counts[t.key] ? h('span', { class: 'ptabs__count', 'aria-hidden': 'true' }, arabicDigits(counts[t.key])) : null)));
  // the arrows move between tabs (RTL: the left arrow goes on)
  list.addEventListener('keydown', event => {
    const keys = shown.map(t => t.key);
    const at = keys.indexOf(S.tab);
    const step = { ArrowLeft: 1, ArrowRight: -1, Home: -at, End: keys.length - 1 - at }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    openTab(keys[(at + step + keys.length) % keys.length], { focus: true });
  });
  return list;
}

/* three numbers under the balance, each opens its tab */
function stats(me, shown) {
  const has = key => shown.some(t => t.key === key);
  const affordable = me.features.shop && me.eligible !== false && me.balance !== null && me.store && me.store.state === 'open'
    ? me.shop.filter(item => itemAvailability(item, me.balance).canOrder).length : null;
  const pending = me.redemptions.filter(r => r.status === 'pending').length;
  const stat = (key, value, word) => (has(key) && value !== null
    ? h('button', { type: 'button', class: 'pstat', 'data-stat': key, onclick: () => {
      openTab(key);
      const list = main.querySelector('.ptabs');
      if (list) list.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } }, h('strong', { class: 'pstat__n' }, arabicDigits(value)), h('span', { class: 'pstat__w' }, word))
    : null);
  const items = [
    stat('comps', me.history.length, me.history.length === 1 ? 'مسابقة' : 'مسابقات'),
    stat('orders', pending, pending === 1 ? 'طلب مستني' : 'طلبات مستنية'),
    stat('prizes', affordable, 'تقدر تطلبها')
  ].filter(Boolean);
  return items.length ? h('div', { class: 'pstats' }, items) : null;
}

/* outside the service's age: the store's place says it is locked, and what is still open */
const lockedStore = me => h('section', { class: 'card portal__locked', 'aria-labelledby': 'p-locked', 'data-locked': '' },
  icon('lock', 'step__icon'), h('h2', { class: 'portal__locked-t', id: 'p-locked' }, 'المتجر مقفول'), h('p', { 'data-age-notice': '' }, me.notice));

const screens = {

  loading: () => h('div', { class: 'step step--center', 'aria-busy': 'true' }, h('p', { class: 'muted' }, 'جاري التحميل…')),

  unavailable: () => h('section', { class: 'step step--center card' },
    icon('lock', 'step__icon'),
    heading('الصفحة دي مش متاحة دلوقتي'),
    h('p', { class: 'muted' }, 'تابع الموقع علشان تعرف الجديد.'),
    h('a', { class: 'btn btn--primary', href: homeHref }, icon('home'), 'ارجع للموقع')
  ),

  failed: () => h('section', { class: 'step step--center card' },
    heading(S.error || 'حصلت مشكلة'),
    btn('جرّب تاني', () => loadMe(), { kind: 'primary' }),
    btn('خروج', () => logout())
  ),

  dashboard: () => {
    const me = S.me;
    const all = panels(me);
    const shown = TABS.filter(t => all[t.key]);
    const wanted = S.tab || (location.hash || '').slice(1);
    const active = shown.some(t => t.key === wanted) ? wanted : (shown[0] ? shown[0].key : '');
    S.tab = active;
    return h('div', { class: 'step portal' },
      h('section', { class: 'card portal__me', 'aria-labelledby': 'p-me' },
        h('div', { class: 'portal__head' },
          h('div', { class: 'portal__who' },
            h('p', { class: 'hero__kicker' }, 'نقاطي'),
            h('h1', { class: 'portal__name', id: 'p-me', tabindex: '-1', 'data-focus': '' }, `أهلًا يا ${me.participant.name}`),
            me.participant.group ? h('p', { class: 'muted' }, me.participant.group) : null
          ),
          me.features.wallet && me.balance !== null
            ? h('p', { class: 'portal__balance', 'data-balance': String(me.balance) }, h('span', { class: 'portal__balance-label' }, me.season ? 'رصيدك في الموسم ده' : 'رصيدك'), h('strong', {}, countPoints(me.balance)))
            : null
        ),
        me.features.wallet ? seasonBlock(me) : null,
        stats(me, shown)
      ),
      S.notice ? h('p', { class: 'portal__notice', role: 'status', tabindex: '-1' }, S.notice) : null,
      S.alert ? h('p', { class: 'portal__alert', role: 'alert', tabindex: '-1' }, S.alert) : null,
      // §19.3: kindly, not as an error
      me.locked ? lockedStore(me) : me.eligible === false && me.notice && me.notice !== S.alert ? h('p', { class: 'note note--age', 'data-age-notice': '' }, me.notice) : null,
      shown.length > 1 ? tabList(shown, active, me) : null,
      shown.map(t => {
        const panel = all[t.key];
        panel.classList.add('portal__panel');
        panel.dataset.panel = t.key;
        panel.id = `panel-${t.key}`;
        if (shown.length > 1) panel.setAttribute('role', 'tabpanel');
        panel.hidden = t.key !== active;
        return panel;
      }),
      // leaving the account is at the end, red and plain (never where the way home is expected)
      h('div', { class: 'portal__end' },
        btn('خروج من الحساب', () => logout(), { kind: 'out', iconName: 'logout', 'data-logout': '' })),
      orderDialog(me),
      cancelDialog(me)
    );
  },

  review: () => {
    const summary = resultSummary(S.review, {});
    return h('div', { class: 'step result' },
      h('section', { class: 'card', 'aria-labelledby': 'rv-t' },
        h('p', { class: 'hero__kicker' }, 'إجاباتك'),
        h('h1', { class: 'step__title', id: 'rv-t', tabindex: '-1', 'data-focus': '' }, S.reviewTitle),
        summary.lines.length ? h('ul', { class: 'result__lines result__lines--start' }, summary.lines.map(l => h('li', { class: `result__line result__line--${l.kind}` }, l.text))) : null,
        summary.review ? null : h('p', { class: 'muted' }, 'الإجابات الصحيحة لسه مش متاحة.'),
        h('div', { class: 'actions' }, btn('رجوع لنقاطي', () => { S.screen = 'dashboard'; S.review = null; render(); }, { iconName: 'prev', 'data-back': '' }))
      ),
      summary.review ? reviewList(summary.review) : null
    );
  }

};


/* =========================================================
   START
========================================================= */

if (window.top !== window.self) {
  try {
    window.top.location.replace(location.href);
  }
  catch {
    // sandboxed frame
  }
}

// the site's sound: the same toggle and taps as the home page
const homeIcon = homeLink(document.querySelector('.cbar'));
soundToggle(document.querySelector('.cbar'));
accountBadge(document.querySelector('.cbar'), new URL('../../../', import.meta.url), { before: homeIcon });
mountNav();
uiSounds();

loadMe();

