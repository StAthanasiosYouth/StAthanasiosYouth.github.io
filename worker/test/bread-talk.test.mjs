/*
 * «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا» (docs/daily-bread/saints/P5b-PLAN.md, rev. 2): the switches, the cards
 * shown (today's + the ones that stay), one reaction a person (like Facebook, five kinds), the comments (accounts,
 * the shown name, no links / phones, three a card), the photo route, the admin («التعليقات»: delete, clear, lock,
 * stay and the note), the settings, the housekeeping. Real SQLite, real migrations, the real Worker routes; the
 * clock is moved to the occasion's day (Date.now).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { forgetAccessToken } from '../src/push/fcm.js';
import { forgetOccasions, cleanText, shownName, talkSweep, cardsAround, KINDS } from '../src/bread/talk.js';
import { PRESETS, ROUTE_PERMS } from '../src/lib/perms.js';

const KEYS = { PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' };
const P = 'p@example.com';
const ABU = 'occ:abusefeinmartyrdom:2026';   // 25 Hatour = 4 December 2026

/* the clock: a Cairo day at 11:00 (Date.now only) */
const realNow = Date.now.bind(Date);
const at = day => { const t = Date.parse(day + 'T09:00:00Z'); Date.now = () => t + (realNow() % 1000); };
test.afterEach(() => { Date.now = realNow; });

