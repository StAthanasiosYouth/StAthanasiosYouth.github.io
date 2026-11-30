// «صوتك يهمنا» (docs/VOICE-MOVE-PLAN.md): migration 0041, the switch, the old app's rules, Turnstile, the
// replay, anonymity (no name / phone kept), the admin list with voice.private, status / note / delete, the
// notification types. Real SQLite, real migrations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { checkItem, egyptPhone, newRef } from '../src/voice/model.js';
import { forgetVoiceModule } from '../src/voice/public.js';
import { typeOf, messageOf } from '../src/notify/catalog.js';
import { PERMS, PRIMARY_DEFAULT } from '../src/lib/perms.js';

const P = 'p@example.com';
const A = 'a@example.com';
let serial = 0;
const key = () => 'voice-key-' + (++serial).toString().padStart(4, '0');

async function world({ on = true, env = {} } = {}) {
  forgetVoiceModule();
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ...env } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0), ('${A}', 'A', 'admin', 1, 0)`).run();
  if (on) await h.db.prepare("UPDATE settings SET value = '1' WHERE key = 'VOICE_MODULE'").run();
  const as = email => async (method, path, body) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 's-' + email })) }, fetch: g.fetch });
  const send = body => h.call('/v1/voice/submit', { method: 'POST', body: { requestKey: key(), ...body } });
  return { h, g, primary: as(P), admin: as(A), send };
}

test('the old app\'s rules: what each type needs, and what it drops', () => {
  assert.throws(() => checkItem({ type: 'nope' }), e => e.extra.field === 'type');
  assert.throws(() => checkItem({ type: 'suggestion', message: '  ' }), e => e.extra.field === 'message');
  // anonymous: a name and a phone sent anyway are dropped
  const anon = checkItem({ type: 'suggestion', message: 'فكرة', identity: 'anonymous', profile: { name: 'مينا', phone: '01012345678' } });
  assert.equal(anon.sender_name, null);
  assert.equal(anon.sender_phone, null);
  // named: the name is needed, the phone is optional but must be right
  assert.throws(() => checkItem({ type: 'positive', message: 'حلو', identity: 'named', profile: {} }), e => e.extra.field === 'profileName');
  assert.equal(checkItem({ type: 'positive', message: 'حلو', identity: 'named', profile: { name: 'مينا' } }).sender_phone, null);
  assert.throws(() => checkItem({ type: 'positive', message: 'حلو', identity: 'named', profile: { name: 'مينا', phone: '0123' } }), e => e.extra.field === 'profilePhone');
  // complaint / prayer: wanting contact needs name + phone
  assert.equal(checkItem({ type: 'complaint', message: 'x', wantsContact: 'no', profile: { name: 'م', phone: '01012345678' } }).sender_phone, null);
  assert.throws(() => checkItem({ type: 'prayer', message: 'x', wantsContact: 'yes', profile: { name: 'م' } }), e => e.extra.field === 'profilePhone');
  // contact: the method; a visit needs the address
  assert.throws(() => checkItem({ type: 'contact', profile: { name: 'م', phone: '01012345678' } }), e => e.extra.field === 'contactMethod');
  assert.throws(() => checkItem({ type: 'contact', contactMethod: 'visit', profile: { name: 'م', phone: '01012345678' } }), e => e.extra.field === 'contactAddress');
  assert.equal(checkItem({ type: 'contact', contactMethod: 'call', contactAddress: 'ignored', profile: { name: 'م', phone: '٠١٠١٢٣٤٥٦٧٨' } }).contact_address, null);
  // followup: the person, the consent; not-sure → the sender too
  assert.throws(() => checkItem({ type: 'followup', personConsent: 'yes' }), e => e.extra.field === 'personName');
  assert.throws(() => checkItem({ type: 'followup', personName: 'ف' }), e => e.extra.field === 'personConsent');
  assert.equal(checkItem({ type: 'followup', personName: 'ف', personConsent: 'yes', profile: { name: 'م' } }).sender_name, null);
  assert.throws(() => checkItem({ type: 'followup', personName: 'ف', personConsent: 'not-sure' }), e => e.extra.field === 'profileName');
  // participate: the area + name + phone
  assert.throws(() => checkItem({ type: 'participate', participationArea: 'x', profile: { name: 'م', phone: '01012345678' } }), e => e.extra.field === 'participationArea');
  assert.equal(checkItem({ type: 'participate', participationArea: 'music', profile: { name: 'م', phone: '+201112345678' } }).sender_phone, '01112345678');
});

test('Egyptian mobiles, the old Sheet\'s numbers without their 0, the reference', () => {
  assert.equal(egyptPhone('010 1234 5678'), '01012345678');
  assert.equal(egyptPhone('+20 115 123 4567'), '01151234567');
  assert.equal(egyptPhone('00201012345678'), '01012345678');
  assert.equal(egyptPhone('1010763581'), '01010763581');
  assert.equal(egyptPhone('۰۱۰۱۲۳۴۵۶۷۸'), '01012345678');
  assert.equal(egyptPhone('01312345678'), null);
  assert.equal(egyptPhone('0101234567'), null);
  assert.match(newRef(Date.UTC(2026, 9, 5, 13, 32, 49), 'abcdef12'), /^VOICE-20261005-163249-ABCDEF12$/);
});

test('the switch: off → state says so and a send is refused', async () => {
  const { h, send } = await world({ on: false });
  const s = await h.call('/v1/voice/state');
  assert.equal(s.status, 200);
  assert.equal(s.body.on, false);
  const r = await send({ type: 'suggestion', message: 'فكرة' });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'disabled');
});

test('a send: stored, replayed, anonymous keeps nothing, one activity row with the type only', async () => {
  const { h, send } = await world();
  const requestKey = key();
  const body = { requestKey, type: 'suggestion', message: 'نعمل يوم رياضي', identity: 'anonymous', profile: { name: 'مينا', phone: '01012345678' } };
  const a = await h.call('/v1/voice/submit', { method: 'POST', body });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.match(a.body.ref, /^VOICE-\d{8}-\d{6}-[0-9A-F]{8}$/);
  const b = await h.call('/v1/voice/submit', { method: 'POST', body });
  assert.equal(b.body.ref, a.body.ref);
  assert.equal(b.body.replay, true);
  const rows = (await h.db.prepare('SELECT * FROM voice_messages').all()).results;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sender_name, null);
  assert.equal(rows[0].sender_phone, null);
  const acts = (await h.db.prepare("SELECT * FROM activity WHERE action LIKE 'voice.%'").all()).results;
  assert.equal(acts.length, 1);
  assert.equal(acts[0].action, 'voice.new');
  assert.ok(!/مينا|0101|رياضي/.test(JSON.stringify(acts[0])), 'no text, name or phone in the activity row');
  // a private type
  const c = await send({ type: 'prayer', message: 'صلوا عشاني', wantsContact: 'no' });
  assert.equal(c.status, 200);
  assert.equal((await h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'voice.private'").first()).n, 1);
  // a bad one: the field and the old words
  const d = await send({ type: 'contact', contactMethod: 'visit', profile: { name: 'م', phone: '01012345678' } });
  assert.equal(d.status, 400);
  assert.equal(d.body.field, 'contactAddress');
});

test('Turnstile: production without a secret refuses; with one, a token is required', async () => {
  const { send } = await world({ env: { ENVIRONMENT: 'production', SITE_URL: 'https://example.org' } });
  const r = await send({ type: 'positive', message: 'شكرا', identity: 'anonymous' });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'disabled');
  const w = await world({ env: { TURNSTILE_SECRET: 's', TURNSTILE_SITEKEY: '1x00000000000000000000AA' } });
  const s = await w.h.call('/v1/voice/state');
  assert.equal(s.body.turnstile, '1x00000000000000000000AA');
  const n = await w.send({ type: 'positive', message: 'شكرا', identity: 'anonymous' });
  assert.equal(n.status, 403);
  assert.equal(n.body.code, 'turnstile');
});

test('the admin: list + counts, voice.private hides complaint and prayer, status / note / delete', async () => {
  const { h, primary, admin, send } = await world();
  await send({ type: 'suggestion', message: 'فكرة', identity: 'named', profile: { name: 'مينا', phone: '01012345678' } });
  await send({ type: 'complaint', message: 'حاجة', wantsContact: 'no' });
  await send({ type: 'followup', personName: 'فادي', personPhone: '01112345678', personConsent: 'yes' });

  const all = await primary('GET', 'voice/messages');
  assert.equal(all.status, 200, JSON.stringify(all.body));
  assert.equal(all.body.messages.length, 3);
  assert.equal(all.body.private, true);
  assert.equal(all.body.counts.status.new, 3);
  const named = all.body.messages.find(m => m.type === 'suggestion');
  assert.equal(named.name, 'مينا');
  assert.equal(named.phone, '01012345678');

  // an admin without voice.private (a Primary default): not in the list, not reachable
  const some = await admin('GET', 'voice/messages');
  assert.equal(some.status, 200);
  assert.deepEqual(some.body.messages.map(m => m.type).sort(), ['followup', 'suggestion']);
  assert.equal(some.body.private, false);
  const complaint = all.body.messages.find(m => m.type === 'complaint');
  assert.equal((await admin('POST', 'voice/messages/' + complaint.id, { status: 'done' })).status, 403);
  assert.equal((await admin('GET', 'voice/messages?type=complaint')).status, 400);

  const done = await admin('POST', 'voice/messages/' + named.id, { status: 'done', note: 'كلمناه' });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.message.status, 'done');
  assert.equal(done.body.message.note, 'كلمناه');
  assert.equal(done.body.message.handledBy, A);
  const arch = await admin('POST', 'voice/messages/' + named.id, { status: 'archived' });
  assert.equal(arch.body.message.status, 'archived');
  assert.equal((await primary('GET', 'voice/messages')).body.messages.length, 2, 'archived ones leave the default view');
  assert.equal((await primary('GET', 'voice/messages?status=archived')).body.messages.length, 1);

  const del = await primary('POST', 'voice/messages/' + complaint.id + '/delete', {});
  assert.equal(del.status, 200);
  assert.equal((await h.db.prepare('SELECT COUNT(*) AS n FROM voice_messages').first()).n, 2);
});

test('the switch from the admin (staging: any admin), and the state follows', async () => {
  const { h, admin } = await world({ on: false });
  const r = await admin('POST', 'voice/settings', { module: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await admin('GET', 'voice/settings')).body.module, true);
  assert.equal((await h.call('/v1/voice/state')).body.on, true);
});

test('the notification types: who gets them, the message, the link', () => {
  assert.ok(PERMS.includes('voice.view') && PERMS.includes('voice.manage') && PERMS.includes('voice.private'));
  assert.ok(PRIMARY_DEFAULT.includes('voice.private'));
  const row = (action, i) => ({ id: 'act-' + i, at: i, action, actor: 'visitor', entity_type: 'voice', entity_id: 'voice', entity_title: 'رأي أو اقتراح', ref: 'vm-0123456789abcdef' });
  const t = typeOf(row('voice.new', 1));
  assert.equal(t.perm, 'voice.view');
  assert.equal(t.level, 'important');
  assert.equal(typeOf(row('voice.private', 1)).perm, 'voice.private');
  const one = messageOf(t, [row('voice.new', 1)]);
  assert.equal(one.title, 'رسالة جديدة في صوتك يهمنا');
  assert.equal(one.url, '/admin/#open/voice/vm-0123456789abcdef');
  const many = messageOf(t, [row('voice.new', 1), row('voice.new', 2)]);
  assert.equal(many.url, '/admin/#open/voice');
  assert.match(many.title, /رسايل جديدة/);
});

test('the old Sheet import: types, Cairo time, phones without their 0, the area line, idempotent', async () => {
  const { importSql, cairoMs } = await import('../scripts/voice-import-sheet.mjs');
  const { h } = await world();
  const rows = [
    ['VOICE-20261005-163249-AAAA0001', '05/10/2026 04:32 PM', 'رأي أو اقتراح', 'فكرة تجربة', 'اسم تجربة', '1012345678', '', '', '', '', '', '', '', '', '', 'جديد'],
    ['VOICE-20261005-171219-AAAA0002', '05/10/2026 05:12 PM', 'حابب أشارك أو أساعد', 'مجال المشاركة: ميديا وتصوير\nبعرف أصوّر', 'اسم تاني', '1112345678', 'أيوه', '', '', '', '', '', '', '', '', 'جديد'],
    ['VOICE-20261206-004707-AAAA0003', '06/12/2026 12:47 AM', 'صلاة أو مشورة', 'طلب تجربة', '', '', 'لأ', '', '', '', '', '', '', '', '', 'جديد']
  ];
  assert.equal(new Date(cairoMs('05/10/2026 04:32 PM')).toISOString(), '2026-10-05T13:32:00.000Z', 'October: UTC+3');
  assert.equal(new Date(cairoMs('06/12/2026 12:47 AM')).toISOString(), '2026-12-05T22:47:00.000Z', 'December: UTC+2');
  const sql = importSql(rows);
  h.db.raw.exec(sql);
  h.db.raw.exec(sql);
  const got = h.db.raw.prepare('SELECT * FROM voice_messages ORDER BY created_ms').all();
  assert.equal(got.length, 3);
  assert.deepEqual(got.map(r => r.type), ['suggestion', 'participate', 'prayer']);
  assert.equal(got[0].identity, 'named');
  assert.equal(got[0].sender_phone, '01012345678');
  assert.equal(got[1].participation_area, 'media');
  assert.equal(got[1].message, 'بعرف أصوّر');
  assert.equal(got[2].sender_name, null);
  assert.ok(got.every(r => r.source === 'sheet' && r.status === 'new' && /^vm-[0-9a-f]{16}$/.test(r.id)));
  assert.equal(h.db.raw.prepare("SELECT COUNT(*) AS n FROM activity WHERE action LIKE 'voice.%'").get().n, 0, 'no notification for old messages');
});
