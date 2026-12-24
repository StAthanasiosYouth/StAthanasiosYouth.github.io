// «إضافة خادم للإدارة وصلاحياته» — الإعدادات ← الفريق والصلاحيات ← «ضيف خادم للإدارة»: الإيميل والاسم، الدور الجاهز،
// المراجعة و«ضيفه». بعدها (2026-12-24): «اربط نفسك برقمك» في كارتك، و⋯ «خلّيه أدمن أساسي زيك». Demo data only (example.com); the invitation email is switched off in the film.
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

  // one's own link, by mobile number
  s.clear();
  await s.click({ sel: '.tm8.is-primary button', text: 'اربط نفسك برقمك' }, { say: 'ولو إنت الأدمن الأساسي: من كارتك دوس «اربط نفسك برقمك».', wait: 1300 });
  await s.click('dialog[open] input[type=tel]', { say: 'اكتب رقم موبايلك.', wait: 400 });
  // the sheet grows with the answer: a new picture of it, not the field filled in the old one
  await s.run("const n = document.querySelector('dialog[open] input[type=tel]'); n.value = '01000000123'; n.dispatchEvent(new Event('input', { bubbles: true }));", { wait: 500, trans: 'fade' });
  await s.point({ sel: 'dialog[open] .tm8p-muted', text: 'مفيش خادم بالرقم ده' }, 'الرقم المتسجل لخادم بيتختار لوحده. ولو جديد، بيتضاف خادم باسمك ورقمك.', { zoom: 1.3 });
  await s.click({ sel: 'dialog[open] button', text: 'ضيف الخادم واربطه' }, { say: 'دوس «ضيف الخادم واربطه».', wait: 2600 });
  s.clear();
  s.unfocus();
  await s.point({ sel: '.tm8.is-primary .tm8__facts', text: '01000000123' }, 'اتربط ✓ والرقم ظاهر على كارتك.', { tone: 'ok' });

  // another Primary Admin
  s.clear();
  s.unfocus();
  await s.click('.tm8[data-email="servant.two@example.com"] .tm8__more', { say: 'عايز أدمن أساسي تاني؟ دوس ⋯ جنب اسمه.', wait: 900 });
  await s.click({ sel: '.menu button, .menu [role=menuitem]', text: 'خلّيه أدمن أساسي زيك' }, { say: 'واختار «خلّيه أدمن أساسي زيك».', wait: 1300 });
  await s.point({ sel: 'dialog[open] .tm8c-list', text: 'كل الصلاحيات زيك' }, 'اقرا اللي هيقدر يعمله: كل الصلاحيات من غير استثناء.');
  await s.point({ sel: 'dialog[open] .tm8c-item', text: 'ويرجّع اللي هو خلّاه بس' }, 'يقدر يخلّي غيره أساسي، ويرجّع اللي هو خلّاه بس. إنت محدش يشيلك.');
  s.unfocus();
  s.say('للتأكيد: اكتب «أكّد».');
  await s.type('dialog[open] .tm8c-typed input', 'أكّد');
  await s.click({ sel: 'dialog[open] button', text: 'خلّيه أساسي' }, { say: 'ودوس «خلّيه أساسي».', wait: 2600 });
  s.clear();
  s.unfocus();
  await s.point('.tm8[data-email="servant.two@example.com"] .tm8__lock', 'بقى أساسي ✓ وتقدر ترجّعه أدمن عادي من ⋯ في أي وقت.', { tone: 'ok' });
  s.wait(1);
  s.end('إزاي تضيف خادم للإدارة', 'الإيميل ← الدور ← راجع ← ضيفه');
}
