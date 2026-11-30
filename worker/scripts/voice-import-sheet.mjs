// «صوتك يهمنا»: the old app's Sheet («رسائل الشباب») → voice_messages (docs/VOICE-MOVE-PLAN.md §4).
// Reads a JSON file of the Sheet's rows (outside the repo: it holds names and phones), writes the SQL to apply:
//
//   node worker/scripts/voice-import-sheet.mjs <rows.json> <out.sql>
//   npx wrangler d1 execute athanasios-prod --remote --file <out.sql>      (from worker/)
//
// rows.json: [[Submission ID, تاريخ ووقت الإرسال (dd/mm/yyyy hh:mm AM, Cairo), نوع الرسالة, الرسالة / التفاصيل,
//   اسم المرسل, رقم المرسل, يريد تواصل؟, طريقة التواصل, اسم الشخص المقترح للافتقاد, رقم الشخص, المنطقة / مكان السكن,
//   تفاصيل تساعد في التواصل, هل الشخص عارف؟, اسم صاحب الترشيح, رقم صاحب الترشيح, الحالة], …]
// Each row keeps its Submission ID as ref (INSERT OR IGNORE: a second run adds nothing), source = 'sheet',
// no activity row (no notification for old messages). The phones lost their 0 in the Sheet: put back.
import { readFileSync, writeFileSync } from 'node:fs';
import { egyptPhone, cleanText, LIMITS, AREAS } from '../src/voice/model.js';

const TYPE_WORDS = [
  [/اقتراح|رأي/, 'suggestion'], [/مضايق|شكو/, 'complaint'], [/تواصل/, 'contact'], [/افتقاد|نفتقد/, 'followup'],
  [/صلاة|مشورة/, 'prayer'], [/حلوة|تشجيع/, 'positive'], [/أشارك|أساعد|مشاركة/, 'participate']
];
const METHOD_WORDS = { 'واتساب': 'whatsapp', 'مكالمة': 'call', 'زيارة': 'visit', 'أي طريقة مناسبة': 'any' };
const STATUS_WORDS = { 'جديد': 'new', 'تم': 'done', 'تم التواصل': 'done', 'اتعمل': 'done', 'مؤرشف': 'archived' };

export function typeOf(label) {
  const hit = TYPE_WORDS.find(([re]) => re.test(String(label || '')));
  return hit ? hit[1] : null;
}

/* '05/10/2026 04:32 PM' (Cairo, UTC+2 then; UTC+3 in summer time is not in these months) → ms */
export function cairoMs(text) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))? ?(AM|PM)?$/i.exec(String(text || '').trim());
  if (!m) throw new Error('date: ' + text);
  let h = Number(m[4]) % 12;
  if ((m[7] || '').toUpperCase() === 'PM') h += 12;
  const utc = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h, Number(m[5]), Number(m[6] || 0));
  // Egypt: UTC+3 from the last Friday of April to the last Thursday of October, else UTC+2
  const probe = new Date(utc);
  const offset = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'shortOffset' })
    .formatToParts(probe).find(p => p.type === 'timeZoneName').value.replace('GMT', '') || 0);
  return utc - offset * 3600000;
}

const q = v => (v === null || v === undefined || v === '' ? 'NULL' : "'" + String(v).replace(/'/g, "''") + "'");

export function rowToMessage(r) {
  const [ref, at, label, text, name, phone, wants, method, pName, pPhone, pArea, pDetails, consent, nomName, nomPhone, status] = r.map(x => (x == null ? '' : String(x)));
  const type = typeOf(label);
  if (!type) throw new Error('type: ' + label);
  const m = {
    ref, type, created_ms: cairoMs(at), identity: null, sender_name: cleanText(name || nomName, LIMITS.name) || null,
    sender_phone: egyptPhone(phone || nomPhone), wants_contact: wants === 'أيوه' ? 'yes' : wants === 'لأ' ? 'no' : null,
    contact_method: METHOD_WORDS[method] || null, contact_address: null, person_name: cleanText(pName, LIMITS.name) || null,
    person_phone: egyptPhone(pPhone), person_area: cleanText(pArea, LIMITS.area) || null, person_details: cleanText(pDetails, LIMITS.details) || null,
    person_consent: /عارف|أيوه|نعم/.test(consent) ? 'yes' : consent ? 'not-sure' : null, participation_area: null,
    message: cleanText(text, LIMITS.message) || null, status: STATUS_WORDS[status] || 'new'
  };
  if (type === 'suggestion' || type === 'positive') m.identity = m.sender_name ? 'named' : 'anonymous';
  if (type === 'participate' && m.message) {
    // «مجال المشاركة: تنظيم الاجتماع\n…» (the old server put the area first)
    const head = /^مجال المشاركة:\s*([^\n]+)\n?/.exec(m.message);
    if (head) {
      const key = Object.keys(AREAS).find(k => AREAS[k] === head[1].trim());
      if (key) m.participation_area = key;
      m.message = m.message.slice(head[0].length).trim() || null;
    }
  }
  if (type === 'contact' && /^العنوان:/.test(m.message || '')) {
    const [first, ...rest] = m.message.split('\n');
    m.contact_address = first.replace(/^العنوان:\s*/, '') || null;
    m.message = rest.join('\n').trim() || null;
  }
  return m;
}

export function importSql(rows) {
  return rows.map(rowToMessage).map(m => {
    const id = 'vm-' + Buffer.from(m.ref).toString('hex').slice(-16).padStart(16, '0');
    return 'INSERT OR IGNORE INTO voice_messages (id, ref, type, created_ms, identity, sender_name, sender_phone, wants_contact, contact_method, contact_address, ' +
      'person_name, person_phone, person_area, person_details, person_consent, participation_area, message, status, source) VALUES (' +
      [id, m.ref, m.type, m.created_ms, m.identity, m.sender_name, m.sender_phone, m.wants_contact, m.contact_method, m.contact_address,
        m.person_name, m.person_phone, m.person_area, m.person_details, m.person_consent, m.participation_area, m.message, m.status, 'sheet']
        .map(v => (typeof v === 'number' ? String(v) : q(v))).join(', ') + ');';
  }).join('\n') + '\n';
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) { console.error('Usage: node worker/scripts/voice-import-sheet.mjs <rows.json> <out.sql>'); process.exit(2); }
  const rows = JSON.parse(readFileSync(input, 'utf8'));
  writeFileSync(output, importSql(rows));
  console.log(rows.length + ' rows → ' + output);
}
