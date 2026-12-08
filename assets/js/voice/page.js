/**
 * «صوتك يهمنا» — the page /your-voice-matters/ (docs/VOICE-MOVE-PLAN.md). The old Apps Script app
 * (your-voice-matters: apps-script/Index.html) moved into the site, with its flow and its words:
 *
 *   a short welcome → «حابب تقولنا إيه؟» and the 7 cards (one at a time) → «بياناتك» only when the
 *   chosen item needs them → the item's own form → the «مش روبوت» check → «إرسال» → the type's
 *   celebration → «عندك حاجة تانية؟» yes (back to the cards, the details kept) / no (the thank-you).
 *
 * It sends to the Worker (POST /v1/voice/submit, worker/src/voice/public.js), which checks it all again.
 * The name and phone are kept in memory for this visit only (never stored on the device). An anonymous
 * item sends no name and no phone at all. While VOICE_MODULE is off the page says it is closed.
 */

import { h } from '../dom.js';
import { bookApiUrl } from '../page/book-config.js';
import { mountTurnstile, SITE_KEY } from '../page/turnstile.js';
import { sounds } from './sounds.js';
import { soundToggle, uiSounds } from '../ui-sound.js';
import { ICONS, HEART } from './icons.js';
import { celebrate, quiet } from './fx.js';

const SERVICE = 'أسرة البابا أثناسيوس الرسولي لخدمة الشباب – سفاجا';

const TYPES = [
  { type: 'suggestion', title: 'عندي رأي أو اقتراح', line: 'فكرة جديدة أو حاجة شايف إننا ممكن نطورها.' },
  { type: 'complaint', title: 'في حاجة مضايقاني', line: 'موقف أو حاجة حصلت وحابب توصلها لينا.' },
  { type: 'contact', title: 'محتاج حد من الخدمة يتواصل معايا', line: 'مكالمة، واتساب أو افتقاد من حد من الخدمة.' },
  { type: 'followup', title: 'في شخص محتاج نفتقده', line: 'حد تعرفه ونفسك يكون معانا أو نطمن عليه.' },
  { type: 'prayer', title: 'محتاج صلاة أو مشورة', line: 'حاجة حابب نصلي معاك عشانها أو تتكلم مع حد فيها.' },
  { type: 'positive', title: 'حابب أقول حاجة حلوة', line: 'تشجيع، حاجة عجبتك أو موقف حلو حابب تشاركه.' },
  { type: 'participate', title: 'حابب أشارك أو أساعد', line: 'لو نفسك تشارك بموهبتك أو تساعد في حاجة في الاجتماع.' }
];

/* the old app's popups (CELEBRATIONS): the effect, the sound and the words fit what was sent */
const DONE = {
  suggestion: { effect: 'confetti', sound: 'joy', title: 'فكرتك وصلتنا!', text: 'شكرًا على اقتراحك. هنقعد عليه سوا ونشوف إزاي نطوّر بيه الاجتماع.' },
  complaint: { effect: 'calm', sound: 'gentle', title: 'كلامك وصلنا', text: 'آسفين إن في حاجة ضايقتك. كلامك هيتسمع باهتمام وخصوصية، وإنت مش لوحدك.' },
  contact: { effect: 'ripple', sound: 'joy', title: 'طلبك وصلنا', text: 'حد من الخدمة هيتواصل معاك في أقرب وقت.' },
  followup: { effect: 'hearts', sound: 'gentle', title: 'شكرًا إنك فاكر إخواتك', text: 'هنطمن عليه ونحاول نتواصل معاه قريب.' },
  prayer: { effect: 'embers', sound: 'gentle', title: 'طلبك وصلنا', text: 'إحنا بنصلي معاك ومن أجلك. ربنا يسمع ويستجيب.' },
  positive: { effect: 'heartBurst', sound: 'joy', title: 'كلامك فرّحنا!', text: 'شكرًا على كلامك الحلو، ده بيشجعنا نكمل ونعمل أحسن.' },
  participate: { effect: 'stars', sound: 'joy', title: 'أهلًا بيك معانا!', text: 'مبسوطين إنك عايز تشارك. هنتواصل معاك قريب علشان نرتب سوا.' }
};

const METHODS = [['whatsapp', 'واتساب'], ['call', 'مكالمة'], ['visit', 'زيارة'], ['any', 'أي طريقة مناسبة']];
const AREAS = [['organization', 'تنظيم الاجتماع'], ['activities', 'ألعاب وأنشطة'], ['media', 'ميديا وتصوير'], ['acting', 'تمثيل واسكتشات'],
  ['music', 'ترانيم أو موسيقى'], ['followup', 'افتقاد وتواصل'], ['other', 'أي حاجة أقدر أساعد فيها']];

