# User guides (Stage 02)

The site explains itself to each person, briefly, once, section by section. This file covers how the guides work and the rule that keeps them true.

## The rule: part of the Definition of Done

**User Guide Update is part of the Definition of Done for every future user-facing feature.**

- A feature that a person sees or uses is not done until its section's guide says what it does, in the same change.
- A guide never explains something that isn't built yet, or something with no real path to it. For example, it doesn't mention the apps until they ship, or a feature before it opens.
- A small update never makes people watch every guide again. Only the section that changed shows only what changed, once.
- Old pictures (posters, photos) are labelled as old with `past()`. They never look like a current event.
- Example data is labelled with «مثال». Never use a real person's data.
- Keep a person's place on the page. A guide is a dialog over the page and never navigates.

### The home page's spotlight tour is part of the same rule

The home page has a second, separate way to learn it: the spotlight tour «خد جولة في الصفحة» (`assets/js/tour/`). It dims the screen and lights the home page's real parts one by one. The same Definition of Done applies to it:

- **Anything new on the home page** (a section, a button, a bar item): check what it means for the tour in the same change. If people need to know it, add a step to `tour/steps.js`.
- **A part whose job changes**: update its step's words.
- **A part that is removed**: remove its step.
- **A section that shows «قريبًا» and then opens** (the games corner today): update its step to say what it really does now. This belongs to that section's own launch, not to a later cleanup.
- **Ordis** (live 2026-12-10, chat opened 2026-12-11, `docs/ordis/ORDIS.md`): the tour's `ordis` step (`since: 3`, tour v3) says you can talk to him, that he can be wrong, and to keep personal data out. The privacy page has his section (#ordis). The picture guide (`home`) does not show him. A change to what he knows or keeps updates the tour step and the privacy section in the same change.
- A feature is not done if the guides or the tour become out of date because of it. Nobody has to ask for this.
- **Attendance** (2026-12-24, `docs/attendance/README.md`): members get `my-attendance`, servants get `my-scanner` (a guide of its own, so having seen one never hides the other). Tour v4 adds the `scanner` step (`since: 4`), shown only where the servant's button exists.
- **The Android app** (2027-01-01): its page is `/app/`. The welcome has a link under its two buttons (intro-card.js); the home page has a card (`app-door`), a quick link and a tile in «المزيد». Tour v8 adds the `android` step (`since: 8`, news). `/app/` explains itself as it is scrolled, so it has no guide of its own. Publish these together with the download itself.
- **The service's age** (2026-12-28, `docs/attendance/README.md`): outside it the attendance code and the points are locked, and the store is only to look at. The account's walkthrough and tour get `ctx.lock` and say so. The guides of «كود حضوري» and «نقاطي والمتجر» don't open while locked: the screen itself says why, and the guide shows the first time it opens.
- Every change to the steps raises `TOUR.v` in `tour/plan.js`. A new step worth showing to people who already took the tour gets `since: <new v>`, and `<new v>` goes into `TOUR.news`.

### The account has its own spotlight tour, under the same rule

«حسابي» (`/account/#me`) has its own tour, «جولة في حسابك» (`assets/js/tour/account.js`, owner 2026-12-09). It uses the same player as the home page's tour. The rule is the same:

- **A new, changed or removed part of «حسابي»** (a section in the rail or the rows, a block on the first page) updates `ACCOUNT_STEPS` in the same change, and raises `ACCOUNT_PLAN.v`.
- A new step worth showing to people who already took it gets `since: <new v>`, and `<new v>` goes into `ACCOUNT_PLAN.news`.
- The account's picture walkthrough (`guide/guides/account.js`) and each section's own guide (`my-*.js`) stay as they are; the tour does not replace them.

### The admin's video tutorials (Stage 03)

**Admin Video Tutorial updates are part of the Definition of Done for every future admin-facing feature or workflow change.**

The panel's films (`tools/tutorials/`, «مركز الشروحات» and the video icon of each screen) follow the same rule as the guides above: a change to an admin screen, editor, button name or workflow updates the films that show it — both the computer and the phone version — in the same change. A new admin feature gets its film, a removed one loses it. How to: `docs/stage03/ADMIN-TUTORIALS.md`.

## How it works

| Part | File |
| --- | --- |
| The list (keys, versions, titles) | `assets/js/guide/registry.js` |
| The player (dialog, steps, swipe, keys, reduced motion) | `assets/js/guide/engine.js` |
| The device state (seen versions, first-visit path) | `assets/js/guide/state.js` |
| The scene parts (icons, labels, CSSOM helpers) | `assets/js/guide/kit.js` |
| One file per guide (its steps and scenes) | `assets/js/guide/guides/<key>.js` |
| The look (player, themes, scenes, the replay button) | `assets/css/guide.css` (loaded only when needed) |
| Tests | `tests/guides.test.mjs` |

Seen-state is stored per device in `localStorage['athanasios.guides.v1'] = { key: version }`, one entry per section.

