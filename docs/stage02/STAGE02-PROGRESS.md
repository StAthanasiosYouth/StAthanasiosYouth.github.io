# Stage 02: onboarding and user experience

Owner order, 2026-12-08: build all of it as one unit, with no approval stops, then release to production after the checks pass.

Not in this stage: the admin videos, new games, Ordis, and the APK. Test content was not deleted.

## What was built

### Intro and welcome

- The intro keeps its design, music and motion.
- A double-tap or double-click skips it and lands on the welcome («اعمل حساب» / «ادخل الموقع»). The skip uses the same gesture as «حول كنيستنا».
- Inside the intro: no text selection, no blue tap highlight, and the double-tap never reaches a button under it.
- **Refresh bug fixed.** A refresh returns to the stage the person was on: intro, welcome, or guide at the same step. This is kept in `sessionStorage['athanasios.onboard.at']`.
- The path counts as done only when the person finishes or skips the short guide (`localStorage['athanasios.onboard.v1'] = '1'`). After that the intro never plays again. A device that has had an account gets the member's short welcome instead, never the card intro. Someone who saw the old «شرح الموقع» (`athanasios.siteTour`) counts as having seen the home guide.
- The welcome's music fades out and never carries into the pages. It never plays twice. Fast repeated clicks are ignored once a choice is made, and the navigation is not rebuilt.

### The short first guide, depending on the choice

| Choice | Guide | Then |
| --- | --- | --- |
| «اعمل حساب» | `join`: what an account adds, then how signing up goes (details → code → the site gives the password → ready) | `/account/` |
| «ادخل الموقع» | `home`: the home page, what is open to everyone and what needs an account, the sections (real logos and posters) | the site |

### A guide for each section

The engine is in `assets/js/guide/`. It is versioned per section. The rule and the how-to are in `docs/USER-GUIDES.md`.

| Key | Where | Steps |
| --- | --- | --- |
| home | the home page (after the welcome; also its own first visit) | 4 |
| join | «اعمل حساب» on the welcome | 5 |
| meeting | the meeting sheet | 2 |
| events | /events/ and each event page | 3 |
| competitions | /competitions/ | 3 |
| points | «نقاطي» dashboard | 3 |
| bread | «خبزنا اليومي» | 4 |
| church | «حول كنيستنا» | 3, plus a film step when the film is open |
| services | «خدماتنا» and each service page | 2 |
| voice | «صوتك يهمنا» | 2 |
| games | the game sheet | 1 |
| news | the news pages | 2 |

- Each guide shows once, on the first visit, and only when nothing else is open (no opening scene, sheet or dialog). It is never forced again.
- Each one can be stepped through or skipped (buttons, swipe, keyboard).
- It never navigates. It works when the person arrives from an outside link.
- The page then ends with a «شرح …» button. A replay always shows the newest version, in full.
- A later small change shows only that section's new steps, once (`since` + `news`).
- Pictures are the real posters, logos and covers. Old posters are labelled «من اللي فات». Example data is labelled «مثال».
- They are written in simple Egyptian Arabic, and say what a visitor can use and what needs an account.
- They support RTL, phone, desktop and the PWA, touch, mouse and keyboard, and reduced motion (no camera moves; fades only).
- «حسابي» keeps its own walkthrough (`assets/js/account/onboard.js`). Its seen-state is on the server, for every device. Moving it into the new system would have broken the account page's server flag and its tests.
- The old 13-card «شرح الموقع» (`site-tour.js`, `tour.css`) is removed.

### «كنيستنا اليوم» in «حول كنيستنا»

- Six new photos (t1–t6) are in the story's window III («صحن كنيستنا اليوم»). The window was «قريبًا» before.
- They are also in a new «جولة في كنيستنا اليوم» block, beside the historic photos, with the same prints and lightbox.

## Images

