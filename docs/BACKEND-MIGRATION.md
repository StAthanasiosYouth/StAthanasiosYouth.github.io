# Backend migration — final architecture roadmap

Rev. 3, 2026-10-15. Supersedes rev. 1–2 (study, publish separation, site-wide target), which are folded in here.
Status (2026-10-15): **Phase 0 done. Phase 0.5 and Phase 1 *foundation* in progress/done — see `worker/README.md`.** Booking pilot not enabled (needs review + R2).
Amended 2026-10-20: Phase 5 = 5A accounts-first (`docs/YOUTH-ACCOUNTS-PLAN.md` rev. 5) + member email (`docs/MEMBER-NOTIFICATIONS-PLAN.md`); Phase 1.5 and the current roadmap table: `docs/BOOKING-PHASE1-COMPLETION-PLAN.md` §10.
Amended 2026-10-21 (owner): the browser-side Review moves from Phase 2 to Phase 4 (it needs the pages/competitions drafts and the builders, which move to the Worker in Phase 4); Phase 2 keeps today's server-side Review, diffed against the Worker's live revision in `worker` mode. Plan: `docs/PUBLISH-SEPARATION-PLAN.md`.
Amended 2026-10-21: Phase 9 native mobile apps (Admin + Youth Portal, Capacitor + native FCM, web/PWA kept) added after Phase 8; groundwork in Phase 6 (§22.2).
Amended 2026-10-27 (owner): Phase 10 interactive games platform added after Phase 9 as a documented future phase (§22.3). Planning only; it does not change Phases 1–9.
Approved 2026-10-15: implementation on Cloudflare account `menazakmena@gmail.com`; booking storage D1 + R2 (EVENTS.md §1 revised).
Amended 2026-10-22 (owner): no plan step or phase is gated or scheduled by a number of days. Progress = steps done and their checks passing; effort estimates in dev-days were removed from every plan. Functional time rules stay (retention, token/session/OTP expiry, reminder timing, rollback retention windows, provider deadlines).
Code base inspected: `origin/main` @ `1ce107b`. Limits and prices come from official pages fetched 2026-10-14/15 (sources at the end).

Approved earlier (2026-10-14):
- Workers + D1, incremental, no big-bang.
- Booking/payment pilot first.
- Publish separated from deploy, after the pilot.
- GitHub Pages, Firebase push and Google Sign-In kept.
- Production untouched during Phase 0.

---

## 0. Decision summary

| Question | Answer |
| --- | --- |
| End state | **B — full Apps Script exit**, reached through A (hybrid) step by step. Not a big-bang |
| Why not stay hybrid forever | Phase 0 proved every remaining Apps Script job has a clean, free Cloudflare equivalent, including push fan-out (tested on Free via Queues). Keeping Apps Script for "Google jobs" would mean two runtimes, two deploys, two auth checks, two secret stores and a server-to-server channel, all to keep jobs that Workers do as well. Every action left on Apps Script keeps its ~2 s floor |
| Better architecture (C)? | None found. Durable Objects-as-database gives the same latency as D1 here with worse tooling. Supabase, Firebase and the VPS options were rejected in rev. 1 (pausing, uncapped billing, cold starts, self-ops) |
| What Google stays for | **Google Sign-In** (OAuth client) and **Firebase Cloud Messaging**. Both are Google Cloud services, not Apps Script. Sheets and Drive end up **archived, read-only** |
| Hosting | **GitHub Pages on `stathanasiosyouth.github.io` stays.** It serves code, assets, page shells and public media. Published *content* comes from the Worker, with a static fallback. A custom domain is optional later |
| Measured speed-up | Every API action **~0.1 s** warm from here (p50 88–148 ms), against an Apps Script floor of **1.9–3.4 s** for an empty call. That is ~20× |
| Cost at our scale (~300 public users, ~7 admins) | **$0.** All usage is below ~10% of free limits. Optional $5/mo Workers Paid for 30-day backups |
| Biggest speed win first | Fastest felt win: Phase 0.5 front-end quick wins (done). Biggest structural wins: Phase 2 (publish visible instantly) and Phase 4 (every content save ~3.6 s → ~0.15 s) |
| Exact next phase | **Phase 1 — Foundation + booking pilot**, after the 3 decisions in §26 |

---

## 1. Phase 0 results (2026-10-15, isolated spike)

**Setup.**
- Worker `ath-phase0-spike` on `menazak-lab.workers.dev`.
- Two isolated D1 databases: `weur` and `eeur`.
- One test queue.
- **Synthetic data only**: 3,000 participants, 15,000 ledger rows, 1,500 bookings and 1,500 payments, plus a copy of the public `content.json`.
- Production, the live site and Apps Script were not touched.

