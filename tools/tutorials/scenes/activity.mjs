// «سجل النشاط» — مين عمل إيه وإمتى في اللوحة. Demo data only.
export async function scene(s) {
  s.title('سجل النشاط', 'كل تعديل في اللوحة متسجل: مين، عمل إيه، وإمتى');
  await s.area('activity', 'activity');
  await s.point('.app__main section.card, .app__main .card', 'في «سجل النشاط» كل حاجة اتعملت في اللوحة متسجلة: الإضافة، التعديل، النشر، والمسح.', { page: true, zoom: 1 });
  if (s.d) await s.point('input[type=search]', 'تقدر تدوّر باسم الحاجة أو الخادم.', { page: true });
  s.unfocus();
  s.say('لو حاجة اتغيرت ومش فاكر مين غيّرها — السجل هيقولك.', { tone: 'ok' });
  s.wait(1);
  s.end('سجل النشاط', 'مين ← عمل إيه ← إمتى');
}
