/*
 * The live games' questions in Excel (docs/PHASE10-PLAN.md): the template the admin downloads, and a filled sheet →
 * the Quiz's questions. Loaded on demand by AdminGameQuiz; tested in Node (tests/game-sheets.test.mjs).
 * The competitions' question sheet is read too: the same words head its columns.
 */
import { QUESTION_SHEET } from './comp-sheets.js';

export const HEADERS = ['السؤال', 'اختيار 1', 'اختيار 2', 'اختيار 3', 'اختيار 4', 'رقم الإجابة الصح', 'الوقت بالثواني'];
export const LIMITS = { rounds: 60, text: 220, choice: 80, min: 5, max: 120 };
const EXAMPLE = [
  ['مين أول شهيد في المسيحية؟', 'القديس استفانوس', 'القديس يعقوب الرسول', 'القديس بولس الرسول', 'القديس مرقس الرسول', '1', '20'],
  ['يونان قعد في بطن الحوت تلات أيام', 'صح', 'غلط', '', '', '1', '10'],
  ['اجتمع مجمع نيقية سنة كام؟', '325', '381', '431', '', '1', '']
];

export function template() {
  const widths = [60, 24, 24, 24, 24, 18, 16], textColumns = HEADERS.map((_, i) => i);
  return {
    sheets: [
      { name: QUESTION_SHEET, rtl: true, header: true, rows: [HEADERS], widths, textColumns, lists: [{ column: 5, values: ['1', '2', '3', '4'] }] },
      { name: 'مثال', rtl: true, header: true, rows: [HEADERS, ...EXAMPLE], widths, textColumns },
      { name: 'شرح', rtl: true, header: true, widths: [24, 80], textColumns: [0, 1], rows: [
        ['العمود', 'يتكتب فيه إيه'],
        ['السؤال', 'كل سؤال في سطر، لحد ٢٢٠ حرف.'],
        ['اختيار 1 لحد 4', 'من اختيارين لأربعة، كل واحد لحد ٨٠ حرف. سيب الباقي فاضي.'],
        ['رقم الإجابة الصح', 'رقم الاختيار الصح: 1 أو 2 أو 3 أو 4.'],
        ['الوقت بالثواني', 'من ٥ لـ١٢٠. لو سبته فاضي ياخد وقت اللعبة العادي.']
      ] }
    ]
  };
}

const latin = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim();
const plain = s => latin(s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').toLowerCase();
const whole = s => (/^\d{1,4}(\.0+)?$/.test(latin(s)) ? Math.trunc(Number(latin(s))) : null);

/* rows pasted from a sheet (tabs) or a CSV file, with quotes */
function split(text) {
  const head = text.slice(0, text.indexOf('\n') < 0 ? text.length : text.indexOf('\n'));
  const mark = head.includes('\t') ? '\t' : (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : ',';
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === '\n') { rows.at(-1).push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map(r => r.map(x => x.replace(/\s+/g, ' ').trim()));
}

/** text → { rounds, notes: [{ line, text, out }] }: out = the row was left out; otherwise it came in and needs a look */
export function parse(text) {
  const rows = split(String(text).replace(/^\uFEFF/, '')), notes = [], rounds = [];
  let at = { text: 0, choices: [1, 2, 3, 4], right: 5, time: 6, type: -1 };
  const top = rows.findIndex(r => r.some(c => plain(c) === 'السؤال'));
  if (top >= 0) {
    const names = rows[top].map(plain), find = (...words) => names.findIndex(n => words.some(w => n.startsWith(w)));
    at = { text: names.indexOf('السؤال'), choices: names.flatMap((n, i) => (/^(اختيار|الاختيار) ?\d$/.test(n) ? [i] : [])), right: find('رقم الاجابه', 'الاجابه'), time: find('الوقت'), type: find('النوع') };
  }
  rows.forEach((r, i) => {
    if (i <= top || !r.some(Boolean)) return;
    const say = (words, out = false) => notes.push({ line: i + 1, text: words, out });
    const q = r[at.text] || '', type = plain(r[at.type]), said = r[at.right] || '';
    let cells = at.choices.map(c => r[c] || '');
    if (!cells.some(Boolean) && type.startsWith('صح')) cells = ['صح', 'غلط'];
    if (!q) return say('من غير سؤال', true);
    const filled = cells.filter(Boolean);
    if (filled.length < 2) return say('محتاج اختيارين على الأقل', true);
    if (filled.length > 4) return say('فيه أكتر من ٤ اختيارات', true);
    if (q.length > LIMITS.text || filled.some(c => c.length > LIMITS.choice)) return say('كلامه طويل على الشاشة', true);
    if (rounds.length >= LIMITS.rounds) return say('زيادة عن ٦٠ سؤال', true);
    // the choice's number first, as its column says; its own words are understood too
    const n = whole(said), same = cells.findIndex(c => c && plain(c) === plain(said));
    const place = n >= 1 && n <= cells.length && cells[n - 1] ? n - 1 : same;
    const round = { text: q, choices: filled, right: place >= 0 ? cells.slice(0, place).filter(Boolean).length : null };
    if (round.right === null) say('الإجابة الصح مش واضحة، حددها');
    const time = r[at.time] || '', s = whole(time);
    if (s >= LIMITS.min && s <= LIMITS.max) round.seconds = s;
    else if (time) say('الوقت مش من ٥ لـ١٢٠، فأخد الوقت العادي');
    rounds.push(round);
  });
  return { rounds, notes };
}
