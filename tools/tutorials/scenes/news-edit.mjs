// «إزاي تكتب خبر ويظهر في الرئيسية» — المحتوى ← الأخبار ← «+ خبر»: العنوان والسطر القصير، الشارة، المواعيد، إشعار الجرس،
// «إضافة» ثم «راجع وانشر» والخبر في الصفحة الرئيسية. Demo data only.
export async function scene(s) {
  s.title('إزاي تكتب خبر ويظهر في الرئيسية', 'العنوان والشارة والمواعيد — وبعد النشر يظهر للشباب');
  await s.area('content', 'news');
  await s.point({ sel: 'h2', text: 'جديد الأسرة', up: 'section, .card' }, 'في «المحتوى ← الأخبار» هتلاقي الأخبار اللي على الموقع: الظاهرة، اللي جاية، واللي خلصت.', { zoom: 1 });
  await s.point({ sel: 'button', text: 'خبر' }, 'عشان تكتب خبر جديد دوس «خبر».');
  await s.click({ sel: 'button', text: 'خبر' });
  s.unfocus();
  if (s.d) await s.point({ sel: 'button.sheet__navlink', text: 'الخبر', up: 'nav, .sheet__nav' }, 'المحرر مقسوم أجزاء: الخبر، الزرار واللينك، الشكل، المواعيد، الإشعار.', { zoom: 1.4 });
  else s.say('المحرر مقسوم أجزاء: الخبر، الزرار واللينك، الشكل، المواعيد، الإشعار.');
  await s.point({ sel: 'label.field', text: 'العنوان', find: 'input' }, 'اكتب عنوان الخبر وسطر قصير بيظهر على الكارت.', { zoom: 1.5 });
  await s.type({ sel: 'label.field', text: 'العنوان', find: 'input' }, 'يوم رياضي للشباب (مثال)');
  await s.type('input::بيظهر على الكارت', 'الجمعة الجاية في الملعب — هات صاحبك معاك');
  await s.point({ sel: 'label.seg__opt', text: 'جديد', up: '.seg' }, 'الشارة بتلفت النظر: جديد، مهم، أو آخر فرصة.');
  await s.click({ sel: 'label.seg__opt', text: 'جديد' });
  await s.point({ sel: 'button.input', text: 'هيتنشر أول ما تدوس نشر', up: 'section, fieldset, .sheet__section' }, 'المواعيد: لو سبتها فاضية، الخبر يظهر أول ما تنشر ويفضل لحد ما تشيله.');
  await s.point({ sel: 'label.check', text: 'ابعت إشعار في الجرس' }, 'وده لو عايز إشعار بالخبر يظهر في جرس الموقع.');
  await s.point('dialog[open] button::إضافة', 'دوس «إضافة».');
  await s.click('dialog[open] button::إضافة', { wait: 1600 });
  await s.publish();
  await s.site('/');
  await s.point({ sel: 'article, a, .card, li', text: 'يوم رياضي للشباب', page: true }, 'وده الخبر في الصفحة الرئيسية للشباب، بالشارة اللي اخترتها.', { tone: 'site' });
  s.unfocus();
  s.end('إزاي تكتب خبر ويظهر في الرئيسية', 'اكتب ← إضافة ← راجع وانشر ← يظهر للشباب');
}
