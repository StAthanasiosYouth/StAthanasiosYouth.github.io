// The live games' questions from Excel (admin/game-sheets.js): the template reads back whole, and what a hurried servant types.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readXlsx, writeXlsx, rowsToTsv } from '../admin/xlsx.js';
import { HEADERS, LIMITS, parse, template } from '../admin/game-sheets.js';
import { questionTemplate, exampleRows, QUESTION_HEADERS } from '../admin/comp-sheets.js';
import quiz from '../worker/src/games/kinds/quiz.js';

test('the template: its example comes back as questions the Worker accepts', async () => {
  const book = await readXlsx(writeXlsx(template()));
  assert.deepEqual(parse(rowsToTsv(book.sheets[0].rows)), { rounds: [], notes: [] }, 'an empty template brings nothing');
  const got = parse(rowsToTsv(book.sheets[1].rows));
  assert.deepEqual(got.notes, []);
  assert.deepEqual(got.rounds.map(r => [r.choices.length, r.right, r.seconds]), [[4, 0, 20], [2, 0, 10], [3, 0, undefined]]);
  assert.deepEqual(quiz.check({ seconds: 20, rounds: got.rounds }), []);
});

test('hurried rows: Arabic digits, the answer in words, gaps, what is left out and what needs a look', () => {
  const t = rows => parse([HEADERS, ...rows].map(r => r.join('\t')).join('\n'));
  const one = row => t([row]).rounds[0];
  assert.equal(one(['س', 'أ', 'ب', 'ج', '', '٣', '٣٠']).right, 2);
  assert.equal(one(['س', 'أ', 'ب', 'ج', '', '٣', '٣٠']).seconds, 30);
  assert.equal(one(['س', 'القديس مرقس', 'القديسة دميانة', '', '', 'القديسه دميانه']).right, 1);
  assert.equal(one(['س', '325', '381', '', '', '325']).right, 0, 'the words of a choice that is a number');
  assert.equal(one(['س', '3', '2', '1', '', '1']).right, 0, 'the column is the choice\'s number');
  assert.deepEqual(one(['س', 'أ', '', 'ج', '', '3']), { text: 'س', choices: ['أ', 'ج'], right: 1 }, 'a gap closes and the right one stays right');
  const bad = t([['', 'أ', 'ب', '', '', '1'], ['س', 'أ', '', '', '', '1'], ['س', 'أ', 'ب', '', '', '4'], ['س', 'أ', 'ب', '', '', '1', '500'], ['س'.repeat(221), 'أ', 'ب', '', '', '1']]);
  assert.deepEqual(bad.notes.map(n => [n.line, n.out]), [[2, true], [3, true], [4, false], [5, false], [6, true]]);
  assert.deepEqual(bad.rounds.map(r => [r.right, r.seconds]), [[null, undefined], [0, undefined]]);
  const many = t(Array.from({ length: 62 }, (_, i) => ['س' + i, 'أ', 'ب', '', '', '1']));
  assert.deepEqual([many.rounds.length, many.notes.length], [LIMITS.rounds, 2]);
});

test('a CSV with quotes, rows pasted without a header, and the competitions\' own sheet', () => {
  const csv = parse('\uFEFFالسؤال,اختيار 1,اختيار 2,رقم الإجابة الصح\r\n"قال: ""أنا هو"", مين؟",المسيح,بطرس,1\r\n');
  assert.deepEqual(csv.rounds, [{ text: 'قال: "أنا هو", مين؟', choices: ['المسيح', 'بطرس'], right: 0 }]);
  assert.deepEqual(parse('مين؟\tنوح\tموسى\t\t\t2\t15').rounds, [{ text: 'مين؟', choices: ['نوح', 'موسى'], right: 1, seconds: 15 }]);
  const comp = parse([QUESTION_HEADERS, ...exampleRows()].map(r => r.join('\t')).join('\n'));
  assert.deepEqual(comp.rounds.map(r => [r.choices.length, r.right]), [[3, 0], [4, null], [2, 0]], 'one choice, several (to be chosen), true or false');
  assert.ok(questionTemplate());
});
