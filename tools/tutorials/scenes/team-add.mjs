// «إضافة خادم للإدارة وصلاحياته» — الإعدادات ← الفريق والصلاحيات ← «ضيف خادم للإدارة»: الإيميل والاسم، الدور الجاهز،
// المراجعة و«ضيفه». Demo data only (example.com); the invitation email is switched off in the film.
export async function scene(s) {
  s.title('إزاي تضيف خادم للإدارة', 'الإيميل، الدور، والصلاحيات — من غير ما تلمس صلاحيات حد تاني');
  await s.area('settings');
  await s.click({ sel: 'button.setnav__link', text: 'الفريق والصلاحيات', page: true }, { wait: 1300 });
  await s.point({ sel: 'h2', text: 'الفريق والصلاحيات', up: 'section, .card' }, 'في «الإعدادات ← الفريق والصلاحيات» هتلاقي كل اللي ليهم دخول على اللوحة وأدوارهم.', { zoom: 1 });
  await s.point({ sel: 'button', text: 'ضيف خادم للإدارة' }, 'دوس «ضيف خادم للإدارة».');
  await s.click({ sel: 'button', text: 'ضيف خادم للإدارة' });
  s.unfocus();
  await s.point('input::name@gmail.com', 'اكتب إيميل جوجل بتاعه — هو اللي هيدخل بيه.', { zoom: 1.4 });
  await s.type('input::name@gmail.com', 'servant.demo@example.com');
  await s.type('input::مثلاً: بيشوي ماهر', 'خادم مثال');
  await s.click({ sel: 'button', text: 'التالي: الدور' }, { say: 'دوس «التالي: الدور».', wait: 1200 });
  await s.point({ sel: 'label.c9-kind', text: 'محرر المحتوى', up: 'fieldset, .c9-kinds, div' }, 'اختار دور جاهز على قد خدمته: محرر محتوى، أمين صندوق، خادم مسابقات، مشاهد… أو «مخصص».');
  await s.click({ sel: 'label.c9-kind', text: 'محرر المحتوى' });
  await s.point({ sel: 'label.switch', text: 'ابعتله إيميل بالدعوة' }, 'ولو عايز يوصله إيميل بالدعوة سيب دي شغالة.');
  await s.click({ sel: 'label.switch', text: 'ابعتله إيميل بالدعوة' }, { wait: 700 });
  await s.click({ sel: 'button', text: 'التالي: راجع' }, { say: 'دوس «التالي: راجع».', wait: 1200 });
  await s.point('input::اكتب أكّد', 'الدور ده فيه صلاحية حساسة، فاللوحة بتطلب تأكيد: اكتب «أكّد».', { zoom: 1.4 });
  await s.type('input::اكتب أكّد', 'أكّد');
  await s.point('dialog[open] button::ضيفه', 'راجع الإيميل والدور، ودوس «ضيفه».');
  await s.click('dialog[open] button::ضيفه', { wait: 2000 });
  s.unfocus();
  s.say('اتضاف ✓ أول ما يدخل بإيميله، يلاقي اللوحة بالأقسام اللي دوره يسمح بيها بس.', { tone: 'ok' });
  s.wait(1);
  s.end('إزاي تضيف خادم للإدارة', 'الإيميل ← الدور ← راجع ← ضيفه');
}