const LIMITS = { message: 4000, name: 80, address: 400, area: 120, details: 1500 };

const parser = document.createElement('template');
function svg(body, cls = 'vm-icon') {
  parser.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
  return parser.content.firstElementChild;
}

/* ---------- the phone (the old app's analyzeEgyptPhone, same as worker/src/voice/model.js egyptPhone) ---------- */

function westernDigits(value) {
  return String(value || '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0));
}

export function egyptPhone(value) {
  let s = westernDigits(value).replace(/[\s\-().]/g, '');
  if (!s) return null;
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('0020')) s = s.slice(4);
  else if (s.startsWith('20') && s.length === 12) s = s.slice(2);
  if (/^1[0125]\d{8}$/.test(s)) s = '0' + s;
  return /^01[0125]\d{8}$/.test(s) ? s : null;
}

/* ---------- the API ---------- */

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function call(path, { method = 'GET', json = null } = {}) {
  const base = bookApiUrl();
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let reply = null;
    try {
      const res = await fetch(base + path, {
        method, headers: json ? { 'Content-Type': 'application/json' } : {}, body: json ? JSON.stringify(json) : null,
        credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors'
      });
      status = res.status;
      try { reply = await res.json(); } catch { reply = null; }
    } catch { status = 0; }
    const again = !status || status >= 500 || (reply && reply.code === 'busy');
    if (again && attempt < 2) { await wait(attempt ? 1800 : 700); continue; }
    if (reply && reply.ok === false) return reply;
    if (again || !reply) return { ok: false, code: 'network' };
    return { ...reply, ok: true };
  }
}

function randomKey() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return 'vm-' + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- the page ---------- */

const app = document.getElementById('vm-app');
const live = document.getElementById('vm-live');

const state = {
  type: '',
  profile: { name: '', phone: '' },
  key: '',
  sending: false,
  siteKey: null,
  captcha: null
};

const announce = text => { if (live) { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 30); } };

function field(label, control, { required = false, hint = '', id } = {}) {
  const err = h('p', { class: 'bk-field__err', id: id + '-err', hidden: true });
  control.id = id;
  control.setAttribute('aria-describedby', id + '-err');
  return h('div', { class: 'bk-field', dataset: { field: id } },
    h('label', { class: 'bk-field__label', for: id }, label, required ? h('span', { class: 'vm-req', 'aria-hidden': 'true' }, ' *') : null),
    hint ? h('p', { class: 'bk-field__hint' }, hint) : null,
    control, err);
}

const input = (attrs = {}) => h('input', { class: 'bk-input', type: 'text', ...attrs });
const textarea = (attrs = {}) => h('textarea', { class: 'bk-input bk-textarea', ...attrs });
/* a short list as chips (radios): one tap, everything in sight (the old app's custom drop-downs, simpler on a phone) */
function chips(name, list, value, onChange) {
  return h('div', { class: 'vm-chips', role: 'radiogroup' }, ...list.map(([v, l]) => h('label', { class: 'vm-chip' },
    h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => { sounds.option(); onChange(v); } }),
    h('span', {}, l))));
}

/* a pair of choices as the site's pick cards (radios) */
function choices(name, list, value, onChange) {
  return h('div', { class: 'vm-choices', role: 'radiogroup' }, ...list.map(([v, l]) => h('label', { class: 'bk-pick vm-choice' },
    h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => { sounds.option(); onChange(v); } }),
    h('span', { class: 'vm-choice__dot', 'aria-hidden': 'true' }),
    h('span', { class: 'vm-choice__label' }, l))));
}

/* each type's form: its fields, and what it sends */
const forms = {};
const values = {};

function resetValues() {
  Object.assign(values, {
    message: '', identity: 'anonymous', wantsContact: 'no', contactMethod: '', contactAddress: '',
    personName: '', personPhone: '', personArea: '', personDetails: '', personConsent: '', participationArea: ''
  });
}
resetValues();

/* whether the sender's name / phone are needed now (the old app's profileReasons / profilePhoneRequired) */
function senderNeed() {
  switch (state.type) {
    case 'suggestion': case 'positive': return values.identity === 'named' ? 'name' : '';
    case 'complaint': case 'prayer': return values.wantsContact === 'yes' ? 'phone' : '';
    case 'followup': return values.personConsent === 'not-sure' ? 'phone' : '';
    case 'contact': case 'participate': return 'phone';
    default: return '';
  }
}

const bind = (el, key) => { el.value = values[key] || ''; el.addEventListener('input', () => { values[key] = el.value; clearErr(el.id); }); return el; };

