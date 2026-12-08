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

«حسابي» keeps its own walkthrough, `assets/js/account/onboard.js`. Its seen-state belongs to the account: it is kept on the server and applies on every device.

### On a page

```js
import('../guide/engine.js').then(m => m.autoGuide('events', { replay: main }));
```

- The first visit shows the full guide once nothing else is open: no opening, sheet or dialog.
- The page then always ends with the «شرح …» replay button. A replay always shows the newest guide, in full.
- Inside a sheet, pass `{ within: dialog, replay: node, tone: 'sheet' }`.
- Automated browsers (tests, audits) never get a guide on their own, unless the address has `?gd=1`.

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
- «ادخل الموقع» opens `home`, then the site.
- A refresh returns to the same stage (`sessionStorage['athanasios.onboard.at']`).
- The path is complete (`localStorage['athanasios.onboard.v1'] = '1'`) only when the person finishes or skips the guide. After that the intro doesn't play again.