async function world({ talk = true } = {}) {
  forgetAccessToken();
  forgetOccasions();
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ...KEYS } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0)`).run();
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  const admin = async (method, path, body, email = P) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email, sub: 's-' + email })) }, fetch: g.fetch });
  assert.equal((await admin('POST', 'bread/settings', { saints: true, module: true, occasions: true, talk })).status, 200);
  const rv = await admin('GET', 'bread/saints/review');
  assert.equal((await admin('POST', 'bread/saints/publish', { expect: rv.body.expect })).status, 200);
  let serial = 0;
  async function member({ guest = false, name = 'مارك سامي فوزي' } = {}) {
    serial++;
    const email = `talk${serial}@staging.invalid`;
    const s = await h.call('/v1/account/register/start', { method: 'POST', body: { email, phone: '0125' + String(1000000 + serial), name, birthDate: '2004-03-12' }, headers: { 'cf-connecting-ip': '10.2.0.' + serial } });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    const d = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: s.body.pendingId, code: s.body.testCode } });
    await h.db.prepare('UPDATE participants SET onboarded_at = 1' + (guest ? ", eligibility_override = 'guest'" : '') + ' WHERE email = ?').bind(email).run();
    const si = await h.call('/v1/account/signin', { method: 'POST', body: { email, password: d.body.password }, headers: { 'cf-connecting-ip': '10.2.1.' + serial } });
    assert.equal(si.status, 200, JSON.stringify(si.body));
    return { email, token: si.body.session.token, id: si.body.account.id };
  }
  let ip = 0;
  const pub = (method, path, body, token = null) => h.call('/v1/bread/talk/' + path, { method, body, headers: { 'cf-connecting-ip': '10.9.' + Math.floor(++ip / 200) + '.' + (ip % 200), ...(token ? { authorization: 'Bearer ' + token } : {}) } });
  return { h, admin, member, pub };
}
const seed = n => 'device-seed-' + n;

test('the pure rules: the shown name, the text, the five kinds, the cards around a day', () => {
  assert.equal(shownName('مارك سامي فوزي'), 'مارك سامي', 'owner 2026-12-01: the first name and the father\'s name');
  assert.equal(shownName('  مينا  '), 'مينا');
  assert.deepEqual(KINDS, ['like', 'love', 'care', 'pray', 'sad'], 'no angry, no haha, no wow');
  assert.equal(cleanText('  كل سنة\r\n\r\n\r\n\r\nوانتو طيبين ‏ '), 'كل سنة\n\nوانتو طيبين');
  for (const t of ['شوفوا www.example.com', 'http://x.y', 'example.com كلمني', 'صفحتي bit.ly/abc']) assert.throws(() => cleanText(t), e => e.extra.reason === 'link', t);
  for (const t of ['كلمني 01012345678', 'رقمي ٠١٠١٢٣٤٥٦٧٨', '010 1234 5678']) assert.throws(() => cleanText(t), e => e.extra.reason === 'phone', t);
  assert.equal(cleanText('اتولد سنة ٢٠٠٤ وعنده ٢٠ سنة'), 'اتولد سنة ٢٠٠٤ وعنده ٢٠ سنة', 'short numbers are fine');
  assert.throws(() => cleanText('ا'.repeat(301)));
  assert.throws(() => cleanText('   '));
  const occ = [{ id: 'a', gregorian: '06-09' }, { id: 'b', gregorian: '06-14' }, { id: 'c', gregorian: '06-14' }];
  assert.deepEqual(cardsAround(occ, '2027-06-15').map(c => c.key), ['occ:a:2027', 'occ:b:2027'], 'one card a day, the first leads');
});

test('the switches: BREAD_TALK off → every route disabled; the migration leaves it off', async () => {
  const w = await world({ talk: false });
  at('2026-12-04');
  assert.equal(await w.h.db.prepare("SELECT value FROM settings WHERE key = 'bread_talk_stay'").first('value'), '1');
  for (const [m, p, b] of [['GET', 'feed'], ['POST', 'react', { key: ABU, seed: seed(1), kind: 'like' }], ['GET', encodeURIComponent(ABU) + '/comments'], ['POST', 'mine', { seed: seed(1) }]]) {
    const r = await w.pub(m, p, b);
    assert.equal(r.body.code, 'disabled', p);
  }
  await w.admin('POST', 'bread/settings', { talk: true, occasions: false });
  assert.equal((await w.pub('GET', 'feed')).body.code, 'disabled', 'BREAD_OCCASIONS off closes it too');
});

test('the cards: the day itself, 24 hours after it (the default) with past, gone the day after; never before', async () => {
  const w = await world();
  at('2026-12-03');
  assert.deepEqual((await w.pub('GET', 'feed')).body.cards, []);
  assert.equal((await w.pub('POST', 'react', { key: ABU, seed: seed(1), kind: 'like' })).body.code, 'closed', 'before its day');
  at('2026-12-04');
  const f = await w.pub('GET', 'feed');
  assert.equal(f.status, 200);
  assert.match(f.headers.get('cache-control'), /public, max-age=15/);
  assert.deepEqual(f.body.cards.map(c => [c.key, c.past, c.until]), [[ABU, false, '2026-12-05']]);
  at('2026-12-05');
  assert.deepEqual((await w.pub('GET', 'feed')).body.cards.map(c => [c.key, c.past]), [[ABU, true]]);
  assert.equal((await w.pub('POST', 'react', { key: ABU, seed: seed(1), kind: 'love' })).status, 200, 'still open the day after');
  at('2026-12-06');
  assert.deepEqual((await w.pub('GET', 'feed')).body.cards, []);
  assert.equal((await w.pub('POST', 'react', { key: ABU, seed: seed(1), kind: 'like' })).body.code, 'closed');
  assert.equal((await w.pub('POST', 'react', { key: 'occ:notanoccasion:2026', seed: seed(1), kind: 'like' })).body.code, 'closed');
  assert.equal((await w.pub('POST', 'react', { key: 'occ:abusefeinmartyrdom:2025', seed: seed(1), kind: 'like' })).body.code, 'closed', 'another year');
});

test('reactions: one per device or account, like Facebook — change, take back; the five kinds only', async () => {
  const w = await world();
  at('2026-12-04');
  const r = (s, kind, token) => w.pub('POST', 'react', { key: ABU, seed: s, kind }, token);
  assert.deepEqual((await r(seed(1), 'like')).body.counts, { like: 1, love: 0, care: 0, pray: 0, sad: 0 });
  assert.deepEqual((await r(seed(1), 'like')).body.counts.like, 1, 'the same again: still one');
  const ch = await r(seed(1), 'love');
  assert.deepEqual([ch.body.counts.like, ch.body.counts.love, ch.body.mine], [0, 1, 'love']);
  await r(seed(2), 'pray');
  assert.deepEqual((await r(seed(1), null)).body.counts, { like: 0, love: 0, care: 0, pray: 1, sad: 0 }, 'taken back');
  for (const k of ['angry', 'haha', 'wow', '', 7]) assert.equal((await r(seed(3), k)).status, 400, String(k));
  assert.equal((await w.pub('POST', 'react', { key: ABU, seed: 'x', kind: 'like' })).status, 400, 'a bad seed');
  // an account counts once on any device
  const m = await w.member();
  await r(seed(10), 'care', m.token);
  const two = await r(seed(11), 'care', m.token);
  assert.equal(two.body.counts.care, 1);
  // mine
  const mine = await w.pub('POST', 'mine', { seed: seed(12) }, m.token);
  assert.deepEqual(mine.body.mine[ABU], { kind: 'care', comments: [] });
  assert.deepEqual((await w.pub('POST', 'mine', { seed: seed(2) })).body.mine[ABU].kind, 'pray');
  const feed = await w.pub('GET', 'feed');
  assert.deepEqual(feed.body.cards[0].counts, { like: 0, love: 0, care: 1, pray: 1, sad: 0 });
  // the reserve: reactions for accounts only
  await w.admin('POST', 'bread/settings', { talkAccountsOnly: true });
  assert.equal((await r(seed(20), 'like')).body.code, 'session');
  assert.equal((await r(seed(20), 'like', m.token)).status, 200);
  assert.equal(await w.h.db.prepare('SELECT COUNT(*) AS n FROM bread_talk_reactions WHERE actor LIKE ?').bind('%device-seed%').first('n'), 0, 'never the seed itself');
});

test('comments: accounts only (guest too, never blocked), the shown name, no links / phones, three a card, newest first', async () => {
  const w = await world();
  at('2026-12-04');
  const c = (text, token) => w.pub('POST', 'comment', { key: ABU, text }, token);
  assert.equal((await c('كل سنة وانتو طيبين')).body.code, 'session');
  const m = await w.member();
  const g = await w.member({ guest: true, name: 'جون ماهر عزيز' });
  const one = await c('كل سنة وكنيستنا طيبة 🙏', m.token);
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.equal(one.body.comment.name, 'مارك سامي');
  assert.equal(one.body.total, 1);
  assert.equal((await c('أنا ضيف وبعايد', g.token)).status, 200, 'a guest may write');
  assert.equal((await c('شوفوا www.example.com', m.token)).body.reason, 'link');
  assert.equal((await c('كلموني 01012345678', m.token)).body.reason, 'phone');
  await c('التاني', m.token);
  await c('التالت', m.token);
  const t0 = Date.now(); Date.now = () => t0 + 61000;   // past the 5-a-minute limit
  const fourth = await c('الرابع', m.token);
  assert.equal(fourth.body.reason, 'max');
  const list = await w.pub('GET', encodeURIComponent(ABU) + '/comments');
  assert.deepEqual(list.body.comments.map(x => x.text), ['التالت', 'التاني', 'أنا ضيف وبعايد', 'كل سنة وكنيستنا طيبة 🙏']);
  assert.equal(list.body.total, 4);
  for (const x of list.body.comments) assert.deepEqual(Object.keys(x).sort(), ['at', 'id', 'name', 'text'], 'no account id, no full name, no state');
  const feed = await w.pub('GET', 'feed');
  assert.deepEqual(feed.body.cards[0].latest.map(x => x.text), ['التالت', 'التاني']);
  assert.equal(feed.body.cards[0].comments, 4);
  assert.ok(!JSON.stringify(feed.body).includes(m.id), 'no account id in the feed');
  // blocked
  await w.h.db.prepare("UPDATE participants SET status = 'blocked' WHERE id = ?").bind(g.id).run();
  assert.ok([401, 403].includes((await c('تاني', g.token)).status));
  // delete: the author only
  const mine = await w.pub('POST', 'mine', { seed: seed(1) }, m.token);
  assert.equal(mine.body.mine[ABU].comments.length, 3);
  const other = await w.member({ name: 'بيتر مجدي رزق' });
  assert.equal((await w.pub('POST', 'comment/delete', { id: one.body.comment.id }, other.token)).status, 404);
  const del = await w.pub('POST', 'comment/delete', { id: one.body.comment.id }, m.token);
  assert.deepEqual([del.status, del.body.total], [200, 3]);
  assert.equal(await w.h.db.prepare('SELECT text FROM bread_talk_comments WHERE id = ?').bind(one.body.comment.id).first('text'), '', 'the words are gone, not hidden');
  // after its time: read only
  at('2026-12-06');
  assert.equal((await c('متأخر', other.token)).body.code, 'closed');
  const later = await w.pub('GET', encodeURIComponent(ABU) + '/comments');
  assert.deepEqual([later.body.open, later.body.comments.length], [false, 3], 'a shared link still reads them');
});

test('the photo: only for a comment still there, from the private bucket, cached a day', async () => {
  const w = await world();
  at('2026-12-04');
  const m = await w.member();
  await w.h.env.PROOFS.put('avatars/a1.webp', new Uint8Array([82, 73, 70, 70]), { httpMetadata: { contentType: 'image/webp' } });
  await w.h.db.prepare("UPDATE participants SET avatar_key = 'avatars/a1.webp', avatar_version = 3 WHERE id = ?").bind(m.id).run();
  const c = await w.pub('POST', 'comment', { key: ABU, text: 'بصورتي' }, m.token);
  assert.equal(c.body.comment.face, 3);
  const f = await w.pub('GET', 'face/' + c.body.comment.id);
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'image/webp');
  assert.match(f.headers.get('cache-control'), /public, max-age=86400/);
  assert.equal((await w.pub('GET', 'feed')).body.cards[0].latest[0].face, 3);
  await w.pub('POST', 'comment/delete', { id: c.body.comment.id }, m.token);
  assert.equal((await w.pub('GET', 'face/' + c.body.comment.id)).status, 404, 'gone with its comment');
  assert.equal((await w.pub('GET', 'face/tc-000000000000')).status, 404);
});

test('admin «التعليقات»: the list with full names (logged), delete with a reason, lock, clear once over; the permission', async () => {
  const w = await world();
  at('2026-12-04');
  const m = await w.member();
  const a = await w.pub('POST', 'comment', { key: ABU, text: 'كل سنة وانتو طيبين' }, m.token);
  const b = await w.pub('POST', 'comment', { key: ABU, text: 'ادخلوا على صفحتي' }, m.token);
  const list = await w.admin('GET', 'bread/talk');
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.equal(list.body.comments[0].name, 'مارك سامي فوزي', 'the admin sees the full name');
  assert.equal(list.body.comments[0].shown, 'مارك سامي');
  assert.equal(list.body.posts[0].key, ABU);
  assert.equal(list.body.ahead[0].key, ABU);
  assert.equal(await w.h.db.prepare("SELECT COUNT(*) AS n FROM activity WHERE action = 'bread.talk.view'").first('n'), 1);
  const d = await w.admin('POST', 'bread/talk/delete', { id: b.body.comment.id, why: 'spam' });
  assert.equal(d.status, 200);
  const row = await w.h.db.prepare('SELECT text, deleted_by, deleted_why FROM bread_talk_comments WHERE id = ?').bind(b.body.comment.id).first();
  assert.deepEqual(row, { text: '', deleted_by: P, deleted_why: 'spam' });
  assert.equal((await w.admin('GET', 'bread/talk?filter=deleted')).body.comments[0].deleted.why, 'spam');
  assert.equal((await w.pub('GET', 'feed')).body.cards[0].comments, 1);
  // lock
  assert.equal((await w.admin('POST', 'bread/talk/lock', { key: ABU, locked: true })).status, 200);
  assert.equal((await w.pub('POST', 'comment', { key: ABU, text: 'تاني' }, m.token)).body.code, 'closed');
  assert.equal((await w.pub('POST', 'react', { key: ABU, seed: seed(1), kind: 'like' })).status, 200, 'reactions stay open');
  await w.admin('POST', 'bread/talk/lock', { key: ABU, locked: false });
  // clear: refused while shown, then every comment at once; the counts stay
  assert.equal((await w.admin('POST', 'bread/talk/clear', { key: ABU })).body.code, 'closed');
  at('2026-12-06');
  const cl = await w.admin('POST', 'bread/talk/clear', { key: ABU });
  assert.deepEqual([cl.status, cl.body.cleared], [200, 1]);
  assert.equal(await w.h.db.prepare("SELECT COUNT(*) AS n FROM bread_talk_comments WHERE key = ? AND text != ''").bind(ABU).first('n'), 0);
  const post = await w.h.db.prepare('SELECT comments, r_like, cleared_ms FROM bread_talk_posts WHERE key = ?').bind(ABU).first();
  assert.deepEqual([post.comments, post.r_like, !!post.cleared_ms], [0, 1, true]);
  assert.ok(a.body.comment.id);
  // the permission: in «مسؤول خبزنا اليومي», every talk route mapped
  assert.equal(PRESETS.bread.grants['bread.comments'], 'all');
  for (const r of ['GET /v1/admin/bread/talk', 'POST /v1/admin/bread/talk/delete', 'POST /v1/admin/bread/talk/clear', 'POST /v1/admin/bread/talk/lock', 'POST /v1/admin/bread/talk/stay']) assert.equal(ROUTE_PERMS[r], 'bread.comments', r);
});

test('how long a card stays: one occasion\'s own (the calm note when it meets the next), the default from the settings', async () => {
  const w = await world();
  at('2027-06-01');
  const ah = (await w.admin('GET', 'bread/talk')).body.ahead;
  const ilarion = ah.find(x => x.occasion === 'ilarionordination');
  assert.ok(ilarion, JSON.stringify(ah.map(x => x.key)));
  assert.equal(ilarion.day, '2027-06-09');
  assert.deepEqual(ilarion.meets, [], 'one day after: nothing meets');
  const st = await w.admin('POST', 'bread/talk/stay', { key: ilarion.key, days: 7 });
  assert.equal(st.status, 200, JSON.stringify(st.body));
  assert.equal(st.body.until, '2027-06-16');
  assert.deepEqual(st.body.meets.map(x => [x.key, x.day]).slice(0, 1), [['occ:redseadiocese:2027', '2027-06-14']], 'the diocese\'s day is inside: two cards that day');
  assert.equal((await w.admin('POST', 'bread/talk/stay', { key: ilarion.key, days: 5 })).status, 400, 'only 0/1/3/7/14');
  at('2027-06-14');
  const feed = await w.pub('GET', 'feed');
  assert.deepEqual(feed.body.cards.map(c => [c.key, c.past]), [['occ:redseadiocese:2027', false], [ilarion.key, true]], 'the newest on top');
  // the default: 0 = its day only; the cards that follow the default move with it
  await w.admin('POST', 'bread/settings', { talkStay: 0 });
  at('2027-06-15');
  assert.deepEqual((await w.pub('GET', 'feed')).body.cards.map(c => c.key), [ilarion.key], 'the diocese\'s card now ends on its day; Ilarion keeps its own 7');
  assert.equal((await w.admin('POST', 'bread/settings', { talkStay: 2 })).status, 400);
});

test('the housekeeping: reactions go when the card stops showing (counts stay); comments\' words a year on', async () => {
  const w = await world();
  at('2026-12-04');
  const m = await w.member();
  await w.pub('POST', 'react', { key: ABU, seed: seed(1), kind: 'love' });
  await w.pub('POST', 'comment', { key: ABU, text: 'كل سنة وانتو طيبين' }, m.token);
  await talkSweep(w.h.env, Date.now());
  assert.equal(await w.h.db.prepare('SELECT COUNT(*) AS n FROM bread_talk_reactions').first('n'), 1, 'still shown: kept');
  at('2026-12-07');
  const r = await talkSweep(w.h.env, Date.now());
  assert.equal(r.reactions, 1);
  assert.equal(await w.h.db.prepare('SELECT r_love FROM bread_talk_posts WHERE key = ?').bind(ABU).first('r_love'), 1, 'the count stays');
  assert.equal(await w.h.db.prepare("SELECT COUNT(*) AS n FROM bread_talk_comments WHERE text != ''").first('n'), 1, 'a comment stays a year');
  at('2027-12-06');
  const y = await talkSweep(w.h.env, Date.now());
  assert.equal(y.comments, 1);
  assert.equal(await w.h.db.prepare('SELECT comments FROM bread_talk_posts WHERE key = ?').bind(ABU).first('comments'), 0);
});
