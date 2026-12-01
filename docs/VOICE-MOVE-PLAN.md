# «صوتك يهمنا» moves into the main site

Status 2026-12-01: **LIVE.** Cutover done on the owner's go (main fcd4811 + rebuilds 1d76e67, 29703fb): Worker deployed by CI,
4 old messages imported, VOICE_MODULE = 1, old Pages off (source None), Apps Script deployment archived, old repo archived.
Lesson: «Unpublish» alone left /your-voice-matters/ answering 404 («Site not found») for about 35 minutes. Only
setting the old repo's Pages source to None, then rebuilding this site, gave the path back.
On 2026-12-01 the owner asked for it all to be done in one go, with the old app's own setup as the reference
(the Sheet «صوتك يهمنا - اقتراحات ومتابعة الشباب», tab «رسائل الشباب», and the Apps Script project of the
same name). The choices in §3 follow from that.

## 1. The old app

- Repo `StAthanasiosYouth/your-voice-matters` (GitHub Pages project site at `/your-voice-matters/`): `index.html`
  is a full-screen iframe on the Apps Script web app; `apps-script/Index.html` is the whole page (HTML Service).
- Apps Script `Code.gs` (only in the Apps Script project, never in git): `CONFIG.SHEET_NAME = 'رسائل الشباب'`,
  `NOTIFICATION_EMAILS` = two servants' addresses (an email on every message), `submitMessages` validates
  (`validateItem_`, `normalizeEgyptPhone_`) and appends one row per item with an ID `VOICE-YYYYMMDD-HHMMSS-XXXXXXXX`.
- The Sheet's columns: Submission ID, تاريخ ووقت الإرسال, نوع الرسالة, الرسالة / التفاصيل, اسم المرسل, رقم المرسل,
  يريد تواصل؟, طريقة التواصل, اسم الشخص المقترح للافتقاد, رقم الشخص, المنطقة / مكان السكن, تفاصيل تساعد في التواصل,
  هل الشخص عارف؟, اسم صاحب الترشيح, رقم صاحب الترشيح, الحالة. On 2026-12-01 it held 4 messages, all «جديد».
- 7 types: suggestion, complaint, contact, followup, prayer, positive, participate. No bot check, no rate limit.

## 2. What was built

| Part | Files |
| --- | --- |
| Page `/your-voice-matters/` | `your-voice-matters/index.html`, `assets/js/voice/{page,fx,icons}.js`, `assets/css/voice.css` |
| Worker | `worker/migrations/0041_voice.sql`, `worker/src/voice/{model,public,admin}.js`, routes, `lib/perms.js`, `notify/catalog.js` |
| Admin «صوتك يهمنا» | `apps-script/AdminVoice.html` (+ `AdminPage.html` labels, `AdminStyles.html`), built into `admin/` |
| Old messages | `worker/scripts/voice-import-sheet.mjs` (the rows file stays outside the repo) |
| Local check | `worker/scripts/voice-local.mjs` (launch config `voice-api-local`: the real Worker over in-memory SQLite + the site) |
| Tests | `worker/test/voice.test.mjs`; `tests/seo.test.mjs`, `tests/legal-s8.test.mjs` updated |
| Also | sitemap (`sitemap.xml`, `Pages.gs` fixed paths), reserved page slug, `platforms.js` host, privacy §٦, `content.json` mirror |

- The page keeps the old flow and words: welcome → «حابب تقولنا إيه؟» and the 7 cards → «بياناتك» only when
  needed → the type's form → Turnstile → «إرسال» → the type's celebration (same effects as the home scene) →
  «عندك حاجة تانية؟». In the site's look (page.css bar, buttons, fields; navy and gold; the scene's icons).
- `POST /v1/voice/submit`: switch `VOICE_MODULE` → IP budget (6/min, 40/day) → requestKey replay → the old app's
  rules again on the server → Turnstile → one batch (message + activity row with the type only).
- The featured card: `experience: "voice"` already picks the scene. Its URL is an absolute https address (the
  content rules require one); with commit 8979f1a (`ownPath` in `assets/js/dom.js`) either own host renders as
  `/your-voice-matters/`. The repo mirror now says `https://stathanasiosyouthsafaga.social/your-voice-matters/`.

## 3. Decisions (taken 2026-12-01 under the owner's "do it all at once")

