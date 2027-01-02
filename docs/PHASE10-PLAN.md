# Phase 10 — the live games

The spec is `docs/BACKEND-MIGRATION.md` §22.3. This file is how it is built, and where it stands.

**Owner, 2027-01-01:** the site first (Android and iPhone), the app later; build in order; nothing is pushed, deployed or
opened until every step is finished and verified. So the whole phase lives on a local branch, and behind
`GAMES_MODULE` in D1 `settings` (absent = closed).

| Step | What | State |
|---|---|---|
| 1 | The foundation (10.0): rooms, hosts, three screens, the admin's section | built and tested locally |
| 2 | Quiz (10.1) | the game and its look are built; so is its editor in the admin (+ Excel); so are its sounds and the points from a game |
| 3 | الجرس + مين الشخصية (10.2) | |
| 4 | المتخفي + مين المختلف (10.3); the rules are proposed to the owner first | |
| 5 | رحلة الاستكشاف (10.4) | |

Step 1 is never released alone: it goes out with the games.

**Owner, 2027-01-02:** what is built goes into the live admin now. `GAMES_MODULE = 'admin'` opens the admin's section
alone; playing, hosting and the projector stay closed (`disabled`) until it is `'1'`.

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
- **Who played, and their points** (owner, 2027-01-02: the same way as «الحضور»; `worker/src/games/rewards.js`). The
  score in a game is never points. A finished session opens in the admin («الجلسات» → «النتيجة والنقط»): the places, the
  people under each, a number for each place, one person's own number, and the press that gives them, once per person per
  session, never to a servant or outside the service's age. The host has no part in it. This replaces §22.3.4's switch
  per quiz.
  - Alone: a phone signed in to an account brings it (a ticked box, since phones are shared). Nobody must sign in.
  - Teams: nobody writes the members' names. One writes the team's name; each of the others scans the same code on a phone
    signed in to their account and presses the team, before or during the game. The admin adds the rest from that day's
    attendance (`game_people`; one person is in one team). **Who neither pressed nor is known to the admin stays unknown.**
  - No view of the game carries an account; the team's phone and the host are told only how many.
- **Sound** comes from the projector alone (`assets/js/games/sound.js`; files in `assets/audio/games/`, made with earshot).
  A game says what to play in its drawing's `hear()`. The host turns it on and off (M). A browser may wait for one press on
  the projector first; the console says so.

## The Quiz, «المنارة»

Rules: `worker/src/games/kinds/quiz.js`. Drawing: `assets/js/games/kinds/quiz.js` over the scene in `assets/js/games/world.js`.

