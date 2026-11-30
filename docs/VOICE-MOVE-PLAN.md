# «صوتك يهمنا» moves into the main site — plan

Status: **proposal, waiting for the owner's decisions (§4).** Nothing is built yet.

Goal: `/your-voice-matters/` becomes a page of this repo (like the plays'
pages and the fun days' pages), sending to the Cloudflare Worker with
Turnstile; the messages show in the admin and notify the servants; the
featured card points at `/your-voice-matters/`; the old Apps Script app
closes only after the owner says so.

## 1. What the old app is (read in full)

Source: `D:\private_projects\your-voice-matters-main`
(`StAthanasiosYouth/your-voice-matters`).

- `index.html` (GitHub Pages) is only a full-screen iframe on the Apps Script
  web app `/exec`. The project site is served at `/your-voice-matters/` on the
  family domain (GitHub serves an org's project sites under the org site's
  custom domain).
- `apps-script/Index.html` (9,516 lines, ~117 KB) is the whole front end: an
  HTML Service template (`<?= pageTitle ?>`, `<?= serviceName ?>`), Cairo from
  Google Fonts, images from `raw.githubusercontent.com`, a welcome screen, 7
  single-choice cards, a "your details once" profile card, one form per type,
  Egyptian mobile validation (Arabic/Persian digits converted), a
  per-type celebration popup (canvas confetti / hearts / stars / ripples /
  candle / calm lights, with sound; skipped on reduced motion), "send
  another?" → thank-you screen.
- It sends `google.script.run.submitMessages({ profile: { name, phone },
  items: [ one item ] })`. Item fields: `type, message, identity
  (anonymous|named), wantsContact (yes|no), contactMethod
  (whatsapp|call|visit|any), contactAddress, personName, personPhone,
  personArea, personDetails, personConsent (yes|not-sure), participationArea
  (organization|activities|media|acting|music|followup|other)`.
- Types: `suggestion, complaint, contact, followup, prayer, positive,
  participate` (the README lists 7; the task brief named 6 — `participate`
  is the 7th).
- **The server side (`.gs`: `doGet`, `submitMessages`) is not in any repo.**
  The README says so ("not in this repository yet"). So where the messages
  are kept today (almost certainly a Google Sheet bound to that script) and
  who is told (an email? nobody?) can only be read in the Apps Script editor
  under the owner's Google account. → question D0.
- No bot protection, no rate limit: anyone can post any number of messages.

## 2. The new version

### 2.1 Page

- `your-voice-matters/index.html`: a hand-written shell in the same frame as
  the plays' pages (`black-theatre/`): same CSP, `look.js`, the `pbar` header
  («ارجع للموقع»), local Cairo font, own icons (`icons.js` `voice`), the
  family navy + gold (DESIGN.md already calls these "shared with صوتك
  يهمنا"). Canonical/OG built by the page tools, never a hard-coded host in
  the code.
- `assets/js/voice/*.js` + `assets/css/voice.css`: the same flow as today
  (cards → profile → one form → send → celebration → again / thanks), the
  same words and the same 7 types, redrawn in the site's current style
  (DESIGN.md + the strict design-match rule: shots go to the owner before
  the build is called done). The celebration canvas effects come over;
  sounds follow the site's sound switch.
- Logo/banner from `assets/img/` (copied once, webp), no
  `raw.githubusercontent.com`, no Google Fonts.
- Turnstile widget like the booking page (`assets/js/page/turnstile.js`),
  token fetched fresh after any error.
- Works without an account. If a youth account is signed in, name/phone
  fill in (still editable) — only when the item is "named"/needs contact.

### 2.2 Worker

- Migration `0041_voice.sql`: table `voice_messages`
  (`id, ref, type, created_ms, identity, name, phone, wants_contact,
  contact_method, address, person_name, person_phone, person_area,
  person_details, person_consent, participation_area, message,
  status (new|seen|handled|archived), handled_by, handled_ms, note,
  delete_after_ms`) + settings `VOICE_MODULE` (switch, default `0`).
- `worker/src/voice/public.js`: `GET /v1/voice/state` (switch + Turnstile
  site key), `POST /v1/voice/submit`. Order like booking: switch → IP budget
  (`ratelimit.js`) → shape → requestKey replay (`idempotency.js`) →
  validation (same rules as today, server side) → Turnstile → one INSERT +
  activity row. **An anonymous item stores no name and no phone at all**
  (they are dropped on the server even if sent), and the IP is never stored
  with the message.
- `worker/src/voice/admin.js`: list (filter by type/status), read one, mark
  seen/handled + a short note, archive, delete (perm-gated), CSV export
  (`exports.export_pii` when it holds phones).
- Permissions: new module `voice: ['view', 'manage', 'sensitive']`
  (see D2). Mapped in `ROUTE_PERMS`; `perms.test.mjs` covers it.
- Notifications: activity `voice.new` in `notify/catalog.js`,
  `important`, grouped (10 min), recipients = holders of the permission for
  that type. The message says only "رسالة جديدة في صوتك يهمنا: <type
  label>" + a deep link to the admin tab — never the text, a name or a
  phone (the catalog's rule).

### 2.3 Admin

- A «صوتك يهمنا» tab in the current admin (existing components, the
  Phase 8B look): list with type chips and status, a reading pane, "تم
  التواصل / تم" + note, archive. A badge with the count of new ones.
- `apps-script/Admin*.html` → `npm run build-admin` as usual.

### 2.4 Content

- Featured card `url` → `/your-voice-matters/` (same-site path; with
  `ownPath` from 8979f1a an old absolute link also renders as a path).
  `experience: "voice"` already picks the scene, so the `platforms.js`
  host stays only as a fallback (add nothing host-specific).
- `about/index.html`, the walkthrough card and `privacy/` get one line each
  (privacy wording → owner, like the pending privacy text).

## 3. GitHub Pages: does `your-voice-matters/` in this repo clash?

**Yes.** This repo is the org site (`StAthanasiosYouth.github.io`). The
project site `StAthanasiosYouth/your-voice-matters` is served at the same
path, and a published project site takes precedence over a same-named
folder in the org site. While the old repo's Pages is on, our new folder is
invisible on the domain (and on the github.io 301). That is useful: the new
page can be merged and live-hidden first.

Order (each step has a "done when"):

1. Build + tests, Worker deployed with `VOICE_MODULE=0`, migration applied.
   *Done when:* `/v1/voice/state` answers `on:false`; the admin tab shows
   (empty).
2. Merge the page to `main`. *Done when:* `/your-voice-matters/` on the
   domain **still** shows the old iframe (proves the shadowing) and the new
   page is checked where it can be seen (a query string cannot reach a
   shadowed folder, so: a local build against the Worker staging, or the
   temporary path of D5).
3. Owner tests on staging: sends each of the 7 types, sees them in the admin,
   gets the notification. Owner approves the shots.
4. Switch on: `VOICE_MODULE=1`, featured card URL → `/your-voice-matters/`,
   publish. Then **disable Pages on the old repo** (Settings → Pages →
   Source: None). *Done when:* within ~10 min the domain path shows the new
   page; `stathanasiosyouth.github.io/your-voice-matters/` still 301s to it;
   one real test message arrives.
5. Old app: the old `/exec` keeps answering for anyone who saved it until the
   owner closes it (D4). The old repo gets a README note and is archived
   (read-only), not deleted.

Rollback (any time after step 4): re-enable Pages on the old repo (branch
`main`, root) → it shadows the folder again within minutes, the iframe app
still works as long as the Apps Script deployment was not removed; set
`VOICE_MODULE=0`; revert the featured card URL with a publish restore. Keep
the Apps Script deployment alive until the owner closes it, so this rollback
stays possible.

## 4. Decisions for the owner

- **D0 — the old backend.** Open the Apps Script project behind the `/exec`
  and tell us (or share read access to) the `.gs`: which Sheet, who gets
  an email. Needed for D3 and to match today's notifications.
- **D1 — where messages are kept.** Recommended: D1 (`voice_messages`), like
  bookings, nothing in Sheets. Kept 12 months, then deleted automatically
  (handled + anonymous ones could be shorter). Alternative: keep forever.
- **D2 — who sees them.** Recommended: new permission `voice.view` for
  suggestion / positive / participate / contact / followup; a separate
  `voice.sensitive` for **complaint and prayer** (only the Primary Admin by
  default, plus who the owner ticks). `voice.manage` to mark/archive/delete.
  Alternative: one permission for all types.
- **D3 — privacy and anonymous sending.** Recommended: anonymous items keep
  no name, phone or IP in the database (cannot be traced back even by the
  admin); a line under the form says so plainly. Named ones keep name +
  phone only. Notifications carry no text. Followup: the other person's
  data is kept only with the same retention.
- **D4 — the old messages.** Options: (a) leave them in the Sheet, read-only,
  nothing moved (recommended: no copying of personal data); (b) import into
  D1 once (needs the Sheet's columns, D0); (c) export and delete the Sheet
  after N months. And when to remove the Apps Script deployment (suggested:
  30 days after the switch, with no rollback needed).
- **D5 — testing before the switch.** Recommended: test on the Worker
  staging + a local build (the folder is shadowed on the domain until the
  old Pages is off). Alternative: a temporary hidden path
  `/your-voice-matters-new/` with `noindex`, removed after the switch.
- **D6 — design.** Recommended: keep the old app's flow and words, redraw in
  the site's current look (navy + gold, the site's cards and buttons), keep
  the welcome screen and the per-type celebrations. Shots go to the owner
  before step 3.

## 5. Not in this move

- The promo video in the old repo (`video/`) stays there; its QR/link
  already points at the path, which keeps working.
- Push notifications to the sender ("we read your message") — later, only on
  request.