| Picture | Source | Site file |
| --- | --- | --- |
| Meeting posters (9) | `E:\` (owner's meeting posters) | `assets/img/guide/meet-*.webp` |
| Trip, conference and countdown posters | `F:\` (event images) | `assets/img/guide/trip-*.webp`, `conference-*.webp` |
| Competitions cover | owner's cover | `assets/img/guide/competitions-cover.webp` |
| Service posters (theatre, play, panorama) | `F:\` | `assets/img/guide/theatre-*.webp`, `play-*.webp`, `panorama-*.webp` |
| B.U.G HD logo | `F:\Adobe\خدام\BUG\BUG HD.png` | `assets/img/guide/bug-hd.webp` |
| The big church-story cover, the bread + occasions cover, logos | already on the site | reused |
| Church photos t1–t6 | `F:\New folder\2026_12_06` (4L9A7910, 7912, 7915, 7916, 7919, 7921) | `assets/media/our-church/today/t1–t6.webp` (1600) and `-480.webp` |

- The church photos were graded in Photoshop with `docs/stage02/church-grade.jsx`. The graded masters are in `F:\New folder\2026_12_06\graded-for-site\`. **The original files are untouched.**
- Every site file is built by `node tools/build-guide-assets.mjs`. It resizes and compresses to WebP only.
- Sizes follow how big each picture is shown. The guide images load lazily, only when that guide opens. `guide.css` loads only when a guide opens.
- The intro is not slower: `intro.js` stays under its 1.6 KB gzip budget (1286 bytes).

## Tests

- New: `tests/guides.test.mjs`, 9 tests covering the registry, versions, news, step limits, no unbuilt features, per-section state, the legacy key, and the first-visit path.
- `tests/refine-a.e2e.mjs`: the old "once a session" test encoded the refresh bug. It is replaced by the Stage 02 path: refresh mid-intro, double-click skip, refresh at the welcome, «ادخل الموقع» → guide, refresh mid-guide, skip, reload → no intro.
- Unit suite: 870/871. The one failure was already there before this stage: the SEO check flags the owner's test content (tripfake, the test competition), which is kept on purpose.
- E2E: compared with the Stage 01 base (`c91e91c`), suite by suite. See the release record below.
- Screenshots of all 12 guides, at 390×844 and 1440×900, show no page errors.

## Release record

- Pages has no staging: pushing to `main` deploys the site. The Worker was not touched in this stage, so its CI staging step had nothing to deploy.
- **Released 2026-12-08**: `main` f0107b2 (fast-forward from c91e91c). Rollback: revert f0107b2, or reset `main` to c91e91c.
- Checked live: `/assets/js/guide/engine.js` 200, the old `site-tour.js` 404, «حول كنيستنا» shows the six today photos. A first visit: double-click skip → welcome → «ادخل الموقع» → the home guide; a refresh mid-guide returns to it; skip → path done (`onboard.v1`=1, guides {home:1}), the intro gone.
- E2E against base, same results: our-church, bread-page, bread-home-slide, pages-public, comp-public, comp-portal, account-page (17/17), hub, browser, layout, nav-home, not-found, public-install, final-m, final-v, points-widget. The failures in both are older (localhost CORS, the map tiles, the owner's test content). push-hint's halo count flips in both trees under load (motion "lite").
- The project `CLAUDE.md` (the guide rule) stays local: the owner's `.git/info/exclude` keeps it out of git. The same rule is in this repo's `docs/USER-GUIDES.md`.

## Owner review fixes (2026-12-08)

The owner checked the release on a phone and sent nine screenshots. Each item and what changed:

1. **Turning the phone or tablet.** While the intro or a guide is open, `html` gets `overflow: hidden; touch-action: manipulation` (no zoom, no scroll behind). Every guide scene is measured at rest and scaled to fit its stage (`fit()` in engine.js), and refits on resize (ResizeObserver) and when fonts load. The welcome card recomputes its layout on resize. The zoom itself could not be reproduced in emulation, so these are defensive fixes. Needs a real phone and tablet.
2. **Cut text and scenes.** Fit-to-stage, plus `data-bleed` for art that may run off on purpose, and a container-query layout for the home constellation that switches to a grid on short stages. Checked by screenshots of all 22 guides at 390×844, 852×393 (phone turned) and 1440×900.
3. **Music during the guide.** The music and the narrator fade out as soon as «اعمل حساب» or «ادخل الموقع» is pressed, and are never started after a choice.
4. **The logo jumping.** The guiding state used `transform`, which replaced the logo's centring. It now uses `scale`, so the logo stays in place and dims.
5. **«اقفل».** A guide fades and settles out (`gd-out`, about 0.5 s), and so does the «حسابي» walkthrough (`ac-ob-out`). With reduced motion it closes at once.
6. **A guide on every new page.** The black-theatre page never showed its guide: `pageBusy` matched `.ic`, the page's own icons. Now only the intro (`body > .ic`) holds a guide back. New guides: `service` (a service's own page) and `event` (an event's own page). The lists (`services`, `events`) are v2. The last step of every guide says the guide is always at the end of the page.
7. **«حسابي», deeper.** Eight section guides, one for each part of the account: `my-bookings`, `my-results`, `my-points`, `my-orders`, `my-profile`, `my-notify`, `my-security`, `my-support`. Each is shown the first time that section opens, with its replay button at the end. The account home has «شرح حسابي» to replay its walkthrough. Code: `assets/js/account/guides.js`. A running competition page has no guide, so a timed quiz is never interrupted.
8. **«تبدأ منين؟».** Only «حط صورتك» is left. A competition is suggested only while one is open (`startAt <= now < endAt`), and a booking only while an event's booking window is open.

Tests: `tests/guides.test.mjs` has 13 tests. Unit tests: 874/875 (the same older SEO item). account-page e2e: 17/17. The other e2e suites give the same results as the released base. `account-badge` test 1 is flaky in both trees: it failed in 3 of 4 runs on af67576, because a tap during the account's entry view-transition is lost. The account-page byte budget has 49 bytes left.

**Released 2026-12-08**: see the commit on `main` after af67576. Rollback: reset `main` to af67576.

## Owner review, round 2 (2026-12-08)

- **Real names in guides.** A scene can show the page's own data through `ctx`. Examples are labelled «مثال».
  - A service's guide shows its team's names and roles, but never their numbers.
  - The account walkthrough greets the person by name and shows their photo.
  - A competition's guide shows its own title, questions, points and minutes.
- **The account walkthrough after sign-in** is now the guide `account`, with the same look as every other guide. It is still tracked on the server and shown once on any device. The old `.ac-ob` dialog and its CSS were removed, which also gives the account page's byte budget some room.
- **Competition page.**
  - The games opening («تحديات وألعاب», kind `challenge`) no longer plays there. The owner found it odd on a competition.
  - The page has its own guide, `competition`. It shows on the start screen only and never while the questions are on.
  - The list guide `competitions` is now v2 (the list only).
- **Music.** It stays under the welcome's guide, a little lower. It fades when the site or the account shows. The narrator still stops at the choice.
- **Tests.** account-page e2e: its axe helper now waits only for animations that end, because a guide's sky loops forever. The result is 17/17. comp-public 12/12, comp-portal 9/9, pages-public same as the base. Unit tests: 875/876 (the same older SEO item).

## Final addition: the home page's spotlight tour (2026-12-08)

The owner's order was the last item before Stage 02 closes. It adds a tour that runs on the home page itself and keeps every guide as it is.

### What was built

- **The tour** (`assets/js/tour/`, `assets/css/spot.css`):
  - The screen dims to navy and one real part of the home page stays lit inside a gold ring. A small card beside it says what that part is and where it leads, in short Egyptian Arabic.
  - The light glides to the next part and the page scrolls there. Each landing gets one soft pulse.
  - The card is placed by the room around the lit part: beside it on wide screens, under or over it otherwise, or as a wide, low card on a phone on its side. It never covers the lit part and never leaves the screen.
  - There is a progress bar and «٣ من ١٥». The controls are «التالي», «السابق» and «تخطّي الجولة» at any time, plus ← → and Esc.
- **Steps** (`tour/steps.js`):
  - The top bar: hello, the account (the bottom bar on a phone), «نقاطي», and the notifications bell.
  - Then the page, top to bottom, in whatever order the admin set: the suggestions, «صوتك يهمنا» (its slide is shown and held), the meeting, «خبزنا اليومي» and «مناسبات كنيستنا», the games, competitions, trips/conferences/bookings, news, services (by their real names), «حول كنيستنا», and contacting the service.
  - Last: the phone's bottom bar, and the two guide choices at the end of the page.
  - A step whose part isn't on the page is left out.
- **Stand-ins.** Competitions, trips and conferences, and the games show only while something is open. When nothing is, their step shows a stand-in in the section's real place:
  - It uses the competitions cover, the «Back to University» trip poster and the conference poster, and the games logo with «قريبًا».
  - It is labelled «مثال توضيحي», and the card says «مش مسابقة شغالة» or «مش حجز مفتوح».
  - It is `inert`, writes nothing anywhere, and is gone when its step ends.
  - When there is real content, the tour lights the real content instead.
- **Games.** Only as they are now: «هنا هتلاقي ألعاب الأسرة قريبًا، وهتقدر تستمتع بيها أول ما الركن يفتح.» Ordis is not mentioned.
- **Timing.**
  - The tour opens once, right after the home's first guide (the welcome's «ادخل الموقع», or the home's own first guide), once nothing else is open.
  - It never opens during the intro, the welcome or a guide.
  - It never shows together with the notifications invitation: the invitation waits for a later visit.
  - It never restarts the intro or its music.
  - Once it is finished or skipped, it is never shown again by itself.
  - Its state is kept apart from the guides (`athanasios.spot.v1`).
  - A refresh returns to the same step, with only one tour.
- **The end of the home page.** A new «تتعرّف على الموقع إزاي؟» block has two separate choices. «اتعرّف على موقع الأسرة» opens the picture guide, as before. «خد جولة في الصفحة» opens the tour. Each has its own small drawing: a fan of covers, and a page with a moving light. The share widget's old «شرح الموقع» button was removed because it is replaced by these choices. «المزيد» on the home page also has «جولة في الصفحة».
- **While the tour is on:**
  - Nothing under the dim can be tapped: a tap makes the card nod.
  - The page doesn't scroll by hand, no text is selected, and there is no blue tap flash.
  - The light and card follow the page when it is resized or the phone is turned, when pictures load, or when a new revision is drawn.
  - At the end, every stand-in is gone, scrolling and taps work again, and the page is back where it was.
- **The permanent rule** now covers the tour as well. It is in `docs/USER-GUIDES.md`, the project `CLAUDE.md` (local) and memory.

### Tests

- `tests/tour.test.mjs` (4 tests): the version and its news; unique keys; every step has its words; the stand-ins and «قريبًا»; nothing unbuilt is explained.
- `tests/tour.e2e.mjs` (11 tests):
  - The tour comes after the home guide and never over it.
  - Once it is skipped, it never shows by itself again.
  - A refresh returns to the same step.
  - Every step, on a phone, a turned phone, a tablet and a desktop: something real is lit, the card doesn't cover it, the card stays on screen, and the page is whole after.
  - Nothing open: labelled, inert stand-ins that leave with their step.
  - Real content: no stand-in.
  - A tap on the dim reaches nothing, and a turn in the middle of a step refits.
  - The two choices are separate; «السابق» and Esc work; «المزيد» has the tour.
  - Reduced motion.
- The real first-visit path was checked in a browser: intro → double-tap → «ادخل الموقع» → guide → skip → tour at «hello». No tour opened during the guide.
- Screenshots of every step at 390×844, 844×390 and 1440×900, with and without open content.
- After release, a live check found that phones hide «خبزنا اليومي»'s doors entirely. There the occasions step is left out, and the «خبزنا اليومي» step mentions «مناسبات كنيستنا» instead (8d1c91b and the next commit).
- Unit tests: 880 run, 879 pass. The one failure is the same older SEO item (the owner's test content).
- The e2e suites were compared with the base commit `5a6a76a`, suite by suite. Each suite fails the same tests in both trees: browser, refine-a, final-s, layout, pages-public, nav-home and push-hint. These failures come from localhost CORS, map tiles, and the owner's test content.
  - refine-a's «reduced motion» test is flaky in both trees.
  - layout's order lists now include the new `tour-doors` block.

### Release

- Live on the official site 2026-12-08: `main` 56f6f07 (the tour), 8d1c91b and 0d7cd41 (phone occasions fixes).
- Final live check, fresh browser, on stathanasiosyouthsafaga.social:
  - Phone: 17 steps, a refresh mid-tour returned to the same step, «خبزنا اليومي» names «مناسبات كنيستنا».
  - Desktop: 16 steps with its own occasions step.
  - Both: no overlap, no page errors, stand-ins gone at the end, `spot-on` removed, state `{v:1}`.
- Rollback: reset `main` to `5a6a76a` (the release before the tour) and push.

## Addition: the account's spotlight tour (2026-12-09)

Owner request after the home tour: a tour inside «حسابي» too, because that place matters to the people we serve.

- **«جولة في حسابك»** (`assets/js/tour/account.js`). It uses the same player as the home tour.
  - It lights the account's first page in order: the greeting, the photo, «محتاج منك», «تبدأ منين؟», the summary band, «الجاي وآخر نشاط» (computer), then every section, «خروج», and the two doors.
  - On a phone it lights the rows; on a computer, the side rail's links.
  - Parts that aren't shown are left out. There are no stand-ins.
  - A guest is told there are no points.
- **The player now takes more than one tour.** A tour is `{ key, steps, plan, label, news, root, ready, hash }`. The home tour is unchanged, with the same keys and state.
  - Each tour keeps its own state: `athanasios.spot.account.v1` / `.at`.
  - The top bar is `#topbar` or the account's `header.cbar`.
  - A tour of one screen ends when the hash changes.
