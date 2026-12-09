# Admin video tutorials — how they are made and kept true (Stage 03)

**Admin Video Tutorial updates are part of the Definition of Done for every future admin-facing feature or workflow change.**
(The user-guide and tour rule in `docs/USER-GUIDES.md` stays as it is; this is in addition to it.)

## What a film is

A short film per real admin task, in two versions that are made separately, never cropped from each other:

| Version | Size | Pointer | Made from |
| --- | --- | --- | --- |
| `d` computer | 1920×1080 | a mouse | the real panel at 1440×900 (DPR 2) |
| `m` phone | 1080×1920 | a touch circle | the real panel at 390×844 (DPR 3) |

No voice at all. Every step has a short Egyptian caption with the real button names, so the film is clear with the sound off. The sound is calm original music plus a few effects (`AUDIO-SOURCES.md`).

## The production system (`tools/tutorials/`)

| Part | File |
| --- | --- |
| The list of films: title, section, permissions, screens, guide article | `catalog.mjs` |
| One script per film (scene order, captions, what is clicked or typed) | `scenes/<id>.mjs` |
| The demo world: the REAL Worker on SQLite + the real panel and site in Chrome, demo data only | `world.mjs` |
| The director: runs a script on the real pages, takes pictures of each real state, writes `take.json` | `director.mjs` |
| The film page: camera, pointer, clicks, spotlight, captions, transitions, title and end cards | `film/film.html`, `film.css`, `film.js` |
| Original music and effects (procedural, seeded per film) | `audio.mjs` |
| Frames → FFmpeg (H.264 High, CRF 25, 30 fps, AAC 112k, loudness −18 LUFS, faststart) + webp poster | `render.mjs` |
| Demo posters (marked «مثال») | `make-assets.mjs` |
| The command line | `produce.mjs` |
| Upload to R2 + the Worker's catalog | `publish.mjs` |

Large files stay **outside git**, in `D:\private_projects\athanasios-tutorials` (set `TUT_OUT` to move it):
`takes/<id>-<d|m>/` (the real pictures + `take.json` of each film: enough to re-render without the panel), `films/` (the MP4s, posters, `manifest.json` with each version's length, size and hash, `uploaded.json`), `stills/` (checks).

### Commands (from `tools/`, Node 22 with `--experimental-sqlite --no-warnings`)

```
node --experimental-sqlite --no-warnings tutorials/produce.mjs <ids…> --capture            # both versions; --dev d|m for one
node --experimental-sqlite --no-warnings tutorials/produce.mjs <ids…> --render --jobs 3
node --experimental-sqlite --no-warnings tutorials/produce.mjs <id> --dev d --still 5,12,30  # pictures at those seconds, to check
node tutorials/publish.mjs --env both                                                          # upload new versions, write the catalog
```

One scene again: the take is the film's state — fix the script and capture that film only; or keep the take and change `film.js` / `audio.mjs`, then render only that film (`--render <id> --dev d`). Nothing else changes.

## Where films live and who can watch

- Private R2 buckets `athanasios-tutorials-prod` / `-staging` (binding `TUTORIALS`), key `tutorials/<id>/<dev>/<hash>/film.mp4|poster.webp`. A new render → a new hash → a new key (no stale cache).
- `GET /v1/admin/tutorials` (any signed-in admin) returns only the films that admin's permissions allow (`catalog.mjs` `perm`: any one of them; `'*'` = everyone), each with links signed for ~6–7 hours.
- `GET /tut/<id>/<dev>/<exp>/<sig>/<file>`: the file only while the signature and time hold; Range, `X-Robots-Tag: noindex`, private cache. A link for one film never opens another film or version.
- The panel never loads a film with the page: the list on the first help bubble / the home card; the file only when it plays; only the chosen version.

## In the panel (`apps-script/AdminTutorials.html`)

- The video icon of every screen and editor: the films of that screen (only those that exist and are allowed), «كل فيديوهات الشرح» / «مركز الشروحات», and «لو حابب تقرأ الشرح».
- «مركز الشروحات»: the welcome film, then the films by section, with posters and lengths.
- The home: the welcome film card once, until it is watched or «بعدين».
- The player: a dialog over whatever is open (an editor and its typed text stay), play/pause, ±5 s, seek, volume and mute (remembered), speed, full screen, keys (space, ← →, m, f), «نسخة الكمبيوتر» / «نسخة الموبايل». It follows the panel's own layout (≤ 759 px = phone) and a rotation or resize while it plays, at the same second.

## When you change the admin

1. Find the films that show the changed part (`catalog.mjs` `ctx`, the scenes' text).
2. Change the script (real button names, real behaviour; demo data only), capture both versions, check stills, render.
3. `publish.mjs`, commit `worker/src/tutorials/catalog.gen.js` with the change; the Worker deploys with it.
4. A new feature gets a film (or a line in `STAGE03.md` saying why not yet). A removed feature loses its film.

Tests: `worker/test/tutorials.test.mjs` (the API, permissions, links), `tests/admin-tutorials.e2e.mjs` (the panel).
