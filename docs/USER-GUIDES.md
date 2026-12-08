# User guides (Stage 02)

The site explains itself to each person, briefly, once, section by section. This file covers how the guides work and the rule that keeps them true.

## The rule: part of the Definition of Done

**User Guide Update is part of the Definition of Done for every future user-facing feature.**

- A feature that a person sees or uses is not done until its section's guide says what it does, in the same change.
- A guide never explains something that isn't built yet, or something with no real path to it. For example, it doesn't mention Ordis, the apps, or the admin videos until they ship.
- A small update never makes people watch every guide again. Only the section that changed shows only what changed, once.
- Old pictures (posters, photos) are labelled as old with `past()`. They never look like a current event.
- Example data is labelled with «مثال». Never use a real person's data.
- Keep a person's place on the page. A guide is a dialog over the page and never navigates.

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
- Each of its sections has its own guide, `my-*`: حجوزاتي، مسابقاتي ونتايجي، نقاطي والمتجر، طلباتي، بياناتي، الإشعارات، أمان الحساب، الدعم الفني.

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