**How it was measured.** Client = this machine (the admin's network). Code and raw numbers: `spike/phase0/` (`bench.mjs`, `results-*.json`).

### 1.1 Latency (ms, warm connection unless noted)

| Operation | p50 | p95 | Notes |
| --- | --- | --- | --- |
| **Apps Script, empty call (no Sheets)** | **2,190** | **3,389** | Same session, same network. Real admin actions add Sheet work on top (§13) |
| Worker, no DB | 73 | 81 | Served from Milan/Zurich (Cloudflare picked MXP/ZRH from this network) |
| New connection incl. TLS (first call) | 219 | 236 | What a freshly opened page pays once |
| D1 ping — `weur` / `eeur` | 101 / 88 | 132 / 113 | **`eeur` ~13 ms faster from here** |
| Simple read (row + balance) `weur` / `eeur` | 102 / 87 | 129 / 97 | |
| Filtered list (group + search + count) | 102 | 115 | |
| Full registry, 3,000 rows (266 KB) | 159 | 173 | SQL 6 ms; the rest is transfer |
| Public content (19 KB JSON) / 304 not-modified | 103 / 105 | 109 | ETag works |
| Save + activity row (atomic batch) | 110 | 273 | |
| Booking submit (idempotent) | 109 | 394 | |
| Confirm booking (capacity-guarded) | 109 | 245 | |
| Add payment (idempotent + activity + new total) | 148 | 473 | 2 round trips to D1 |
| Redeem (balance + stock guarded) + ledger charge | 112 | 628 | |
| Google-style RS256 token verify | 66 | 78 | No CPU-limit errors over 30 runs |

### 1.2 Correctness under concurrency (all requests fired at once)

| Test | Result |
| --- | --- |
| 200 confirms against capacity **50** | **exactly 50 seats confirmed**, 50 reported confirmed, 0 errors (wall 3.1 s; p50 1.8 s under that artificial pile-up) |
| 120 redeems, stock **10**, 40 wallets that could afford 2 each | **exactly 10 redeemed, 0 negative balances** (wall 0.53 s) |
| 50 duplicate payments with the same idempotency key + 50 distinct | **exactly 51 rows, total 600** (1 + 50) |
| 300 booking submits at once | 299 ok, **1 transient `D1_ERROR: Network connection lost`** → writes must be idempotent and retried (they are, by key) |
| 100 reads at once | 0 errors, p50 202 ms |

### 1.3 Platform limits verified empirically

| Check | Result |
| --- | --- |
| Subrequests per invocation (Free) | **Exactly 50**; the 51st fails with "Too many subrequests" |
| Push-style fan-out through **Queues on Free** | 300 simulated sends in 7 batches of 45, **all done ~9 s after enqueue, 0 failures** |
| Google JWKS fetch from a Worker | Works; cached per isolate |
| Import write cost | Seeding ~23k rows cost **~90k rows written**, because index entries count. **A full data migration must be split across days or done in a $5 month** (§20) |
| Free daily quota used by the whole Phase 0 | `weur` 97k rows read / 93k written (mostly the seed); `eeur` 13.6k written |

### 1.4 What Phase 0 did not measure

- Mobile data (expect +50–200 ms).
- A real Google ID token. The RS256 cost is identical; the real token is checked in Phase 1.
- Turnstile.
- Workers Cache on workers.dev.
- FCM topic delivery to web.

All are Phase 1 checklist items.

### 1.5 Conclusions

1. **Latency target met with a large margin.** Every routine operation is ~0.1 s server-confirmed, and ≤ 0.65 s p95.
2. **Atomic patterns are correct** with no interactive transactions: guarded single statements, atomic batches, UNIQUE idempotency keys.
3. **Use `eeur`** as the D1 location.
4. **Retries are required.** Transient D1 errors happen under bursts; every write carries an idempotency key and the client retries with backoff.
5. **Push fan-out works on Free** through Queues. Put ~45 tokens *per message* so a broadcast costs ~3 queue ops per 45 subscribers, not 3 per subscriber.
6. Nothing found forces Workers Paid at our scale.

---

## 2. Final target architecture

```
                       GitHub (source of truth: code, history, public static files)
                         │ push → GitHub Actions → wrangler deploy (Worker) + Pages build (site)
                         ▼
Visitor / Admin browser ── stathanasiosyouth.github.io  (GitHub Pages)
   │                        shells, JS/CSS, fonts, public media, last published snapshot (fallback)
   │
   └── fetch ──► Cloudflare Worker  api.<sub>.workers.dev
                   ├─ D1 (eeur): drafts, published revisions, private data, ledgers, activity
                   ├─ R2 (private): payment proofs, media originals
                   ├─ Queues: push fan-out, GitHub mirror commits, heavy jobs
                   ├─ Cron (≤5): scheduled pushes, retention, mirror retries
                   ├─ → GitHub API: publish snapshots, new-slug stubs, public media commits
                   ├─ → FCM HTTP v1: push (service-account JWT signed in the Worker)
                   └─ → Google JWKS: admin sign-in verification

Backups: D1 Time Travel (7 d) + nightly GitHub Actions `wrangler d1 export` → encrypted → private backup repo
Google: OAuth client (Sign-In), Firebase project (FCM). Apps Script: retired. Sheets/Drive: archived read-only.
```

---

## 3. Does Apps Script remain?

**Final state: no.**

During migration it keeps every module that has not moved yet, plus the publish build until Phase 4. After Phase 7 it has no deployment and no triggers. The project is archived for 90 days, then deleted.

### 3.1 Requirements for full removal, and their status

| Apps Script job today | Replacement | Verified |
| --- | --- | --- |
| API router, auth, sessions, locks | Worker + D1 | Phase 0 |
| Sheets as database | D1 tables (§12) | Phase 0 |
| Script Properties (secrets, switches) | Worker secrets (secrets) + D1 `settings` (switches) | standard |
| CacheService | D1 rows with TTL / Worker memory / HTTP caching | standard |
| LockService (one global lock) | Guarded statements, idempotency keys, row versions | Phase 0 races |
| Drive media library | R2 (originals) + GitHub (public files) | R2 free 10 GB |
| GitHub publish (UrlFetch) | Worker → GitHub API (4–5 requests per commit) | docs; ≪ 50 subrequests |
| FCM fan-out (UrlFetch `fetchAll`) | Queues consumer, 45 per batch | **Phase 0** |
| FCM OAuth (`computeRsaSha256Signature`) | WebCrypto RS256 in the Worker | Phase 0 (RS256) |
| Time triggers (scheduled push, daily jobs) | Cron Triggers (5 on Free, 1-minute granularity) | docs |
| openrouteservice route proxy | Worker fetch + D1 cache + daily budget | trivial |
| Recovery admin (HtmlService) | Not needed: after migration it would only see frozen Sheets. Recovery = D1 Time Travel + `wrangler` + backups | — |
| Sheets as hand-editable data | Admin UI + XLSX export/import (already exists for participants) | exists |

### 3.2 Is full removal worth it?

Yes, at the end. The last jobs (push, triggers, route) are small once everything else has moved. What it buys:
- one runtime, one deploy, one test stack, one auth path;
- no 2 s floor anywhere;
- no Google quota surprises (UrlFetch 20k/day, 30 concurrent executions);
- no "as Me" execution tied to one personal Google account.

The trade-off is that Cloudflare becomes the single vendor for live data. It is mitigated by:
- nightly off-Cloudflare encrypted backups;
- portable SQLite;
- GitHub keeping all code and public content.

---

## 4. GitHub Pages: what stays, what moves

| Stays on GitHub Pages | Moves |
| --- | --- |
| All code (JS/CSS/HTML shells, admin SPA), fonts, icons, manifest, service worker | **Published content** (`content.json`, `page.json`, `event.json`, `comp.json`): served by the Worker from D1 revisions; GitHub keeps a background snapshot as history + fallback |
| Public media files (committed at upload time, in the background) | **Media originals / library**: R2 |
| Page shells/stubs per slug (`/events/<slug>/`, `/black-theatre/`, `/competition/<slug>/`), with OG tags | New slugs: shown at once through a `404.html` shell; the stub is committed in the background (§19) |
| Code deploys (~1 min Pages build) | Content publishing no longer triggers a deploy, except the tiny background stub/snapshot commits |

---

## 5. «راجع وانشر» in the final architecture

```
«راجع»   browser: build(draft) with the shared pure builders → diff against the live revision (ETag-cached)  ~0.1–0.3 s
«وانشر»  Worker: re-build + validate (schema, "no private data" scan) → one D1 batch:
          insert revision(s), flip `live`, enqueue mirror job → reply                       ~0.15–0.4 s
visitors next page load reads the new revision (new ETag)                                     immediately
background Queue job: one GitHub commit (snapshot JSON + changed stubs) → mark mirrored     ~5–60 s, nobody waits
undo     «ارجع للنسخة اللي قبلها»: flip `live` to an older revision (+ mirror)                ~0.15 s
```

**Safeguards:**
- Publish is serialized by a claim row in `publish_jobs`, not a global lock.
- The revision being published must match the one the admin reviewed (same rule as today).
- GitHub being down never blocks publishing. The admin sees «نسخة GitHub متأخرة» until the mirror catches up.

---

## 6. Where public content, drafts and versions live

| What | Where |
| --- | --- |
| Drafts (links, sections, contacts, sessions, news, games, notifications, activities/types, pages, page media, events, servants, pay methods, settings) | **D1** draft tables, one row per entity, with `version` for conflict detection |
| Published versions | **D1 `published_revisions`**: immutable, every version kept, one `live` per (kind, key) |
| Public read path | Worker GET with ETag → browser. Fallback: last mirrored snapshot on GitHub Pages |
| History / audit | D1 revisions + GitHub commit per publish + `activity` |
| Competition definitions | `comp_versions` (immutable per version) in D1; public part published like other content |

---

## 7. Where private data lives

- **D1 only**, location `eeur` (EU).
- Private data includes: participants (names, phones, birth dates, code hashes/encrypted codes), submissions/answers, ledger, redemptions, bookings, payments, admin devices, push tokens and activity.
- **Never** on GitHub, in published revisions, in push payloads, or in Activity `changes`. The existing test that guarantees this is extended to the Worker's public responses and every revision.
- **Secrets** live only as Worker secrets: `COMP_SECRET`, `CODE_PEPPER`, `CODE_KEY`, the FCM service account, the GitHub token, the openrouteservice key and the backup public key.

---

## 8. Media, payment proofs and other files

| Files | Where | Why |
| --- | --- | --- |
| Public images/videos (existing 21 MB) | **Repo / GitHub Pages**, unchanged | Free CDN, cached, versioned |
| New public media | Browser processes it (as today) → Worker → original to **R2** + derivatives committed to **GitHub at upload time** (Queue job). Publish never moves bytes | Instant publish; free hosting |
| Media library originals (Drive today) | **R2 private bucket**; one-time copy of the existing Drive library in Phase 4 (~21 MB) | Drive needs user-OAuth plumbing from a Worker (service accounts can't own files in a personal Gmail Drive) |
| Payment proofs / booking attachments | **R2 private bucket**, admin-only streaming, deleted after 60 days | Private by default, free egress |
| Exports (XLSX) | Generated in the browser (`admin/xlsx.js`), not stored | As today |
| Backups | Encrypted, in a private GitHub repo | Off-Cloudflare copy |

---

## 9. Google Sign-In / admin authentication

**Sign-in.**
- Same Google Identity Services button and the same OAuth client ID.
- The browser holds the ID token in memory, as today.

**Server check.** The Worker verifies the token **locally** against Google's JWKS. It checks the RS256 signature (66 ms p50 round trip in Phase 0), `aud`, `iss`, `exp` and `email_verified`. There is no call to Google's `tokeninfo` per request.

**Who is an admin.**
- `admins` table in D1, keyed by email **and** Google `sub`; ≤ 20 admins, with a primary admin who can't be removed.
- `GOOGLE_ONLY_FUNCTIONS` keeps requiring a fresh Google token for allowlist and device changes.

**Sessions, presence and edit locks** (Phase 3).
- `sessions`, `presence`, `edit_locks` rows with expiry.
- One live session per account, as today.
- Heartbeat becomes a cheap D1 upsert, with no global lock.

**Trusted devices.**
- The `adm1.` HMAC challenge flow is ported as-is.
- Device secrets move into D1 (encrypted with a Worker secret).

**During Phase 1–2 (hybrid):**
- The Worker accepts the same Google token.
- The allowlist is synced from Apps Script on change.
- Booking edit locks live in D1.

**Not used:** passwords, Supabase/Firebase Auth, Cloudflare Access.

---

## 10. Firebase push

**Kept as is:** the Firebase project, web SDK, service worker and **FCM HTTP v1**.

**Sending.**
- Worker signs the service-account JWT and caches the access token (~1 h).
- Broadcast: D1 subscriber rows → Queue messages of **45 tokens each** → consumer sends them → dead tokens (`UNREGISTERED`) are pruned.
- Phase 0 timing: 300 recipients in ~9 s.
- Admin notifications use the same path.

**Scheduled pushes** come from a 1-minute cron that reads `push_schedule`.

**Native apps (Phase 9).** The same FCM v1 path also serves native Android/iOS tokens from the Capacitor apps. Phase 6 makes the device registry and payload builder platform-aware (§22.2.4).

**Watch item:** FCM is moving web registration to Firebase Installation IDs and a new `register()` API. Legacy IID topic endpoints shut down on 2027-09-29. We don't use topics, and per-token v1 sends are unaffected. Adopt the new client API when convenient (Phase 6).

---

## 11. Sheets and Drive

| | During migration | Final |
| --- | --- | --- |
| Sheets | Source of truth for modules not yet moved. A moved module's tabs become **frozen** (protected + renamed `_frozen_…`) | **Archived, read-only.** Nothing reads or writes them. Reports come from XLSX exports in the admin |
| Drive | Media library until Phase 4; booking proofs never go there | Archived after the one-time copy to R2 |
| Optional | A nightly XLSX/CSV snapshot to Drive *can* be added later if leadership wants Google-side reports. It needs a user OAuth refresh token. **Not planned by default** | — |

---

## 12. Database design direction

**Common rules:**
- Text IDs copied verbatim from Sheets (`p-…`, `cmp-…`, `l-…`, `evt-…`, …).
- Money as integer EGP; times as epoch ms.
- Append-only ledgers (points, payments) with totals derived by indexed `SUM`.
- `UNIQUE` idempotency keys; `version` on editable rows.
- Column names mirror COMPETITIONS.md / EVENTS.md, so a reverse export to Sheets is a straight copy.

### Bookings and payments (Phase 1)

| Table | Contents |
| --- | --- |
| `event_cfg` | Synced from Sheets until Phase 4, then the `events` draft table owns it: capacity, price, `payment_mode`, `opens_at`, `closes_at`, state |
| `bookings` | `id`, `event_id`↓, `status` (pending/confirmed/rejected/cancelled), `seats`, `amount_due`, `name`, `phone`, `participant_id`, `client_key` UNIQUE, `status_token_hash`, decided by/at |
| `payments` | Append-only. `id`, `booking_id`↓, signed `amount`, `method`, `servant_id`, `received_at`, `proof_id`, `recorded_by`, `voids_id` (partial UNIQUE), `idem_key` UNIQUE |
| `proofs` | `id`, `booking_id`, `r2_key`, `mime`, `bytes`, `sha256`, `delete_after` |

### Participants (Phase 5)

| Table | Contents |
| --- | --- |
| `participants` | `id`, `name`, `phone`, `birth_date`, `grp`, `responsible_servant`, `active`, `code_hash` UNIQUE, `code_enc`, `code_version`, `version` |
| `age_rules` | — |

Codes, hashes and the same secrets carry over unchanged, so **every printed code keeps working**.

> **Superseded (2026-10-20):** Phase 5 starts with **5A, accounts-first**: the participant row is the youth account (email + generated password, no codes, no migration). Schema: `docs/YOUTH-ACCOUNTS-PLAN.md` rev. 5 §20, including `member_outbox` and `member_prefs` for member email (`docs/MEMBER-NOTIFICATIONS-PLAN.md`).

### Competitions (Phases 5–6)

| Table | Contents |
| --- | --- |
| `competitions` | Draft |
| `questions` | Draft, ordered |
| `comp_versions` | Immutable definition snapshot per published version (replaces the chunked `Snapshots` tab) |
| `submissions` | `id`, `comp_id`, `participant_id`, `client_key` UNIQUE, answers JSON (private), score, status, graded by/at |

### Points (Phase 5)

| Table | Contents |
| --- | --- |
| `points_ledger` | Append-only. `participant_id`↓, `season_id`↓, signed `delta`, `reason`, `ref`, `idem_key` UNIQUE |
| `seasons` | — |
| `season_totals` | Materialized at season close and for leaderboards (recomputed on change, so the 5M/day read budget isn't burned) |

### Store (Phase 5)

| Table | Contents |
| --- | --- |
| `store_items` | `cost`, `stock`, schedule |
| `redemptions` | `request_key` UNIQUE, `status`, `item_id`↓ |
| `store_settings` | — |

Redeem = one guarded `INSERT … SELECT` + ledger charge in one batch (Phase 0 test).

Member email for points, store and competition results (2026-10-20): the outbox row is written in the **same batch** as the ledger / redemption / grading change it reports; auto-graded points are credited at once and their display follows result visibility (`docs/COMPETITIONS.md` §20, `docs/MEMBER-NOTIFICATIONS-PLAN.md` §3–§4).

### Activity (Phase 3)

`activity`:
- Columns: `id`, `at`↓, `actor`, `action`, `entity_type/id/title`, `summary`, `changes` (≤ 1 KB, no private data), `device`.
- Same-actor edits within 10 minutes are merged into one row.
- Kept 365 days / 5k rows; trimmed by cron.
- Written **in the same batch** as the action, so it is never lost and never adds latency.

### Content, pages and events (Phase 4)

| Table | Contents |
| --- | --- |
| Draft tables per entity | `links`, `sections`, `contacts`, `sessions_cal`, `news`, `games`, `notifications`, `activities`, `types`, `pages`, `page_media`, `events`, `servants`, `pay_methods`, `settings`, `media` |
| `published_revisions` | `kind`, `key`, `rev`, `json`, `etag`, `live`, `published_by/at`, `github_commit` |
| `publish_jobs` | — |

### Platform

`admins`, `sessions`, `edit_locks`, `admin_devices`, `push_subs`, `admin_push_subs`, `push_log`, `push_schedule`, `api_log` (latency/outcome sampling), `rate_limits`, `jobs`.

---

## 13. Site-wide performance targets

"Today" = realistic warm latency: the repo's cost model (`tools/profile-admin.mjs`) calibrated to the measured floor. Cold starts add 5–15 s.
"Target" = server time from Phase 0 measurements; add 50–200 ms on mobile data.

| Action | Today | Target | Class |
| --- | --- | --- | --- |
| Admin open / sign-in | 3–15 s | **< 0.8 s** (one bootstrap call) | server |
| Filters / search / sort | instant (local) – 4 s (server-paged) | **instant** local; ≤ 0.2 s server-paged | instant |
| Open an editor | instant from cache + ~3 s detail | **instant** + 0.1 s | instant |
| Save a draft (news, link, section, page, event, comp basics, question) | ~3.6 s | **instant UI**, 0.1–0.3 s confirm | optimistic (drafts only) |
| Show/hide, reorder, archive, soft-delete with undo | ~3.4 s | **instant UI**, 0.1–0.2 s | optimistic |
| Review «راجع» | ~4.1 s | **0.1–0.3 s** | server/local |
| Publish «وانشر» → visible | ~7 s + ~60 s | **0.15–0.4 s, visible at once** | server + background mirror |
| New page/event live | ~4 s + publish + 60 s | live at once; SEO stub ~1–2 min (background) | server + background |
| Booking submit (public) | (new) | 0.1–0.4 s | server, idempotent |
| Confirm/reject booking | (new) | **0.1–0.25 s** | server, never optimistic |
| Record / void / refund payment | (new) | **0.15–0.5 s** | server, never optimistic |
| Proof upload | Drive 4–8 s | 0.5–2 s (phone upload speed) | external-bound |
| Participant add / code reset | ~3.0 s | 0.1–0.3 s | server |
| Participant field edit | ~3.6 s | instant UI | optimistic |
| Participant import (≤ 3,000) | several s | 1–3 s (+ write budget, §20) | server, progress |
| Points adjust | ~3.5 s | 0.1–0.3 s | server |
| Store redeem / approve / cancel | 3–5 s, `busy` in bursts | 0.1–0.65 s | server |
| Competition start / submit (public) | 2.5–5 s, `busy` in bursts | 0.1–0.5 s | server |
| Close / finalize / regrade / season close | ~3.4 s+ | 0.2–1.5 s | server, progress for big ones |
| Activity log | instant + 2–3 s refresh | instant + 0.1 s | instant |
| Heartbeat / presence | ~2–3 s under the global lock | 0.1 s, no lock | background |
| Admin notifications | +0.5–2 s on the action | 0 on the action | background |
| Push to visitors | 5–60 s blocking | instant "queued"; delivered in ~10 s per 300 | background |
| Media upload / trim | 4–10 s + browser processing | upload-bound; GitHub commit in background | external-bound |
| Public page first view | 0.2–0.4 s (static) | same (shell) + ~0.1 s content | instant |
| Code deploy | ~1 min | ~1 min, only for code | external-bound |

**Cannot be instant:**
- Phone uploads.
- Browser video processing.
- Push delivery itself.
- GitHub Pages deploys (code, plus background stubs/snapshots).
- A first visit on a slow network.

**Optimistic UI rules.**
- **Allowed** for drafts under an edit lock, toggles, reorders, display names, alt text and soft deletes with undo.
- **Never** for money, capacity, points, stock, participant codes, publish, permanent deletes or allowlist changes.
- A failed optimistic change rolls back visibly, with a retry.

---

## 14. Background / asynchronous jobs

All of these run on Queues or Cron, with the job state visible in the admin.

- GitHub mirror commits: published snapshots, new-slug stubs, public media derivatives.
- Push fan-out (visitors + admins) and scheduled pushes.
- Proof retention (60 days), activity/log trimming, expired sessions/locks.
- Leaderboard / season-total recompute after ledger changes.
- Nightly backup (GitHub Actions, outside Cloudflare).
- Sheets reverse-export during rollback windows only.

**Never asynchronous:** the decision part of payments, capacity, points, stock, codes and publish. These are always confirmed by the server before the UI says "done".

---

## 15. Caching strategy

| What | How | Invalidation |
| --- | --- | --- |
| Published revisions | ETag + `no-cache` → 304 (Phase 0: 105 ms; tiny payload); static fallback on GitHub Pages | New revision = new ETag |
| Live event status (seats, open/closed) | Response cached 15–30 s | TTL. Decisions are always re-checked inside the transaction |
| Leaderboards / season totals | Summary rows | Recomputed on change |
| Competition definitions | Immutable per version → long `max-age` | Version in the URL |
| Admin lists | Browser memory/IndexedDB, stale-while-revalidate (extends today's Media/Activity pattern) | Per-table `version` → 304 or delta |
| Google JWKS, FCM access token | Worker memory | Per `Cache-Control` / expiry |
| **Never cached for decisions** | balances, stock, capacity, payment totals | — |

Workers Cache (the 2026 feature) bills **every** request, including static hits. Not needed at our scale.

---

## 16. Transactions and concurrency

1. **One guarded statement or one atomic `batch()` per critical operation.** D1 has a single writer, and Phase 0 proved exact capacity, stock and balance under 200 simultaneous requests.
2. **UNIQUE idempotency keys** on every create (`client_key`, `idem_key`, `request_key`). Replays are no-ops, which makes retries safe.
3. **Client retry with backoff** on network/5xx/`D1_ERROR` (seen 1 in 300 under burst), always with the same key.
4. **Row `version`** on drafts: `UPDATE … WHERE id=? AND version=?`. On conflict the admin sees «حد عدّل ده» instead of losing edits. Edit locks stay for the UX.
5. **Publish** is serialized by a claim row in `publish_jobs`.
6. **No global lock anywhere.** If a future flow truly needs read-decide-write in code, it uses a Durable Object for that one flow.
7. **Batch sizes** stay ≤ ~100 statements (Free allows 50 queries per invocation; bulk imports are chunked by a Queue job).

---

## 17. Backup, versioning and rollback

| Layer | Mechanism |
| --- | --- |
| Point-in-time | D1 Time Travel: **7 days on Free**, 30 on $5 |
| Nightly off-Cloudflare | GitHub Actions: `wrangler d1 export` → encrypted with a public key whose private half is held offline by 2 admins → committed to a **private** backup repo. Restore drill once per phase |
| Content versions | Every publish kept in D1 `published_revisions` + a GitHub commit (public data only) |
| Code | GitHub; Worker versions (`wrangler rollback` to a previous version in seconds) |
| Payments, points | Append-only; corrections are reversal rows |
| Proofs | R2 only, 60-day life. *Not* backed up off-Cloudflare by default; payment rows are the record (decide in §26 if you want a copy) |
| Module rollback | §23 |

---

## 18. Domain strategy

| | Keep `stathanasiosyouth.github.io` (**chosen**) | `*.workers.dev` | Custom domain later (~$10/yr) |
| --- | --- | --- | --- |
| Role | Public site + admin, unchanged URLs | **API host only** (and staging previews) | Optional upgrade: whole site on Workers Static Assets |
| Push subscribers / installed admin app / trusted devices | kept | n/a | **lost** (new origin): re-subscribe, re-trust |
| Old links | — | — | GitHub 301-redirects `github.io/<path>` to the domain automatically |
| Cost | $0 | $0 | ~$10/yr |

**API hostname.** It is `<worker>.<account-subdomain>.workers.dev`. The spike used the account subdomain `menazak-lab`. For production, use the church-owned account and a fitting subdomain (it can be changed later).

**If a custom domain is ever wanted**, do it early. The longer we wait, the more push subscribers have to be re-collected. Before moving:
- ship a service-worker handover;
- add the new origin to the OAuth client;
- show a re-subscribe prompt.

---

## 19. SEO and link-preview implications

- **Existing pages: no change.** The static stubs with OG tags stay.
- **Content edits** to existing pages: Google renders JS (it indexes the updated content). WhatsApp/Facebook previews read the stub's OG tags. When the title, description or image changes, the stub is re-committed in the background (~1–2 min).
- **New slug:** visitors see it at once through `404.html` (HTTP 404 status). Crawlers and previews get the real stub with a 200 status after the background commit (~1–2 min). An acceptable gap for us.
- **Custom domain (optional):** removes the gap, because the Worker renders OG tags on the server for any slug (HTMLRewriter).
- **Fallback:** if the API is down, pages render from the last snapshot, so SEO and availability never depend on the Worker.

---

## 20. Free-tier limits and what happens at them

| Limit (Free) | Our expected use | If hit |
| --- | --- | --- |
| Workers 100k requests/day | ~1–5k/day (bursts ≤ 20k) | Error 1027 until 00:00 UTC (02:00/03:00 Cairo). Public pages fall back to the static snapshot; admin shows a clear error |
| 10 ms CPU per request (soft) | RS256 verify and 3,000-row JSON passed in Phase 0 | Error 1102. Keep heavy work in Queues/browser; $5 removes it |
| 50 subrequests per invocation | Max ~6 per admin action; push batched at 45 | Error for the extra fetches (Phase 0 confirmed) |
| D1 5M rows read/day | < 300k/day with indexes + summary rows | Queries fail until 00:00 UTC |
| D1 100k rows written/day (**index entries count**) | < 5k/day normally | Writes fail until 00:00 UTC. **Data migration** of a big module must be spread across days (or done in a $5 month) |
| D1 500 MB per DB | < 50 MB | Writes blocked (alert at 50%) |
| R2 10 GB, 1M/10M ops per month | < 1 GB | **Billed** above the free tier (R2 is metered; enabling R2 is expected to require a payment method on file — confirm in Phase 1). At < 1 GB we are ~10× below; add a billing notification |
| Queues 10k operations/day | ~3 ops per 45 tokens → trivial | Sends delayed |
| Cron 5 per account | 2–3 needed | — |
| D1 Time Travel 7 days | — | Longer history needs $5 (30 d) or the nightly backups |

Alerts: a daily cron reads the usage counters and pushes an admin notification at 50% of any daily limit.

---

## 21. Expected cost at our actual scale (~300 public users, ~7 admins)

| Item | Monthly |
| --- | --- |
| Cloudflare Workers + D1 + R2 + Queues (Free) | **$0** |
| GitHub (Pages, Actions on the public repo, private backup repo) | **$0** |
| Firebase FCM, Google Sign-In | **$0** |
| **Total** | **$0** |
| Optional: Workers Paid (30-day Time Travel, no 10 ms CPU or daily caps) | $5 |
| Optional: custom domain | ~$10/yr |

Usage at this scale is < 10% of every free limit. **No surprise bills:** Workers/D1/Queues on Free have no metered billing (hard stops). R2 is the only metered product (likely needs a card on file to enable); it bills only above 10 GB / 1M writes / 10M reads per month, and proofs are deleted after 60 days, so we stay far below. A Cloudflare billing notification covers it.

---

## 22. Migration order (no big-bang)

| Phase | Scope | Speed effect | Gate |
| --- | --- | --- | --- |
| **0 ✔ Spike** | Isolated Worker/D1/queue, benchmarks | — | Passed (§1) |
| **0.5 ✔ Front-end quick wins** (alongside Phase 1; shipped, `perf/phase05` merged) | Optimistic draft saves, stale-while-revalidate on every list, pre-warm call on admin open, admin push moved off the reply path (1 small Apps Script change). Front-end work carries over unchanged | **First felt win** | Drafts feel instant |
| **1 ✔ Foundation + booking pilot** (+ **1.5 ✔** admin access & notifications, `docs/BOOKING-PHASE1-COMPLETION-PLAN.md` §10) | Production Worker (church account), D1 `eeur`, R2, CI deploy, nightly backup, auth + allowlist sync, admin transport routing, CSP, retries. EVENTS.md 4–6 on the Worker; event config synced from Apps Script; public seats/status reads. **One small event first** | Bookings born fast | One real event clean; restore drill (launch gate still open: BOOKING-PHASE1 §6) |
| **2 ✔ Publish separation** (done 2026-10-22; shadow duration waived by the owner, `docs/PUBLISH-SEPARATION-PLAN.md`) | `published_revisions`, public loaders (Worker + static fallback), Apps Script publish posts its build to the Worker, background GitHub mirror, `404.html` shell, Review diffed against the live revision (the browser-side Review moved to Phase 4), revision restore | **Publish visible at once; ~7 s + 60 s → ~3 s** | Equal shadow hashes, staging rehearsal and rollback drills passed (the original 1–2 week duration was waived by the owner 2026-10-21) |
| **3 ✔ Admin platform** (done 2026-10-22, `docs/ADMIN-PLATFORM-PLAN.md`) | Sessions, presence, edit locks, activity, admins, devices, bootstrap call | Heartbeat ~2–3 s under the global lock → ~0.2 s, no lock. Panel load < 1 s **moved to Phase 4** (the content state is still Sheets) | Admin chrome off Apps Script — met |
| **4 Content + pages/events + media** | Draft tables + the pure builders in the Worker; publish fully in the Worker; browser-side Review (moved from Phase 2, owner 2026-10-21: the same builders, same outputs as today's Review); «راجع وانشر» dialog 4 → 3 steps (Review → Publish → Live on the site; no GitHub / GitHub Pages wait in the UI, the GitHub mirror stays in the background — owner 2026-10-22); Drive library → R2 one-time copy; upload-time GitHub commits | **Biggest everyday win: every content save ~3.6 s → ~0.15 s; publish < 0.4 s** | Content tabs frozen |
| **5 Registry + points + store + competitions runtime** | 5A accounts-first (YOUTH-ACCOUNTS-PLAN rev. 5; no participant migration) incl. member email core + booking/payment emails (MEMBER-NOTIFICATIONS-PLAN); 5B points, store, competitions on the Worker incl. results/points/store emails. Data migration of the remaining modules (dry run → freeze → copy → verify → flip; copied in batches that stay under the D1 write limits) | Public bursts and all those screens ~0.1–0.5 s; no `busy` | Balances/stock verified equal; member email staging rehearsal |
| **6 Competition authoring, seasons, push, route** (started 2026-11-02, `docs/PHASE6-PLAN.md`) | Push via Queues + cron; schedule; openrouteservice; **native-app push groundwork (§22.2.4)** | Push no longer blocks; everything off Apps Script | Apps Script has no live callers |
| **7 Retirement** | Remove `script.google.com` from config/CSP, undeploy, delete triggers, archive Sheets/Drive read-only, keep the project 90 days | — | §25 checklist |
| **8 Complete Admin UI/UX redesign** (after 7 / 7a and retirement) | Visual and interaction redesign of every Admin module on the finished backend. Spec: §22.1 | Clearer, faster admin work; no backend effect | §22.1 acceptance criteria |
| **9 Native mobile apps** (after 8) | Admin and Youth Portal as installable apps: Capacitor + native FCM, Android first, iOS after. Web/PWA stays, same backend. Spec: §22.2 | Reliable background push; no backend effect | §22.2 acceptance criteria |
| **10 Interactive games platform** (last, lowest priority; after 9 is officially closed and only on the owner's explicit order) | Six ready-made games on one shared engine (Durable Object per live session) + the Admin «الألعاب» area + separate Host accounts; sub-phases 10.0–10.4. Spec: §22.3 | New feature; no effect on existing screens | §22.3 acceptance criteria |
| Optional: custom domain (unnumbered; was "Phase 8") | Whole site on Workers Static Assets | Instant new-slug previews | Only if wanted; best done early (§18) |

**Rules across all phases:**
- **One writer per module at any moment.** No dual writes.
- Each phase ships behind a switch.
- Production is changed only at the phase's cutover step.

### 22.1 Phase 8 — Complete Admin UI/UX redesign

Decided 2026-10-20 (owner). No further Admin modules are planned, so all functional work and the Cloudflare migration finish first. The full visual redesign is done once, at the end, on a stable backend. Planning only: nothing is built until a separate execution approval.

**Until Phase 8 (Phases 1–7):**
- Build new functionality normally, **with the existing admin components only** (buttons, sheets, tabs, cards, chips). No new one-off visual patterns. This keeps Phase 8 a restyle of a few patterns instead of many.
- Fix only **essential usability issues**: an issue that blocks a task, invites a wrong or destructive click, hides or truncates data, or blocks keyboard/screen-reader use. Everything else goes into the Phase 8 backlog (below).
- Already known essential items (each still needs its own approval):
  - native date/time fields truncated in the event editor sheet (`10/31/20`, `08:00 P!`);
  - the handover list uses a plain-text «إلغاء» for a destructive void, the same word as the sheets' Cancel. Needs a distinct label (for example «إلغاء التسليم») and a confirm.
- Phase 1.5 builds the **permission-aware navigation model** (which modules a user sees) as data/logic. Phase 8 only restyles it.
- Phase 4 builds the **R2 media upload flow** functionally (direct upload, progress, errors). Phase 8 redesigns its presentation.
- The **public (visitor) InstaPay/wallet payment step** stays in Phase 1 §4.7 (BOOKING-PHASE1-COMPLETION-PLAN). It is not Admin and is not deferred.

**Dependencies:**
- Hard: Phase 6 done (every Admin screen exists) and Phase 7a done (notification audit).
- Preferred, as decided: Phase 7b retirement done. The admin then has a single transport (Worker), so the Apps Script call paths are gone from `admin-app.js` before its UI is reworked.
- Not dependent on the optional custom domain.

**Prerequisites (first step of Phase 8):**
- Screenshot baselines of every Admin screen at 3 widths (phone 375, tablet 768, desktop 1440+), extending `admin/layout-check.js`.
- A feature-parity inventory: every action per screen (add, edit, delete, save, export, approve, publish…), checked off again at the end.
- The Phase 8 backlog collected during Phases 1–7.

**Scope:**
1. **Design system:** tokens for typography, spacing, radius, elevation and motion on the existing navy/gold identity (DESIGN.md); one icon set; cards; responsive grid; `prefers-reduced-motion` respected.
2. **Action hierarchy:** primary / secondary / quiet / destructive buttons with consistent icons for Add, Edit, Delete, Save, Export, Approve; an in-app confirm dialog replacing native `confirm()` (32 calls today); an undo toast where the action is reversible.
3. **Shell:** collapsible rail (icons-only / expanded, remembered per device), clearer grouping, spacing and active states; mobile dock and drawer behavior.
4. **Branding:** the family logo replaces the decorative cross mark (`.brand__cross`; it is not an Add button, so no feature is lost); a Settings gear in the header replaces the «الإعدادات» rail item.
5. **Layouts and editors:** wider content area (today ~790px on 1920px screens); three editor sizes by task: centered dialog (short forms, confirmations), wide two-column panel (servant, payment method, contact), full-page editor with a section index and a fixed save bar (events, pages, competitions); unsaved-changes guard; Ctrl+S / Esc / focus trap.
6. **Controls:** brand-consistent dropdowns (`appearance: base-select` where supported, native fallback; a custom listbox only for options with icons); themed date/time fields; toggle rows instead of checkbox cards.
7. **Media library:** grid that uses the width, readable titles instead of raw file names, lightbox preview, bulk select, upload queue and progress, loading/empty/error states.
8. **Payment UI (Admin):** InstaPay mark per its brand guidelines, a generic wallet icon; payment-methods settings as cards with readable names (no raw `cash`/`instapay`/`wallet` keys) that save like every other editor.
9. **Data screens:** finance and booking tables with tabular numerals and cards on mobile; long explanations moved into collapsible help; one numeral style per context.
10. **Accessibility:** WCAG 2.2 AA contrast, focus order, labels, right-to-left icon mirroring, 44px touch targets.
11. **Image or icon:** every image field that represents content (cover image, home card, page/section banner, link and contact tiles; not posters, galleries or proof uploads) offers a choice: «صورة» or «أيقونة».
    - **Icon picker:** a curated, licensed SVG set in one stroke style, plus a small family set (cross, church, Bible, candle, Coptic motifs); search in Arabic and English, categories, recent picks; a live preview of the result at its real size; keyboard and touch friendly; full-screen sheet on mobile.
    - **Display:** the icon is rendered as a branded tile wherever the image would appear (navy surface, gold glyph, the arch/hairline frame from DESIGN.md), scaled per slot (card, banner, list thumbnail, admin list row), with an optional accent from the existing tokens. No blurry raster fallback.
    - **Data:** additive and backward compatible: an optional icon key next to the existing image field; image wins if both exist; old content renders unchanged. The public renderers (home cards, event/page headers) learn the icon tile in the same slice.
    - **Rules:** the alt-text field is hidden for icons (the title is the label); share previews (OG) still need an image, so an icon-only item falls back to the site's default share image, and the editor says so; where an image is required today (the home card cover), an icon satisfies the requirement.
12. **Smart form validation (every Admin form, desktop and mobile):**
    - On save, validate first. If anything is missing or invalid: scroll to the **first** invalid field (smooth, or instant with reduced motion), focus it, highlight it (red border + icon), and show a clear inline message under the field saying what is wrong and how to fix it. Never jump to the top, and never show only a field name in a toast.
    - Collapsed sections, tabs or steps that contain the invalid field open automatically. Fields inside a scrolled sheet scroll within that sheet.
    - The save bar shows a short summary («٢ حقول محتاجة تتصلح») with next/previous links between invalid fields; a live region announces it for screen readers (`aria-invalid`, `aria-describedby`).
    - Mobile: the scroll accounts for the fixed header, the save bar and the on-screen keyboard (`scroll-margin`, `visualViewport`), so the field and its message stay visible.
    - Errors returned by the server are mapped to the same field when the response names one, and otherwise shown in the save bar; the user's input is never cleared. Each message clears as soon as the field becomes valid.
    - Built once as a shared form layer used by every editor (same rules, same messages), not per form.

**Additions 2026-11-03 (owner, at the start of Phase 8).** Items 1–12 stand. These were missing and are added; they follow the same rules (parity, one module per slice, owner sign-off, nothing reaches production without an explicit approval).

13. **Interactive preview first.** Before any change to `admin/` or `apps-script/Admin*.html`: a real, clickable preview (navigation, the main areas, themes, the role differences) on desktop and phone, published as a private artifact. The owner reviews and asks for changes; **nothing of the redesign is built on the site or published before the owner's explicit approval of the preview.** The approved preview is the reference for every slice.
14. **Phone first.** Most servants use a phone. Every screen is designed at 375 first, then 768 and 1440+. Phone: bottom dock with the role's 4 main areas + «المزيد», one-hand reach for the primary action, bottom sheets, sticky save bar above the keyboard. Desktop: the collapsible rail (item 3) and multi-column use of the width (item 5).
15. **Intro / loading.** A short welcome state after sign-in, inside the app shell (preview round 3, owner): the rail and top bar arrive while the content area greets with the logo in a soft light, the Ruqaa title and the family line; at the end the logo travels to its place in the rail (or the phone's top bar) and the content rises in. No black bars, no separate scene, never clipped text. Not a blocking overlay: the panel's bootstrap call runs underneath, a «تخطي» button and any tap or key skip it, it plays at most once per session (about 2.9 s, owner asked for a fuller streaming-style opening in preview round 2), never on reloads/deep links, never under reduced motion or on weak devices. It must never delay the first usable screen; the boot gate (`gate.css`) is restyled in the same language.
16. **Personal appearance (per admin).** Each admin chooses: theme (dark / light / follow the device), accent (gold default + a small curated set that keeps WCAG AA in both themes), density (comfortable / compact), motion (full / reduced / off) and sounds (on / off). Stored **on the server per admin** (one small preferences row or JSON on `admins`; additive migration) so it follows the admin to every device, with a local copy applied before first paint (no flash). Tokens only: every color in the Admin comes from theme tokens, so a theme is a token set, not a second stylesheet. Light theme is a real design (not inverted), checked with axe in both themes.
17. **Role-adaptive workspace.** The home screen and the dock/rail order follow the admin's grants: e.g. an admin with competitions only lands on «المسابقات» as home, with its queue (answers to grade, open competitions) as the first widgets. Areas without a grant are **not rendered and not routable** (deep links answer «مش متاح لك» with who to ask), and every hidden action is **also refused by the Worker** — this requires `PERMS_ENFORCE = 1` on production, so Phase 8 includes enabling it (staging first, a grants review with the owner, then the switch; rollback = the switch back to 0). Home widgets are chosen from a registry keyed by permission; an admin with many grants may reorder/pin widgets (stored with item 16).
18. **Presence and activity, done well.** The Phase 3 presence becomes a real component: avatars with an online / idle / editing state, «بيعدّل في …» when an edit lock is held, last-seen for offline admins, a compact strip on phones (tap → a sheet with the list) and a side panel on desktop. Live activity («آخر حاجة حصلت») as a home widget for admins with `activity.view`. No new backend beyond what Phase 3 already returns, except the idle state if it needs a field.
19. **Motion and sound system.** Micro-interactions for every important element (press, save → saved, toggle, add/remove in lists, sheet open/close, tab change, toast, error shake, counters) from one small motion module (spring tokens from DESIGN.md, transform/opacity only). Optional admin UI sounds, synthesized (Web Audio, no downloads), **off by default** for the admin, switchable in item 16, never before a gesture, never in a hidden tab. `prefers-reduced-motion` and the admin's own motion setting both apply; a weak-device "lite" tier like the site's.
20. **Youth accounts (redesign).** The list becomes cards: the member's optional photo (or the first letter in Ruqaa when none), full name, full phone number and email (no truncation; LTR isolated, tap-to-copy), eligibility / blocked chips; a tap opens the account details (the existing person view: details, points, bookings, results, security actions). Desktop: a responsive grid; phone: one column. Search and filters stay; exporting stays behind `export_pii`. PII on cards is shown only to admins with `participants.view`; the photo uses the existing avatar route.
21. **Test data and content deletion.** One consistent pattern in every module: «إدارة» per item (edit / duplicate / archive / delete) shown only with the matching grant (`<module>.delete`), and a «بيانات تجريبية» view for admins with `system.manage` that lists items marked as test (an explicit `is_test` / name-prefix rule agreed per table at slice time, never a guess) and deletes them in bulk. Safety: typed confirmation for bulk or irreversible deletes («اكتب امسح»), a preview of what will go and what depends on it, refusal by the Worker for any item with real-world links (paid bookings, wallet ledger rows, delivered orders, published results) — those can only be archived; soft delete with undo where the table allows; every delete written to the activity log; a D1 Time Travel bookmark noted before any bulk delete.
22. **Activity log housekeeping (new function).** Today nothing trims the D1 activity log. Added: a small «إدارة السجل» button in «سجل النشاط» (only with `activity.manage`, a new grant) opening a sheet with: size and oldest row; filters (date range, section, family, technical rows); **archive** (export the selected rows to a private R2 file, CSV/JSON, listed in the sheet for download) and **safe delete** (only rows older than a minimum age, e.g. 90 days; never the security/permission rows of the last year; typed confirmation; the delete itself logged as one row). Optional automatic retention (off by default; days set by the owner) run by the existing cron. Worker routes + tests in the same slice.
23. **Games corner (design now, build in Phase 10).** The «الألعاب» Admin area is designed in Phase 8 with the design system: games library (the six approved games, §22.3.1), a game's editor per module (content, variants, publish snapshot), sessions/rounds (schedule, join code + QR, lobby, live status, results), participants and teams, Host operator accounts (create, scope, reset, disable, last sign-in) and the separate display screen link, plus the rewards queue (§22.3.4). In Phase 8 it ships **only as a design in the preview** (and, if the owner wants, a locked «قريبًا» entry behind `GAMES_MODULE`); no engine, routes, tables or game logic — those stay in Phase 10 (§22.3, documented on branch `docs/phase10-games-plan`, to be merged into this file). The existing external game links (`content › games`) stay as they are.
24. **Public site review (extension, 2026-11-03, owner).** Phase 8 is the Admin redesign; the public site is reviewed alongside it **as a preview only**, so the owner can decide: keep the current look, evolve it, or change direction. Nothing public changes in Phase 8 unless the owner approves a direction; an approved direction becomes its own planned slice set (public pages, then real-device and Lighthouse checks), after the Admin slices or interleaved by the owner's order.
    - The preview covers: the home page in two directions (A: the current widget hub evolved, same identity and DESIGN.md tokens; B: a new "platform" direction with a hero rail and horizontal shelves), inner pages built on one system (service page, event page with booking, a content/news page, a section listing), and phone + desktop.
    - **One navigation system for every page:** the same top bar everywhere (logo + family name → home, bell, account, sound); on inner pages a contextual back button that names its parent («الرئيسية» or «الفعاليات»), a breadcrumb on desktop, the page title folding into the bar on scroll, an in-page section index on long pages; on phones an optional bottom bar (الرئيسية · الفعاليات · المسابقات · حسابي) proposed for review. Back always returns to the exact place on the previous page (scroll kept), and a card opens its page with a shared-element transition (the card cover becomes the page hero; back reverses it). Same footer and the same «ارجع للموقع» behaviour on every standalone page (service pages, events, competitions, account, legal).
    - Kept whatever the direction: Arabic RTL, the navy/gold identity, Ruqaa for display, the arch, reduced-motion and lite tiers, page weight budget, `content.json` layout order as the source of section order.
    - **Decision 2026-11-04 (owner):** the current public look is kept; the redesign directions are not adopted. Approved for building (Staging, then production): the mobile bottom bar from the preview with fewer top icons on phones, desktop navigation unchanged, a Home icon in place of «ارجع للموقع», and one continuous navigation between the home page, services, games and inner pages with deep links, history and Back kept. Execution: `docs/PHASE8-PLAN.md` track P. The admin redesign (track A) is approved separately and never mixed with it.
25. **Video guides (future requirement, recorded 2026-11-04; not started in Phase 8).** Production starts only after the new interfaces are finished, published and approved by the owner.
    - **For members:** one professional introduction video: it opens on the family card turning in 3D, then the card's QR is scanned and the site opens, then the features and what each gives the member, in an engaging style. The length is decided from the final content when it is studied (not fixed now).
    - **For admins:** short separate videos, one per area, showing its buttons, functions and how to use them, in the style of app-update announcement videos, with motion graphics, music and fitting sound effects.
    - **To study later:** where the videos appear on the site and in the panel (e.g. an onboarding card, a «؟» help entry per screen, the account's first-time walkthrough), the production plan, lengths, formats and weight (hosting on R2, posters, captions in Arabic, reduced-motion and data-saver behaviour).

**Order:** interactive preview approved (item 13) → baselines + inventory → design system (theme tokens, light + dark, motion/sound module) + action hierarchy + confirm dialog → shell + branding + intro + appearance preferences → `PERMS_ENFORCE` on + role-adaptive home + presence → controls + shared form validation → icon set + picker + public icon tile → editors per module (events/pages → servants/payment → content → competitions → points/store → settings) → media library → data screens → accessibility and real-device pass.
Each module slice ships as its own commit and deploy; each prod deploy needs explicit owner approval.

**Size:** the largest phase; progress is counted in module slices signed off (the order above), not in days.

**Risks:**
- Regressions in the 20k-line `admin-app.js`. Mitigation: baselines, the parity inventory, one module per slice.
- Usability debt while waiting. Mitigation: the essential-fix rule above.
- Patterns drifting during Phases 1–7. Mitigation: the existing-components-only rule.
- The Phase 7a real-device audit checks notification delivery, not visuals. Phase 8 runs its own real-device pass.
- The icon option touches the public site, not only the Admin. Mitigation: additive field, image-first rule, public pages tested in the same slice, OG fallback.

**Acceptance criteria:**
- Every item of the parity inventory works as before (no lost functionality).
- No native `confirm()` and no unstyled native dropdown left in the Admin.
- Every screen passes the baseline review at 375 / 768 / 1440+ with no horizontal scroll and no truncated fields.
- axe: no serious/critical issues on any screen; full keyboard path through every editor.
- One button hierarchy and one icon set across all modules; destructive actions always confirmed and visually distinct.
- Real-device pass on Android Chrome (installed app), the iOS home-screen app, and desktop Chrome/Edge.
- Every content image field listed in item 11 offers «صورة / أيقونة»; a chosen icon shows as the branded tile in every slot where the image appeared, in the Admin and on the public site; existing content renders unchanged.
- In every Admin form, saving with an invalid field brings that exact field into view (also with the on-screen keyboard open on a phone), focuses it and shows its inline message; no form scrolls to the top or reports errors only by field name.
- Owner sign-off per module slice.
- (2026-11-03) The interactive preview was approved before any build; the shipped screens match it.
- (2026-11-03) Dark and light themes and every accent pass axe AA; an admin's appearance choices follow them to a second device; no theme flash on load.
- (2026-11-03) The intro never delays the first usable screen (measured: the panel is usable as soon as the bootstrap reply arrives, intro or not) and is skipped under reduced motion, on reloads and deep links.
- (2026-11-03) With `PERMS_ENFORCE = 1`, an admin without a grant cannot reach the area by URL and the Worker refuses its actions (tests per module); each role lands on its own home.
- (2026-11-03) Youth account cards show photo/initial, full name, full phone and email without truncation at 375; a tap opens the account.
- (2026-11-03) No bulk or irreversible delete without typed confirmation; records with real-world links can only be archived; activity-log archive + safe delete work with `activity.manage` only and are logged.
- (2026-11-03) The games corner exists as an approved design; no Phase 10 code shipped in Phase 8.

### 22.2 Phase 9 — Native mobile apps (Admin + Youth Portal)

Approved 2026-10-21 (owner). Roadmap only; no implementation without a separate execution approval.

**22.2.1 Goal.** Offer the Admin Panel and the public Youth Portal as real installable apps, mainly for reliable background push. Both apps use **Capacitor + native FCM** (TWA rejected: a TWA still depends on Chrome web push).

**22.2.2 Coexistence (fixed rules).**
- The web/PWA versions stay as they are, fully supported. The apps are an extra channel, not a replacement.
- One frontend, one Worker, one D1, one R2, one auth (Bearer tokens). No app-only backend, API or data copy.
- The app shell loads the live site (Capacitor `server.url`) with a small bundled offline fallback. A web deploy updates the apps; a store release is needed only for shell, plugin or SDK changes.
- Native code is limited to: push registration and taps, deep links (Android App Links / iOS Universal Links), status bar / safe areas / back button, and app-icon badge.

**22.2.3 Channel policy (unchanged from MEMBER-NOTIFICATIONS-PLAN D5).**
- **Gmail:** personal transactions only: bookings, payments (including the personal payment deadline reminder), competitions results, points, store. Plus OTP / security mail.
- **Push only (+ website bell):** public announcements, new events, new competitions, and general scheduled reminders (store opens, competition closes, season ends). No email for these.
- Native and web push are the same channel: one message, sent to every registered device of the recipient, whatever its platform.

**22.2.4 Groundwork in Phase 6** (built with the Worker push move; backend + web only, no app project, no store accounts):
1. Device registry gets `platform` (`web` / `android` / `ios`) and `app_version`. One registration endpoint accepts web and native FCM tokens with the same auth; admin devices and member/anonymous devices use the same table shape.
2. The sender builds the FCM HTTP v1 payload per platform from one message model: `webpush` for web, `android` (high priority for urgent admin alerts, notification channel id) and `apns` blocks for native. Dead-token pruning is unchanged.
3. Every push carries a **path** link (`/admin/…`, `/events/…`), not a full web URL. One shared route table opens the same record on web, Android and iOS (EMAIL-DEEP-LINKS rule).
4. Public push subscriptions: anonymous device rows for announcements, linked to the account after 5A sign-in. Topic preferences (announcements, events, competitions, reminders) are stored server-side, not in the service worker, so both channels honour them.
5. Allowed origins and the CSP origin list stay config-driven, so Phase 9 only adds `https://localhost` (Android) and `capacitor://localhost` (iOS) by config.
6. Adopt the new FCM web client API (§10 watch item) in the same slice.
7. Badge count and notification-group fields exist in the message model (ignored on web until Phase 9).

Done when: the items above pass their Worker tests and a staging check with one web and one simulated native token.

**22.2.5 Steps.**

| Step | Scope | Done when |
| --- | --- | --- |
| 9A Android Admin app | Capacitor shell, native FCM, App Links (`assetlinks.json`), notification channels, back-button / safe-area handling, Play internal testing → production | Store review passed; §22.2.8 checks pass on Android |
| 9B Android Youth Portal app | Same shell pattern; in-app account deletion entry (store rule), Play Data Safety form, Families-policy check for users under 13, store listing | Store review + Data Safety accepted; §22.2.8 checks pass |
| 9C iOS (both apps) | APNs key in Firebase, Universal Links (AASA), push permission flow, TestFlight → App Store; Apple guideline 4.2 review risk mitigated by native push + deep links + offline fallback | App Store review passed; §22.2.8 checks pass on iPhone |

**22.2.6 Prerequisites.**
- Hard: Phase 6 groundwork done (§22.2.4), Phase 7a notification audit done (baseline to compare against), Phase 8 done (final Admin UI, so the shells and store screenshots are made once).
- 9B also needs 5A accounts live.
- Owner: Google Play developer account ($25 once); for 9C an Apple Developer account ($99/year) and a Mac or a cloud build service.

**22.2.7 Limits that remain.**
- OEM battery savers (Xiaomi, Oppo, Samsung, …) can still delay pushes; the apps show a one-time «allow background» hint on those devices.
- Yearly maintenance: Android target-API and iOS SDK bumps, Capacitor / Firebase plugin updates, store policy forms.

**22.2.8 Acceptance criteria.**
- Push arrives with the app closed / swiped away on the 7a device set (Android) and on iPhone (9C); a tap opens the exact record.
- Web/PWA push and behaviour unchanged (no regression in the 7a checks).
- No API, schema or business logic exists only for the apps beyond §22.2.4.
- Store review passed; owner sign-off per app.

### 22.3 Phase 10 — Interactive games platform

Approved 2026-10-27 (owner) as a **documented future phase**: the last phase and the lowest priority. Nothing is built until Phase 9 is officially closed **and** the owner gives an explicit order to start Phase 10. Saving this plan is not an approval to start any part of it. Basis: the owner's games brief and the study rev. 2 (2026-10-27). Rules marked *proposal* below are technical proposals to be tested in their sub-phase, not final decisions.

**22.3.1 Fixed decisions.**
- Six approved games. **In the meeting:** Quiz, Buzzer Battle («الجرس السريع»), Mystery Identity («مين الشخصية؟»). **After / outside the meeting:** the Social Deduction family («المافيوسو والمتخفي»), Different Question («مين المختلف؟»), Treasure Hunt («رحلة الاستكشاف في الكنيسة»). No further games without the owner's approval.
- A new, required Admin area **«الألعاب»** prepares, manages and publishes the ready-made games. The existing external game links (`games` in `content.json`) stay unchanged.
- The **no-code «اختراع الألعاب» area is cancelled.** Instead: one shared engine + one module per game; a new game is a new code module that does not rebuild the engine. Each module may expose settings (variants) the Admin can use without code.
- **Published snapshots:** publishing a game freezes an immutable, content-addressed version; a session is bound to one version, so editing a game never changes a running session (the competitions snapshot pattern).
- **Host ≠ Admin.** The Admin (or an authorised servant) prepares and publishes games and creates **Host operator accounts** (username + password). A player can never obtain Host control.
- **Host flow:** sign in → library of published games → preview → session settings → create a session with its own join code and QR → lobby.
- **A display screen separate from the Host console** (its own link and read-only token), so secrets (roles, individual votes, correct answers, grading) never reach the projector. In-meeting games rely on the projector; after-meeting games use it only where the game needs it.
- Players join with a **name only** (from their phone, no account, no login). Team mode = **one phone per team**; the team name and its members' names are entered once, and only the team name shows during play.
- Expected size: **10–20 players** per session. Existing site and Cloudflare account; **no new domain is bought**.
- **Game points and member rewards are separate.** In-game ranking points never touch a member's wallet. A reward reaches a wallet only when an Admin matches the person to an account, sets the amount and approves it (§22.3.4). No automatic credit anywhere.
- Claude may propose a new, professional design per game at execution time; the old game HTML designs are not binding. Arabic RTL, phone first, site identity, Phase 8 design system for the Admin.

**22.3.2 Architecture.**
- **Shared engine (built once):**
  - One **Durable Object per live session** (WebSocket, hibernation): the single source of truth for state, phases, timers, votes, buzzer order and scores. Sessions are isolated from each other; the same snapshot can run in several sessions without mixing results.
  - Roles `host` / `player` / `display`, each with its own token; the role is checked on **every** action.
  - **Per-role projection:** each device receives only what it may see. Secret roles, individual votes and correct answers never leave the server to a device that is not entitled to them (automated payload test, like the competitions "no answers in public files" test).
  - Reconnect: a device token returns a player to the same seat after a screen lock or network drop, with a full state resync.
  - Shared primitives: server timer, secret vote, buzzer, teams, ranking, event log, results archive in D1 (written at checkpoints, not per message).
- **Game module** = content schema + Admin editor settings + server rules (actions, phases, scoring) + Host / Player / Display views + its own tests. Registered in the engine; no engine change for a new game.
- **Treasure Hunt** needs no live socket: plain HTTP + D1 + R2; the Host dashboard refreshes every 10–15 s.
- **Host accounts:** own table; password stored as a hash (WebCrypto); the Admin can reset a password, not view it; scope per game/library; attempt limit + temporary lockout; disable at once; optional expiry; every Host action written to the activity log.
- **Reused:** Worker, D1, R2 (private bucket, signed short-lived URLs), CI and the switch model; the competitions question model and XLSX import (Quiz content); the Phase 5B wallet ledger with idempotent keys (rewards); the Phase 4 browser-side image compression and upload flow; QR generation; the Phase 3 admin platform (permissions, edit locks, activity); the Phase 8 design system.
- Tables and migrations are designed at the start of 10.0 (next free migration number at that time); none exist before then.

**22.3.3 The six games — core requirements.**

1. **Quiz (first priority).** Game flow and results very close to Kahoot, with an original design.
   - Question and choices on the projector; the phone shows the answer buttons, each with a **colour and a symbol**.
   - Points are computed automatically from correctness and speed (Kahoot style). After each question: the correct answer, the answer distribution, then the updated ranking. After the last question: a celebratory podium.
   - The Host picks **Solo** or **Team** before the session (Team = one phone per team, members discuss and answer together; only the team name is shown).
   - *Proposal (tested in 10.1, revisable):* answer time measured on the phone from the moment its buttons were enabled, bounded by the server's own clock; a short "read the question" phase before the choices appear; correct answers score 500–1000 by speed, wrong 0.
   - Optional per quiz: **linked to member rewards** or **entertainment only** (§22.3.4).
2. **Buzzer Battle.** A separate fast-buzzer game: the Host opens the buzzer, sees who was really first, stops it, gives the turn, marks right/wrong, moves on. Early presses are locked out. The hybrid fairness rule C (short window after the first press, lowest on-device reaction time inside it) is accepted **for study and testing**; the final rule follows real-network tests in 10.2. It must not add complexity or cost to Quiz.
3. **Mystery Identity.** Progressive clues from least to most revealing. The **Admin sets the answer method per question**: typing the name on the phone, buzzer + oral answer to the Host, or both; the system applies it automatically (the Host does not choose during play). Arabic name variants are normalised (أ/إ/ا, ة/ه, ى/ي, «ال») with an accepted-names list and manual Host acceptance. *Proposals (tested in 10.2):* in "both" mode a buzz pauses typing for everyone until the Host judges; one attempt per player per clue; points fall with each revealed clue.
4. **Social Deduction family.** One family with modes on a shared base (secret roles on phones, discussion, secret vote).
   - **Case mode («المافيوسو / القضية») — final rules:**
     - The Admin writes the case, the professions/roles and the clues, and marks each role innocent or criminal (one or more criminals). Option: criminals know their partners (each sees the partner's name and role, secretly).
     - Players join with the session code and their names. The Host assigns the roles to names; roles stay hidden during assignment and are revealed to everyone at once when the Host presses reveal. Each player sees only their own card.
     - Clues are shared by everyone (never per role). The Host chooses where a clue shows (Host only / projector / phones).
     - Each round = one clue → discussion → secret vote for one suspect → optional suspense countdown → result → **the accused is eliminated**. A clue is never consumed without a decided accusation. If the vote time ends with no result, the Host extends it or reopens the vote.
     - The Host sets discussion and vote times freely (or no timer) and controls start / end / pause / extend / skip manually. The Host sees who voted for whom, their roles and the totals; players never see individual votes.
     - **Tie:** each tied player gives one oral defence; the other (not tied) players discuss and agree orally; the Host records the chosen name in the console. No second electronic vote. A tie among three or more works the same way. If the tie covers **everyone** still in, a general discussion is held and the Host records the final decision; the round is never dropped automatically.
     - An eliminated player becomes a **silent spectator**: no vote, no part in later discussions.
     - **Win:** innocents win when every criminal is out. Criminals win when they are equal to or more than the innocents still in, or when the vote of the last clue ends with a criminal still in.
     - **Validity checks before the session starts:** every criminal role is assigned; criminals fewer than innocents at the start; clues ≥ criminals (the Admin editor warns when the margin is small); innocent roles may repeat or stay unassigned, and clues should not depend on an innocent role being present (Admin guidance + warning).
   - **Imposter / unknown-word modes.** Two ideas are supported: (a) one player gets a different but related word; (b) one player gets no word and tries to find the topic and blend in from the others' hints. Their win, vote and elimination rules are presented as **proposals at the start of 10.3** for the owner's review. The case-mode rules are not imposed on them.
5. **Different Question.** Not the imposter mode.
   - The Admin prepares pairs: a main question and a different one whose answer looks similar or has the same shape.
   - Most players get the main question; one player, chosen by the Host, gets the different one. Everyone writes the answer secretly. When answering ends, the questions disappear from every phone and only the answers stay.
   - The Host reads the main question aloud; each player shows only their answer; discussion; secret vote; result. No elimination, no case.
   - After each round the Host either continues with the same players or brings in a new group, under the same session code.
   - **No in-game points and no visible score.** A player sees that they won a round when they win. Round winners and results are saved to the Admin, where the owner can later (even after the meeting) review them and add member rewards manually (§22.3.4). No automatic reward, and no reward per round is required.
6. **Treasure Hunt.**
   - **Admin:** per clue, two images: the real object's original reference photo and the sketch («الكروكي») the team sees; clue sets and optional packs; any number of clues. The original is never shown to teams during play.
   - **Host:** starts the session and follows registered teams. **Team** is the main mode, Solo optional; one phone per team. Distribution: the same clues in the same order, the same clues in a random order per team, or packs assigned to teams by the Host.
   - **Team:** registers its name and members once; sees the sketch only; photographs the object and uploads the photo directly to the site (no WhatsApp). Online-first: upload with a simple retry on failure, no offline engineering. Photo states: not sent / sent, awaiting review / reviewed (secretly). A successful upload shows "received" only; the team never sees right/wrong during play, even after grading. When all clues are sent: «برجاء التوجه للخادم المسؤول عن المسابقة», and the Host is notified with the time.
   - **Secret grading:** per photo the Host sees the team name, the real clue (whatever its order for the team), the sketch, the original, the team's photo, the send time and the time elapsed since the shared start; the verdict is right/wrong only.
   - **Dashboard:** per team: total, received, remaining, right, wrong, awaiting review, finish time; sorting and comparison. Unreviewed photos are not wrong. **No automatic points, ranking or winner:** the Host chooses winners and places manually.
   - **After the hunt:** the Host may announce winners manually, publish a per-team grading report (sketch + original + team photo + right/wrong per clue), both, or nothing. Nothing is shown before the Host decides.
   - **Participant photos** (private R2): after the final close, either deleted or kept privately in the Admin until deleted manually, per the setting. Clue originals and sketches belonging to published content are never deleted by this cleanup.

**22.3.4 Member rewards (Quiz and Different Question).**
- Off by default; set per quiz («مرتبطة بنقاط المخدومين» / «للترفيه فقط»). Different Question always saves its round winners for later review.
- When on, after the session the results (winners, and team members' names) arrive in an Admin queue. The Admin matches names to member accounts **manually** (the screen may suggest matches), sets each amount and approves it. Only the approval writes to the wallet (Phase 5B ledger, idempotent key per session and member).
- Players are never required to sign in with a member account. No automatic credit.

**22.3.5 Sub-phases.**

| Sub-phase | Scope | Depends on | Tests | Done when |
| --- | --- | --- | --- | --- |
| **10.0 Foundation** (not released alone; ships to production with 10.1) | Engine, Durable Object sessions, Host accounts, library + preview, published snapshots, join code + QR, separate display screen, reconnect, the «الألعاب» Admin shell, a 20-client simulator | Phases 4–9 done (R2 flow, 5B wallet, Phase 8 design system) | Role/permission tests (a player token cannot run a Host action), projection payload scan, two parallel sessions, reconnect after lock/drop, latency measured from Egypt to `workers.dev` on Wi-Fi and mobile data | A test module runs end to end on staging with 20 simulated clients and real phones; all security tests pass; the latency numbers are reported to the owner |
| **10.1 Quiz** | Solo + Team, full display (answers, distribution, ranking, podium), speed scoring; the rewards bridge behind its own switch | 10.0; Phase 5B for rewards | Scoring tests, timing tests on real networks, Team mode, reward queue (no wallet write before approval) | A real meeting with 10–20 phones runs clean; the owner approves a reward from the queue on staging |
| **10.2 Buzzer + Mystery Identity** | Buzzer primitive, fairness options tested (A/B/C), progressive clues, Arabic name matching, the three answer methods | 10.0 (Mystery's buzzer method needs the buzzer) | Field fairness test on church networks; normalisation tests; "both" mode concurrency | The fairness rule is chosen from real test numbers; a real session of each game |
| **10.3 Social Deduction + Different Question** | 10.3a: case mode (roles, partners, rounds, elimination, ties, win rules, validity checks) + Different Question (groups, saved winners). 10.3b: imposter / unknown-word modes after their rules are approved | 10.0; 10.1 rewards queue (for saved winners) | Automated simulation of every win/tie/elimination path; projection scan for secret roles and votes | A real session of each mode; no secret in any payload |
| **10.4 Treasure Hunt** | Uploads to R2 with retry, secret grading, dashboard + comparison, reports, participant-photo cleanup | 10.0 only (no live socket); may move before 10.2 if an event needs it | Upload/retry on weak networks; cleanup deletes participant photos only; no verdict reaches a team before the Host publishes | A real event with several teams; the owner signs off the dashboard and the report flow |

Each sub-phase ships behind a switch (e.g. `GAMES_MODULE` and one per game), staging first, production only with the owner's approval (project rules).

**22.3.6 Performance, security and cost (10–20 players).**
- Load is small: a 20-player, 20-question quiz is a few thousand socket messages per session. D1 is written at checkpoints only.
- **Main performance risk:** the slow path from Egypt to `workers.dev` (TLS 0.5–2 s, outliers up to 30 s, see Phase 2), with no new domain. Mitigation: one WebSocket opened in the lobby, on-device timing with server bounds, numbers measured in 10.0 and reported to the owner before any further decision.
- **Cost:** Durable Objects (SQLite storage) have a free allowance and socket messages are billed at a reduced ratio, but the daily request limit is **shared with the whole site**, and limits and prices change. Check the account's plan, the current limits and prices at the start of 10.0; do not assume "free". R2 is already enabled; Treasure Hunt photos (tens of ~300 KB images per event) are far below its free tier.
- Security: role check on every action, per-role projection, Host account lockout, signed short-lived photo URLs, participant photos in a private prefix separate from published clue images.

**22.3.7 Deferred decisions (decided in the named sub-phase; they do not block this plan).**
- 10.0: table/migration design; Host account scopes and expiry defaults; display-screen pairing method.
- 10.1: final speed-measurement method and scoring constants after tests; streak bonus or not; reward-queue screen details.
- 10.2: final buzzer fairness rule (A / B / C) from field tests; "both" mode concurrency and attempt limits.
- 10.3: imposter and unknown-word rules (proposals for the owner); case-mode edge cases found in simulation, solved without changing the rules above.
- 10.4: default retention setting for participant photos; report delivery details.
- All: the final UI design per game (proposed by Claude, approved by the owner).

**22.3.8 Risks.**
- Network latency from Egypt (above) — measured early, fairness-sensitive rules kept testable.
- Secrets on the projector — mitigated by the separate display screen and the projection test.
- Church Wi-Fi and phones locking — reconnect built into the foundation, tested on Wi-Fi and mobile data.
- Scope: six games is a large surface — one sub-phase at a time, each closed by a real session before the next.
- Arabic answer matching — normalisation + manual Host acceptance.

**22.3.9 Acceptance criteria.**
- The six games run as specified in §22.3.3, each signed off by the owner after a real session.
- No player can obtain Host control; no secret (roles, individual votes, correct answers, grading) appears in any payload to an unentitled device or on the display screen.
- A running session is unaffected by editing or republishing its game.
- No wallet credit happens without an Admin approval; game points and member rewards stay separate.
- The external game links area is unchanged.
- Participant-photo cleanup never deletes published clue images.

---

## 23. Rollback per phase

| Phase | Rollback | Time |
| --- | --- | --- |
| 0 | Delete the spike Worker/DBs/queue | minutes |
| 0.5 | Each change is behind a flag; revert the commit | minutes |
| 1 | Booking switch off on the Worker. The nightly mirror is in EVENTS.md column format → import into `BOOK_TABLES` and build on Apps Script per the original contract (pure `BookModel` shared). Proofs exported to a private Drive folder | hours–days (pilot is one small event) |
| 2 | `CONTENT_SOURCE='static'` (site config) + `PUBLISH_MODE='github'` (Apps Script). GitHub always holds the latest snapshot | ~1 min |
| 3 | Flip the module map back; Apps Script session code untouched until stable | minutes |
| 4–6 | Frozen tabs + a **tested reverse export** (D1 → original Sheets columns) kept for 4 weeks per phase, rehearsed before cutover; then flip the map back | < 1 h |
| 7 | Apps Script project kept (undeployed) 90 days; redeploy is possible, but only meaningful together with a reverse export | hours |
| 8 | Static admin files: revert the slice's commit (GitHub Pages) | minutes |
| 10 | Games switch off (`GAMES_MODULE` / per game); the rest of the site is untouched. Bad deploy: `wrangler rollback` | seconds–minutes |
| Custom domain (optional) | Remove the custom domain → github.io serves again (push re-subscription does not roll back) | minutes |
| Bad deploy | `wrangler rollback` to the previous Worker version | seconds |
| Bad data | D1 Time Travel restore, or the nightly backup | minutes |

---

## 24. Which phase gives the biggest speed improvement first

1. **Phase 0.5** gives the earliest *felt* improvement. Draft saves and toggles respond instantly and lists never block, on the current backend (shipped).
2. **Phase 2** removes the worst single wait: publish is visible immediately instead of ~1 min.
3. **Phase 4** is the largest everyday improvement. Content saves are the most frequent admin action, and the 2–4 s floor disappears from them.
4. **Phase 5** removes the public-burst `busy` errors and speeds up participants, points and store.

The booking pilot (Phase 1) doesn't speed up an existing screen. It makes the new feature fast from day one and proves the stack.

---

## 25. Definition of "finished"

The migration is finished when **all** of these are true:

1. No file in the repo references `script.google.com`, and the CSP no longer allows it.
2. The Apps Script project has no active deployment and no triggers.
3. Sheets and Drive are archived read-only; no code reads or writes them.
4. Every admin and public dynamic action is served by the Worker, and `api_log` shows **p95 < 600 ms** for every routine action, measured after the last cutover over a sample large enough for a stable p95 (sample size set in the Phase 7 plan).
5. Content publishing never waits for a GitHub Pages deploy. Only code changes (and background stubs/snapshots) build Pages.
6. A nightly off-Cloudflare encrypted backup exists, and a restore drill has passed after the last phase.
7. Two named owners on the Cloudflare account, 2FA on; a runbook in `docs/` (deploy, rollback, restore, rotate secrets).
8. All rollback windows have closed, and old Apps Script module code has been deleted from the repo.

---

## 26. Decisions needed before Phase 1

1. **Cloudflare account for production.** Use a church-owned account with 2 owners (recommended), or keep `menazakmena@gmail.com`'s account and add a second owner. The spike lives on the latter and is disposable.
2. **Booking storage change.** D1 + R2 instead of the competitions spreadsheet + private Drive folder. EVENTS.md §1 gets updated; everything else in the contract stays.
3. **Optional extras.** Whether payment proofs need an off-Cloudflare copy (§17), and whether to take Workers Paid ($5) once real payments go live.

---

## Sources

**Phase 0 data:** kept outside this repo (`athanasios-links/spike/phase0/`, local).

**Cloudflare Workers:**
- Limits/pricing: https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/workers/platform/pricing/
- Static Assets: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Routes and custom domains: https://developers.cloudflare.com/workers/configuration/routing/routes/ , https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Cron: https://developers.cloudflare.com/workers/configuration/cron-triggers/
- `waitUntil`: https://developers.cloudflare.com/workers/runtime-apis/context/
- Workers Cache: https://developers.cloudflare.com/workers/cache/

**Cloudflare data and storage:**
- D1: https://developers.cloudflare.com/d1/platform/pricing/ , https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/d1/reference/time-travel/ , https://developers.cloudflare.com/d1/best-practices/import-export-data/ , https://developers.cloudflare.com/d1/configuration/data-location/
- Queues on Free (2026-02-04): https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/ , https://developers.cloudflare.com/queues/platform/pricing/ , https://developers.cloudflare.com/queues/platform/limits/
- R2: https://developers.cloudflare.com/r2/pricing/

**Google:**
- FCM: https://firebase.google.com/docs/cloud-messaging/send/v1-api , https://firebase.google.com/docs/cloud-messaging/manage-topic-subscriptions , https://firebase.google.com/docs/cloud-messaging/troubleshooting
- Google ID tokens: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- Drive service-account quota: https://developers.google.com/workspace/drive/api/guides/handle-errors
- Apps Script: https://developers.google.com/apps-script/guides/services/quotas

**GitHub:**
- Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits , https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site
- REST rate limits: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api

**Earlier comparisons (Supabase, Firebase, Neon, Turso, Vercel, Netlify, Fly, Deno):** see rev. 1 sources; they are unchanged.
