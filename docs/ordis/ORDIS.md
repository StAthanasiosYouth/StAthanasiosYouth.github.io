# Ordis (أورديس) on the site — Stage 04A

Ordis is the family's companion robot. He floats on every page of the site, above everything (the opening included), reacts to what the visitor does, and jokes, except on «حكاية كنيستنا» and in Holy Week, where he is calm. He went live on 2026-12-10 on the owner's order, with the family's real seal on his chest (logo B).

His design, rules and voice are in `ORDIS-BIBLE.md` (Arabic). The original design workspace is `D:\private_projects\ordis` (outside the repo). From now on the site copy in `assets/ordis/` is the source of truth.

## Files

| File | What it is |
| --- | --- |
| `assets/ordis/load.js` | The only entry point. `assets/js/look.js` adds it to every page that loads look.js; `daily-bread/index.html` loads it itself. |
| `assets/ordis/senses.js` | Loaded at once: he hears media and Web Audio (hymn vs music), sees links, typing (never reads it), guides, scrolling, and moves off any open window of the site. |
| `top.js`, `face.js`, `sound.js`, `fx.js`, `lines-gpt.js`, `lines.js`, `widget.js`, `boot.js` | Loaded after the page's `load` event, in this order. |
| `assets/ordis/ordis.css` | His face motion and the widget. |
| `assets/ordis/img/` | His body (logo B) and his flame, WebP. |

## Rules that keep him right

