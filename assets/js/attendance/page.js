/*
 * ATTENDANCE in the account: «كود حضوري» (#me/attendance) and «سكانر الحضور» (#me/scanner, servants). Loaded apart
 * from the account's first bytes. The same two screens open with no connection (offline.js).
 * Approved look: docs/attendance/shots/5-pass, 6-done, 3-scanner.
 */

import { h } from '../dom.js';
import { ic, head, note, rows, row, toast } from '../account/parts.js';
import { arDigits } from '../account/model.js';
import { qrSvg } from './qr.js';
import { openCard, sheet } from './card.js';
import { readPass, refreshPass, doneToday, linkOf, codeOf, queued, unqueue, flush, watchQueue, ask, timeText, dayText, CHANGED } from './store.js';

const LOGO = new URL('../../img/logo-256.webp', import.meta.url).href;

function qrBox(code) {
  const box = h('div', { class: 'at-qr', role: 'img', 'aria-label': 'كود حضورك' });
  box.innerHTML = qrSvg(linkOf(code), { logo: LOGO });   // our own markup: the code is [a-z2-7]{16}
  return box;
}

/* what the lock says, by the person's own case (worker model.js ageLock) */
function whyLocked(lock) {
  const dialog = h('dialog', { class: 'at-dialog', 'aria-label': 'كود حضوري' }, h('section', { class: 'at-card', tabindex: '-1', 'data-why': lock.why },
    h('div', { class: 'at-card__who' }, h('span', { class: 'at-card__ic' }, ic('lock')),
      h('h1', { class: 'at-card__name' }, lock.why === 'under' ? 'الكود لسه ما فتحش' : 'الكود مقفول'), h('p', { class: 'at-lock__why' }, lock.text)),
    h('div', { class: 'at-btns at-btns--one' }, h('button', { type: 'button', class: 'btn btn--primary', onclick: () => dialog.close() }, 'تمام'))));
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

/* ---------- the member's code ---------- */

/* back: where the arrow goes. Resolves to the view, drawn from what the phone keeps; the server's answer follows */
export async function passView({ sessionOver, offline = false } = {}) {
  await sheet();
  const under = h('div', { class: 'at-under', 'aria-live': 'polite' });
  const card = h('section', { class: 'at-pass' });
  const view = h('div', { class: 'ac-view', 'data-att': 'pass' }, head('كود حضوري'), card, under);
  let shownCode = '';
  let shownDone = null;

  const save = h('button', { type: 'button', class: 'btn btn--primary', 'data-att-save': '' }, 'حمّل الكود على موبايلك');
  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      const how = await (await import('./save.js')).savePicture(readPass());
      if (how) toast(how === 'saved' ? 'الكود نزل على موبايلك' : 'تمام');
    }
    catch (error) {
      console.warn(error);
      toast('الصورة ما نزلتش. جرّب تاني.');
    }
    save.disabled = false;
  });

  /* outside the service's age (owner 2026-12-28): the code's own place with a lock on it; a tap says why. What is drawn
     under the lock is not their code: the phone was never given one */
  const drawLock = ({ lock, name }) => {
    if (shownCode === lock.text) return;
    shownCode = lock.text;
    shownDone = null;
    card.classList.add('at-pass--locked');
    const fake = h('span', { class: 'at-qr', 'aria-hidden': 'true' });
    fake.innerHTML = qrSvg(new URL('../../../', import.meta.url).href);
    card.replaceChildren(h('p', { class: 'at-pass__name' }, name || ''),
      h('button', { type: 'button', class: 'at-qrframe at-lock', 'data-locked': lock.why, 'aria-label': 'كود حضورك مقفول. دوس علشان تعرف السبب', onclick: () => whyLocked(lock) },
        fake, h('span', { class: 'at-lock__ic' }, ic('lock'))),
      h('p', { class: 'at-pass__hint' }, 'دوس على القفل علشان تعرف السبب'));
    under.replaceChildren();
  };
  const draw = pass => {
    if (pass.lock) { drawLock(pass); return; }
    if (pass.code !== shownCode) {
      card.classList.remove('at-pass--locked');
      shownCode = pass.code;
      card.replaceChildren(h('p', { class: 'at-pass__name' }, pass.name || ''), h('div', { class: 'at-qrframe' }, qrBox(pass.code)),
        h('p', { class: 'at-pass__hint' }, 'وريه للخادم وإنت داخل الاجتماع أو وإنت خارج'));
      shownDone = null;
      under.replaceChildren(save, note('الكود ثابت، وبيفتح من غير نت.', { icon: 'wifi' }));
    }
    const done = doneToday(pass);
    if (!!done === !!shownDone) return;
    shownDone = done;
    if (done) under.replaceChildren(h('div', { class: 'at-done' }, ic('check'), h('p', {}, h('b', {}, 'تم تسجيل حضورك'), h('span', {}, dayText(done.at) + '، ' + timeText(done.at)))));
    else under.replaceChildren(save, note('الكود ثابت، وبيفتح من غير نت.', { icon: 'wifi' }));
  };

  const kept = readPass();
  if (kept) draw(kept);
  const update = async () => {
    const reply = await refreshPass();
    if (reply.code === 'session' && sessionOver) { sessionOver(); return false; }
    if (reply.ok) draw(reply.pass);
    else if (!shownCode) {
      card.replaceChildren(h('p', { class: 'at-pass__hint', role: 'alert' }, reply.code === 'network' ? 'أول مرة بس محتاجة نت علشان نجيب كودك. وصّل النت وجرّب تاني.' : reply.message || 'حصلت مشكلة. جرّب تاني.'));
      under.replaceChildren(h('button', { type: 'button', class: 'btn btn--primary', onclick: update }, 'جرّب تاني'));
    }
    return true;
  };
  // the servant scans while this page is open: it finds out by itself. Quick at first, then slower
  const started = Date.now();
  const watch = async () => {
    if (!view.isConnected) return;
    // recorded: it stays until the meeting's day ends, then this page left open goes back to the plain code
    if (shownDone) { const now = readPass(); if (now) draw(now); }
    else if (!document.hidden && navigator.onLine !== false && !(await update())) return;
    // a locked code waits for a birthday, not for a scan
    setTimeout(watch, card.classList.contains('at-pass--locked') ? 60000 : Date.now() - started < 240000 ? 4000 : 20000);
  };
  if (kept) setTimeout(async () => { if (offline || await update()) setTimeout(watch, 4000); }, 0);
  else {
    await update();
    setTimeout(watch, 4000);
  }
  return view;
}

