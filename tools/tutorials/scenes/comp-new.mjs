// «مسابقة جديدة في ٣ خطوات» — المسابقات ← «مسابقة جديدة»: الاسم والنوع، المواعيد، الرابط، «اعمل المسابقة».
// Demo data only; nothing is published.
export async function scene(s) {
  s.title('مسابقة جديدة في ٣ خطوات', 'الاسم والنوع، المواعيد، والرابط');
  await s.area('comps', 'comps');
  await s.point({ sel: 'h2', text: 'المسابقات', up: 'section, .card' }, 'في «المسابقات» هتلاقي كل المسابقات: المفتوحة، المجدولة، المسودة، والمقفولة.', { zoom: 1 });
  await s.point({ sel: 'button', text: 'مسابقة جديدة' }, 'دوس «مسابقة جديدة».');
  await s.click({ sel: 'button', text: 'مسابقة جديدة' });
  s.unfocus();
  await s.point('input::مثلًا: مسابقة الكتاب المقدس — الصوم الكبير', 'الخطوة ١: اسم المسابقة.', { zoom: 1.4 });
  await s.type('input::مثلًا: مسابقة الكتاب المقدس — الصوم الكبير', 'مسابقة أعمال الرسل (مثال)');
  await s.point({ sel: 'label.comp-preset', text: 'استبيان بسيط', up: 'fieldset, .comp-presets, div' }, 'واختار نوعها: استبيان من غير درجات، مسابقة بدرجات، أو مسابقة نقاط بتروح محفظة المشترك.');
  await s.click({ sel: 'label.comp-preset', text: 'مسابقة عامة بدرجات' });
  await s.click('dialog[open] button::التالي', { say: 'دوس «التالي».', wait: 1200 });
  await s.point({ sel: 'button.input', text: 'تفتح أول ما تتنشر', up: 'section, fieldset, div' }, 'الخطوة ٢: المواعيد. فاضية = تفتح أول ما تتنشر، ومبتقفلش لوحدها.');
  await s.click('dialog[open] button::التالي', { say: 'دوس «التالي».', wait: 1200 });
  await s.point({ sel: 'label.field', text: 'رابط المسابقة', find: 'input' }, 'الخطوة ٣: الرابط بالإنجليزي. ده اللي بيتكتب في اللينك، ومبيتغيرش بعد أول نشر.', { zoom: 1.4 });
  await s.type({ sel: 'label.field', text: 'رابط المسابقة', find: 'input' }, 'acts-quiz-demo');
  await s.point('dialog[open] button::اعمل المسابقة', 'ودوس «اعمل المسابقة».');
  await s.click('dialog[open] button::اعمل المسابقة', { wait: 2200 });
  s.unfocus();
  s.say('المسابقة اتعملت. منها بتضيف الأسئلة، تحدد القواعد، تجربها، وبعدين تنشرها.', { tone: 'ok' });
  s.wait(1.2);
  s.end('مسابقة جديدة في ٣ خطوات', 'الاسم والنوع ← المواعيد ← الرابط ← اعمل المسابقة');
}