function buildForm(type) {
  const t = TYPES.find(x => x.type === type);
  const parts = [];
  const notice = text => h('p', { class: 'vm-notice' }, svg('<path class="duo" d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/>', 'vm-icon vm-notice__icon'), h('span', {}, text));
  if (type === 'suggestion' || type === 'positive') {
    parts.push(field(type === 'suggestion' ? 'إيه الحاجة اللي حابب نضيفها أو نطورها؟' : 'قولنا الحاجة الحلوة اللي حابب تشاركنا بيها',
      bind(textarea({ maxlength: LIMITS.message, placeholder: type === 'suggestion' ? 'اكتب رأيك أو اقتراحك...' : 'حاجة عجبتك، موقف، كلمة تشجيع...' }), 'message'), { required: true, id: 'vm-message' }));
    parts.push(h('div', { class: 'bk-field' }, h('p', { class: 'bk-field__label' }, type === 'suggestion' ? 'تحب نعرف مين صاحب الاقتراح؟' : 'تحب نعرف مين صاحب الرسالة؟'),
      choices('identity', [['anonymous', 'من غير اسم'], ['named', 'أحب أسيب اسمي']], values.identity, v => { values.identity = v; syncProfile(); })));
  }
  if (type === 'complaint') {
    parts.push(notice('مش لازم تقولنا اسمك. اكتب براحتك وكلامك هنتعامل معاه باهتمام وخصوصية قدر الإمكان.'));
    parts.push(field('إيه اللي مضايقك؟', bind(textarea({ maxlength: LIMITS.message, placeholder: 'اكتب اللي حابب توصلهولنا...' }), 'message'), { required: true, id: 'vm-message' }));
    parts.push(h('div', { class: 'bk-field' }, h('p', { class: 'bk-field__label' }, 'تحب حد من الخدمة يتواصل معاك؟'),
      choices('wantsContact', [['no', 'لأ، بس حبيت أوصل الكلام'], ['yes', 'أيوه، ياريت']], values.wantsContact, v => { values.wantsContact = v; syncProfile(); })));
  }
  if (type === 'contact') {
    parts.push(notice('هنستخدم بياناتك المكتوبة فوق للتواصل معاك.'));
    const address = field('عنوانك', bind(textarea({ class: 'bk-input bk-textarea vm-short', maxlength: LIMITS.address, autocomplete: 'street-address', placeholder: 'المنطقة، الشارع، رقم العمارة والدور، أو أي علامة مميزة...' }), 'contactAddress'), { required: true, id: 'vm-contactAddress' });
    address.hidden = values.contactMethod !== 'visit';
    const method = chips('contactMethod', METHODS, values.contactMethod, v => { values.contactMethod = v; address.hidden = v !== 'visit'; if (v === 'visit') address.classList.add('vm-in'); clearErr('vm-contactMethod'); });
    parts.push(field('تحب نتواصل معاك إزاي؟', method, { required: true, id: 'vm-contactMethod' }), address);
    parts.push(field('في حاجة تحب تقولها قبل ما نتواصل معاك؟', bind(textarea({ maxlength: LIMITS.message, placeholder: 'اختياري...' }), 'message'), { id: 'vm-message' }));
  }
  if (type === 'followup') {
    parts.push(h('div', { class: 'vm-row' },
      field('اسم الشخص', bind(input({ maxlength: LIMITS.name, autocomplete: 'off' }), 'personName'), { required: true, id: 'vm-personName' }),
      field('رقم تليفونه', bind(input({ type: 'tel', inputmode: 'tel', dir: 'ltr', class: 'bk-input bk-input--ltr', placeholder: '01XXXXXXXXX', autocomplete: 'off' }), 'personPhone'), { id: 'vm-personPhone' })));
    parts.push(field('المنطقة / مكان السكن', bind(input({ maxlength: LIMITS.area, placeholder: 'اختياري' }), 'personArea'), { id: 'vm-personArea' }));
    parts.push(field('في حاجة تساعدنا نتواصل معاه؟', bind(textarea({ maxlength: LIMITS.details, placeholder: 'مثلًا: كان بييجي الاجتماع قبل كده...' }), 'personDetails'), { id: 'vm-personDetails' }));
    const unsure = h('p', { class: 'vm-notice', hidden: values.personConsent !== 'not-sure' }, 'بما إنك مش متأكد، هنستخدم بياناتك اللي فوق ونتواصل معاك إنت الأول.');
    const consent = h('div', { class: 'bk-field', id: 'vm-personConsent', dataset: { field: 'vm-personConsent' } },
      h('p', { class: 'bk-field__label' }, 'هل الشخص عارف إنك بعتلنا بياناته؟', h('span', { class: 'vm-req', 'aria-hidden': 'true' }, ' *')),
      choices('personConsent', [['yes', 'أيوه'], ['not-sure', 'مش متأكد']], values.personConsent, v => { values.personConsent = v; unsure.hidden = v !== 'not-sure'; clearErr('vm-personConsent'); syncProfile(); }),
      h('p', { class: 'bk-field__err', id: 'vm-personConsent-err', hidden: true }));
    parts.push(consent, unsure);
  }
  if (type === 'prayer') {
    parts.push(field('حابب نصلي معاك عشان إيه أو محتاج تتكلم في إيه؟', bind(textarea({ maxlength: LIMITS.message, placeholder: 'اكتب براحتك...' }), 'message'), { required: true, id: 'vm-message' }));
    parts.push(h('div', { class: 'bk-field' }, h('p', { class: 'bk-field__label' }, 'تحب حد من الخدمة يتواصل معاك؟'),
      choices('wantsContact', [['no', 'لأ، طلب صلاة فقط'], ['yes', 'أيوه، أحب أتكلم مع حد']], values.wantsContact, v => { values.wantsContact = v; syncProfile(); })));
  }
  if (type === 'participate') {
    parts.push(notice('لو عندك موهبة أو نفسك تدخل معانا في حاجة، قولنا. وهنستخدم بياناتك اللي فوق علشان نتواصل معاك.'));
    const area = chips('participationArea', AREAS, values.participationArea, v => { values.participationArea = v; clearErr('vm-participationArea'); });
    parts.push(field('حابب تشارك في إيه؟', area, { required: true, id: 'vm-participationArea' }));
    parts.push(field('حابب تقولنا حاجة عن اللي تقدر تساعد فيه؟', bind(textarea({ maxlength: LIMITS.message, placeholder: 'اختياري...' }), 'message'), { id: 'vm-message' }));
  }
  return h('section', { class: 'vm-form', 'aria-labelledby': 'vm-form-title' },
    h('div', { class: 'vm-form__head' },
      h('h2', { class: 'vm-form__title', id: 'vm-form-title' }, h('span', { class: 'vm-form__icon' }, svg(ICONS[type])), t.title),
      h('button', { class: 'vm-link', type: 'button', 'data-quiet': '', onclick: () => { sounds.remove(); choose(''); } }, 'إلغاء الاختيار')),
    ...parts);
}

