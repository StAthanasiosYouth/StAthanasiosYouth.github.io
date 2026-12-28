/*
 * ATTENDANCE: what this device keeps, and the one way to talk to the server about it.
 *
 *   the pass    the member's own code (it never changes), with today's state: opens with no connection. Outside the
 *               service's age there is no code, only the words that say why; the last day is kept with it, so the code
 *               stops by itself even with no connection (the server refuses it anyway)
 *   the queue   a servant's scans made with no connection, each with the time it was really made. They are sent as
 *               soon as the connection is back while any page of the site is open; the server takes one row a person
 *               a day, so sending twice is harmless. The queue outlives a sign-out: it is a record nobody else has.
 */

import { readSession, readPass as keptPass, PASS_KEY } from '../account/link.js';
import { bookApiUrl } from '../page/book-config.js';

const QUEUE_KEY = 'athanasios.att.queue.v1';
const AUTO_KEY = 'athanasios.att.auto.v1';
const WAIT_MS = 9000;
export const CHANGED = 'athanasios:attendance';
export const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

export const codeOf = text => (/#att\/([a-z2-7]{16})$/.exec(String(text || '').trim()) || [])[1] || '';
export const linkOf = code => location.origin + '/#att/' + code;

const store = name => { try { return globalThis[name] || null; } catch { return null; } };
const local = () => store('localStorage');
const tab = () => store('sessionStorage');
export const session = () => readSession(local(), tab());
const changed = () => dispatchEvent(new Event(CHANGED));
// the meeting's day ends at 5 in the morning, as on the server: 1:00 on Monday still belongs to Sunday's meeting
const cairoDay = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(ms - 5 * 3600000));
export function readPass() {
  const pass = keptPass();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  return pass && pass.code && pass.closes && today >= pass.closes.on ? { ...pass, code: '', lock: { why: 'over', text: pass.closes.text } } : pass;
}
export const timeText = ms => new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
export const dayText = ms => new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ms));
/* open now, as far as this device knows: what the server said today, else the meeting's weekday */
export const openNow = pass => (typeof pass.open === 'boolean' && pass.day === cairoDay(Date.now()) ? pass.open
  : DAYS[pass.weekday] === undefined || new Date(cairoDay(Date.now()) + 'T12:00:00Z').getUTCDay() === pass.weekday);

/* the reply's body, or { ok: false, code: 'network' }: no answer in time is no connection */
export async function ask(method, path, body) {
  const saved = session();
  if (!saved) return { ok: false, code: 'session' };
  try {
    const res = await fetch(bookApiUrl() + '/v1/account/attendance' + path, {
      method, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(WAIT_MS) : undefined,
      headers: { authorization: 'Bearer ' + saved.token, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, ...(await res.json()) };
  }
  catch {
    return { ok: false, code: 'network' };
  }
}

export async function face(id) {
  const saved = session();
  try {
    const res = await fetch(bookApiUrl() + '/v1/account/attendance/face/' + encodeURIComponent(id), { headers: { authorization: 'Bearer ' + saved.token }, credentials: 'omit', cache: 'no-store' });
    return res.ok ? URL.createObjectURL(await res.blob()) : '';
  }
  catch {
    return '';
  }
}

/* the server's answer about me, kept. A shared device's stays in the tab, where its session is */
export async function refreshPass() {
  const saved = session();
  const reply = await ask('GET', '');
  const now = session();
  if (!reply.ok || !saved || !now || now.email !== saved.email) return reply;
  const pass = { email: saved.email, code: reply.code || '', lock: reply.lock || null, closes: reply.closes || null, name: reply.name, servant: reply.servant, weekday: reply.weekday, open: reply.meetingDay, today: reply.today, day: cairoDay(Date.now()), at: Date.now() };
  try {
    const shared = tab() && readSession(null, tab());
    (shared ? tab() : local()).setItem(PASS_KEY, JSON.stringify(pass));
  }
  catch { /* it shows now; with no storage it can't open later with no connection */ }
  changed();
  return { ...reply, pass };
}

/* recorded today, as far as this device knows */
export const doneToday = pass => (pass && pass.today && pass.day === cairoDay(Date.now()) ? pass.today : null);

/* ---------- «سجّل على طول»: this servant, this device ---------- */

export function autoOn() {
  const saved = session();
  try { return !!saved && local().getItem(AUTO_KEY) === saved.email; } catch { return false; }
}
export function setAuto(on) {
  const saved = session();
  try {
    if (on && saved) local().setItem(AUTO_KEY, saved.email);
    else local().removeItem(AUTO_KEY);
  }
  catch { /* it asks every time */ }
}

/* ---------- the queue ---------- */

function all() {
  try {
    const list = JSON.parse(local().getItem(QUEUE_KEY) || '[]');
    return Array.isArray(list) ? list.filter(x => x && /^[a-z2-7]{16}$/.test(x.code) && Number.isInteger(x.at)) : [];
  }
  catch {
    return [];
  }
}
/* false: the phone refused to keep it (the card must say so, never «saved») */
function write(list) {
  try {
    local().setItem(QUEUE_KEY, JSON.stringify(list));
  }
  catch {
    return false;
  }
  changed();
  return true;
}
export function queued() {
  const saved = session();
  return saved ? all().filter(x => x.by === saved.email) : [];
}
/* → { item, already } or null when the phone can't keep it */
export function enqueue(code, at = Date.now()) {
  const saved = session();
  if (!saved) return null;
  const list = all();
  const was = list.find(x => x.code === code && x.by === saved.email && !x.error && cairoDay(x.at) === cairoDay(at));
  if (was) return { item: was, already: true };
  const item = { id: 'q' + at.toString(36) + Math.random().toString(36).slice(2, 7), code, at, by: saved.email };
  return write([...list, item]) ? { item, already: false } : null;
}
export const unqueue = id => write(all().filter(x => x.id !== id));

let sending = null;
/* sends what waits, in order. A refusal that will never change stays in the list with its reason, for the servant to see */
export function flush() {
  sending ||= (async () => {
    let sent = 0;
    for (const item of queued().filter(x => !x.error)) {
      const reply = await ask('POST', '/record', { code: item.code, at: item.at });
      if (reply.ok) { unqueue(item.id); sent += 1; }
      else if (['not_found', 'not_allowed', 'denied', 'bad'].includes(reply.code)) write(all().map(x => (x.id === item.id ? { ...x, error: reply.message || 'السيرفر رفض التسجيل.' } : x)));
      else break;   // no connection, a pause, a session to renew: the rest waits
    }
    return sent;
  })().finally(() => { sending = null; });
  return sending;
}

let watching = false;
/* any page that calls this sends the queue: now, when the connection returns, when the page is looked at, and every half minute */
export function watchQueue() {
  if (watching) return;
  watching = true;
  const go = () => { if (navigator.onLine !== false && queued().some(x => !x.error)) flush(); };
  addEventListener('online', go);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  setInterval(() => { if (!document.hidden) go(); }, 30000);
  go();
}
