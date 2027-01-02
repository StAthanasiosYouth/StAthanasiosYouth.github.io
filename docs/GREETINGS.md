# «الأعياد»: feast greetings (owner 2026-12-25)

A push to every phone with the site's notifications on, plus the site's bell, on the big church feasts; and a message the admin writes and sends at once. It has its own area in the panel, apart from «خبزنا اليومي» («نحب نفكّرك» and «مناسبات كنيستنا»).

| Part | File |
| --- | --- |
| The feasts, their days, their first words | `worker/src/greet/feasts.js` |
| The cron step, the routes, the send | `worker/src/greet/greet.js` |
| Tables `greet_rules`, `greet_notes`; `GREET_NOTIFY = '0'` | `worker/migrations/0053_greetings.sql` |
| The panel | `apps-script/AdminGreet.html` |
| The bell (type `greeting`, 3 days) | `assets/js/bell.js` |

## The feasts

- On: New Year, Nativity (always 7 January), Theophany (11 Tobe), Annunciation (29 Baramhat), Palm Sunday, Resurrection, Ascension, Pentecost, the Virgin (16 Mesra), Nayrouz (1 Tout).
- Listed but off until the admin turns them on: the Apostles (5 Abib), the Cross (17 Tout).
- Left out on purpose: the minor feasts of the Lord and the saints' days.
- The Annunciation is skipped in a year where it falls from the Friday before Lazarus Saturday to Easter Monday (2026, 2028, 2029).

## Rules

- Default hour 10:00 Cairo, clear of the 08:00 and 09:00 notes of «خبزنا اليومي». Each feast has its own hour and words.
- A greeting goes once: its row is claimed before the send, and the send has its own key. More than 60 minutes late, it does not go.
- The main switch (`GREET_NOTIFY`) is the Primary Admin's. A message by hand works with it off: at most 5 a day, one minute apart, one send per open form.
- Permissions: `push.view` to see, `push.manage` to change and send.
- A person stops them by turning the site's notifications off on their phone.

## Email (owner 2026-12-31)

- Off unless chosen: `greet_rules.email` per feast (the pencil), `email: true` per message by hand (migration 0057). The push and the bell are unchanged.
- One `member_outbox` row per active member with a confirmed address (`greet.feast`, `greet.own`), in the member's own name. Counted as `member_bulk`, so bookings and codes keep their room, but not dripped by the hour. A feast's email expires after 24 hours, a message's after 72.
- A message by hand goes to the site (notification and bell), by email, or both (`site`, `email`; `greet_notes.site`, migration 0060). By email only: no push, not in the bell. A feast always goes to the site; email is beside it.
- To whom: everyone, or chosen members (`to`: ids; the panel picks by kind — servants, eligible, guests — or by name; `GET /v1/admin/greet/people` needs `participants.view` too). Chosen: one `member_messages` row each, an email, a push to the phones signed in to their accounts (since 2027-01-02), not in the public bell, not counted in the day's five; `greet_notes.chosen` = how many.
- Every line around the message is the admin's: subject, badge, greeting, button, closing line, signature (`words`, migration 0059; `mailWords`/`cleanWords` in `notify/templates.js`). Only changed lines are stored; an empty one is not drawn. The header, support block and footer stay. `{الاسم}` in any text is the reader's first name; notifications and the bell, which know nobody, take it out with its «يا» (`fillName`).
- The panel's picture is the Worker's own HTML (`POST /v1/admin/greet/preview`, `…/participants/:id/message/preview`), drawn by `A.mailKit` in a shadow root.
- Members turn them off with «تهاني الأعياد ورسايل الأسرة» (`member_prefs` group `family`). Off accounts are not counted in the panel.
- «اللي اتبعت» shows how many went. Gmail accepting an email is what «اتبعت» means; a bounce is not seen.

A private message to one member is separate: `worker/src/account/messages.js` (table `member_messages`, migration 0058, `participants.edit`), in the site's bell while they are signed in, by email (`msg.own`, never muted), or both. No phone push.

## Who it reached (owner 2027-01-02)

`worker/src/push/reach.js`, migration 0062, the page «المحتوى ← الإشعارات» (`reachPage` in AdminGreet.html).

- `push_reached`: a row per device for bell items and `greet:` messages. Written by `runPart`; a new token of the same phone keeps the old one's rows. «خبزنا اليومي» and the personal reminders are not kept. 60 days.
- `reachTick` (minute cron): a device never tried for a message that still holds gets it once. Accounts made later get the email (every 5 minutes) and, for a group, their own bell. At most the 3 newest messages. `PUSH_CATCHUP = '0'` stops it (the page's switch).
- Holds: a feast on its day; by hand 3 days or until `until_day` (a cancelled meeting's date); a bell item for 3 days while live. Another phone of an account that got it is not told again.
- The rest: `POST /v1/admin/push/reach/send { ref }`, or the same words to the same people again in `greet/send` (`result.rest`). Refused while the first is still going. Its `push_sends.ref` is `more:<ref>`, outside the bell's daily cap.
- Groups: `groups: ['eligible', 'guest', 'servant']` (`greet_notes.groups`), by the account as it is at that moment. Devices with no account are only in «الكل».
- «وصل» = FCM or Gmail accepted it. At the migration, devices older than a send of the last 10 days count as reached.

## Tests

`worker/test/push-reach.test.mjs`, `tests/reach.e2e.mjs`.

`worker/test/greet.test.mjs`, `tests/greet.e2e.mjs` (real Worker, panel and site; `NODE_PATH` or `tools/node_modules` for puppeteer-core).

## Release

Migration 0053 first, then the Worker, then the site and panel. The switch stays off until the owner turns it on in «الأعياد». Rollback: the switch off; the tables can stay.
