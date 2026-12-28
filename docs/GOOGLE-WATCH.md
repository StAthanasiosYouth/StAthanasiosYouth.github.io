# مراقبة جوجل — موقع أسرة البابا أثناسيوس

الملف ده بيتحدّث لوحده كل يوم اتنين الساعة 11 الصبح بتوقيت القاهرة. اللي بيحدّثه أداة على GitHub اسمها `.github/workflows/google-watch.yml`، ومش محتاجة Claude ولا جهازك. وكل أسبوع بيوصلك إيميل بالخلاصة من GitHub، عن طريق Issue اسمه «مراقبة جوجل».

## الزتونة (آخر حالة)

<!-- zatona:start -->
- **الحالة:** ✅ اتحلت
- **آخر فحص:** 2026-12-28 (أوتوماتيك من GitHub)
- **المطلوب منك:** ابعت لـ Claude: «جرّب تضيف لينك الموقع لصفحة الكنيسة على خرائط جوجل». وبعدها ممكن توقف المراقبة.
<!-- state: {"canonical":"https://stathanasiosyouthsafaga.social/","coverage":"Submitted and indexed"} -->
<!-- zatona:end -->

---

## الخلفية (لو حد جديد بيقرا)

- الموقع اتنقل يوم 2026-11-24 من `stathanasiosyouth.github.io` للدومين الجديد `stathanasiosyouthsafaga.social`.
- **المشكلة:** جوجل لسه بيعرض العنوان القديم واسم «GitHub» للصفحة الرئيسية. في Search Console كاتب «Duplicate, Google chose different canonical than user»، يعني اختار `https://stathanasiosyouth.github.io/` هو الأصل.
- **اللي اتعمل:**
  - 2026-11-30: «تغيير العنوان» (Change of Address) من github.io للدومين الجديد في Search Console، والفحص عدّى كله.
  - طلب أرشفة للصفحة الرئيسية الجديدة.
  - اللينكات اللي بتشاور على موقعنا جوه الموقع بقت داخلية.
  - «صوتك يهمنا» اتنقلت جوه الموقع.
  - على صفحة الفيسبوك اتضافت لينكات Instagram وTikTok وWhatsApp Group و«موقع الأسرة الرسمي».
  - لينك الموقع اتضاف في بروفايل إنستجرام.
- **مستني:** جوجل يختار الدومين الجديد للصفحة الرئيسية. بعدها نضيف لينك الموقع في صفحة الكنيسة على خرائط جوجل. اترفض يوم 2026-12-01 برسالة «redirects to another site».
- **لو الدومين خلص** (2027-11-20) والموقع رجع لـ github.io: لازم تلغي النقل من Search Console. تدخل على خاصية github.io، وبعدين Settings ← Change of address ← CANCEL MOVE.

**الأداة بتشتغل إزاي:**
- حساب خدمة اسمه `gsc-watch@athanasios-admin.iam.gserviceaccount.com`، صلاحيته في Search Console «Restricted»، يعني بيقرا بس.
- GitHub بيدخل بيه من غير أي مفتاح سري، عن طريق Workload Identity في مشروع Google Cloud `athanasios-admin`، ومسموح بس للريبو ده.
- **توقفها:** من GitHub ← Actions ← google-watch ← «Disable workflow».
- **تشغّلها دلوقتي:** من نفس المكان ← «Run workflow».

**لو مفيش Claude ولا الأداة، تشيّك بإيدك (دقيقتين):**
1. افتح https://search.google.com/search-console على حساب جوجل بتاعك. من فوق على الشمال اختار خاصية `stathanasiosyouthsafaga.social`.
2. في خانة البحث اللي فوق («Inspect any URL») اكتب `https://stathanasiosyouthsafaga.social/` ودوس Enter.
3. استنى شوية، وبعدين بص على سطر «Google-selected canonical»:
   - لو مكتوب `stathanasiosyouthsafaga.social`، يبقى المشكلة اتحلت ✅.
   - لو لسه `stathanasiosyouth.github.io`، يبقى لسه ⏳.
4. لو اتحلت: افتح صفحة الكنيسة على خرائط جوجل ← Suggest an edit ← Add website ← حط `https://stathanasiosyouthsafaga.social/` ← Submit.

**إزاي تقرا النتيجة:**
- ✅ **اتحلت:** «Google-selected canonical» للصفحة الرئيسية بقى `https://stathanasiosyouthsafaga.social/`.
- ⏳ **لسه:** لسه `https://stathanasiosyouth.github.io/`. ده طبيعي لحد 2026-12-28.
- ⚠️ **محتاجة تدخّل:** لو عدّى 2026-12-28 ولسه زي ما هو، أو الموقع أو التحويل فيه مشكلة، أو الأداة مقدرتش توصل لـ Search Console.

