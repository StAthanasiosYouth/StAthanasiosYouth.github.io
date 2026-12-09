// «ترتيب الصفحة وإخفاء الأقسام» — الصفحة ← ترتيب الصفحة: الأسهم للترتيب، «ظاهر» لإخفاء قسم، «راجع وانشر»،
// والقسم قبل وبعد في الموقع. Demo data only.
export async function scene(s) {
  s.title('ترتيب الصفحة وإخفاء الأقسام', 'إيه اللي يظهر في الصفحة الرئيسية، وبأنهي ترتيب');
  await s.site('/', { scrollTo: '#news, [data-section="news"], .news' });
  await s.point({ sel: 'h2, h3', text: 'جديد الأسرة', page: true, up: 'section' }, 'قبل: قسم «جديد الأسرة» ظاهر في الصفحة الرئيسية.', { tone: 'site' });
  await s.admin();
  await s.area('page', 'layout');
  await s.point({ sel: 'h2', text: 'ترتيب الصفحة', up: 'section, .card' }, 'في «الصفحة ← ترتيب الصفحة» كل أقسام الصفحة الرئيسية بالترتيب.', { zoom: 1 });
  await s.point({ sel: 'button.grip', text: 'جديد الأسرة' }, 'الأسهم دي بتطلّع القسم لفوق أو تنزّله لتحت.');
  await s.point({ sel: 'button.btn', text: 'تعديل جديد الأسرة', up: 'li, .row, div' }, 'و«ظاهر» جنب كل قسم: لو قفلته، القسم يستخبى من الصفحة — من غير ما يتمسح.');
  await s.click({ sel: 'button.btn', text: 'تعديل جديد الأسرة', up: 'li, .row, [class*=item]', find: 'label.switch' }, { wait: 1200 });
  await s.publish();
  await s.site('/', { scrollTo: '#news, [data-section="news"], .news' });
  s.say('بعد: «جديد الأسرة» اختفى من الصفحة. ترجّعه بنفس الزرار وتنشر.', { tone: 'site' });
  s.wait(1.2);
  s.end('ترتيب الصفحة وإخفاء الأقسام', 'الأسهم للترتيب ← «ظاهر» للإخفاء ← راجع وانشر');
}