- **When it opens by itself.** Once per device, never over the account's picture walkthrough.
  - A new member gets it right after the walkthrough.
  - Someone who already saw the walkthrough gets it on their next visit to «حسابي».
  - A refresh resumes it, and once it is finished or skipped it never opens by itself again.
- **Doors.**
  - The end of «حسابي» has «شرح «حسابي»» and «جولة في حسابك» side by side.
  - «الدعم الفني» has a row «جولة في حسابك», which goes to «حسابي» and opens it there.
- **Rule.** `docs/USER-GUIDES.md`, the project `CLAUDE.md` and memory now cover it: any new, changed or removed part of «حسابي» updates its steps.

### Tests

- `tests/account-tour.e2e.mjs` (4 tests, the real account page against the real Worker code):
  - A new member: the walkthrough first, then the tour, once, with «تبدأ منين؟». It never opens over the walkthrough, and the home tour's state is untouched.
  - A member with activity on a phone: 15 steps, the page whole and back at the top after.
  - A computer: 16 steps, and the rail's link is lit. A turned phone: every step fits.
  - A refresh resumes the same step. A guest gets the no-points words. «الدعم الفني» opens it on «حسابي», and going to another section ends it.
  - Every step on every size: something is lit, the card doesn't cover it, and the card stays on the screen.