Every new page explains itself the first time it opens. A list and the page it opens have separate guides:

| Page | Guide |
| --- | --- |
| /events/ | `events` |
| an event's page | `event` |
| /services/ | `services` |
| a service's page | `service` |
| /competitions/ | `competitions` |
| a competition's page | `competition` (its start screen only) |

«حسابي»:

- Its first page has the walkthrough right after signing in: the guide `account` (`guides/account.js`), the same look as every guide, opened by `assets/js/account/onboard.js`. Its seen-state belongs to the account: it is kept on the server (`POST /v1/account/onboarded`) and applies on every device. The first page ends with a «شرح «حسابي»» button that replays it, and «الدعم الفني» ← «إزاي تستخدم حسابك» opens it too.
- Each of its sections has its own guide, `my-*`: كود حضوري (a servant gets the scanner's steps instead: `ctx.servant`)، حجوزاتي، مسابقاتي ونتايجي، نقاطي والمتجر، طلباتي، بياناتي، الإشعارات، أمان الحساب، الدعم الفني.

Pages with no guide:

- Simple text pages (privacy, terms, about the site). By the rule below, they get no guide.
- A competition while its questions are on. Its guide shows on the start screen only; a guide never interrupts a timed quiz.

Real data in a guide: a scene may read `ctx` to show the page's own things instead of an example (`autoGuide(key, { ctx })`; a replay gets the same). The account walkthrough uses the person's name and photo, a service's guide its team's names and roles (never their numbers), a competition's guide its title and numbers. Without them the scene shows its example, labelled «مثال».

### On a page

```js
import('../guide/engine.js').then(m => m.autoGuide('events', { replay: main }));
```

- The first visit shows the full guide once nothing else is open: no opening, sheet or dialog.
- The page then always ends with the «شرح …» replay button. A replay always shows the newest guide, in full.
- Inside a sheet, pass `{ within: dialog, replay: node, tone: 'sheet' }`.
- A guide that opens by itself ends with where to find it again. The default is «… في آخر الصفحة». Use `hint` to change it: `HINT_MORE` points to «المزيد» (the home), and sheets say «في آخر الشاشة دي».
- Pages whose views change by `#hash` pass `hash: true` (as «حسابي» does). A guide then never opens over the next view.
- Automated browsers (tests, audits) never get a guide on their own, unless the address has `?gd=1`.

## Scenes fit any screen

The player measures each scene at rest and scales it down when it would spill out of its stage, then centres it. It measures again when the stage changes size, for example when a phone is turned.

- A scene is measured by its words, pictures and icons, plus any element marked `data-fit`.
- An element that bleeds past the stage on purpose, such as the moving wall of posters, is marked `data-bleed` and is not measured. Labels must never sit inside such an element.
- Size a scene by its stage, not the screen. Use container units (`cqw`, `cqh`), as the home's ring of sections does, never `vw` or `vh`.

While a guide is open, the page behind it is locked: no scrolling, no double-tap zoom, and no growing wider. A guide opens softly and closes softly (`gd-in` / `gd-out`).

## Changing a guide

1. Edit `guides/<key>.js`.
2. Raise `v` for that key in `registry.js`.
3. Choose what people who already saw the guide should get:
   - Wording fixes or removed steps: nothing. People who saw the old version are just marked as seeing the new one.
   - A new feature: put `since: <new v>` on the steps that explain it, and add `<new v>` to the key's `news` list. On their next visit, people who saw the older version get only those steps, under «جديد في «…»», once.
4. Run `node --test tests/guides.test.mjs`.

## A new section

1. Write `guides/<key>.js`. `guides/news.js` is the smallest example. A guide has 1–4 steps, each a different picture built from the section's real images and the site's own parts, with the words in simple Egyptian Arabic.
2. Add it to `registry.js` with `v: 1, news: []`.
3. Call `autoGuide('<key>', { replay: <the page's main> })` once the page's content is drawn.

Never add a long guide to a simple page.

## The first visit (intro → welcome → short guide)

- The intro skips by double-tap or double-click.
- «اعمل حساب» opens `join`, then the account page.
- The music stays under the welcome's guide (a little lower) and fades when the site or the account shows. The narrator stops at the choice.
- «ادخل الموقع» opens `home`, then the site.
- A refresh returns to the same stage (`sessionStorage['athanasios.onboard.at']`).
- The path is complete (`localStorage['athanasios.onboard.v1'] = '1'`) only when the person finishes or skips the guide. After that the intro doesn't play again.

## The home page's spotlight tour («خد جولة في الصفحة»)

The picture guide `home` shows the site in posters and logos. The tour shows the home page itself: the screen dims to the family's navy, one real part stays lit inside a gold ring, and a small card beside it says what that part is and where it leads. It adds to the guides and never replaces them.

| Part | File |
| --- | --- |
| The steps (what is lit, the words, the stand-ins) | `assets/js/tour/steps.js` |
| The version (`v`, `news`) | `assets/js/tour/plan.js` |
| The player (the light, the card, scrolling, following the page) | `assets/js/tour/spotlight.js` |
| The look (loaded only when the tour opens) | `assets/css/spot.css` |
| Device state | `guide/state.js` (`spot*`) |
| Tests | `tests/tour.test.mjs`, `tests/tour.e2e.mjs` |

**When it opens by itself.** Once, right after the home's first guide ends, whether the person finished it or skipped it. That guide is either the welcome's «ادخل الموقع» or the home's own guide for someone who skipped the intro path. The tour waits until nothing else is open: no opening, guide, sheet, «المزيد», or notifications card. While the tour is due or running, the notifications invitation waits for a later visit. The tour never plays the intro or its music. People who used the site before the tour existed are not shown it automatically; they find it at the end of the page.

**State.** `localStorage['athanasios.spot.v1'] = { due: 1 }` until the tour is finished or skipped, then `{ v }`. The tour's state is separate from the guides. A refresh in the middle returns to the same step (`sessionStorage['athanasios.spot.at']`), and only one tour ever runs at a time.

**Opening it again.** The end of the home page has two separate choices: «اتعرّف على موقع الأسرة» (the picture guide) and «خد جولة في الصفحة» (the tour). «المزيد» on the home page also has «جولة في الصفحة».

**Steps.** Each step has a key, a group, `find`, and its words:

- The groups run in this order: `top`, then `page`, then `end`. Within `page`, steps are sorted by where they stand on the page, so the tour only moves down, whatever order the admin gave the sections.
- A step whose part isn't on the page is left out. For example, «خبزنا اليومي» only appears while it is open.
- A section that shows only while something is open (competitions, trips and conferences, games) gets a **stand-in**:
  - It is a copy of the real section's look with the real covers and posters.
  - It is labelled «مثال توضيحي», and the card says it is only an example.
  - It is `inert`: nothing in it can be tapped.
  - It writes nothing anywhere.
  - It is placed where the section really stands (`content.layout`), and it is removed when its step or the tour ends.
- When there is real content, the tour lights the real content instead.

**Behaviour.**

- Nothing under the dim can be tapped. A tap on the dim makes the card nod.
- The page doesn't scroll by hand while the tour is on. No text gets selected, and there is no blue tap flash.
- The light and the card follow the page when the screen is resized or the phone is turned, when pictures load, or when a new revision is drawn.
- The card is placed beside, under or over the lit part, and never covers it. When there is no room, the light is narrowed to what stays above the card. On a phone on its side the card is wide and low.
- Controls: «التالي», «السابق» and «تخطّي الجولة». The keys are ← → and Esc.
- Reduced motion turns off the glide.
- At the end, the page is whole again. The first tour ends at the top of the page; a tour opened by hand ends where it was opened.
- Automated browsers only get it with `?gd=1`.

## The account's spotlight tour («جولة في حسابك»)

| What | Where |
| --- | --- |
| The steps, the version, the doors | `assets/js/tour/account.js` (`ACCOUNT_STEPS`, `ACCOUNT_PLAN`, `spotDoor`) |
| The player (shared with the home page) | `assets/js/tour/spotlight.js` (a tour is `{ key, steps, plan, label, news, root, ready, hash }`) |
| Its device state, apart from the home's | `guide/state.js`: `athanasios.spot.account.v1` and `athanasios.spot.account.at` |
| Tests | `tests/tour.test.mjs`, `tests/account-tour.e2e.mjs` |

**When it opens by itself.** Once per device, on «حسابي»:

- A new member gets the account's picture walkthrough first. The tour follows it when it ends, and never opens over it.
- A member who already saw the walkthrough gets the tour once on their next visit to «حسابي».
- A refresh in the middle returns to the same step. Once it is finished or skipped, it never opens by itself again.
- Going to another section (a link, the back button) ends it.

**What it lights.** Only what this person has on the screen now, in this order:

1. The greeting and the photo.
2. «محتاج منك» and «تبدأ منين؟» (each only when it is shown).
3. The summary band, and on a computer «الجاي» and «آخر نشاط».
4. Every section: حجوزاتي، مسابقاتي ونتايجي، نقاطي والمتجر، طلباتي، بياناتي، الإشعارات، لون الموقع، أمان الحساب، الدعم الفني.
5. «خروج», and last the two doors.

On a phone it lights the rows of «نشاطي» and «حسابي»; on a computer, the same sections in the side rail. A servant is told that points are not for servants; someone outside the service's age is told that the code and the points are locked and the store is to look at. There are no stand-ins, because everything here belongs to the person.

**Opening it again.** The end of «حسابي» has two doors side by side: «شرح «حسابي»» (the picture walkthrough) and «جولة في حسابك» (the tour). «الدعم الفني» has both as rows too; its «جولة في حسابك» goes to «حسابي» first and opens the tour there.
