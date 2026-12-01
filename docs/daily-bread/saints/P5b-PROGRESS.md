# P5b — التفاعل مع «مناسبات كنيستنا»: التقدم والرجوع

الفرع: `claude/daily-bread-p5b-react-836990` (من `origin/main` ‏`f7fd334`، بعد قفل P5).
الخطة: [`P5b-PLAN.md`](P5b-PLAN.md).

## الخطوة أ: المعاينة والخطة (2026-12-01) — مستنية موافقة صاحب المشروع

- **المعاينة:** [`p5b/index.html`](p5b/index.html): ١٦ شاشة × كمبيوتر ١٤٤٠ وموبايل ٣٩٠ في `p5b/shots/`. النسخ اللي تتجرب: `p5b/member.html` و`p5b/admin.html`.
  - **صفحة الموقع:** اتصورت من الصفحة الحقيقية **زي ما اتبنت في P5** على كود الـWorker الحقيقي (`p5b/tools/capture-page.mjs` ← `p5b/page-shell.json`، نفس عالم `tests/bread-occasions.e2e.mjs`): يوم أبي سيفين (٤ ديسمبر) في «النهارده» و«كنيستنا»، وعيد الإيبارشية (١٤ يونيو). بـ`main.css` و`nav.css` و`bread.css` زي ما هم، وطبقة `p5b/p5b.css` (`ot-*`) بس.
  - **الأدمن:** شكل الأدمن الحقيقي (`p3/admin-shell.json`)، و`admin/admin.css` و`p3/p3-admin.css` زي ما هم. **مفيش CSS جديد في الأدمن:** كارت، وفلاتر، وعنصر التأملات (`ba-refl-item`)، وشباك الأدمن، و`setcard`/`setrow`/`switch`.
  - **الصور من جديد:** السيرفر `bread-docs` (`node docs/daily-bread/tools/static.mjs 4341`) شغال، وبعدها `cd tools && node --experimental-sqlite --no-warnings ../docs/daily-bread/saints/p5b/tools/shoot.mjs 4341`. بيقع لو فيه تمرير جانبي: **مفيش**.
  - **الأسامي والتعليقات أمثلة.** مفيش بيانات حقيقية.
- **القرارات المقترحة** (مين يعمل إيه، والخصوصية، والمدة، والحفظ، والصلاحية، والمفتاح `BREAD_TALK`): `P5b-PLAN.md` §٢.
- **مفيش تغيير** في الـWorker ولا D1 ولا الأدمن ولا الموقع. مفيش deploy. مفيش لمس لـ`BREAD_MODULE` ولا `BREAD_OCCASIONS` ولا `NOTIFY_*` ولا `PUSH_*` ولا `PERMS_ENFORCE`.

## الرجوع

- **الخطوة أ:** ملفات في `docs/` بس (مستثناة من الموقع). الرجوع = `git revert` للـcommit بتاعها.
- **بعد التنفيذ:** `BREAD_TALK = 0` من الأدمن أسرع رجوع، والـWorker بـ`wrangler rollback` للنسخة اللي هتتكتب هنا وقت النشر. 0042 بتزوّد بس (`P5b-PLAN.md` §١١).
