// «إزاي تضيف موضوع الاجتماع» — المحتوى ← الاجتماعات ← «ضيف الموضوع»: the topic, the speaker, the poster, the bell, then
// «راجع وانشر» and the meeting card on the site (the home page). Demo data only.
import { asset } from '../make-assets.mjs';

export async function scene(s) {
  s.title('إزاي تضيف موضوع الاجتماع', 'الموضوع والمتكلم والبوستر — وإزاي يظهر للشباب في الموقع');
  await s.area('content', 'meetings');
  await s.point({ sel: 'h2, h3', text: 'الاجتماعات الجاية', up: 'section, .card, .panel' }, 'في «المحتوى ← الاجتماعات» هتلاقي كل أحد جاي في كارت لوحده.', { zoom: 1 });
  await s.point({ sel: 'button', text: 'ضيف الموضوع' }, 'دوس «ضيف الموضوع» على الأحد اللي عايزه.');
  await s.click({ sel: 'button', text: 'ضيف الموضوع' });
  s.unfocus();
  await s.point('input::مثلاً: حياة التسليم', 'اكتب الموضوع واسم الخادم أو المتكلم.', { zoom: 1.5 });
  await s.type('input::مثلاً: حياة التسليم', 'حياة التسليم');
  await s.type('input::مثلاً: أبونا أنطوني عياد', 'أبونا مثال');
  await s.point('button::ارفع بوستر', 'لو عندك بوستر للاجتماع، ارفعه من «ارفع بوستر».');
  await s.click('button::ارفع بوستر', { real: false, snap: false });
  await s.upload('dialog[open] input[type=file]', asset('poster-meeting.jpg'));
  await s.point({ sel: 'label.check', text: 'اعمل إشعار بالموضوع في الجرس' }, 'وعلّم هنا لو عايز الشباب يلاقوا إشعار بالموضوع في الجرس.');
  await s.click({ sel: 'label.check', text: 'اعمل إشعار بالموضوع في الجرس' }, { ax: 0.95 });
  await s.point('dialog[open] button::إضافة', 'وبعدين «إضافة».');
  await s.click('dialog[open] button::إضافة', { wait: 1600 });
  s.unfocus();
  s.say('الحفظ لوحده مش معناه إن الموضوع ظهر للشباب. لسه محتاج *نشر*.', { tone: 'warn' });
  await s.point('#publish-open', 'دوس «راجع وانشر».');
  await s.click('#publish-open', { wait: 2600 });
  s.say('هنا بتشوف كل اللي اتغيّر قبل ما يوصل للموقع.');
  await s.point('dialog[open] .sheet__foot .btn--primary', 'لو كله تمام، دوس النشر.');
  await s.click('dialog[open] .sheet__foot .btn--primary', { wait: 3000 });
  s.say('اتنشر ✓ التغييرات على الموقع دلوقتي.', { tone: 'ok' });
  await s.site('/');
  await s.point({ sel: 'section, article, .card', text: 'حياة التسليم', page: true }, 'وده كارت الاجتماع في الصفحة الرئيسية: الموضوع والمتكلم ظهروا للشباب.', { tone: 'site' });
  s.unfocus();
  s.end('إزاي تضيف موضوع الاجتماع', 'اكتب ← احفظ ← راجع وانشر ← يظهر للشباب');
}