- `tests/tour.test.mjs`: one more test (5 in all) for the account steps.
- Unchanged and passing: `tests/tour.e2e.mjs` (11 tests) and `tests/account-page.e2e.mjs` (17).
- Unit tests: 879 pass. Two fail, both not from this change:
  - The older SEO item, the owner's test content.
  - gold-tokens, but only in this worktree: its CSS files are CRLF on disk and LF in git, and it passes on the committed files.

### Release

- Live on the official site 2026-12-09: `main` 42544a3.
- The live files load with no page errors: 17 account steps, version 1, and the home tour's 18 steps unchanged.
- A signed-in run on the live site is the owner's to do. No account password is used by Claude.
- Rollback: `git revert 42544a3` and push. The home tour stays as it was.

## Owner fixes before going official (2026-12-09)

Three things the owner found on the live site.

### 1. «دخول حسابك من جهاز جديد» never sent

- **Cause.** The new-device check compared only the label from the user agent, «Windows Chrome». A second Chromium browser (Brave, Opera, Edge's look-alikes) or a private window on the same computer has the same label, so it never counted as new. Prod had 9 «Windows Chrome» sessions for the owner and no `acct.dev` row ever.
- **Fix.** Each browser keeps its own random id (`localStorage acct.device`) and sends it with the sign-in. The Worker stores only its SHA-256 (`account_sessions.device_key`, migration 0046). A browser whose id the account never used is new. An old cached page with no id, or an account with no id rows yet, falls back to the label, so the first sign-in after the release is not a false alarm.
- **The other member emails.** Checked: the switches are on (`MEMBER_EMAIL=1`, `accounts_mode=on`), Gmail health is OK, and code emails (OTP) go out. Every kind in `notify/member.js` has a place that queues it, and `memberKick` sends right after the routes that queue them. `acct.new` is sent only when an admin creates an account; self sign-up gets the code email, by design.
- Test: `worker/test/member-email.test.mjs`, a second browser with the same label.

### 2. The home card said «اعمل حساب» to a signed-in member

- **Cause.** The browser's back-forward cache gives back the home page as it was drawn. Back from the account page after signing in, the guest's card was still there (and after signing out, the greeting).
- **Fix.** `assets/js/home.js`: the card checks the session again on `pageshow`, on `storage` (another tab) and when the tab comes back, and swaps nudge ↔ greeting.
- Test: `tests/nav-home.e2e.mjs`, both ways, confirmed to come from the back-forward cache.

### 3. A section's guide in «حسابي» came late, and on the wrong section

- **Cause.** The guide waited 0.9 s and then about 0.8 s of calm. It also read "where am I" only after the wait, so a member who moved to another section in that time got the old section's guide there, and then the new one.
- **Fix.** `guide/engine.js`: the place is taken when the guide is asked for. It gives up if the member leaves, and an auto guide that is already open leaves with its section (not marked seen, so it comes back on the next visit). The account's sections ask for `quick`: no delay and one calm check, so the guide comes before the section is read. `account/home.js` and `account/guides.js` skip a screen that is already gone.
- Test: `tests/account-tour.e2e.mjs`, «الإشعارات» then straight to «بياناتي»: only «بياناتي»'s guide, in under 2.5 s. The «الدعم الفني» test now closes that section's first guide before using the door.

### Checks

- Worker: 595 pass. Site unit tests: 878 pass. The three that fail are not from this change: the old SEO test content, and two `tour.test.mjs` tests that split on LF in this CRLF checkout.
- E2E: account-tour 5/5, account-page, nav-home, tour. `account-badge` «the door» fails the same way on the commit before this one.

### 4. The tour card's icons were black (owner, 2026-12-09)

- The account page doesn't load `main.css`, where `.icon--line` lives, so the kicker's SVG filled black. `spot.css` now carries those rules for the card. Test: `tests/account-tour.e2e.mjs` checks the icon is a line (fill none).

### 5. «دخول جديد لحسابك» says where, like Google's (owner, 2026-12-09)

- Each sign-in keeps its network address and rough place from Cloudflare's request data: city and country, no more exact (`account_sessions.ip`, `country`, `place`, migration 0047; they go with the session rows, 30 days after the session ends).
- The email shows «المكان التقريبي» and «عنوان الـ IP» under the device. «أمان الحساب» shows the place beside each signed-in device.
- A browser this account already knows, from a country it never signed in from, also sends the email (a VPN, or a copied browser elsewhere). Another city in the same country doesn't, since phone networks move between cities.
- The privacy page should mention the sign-in address and rough place. That text is the owner's.
- Test: `worker/test/member-email.test.mjs`, a new country, a known country, and the email's words.