1. **Storage**: D1 `voice_messages`; the Sheet is no longer written. Messages stay until a servant archives or
   deletes them (no automatic deletion; the privacy page says so).
2. **Who sees them**: `voice.view` (read), `voice.manage` (done / note / archive / delete), `voice.private`
   (complaint + prayer). `voice.private` is a Primary default, like the youth's reflections. New role
   «مسؤول صوتك يهمنا» = view + manage.
3. **Notifications**: instead of the two fixed emails, the router's «important» type `voice.new` (and
   `voice.private` for complaint / prayer) to every holder of the permission, push + email, grouped per 10 min,
   opening `/admin/#open/voice/<id>`. The message carries the type only. **The second servant who got the old
   emails gets them now only once they are an admin with the «مسؤول صوتك يهمنا» role** (and `voice.private` if
   they should read complaints and prayers, as they did before).
4. **Anonymous**: an anonymous item stores no name, no phone; the IP is used for the budget only (hashed in
   `rate_limits`), never with the message. The page and the privacy page say so.
5. **Old messages**: imported once into D1 with their own IDs, `source = 'sheet'`, status «جديدة», no
   notification. The Sheet is left as it is (read-only history), not deleted.
6. **Old app**: closed only after the new page is confirmed live (§5): GitHub Pages off for the old repo, the
   repo archived (read-only), the Apps Script deployment archived — kept, not deleted, for a rollback.

## 4. GitHub Pages: the folder clash

This repo is the org site. A published project site with the same name (`your-voice-matters`) takes the path
before a folder of the org site. So while the old repo's Pages is on, the domain keeps showing the old iframe
and our new folder is hidden (on the domain and on the github.io address, which 301s to it). That makes the
order safe: merge first, switch the old Pages off last.

## 5. Cutover (each step: done when …)

1. **Merge to `main`** (with 8979f1a). CI `worker.yml` applies 0041 and deploys staging then production;
   Pages publishes the site. *Done when*: `GET /v1/voice/state` on production answers `{"on":false,…}`; the
   admin shows «صوتك يهمنا»; `/your-voice-matters/` on the domain **still** shows the old iframe (the clash).
2. **Import the old messages**: `node worker/scripts/voice-import-sheet.mjs <rows.json> <out.sql>`, then from
   `worker/`: `npx wrangler d1 execute athanasios-prod --remote --file <out.sql>`. *Done when*: the admin lists 4
   messages marked «من الشيت القديم».
3. **Switch on**: the admin → «صوتك يهمنا» → «الإعدادات» → «الصفحة شغالة» (Primary Admin). *Done when*:
   `/v1/voice/state` says `on: true`.
4. **Old Pages off**: `StAthanasiosYouth/your-voice-matters` → Settings → Pages → Branch **None** → Save
   («Unpublish» alone keeps the path routed to the old site: 404), then rebuild this site (an empty commit to
   `main`). *Done when* (≈ 1–10 min after the rebuild):
   `https://stathanasiosyouthsafaga.social/your-voice-matters/` serves the new page (no iframe), the github.io
   address 301s there, one real test message reaches the admin and the notification arrives; then the test
   message is deleted.
5. **Close the old app**: in the Apps Script project, Deploy → Manage deployments → Archive the web app; the
   old repo gets a README line («moved into the main site») and is archived. *Done when*: the old `/exec`
   answers that the app is unavailable.

## 6. Rollback

- Before step 4: nothing visible changed for visitors (the old app still answers); `VOICE_MODULE = 0`.
- After step 4: re-enable Pages on the old repo (branch `main`, root) → it shadows the folder again within
  minutes, the iframe app answers as long as step 5 was not done; set `VOICE_MODULE = 0`.
- After step 5: restore the archived Apps Script deployment first (Manage deployments → the archived one), then
  as above. Messages sent to the new page stay in D1.
- Worker: the routes are additive; `VOICE_MODULE = 0` closes them. The migration only adds a table and a setting.

## 7. Not in this move

- The promo video (`video/` in the old repo) stays there; its link is the path, which keeps working.
- A reply to the sender from the admin, or a «we read it» push — later, only on request.
- `apps-script/Grants.gs` GRANTS_PRIMARY_DEFAULT (the retired Apps Script's copy) already lacks
  `bread.reflections`; `tests/grants.test.mjs` fails on that before this change. Not touched here.