- **Never in the admin**, never inside a frame, never for automated browsers (unless `?ordis=1`).
- **Never covers an open window** (the opening, the welcome, a guide, the spotlight tour, a sheet): he moves off its text, buttons and pictures, and comes back when it closes. In the tour's own step about him he holds still.
- **What plays decides how he behaves** (owner 2026-12-10, after he called a play a hymn on «المسرح صامت»):
  - **hymn**: only the church's hymns: «حكاية كنيستنا» (its entrance, the tamgeed), the patron hymn clips of «خبزنا اليومي» (files matching our-church / hymn / tasbeha / tamgeed / praise / -open). Calm, soft notes, never a dance, never a joke.
  - **show**: any video with sound (the theatres' plays, the church film, a news video) and a soundtrack playing beside a video. He watches quietly: no notes, no dance, applause at the end; the theatres have their own words.
  - **welcome**: the intro's welcome music (Web Audio). Soft notes, warm welcome words.
  - **music**: only a file that says so (music / beat / game / bgm). He may dance on a fun page.
  - **sound**: anything else: a neutral «بسمع معاك».
  - `data-ordis-tune="hymn|show|music"` on a player or a parent always wins. Sounds under 6 s never count.
- **Corners**: a live competition (`/competition/<slug>/`) keeps him quiet and calm so the person can focus; «خبزنا اليومي» never gets the "ignored" calls; service pages made in the admin get service-page words, not the home page's.
- **The site's windows**: a social link's window (`#follow/facebook`…), a news item, a game, an activity, the meeting, the bell, a service page's clip (`#v/`) each get their own words; the two theatres are told apart («المسرح الأسود» / «المسرح الصامت»).
- **The people**: the service leader's card and the technical support's card (Mena Zakaria, who built the site and Ordis) get a reaction once per visit (mouse dwell, or well in view on a phone); names are read from the card. Ordis jokes that Mena made him when someone annoys him or ignores him (owner 2026-12-10).
- **Never reads what is typed**, never asks for personal data.
- **No chat yet**: a tap is a playful reaction. The chat comes with Stage 04B (the real AI), only on the owner's order. Nothing on the site may promise it before then.
- His lines: `lines.js` (ours) plus `lines-gpt.js` (written by GPT, reviewed), merged without replacing.

## The guides

The home spotlight tour has his step (`tour/steps.js`, key `ordis`, `since: 2`, `TOUR.v = 2`), so people who already took the tour see it once as «جديد في الصفحة». When he gets his chat (04B), that step's words change in the same change.

## Rollback

Revert the commit that added `assets/ordis/`. Without `assets/ordis/load.js` the hook in look.js only loads a missing file, which is harmless. To remove him fully, also take out the hook at the end of `assets/js/look.js` and the line in `daily-bread/index.html`.

## 04B: his brain (built 2026-12-11, off until the owner opens it)

- Plan and rules: docs/ordis/04B-PLAN.md. Switch, keys, models, order, numbers: admin «أورديس».
- The site asks GET /v1/ordis/state once per tab every 5 minutes; off = Stage 04A unchanged.
- The owner's preview: the admin's «لينك التجربة» (?ordis-ai=<code>, kept on that device; ?ordis-ai=off forgets it).
- Before opening for everyone: rewrite the tour's Ordis step («وعمره ما بيقرا اللي بتكتبه» is true only outside the chat), the guides that mention him, and the privacy page (messages go to AI providers on their free tiers and may be used to improve them).

## 2026-12-11: he reads the page, more faces, more moves, fresh lines every day (owner's round)

- **Where you are:** `senses.js` watches the part of the page in the middle of the screen (its `data-area`, its `id`
  or its heading). After a scroll, a part that stays there 1.3 s gets a line about it (`lines-spots.js`, merged into
  `EVENTS.spot` and `person`); each part once per page view. Never on calm pages or `noNag` pages. The support card
  is Mena's («ابقى سلّملي على مينا…»), the contacts card the service leader's.
- **Faces:** 13 more on his screen (`face.js`, motion in `ordis.css` `.face--…`): angry, fedup, sad, crying, love,
  starry, shy, scared, smug, skeptical, excited, fainted, mischief. A line's emoji picks the face (`widget.js` EMO).
  His chat brain picks from them too (`[angry]` … in the prompt, `MOODS` in `public.js`).
- **Moves:** `widget.move(name)`: wiggle, flip, bounce, jelly, nod, peek, shiver, twist (`.ow--m-…`); his show-off
  tricks come every 16–36 s and pick from them; a face can bring its move.
- **Fresh lines:** `worker/src/ordis/fresh.js`. Once a Cairo day (hourly cron, retried next hour) his brain writes
  ~4 lines for each part; every line is checked (short, no digits, no links, no sacred words, no data requests).
  `GET /v1/ordis/lines` serves them; `chat.js` merges them (`addFresh`) for the tab. The admin's «جمل النهارده» card
  shows them, drops one, or asks for new ones now. One message of the free share a day.
- **Fixes:** no bubble while the chat is open (he is inside it); the chat folds INTO him and he pops out as it
  vanishes; no browser blue behind the chat's buttons.
- **Same Ordis on every page (later the same day):** on `pagehide` he saves a copy of himself (`sessionStorage`
  `ordis-ghost`); `load.js` shows that copy at once on the next page, in the same spot, and loads the rest at
  DOMContentLoaded instead of after every image; the real one takes over with no entrance. A first visit, or another
  screen size, comes in as before.
- **Livelier:** a trick every 5–11 s, faces every 2–4 s, and he floats a little around his spot on his own
  (only the drawing drifts, `dx/dy`; his spot and what he notices stay).
- **Walls:** the screen's sides plus the site's own bars that stay on screen (top bar, phone tab bar) are his walls.
  A hit squashes him against it, flashes the wall, makes the bar jump, and sounds (`bonk` soft, `thud` hard, `clang`
  on a bar).
- **His name for you, his curses for Mena:** signed in, about half his play lines use your first name
  (`lines-spots.js` `named`, `OrdisLines.setWho`); upset, he blames Mena with harmless everyday wishes (`mena`,
  `grumble`), and keeps grumbling twice after «كفاية».
- **Competitions, the church story, who to ask (2026-12-11, late):** competition pages made from older stubs had no
  look.js, so he was missing there; the engine (`assets/js/comp/main.js`) now loads him. He never answers a question
  from an open competition (`worker/src/ordis/cheat.js`: normalised Arabic match against `comp_live` questions, no
  brain call): on that competition's page he teases «سمّي الله في قلبك وجاوب… بتغش في الدين يا مؤمن؟», elsewhere
  «إنت فاكرني مش هعرف إن السؤال ده من المسابقة يا ذكي؟». On «حكاية كنيستنا» he follows the parts and the fathers
  with quiet lines (`CALM.churchSpot`, senses.js). The prompt knows the church's fathers (راعي الاجتماع: أبونا القس
  فيلوباتير روماني), and for what he doesn't know he offers the technical support's button (plus the servant leader's for meeting questions).
- **Every part he sees (2026-12-11, night):** the spot detector now covers every page, not only the home: people's
  cards (by name, `personCard`), the team, shows (`show`/`showT`), event and service cards (`card`/`cardT`), month
  groups, a service's «عن الخدمة» / «خدمات تانية», and any other titled part (`part`, with its title). A sacred
  title never gets a joke: a show or card about one gets a line without its title, a part gets none. Spot gap 4.5 s.
- **Any question, never a competition's (2026-12-11, night):** he answers general questions from what he knows; the
  family's own facts stay from the site data only. The open competitions' questions are read from D1 every 2 minutes
  (they change), matched before any brain and listed in the prompt as forbidden in any wording; on a competition
  page any knowledge question counts as likely from it. Opening the chat inside a competition, he says once that he
  knows («مينا زكريا آه مطلّع عيني، بس مش مخليني غبي»).
- **Help, never the answer (owner, same night):** a competition question no longer gets a flat refusal. The brain is
  told it is one (and whether the visitor has the competition open), says it can't answer it outright, and helps
  without it: the idea, a hint, where to read, a question back. The brain never gets the key or the choices; a
  reply that names a choice or the key's written answer is swapped for a safe line (`cheat.js` `leaks`), and so is
  any reply on a competition page that names an open question's choice.
- **A real helper for the whole site, with pictures (2026-12-12):** the knowledge now has the next meeting topic in
  full (topic, speaker, its caption word for word, the program with times, the one before), and every live event and
  service page in a few lines from its own file (dates, place, prices, booking, payment, terms; a page's text, works
  and team names, never numbers). Read again every 2 minutes. He may show a site picture with ⟦img:key⟧ (keys the
  digest lists: topic, ev-…, pg-…); the Worker turns it into a photo card from the site's own `media/` only.
- **Pictures open right (2026-12-12):** a tap on the meeting poster opens the meeting window on the home page (/#meeting:
  poster, caption, program; owner asked for the corner, not the bare picture); a poster with no corner opens full size like the site's own
  viewer (fit, tap to zoom, tap beside or Esc to close; he and the chat hide meanwhile); a card's picture (an event or
  a service cover) opens its corner. Never a new tab. V=26.