/* ---------- the profile (name + phone), only when needed ---------- */

let profileBox = null;
function buildProfile() {
  const name = input({ maxlength: LIMITS.name, autocomplete: 'name', placeholder: 'اكتب اسمك' });
  name.value = state.profile.name;
  name.addEventListener('input', () => { state.profile.name = name.value; clearErr('vm-profileName'); });
  const phone = input({ type: 'tel', inputmode: 'tel', dir: 'ltr', class: 'bk-input bk-input--ltr', autocomplete: 'tel', placeholder: '01XXXXXXXXX' });
  phone.value = state.profile.phone;
  phone.addEventListener('input', () => { state.profile.phone = phone.value; clearErr('vm-profilePhone'); });
  const phoneField = field('رقم تليفونك', phone, { required: true, id: 'vm-profilePhone' });
  profileBox = h('section', { class: 'vm-profile', 'aria-labelledby': 'vm-profile-title' },
    h('p', { class: 'vm-badge' }, svg('<circle class="duo" cx="12" cy="8" r="4"/><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', 'vm-icon vm-badge__icon'), 'بياناتك'),
    h('h2', { class: 'vm-profile__title', id: 'vm-profile-title' }, 'اكتب بياناتك مرة واحدة بس'),
    h('p', { class: 'vm-profile__text' }, 'هنستخدمها علشان نتواصل معاك في الحاجة اللي اخترتها، وبتفضل مكتوبة لو بعت حاجة تانية في نفس الزيارة.'),
    h('div', { class: 'vm-row' }, field('اسمك', name, { required: true, id: 'vm-profileName' }), phoneField));
  profileBox.phoneField = phoneField;
  return profileBox;
}

function syncProfile() {
  if (!profileBox) return;
  const need = senderNeed();
  profileBox.hidden = !need;
  const star = profileBox.phoneField.querySelector('.vm-req');
  if (star) star.hidden = need !== 'phone';
  profileBox.phoneField.querySelector('.bk-field__label').firstChild.textContent = need === 'phone' ? 'رقم تليفونك' : 'رقم تليفونك (اختياري)';
}

/* ---------- errors ---------- */

function clearErr(id) {
  const err = document.getElementById(id + '-err');
  if (err) { err.hidden = true; err.textContent = ''; }
  const ctl = document.getElementById(id);
  if (ctl) ctl.removeAttribute('aria-invalid');
}

