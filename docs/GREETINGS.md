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

## Tests

`worker/test/greet.test.mjs`, `tests/greet.e2e.mjs` (real Worker, panel and site; `NODE_PATH` or `tools/node_modules` for puppeteer-core).

## Release

Migration 0053 first, then the Worker, then the site and panel. The switch stays off until the owner turns it on in «الأعياد». Rollback: the switch off; the tables can stay.
