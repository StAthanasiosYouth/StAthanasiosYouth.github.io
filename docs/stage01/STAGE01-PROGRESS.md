# Stage 01 — Final Polish & Full Audit: progress record

Branch `claude/quizzical-meitner-dca472`, based on `main` `ae33438`. Nothing here is deployed to staging or production.
Releasing to `main`, the Worker and the migration needs the owner's explicit approval.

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

## Waiting for the owner

1. Approve the release: staging first, then `main`, migration `0045` (before the Worker), and the Worker.
   The admin `admin-app.js` rebuild ships with `main`.
2. Unpublish the test content before launch: `events/tripfake/` and `competition/tgrba-msabqa-msh-hqyqya-lkhdam/`. Both are
   in the sitemap, and the test competition's description is too short (this fails `tests/seo.test.mjs`).
3. Recheck on an iPhone after the release: open «حول كنيستنا» on a cold cache to confirm that no font swaps.

- After the release, refresh the home link once in Facebook's Sharing Debugger so it drops its cached preview.

## Not done yet / found in the audit

- The admin review covered booking settings and every unexplained checkbox. A tab-by-tab review of every screen and dialog is still open.
- «مناسبات كنيستنا» and the games have no URL of their own; they live inside other pages. Separate search results need
  their own indexable pages, which is a decision for the owner.
- Member emails still link to `stathanasiosyouth.github.io` (`worker/src/notify/templates.js` `SITE`). That host redirects to
  the domain, but the links should move to `stathanasiosyouthsafaga.social` after checking `tools/site-domain.mjs`'s fallback switch.
- These failures existed before Stage 01 and are not caused by it: site unit #12 and #267 (known), `gold-tokens` (5 fixed golds in
  `assets/css/tour.css`), the `grants` matrix test, and the `seo` test-competition description.
