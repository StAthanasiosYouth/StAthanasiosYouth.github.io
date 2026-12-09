// «إشعارات الجرس في الموقع» — المحتوى ← الإشعارات ← «+ إشعار»: العنوان والرسالة، النوع، «لما حد يدوس عليه يفتح»،
// المواعيد، «إضافة» ثم «راجع وانشر»، والإشعار في جرس الموقع. Demo data only; nothing reaches a real phone.
export async function scene(s) {
  s.title('إشعارات الجرس في الموقع', 'رسالة قصيرة بتظهر للشباب في الجرس فوق في الموقع');
  await s.area('content', 'notifications');
  await s.point({ sel: 'button', text: 'إشعار' }, 'في «المحتوى ← الإشعارات» دوس «إشعار».');
  await s.click({ sel: 'button', text: 'إشعار' });
  s.unfocus();
  await s.point('input::مثلاً: موضوع اجتماع الأحد الجاي', 'اكتب عنوان قصير ورسالة في سطر.', { zoom: 1.5 });
  await s.type('input::مثلاً: موضوع اجتماع الأحد الجاي', 'اجتماع الأحد في القاعة الكبيرة (مثال)');
  await s.type('textarea::سطر قصير', 'الأحد ده الاجتماع هيبقى في القاعة الكبيرة الساعة ٨');
  await s.point({ sel: 'label.seg__opt', text: 'مهم', up: '.seg' }, 'اختار النوع: عام، مهم، أو تذكير.');
  await s.click({ sel: 'label.seg__opt', text: 'مهم' });
  await s.point({ sel: 'label.seg__opt', text: 'ركن الاجتماع', up: '.seg' }, 'وهنا: لما حد يدوس على الإشعار، يفتح إيه في الموقع.');
  await s.click({ sel: 'label.seg__opt', text: 'ركن الاجتماع' });
  await s.point({ sel: 'button.input', text: 'يفضل ١٤ يوم', up: 'section, fieldset, .sheet__section, .field-row, .grid' }, 'المواعيد: بيظهر أول ما تنشر، ويختفي لوحده بعد ١٤ يوم — أو اختار ميعاد تاني.');
  await s.point('dialog[open] button::إضافة', 'دوس «إضافة».');
  await s.click('dialog[open] button::إضافة', { wait: 1600 });
  await s.publish();
  await s.site('/');
  await s.point({ sel: 'button', text: 'الإشعارات', page: true }, 'في الموقع: الجرس فوق عليه علامة إن فيه جديد.', { tone: 'site', finger: true });
  await s.click({ sel: 'button', text: 'الإشعارات', page: true }, { wait: 1300 });
  await s.point({ sel: 'li, article, a, button, .card', text: 'اجتماع الأحد في القاعة الكبيرة', page: true }, 'وده الإشعار زي ما الشباب بيشوفوه.', { tone: 'site' });
  s.unfocus();
  s.end('إشعارات الجرس في الموقع', 'اكتب ← إضافة ← راجع وانشر ← يظهر في الجرس');
}
