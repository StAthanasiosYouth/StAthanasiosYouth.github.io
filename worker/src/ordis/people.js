/*
 * ORDIS — who is responsible for what, and a button that reaches them (owner 2027-01-01): «مين مسؤول المسرح الأسود؟»
 * gets the names, «عايز أكلم فلان» gets a button. WhatsApp or a phone call, exactly as the admin registered it.
 *
 * Only what the site already publishes: the contact cards, a service page's team, a booking's servants. A servant whose
 * number the admin keeps private has none here, and Ordis says so. The brain never sees a number: it sees a key
 * (⟦who:p3⟧), and the button is made here.
 *
 *   directory(content, files)            → { list, mark(name) }   files: [{ kind: 'event'|'page', body }]
 *   contactCard(reply, { said, list, named }) → { text, card }    card.people: [{ name, role, href, way }]
 */
import { norm } from './cheat.js';

const WA = /^https:\/\/(?:wa\.me|api\.whatsapp\.com)\/[\w\-./?=&%+~]{1,600}$/;
const TEL = /^tel:\+?\d{8,15}$/;
const MOST = 6;
const t = (x, n) => String(x == null ? '' : x).replace(/[⟦⟧]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const wayOf = href => WA.test(href) ? 'whatsapp' : TEL.test(href) ? 'call' : '';

export function directory(content, files = []) {
  const list = [];
  const add = (key, name, role, of, href) => {
    name = t(name, 40);
    const way = wayOf(String(href || ''));
    if (!name || !way) return;
    const same = list.find(p => norm(p.name) === norm(name) && p.href.split('?')[0] === String(href).split('?')[0]);
    if (same) { if (of && !same.of.includes(of)) same.of.push(of); return; }
    list.push({ key: key || 'p' + (list.length + 1), name, role: t(role, 40), of: of ? [of] : [], href: String(href), way });
  };
  for (const c of (content && content.contacts) || []) {
    if (!c || c.hidden) continue;
    add(c.kind === 'support' && !list.some(p => p.key === 'support') ? 'support' : c.kind === 'service' && !list.some(p => p.key === 'leader') ? 'leader' : '', c.name, c.role, '', c.action && c.action.href);
  }
  for (const { kind, body: d } of files) {
    if (!d || d.withdrawn || d.hidden) continue;
    const of = t(d.title, 50);
    const people = kind === 'page' ? (d.team && d.team.people) || [] : ((d.booking || {}).servants || []);
    for (const p of people) if (p) add('', p.name, p.role || (kind === 'event' ? 'خادم الحجز' : ''), of, p.wa);
  }
  return list;
}

/* a name as the brain reads it: with its key when there is a button for it */
export function markOf(list, name) {
  const p = list.find(x => norm(x.name) === norm(name));
  return t(name, 40) + (p ? ' ⟦who:' + p.key + '⟧' : ' (رقمه مش منشور على الموقع)');
}

const REACH = /(?:^| )(?:رقم|رقمه|رقمها|رقمهم|ارقام|نمره|نمرته|نمرتها|اكلم|اكلمه|اكلمها|اكلمهم|اكلمكم|اتواصل|تواصل|واتساب|واتس|الواتس|الواتساب|اتصل|اتصال|اراسل|ابعتله|ابعتلها|اوصل ل\S*|اوصله|اوصلها|مكالمه)(?: |$)/;
const SUPPORT = /(?:^| )(?:ال|لل)?(?:دعم|دعم الفني|مبرمج|مطور)(?: |$)/;
const LEADER = /(?:^| )(?:ل|ب)?ام(?:ين|ينة|ينه) (?:ال)?(?:خدمه|خدمة|اسره|اجتماع)(?: |$)/;

export const wantsPerson = said => REACH.test(norm(said));

/* ⟦who:key⟧ in the reply, and the plain cases the brain forgot: the person asked for somebody and got no button */
export function contactCard(reply, { said = '', list = [], named = false } = {}) {
  const keys = [];
  const take = p => { if (p && !keys.includes(p.key) && keys.length < MOST) keys.push(p.key); };
  const text = String(reply).replace(/⟦\s*who:([\w-]{1,20})\s*⟧/g, (_, k) => { take(list.find(p => p.key === k)); return ''; });
  if (!keys.length && wantsPerson(said)) {
    const q = ' ' + norm(said) + ' ', r = ' ' + norm(text) + ' ';
    const others = list.filter(p => p.key !== 'support');
    const full = others.filter(p => q.includes(' ' + norm(p.name) + ' '));
    const first = others.filter(p => new RegExp(' ل?' + norm(p.name).split(' ')[0] + ' ').test(q));
    (full.length ? full : first).forEach(take);
    if (!keys.length && SUPPORT.test(q)) take(list.find(p => p.key === 'support'));
    if (!keys.length && LEADER.test(q)) take(list.find(p => p.key === 'leader'));
    if (!keys.length) others.filter(p => r.includes(' ' + norm(p.name) + ' ')).forEach(take);
  }
  if (!keys.length) return { text, card: null };
  const people = keys.map(k => list.find(p => p.key === k)).map(p => {
    const support = p.key === 'support' && !named;
    return { name: support ? 'الدعم الفني' : p.name, role: support ? 'لأي مشكلة في الموقع أو الحساب' : p.role || p.of.slice(0, 2).join('، '), href: p.href, way: p.way };
  });
  const calls = people.every(p => p.way === 'call'), chats = people.every(p => p.way === 'whatsapp');
  return { text, card: { kind: 'people', title: people.length > 1 ? 'تحب تكلم مين؟' : 'كلّمه على طول', sub: chats ? 'الزرار بيفتح واتساب' : calls ? 'الزرار بيتصل بالرقم' : 'واتساب أو مكالمة', people } };
}