/* ---------- the servant's scanner ---------- */

const BLOCKED = {
  NotAllowedError: ['الكاميرا مقفولة على الموقع', 'اسمح للموقع بالكاميرا من إعدادات المتصفح، ودوس «جرّب تاني». ولحد ما تتظبط، افتح كاميرا موبايلك العادية على الكود.'],
  NotFoundError: ['مفيش كاميرا هنا', 'افتح السكانر من موبايلك، أو سجّل بالاسم.'],
  NotReadableError: ['الكاميرا مشغولة', 'اقفل أي تطبيق تاني فاتح الكاميرا، وجرّب تاني.']
};

export async function scannerView({ offline = false } = {}) {
  await sheet();
  watchQueue();
  const video = h('video', { class: 'at-cam__video', playsinline: '', muted: '', 'aria-label': 'الكاميرا' });
  const cam = h('div', { class: 'at-cam' }, video, h('span', { class: 'at-cam__frame' }));
  const lead = h('p', { class: 'ac-lead', role: 'status' }, 'وجّه الكاميرا على كود المخدوم.');
  const wait = h('div', { class: 'at-wait' });
  const names = h('div', { class: 'at-names' });
  const view = h('div', { class: 'ac-view', 'data-att': 'scanner' }, head('سكانر الحضور'), cam, lead, wait, names);
  let camera = null;
  let last = { code: '', at: 0 };

  const card = async who => {
    if (camera) camera.pause(true);
    await openCard(who);
    last.at = Date.now();
    if (camera) camera.pause(false);
    drawWait();
  };
  const onCode = text => {
    const code = codeOf(text);
    if (!code) { lead.textContent = 'ده مش كود حضور. وجّه الكاميرا على كود المخدوم.'; return; }
    // the same phone still in front of the camera after its card closed
    if (code === last.code && Date.now() - last.at < 3500) return;
    last = { code, at: Date.now() };
    lead.textContent = 'وجّه الكاميرا على كود المخدوم.';
    card({ code });
  };
  const start = async () => {
    cam.classList.remove('is-off');
    cam.querySelector('.at-cam__msg')?.remove();
    try {
      const { startCamera } = await import('./camera.js');
      const got = await startCamera(video, onCode);
      if (!view.isConnected) got.stop();
      else camera = got;
    }
    catch (error) {
      const [title, text] = BLOCKED[error && error.name] || BLOCKED[error && error.name === 'SecurityError' ? 'NotAllowedError' : 'NotReadableError'];
      cam.classList.add('is-off');
      cam.append(h('div', { class: 'at-cam__msg', role: 'alert' }, ic('camera'), h('b', {}, title), h('span', {}, text), h('button', { type: 'button', class: 'btn', onclick: start }, 'جرّب تاني')));
    }
  };

  /* what waits on this phone, and what the server refused */
  function drawWait() {
    const list = queued();
    const waiting = list.filter(x => !x.error);
    wait.replaceChildren(...[
      waiting.length ? h('div', { class: 'at-queue' }, ic('wifi'), h('p', {}, h('b', {}, waiting.length === 1 ? 'تسجيل واحد محفوظ على موبايلك' : waiting.length === 2 ? 'تسجيلين محفوظين على موبايلك' : arDigits(waiting.length) + ' محفوظين على موبايلك'), h('span', {}, 'هيتبعتوا لوحدهم أول ما النت يرجع.')),
        h('button', { type: 'button', class: 'btn btn--small', onclick: async event => { event.target.disabled = true; if (!(await flush())) toast('لسه مفيش نت.'); drawWait(); } }, 'ابعت دلوقتي')) : null,
      ...list.filter(x => x.error).map(x => h('div', { class: 'at-queue at-queue--bad' }, ic('alert'), h('p', {}, h('b', {}, 'تسجيل الساعة ' + timeText(x.at) + ' ما اتقبلش'), h('span', {}, x.error)),
        h('button', { type: 'button', class: 'btn btn--small', onclick: () => unqueue(x.id) }, 'تمام')))
    ].filter(Boolean));
  }
  const onChange = () => { if (view.isConnected) drawWait(); else removeEventListener(CHANGED, onChange); };
  addEventListener(CHANGED, onChange);

  /* by name, for whoever has no code with them */
  const byName = h('button', { type: 'button', class: 'btn' }, 'سجّل بالاسم من غير كود');
  byName.addEventListener('click', () => {
    const input = h('input', { class: 'field__input', type: 'search', id: 'at-q', autocomplete: 'off', placeholder: 'اكتب أول حرفين من الاسم' });
    const found = h('div', { 'aria-live': 'polite' });
    let turn = 0;
    let timer = 0;
    const search = async () => {
      const q = input.value.trim();
      const mine = ++turn;
      if (Array.from(q).length < 2) { found.replaceChildren(); return; }
      const reply = await ask('GET', '/people?q=' + encodeURIComponent(q));
      if (mine !== turn) return;
      if (!reply.ok) found.replaceChildren(note(reply.code === 'network' ? 'البحث بالاسم محتاج نت. الكود بيشتغل من غيره.' : reply.message || 'حصلت مشكلة. جرّب تاني.', { alert: true }));
      else if (!reply.people.length) found.replaceChildren(note('مفيش حساب بالاسم ده.', { icon: 'user' }));
      else found.replaceChildren(rows(...reply.people.map(p => row({ icon: 'user', title: p.name, onclick: () => card({ id: p.id }) }))));
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 280); });
    names.replaceChildren(h('label', { class: 'field__label', for: 'at-q' }, 'اسم المخدوم'), input, found);
    input.focus();
  });
  names.append(offline ? note('التسجيل بالاسم محتاج نت. الكود بيشتغل من غيره.', { icon: 'wifi' }) : byName);

  drawWait();
  setTimeout(start, 0);
  return view;
}