---

## السجل (الأحدث فوق)

<!-- log:start -->

### 2026-12-28
- **الحالة:** ✅ اتحلت
- الرئيسية الجديدة: متأرشفة («Submitted and indexed»). العنوان الأصلي حسب جوجل: `https://stathanasiosyouthsafaga.social/`. آخر زيارة من جوجل: 2026-12-24.
- صفحة «عن الأسرة»: «Submitted and indexed»، الأصل: `https://stathanasiosyouthsafaga.social/about/`.
- الموقع: الرئيسية سليم ✅، التحويل من القديم سليم ✅، «صوتك يهمنا» سليم ✅، robots سليم ✅.
- الجديد: مفيش تغيير عن الأسبوع اللي فات.

### 2026-12-21
- **الحالة:** ✅ اتحلت
- الرئيسية الجديدة: متأرشفة («Submitted and indexed»). العنوان الأصلي حسب جوجل: `https://stathanasiosyouthsafaga.social/`. آخر زيارة من جوجل: 2026-12-17.
- صفحة «عن الأسرة»: «Duplicate, Google chose different canonical than user»، الأصل: `https://stathanasiosyouth.github.io/about/`.
- الموقع: الرئيسية سليم ✅، التحويل من القديم سليم ✅، «صوتك يهمنا» سليم ✅، robots سليم ✅.
- الجديد: مفيش تغيير عن الأسبوع اللي فات.

### 2026-12-15
- **الحالة:** ✅ اتحلت
- الرئيسية الجديدة: متأرشفة («Submitted and indexed»). العنوان الأصلي حسب جوجل: `https://stathanasiosyouthsafaga.social/`. آخر زيارة من جوجل: 2026-12-15.
- صفحة «عن الأسرة»: «Duplicate, Google chose different canonical than user»، الأصل: `https://stathanasiosyouth.github.io/about/`.
- الموقع: الرئيسية سليم ✅، التحويل من القديم سليم ✅، «صوتك يهمنا» سليم ✅، robots سليم ✅.
- الجديد: مفيش تغيير عن الأسبوع اللي فات.

### 2026-12-08
- **الحالة:** ✅ اتحلت
- الرئيسية الجديدة: متأرشفة («Submitted and indexed»). العنوان الأصلي حسب جوجل: `https://stathanasiosyouthsafaga.social/`. آخر زيارة من جوجل: 2026-12-06.
- صفحة «عن الأسرة»: «Duplicate, Google chose different canonical than user»، الأصل: `https://stathanasiosyouth.github.io/about/`.
- الموقع: الرئيسية سليم ✅، التحويل من القديم سليم ✅، «صوتك يهمنا» سليم ✅، robots سليم ✅.
- الجديد: جوجل غيّر العنوان الأصلي للرئيسية من `https://stathanasiosyouth.github.io/` لـ `https://stathanasiosyouthsafaga.social/`.

### 2026-12-01
- **الحالة:** ⏳ لسه
- الرئيسية الجديدة: مش متأرشفة («Duplicate, Google chose different canonical than user»). العنوان الأصلي حسب جوجل: `https://stathanasiosyouth.github.io/`. آخر زيارة من جوجل: 2026-11-30.
- صفحة «عن الأسرة»: «Duplicate, Google chose different canonical than user»، الأصل: `https://stathanasiosyouth.github.io/about/`.
- الموقع: الرئيسية سليم ✅، التحويل من القديم سليم ✅، «صوتك يهمنا» سليم ✅، robots سليم ✅.
- الجديد: مفيش تغيير عن الأسبوع اللي فات.

### 2026-12-01 — البداية (بإيد Claude)
- الصفحة الرئيسية الجديدة: مش متأرشفة. الأصل حسب جوجل: `https://stathanasiosyouth.github.io/`.
- `site:stathanasiosyouthsafaga.social` بيطلع 6 صفحات: privacy وabout وservices وevents وabout-site وdaily-bread.
- `site:stathanasiosyouth.github.io` لسه بيطلع 3 صفحات: الرئيسية وabout وabout-site.
- النقل في Search Console: «This site is currently moving».
- الموقع: الرئيسية بترد 200، والقديم بيحوّل 301 على الجديد.
- خرائط جوجل: إضافة لينك الموقع لصفحة الكنيسة اترفضت («redirects to another site»).