- Flow: the question alone → the choices and the clock → the right answer, who was right and what each earned → every score now → … → the winners. A right answer earns 500–1000 by speed.
- The four answers are the circle, square, diamond and triangle (owner's choice), each on its own plaque.
- **The phones carry the shapes only** (owner, 2027-01-02); the question and the choices are on the screen. The host may put the words on the phones too when opening the session (`settings.phone = 'full'`). With shapes only, the server never sends the words to a phone.
- The big title is the game's own title, written by whoever makes the game.
- The editor: `apps-script/AdminGameQuiz.html`, opened by `AdminGames.html`. The preview is the real projector page in a frame (`/games/screen/#preview`), fed by `postMessage` from the same origin only. Time per question, or the game's usual one. A draft may be saved unfinished; publishing needs every question whole.
- The way in, large: a press on the projector's QR, on the same QR in the console's copy, on the code in the console's head, or Q, puts the code over the whole projector with the number under it; another press takes it away, and so does starting or moving the game. The state is the room's (`qr`), so every screen agrees; it is the only thing a display may ask for.
- Pictures (`worker/src/games/pics.js`): one for a question, made small in the browser, kept in the private media bucket under its SHA-256, never in the site's repository. Shown while the question is read and asked; a phone with the shapes only is not given it. With a picture the question is at most 120 letters, or none at all: the picture alone is the question, drawn larger under its number. The question and its picture stand side by side with the choices under them, from the first moment; the clock joins when the answers open. The daily cleanup removes one that no draft and no published version names. Excel does not carry pictures: they are added in the editor.
- Excel: `admin/game-sheets.js` (template and reader); it also reads the competitions' question sheet. Rows are added after what is there, and each row left out is named.
- These scenes belong to the Quiz; each later game gets its own.
- The pictures are made in code: `tools/games-art/` (Blender), exported to `assets/img/games/`.
- Looks (owner, 2027-01-02: "many, not five or six"): twelve of them, chosen for a game in the admin's editor and changeable by the host before a session opens. Every one carries the family's mark and the «تحديات وألعاب أسرة البابا أثناسيوس للشباب» mark on every screen, as the family's own work; so must every later look and game. 
  Two separate choices, the first two things in the editor and in the host's setup (owner): `look`, what is behind, and `frame`, whose plaques the question, the choices and the scores stand in (on the phones too). There are 22 frames, each a thing of its own (enamel, glass, neon, jewels, balloons, papyrus, ribbons, wood, stone …: `tools/games-art/frames.py`, `assets/img/games/frames/`), listed beside the looks. Each look names the frame that goes with it until another is chosen; any goes with any. The four answers' signs are the same in all.
  A new look: its models in `looks.py` (`m_`, `f_`, `r_`), its enamel in `looks.sh`, its line in `assets/js/games/looks.js`, its id in `worker/src/games/looks.js`; then `bash tools/games-art/looks.sh <id>` and `cd tools && node games-art/thumbs.mjs <id>`. No face of Christ or of a saint is modelled.
- `node --no-warnings worker/scripts/games-show.mjs [players]` plays a whole game with stand-ins and photographs every stage (`PHONE=full`, `FILM=1`).

## The host's console (every game)

The owner's model is PowerPoint's presenter view (2027-01-02): two separate screens, never a mirror. `assets/js/games/host.js` is the same for every game; a game only fills it (the contract is at the top of `kinds/index.js`).

- A live copy of the projector (the real screen page in a frame, with its own ticket), and beside it what only the host sees: the right answer, who answered, the next question as it will look, the players.
- One next step at the bottom, as in Kahoot: close the voting and show the answer → the ranking → the next question, or straight to the next question; also pause, 15 more seconds, skip. No going back to an earlier question, no pointer and no pen (owner).
- Keys, the same on both windows and written on the buttons: the space bar closes the voting, then goes straight to the next question; Enter or a remote's PageDown presses the big button (the ranking); S skips, T adds 15 seconds, P holds and resumes. No key ends the game. A press within 0.7 s of a change is not taken, so a vote that closes by itself is not skipped by mistake. A game gives a button its key with `keyed()` (`stage.js`).
- Who may host (owner, 2027-01-02): a signed-in account the admin marked as a servant («حسابات الشباب», `participants.is_servant`) needs no other sign-in. `/games/` gives a member the code box at once and a servant two ways: the code, or running a game; a scanned code goes straight to joining for both. The server reads the mark on every request (`servantHost` in `worker/src/games/access.js`), and taking it away closes what they run. Their row among the hosts is made on first use, so the admin can stop them or choose their games. The separate username and password stay for someone without an account.
- `wall: false` = a game without a projector (Mafioso, the different question): one screen, and beside each name what that one secretly is (`side[seat].tag`). The trial game runs this way.
- `stage.js`: the page knows whether the computer has one screen or more (`screen.isExtended`), asks where to show, opens the projector's window there, fills it on the host's next press, and can swap the two. One screen: the projector fills it, and the keyboard or a remote (PageDown) runs the game. Needs Chrome or Edge; elsewhere the window is dragged by hand.
- `node --no-warnings worker/scripts/games-views.mjs` films the host and a phone through a whole game.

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
  `GAMES_MODULE` to `0`; the code stays and answers `disabled`. Migration `0062` only adds tables.
- `/games/` stays out of every menu and is `noindex` until the owner opens it.