function showErr(id, message) {
  const err = document.getElementById(id + '-err');
  const ctl = document.getElementById(id);
  if (!err) { alertBox(message); return; }
  err.textContent = message;
  err.hidden = false;
  if (ctl) {
    ctl.setAttribute('aria-invalid', 'true');
    ctl.scrollIntoView({ behavior: quiet() ? 'auto' : 'smooth', block: 'center' });
    const focusable = ctl.matches('input, textarea, select') ? ctl : ctl.querySelector('input');
    if (focusable) focusable.focus({ preventScroll: true });
  }
  announce(message);
}

let alertEl = null;
function alertBox(message, tone = 'error') {
  if (!alertEl) return;
  alertEl.textContent = message || '';
  alertEl.dataset.tone = tone;
  alertEl.hidden = !message;
  if (message) announce(message);
}

/* the page's own check (the Worker checks again); → [id, message] or null */
function check() {
  const need = senderNeed();
  const msgRequired = ['suggestion', 'complaint', 'prayer', 'positive'].includes(state.type);
  if (msgRequired && !values.message.trim()) {
    return ['vm-message', { suggestion: 'اكتب رأيك أو اقتراحك.', complaint: 'اكتب اللي مضايقك.', prayer: 'اكتب حابب نصلي معاك عشان إيه.', positive: 'اكتب الحاجة الحلوة اللي حابب تشاركنا بيها.' }[state.type]];
  }
  if (state.type === 'contact') {
    if (!values.contactMethod) return ['vm-contactMethod', 'اختار تحب نتواصل معاك إزاي.'];
    if (values.contactMethod === 'visit' && !values.contactAddress.trim()) return ['vm-contactAddress', 'اكتب عنوانك علشان الزيارة.'];
  }
  if (state.type === 'followup') {
    if (!values.personName.trim()) return ['vm-personName', 'اكتب اسم الشخص.'];
    if (values.personPhone.trim() && !egyptPhone(values.personPhone)) return ['vm-personPhone', 'رقم تليفون الشخص مش مظبوط. اكتبه زي 01XXXXXXXXX.'];
    if (!values.personConsent) return ['vm-personConsent', 'قولنا هل الشخص عارف إنك بعتلنا بياناته.'];
  }
  if (state.type === 'participate' && !values.participationArea) return ['vm-participationArea', 'اختار حابب تشارك في إيه.'];
  if (need) {
    if (!state.profile.name.trim()) return ['vm-profileName', 'اكتب اسمك.'];
    const p = state.profile.phone.trim();
    if (p && !egyptPhone(p)) return ['vm-profilePhone', 'رقم تليفونك مش مظبوط. اكتبه زي 01XXXXXXXXX أو +201XXXXXXXXX.'];
    if (!p && need === 'phone') return ['vm-profilePhone', 'اكتب رقم تليفونك علشان نقدر نتواصل معاك.'];
  }
  return null;
}

/* ---------- the parts of the page ---------- */

let cardsBox = null;
let formSlot = null;
let sendBox = null;
let sendBtn = null;
let captchaBox = null;
let countEl = null;

function choose(type) {
  if (type && type !== state.type) sounds.card(type, true);
  state.type = type;
  state.key = '';
  alertBox('');
  for (const card of cardsBox.querySelectorAll('.vm-card')) {
    const on = card.dataset.type === type;
    card.setAttribute('aria-checked', String(on));
    card.tabIndex = on || (!type && card === cardsBox.firstElementChild) ? 0 : -1;
  }
  cardsBox.closest('.vm-work').toggleAttribute('data-chosen', !!type);
  countEl.textContent = type ? 'اخترت: ' + TYPES.find(t => t.type === type).title : 'لسه مخترتش حاجة';
  formSlot.replaceChildren(type ? buildForm(type) : '');
  sendBox.hidden = !type;
  syncProfile();
  if (type) {
    ensureCaptcha();
    const target = profileBox.hidden ? formSlot : profileBox;
    requestAnimationFrame(() => target.scrollIntoView({ behavior: quiet() ? 'auto' : 'smooth', block: 'start' }));
  }
}