- **Phone keyboard (2026-12-13):** with the keyboard open the chat fills exactly the part of the screen left above it
  (visualViewport: top and height), the chips and the footer step aside, and the last line stays in sight; it goes
  back when the keyboard closes. The input is 16px so iPhones never zoom the page on focus. V=30.
- **A tap during the opening (2026-12-24):** the chat stays shut there, and every line says why and what to press now:
  the logo at the gate, wait or double-tap while it plays, «ادخل الموقع» at the end, «تخطّي» in the guide after it (`INTRO_TAP` in widget.js). V=32.
- **He moves while a window is open (2026-12-29):** a modal window (the bell, a news item…) makes the rest of the page
  untouchable, so while one is open his layers live inside it (`top.js` `host`/`moveTo`) and go home as it closes. If
  the person drags him then, he stays where they put him until it closes (`widget.js` `placed`); otherwise he still
  steps off its text. Not in the guides and tours. Esc closes the chat alone. V=35.
- **«إزاي أحمّل التطبيق؟» (2026-12-29):** the first ready question. It is answered on the device, with no brain: the
  site's own app (`assets/js/install.js`), always with a button: a tap opens the browser's install dialog, waiting
  2.5 s for it (Chrome is ready some 3 s after the page opens, and never in Incognito), else why (already installed,
  a private window, another browser) and «انسخ لينك التحميل», which copies `/?app=1` (V=39);
  the home's «حمّل التطبيق» opens this card when the browser has no dialog ready (`OrdisChat.app`, V=40); another page links to `/?app=1`, which opens the chat on it. Typed in other words, the brain sends
  ⟦card:app⟧.
