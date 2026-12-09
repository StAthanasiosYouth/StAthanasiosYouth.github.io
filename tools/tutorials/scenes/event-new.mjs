// «فعالية جديدة» — الفعاليات والصفحات ← الفعاليات ← «فعالية جديدة»: النوع والعنوان والملخص، الميعاد والمكان، الغلاف،
// «فيه حجز»، «إظهار في الصفحة الرئيسية»، «إضافة» ثم «راجع وانشر» والكارت في الموقع. Demo data only.
import { asset } from '../make-assets.mjs';

export async function scene(s) {
  s.title('إزاي تعمل فعالية جديدة', 'رحلة أو مؤتمر أو يوم ترفيهي — بصفحة وكارت في الموقع');
  await s.area('pages', 'events');
  await s.point({ sel: 'button', text: 'فعالية جديدة' }, 'في «الفعاليات والصفحات ← الفعاليات» دوس «فعالية جديدة».');
  await s.click({ sel: 'button', text: 'فعالية جديدة' });
  s.unfocus();
  if (s.d) await s.point({ sel: 'button.sheet__navlink', text: 'الأساسيات', up: 'nav, .sheet__nav' }, 'المحرر خمس أجزاء: الأساسيات، المواعيد والمكان، الصور، الحجز، والظهور.', { zoom: 1.4 });
  else s.say('المحرر خمس أجزاء: الأساسيات، المواعيد والمكان، الصور، الحجز، والظهور.');
  await s.point({ sel: 'label.seg__opt', text: 'رحلة', up: '.seg' }, 'اختار النوع: رحلة، مؤتمر، أو يوم ترفيهي.');
  await s.click({ sel: 'label.seg__opt', text: 'رحلة' });
  await s.type('input::مثلاً: رحلة إسكندرية', 'رحلة الشتا (مثال)');
  await s.point('input::alex-trip-2026', 'والرابط بالإنجليزي: حروف صغيرة وأرقام وشرطة. ده اللي بيتكتب في لينك صفحتها.', { zoom: 1.4 });
  await s.type('input::alex-trip-2026', 'winter-trip-demo');
  await s.type('input::سطر أو اتنين: بيظهر على الكارت وفوق الصفحة', 'يوم كامل على البحر مع الأسرة — الأماكن محدودة');
  await s.point({ sel: 'button.input', text: 'مطلوب', up: '.field, label, div' }, 'الميعاد: إمتى تبدأ (مطلوب)، وإمتى تخلص لو حابب.');
  await s.pick({ sel: 'input[type=date]' }, '2026-12-26');
  await s.pick({ sel: 'input[type=time]' }, '07:00');
  await s.type({ sel: 'label.field', text: 'مثلاً: إسكندرية', find: 'input' }, 'الغردقة — شاطئ مثال');
  await s.point('button::ارفع صورة', 'وارفع صورة الغلاف من «ارفع صورة».');
  await s.upload('dialog[open] input[type=file]', asset('poster-trip.jpg'));
  await s.point({ sel: 'label.check', text: 'فيه حجز' }, 'لو الفعالية بحجز علّم «فيه حجز»، وكمّل الأسعار والخدام في جزء «الحجز».');
  await s.point({ sel: 'label.check', text: 'إظهار في الصفحة الرئيسية' }, 'و«إظهار في الصفحة الرئيسية» بيحط لها كارت في أول الموقع.');
  await s.point('dialog[open] button::إضافة', 'دوس «إضافة».');
  await s.click('dialog[open] button::إضافة', { wait: 1800 });
  await s.publish();
  await s.site('/');
  await s.point({ sel: 'article, a, .card, section', text: 'رحلة الشتا', page: true }, 'وده كارت الفعالية في الموقع. لما الشباب يدوسوا عليه بتفتح صفحتها.', { tone: 'site' });
  s.unfocus();
  s.end('إزاي تعمل فعالية جديدة', 'الأساسيات ← الميعاد والمكان ← الصور ← إضافة ← راجع وانشر');
}