function buildCards() {
  cardsBox = h('div', { class: 'vm-cards', role: 'radiogroup', 'aria-label': 'حابب تقولنا إيه؟' },
    ...TYPES.map((t, i) => h('button', {
      class: 'vm-card', type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t.title + '. ' + t.line, tabindex: i ? '-1' : '0', dataset: { type: t.type, quiet: '' },
      onclick: () => choose(t.type),
      onkeydown: event => {
        const keys = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 };
        if (!(event.key in keys)) return;
        event.preventDefault();
        const list = [...cardsBox.children];
        const next = list[(list.indexOf(event.currentTarget) + keys[event.key] + list.length) % list.length];
        next.focus();
        choose(next.dataset.type);
      }
    },
      h('span', { class: 'vm-card__check', 'aria-hidden': 'true' }),
      h('span', { class: 'vm-card__icon' }, svg(ICONS[t.type])),
      h('span', { class: 'vm-card__text' }, h('b', { class: 'vm-card__title' }, t.title), h('span', { class: 'vm-card__line' }, t.line)))));
  [...cardsBox.children].forEach((card, i) => card.style.setProperty('--i', String(i)));
  return cardsBox;
}

function ensureCaptcha() {
  if (state.captcha || !state.siteKey || !captchaBox) return;
  captchaBox.hidden = false;
  state.captcha = mountTurnstile(captchaBox, state.siteKey, {
    action: 'voice',
    onChange: () => {},
    onError: () => alertBox('علامة «مش روبوت» مقدرتش تفتح. حدّث الصفحة وجرّب تاني.')
  });
}

function bodyOf() {
  const need = senderNeed();
  const v = values;
  return {
    requestKey: state.key,
    turnstile: state.captcha ? state.captcha.token() : '',
    type: state.type,
    profile: need ? { name: state.profile.name.trim(), phone: state.profile.phone.trim() } : {},
    message: v.message, identity: v.identity, wantsContact: v.wantsContact, contactMethod: v.contactMethod,
    contactAddress: v.contactMethod === 'visit' ? v.contactAddress : '', personName: v.personName, personPhone: v.personPhone,
    personArea: v.personArea, personDetails: v.personDetails, personConsent: v.personConsent, participationArea: v.participationArea
  };
}

const FIELD_IDS = {
  message: 'vm-message', contactMethod: 'vm-contactMethod', contactAddress: 'vm-contactAddress', personName: 'vm-personName', personPhone: 'vm-personPhone',
  personConsent: 'vm-personConsent', participationArea: 'vm-participationArea', profileName: 'vm-profileName', profilePhone: 'vm-profilePhone'
};

async function send() {
  if (state.sending || !state.type) return;
  alertBox('');
  const problem = check();
  if (problem) { sounds.nope(); showErr(problem[0], problem[1]); return; }
  if (state.siteKey && state.captcha && !state.captcha.token()) {
    alertBox('كمّل علامة «مش روبوت» الأول، وبعدين دوس «إرسال».', 'info');
    captchaBox.scrollIntoView({ behavior: quiet() ? 'auto' : 'smooth', block: 'center' });
    return;
  }
  if (!state.key) state.key = randomKey();
  sounds.submit();
  state.sending = true;
  sendBtn.disabled = true;
  sendBtn.textContent = 'جاري الإرسال...';
  const type = state.type;
  const reply = await call('/v1/voice/submit', { method: 'POST', json: bodyOf() });
  state.sending = false;
  sendBtn.disabled = false;
  sendBtn.textContent = 'إرسال';
  if (reply.ok) { celebrateSent(type); return; }
  if (state.captcha) state.captcha.reset();
  if (reply.code === 'invalid' && FIELD_IDS[reply.field]) { state.key = ''; showErr(FIELD_IDS[reply.field], reply.message || 'في بيانات محتاجة تتصلح.'); return; }
  if (reply.code === 'invalid' || reply.code === 'bad') state.key = '';
  const words = {
    network: 'مقدرناش نوصل للسيرفر. اتأكد من النت وجرّب تاني.',
    rate: 'بعت كتير في وقت قصير. استنى دقيقة وجرّب تاني.',
    turnstile: 'محتاجين نتأكد إنك مش روبوت. كمّل العلامة وابعت تاني.',
    disabled: 'صوتك يهمنا مقفول دلوقتي. جرّب تاني بعد شوية.'
  };
  sounds.nope();
  alertBox(words[reply.code] || reply.message || 'حصل خطأ أثناء الإرسال. جرّب تاني.');
}

/* ---------- after sending: the type's popup, then «عندك حاجة تانية؟» ---------- */

