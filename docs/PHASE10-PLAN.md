# Phase 10 — the live games

The spec is `docs/BACKEND-MIGRATION.md` §22.3. This file is how it is built, and where it stands.

**Owner, 2027-01-01:** the site first (Android and iPhone), the app later; build in order; nothing is pushed, deployed or
opened until every step is finished and verified. So the whole phase lives on a local branch, and behind
`GAMES_MODULE` in D1 `settings` (absent = closed).

| Step | What | State |
|---|---|---|
| 1 | The foundation (10.0): rooms, hosts, three screens, the admin's section | built and tested locally |
| 2 | Quiz (10.1) | the game and its look are built; still to do: its editor in the admin (+ XLSX), rewards, sounds |
| 3 | الجرس + مين الشخصية (10.2) | |
| 4 | المتخفي + مين المختلف (10.3); the rules are proposed to the owner first | |
| 5 | رحلة الاستكشاف (10.4) | |

Step 1 is never released alone: it goes out with the games.

## How it works

- **One Durable Object per session** (`worker/src/games/room.js`) holds the game, its clock and its sockets, and is the
  only judge. `engine.js` is the pure logic; each game is one module in `kinds/` and one drawing in
  `assets/js/games/kinds/`.
- **Every device is sent only its own view.** `view()` builds it per role, so a secret is not hidden by the page: it
  was never sent. `games-check.mjs` reads every message to prove it.
- **Host ≠ admin.** A host signs in at `/games/host/` with an account from the admin, and only runs games. The password
  is shown once. Five wrong ones lock the account for 15 minutes.
- **A published game is frozen** (`game_snapshots`): an edit never changes a session that is open.
- **The display** (`/games/screen/`) opens from the console, or on another computer with a six-digit number that works
  once. It holds no secret.
- **Players** open `/games/?c=CODE` and give a name. No account. Team mode is one phone for each team.

## The Quiz, «المنارة»

Rules: `worker/src/games/kinds/quiz.js`. Drawing: `assets/js/games/kinds/quiz.js` over the scene in `assets/js/games/world.js`.

- Flow: the question alone → the choices and the clock → the right answer, who was right and what each earned → every score now → … → the winners. A right answer earns 500–1000 by speed.
- The four answers are the circle, square, diamond and triangle (owner's choice), each on its own plaque.
- **The phones carry the shapes only** (owner, 2027-01-02); the question and the choices are on the screen. The host may put the words on the phones too when opening the session (`settings.phone = 'full'`). With shapes only, the server never sends the words to a phone.
- The big title is the game's own title, written by whoever makes the game.
- The scene belongs to the Quiz; each later game gets its own.
- The pictures are made in code: `tools/games-art/` (Blender), exported to `assets/img/games/`.
- `node --no-warnings worker/scripts/games-show.mjs [players]` plays a whole game with stand-ins and photographs every stage (`PHONE=full`, `FILM=1`).

## Cloudflare's free plan (pages read 2027-01-01)

Durable Objects: 100,000 requests a day, 20 incoming socket messages counted as one, outgoing free; 100,000 rows written
and 5 million read a day; an idle room with hibernation costs no duration. Only SQLite-backed objects, which is what
`wrangler.jsonc` declares. One action writes one or two rows, so a 30-question quiz with 20 phones is around 1,000 rows.
Whether these requests share the Workers' own 100,000 a day is not stated in the documentation.

## Checks

```
cd worker && npm test                                          # engine, room, routes (test/games.test.mjs)
node --no-warnings worker/scripts/games-check.mjs              # 20 phones on the real runtime, secrets scan
cd tools && node --no-warnings --test ../tests/games.e2e.mjs   # the three screens in Chrome, with axe
```

Not checked yet: the delay between Egypt and the Worker (it needs a deployment), and real phones in the hall.

## Before the release

- The user guide, the home tour and the admin's tutorial films (the Definition of Done).
- The migration `games-v1` creates the Durable Object class: `wrangler rollback` cannot go back past it. To undo, set
  `GAMES_MODULE` to `0`; the code stays and answers `disabled`. Migration `0061` only adds tables.
- `/games/` stays out of every menu and is `noindex` until the owner opens it.
