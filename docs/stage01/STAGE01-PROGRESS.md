# Stage 01 — Final Polish & Full Audit: progress record

Branch `claude/quizzical-meitner-dca472`, based on `main` `ae33438`. **Released 2026-12-08** on the owner's order: `main` `3321376`.
The Worker (API) run 47954675038 passed tests, then deployed staging (with migration 0045 and the smoke test), then production.
GitHub Pages rebuilt the site. Rollback base: `ae33438` (site) and the Worker version deployed before this run.

## Done on the branch

| # | Item | Commit | Done-when check |
| --- | --- | --- | --- |
| 2 | Church-page fonts | `85f4b47` | The header and the loading line no longer draw in a fallback face and then swap. Safari's quoted `FontFace.family` no longer defeats the fallback pin. The font budget is now 4 s. `tests/our-church.e2e.mjs`: 9 pass, 1 skip (film sample absent). |
| 3 | Age range for every participant | `c24e6e4` | The range binds the booker and every companion, and a bound event always asks each person's age. The Worker refuses counts-only group bookings and names the refused companion and range. The admin exception is «المرافقين مش ملزمين بشرط السن» (off by default). Worker `book-age.test.mjs`: 9 pass. |
| 4 | Companion links booking to own account | `5ffcc23`, `b6bde9c` (budget fix) | The booker may give a companion's email, which matches only an existing verified account. That account gets an email with a one-time signed link. Confirming needs a sign-in to that same account. Once linked, the companion sees the booking in «حجوزاتي» and gets the confirmed, rejected, cancelled and event-change emails. Migration `0045_booking_companions`. Worker `companions.test.mjs`: 3 pass. Worker suite: 594/594. |
| 5 | Admin clarity (first pass) | `bcf15c0` | Every event-booking option now has an Egyptian-Arabic hint. Options that depend on another setting hide until they apply. The last nine checkboxes that had no hint now have one. |
| 6 | Signup Arabic-name hint | live since `cf63938` | Present in production `app.js`. `tests/account-page.e2e.mjs`: 17/17. Not redone. |
| 7 | PWA icons | `01b1f54`, `cbc8675`, `2575cd6` | Both approved by the owner on 2026-12-08. The site app shows the whole logo alone. The admin app shows the same logo with the gear as a badge on its lower-right rim (owner's choice in review). The maskable icon sits inside the 80 % safe zone. Manifest icons use `?v=s01`. The favicon already matched the logo. |
| 8 | New share cover | `dab06b1` … this commit | Approved by the owner on 2026-12-08 after four review rounds. `tools/og.html` is the template; `tools/build-assets.mjs` renders it to `assets/img/og-image.png`. The family logo is in the middle, with «مناسبات كنيستنا», «خبزنا اليومي» and the games logo around it. The background is the «تاريخ وحكاية كنيستنا» cover kept deep dark, with only the two saints showing. No title dot is clipped. Every page and generated stub links `og-image.png?v=s01`, so WhatsApp and Facebook fetch the new picture rather than a cached copy. «حول كنيستنا» and events with a banner keep their own share pictures. |
| 9 | SEO | `c4047d1` | The sitemap lists the family, games, «خبزنا اليومي» and «مناسبات كنيستنا» logos with their pages (image sitemap). The Organization logo is now the 512 px logo. robots.txt still keeps `/admin/` out. |
| 10 | Five failing tests | `0f3198d` | Each was fixed at its cause. Activities: the fixture clock is pinned. Comp-engine: "older content" really has no competitions now. Gold-tokens: `tour.css` uses the gold tokens. Grants: the `.gs` Primary-only list had drifted from the Worker's, so `bread.reflections` and `voice.private` were not Primary-only there; the list is synced and a test now pins the two together. The SEO item is content (see waiting list). |
| 11 | One site name | `d99d1b0` | Every public page's `og:site_name` and the competition pages use «أسرة البابا أثناسيوس – سفاجا»; four stale pages fixed. The home page's WebSite data (`name`, `alternateName`), title and favicon agree. `/favicon.ico` now exists at the root (48 px). `tests/seo.test.mjs` pins it. |
| 12 | Browser tests follow the new booking wording | `42a1c47` | `pages-admin` used the old age labels and `book-public` the old companion-only message. Both now match what ships: `pages-admin` 11/11. |
| 13 | Church titles redrew on entry | `550a5e7` | The owner saw the font change on most titles (e.g. «أبونا القمص إبراهيم»). The cause was not the font: the title entrance eased `letter-spacing` from .04em to 0, and Chrome turns Arabic ligatures off at any non-zero spacing, so Aref Ruqaa drew wide, unjoined shapes and then snapped joined. Spacing removed (rise and fade kept); `tests/church-arabic-spacing.test.mjs` keeps letter-spacing off the page. Live. |
| 14 | Admin drag by the grip | `c50b3fc` | In the page editor's «المقاطع» and in «رتّب الكروت», dragging the grip selected text instead of moving the row (no drag code there). Shared `A.dragSort` (pointer events, works by finger); clips save at once, cards with «حفظ الترتيب». `pages-admin` drags both with a real mouse: 11/11. Live. |

## Waiting for the owner

1. Unpublish the test content before launch: `events/tripfake/` and `competition/tgrba-msabqa-msh-hqyqya-lkhdam/`. Both are
   in the sitemap and in Google's results, and the test competition's description is too short (this fails `tests/seo.test.mjs`).
   I could not do it: the admin's Google sign-in does not open from the automated tab. In the admin: open each one → unpublish → «راجع وانشر».
2. Recheck on an iPhone after the release: open «حول كنيستنا» on a cold cache to confirm that no font swaps.


## Not done yet / found in the audit

- The admin review covered booking settings and every unexplained checkbox. A tab-by-tab review of every screen and dialog is still open.
- «مناسبات كنيستنا» and the games have no URL of their own; they live inside other pages. Separate search results need
  their own indexable pages, which is a decision for the owner.
- Member emails still link to `stathanasiosyouth.github.io` (`worker/src/notify/templates.js` `SITE`). That host redirects to
  the domain, but the links should move to `stathanasiosyouthsafaga.social` after checking `tools/site-domain.mjs`'s fallback switch.
- Browser (e2e) suites: 141 of 562 fail on the released base `ae33438` as well, mostly because the pages call the live API from
  `localhost` (CORS), plus timing on a busy machine. Compared one by one, this branch adds no new failure after `42a1c47`.
  Making those suites use a local API is separate work.
- Site unit: 860/861 (the remaining one is the test-competition content). Worker: 594/594.

## Google Search Console (2026-12-08, owner's Chrome)

- **Domain move:** the old `stathanasiosyouth.github.io` property shows "This site is currently moving" to
  `stathanasiosyouthsafaga.social`, started 2026-11-30. Left as is. Every old page answers 301 to the same path on the domain.
- **Indexing (new property):** 9 indexed, 6 not. Why not:
  - `/points/`: noindex on purpose (personal page).
  - `/index.html`: alternate of `/` with the right canonical. Correct.
  - `/about/`: Google still picks the old `github.io/about/` as canonical. Normal during a move; recrawl requested.
  - `/black-theatre/`, `/silenttheatre/`, `/terms/`: discovered, not crawled yet. Up to Google.
  - `/our-church/`: the 2026-12-06 crawl saw "opens soon" + noindex (its API call failed that once). Today's live test: indexable, video detected. Recrawl requested.
  - `/competitions/`: unknown to Google. Indexing requested.
- **Sitemap:** `/sitemap.xml` read 2026-12-06, success, 16 pages. It covers every public section; the test trip and competition
  leave it once they are unpublished.
- **Canonicals:** every page declares its `stathanasiosyouthsafaga.social` URL.
- **Indexing requested** after the release: `/`, `/daily-bread/`, `/our-church/`, `/about/`, `/competitions/`.
- **In Google now:** `site:` search lists the home, privacy, about, services, events, news, about-site, daily-bread, the test trip
  and the test competition. The site name shows as the domain, and as "GitHub" on older crawls. Google has **not** adopted
  «أسرة البابا أثناسيوس – سفاجا» yet; everything it reads for that is now correct and consistent, so it needs a recrawl.
- **Images:** Google Images already has the old cover, the «مناسبات كنيستنا» and «خبزنا اليومي» logos, the black-theatre logo and the
  saints. The new cover replaces the old one after recrawl (`?v=s01`).

## Facebook share preview (2026-12-08, owner's Chrome)

- Sharing Debugger on `https://stathanasiosyouthsafaga.social/`: Facebook had no copy yet; fetched, then Scrape Again after the alt fix.
- Preview: the new approved cover (`og-image.png?v=s01`, 1200×630), title «أسرة البابا أثناسيوس الرسولي للشباب – كنيسة أبي سيفين بسفاجا»,
  the site description, canonical `https://stathanasiosyouthsafaga.social/`. Screenshot: `docs/stage01/facebook-preview-2026-12-08.jpg`.
- Fixed: `og:image:alt` still described the old picture; it now describes the approved cover on every page and in the Worker-built stubs (`2d709c2`).
- Left as is: "missing fb:app_id". It needs a Facebook app and does not change the preview. Response 206 is Facebook's partial fetch and is normal.
  `og:site_name` («أسرة البابا أثناسيوس – سفاجا») is on the page; the debugger's summary does not list it.
