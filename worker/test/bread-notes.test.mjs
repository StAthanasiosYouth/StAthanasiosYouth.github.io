/*
 * «خبزنا اليومي» P6 — the automatic notifications (docs/daily-bread/saints/P6-PLAN.md): the day's plan from the published
 * files (buildDay), the gap per device (waitMinute + bread_note_waits), the minute cron's step (notesTick), the bell's
 * route, a device's two switches, the admin («الإشعارات»: settings, rules, the list), and publicSend's cap that no longer
 * counts the automatic sends. Real SQLite, real migrations, the real Worker routes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { forgetAccessToken } from '../src/push/fcm.js';
import { forgetOccasions } from '../src/bread/talk.js';
import { buildDay, waitMinute, noteSettings, notesTick, occMessage, feastMessage, noteModel } from '../src/bread/notes.js';
import { publicSend } from '../src/push/send.js';
import { pushHash } from '../src/push/devices.js';
import { wallMs } from '../src/push/schedule.js';
import { ROUTE_PERMS } from '../src/lib/perms.js';
import { MINUTE_KEYS_FOR_TEST } from '../src/scheduled.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const P = 'p@example.com';
const ABU_DAY = '2026-12-04';      // 25 Hatour: Abu Sefein's martyrdom (abusefeinmartyrdom), in the registry's seed
const FEAST_DAY = '2026-12-01';    // 22 Hatour: Cosmas and Damian

const realNow = Date.now.bind(Date);
const at = (day, hm = '11:00') => { const t = wallMs(day + 'T' + hm); Date.now = () => t; return t; };
test.afterEach(() => { Date.now = realNow; });

const pem = async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign']);
  return '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
};
const feast = (date, name, person, kind) => ({ date, name, word: `في مثل هذا اليوم، الموافق ٢٢ هاتور، تحتفل الكنيسة بتذكار ${name}.\n\nكلمة اليوم بتقول حاجة حلوة. وجملة تانية.`, url: 'https://st-takla.org/a.html', person, kind, img: '/media/2026/img-2bb459b0.webp' });

async function world() {
  forgetAccessToken();
  forgetOccasions();
  const ACCOUNT = JSON.stringify({ project_id: 'athanasios-test', client_email: 'push@athanasios-test.iam.gserviceaccount.com', private_key: await pem() });
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', FCM_SERVICE_ACCOUNT: ACCOUNT, ...KEYS } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0)`).run();
  const admin = async (method, path, body) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: P, sub: 's-' + P })) }, fetch: g.fetch });
  const setting = (key, value) => h.db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
  assert.equal((await admin('POST', 'bread/settings', { saints: true, module: true, occasions: true })).status, 200);
  const rv = await admin('GET', 'bread/saints/review');
  assert.equal((await admin('POST', 'bread/saints/publish', { expect: rv.body.expect })).status, 200);
  const r = await admin('POST', 'bread/feasts', { month: '2026-12', feasts: [feast(FEAST_DAY, 'القديسان قزمان ودميان', 'cosmasdamian', 'استشهادهم'), feast(ABU_DAY, 'الشهيد العظيم أبي سيفين', 'mercurius', 'استشهاده')] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await setting('PUSH_SENDER', 'worker');
  const device = async (n, { slot = null } = {}) => {
    const token = ('tok_note_' + n + '_').padEnd(150, 'x');
    const id = await pushHash(token);
    await h.db.prepare("INSERT INTO push_devices (id, token, audience, topics, created_ms, last_ms) VALUES (?, ?, 'public', '[]', 1, 1)").bind(id, token).run();
    if (slot !== null) await h.db.prepare('INSERT INTO bread_slots (device_id, minute, seed, created_ms) VALUES (?, ?, ?, 1)').bind(id, slot, 'dev-note0' + n).run();
    return { id, token };
  };
  const program = (from, to) => h.db.prepare("INSERT INTO bread_programs (id, name, days, status, starts_on, ends_on, created_by, created_ms) VALUES ('brd-00000000aa', 'تجربة', 30, 'scheduled', ?, ?, 'p', 1)").bind(from, to).run();
  return { h, env: h.env, admin, setting, device, program };
}

const S = (over = {}) => noteSettings({ BREAD_NOTIFY: '1', BREAD_MODULE: '1', BREAD_OCCASIONS: '1', BREAD_PUSH: '1', PUSH_SENDER: 'worker', bread_default_time: '08:00', bread_note_occ_time: '09:00', bread_note_gap: '30', ...over });
const OCC = [{ id: 'abusefeinmartyrdom', coptic: '3-25', headline: 'النهارده عيد استشهاد شفيع كنيستنا', who: 'الشهيد العظيم أبي سيفين', lead: 'في مثل هذا اليوم، الموافق ٢٥ هاتور، تحتفل كنيستنا بعيد استشهاد شفيعها. وكلام تاني.', pictures: [{ img: '/media/2026/img-f6438158.webp' }], hides: [['mercurius', 'استشهاده', 'الشهيد العظيم أبي سيفين']] },
  { id: 'second', gregorian: '12-04', headline: 'مناسبة تانية', who: '', lead: '' }];
const FEASTS = [feast(FEAST_DAY, 'القديسان قزمان ودميان', 'cosmasdamian', 'استشهادهم'), feast(ABU_DAY, 'الشهيد العظيم أبي سيفين', 'mercurius', 'استشهاده')];

test('buildDay: one occasion a day, «نحب نفكّرك» only without a verse and never for a day an occasion covers, the rules, the gap', () => {
  const rules = new Map();
  // Abu Sefein's day, a verse day: the occasion 09:00 (the bread default 08:00 is 60 minutes away), no «نحب نفكّرك»
  let d = buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S() });
  assert.deepEqual(d.map(n => [n.id, n.minute, n.status, n.more]), [['note:occ:2026-12-04', 540, 'due', 1]]);
  assert.match(d[0].body, /ومعاها مناسبة تانية النهارده$/, 'two the same day: one notification that says so');
  assert.equal(d[0].url, '/daily-bread/?s=church&o=abusefeinmartyrdom&y=2026&from=push');
  assert.equal(d[0].breadDay, 1);
  // the same day without a verse: still no «نحب نفكّرك» (the occasion stands for Abu Sefein)
  d = buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: false, s: S() });
  assert.deepEqual(d.map(n => n.kind), ['occ']);
  // Cosmas and Damian, no verse: «نحب نفكّرك» at the bread default; with a verse: nothing
  d = buildDay(FEAST_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: false, s: S() });
  assert.deepEqual(d.map(n => [n.id, n.minute, n.title]), [['note:feast:2026-12-01', 480, 'نحب نفكّرك 🤍']]);
  assert.match(d[0].body, /^النهارده تذكار القديسان قزمان ودميان \(استشهادهم\)\. كلمة اليوم بتقول حاجة حلوة\.$/, 'the name once, then the word\'s meaning');
  assert.deepEqual(buildDay(FEAST_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S() }), []);
  assert.deepEqual(buildDay(FEAST_DAY, { occasions: OCC, feasts: null, rules, verseDay: false, s: S() }), [], 'the month not published: nothing');
  // its own time, stopped this year / always, the kind off, the section off
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules: new Map([['abusefeinmartyrdom', { time: '19:30' }]]), verseDay: true, s: S() })[0].minute, 1170);
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules: new Map([['abusefeinmartyrdom', { off: '2026' }]]), verseDay: true, s: S() })[0].why, 'موقوف السنة دي');
  assert.equal(buildDay('2027-12-04', { occasions: OCC, feasts: null, rules: new Map([['abusefeinmartyrdom', { off: '2026' }]]), verseDay: true, s: S() })[0].status, 'due', 'next year by itself');
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules: new Map([['abusefeinmartyrdom', { off: 'always' }]]), verseDay: true, s: S() })[0].why, 'موقوف على طول');
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S({ bread_note_occ_on: '0' }) })[0].status, 'skipped');
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S({ BREAD_OCCASIONS: '0' }) })[0].status, 'skipped');
  // the gap: the bread default too close → the whole note after it; «خبزنا اليومي» not sent that day → no move
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S({ bread_default_time: '08:45' }) })[0].minute, 555);
  assert.equal(buildDay(ABU_DAY, { occasions: OCC, feasts: FEASTS, rules, verseDay: true, s: S({ bread_default_time: '08:45', BREAD_PUSH: '0' }) })[0].minute, 540);
  // a day with «نحب نفكّرك» and an occasion too close to it: the occasion after the gap
  const both = buildDay(FEAST_DAY, { occasions: [{ ...OCC[1], gregorian: '12-01' }], feasts: FEASTS, rules, verseDay: false, s: S({ bread_note_occ_time: '08:10' }) });
  assert.deepEqual(both.map(n => [n.kind, n.minute]), [['feast', 480], ['occ', 510]]);
});

test('waitMinute: a device whose own bread time is within the gap gets the note after it, never before', () => {
  assert.equal(waitMinute(540, [550], 30), 580, '09:10 bread → the occasion 09:40');
  assert.equal(waitMinute(540, [500], 30), 540, '08:20 is 40 minutes away: on time');
  assert.equal(waitMinute(540, [520, 560], 30), 590, 'two close times: after the last');
  assert.equal(waitMinute(540, [530, 575], 30), 605, 'a chain');
});

test('the words and the model: its own tag and group, the saint\'s small picture as the icon', () => {
  const o = occMessage(OCC[0], 0, ABU_DAY);
  assert.equal(o.title, 'النهارده عيد استشهاد شفيع كنيستنا');
  assert.equal(o.body, 'الشهيد العظيم أبي سيفين · تحتفل كنيستنا بعيد استشهاد شفيعها.');
  assert.equal(o.image, '/media/2026/img-f6438158.webp');
  const m = noteModel({ id: 'note:feast:2026-12-01', kind: 'feast', day: FEAST_DAY, ...feastMessage(FEASTS[0]) });
  assert.deepEqual([m.tag, m.group, m.icon, m.url], ['feast-20261201', 'feast', '/media/2026/img-2bb459b0-480.webp', '/daily-bread/?from=push']);
  assert.equal(noteModel({ id: 'note:occ:2026-12-04', kind: 'occ', day: ABU_DAY, ...o }).tag, 'occ-20261204');
});

test('notesTick: off by its switches; plans the day once; the gap per device; the waiting devices later; the opted out never', async () => {
  const w = await world();
  await w.program('2026-11-20', '2026-12-20');
  await w.setting('BREAD_PUSH', '1');   // «خبزنا اليومي» goes today: the gap is kept
  const a = await w.device(1, { slot: 550 });    // chose 09:10 for «خبزنا اليومي»
  const b = await w.device(2);                    // the default (08:00)
  const c = await w.device(3);
  await w.h.db.prepare("INSERT INTO bread_note_optout (device_id, kind, created_ms) VALUES (?, 'occ', 1)").bind(c.id).run();
  const t9 = at(ABU_DAY, '09:00');
  assert.equal(await notesTick(w.env, t9), null, 'BREAD_NOTIFY off');
  await w.setting('BREAD_NOTIFY', '1');
  const first = await notesTick(w.env, t9);
  assert.equal(first.planned, ABU_DAY);
  assert.deepEqual(first.sent, [{ note: 'note:occ:2026-12-04', devices: 1, waits: 1 }], 'b now; a waits; c turned it off');
  const send = await w.h.db.prepare("SELECT * FROM push_sends WHERE ref = 'note:occ:2026-12-04'").first();
  assert.equal(send.targets, 1);
  assert.equal(JSON.parse(send.message).group, 'occ');
  assert.equal(await w.h.db.prepare('SELECT minute FROM bread_note_waits WHERE device_id = ?').bind(a.id).first('minute'), 580);
  assert.equal(await notesTick(w.env, t9 + 60000), null, 'nothing more at 09:01');
  const later = await notesTick(w.env, at(ABU_DAY, '09:40'));
  assert.deepEqual(later.sent, [{ note: 'note:occ:2026-12-04', devices: 1, after: true }]);
  assert.equal(await w.h.db.prepare("SELECT COUNT(*) AS n FROM push_sends WHERE ref = 'note:occ:2026-12-04'").first('n'), 2);
  assert.equal(await notesTick(w.env, at(ABU_DAY, '09:41')), null, 'each device once');
  const row = await w.h.db.prepare("SELECT status, targets, waits FROM bread_notes WHERE id = 'note:occ:2026-12-04'").first();
  assert.deepEqual({ ...row }, { status: 'sent', targets: 1, waits: 1 });
  // the bell: the note sent today
  const bell = await w.h.call('/v1/bread/notes/recent');
  assert.equal(bell.status, 200);
  assert.deepEqual(bell.body.notes.map(n => [n.kind, n.title]), [['occ', 'النهارده عيد استشهاد شفيع كنيستنا']]);
});

test('notesTick: «نحب نفكّرك» on a day with no verse; switched on late in the day it waits for tomorrow', async () => {
  const w = await world();
  await w.device(1);
  await w.setting('BREAD_NOTIFY', '1');
  const r = await notesTick(w.env, at(FEAST_DAY, '08:00'));
  assert.deepEqual(r.sent, [{ note: 'note:feast:2026-12-01', devices: 1, waits: 0 }]);
  const m = JSON.parse(await w.h.db.prepare("SELECT message FROM push_sends WHERE ref = 'note:feast:2026-12-01'").first('message'));
  assert.equal(m.title, 'نحب نفكّرك 🤍');
  assert.equal(m.icon, '/media/2026/img-2bb459b0-480.webp');
  // another world: the switch turned on at 22:00, the 08:00 note is not sent at night
  const w2 = await world();
  await w2.device(1);
  await w2.setting('BREAD_NOTIFY', '1');
  const late = await notesTick(w2.env, at(FEAST_DAY, '22:00'));
  assert.deepEqual(late.sent, []);
  assert.equal(await w2.h.db.prepare("SELECT status FROM bread_notes WHERE id = 'note:feast:2026-12-01'").first('status'), 'skipped');
});

test('a device\'s two switches; the routes answer `disabled` while BREAD_NOTIFY is off', async () => {
  const w = await world();
  const d = await w.device(1);
  assert.equal((await w.h.call('/v1/bread/notes/optout', { method: 'POST', body: { token: d.token } })).body.code, 'disabled');
  assert.deepEqual((({ on, notes }) => ({ on, notes }))((await w.h.call('/v1/bread/notes/recent')).body), { on: false, notes: [] }, 'the bell route: 200, empty (no console error on the home page)');
  await w.setting('BREAD_NOTIFY', '1');
  const call = body => w.h.call('/v1/bread/notes/optout', { method: 'POST', body: { token: d.token, ...body } });
  assert.deepEqual((await call({})).body.occ, true, 'on by default');
  const off = await call({ kind: 'occ', on: false });
  assert.deepEqual([off.body.occ, off.body.feast], [false, true]);
  assert.equal((await call({ kind: 'occ', on: true })).body.occ, true);
  assert.equal((await call({ kind: 'bread', on: false })).status, 400);
});

test('admin «الإشعارات»: the list from the published files, the rules saved at once (a re-plan), the settings', async () => {
  const w = await world();
  at('2026-12-01', '10:00');
  const g = await w.admin('GET', 'bread/notify');
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.settings.occTime, '09:00', 'the owner\'s default (2026-12-01)');
  const abu = g.body.upcoming.find(n => n.id === 'note:occ:2026-12-04');
  assert.deepEqual([abu.time, abu.state], ['09:00', 'due']);
  assert.ok(g.body.upcoming.some(n => n.id === 'note:feast:2026-12-01'), 'no program: «نحب نفكّرك» on its days');
  assert.ok(g.body.missingMonths.includes('2027-01'), 'January\'s feasts not published');
  const stop = await w.admin('POST', 'bread/notify/rule', { occasion: 'abusefeinmartyrdom', off: 'year' });
  assert.equal(stop.status, 200, JSON.stringify(stop.body));
  assert.equal(stop.body.off, '2026');
  assert.equal((await w.admin('GET', 'bread/notify')).body.upcoming.find(n => n.id === 'note:occ:2026-12-04').why, 'موقوف السنة دي');
  await w.admin('POST', 'bread/notify/rule', { occasion: 'abusefeinmartyrdom', off: null, time: '07:30' });
  assert.equal((await w.admin('GET', 'bread/notify')).body.upcoming.find(n => n.id === 'note:occ:2026-12-04').time, '07:30');
  assert.equal((await w.admin('POST', 'bread/notify/rule', { occasion: 'nope', off: 'always' })).status, 400);
  const save = await w.admin('POST', 'bread/notify', { gap: 45, feastTime: '07:00', on: true });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  assert.deepEqual([save.body.settings.gap, save.body.settings.feastTime, save.body.settings.on], [45, '07:00', true]);
  assert.equal((await w.admin('POST', 'bread/notify', { gap: 20 })).status, 400);
  assert.equal(await w.h.db.prepare("SELECT value FROM settings WHERE key = 'bread_note_planned'").first('value'), '', 'a change asks for a new plan');
  for (const k of ['GET /v1/admin/bread/notify', 'POST /v1/admin/bread/notify', 'POST /v1/admin/bread/notify/rule', 'POST /v1/admin/bread/notify/test']) assert.equal(ROUTE_PERMS[k], 'bread.content', k);
});

test('publicSend: the day\'s cap and the minute between sends count the bell\'s own sends only (P6 fix)', async () => {
  const w = await world();
  await w.device(1);
  const now = at('2026-12-01', '12:00');
  // ten automatic sends this morning: «خبزنا اليومي» at ten different minutes, one a minute ago
  for (let i = 0; i < 10; i++) {
    await w.h.db.prepare("INSERT INTO push_sends (id, send_key, audience, ref, status, started_ms, targets, parts, message, ttl) VALUES (?, ?, 'public', ?, 'sent', ?, 1, 1, '{}', 60)")
      .bind('ps-aaaa' + i, 'bread-k' + i, 'bread:brd-00000000aa:2026-12-01', now - 1000 * (i + 1)).run();
  }
  const r = await publicSend(w.env, { notifId: 'n-bell-1', sendKey: 'bell-n-bell-1', message: { title: 'اجتماع النهارده' }, ttl: 3600, now, doFetch: async () => Response.json({}) });
  assert.ok(r.id, 'not refused: the automatic sends are not the bell\'s');
  // ten of the bell's own still close the day
  for (let i = 0; i < 9; i++) {
    await w.h.db.prepare("INSERT INTO push_sends (id, send_key, audience, ref, status, started_ms, targets, parts, message, ttl) VALUES (?, ?, 'public', ?, 'sent', ?, 1, 1, '{}', 60)")
      .bind('ps-bbbb' + i, 'bell-k' + i, 'n-old-' + i, now - 3600000).run();
  }
  await assert.rejects(publicSend(w.env, { notifId: 'n-bell-2', sendKey: 'bell-n-bell-2', message: { title: 'تاني' }, ttl: 3600, now: now + 120000, doFetch: async () => Response.json({}) }), e => e.code === 'rate');
});

test('the minute\'s switches carry BREAD_NOTIFY and the plan\'s day (off = no D1 call more)', () => {
  assert.ok(MINUTE_KEYS_FOR_TEST.includes('BREAD_NOTIFY'));
  assert.ok(MINUTE_KEYS_FOR_TEST.includes('bread_note_planned'));
});
