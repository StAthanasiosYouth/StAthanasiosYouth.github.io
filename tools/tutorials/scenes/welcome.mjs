// «مرحبًا بيك في لوحة الإدارة» — the welcome film: the home, where the sections are, the state of the site,
// «راجع وانشر», the video icon. Optional to watch; always in «مركز الشروحات». Demo data only.
export async function scene(s) {
  s.title('مرحبًا بيك في لوحة الإدارة', 'من هنا بتدير موقع الأسرة كله — في دقيقة هنعرّفك على اللوحة', 'أهلًا بيك في الخدمة');
  await s.point('section.hero', 'دي «الرئيسية»: أول حاجة بتشوفها. فيها اللي مستنيك النهارده وأرقام سريعة.', { page: true, zoom: 1 });
  if (s.d) await s.point('#rail-nav', 'كل الأقسام في القايمة اللي على اليمين: الشغل، الموقع، والفريق.', { page: true, zoom: 1 });
  else await s.point('#dock', 'الأقسام في الشريط اللي تحت. والباقي كله جوه «المزيد».', { page: true, finger: true });
  if (s.m) {
    await s.click('button.dockbtn--more', { wait: 1000 });
    s.say('هنا المحتوى، الفعاليات والصفحات، الصور، السجل، والإعدادات.');
    s.wait(1.2);
    await s.run(`document.querySelector('dialog[open] .sheet__foot button, dialog[open] button[aria-label="قفل"]')?.click()`, { wait: 900, trans: 'unsheet' });
  }
  if (s.d) await s.point('.app__main .tabs, .topbar__title', 'وكل قسم ليه أجزاء فوق — دوس على اللي محتاجه.', { page: true });
  if (s.d) await s.point('#status', 'هنا بتعرف حالة الموقع: لو فيه تعديلات لسه الزوار مش شايفينها.', { page: true });
  s.unfocus();
  s.flow({ title: 'أي تعديل بيمشي كده', nodes: [
    { icon: 'edit', title: 'تعدّل', sub: 'في أي محرر' },
    { icon: 'save', title: '«إضافة» أو «حفظ»', sub: 'بيتحفظ مسودة' },
    { icon: 'send', title: '«راجع وانشر»', sub: 'مرة واحدة لكل التعديلات', on: true },
    { icon: 'site', title: 'يظهر على الموقع', sub: 'للشباب كلهم' }
  ] });
  await s.point('#publish-open', s.d ? '«راجع وانشر» الدهبي: منه التعديلات بتوصل للموقع.' : 'الزرار الدهبي ده هو «راجع وانشر»: منه التعديلات بتوصل للموقع. النقطة عليه = فيه تعديلات مستنية.', { page: true });
  await s.point('#help-open', 'ولو احترت في أي جزء: أيقونة الفيديو دي بتفتح شرح الجزء اللي إنت فيه، فيديو ومكتوب.', { page: true, zoom: 1.6 });
  s.unfocus();
  s.card({ icon: 'video', kick: 'مركز الشروحات', title: 'كل فيديوهات الشرح في مكان واحد', sub: 'من أيقونة الفيديو ← «مركز الشروحات». شوف اللي محتاجه وقت ما تحتاجه.' });
  s.end('ربنا يبارك خدمتك', 'اللوحة بين إيديك — وإحنا معاك خطوة بخطوة');
}