function celebrateSent(type) {
  const d = DONE[type];
  const fx = h('div', { class: 'vm-fx', 'aria-hidden': 'true' });
  const icon = h('span', { class: 'vm-done__icon vm-done__icon--' + type }, svg(ICONS[type]));
  const yes = h('button', { class: 'btn btn--primary', type: 'button' }, 'أيوه');
  const no = h('button', { class: 'btn', type: 'button' }, 'لأ، كده تمام');
  const dialog = h('dialog', { class: 'vm-done', 'aria-labelledby': 'vm-done-title', 'aria-describedby': 'vm-done-text' },
    fx,
    h('div', { class: 'vm-done__card' },
      icon,
      h('h2', { class: 'vm-done__title', id: 'vm-done-title' }, d.title),
      h('p', { class: 'vm-done__text', id: 'vm-done-text' }, d.text),
      h('p', { class: 'vm-done__ask' }, 'عندك حاجة تانية حابب تقولهالنا؟'),
      h('div', { class: 'bk-actions' }, yes, no)));
  document.body.appendChild(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('cancel', event => { event.preventDefault(); again(); });
  dialog.showModal();
  sounds[d.sound]();
  announce(d.title + '. ' + d.text);
  requestAnimationFrame(() => {
    const r = icon.getBoundingClientRect();
    const box = fx.getBoundingClientRect();
    celebrate(fx, d.effect, { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, r: r.width / 2 });
  });
  function again() {
    dialog.close();
    resetValues();
    state.key = '';
    choose('');
    cardsBox.scrollIntoView({ behavior: quiet() ? 'auto' : 'smooth', block: 'center' });
    const first = cardsBox.firstElementChild;
    if (first) first.focus({ preventScroll: true });
  }
  yes.addEventListener('click', again);
  no.addEventListener('click', () => { dialog.close(); thanks(); });
  yes.focus();
}

function thanks() {
  if (state.captcha) { state.captcha.remove(); state.captcha = null; }
  app.replaceChildren(hero(), h('section', { class: 'vm-thanks', tabindex: '-1' },
    h('span', { class: 'vm-thanks__heart' }, svg(HEART, 'vm-icon vm-icon--heart')),
    h('h1', { class: 'vm-thanks__title' }, 'وصلت لنا رسالتك'),
    h('p', { class: 'vm-thanks__text' }, 'شكرًا إنك شاركتنا. صوتك فعلًا بيفرق معانا.'),
    h('div', { class: 'bk-actions' },
      h('button', { class: 'btn btn--primary', type: 'button', onclick: () => { resetValues(); render(); } }, 'إرسال حاجة تانية'),
      h('a', { class: 'btn', href: '../' }, 'ارجع للموقع'))));
  app.querySelector('.vm-thanks').focus();
  window.scrollTo({ top: 0, behavior: quiet() ? 'auto' : 'smooth' });
}

/* ---------- the whole page ---------- */

/* the cover: the service's own banner (the old app's), framed, a slow light sweeping over it */
function hero() {
  return h('header', { class: 'vm-hero' },
    h('h1', { class: 'visually-hidden' }, 'صوتك يهمنا'),
    h('figure', { class: 'vm-cover' },
      h('img', {
        class: 'vm-cover__img', src: '../assets/img/voice/banner-1600.webp', width: '1600', height: '583', fetchpriority: 'high',
        srcset: '../assets/img/voice/banner-800.webp 800w, ../assets/img/voice/banner-1600.webp 1600w', sizes: '(max-width: 800px) 100vw, 760px',
        alt: 'صوتك يهمنا: شاركنا شكواك واقتراحاتك وطلبات الافتقاد. مساحة آمنة نسمع فيها رأيك ونطوّر بيها اجتماعنا. ' + SERVICE
      }),
      h('span', { class: 'vm-cover__shine', 'aria-hidden': 'true' })),
    h('p', { class: 'vm-hero__sub' }, h('span', { class: 'vm-hero__heart' }, svg(HEART, 'vm-icon vm-icon--heart')), 'إحنا عايزين نسمعك'));
}

function render() {
  state.type = '';
  state.key = '';
  if (state.captcha) { state.captcha.remove(); state.captcha = null; }
  countEl = h('p', { class: 'vm-count', 'aria-live': 'polite' }, 'لسه مخترتش حاجة');
  formSlot = h('div', { class: 'vm-slot' });
  captchaBox = h('div', { class: 'bk-turnstile vm-turnstile', hidden: true });
  alertEl = h('p', { class: 'bk-alert', role: 'alert', hidden: true });
  sendBtn = h('button', { class: 'btn btn--primary vm-send', type: 'button', 'data-quiet': '', onclick: send }, 'إرسال');
  sendBox = h('div', { class: 'vm-sendbox', hidden: true },
    h('p', { class: 'vm-privacy' }, 'رسالتك بتوصل لخدام الاجتماع المسؤولين بس. ولو بعتها من غير اسم، مش بنحفظ اسمك ولا رقمك ولا أي حاجة تعرّف مين بعتها.'),
    captchaBox, alertEl, sendBtn);
  app.replaceChildren(
    hero(),
    h('section', { class: 'vm-work', 'aria-labelledby': 'vm-work-title' },
      h('div', { class: 'vm-work__head' },
        h('div', {},
          h('h2', { class: 'vm-work__title', id: 'vm-work-title' }, 'حابب تقولنا إيه؟'),
          h('p', { class: 'vm-work__text' }, 'اختار حاجة واحدة، وبعد ما تبعتها تقدر تبعت حاجة تانية.')),
        countEl),
      buildCards()),
    buildProfile(),
    formSlot,
    sendBox);
  syncProfile();
  // USER GUIDES (Stage 02): the first time (after the welcome), and «شرح صوتك يهمنا» at the end
  import('../guide/engine.js').then(m => m.autoGuide('voice', { replay: app })).catch(() => {});
}

function closed(text) {
  app.replaceChildren(hero(), h('section', { class: 'vm-thanks vm-closed' },
    h('h2', { class: 'vm-thanks__title' }, 'صوتك يهمنا مقفول دلوقتي'),
    h('p', { class: 'vm-thanks__text' }, text),
    h('a', { class: 'btn btn--primary', href: '../' }, 'ارجع للموقع')));
}

/* the old app's welcome: the medallion, the title and the heart, then the page (a tap skips it) */
/*
 * The welcome, then the page (owner 2026-12-01: no jump):
 *   the medallion, «صوتك يهمنا ♥» and «إحنا عايزين نسمعك» come in (CSS) →
 *   the words leave one by one → the medallion flies into the bar's logo (top right), the dark fades under it →
 *   the bar's logo takes over, and the page's parts come in one after another (CSS, body:not(.vm-intro-on)).
 * A tap skips the wait. Reduced motion: no welcome at all.
 */
const EASE = 'cubic-bezier(.65, 0, .35, 1)';

function welcome() {
  const intro = document.getElementById('vm-intro');
  const body = document.body;
  if (!intro) return;
  if (quiet()) { intro.remove(); return; }
  body.classList.add('vm-intro-on');
  intro.style.animation = 'none';
  sounds.intro();
  let leaving = false;
  const finish = () => {
    body.classList.remove('vm-intro-on');
    intro.remove();
  };
  const leave = () => {
    if (leaving) return;
    leaving = true;
    clearTimeout(timer);
    intro.classList.add('is-flying');
    const words = [...intro.querySelectorAll('.vm-w')].reverse();
    words.forEach((w, i) => w.animate(
      [{ opacity: 1, transform: 'none', filter: 'blur(0)' }, { opacity: 0, transform: 'translateY(-10px) scale(.9)', filter: 'blur(4px)' }],
      { duration: 280, delay: i * 85, easing: 'ease-in', fill: 'forwards' }));
    intro.querySelectorAll('.vm-intro__ring').forEach(r => r.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }));
    const wordsDone = words.length * 85 + 200;
    const medal = intro.querySelector('.vm-intro__medal');
    const img = medal.querySelector('img');
    const target = document.querySelector('.pbar__brand img');
    setTimeout(() => {
      const from = img.getBoundingClientRect();
      const to = target ? target.getBoundingClientRect() : null;
      intro.querySelector('.vm-intro__bg').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 750, delay: 150, easing: 'ease-out', fill: 'forwards' });
      if (!to || !to.width) { setTimeout(finish, 800); return; }
      const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
      const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
      const k = to.width / from.width;
      medal.getAnimations().forEach(x => x.cancel());
      const fly = medal.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: 'translate(' + dx * 0.55 + 'px, ' + dy * 0.35 + 'px) scale(' + (1 + k) / 2 + ') rotate(-8deg)', offset: 0.55 },
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + k + ')' }
      ], { duration: 820, easing: EASE, fill: 'forwards' });
      fly.onfinish = () => {
        // the bar's logo is the medallion now: a small landing pulse, then the page
        finish();
        target.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.3, 1.55, .55, 1)' });
        sounds.option();
      };
    }, wordsDone);
  };
  intro.addEventListener('click', leave);
  const timer = setTimeout(leave, 2300);
}

async function start() {
  welcome();
  soundToggle(document.querySelector('.pbar'));
  uiSounds();
  const s = await call('/v1/voice/state');
  if (!s.ok) {
    closed('مقدرناش نفتح الصفحة دلوقتي. اتأكد من النت وحدّث الصفحة.');
    return;
  }
  if (!s.on) {
    closed('الخدمة بتتجهز. جرّب تاني بعد شوية، أو كلّم حد من الخدام.');
    return;
  }
  state.siteKey = SITE_KEY.test(String(s.turnstile || '')) ? s.turnstile : null;
  render();
  app.dataset.state = 'ready';
}

if (app) start();
