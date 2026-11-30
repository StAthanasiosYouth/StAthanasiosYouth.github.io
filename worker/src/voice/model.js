/*
 * «صوتك يهمنا» — the message model (docs/VOICE-MOVE-PLAN.md). The same rules as the old Apps Script app
 * (your-voice-matters: apps-script/Index.html validateItemClient / profilePhoneRequired, Code.gs validateItem_),
 * checked again here: the page's checks are only a convenience.
 *
 * One item per message. What each type needs:
 *   suggestion, positive  message; identity anonymous | named (named → the sender's name, phone optional)
 *   complaint, prayer     message; wantsContact no | yes (yes → name + phone)
 *   contact               contactMethod (+ contactAddress for a visit); name + phone; a note is optional
 *   followup              personName + personConsent (yes | not-sure); not-sure → the sender's name + phone
 *   participate           participationArea; name + phone; a note is optional
 *
 * Anything a type does not use is dropped, so an anonymous message can never carry a name or a phone.
 */

import { ApiError } from '../lib/http.js';

export const TYPES = ['suggestion', 'complaint', 'contact', 'followup', 'prayer', 'positive', 'participate'];
/* complaint and prayer are read with voice.private only */
export const PRIVATE_TYPES = ['complaint', 'prayer'];
export const STATUSES = ['new', 'seen', 'done', 'archived'];

export const TYPE_LABELS = {
  suggestion: 'رأي أو اقتراح', complaint: 'حاجة مضايقاني', contact: 'طلب تواصل', followup: 'شخص محتاج افتقاد',
  prayer: 'صلاة أو مشورة', positive: 'حاجة حلوة', participate: 'حابب أشارك أو أساعد'
};
export const METHODS = { whatsapp: 'واتساب', call: 'مكالمة', visit: 'زيارة', any: 'أي طريقة مناسبة' };
export const AREAS = {
  organization: 'تنظيم الاجتماع', activities: 'ألعاب وأنشطة', media: 'ميديا وتصوير', acting: 'تمثيل واسكتشات',
  music: 'ترانيم أو موسيقى', followup: 'افتقاد وتواصل', other: 'أي حاجة أقدر أساعد فيها'
};

export const LIMITS = { message: 4000, name: 80, address: 400, area: 120, details: 1500 };

const bad = (field, message) => new ApiError('invalid', 'voice', { field, message });

/* Arabic-Indic and Persian digits → 0-9 */
export function westernDigits(value) {
  return String(value == null ? '' : value)
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0));
}

/* trimmed, control characters out, newlines kept (≤ 2 in a row), clipped to `max` */
export function cleanText(value, max) {
  const s = String(value == null ? '' : value)
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s.length > max ? s.slice(0, max) : s;
}

const oneLine = (value, max) => cleanText(value, max).replace(/\s+/g, ' ');

/*
 * An Egyptian mobile → '01XXXXXXXXX', or null. Accepts 01…, +201…, 00201…, 201… and the old Sheet's
 * numbers that lost their 0 (1XXXXXXXXX); spaces, dashes and Arabic digits are fine.
 */
export function egyptPhone(value) {
  let s = westernDigits(value).replace(/[\s\-().]/g, '');
  if (!s) return null;
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('0020')) s = s.slice(4);
  else if (s.startsWith('20') && s.length === 12) s = s.slice(2);
  if (/^1[0125]\d{8}$/.test(s)) s = '0' + s;
  return /^01[0125]\d{8}$/.test(s) ? s : null;
}

function choice(value, allowed, field, message) {
  const v = String(value || '');
  if (!allowed.includes(v)) throw bad(field, message);
  return v;
}

function required(value, max, field, message) {
  const v = cleanText(value, max);
  if (!v) throw bad(field, message);
  return v;
}

/* whether the sender's name (and phone) are part of this item */
export function needsSender(item) {
  switch (item.type) {
    case 'suggestion': case 'positive': return item.identity === 'named' ? 'name' : '';
    case 'complaint': case 'prayer': return item.wantsContact === 'yes' ? 'phone' : '';
    case 'followup': return item.personConsent === 'not-sure' ? 'phone' : '';
    case 'contact': case 'participate': return 'phone';
    default: return '';
  }
}

/*
 * The page's body { type, profile: { name, phone }, … the old item's fields } → the row to store.
 * Throws ApiError('invalid', …, { field, message }) with the old app's own words.
 */
