/*
 * ATTENDANCE: the card a servant sees after a scan, over whatever page is open (the home page when the phone's own
 * camera opened the link, the scanner when the site's did). Approved look: docs/attendance/shots/1-confirm, 2-auto.
 *
 *   openCard({ code } | { id, name })  → resolves when it closes: 'recorded' | 'saved' | ''
 *
 * With «سجّل على طول» on, the scan records at once and the card says so; «تراجع» takes it back. With no connection
 * the scan is kept on the phone with its time (store.js) and the card says exactly that, never «recorded».
 */

import { h } from '../dom.js';
import { play } from '../sound.js';
import { ic, arch, fillArch } from '../account/parts.js';
import { goSignIn } from '../account/link.js';
import { ask, face, readPass, refreshPass, autoOn, setAuto, enqueue, unqueue, watchQueue, session, timeText, openNow, DAYS } from './store.js';

const ROOT = new URL('../../../', import.meta.url);
const FAIL = 'حصلت مشكلة. جرّب تاني.';

export function sheet() {
  return new Promise(done => {
    if (document.querySelector('link[data-att-css]')) { done(); return; }
    const link = h('link', { rel: 'stylesheet', href: new URL('assets/css/attendance.css', ROOT).href, 'data-att-css': '' });
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    document.head.append(link);
  });
}

const birth = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))) : '';
};
const buzz = pattern => { try { navigator.vibrate?.(pattern); } catch { /* no motor */ } };

let open = null;

