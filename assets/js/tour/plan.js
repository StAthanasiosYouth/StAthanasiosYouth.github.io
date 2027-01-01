/*
 * THE HOME PAGE'S SPOTLIGHT TOUR — its version (Stage 02, final addition). Kept apart from the steps so the home
 * page can decide, for a few bytes, whether the tour is due without loading it.
 *
 *   v      raise it whenever the steps change (a step added, removed, or its words changed).
 *   news   the versions that ADDED a step worth showing people who already took the tour: on their next visit to
 *          the home page they get only the steps marked `since: <that version>` («جديد في الصفحة»), once. Leave it
 *          empty for wording fixes and removals.
 *
 * The rule (docs/USER-GUIDES.md): a new, changed or removed part of the home page updates tour/steps.js and this
 * version in the same change. A section that opens after showing «قريبًا» updates its step too.
 */

export const TOUR = { v: 8, news: [2, 3, 4, 8] };   // 2: Ordis (أورديس) joined the site · 3: you can talk to him (Stage 04B) · 4: the servants' scanner · 8: the Android app
