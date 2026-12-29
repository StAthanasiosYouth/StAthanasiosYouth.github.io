// Meeting attendance by QR (src/account/attendance.js): the member's fixed code, the servant's scan (also one sent
// later), who sees what, one row per person per day, and points only when an admin gives them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { cairoText } from '../src/lib/db.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const P = 'p@example.com', A = 'a@example.com';
const DAY = 86400000;
const HOUR = 3600000;
const dayAt = ms => cairoText(ms - 5 * HOUR).slice(0, 10);   // the meeting's day ends at 5 in the morning
const today = () => dayAt(Date.now());
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay();
let serial = 100;

async function world() {
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ...KEYS } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`).run();
  await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'PERMS_ENFORCE'").run();
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  await h.db.prepare("UPDATE settings SET value = ? WHERE key = 'attendance_weekday'").bind(String(weekday(today()))).run();
  const admin = async (method, path, body, email = P) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 'sub-' + email })) }, fetch: g.fetch });
  const member = async (name = 'مينا زكريا فؤاد', servant = false) => {
    serial++;
    const email = `u${serial}@example.com`;
    const c = await admin('POST', 'participants', { name, email, emailConfirm: email, checkMethod: 'in_person_readback', phone: '0100' + String(1000000 + serial), birthDate: '2003-03-12' });
    assert.equal(c.status, 200, JSON.stringify(c.body));
    if (servant) assert.equal((await admin('POST', `participants/${c.body.id}/role`, { servant: true })).status, 200);
    const s = await h.call('/v1/account/signin', { method: 'POST', body: { email, password: c.body.password } });
    const headers = { authorization: 'Bearer ' + s.body.session.token };
    const call = (method, path, body) => h.call('/v1/account/' + path, { method, body, headers });
    return { id: c.body.id, email, call, mine: () => call('GET', 'attendance') };
  };
  return { h, admin, member };
}

test('the member\'s code is made once and never changes; it is not the servant\'s', async () => {
  const w = await world();
  const m = await w.member();
  const a = await m.mine();
  assert.equal(a.status, 200);
  assert.match(a.body.code, /^[a-z2-7]{16}$/);
  assert.equal(a.body.servant, false);
  assert.equal(a.body.meetingDay, true);
  assert.equal(a.body.today, null);
  assert.equal((await m.mine()).body.code, a.body.code);
  const both = await w.member();
  const [x, y] = await Promise.all([both.mine(), both.mine()]);
  assert.equal(x.body.code, y.body.code, 'two first openings at once: one code');
});

test('no session or not a servant: nothing about anyone', async () => {
  const w = await world();
  const m = await w.member(), other = await w.member();
  const code = (await other.mine()).body.code;
  for (const [method, path, body] of [['POST', 'look', { code }], ['POST', 'record', { code }], ['POST', 'undo', { id: 'att-aaaaaaaa' }], ['GET', 'people?q=مينا', undefined], ['GET', 'face/' + other.id, undefined]]) {
    const r = await m.call(method, 'attendance/' + path, body);
    assert.equal(r.status, 403, path);
    assert.ok(!JSON.stringify(r.body).includes(other.email), path);
    assert.equal((await w.h.call('/v1/account/attendance/' + path, { method, body })).status, 401, path);
  }
  assert.equal((await w.h.db.prepare('SELECT COUNT(*) AS n FROM attendance').first('n')), 0);
});

test('a scan: the card\'s facts, looking records nothing, recording twice keeps the first; the member sees it', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), s2 = await w.member('مينا عادل حنا', true), m = await w.member();
  const code = (await m.mine()).body.code;
  const look = await s.call('POST', 'attendance/look', { code });
  assert.deepEqual(Object.keys(look.body.person).sort(), ['avatar', 'birthDate', 'email', 'id', 'name', 'phone']);
  assert.equal(look.body.record, null);
  assert.equal((await m.mine()).body.today, null);
  const one = await s.call('POST', 'attendance/record', { code });
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.equal(one.body.already, false);
  const two = await s2.call('POST', 'attendance/record', { code });
  assert.equal(two.body.already, true);
  assert.equal(two.body.record.id, one.body.record.id);
  assert.equal((await m.mine()).body.today.at, one.body.record.at);
  const list = (await w.admin('GET', 'attendance?day=' + today())).body;
  assert.equal(list.people.length, 1);
  assert.equal(list.people[0].by, 'مريم سمير نبيل', 'the admin sees which servant recorded');
  assert.equal(list.people[0].late, false);
  assert.equal((await s.call('POST', 'attendance/look', { code: 'zzzzzzzzzzzzzzzz' })).status, 404);
  assert.equal((await s.call('POST', 'attendance/look', { code: "' OR 1=1 --" })).status, 404);
});

test('a scan kept without a connection keeps its time and its day; too old, and another weekday, are refused', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), m = await w.member(), m2 = await w.member();
  const code = (await m.mine()).body.code, code2 = (await m2.mine()).body.code;
  const at = Date.now() - 7 * DAY + 60000;   // last meeting, still inside the week
  const r = await s.call('POST', 'attendance/record', { code, at });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.record.at, at);
  assert.equal(r.body.record.day, dayAt(at));
  assert.equal((await m.mine()).body.today, null, 'last week\'s row is not today\'s');
  assert.equal((await w.admin('GET', 'attendance?day=' + r.body.record.day)).body.people[0].late, true);
  assert.equal((await s.call('POST', 'attendance/record', { code, at })).body.already, true, 'sent twice');
  const old = await s.call('POST', 'attendance/record', { code: code2, at: Date.now() - 8 * DAY });
  assert.equal(old.status, 409, 'never 401: that would sign the servant out');
  assert.equal((await s.call('POST', 'attendance/record', { code: code2, at: Date.now() - 2 * DAY })).body.code, 'not_allowed');
  assert.equal((await s.call('POST', 'attendance/record', { code: code2, at: 'x' })).status, 400);
  const ahead = await s.call('POST', 'attendance/record', { code: code2, at: Date.now() + 5 * DAY });
  assert.equal(ahead.body.record.day, today(), 'a phone clock that runs ahead');
});

const publish = async (w, meeting, sessions = []) => {
  await w.h.db.prepare("DELETE FROM published_revisions").run();
  await w.h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-1', 'content', 'site', 1, 'h', ?, 1, 'pub-1', 0)").bind(JSON.stringify({ meeting, sessions })).run();
};

test('the day is the published meeting\'s: its weekday, a session on another date, a cancelled one', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), m = await w.member();
  const code = (await m.mine()).body.code;
  const now = weekday(today()), other = (now + 1) % 7;
  const open = async () => (await s.call('POST', 'attendance/look', { code })).body.meetingDay;
  await publish(w, { day: other });
  const no = await s.call('POST', 'attendance/record', { code });
  assert.equal(no.status, 409, 'the published day wins over the old setting');
  assert.match(no.body.message, /يوم الاجتماع بس/);
  assert.equal(await open(), false);
  assert.equal((await m.mine()).body.weekday, other);
  await publish(w, { day: other }, [{ date: today(), status: 'normal' }]);
  assert.equal(await open(), true, 'this week it is today');
  await publish(w, { day: now }, [{ date: today(), status: 'cancelled' }]);
  assert.equal(await open(), false);
  await publish(w, { day: now, skipDates: [today()] });
  assert.equal(await open(), false);
  assert.equal((await w.admin('POST', 'attendance/add', { personId: m.id, day: today() })).status, 200, 'the admin still can');
  await publish(w, { day: now });
  assert.equal(await open(), true);
});

test('a meeting that passes midnight is one day, until 5 in the morning', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), a = await w.member(), b = await w.member(), c = await w.member();
  const codes = [];
  for (const x of [a, b, c]) codes.push((await x.mine()).body.code);
  // the newest Cairo midnight that is at least 6 hours behind us; the evening before it is the meeting's
  let night = Date.now() - 6 * HOUR;
  while (cairoText(night).slice(11, 13) !== '00') night -= HOUR;
  night -= Number(cairoText(night).slice(14, 16)) * 60000;
  const evening = cairoText(night - 4 * HOUR).slice(0, 10);
  await publish(w, { day: weekday(evening) });
  const at = async (code, ms) => s.call('POST', 'attendance/record', { code, at: ms });
  assert.equal((await at(codes[0], night - 4 * HOUR)).body.record.day, evening);
  const late = await at(codes[1], night + HOUR);
  assert.equal(late.status, 200, JSON.stringify(late.body));
  assert.equal(late.body.record.day, evening, '1:00 after midnight is still that meeting');
  assert.equal((await at(codes[0], night + HOUR)).body.already, true, 'before and after midnight: once');
  assert.equal((await at(codes[2], night + 5 * HOUR + 120000)).status, 409, 'after 5:00 it is another day');
});

test('the admin\'s switch: closes and opens now, a scan is judged by its own time, and it goes back by itself', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), a = await w.member(), b = await w.member();
  const code = (await a.mine()).body.code, code2 = (await b.mine()).body.code;
  const now = weekday(today());
  await publish(w, { day: now });
  assert.equal((await w.admin('POST', 'attendance/settings', { weekday: 1 })).status, 400);
  assert.equal((await w.admin('POST', 'attendance/settings', { open: 1 })).status, 400);
  const before = Date.now() - 1000;
  const shut = await w.admin('POST', 'attendance/settings', { open: false });
  assert.equal(shut.status, 200, JSON.stringify(shut.body));
  let state = (await w.admin('GET', 'attendance')).body;
  assert.deepEqual([state.open, state.switched, state.plannedToday, state.day], [false, true, true, today()]);
  const no = await s.call('POST', 'attendance/record', { code });
  assert.equal(no.status, 409);
  assert.match(no.body.message, /المسؤول قفل/);
  assert.match((await s.call('POST', 'attendance/look', { code })).body.closed, /المسؤول قفل/);
  if (dayAt(before) === today()) assert.equal((await s.call('POST', 'attendance/record', { code: code2, at: before })).status, 200, 'scanned before it was closed, sent after');
  await publish(w, { day: (now + 1) % 7 });
  assert.equal((await w.admin('POST', 'attendance/settings', { open: true })).status, 200);
  assert.equal((await s.call('POST', 'attendance/record', { code })).status, 200, 'opened on a day that is not the meeting\'s');
  // yesterday's switch says nothing about today
  await w.h.db.prepare("UPDATE settings SET value = json_array(json_object('at', ?, 'open', json('true'))) WHERE key = 'attendance_switch'").bind(Date.now() - DAY).run();
  state = (await w.admin('GET', 'attendance')).body;
  assert.deepEqual([state.open, state.switched], [false, false]);
  for (let i = 0; i < 45; i++) await w.admin('POST', 'attendance/settings', { open: i % 2 === 0 });
  const kept = JSON.parse(await w.h.db.prepare("SELECT value FROM settings WHERE key = 'attendance_switch'").first('value'));
  assert.equal(kept.length, 40);
  assert.equal(kept.at(-1).open, true, 'the newest is kept');
});

test('undo: the servant\'s own, today; not another\'s, and not after points', async () => {
  const w = await world();
  await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run().catch(async () => {
    await w.admin('POST', 'points/seasons', { name: 'موسم', status: 'active' });
  });
  const s = await w.member('مريم سمير نبيل', true), s2 = await w.member('مينا عادل حنا', true), m = await w.member();
  const code = (await m.mine()).body.code;
  const id = (await s.call('POST', 'attendance/record', { code })).body.record.id;
  assert.equal((await s2.call('POST', 'attendance/undo', { id })).status, 409);
  assert.equal((await s.call('POST', 'attendance/undo', { id })).body.removed, true);
  assert.equal((await m.mine()).body.today, null);
  assert.equal((await s.call('POST', 'attendance/undo', { id })).body.removed, false);
  const again = (await s.call('POST', 'attendance/record', { code })).body.record.id;
  const give = await w.admin('POST', 'attendance/points', { day: today(), items: [{ personId: m.id, amount: 10 }] });
  assert.equal(give.body.given, 1, JSON.stringify(give.body));
  assert.equal((await s.call('POST', 'attendance/undo', { id: again })).status, 409);
  assert.equal((await w.admin('POST', 'attendance/remove', { id: again })).status, 409);
});

test('points: only when the admin gives them, once a day each, different per person, never to a servant or someone absent', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), a = await w.member(), b = await w.member(), absent = await w.member();
  for (const m of [a, b, s]) assert.equal((await s.call('POST', 'attendance/record', { code: (await m.mine()).body.code })).status, 200);
  const sum = id => w.h.db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM points_ledger WHERE participant_id = ?').bind(id).first('n');
  assert.equal(await sum(a.id), 0);
  const none = await w.admin('POST', 'attendance/points', { day: today(), items: [{ personId: a.id, amount: 10 }] });
  if (none.status !== 200) {
    assert.equal(none.status, 409, 'no season running');
    await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run();
  }
  const items = [{ personId: a.id, amount: 10 }, { personId: b.id, amount: 25 }, { personId: s.id, amount: 10 }, { personId: absent.id, amount: 10 }];
  const give = await w.admin('POST', 'attendance/points', { day: today(), items });
  assert.equal(give.status, 200, JSON.stringify(give.body));
  await w.admin('POST', 'attendance/points', { day: today(), items });
  assert.deepEqual([await sum(a.id), await sum(b.id), await sum(s.id), await sum(absent.id)], [10, 25, 0, 0]);
  const seen = (await w.admin('GET', 'attendance?day=' + today())).body.people;
  assert.equal(seen.find(p => p.personId === b.id).points, 25);
  for (const amount of [0, -5, 1.5, 1001, '10']) assert.equal((await w.admin('POST', 'attendance/points', { day: today(), items: [{ personId: a.id, amount }] })).status, 400, String(amount));
});

test('a servant: no points (earlier ones frozen, not deleted), and back again', async () => {
  const w = await world();
  await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run().catch(() => {});
  const m = await w.member();
  assert.equal((await w.admin('POST', `participants/${m.id}/points`, { amount: 40, note: 'تجربة', key: 'test-key-0001' })).status, 200);
  assert.equal((await m.call('GET', 'me')).body.account.eligible, true);
  const r = await w.admin('POST', `participants/${m.id}/role`, { servant: true });
  assert.equal(r.body.person ? r.body.person.isServant : r.body.isServant, true);
  const me = (await m.call('GET', 'me')).body.account;
  assert.equal(me.servant, true);
  assert.equal(me.eligible, false);
  const pts = (await m.call('GET', 'points')).body;
  assert.equal(pts.frozen, true);
  assert.equal(pts.balance, 40);
  await w.admin('POST', `participants/${m.id}/role`, { servant: false });
  assert.equal((await m.call('GET', 'me')).body.account.eligible, true);
  assert.equal((await w.admin('POST', `participants/${m.id}/role`, { servant: 'yes' })).status, 400);
});

test('the admin routes need their grants; people by name gives names only', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true), m = await w.member('كيرلس سامي عادل');
  for (const [method, path, body] of [['GET', 'attendance'], ['POST', 'attendance/add', { personId: m.id, day: today() }], ['POST', 'attendance/remove', { id: 'att-aaaaaaaa' }], ['POST', 'attendance/points', { day: today(), items: [] }], ['POST', 'attendance/settings', { open: true }], ['POST', `participants/${m.id}/role`, { servant: true }]]) {
    assert.equal((await w.admin(method, path, body, A)).status, 403, path);
  }
  const found = (await s.call('GET', 'attendance/people?q=' + encodeURIComponent('كيرلس'))).body.people;
  assert.deepEqual(found, [{ id: m.id, name: 'كيرلس سامي عادل' }]);
  assert.deepEqual((await s.call('GET', 'attendance/people?q=' + encodeURIComponent('%%'))).body.people, []);
  const r = await s.call('POST', 'attendance/record', { id: m.id });
  assert.equal(r.body.already, false);
  assert.equal((await w.admin('GET', 'attendance')).body.people[0].via, 'name');
});

/* ---------- the service's age (owner, 2026-12-28) ---------- */

/* a birth date that makes someone this age today, or on a day before or after it */
const born = (age, on = 0) => {
  const d = cairoText(Date.now() + on * DAY).slice(0, 10);
  return (Number(d.slice(0, 4)) - age) + d.slice(4).replace('02-29', '02-28');
};
const aged = async (w, birth, servant = false) => {
  const m = await w.member('يوسف عادل نجيب', servant);
  await w.h.db.prepare('UPDATE participants SET birth_date = ? WHERE id = ?').bind(birth, m.id).run();
  return m;
};
const giveCode = async (w, m) => {   // a picture of the code saved before the lock
  const code = 'abcdefgh' + String(serial).replace(/\d/g, d => 'abcdefghij'[d]).padStart(8, 'z');
  await w.h.db.prepare('UPDATE participants SET att_code = ? WHERE id = ?').bind(code, m.id).run();
  return code;
};
const rowsOf = (w, m) => w.h.db.prepare('SELECT COUNT(*) AS n FROM attendance WHERE participant_id = ?').bind(m.id).first('n');
const UNDER = 'حسابك جاهز ❤️ كود الحضور والنقط بيبدأوا من سن 18. سيب حسابك زي ما هو، وأول ما تتم 18 الكود هيفتح لوحده. ولحد وقتها احضر معانا، وشارك في المسابقات، وتابع كل جديد.';
const OVER = 'نعتذر، سنك خارج نطاق الخدمة حاليًا، فكود الحضور والنقط مش متاحين. بس مكانك معانا محفوظ: شارك في المسابقات، واتفرج على المسرحيات، والإشعارات هتوصلك عادي. ولو فيه رحلة لسنك هنعرّفك.';

test('the service\'s age: 17, the day of 18, 30, the day of 31; the server never sends or accepts a locked code', async () => {
  const w = await world();
  const s = await w.member('مريم سمير نبيل', true);
  for (const [name, birth, why, text] of [
    ['17, the day before 18', born(18, 1), 'under', UNDER],
    ['the day of 18', born(18), null],
    ['30, the day before 31', born(31, 1), null],
    ['the day of 31', born(31), 'over', OVER]
  ]) {
    const m = await aged(w, birth);
    const code = await giveCode(w, m);
    const mine = (await m.mine()).body;
    assert.equal(mine.lock ? mine.lock.why : null, why, name);
    assert.equal(mine.code, why ? null : code, name);
    if (why) assert.equal(mine.lock.text, text, name);
    const me = (await m.call('GET', 'me')).body.account;
    assert.equal(me.eligible, !why, name);
    const pts = (await m.call('GET', 'points')).body;
    assert.equal(pts.lock ? pts.lock.why : null, why, name + ' points');
    for (const by of [{ code }, { id: m.id }]) {
      const look = (await s.call('POST', 'attendance/look', by)).body;
      assert.equal(look.locked, !!why, name);
      assert.equal(look.meetingDay, !why, name);
      const r = await s.call('POST', 'attendance/record', by);
      assert.equal(r.status, why ? 409 : 200, name + JSON.stringify(r.body));
      if (why) {
        assert.match(look.closed, /من سن ١٨ لحد ٣٠/);
        assert.match(r.body.message, /يوسف عادل نجيب.*من سن ١٨ لحد ٣٠/);
      }
    }
    assert.equal(await rowsOf(w, m), why ? 0 : 1, name);
  }
});

test('the service\'s age comes from the settings; the phone is told the day the code stops', async () => {
  const w = await world();
  const m = await aged(w, born(17, -40));
  assert.equal((await m.mine()).body.lock.why, 'under');
  await w.h.db.prepare("UPDATE settings SET value = '17' WHERE key = 'age_min'").run();
  const open = (await m.mine()).body;
  assert.equal(open.lock, null);
  assert.match(open.code, /^[a-z2-7]{16}$/, 'the same account, made now');
  const last = await aged(w, born(31, 1));
  assert.deepEqual((await last.mine()).body.closes, { on: cairoText(Date.now() + DAY).slice(0, 10), text: OVER });
  await w.h.db.prepare("UPDATE settings SET value = '16' WHERE key = 'age_min'").run();
  const child = await aged(w, born(16, 5));
  assert.match((await child.mine()).body.lock.text, /من سن 16\. .*تتم 16 /);
});

test('a scan sent later is judged by the age on the day it was made, and so are its points', async () => {
  const w = await world();
  await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run().catch(() => {});
  const s = await w.member('مريم سمير نبيل', true);
  const at = Date.now() - 7 * DAY + 60000, day = dayAt(at);
  const now18 = await aged(w, born(18)), now31 = await aged(w, born(31));
  const code18 = await giveCode(w, now18);
  const refused = await s.call('POST', 'attendance/record', { code: code18, at });
  assert.equal(refused.status, 409);
  assert.match(refused.body.message, /السن ١٧/);
  serial++;
  const kept = await s.call('POST', 'attendance/record', { code: await giveCode(w, now31), at });
  assert.equal(kept.status, 200, JSON.stringify(kept.body));
  assert.equal(kept.body.record.day, day);
  const sum = id => w.h.db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM points_ledger WHERE participant_id = ?').bind(id).first('n');
  assert.equal((await w.admin('POST', 'attendance/points', { day, items: [{ personId: now31.id, amount: 10 }] })).status, 200);
  assert.equal(await sum(now31.id), 10, 'was 30 that day');
});

test('an admin can note that someone outside the age came; it never gives points', async () => {
  const w = await world();
  await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run().catch(() => {});
  const young = await aged(w, born(17)), ok = await aged(w, born(25));
  for (const m of [young, ok]) assert.equal((await w.admin('POST', 'attendance/add', { personId: m.id, day: today() })).status, 200);
  const people = (await w.admin('GET', 'attendance?day=' + today())).body.people;
  assert.equal(people.find(p => p.personId === young.id).locked, 'under');
  assert.equal(people.find(p => p.personId === ok.id).locked, null);
  const sum = id => w.h.db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM points_ledger WHERE participant_id = ?').bind(id).first('n');
  assert.equal((await w.admin('POST', 'attendance/points', { day: today(), items: [{ personId: young.id, amount: 10 }] })).body.code, 'not_allowed');
  const both = await w.admin('POST', 'attendance/points', { day: today(), items: [{ personId: young.id, amount: 10 }, { personId: ok.id, amount: 10 }] });
  assert.equal(both.status, 200, JSON.stringify(both.body));
  assert.deepEqual([await sum(young.id), await sum(ok.id)], [0, 10]);
});

test('a servant over 30 keeps their code and scanner; an admin\'s override wins both ways; old points are frozen', async () => {
  const w = await world();
  await w.h.db.prepare("INSERT INTO seasons (id, name, status, created_ms) VALUES ('sea-1', 'موسم', 'active', 0)").run().catch(() => {});
  const s = await aged(w, born(45), true);
  const own = (await s.mine()).body;
  assert.equal(own.lock, null);
  assert.match(own.code, /^[a-z2-7]{16}$/);
  assert.equal((await s.call('POST', 'attendance/record', { code: own.code })).status, 200);

  const old = await aged(w, born(35));
  const code = await giveCode(w, old);
  const set = (m, override) => w.admin('POST', `participants/${m.id}/eligibility`, { override, reason: 'اختبار' });
  assert.equal((await set(old, 'eligible')).status, 200);
  assert.equal((await old.mine()).body.code, code);
  assert.equal((await s.call('POST', 'attendance/record', { code })).status, 200);

  const mid = await aged(w, born(25));
  assert.equal((await w.admin('POST', `participants/${mid.id}/points`, { amount: 40, note: 'تجربة', key: 'test-key-0002' })).status, 200);
  await w.h.db.prepare('UPDATE points_ledger SET always_open = 0').run();   // as if an ordinary admin gave them (a Primary Admin's stay open: participants.test.mjs)
  serial++;
  const midCode = await giveCode(w, mid);
  assert.equal((await set(mid, 'guest')).status, 200);
  const held = (await mid.mine()).body;
  assert.deepEqual([held.lock.why, held.code], ['held', null]);
  assert.equal((await s.call('POST', 'attendance/record', { code: midCode })).status, 409);
  const pts = (await mid.call('GET', 'points')).body;
  assert.deepEqual([pts.frozen, pts.balance], [true, 40], 'kept, not deleted');
});
