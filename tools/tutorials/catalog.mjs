// Stage 03 — «فيديوهات الشرح»: every admin tutorial film. One entry = one short film with a computer and a phone version.
// tools/tutorials/publish.mjs builds worker/src/tutorials/catalog.js from this list (+ the films' sizes and hashes) —
// the Worker shows each servant only the films their permissions allow (GET /v1/admin/tutorials).
//
//   id       the film (tools/tutorials/scenes/<id>.mjs)       cat      its group in «مركز الشروحات»
//   title    what it teaches (the real names of the panel)     summary  one line
//   perm     who may watch: a list of permissions (any one is enough) or '*' (every servant); primary: true → the primary admin only
//   ctx      the screens / windows whose video icon offers it (the same keys as the written guide, AdminHelp A.guideContext)
//   guide    the written article it goes with (tools/source/admin-guide.mjs)
//
// The rule (docs/stage03/STAGE03.md, CLAUDE.md): an admin-facing change updates the films it touches, in the same change.

export const CATEGORIES = [
  { key: 'start', title: 'البداية', icon: 'sparkle' },
  { key: 'content', title: 'المحتوى', icon: 'megaphone' },
  { key: 'events', title: 'الفعاليات والحجوزات', icon: 'ticket' },
  { key: 'comps', title: 'المسابقات والنقاط', icon: 'trophy' },
  { key: 'bread', title: 'خبزنا اليومي وكنيستنا', icon: 'bread' },
  { key: 'site', title: 'الصفحة والصور', icon: 'layers' },
  { key: 'team', title: 'الفريق والإعدادات', icon: 'gear' }
];

export const CATALOG = [
  { id: 'welcome', cat: 'start', title: 'مرحبًا بيك في لوحة الإدارة', summary: 'تعريف سريع باللوحة: الأقسام، حالة الموقع، «راجع وانشر»، وأيقونة الفيديو.',
    perm: '*', welcome: true, ctx: ['home'], guide: 'navigate' },
  { id: 'meeting-topic', cat: 'content', title: 'إزاي تضيف موضوع الاجتماع', summary: 'الموضوع والمتكلم والبوستر، ويظهر للشباب في كارت الاجتماع.',
    perm: ['content.edit'], ctx: ['meetings', 'sheet:meeting-edit'], guide: 'meeting-edit' },
  { id: 'news-edit', cat: 'content', title: 'إزاي تكتب خبر ويظهر في الرئيسية', summary: 'العنوان والشارة والمواعيد وإشعار الجرس، وبعد النشر يظهر في الرئيسية.',
    perm: ['content.edit'], ctx: ['news', 'sheet:news-edit'], guide: 'news-edit' },
  { id: 'bell', cat: 'content', title: 'إشعارات الجرس في الموقع', summary: 'رسالة قصيرة بنوعها ومواعيدها، وبتظهر للشباب في جرس الموقع.',
    perm: ['content.edit'], ctx: ['notifications', 'sheet:bell-edit'], guide: 'bell' },
  { id: 'layout', cat: 'site', title: 'ترتيب الصفحة وإخفاء الأقسام', summary: 'الأسهم بترتب أقسام الصفحة الرئيسية، و«ظاهر» بيخبي قسم من غير ما يتمسح.',
    perm: ['content.edit'], ctx: ['layout'], guide: 'layout' },
  { id: 'event-new', cat: 'events', title: 'إزاي تعمل فعالية جديدة', summary: 'النوع والعنوان والميعاد والمكان والغلاف، وكارتها في الموقع.',
    perm: ['events.add', 'events.edit'], ctx: ['events', 'sheet:event-edit'], guide: 'events' },
  { id: 'comp-new', cat: 'comps', title: 'مسابقة جديدة في ٣ خطوات', summary: 'الاسم والنوع، المواعيد، والرابط.',
    perm: ['competitions.add'], ctx: ['comps', 'sheet:comp-new'], guide: 'comp-new' },
  { id: 'team-add', cat: 'team', title: 'إزاي تضيف خادم للإدارة', summary: 'الإيميل والدور الجاهز والمراجعة، ويدخل يلاقي الأقسام اللي دوره يسمح بيها بس.',
    perm: ['accounts.manage'], ctx: ['settings-team', 'sheet:team-add'], guide: 'team-add' },
  { id: 'activity', cat: 'team', title: 'سجل النشاط', summary: 'مين عمل إيه وإمتى في اللوحة.',
    perm: ['activity.view'], ctx: ['activity'], guide: 'activity' }
];