- **The app and the site on the screen are two answers (owner 2027-01-01, V=43):** «إزاي أحمّل التطبيق؟» is the Android app:
  on Android and a computer its card leads to `/app/` (`appCard`); on an iPhone he says it is not there yet and gives the
  site instead. «إزاي أحط الموقع على الشاشة؟» is the install described above (`siteCard`, link `/?app=site`). The same
  questions typed in plain words are caught by `wants` and answered on the device; anything less plain goes to the brain,
  which gets `device` and has ⟦card:app⟧ and ⟦card:site⟧. The home's «حمّل التطبيق» is a link to `/app/` on Android (`render.js`).
  The Android app sends `app: true` with a message, so he knows the person is already inside it (`public.js`).
- **The talks are kept for safety (2026-12-29):** `worker/src/ordis/talk.js`, table `ordis_talk` (migration 0054), the
  admin's «أورديس ← الدردشات» and «كلامه مع أورديس» on a person's page, the Primary Admin only. Kept a week unless
  changed (7 hours, a day, a week, a month at most); one talk, the older ones or all can be erased, which never
  touches the person's device. The privacy page (#ordis) says it, there only (owner's
  choice), and he answers truthfully when asked: never keep talks without them, and no line in the chat may say the
  opposite (`worker/test/ordis.test.mjs` checks). The nightly
  backup leaves the table out; Cloudflare's own D1 Time Travel can still restore its last days.
- **His maker (2027-01-01, the owner's later word):** `worker/src/ordis/maker.js`. Named only when somebody asks straight
  out who made him or the site (or names him), and always with the group of the family's servants who worked on it. A
  joke says «اللي برمجني»; help is «الدعم الفني» with a button, no name. `withoutMaker()` is the net under the brain.
  `/about-site/` keeps the credit. His playful bubbles lost the full name; the first-name jokes on the support card
  and in his angry moments stay (the owner asked for those, 2026-12-11).
- **People and their buttons (2027-01-01):** `worker/src/ordis/people.js`. Names come from what is published: the contact
  cards, a page's team, a booking's servants. The brain sees a key (⟦who:p3⟧), never a number; the card's button is
  WhatsApp or a call, as the admin registered it. A number kept private has no button, and he says so.
- **He solves problems (2027-01-01):** `worker/src/ordis/help.js`. Topics (code not arrived, Cloudflare's check, sign-in,
  notifications, safety, something broken) with true steps, sent to the brain only when the talk is about them; he
  gives one or two, asks, goes on. ⟦card:spam⟧ opens Gmail's Spam. With every brain resting, a problem or a person to
  reach is still answered (`plain`). Change the sign-in or its codes → change the steps here.
- **Full name, and a visitor who signs in (2027-01-01):** ⟦me:full⟧ becomes the account's name on the server; the brain
  never gets it, and what was said before is sent with the first name alone. `claimTalk()` (`talk.js`) moves the same
  talk's visitor rows to the account at `/v1/ordis/hello?talk=` and at the next message; signing out starts a new number
  (`chat.js` `whose()`). The privacy page says both. V=44.
- **The way to Gmail (2027-01-01):** `chat.js` `gmailTo()`. A phone opens the Gmail app already on it, never a store: Android by an
  `intent:` link (without the app it goes to Gmail in the browser), iPhone by `googlegmail://` with «من المتصفح» beside it. The
  app has no link to a folder, so the card says where to tap. A computer opens Spam itself; Facebook's own browser gets the web page.
  Inside our Android app `MainActivity` `visit` opens Gmail by its package. Checked in `tests/ordis.e2e.mjs`. V=45.
- **The talk in the admin reads as a chat (2027-01-01):** each side under its name, page buttons under the words
  (not run into them), the page by name and only when it changes (`AdminOrdis.html` `talkLines`).
- **He says what is not there (2026-12-29):** `worker/src/ordis/now.js` tells him in words that no competition is
  open, no event is up, the next topic isn't set, or «خبزنا اليومي» is closed (an empty list used to be left out, and
  he guessed). It also gives the next meeting's date, the saint of the day with the picture (else the next one), the
  church's nearest occasion and great feast, all from the published files. The app card's link is `/index.html#app`
  (an older open page takes no «?» in a card's link). V=37.