export function checkItem(body) {
  const b = body && typeof body === 'object' ? body : {};
  const type = choice(b.type, TYPES, 'type', 'اختار حاجة واحدة من الاختيارات.');
  const row = {
    type, identity: null, sender_name: null, sender_phone: null, wants_contact: null, contact_method: null, contact_address: null,
    person_name: null, person_phone: null, person_area: null, person_details: null, person_consent: null, participation_area: null, message: null
  };
  if (type === 'suggestion' || type === 'positive') {
    row.message = required(b.message, LIMITS.message, 'message', type === 'suggestion' ? 'اكتب رأيك أو اقتراحك.' : 'اكتب الحاجة الحلوة اللي حابب تشاركنا بيها.');
    row.identity = b.identity === 'named' ? 'named' : 'anonymous';
  }
  if (type === 'complaint' || type === 'prayer') {
    row.message = required(b.message, LIMITS.message, 'message', type === 'complaint' ? 'اكتب اللي مضايقك.' : 'اكتب حابب نصلي معاك عشان إيه.');
    row.wants_contact = b.wantsContact === 'yes' ? 'yes' : 'no';
  }
  if (type === 'contact') {
    row.contact_method = choice(b.contactMethod, Object.keys(METHODS), 'contactMethod', 'اختار تحب نتواصل معاك إزاي.');
    if (row.contact_method === 'visit') row.contact_address = required(b.contactAddress, LIMITS.address, 'contactAddress', 'اكتب عنوانك علشان الزيارة.');
    row.message = cleanText(b.message, LIMITS.message) || null;
  }
  if (type === 'followup') {
    row.person_name = oneLine(b.personName, LIMITS.name);
    if (!row.person_name) throw bad('personName', 'اكتب اسم الشخص.');
    const pp = cleanText(b.personPhone, 40);
    if (pp) {
      row.person_phone = egyptPhone(pp);
      if (!row.person_phone) throw bad('personPhone', 'رقم تليفون الشخص مش مظبوط. اكتبه زي 01XXXXXXXXX.');
    }
    row.person_area = oneLine(b.personArea, LIMITS.area) || null;
    row.person_details = cleanText(b.personDetails, LIMITS.details) || null;
    row.person_consent = choice(b.personConsent, ['yes', 'not-sure'], 'personConsent', 'قولنا هل الشخص عارف إنك بعتلنا بياناته.');
  }
  if (type === 'participate') {
    row.participation_area = choice(b.participationArea, Object.keys(AREAS), 'participationArea', 'اختار حابب تشارك في إيه.');
    row.message = cleanText(b.message, LIMITS.message) || null;
  }

  const need = needsSender({ type, identity: row.identity, wantsContact: row.wants_contact, personConsent: row.person_consent });
  if (need) {
    const p = b.profile && typeof b.profile === 'object' ? b.profile : {};
    row.sender_name = oneLine(p.name, LIMITS.name);
    if (!row.sender_name) throw bad('profileName', 'اكتب اسمك.');
    const raw = cleanText(p.phone, 40);
    if (raw) {
      row.sender_phone = egyptPhone(raw);
      if (!row.sender_phone) throw bad('profilePhone', 'رقم تليفونك مش مظبوط. اكتبه زي 01XXXXXXXXX أو +201XXXXXXXXX.');
    }
    else if (need === 'phone') throw bad('profilePhone', 'اكتب رقم تليفونك علشان نقدر نتواصل معاك.');
  }
  return row;
}

/* 'VOICE-20261005-163249-7E6F23C5' (Cairo time, like the old app's Submission ID) */
export function newRef(now, hex) {
  const parts = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(now)).forEach(p => { parts[p.type] = p.value; });
  return 'VOICE-' + parts.year + parts.month + parts.day + '-' + parts.hour + parts.minute + parts.second + '-' + String(hex).toUpperCase().slice(0, 8);
}

/* a stored row → what the admin reads */
export function messageView(r) {
  return {
    id: r.id, ref: r.ref, type: r.type, label: TYPE_LABELS[r.type] || r.type, createdMs: r.created_ms, status: r.status, source: r.source,
    anonymous: !r.sender_name, name: r.sender_name || '', phone: r.sender_phone || '',
    identity: r.identity || '', wantsContact: r.wants_contact || '', contactMethod: r.contact_method || '', contactMethodLabel: METHODS[r.contact_method] || '',
    contactAddress: r.contact_address || '', personName: r.person_name || '', personPhone: r.person_phone || '', personArea: r.person_area || '',
    personDetails: r.person_details || '', personConsent: r.person_consent || '', participationArea: r.participation_area || '',
    participationLabel: AREAS[r.participation_area] || '', message: r.message || '', note: r.note || '', handledBy: r.handled_by || '', handledMs: r.handled_ms || null
  };
}