export async function openCard(who) {
  if (open) return '';
  open = who;
  await sheet();
  return new Promise(resolve => {
    let result = '';
    let photo = '';
    const body = h('section', { class: 'at-card', tabindex: '-1' });
    const dialog = h('dialog', { class: 'at-dialog', 'aria-label': 'تسجيل الحضور' }, body);
    const close = () => { if (dialog.open) dialog.close(); };
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (photo) URL.revokeObjectURL(photo);
      open = null;
      resolve(result);
    });

    const button = (text, primary, onclick) => h('button', { type: 'button', class: 'btn' + (primary ? ' btn--primary' : ''), onclick }, text);
    const fact = (k, v, ltr) => (v ? h('div', { class: 'ac-fact' }, h('dt', {}, k), h('dd', { dir: ltr ? 'ltr' : null }, v)) : null);
    const ok = (text, icon = 'check') => h('p', { class: 'at-ok', role: 'status' }, ic(icon), text);
    const say = (text, alert) => h('p', { class: 'at-say', role: alert ? 'alert' : 'status' }, text);
    const check = () => {
      const box = h('input', { type: 'checkbox' });
      box.checked = autoOn();
      box.addEventListener('change', () => setAuto(box.checked));
      return h('label', { class: 'at-check' }, box, 'سجّل على طول المرات الجاية من غير ما أدوس');
    };
    const draw = (...kids) => {
      body.replaceChildren(...kids.flat().filter(Boolean));
      body.focus({ preventScroll: true });   // read out from its top; no ring around a button nobody chose
    };
    const message = (title, text, ...buttons) => draw(
      h('div', { class: 'at-card__who' }, h('span', { class: 'at-card__ic' }, ic('user')), h('h1', { class: 'at-card__name' }, title), say(text)),
      h('div', { class: 'at-btns' + (buttons.length > 1 ? '' : ' at-btns--one') }, buttons));

    /* the person, as the server knows them */
    let picture = null;
    const personOf = p => {
      picture ||= arch({ firstName: p.name, photo: '' }, { size: 'l' });
      if (p.avatar && !photo && !picture.dataset.asked) {
        picture.dataset.asked = '1';
        face(p.id).then(url => { photo = url; if (url) { fillArch(picture, { firstName: p.name, photo: url }); const img = picture.querySelector('img'); if (img) img.alt = ''; } });
      }
      return [h('div', { class: 'at-card__who' }, picture, h('h1', { class: 'at-card__name' }, p.name)),
        h('dl', { class: 'ac-facts' }, fact('الموبايل', p.phone, true), fact('الإيميل', p.email, true), fact('تاريخ الميلاد', birth(p.birthDate)))];
    };

    const busy = on => body.querySelectorAll('button').forEach(b => { b.disabled = on; });
    const wrong = reply => {
      busy(false);
      const old = body.querySelector('.at-say');
      if (old) old.remove();
      body.querySelector('.at-btns').before(say(reply.code === 'network' ? 'النت قطع. جرّب تاني.' : reply.message || FAIL, true));
    };

    /* recorded (now, or by someone before) */
    const recorded = (p, record, already) => {
      result = 'recorded';
      play('success');
      buzz(60);
      if (already) {
        // the green words stand where the gold button was: nothing is left to press by mistake (owner 2026-12-24)
        draw(personOf(p), say('اتسجل النهارده الساعة ' + timeText(record.at) + '.'),
          h('div', { class: 'at-btns at-btns--one at-btns--already' }, ok('تم تسجيل الحضور بالفعل'), button('تمام', false, close)), check());
        return;
      }
      draw(personOf(p), ok('تم تسجيل الحضور'),
        h('div', { class: 'at-btns' }, button('تمام', true, close), button('تراجع', false, async () => {
          busy(true);
          const reply = await ask('POST', '/undo', { id: record.id });
          if (!reply.ok) { wrong(reply); return; }
          result = '';
          close();
        })), check());
    };
    const record = async p => {
      busy(true);
      const reply = await ask('POST', '/record', who.code ? { code: who.code } : { id: who.id });
      if (reply.ok) recorded(reply.person, reply.record, reply.already);
      else if (reply.code === 'network' && who.code) saved(p);
      else if (p) wrong(reply);
      else refused(reply);
    };

    /* no connection: kept on this phone, with the time of the scan */
    const saved = p => {
      const kept = enqueue(who.code);
      const head = p ? personOf(p) : h('div', { class: 'at-card__who' }, h('span', { class: 'at-card__ic' }, ic('wifi')), h('h1', { class: 'at-card__name' }, 'إنت من غير نت'));
      if (!kept) {
        draw(head, say('موبايلك مش قادر يحفظ التسجيل. اكتب الاسم عندك وسجّله لما النت يرجع.', true), h('div', { class: 'at-btns at-btns--one' }, button('تمام', true, close)));
        return;
      }
      result = 'saved';
      watchQueue();
      play('success');
      buzz([40, 60, 40]);
      draw(head, ok(kept.already ? 'محفوظ على موبايلك من شوية' : 'اتحفظ على موبايلك'), say('هيتبعت لوحده أول ما النت يرجع.'),
        h('div', { class: 'at-btns' }, button('تمام', true, close), button('تراجع', false, () => { unqueue(kept.item.id); result = ''; close(); })), check());
    };
    const offline = pass => {
      if (!pass || !pass.servant) { message('محتاج نت', 'وصّل النت وافتح الكود تاني.', button('تمام', true, close)); return; }
      if (!openNow(pass)) { message('التسجيل مقفول', 'التسجيل بيشتغل يوم الاجتماع بس، يوم ' + DAYS[pass.weekday] + '.', button('تمام', true, close)); return; }
      if (!who.code) { message('محتاج نت', 'التسجيل بالاسم محتاج نت. الكود بيشتغل من غيره.', button('تمام', true, close)); return; }
      if (autoOn()) { saved(null); return; }
      draw(h('div', { class: 'at-card__who' }, h('span', { class: 'at-card__ic' }, ic('wifi')), h('h1', { class: 'at-card__name' }, 'إنت من غير نت'),
        say('الاسم هيظهر لما النت يرجع. سجّل عادي، وهيتبعت لوحده.')),
      h('div', { class: 'at-btns' }, button('سجّل الحضور', true, () => saved(null)), button('تراجع', false, close)), check());
    };

    const refused = reply => {
      const pass = readPass();
      if (reply.code === 'network') offline(pass);
      else if (reply.code === 'session') {
        message('ده كود حضور', 'تسجيل الحضور للخدام. لو إنت خادم، سجّل دخولك الأول.', button('سجّل دخولك', true, () => goSignIn(ROOT)), button('تمام', false, close));
      }
      else if (reply.code === 'denied') {
        if (pass && who.code && pass.code === who.code) message('ده كود حضورك إنت', 'وريه للخادم وإنت داخل الاجتماع أو وإنت خارج.', button('تمام', true, close));
        else message('ده كود حضور', 'تسجيل الحضور للخدام بس.', button('تمام', true, close));
      }
      else message(reply.code === 'not_found' ? 'الكود مش معروف' : 'مقدرناش نسجّل', reply.message || FAIL, button('تمام', true, close));
    };

    async function start() {
      if (!session()) { refused({ code: 'session' }); return; }
      const pass = readPass();
      // records at once: one request, no card to read first
      if (who.code && autoOn() && pass && pass.servant && openNow(pass)) { await record(null); return; }
      const reply = await ask('POST', '/look', who.code ? { code: who.code } : { id: who.id });
      if (!reply.ok) { refused(reply); return; }
      if (!pass) refreshPass();
      if (reply.record) { recorded(reply.person, reply.record, true); return; }
      if (!reply.meetingDay) {
        if (reply.locked) buzz([40, 60, 40]);
        draw(personOf(reply.person), reply.locked ? h('p', { class: 'at-no', role: 'alert' }, ic('lock'), h('span', {}, reply.closed)) : say(reply.closed || 'التسجيل بيشتغل يوم الاجتماع بس، يوم ' + reply.meetingName + '.'), h('div', { class: 'at-btns at-btns--one' }, button('تمام', true, close)));
        return;
      }
      if (autoOn()) { await record(reply.person); return; }
      draw(personOf(reply.person), h('div', { class: 'at-btns' }, button('سجّل الحضور', true, () => record(reply.person)), button('تراجع', false, close)), check());
    }

    draw(h('div', { class: 'at-card__who at-card__wait', role: 'status' }, h('span', { class: 'at-spin' }), h('p', { class: 'at-say' }, 'لحظة واحدة…')));
    document.body.append(dialog);
    dialog.showModal();
    start().catch(error => { console.warn(error); refused({ message: FAIL }); });
  });
}
