# Meeting attendance by QR («الحضور»)

Approved by the owner 2026-12-24. Look: `shots/` (approved mock-ups; `preview/` draws them, made-up people only).

## How it works

- Every youth account has one fixed code. The QR is a link to the site: `/#att/<16 characters>`. It holds no data, and after `#` it never reaches a server log.
- The member shows it from «حسابي» → «كود حضوري», or from the picture they saved. It opens offline.
- A servant reads it with the phone's own camera or with «سكانر الحضور» (bottom bar and account, servants only). A card shows who it is; «سجّل الحضور», or at once if the servant ticked that.
- It opens by itself on the published meeting's day (weekday, a session on another date, a cancelled one) and that day ends at 5:00, so a meeting that passes midnight stays one day. The admin's «اقفل التسجيل» / «افتح التسجيل» wins until the same 5:00 (setting `attendance_switch`, the last forty, so a scan sent later is judged by its own evening).
- One attendance per person per day (Cairo day, from 5:00 to 5:00). The member gets «تم تسجيل حضورك في الاجتماع اليوم».
- Anyone who isn't a servant sees no data about the person, whatever they scan.
- Points are never automatic: an admin gives them in «الشباب» → «الحضور», once per person per day. A servant earns none; the old ones are frozen, not deleted.

## The service's age (owner, 2026-12-28)

`age_min` to `age_max` in the settings, both included (18 to 30 now). One rule decides it, `ageLock()` in `worker/src/account/model.js`, on top of `eligibility()`, so a Primary Admin's choice for the account («النقط والمتجر») wins both ways. A servant is never locked.

| Outside it | What happens |
|---|---|
| «كود حضوري» | The code's place is there with a lock on it; a tap opens the message for their case (under, over). What is drawn under the lock is not their code: `GET /v1/account/attendance` sends none. On the birthday the same page shows the code by itself |
| A picture saved earlier, a page kept offline | The server refuses the scan. The phone also keeps the last day (`closes`), so an offline page stops showing the code by itself |
| The scanner | Shows the person and why, and records nothing. By name too |
| A scan sent later | Judged by the age on the day it was scanned. Refused ones stay on the servant's phone with the person's name and the reason |
| Attendance points | Refused by the server, judged by the age on the day of the attendance |
| «سجّل حد بالاسم» in the admin | Still works: a note that they came. No points |
| The store | Open to look at. An order is refused, by the page and the server, because they have no points |
| Points they already had | Frozen, not deleted |
| «النقط والمتجر» on the account (owner, 2026-12-29) | A Primary Admin only, two separate switches. **Points** (`eligibility_override`): by age, open, or frozen; frozen covers every point whoever gave it, and the attendance code with them. **Store** (`store_state`, `storeAccess()`): by age, allowed, or blocked; open points alone don't allow an order outside the age, and frozen points never do. Not for servants. `points_ledger.always_open` (0055) is no longer used |
| Everything else | As for any member: every notification, competitions and results, plays, daily bread. A trip goes by its own ages. No page calls them a guest |

The words are written once, in `ageLock()`: `under`, `over`, and `held` (an admin's choice, or no birth date: no promise of a day).

## Without a connection

- Member: `assets/js/attendance/keep.js` has the service worker (`sw.js`, cache `site-v1`) keep the home and account pages, only for people who are signed in. The network always comes first; the kept copy opens when it fails, or after 6 seconds.
- Servant: the scan is stored on the phone with its own time (`athanasios.att.queue.v1`) and sent when the connection returns and the site is open. The admin sees «اتسجل من غير نت». The queue survives signing out and is sent only by the servant who made it.
- iPhone and Android can both clear a site's storage under pressure; the saved picture is the sure way for a member.

## Where

| Part | File |
|---|---|
| Table and setting | `worker/migrations/0051_attendance.sql` (`attendance_weekday`: used only while no content is published) |
| Routes and rules | `worker/src/account/attendance.js` |
| Member and scanner pages, card, queue | `assets/js/attendance/`, `assets/css/attendance.css` |
| Admin | `apps-script/AdminAccounts.html` (`attendanceView`, «نوع الحساب»), `AdminStyles.html` `.att…` |
| Ordis | `worker/src/ordis/public.js` `attendanceRule`, `mine.js` `cardsOf` |

## Tests

`worker/test/attendance.test.mjs`, `worker/test/ordis.test.mjs`, `tests/attendance.e2e.mjs` (site, fake camera, offline), `tests/attendance-admin.e2e.mjs`.

## Release

The migration goes in before the Worker. Roll back by reverting the site and the Worker; the table can stay.
