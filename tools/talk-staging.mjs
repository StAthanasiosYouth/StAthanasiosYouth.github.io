// «خبزنا اليومي» P5b on STAGING (docs/daily-bread/saints/P5b-PLAN.md §10 step 4): the reactions and comments routes
// against the Staging Worker and D1 (migration 0042 applied), with BREAD_MODULE / BREAD_OCCASIONS / BREAD_TALK on in
// Staging only for the run. Today may have no occasion: the latest card of the last 14 days is made to stay until
// today (a Staging-only row, removed at the end), then everything goes through the real routes:
//   off → disabled · the feed (the card, past) · one reaction a device (like → love → none) · a member comments (the
//   shown name; a link refused) · the comments list · no photo → 404 · the admin list (full name) · delete with a
//   reason · lock / unlock · clear refused while shown · the stay route on a card ahead · the timings.
// Touches nothing else: never NOTIFY_*, PUSH_*, PERMS_ENFORCE, BREAD_PUSH; no push of any kind (P5b sends none).
// The production Worker is never asked. Run from the repo root:
//   STAGING_KEYS_DIR=<folder with .staging-test-key.pem> node tools/talk-staging.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/gs.mjs';

const { cardsBetween } = await import(pathToFileURL(join(ROOT, 'worker/src/bread/talk.js')).href);
const { cairoDay, dayAdd } = await import(pathToFileURL(join(ROOT, 'worker/src/bread/model.js')).href);
const BASE = 'https://athanasios-api-staging.menazak-lab.workers.dev';
const ORIGIN = 'https://stathanasiosyouth.github.io';
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const CLIENT_ID = '246924773718-38p45gji0ouvi7an4jdjsip3obmk6ve4.apps.googleusercontent.com';
const KEYS = process.env.STAGING_KEYS_DIR || join(ROOT, 'worker');
const PEM = readFileSync(join(KEYS, '.staging-test-key.pem'), 'utf8');
const RUN = Date.now().toString(36);
const stamp = String(Date.now()).slice(-6);
const SWITCHES = "('BREAD_MODULE', 'BREAD_OCCASIONS', 'BREAD_TALK', 'bread_talk_stay', 'bread_talk_accounts_only')";
let failed = 0;
const times = {};
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(detail).slice(0, 400)));
  if (!ok) failed++;
}
function sql(command) {
  const r = spawnSync('npx', ['wrangler', 'd1', 'execute', 'athanasios-staging', '--remote', '--env', 'staging', '--json', '--command', `"${command}"`], { shell: true, encoding: 'utf8', cwd: join(ROOT, 'worker') });
  if (r.status !== 0) throw new Error('d1: ' + String(r.stderr).slice(0, 300));
  return JSON.parse(r.stdout)[0].results;
}
function google(email, sub) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'RS256', kid: 'staging-test', typ: 'JWT' }) + '.' + enc({ iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, email, email_verified: true, name: 'check', iat: now, exp: now + 3600 });
  return head + '.' + createSign('RSA-SHA256').update(head).sign(PEM).toString('base64url');
}
async function call(method, path, body, token, label) {
  const t0 = Date.now();
  const res = await fetch(BASE + path, { method, headers: { origin: ORIGIN, ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const ms = Date.now() - t0;
  if (label) (times[label] ||= []).push(ms);
  return { status: res.status, ms, headers: res.headers, body: await res.json().catch(() => null) };
}
const P = google('loadtest@staging.invalid', 'loadtest-1');
const admin = (method, path, body, label) => call(method, '/v1/admin/' + path, body, P, label);
async function member() {
  const f = { email: `talk-${RUN}@staging.invalid`, phone: '012' + stamp + '77', name: 'مارك سامي فوزي', birthDate: '2004-05-09', turnstile: TOKEN };
  const s = await call('POST', '/v1/account/register/start', f);
  const d = await call('POST', '/v1/account/register/verify', { pendingId: s.body && s.body.pendingId, code: s.body && s.body.testCode });
  const si = await call('POST', '/v1/account/signin', { email: f.email, password: d.body && d.body.password, turnstile: TOKEN });
  if (!si.body || !si.body.session) throw new Error('member sign-in: ' + JSON.stringify([s.body, d.body && d.body.code, si.body]).slice(0, 300));
  await call('POST', '/v1/account/onboarded', {}, si.body.session.token);
  return { token: si.body.session.token, id: si.body.account.id, email: f.email };
}

// ---------- guards ----------
const guard = Object.fromEntries(sql("SELECT key, value FROM settings WHERE key IN ('NOTIFY_ROUTER', 'PUSH_SENDER', 'BREAD_PUSH')").map(r => [r.key, r.value]));
if (guard.NOTIFY_ROUTER === '1' || guard.PUSH_SENDER === 'worker' || (guard.BREAD_PUSH || '0') !== '0') {
  console.error('refusing: staging could send a real push now', JSON.stringify(guard));
  process.exit(2);
}
const before = sql(`SELECT key, value, updated_at, updated_by FROM settings WHERE key IN ${SWITCHES}`);
console.log('Staging switches before:', before.map(r => r.key + '=' + r.value).join(' '));
const tables = sql("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'bread_talk_%'").map(r => r.name).sort();
check('0042 applied: the three tables, BREAD_TALK = 0', JSON.stringify(tables) === JSON.stringify(['bread_talk_comments', 'bread_talk_posts', 'bread_talk_reactions']) && before.find(r => r.key === 'BREAD_TALK').value === '0', { tables, before });

const keys = new Set();
try {
  const off = await call('GET', '/v1/bread/talk/feed');
  check('feed: `disabled` while BREAD_TALK is off', off.body && off.body.code === 'disabled', off.body);
  check('the switches on (Staging only, for the run)', (await admin('POST', 'bread/settings', { module: true, occasions: true, talk: true })).status === 200);

  // the latest card of the last 14 days, made to stay until today (Staging only)
  const file = (await call('GET', '/v1/bread/file/occasions')).body;
  const today = cairoDay();
  const card = cardsBetween(file.occasions, dayAdd(today, -14), today).pop();
  check('a card in the last 14 days on Staging', !!card, file.occasions.length);
  const stay = Math.round((Date.parse(today) - Date.parse(card.day)) / 864e5) + 1;
  keys.add(card.key);
  if (card.day !== today) sql(`INSERT INTO bread_talk_posts (key, occasion_id, day, stay_days, shown_until, created_ms) VALUES ('${card.key}', '${card.id}', '${card.day}', ${Math.min(14, stay)}, '${dayAdd(card.day, Math.min(14, stay))}', ${Date.now()})`);
  console.log('     the card: ' + card.key + ' (' + card.day + '), shown until ' + dayAdd(card.day, Math.min(14, stay)));

  const feed = await call('GET', '/v1/bread/talk/feed', null, null, 'feed');
  const c = feed.body && feed.body.cards.find(x => x.key === card.key);
  check('feed: the card, past, cached 15 s', feed.status === 200 && !!c && c.past === (card.day !== today) && /max-age=15/.test(feed.headers.get('cache-control') || ''), feed.body);

  // one reaction a device
  const seed = 'staging-talk-' + RUN;
  const r1 = await call('POST', '/v1/bread/talk/react', { key: card.key, seed, kind: 'like' }, null, 'react');
  const r2 = await call('POST', '/v1/bread/talk/react', { key: card.key, seed, kind: 'love' }, null, 'react');
  const r3 = await call('POST', '/v1/bread/talk/react', { key: card.key, seed, kind: null }, null, 'react');
  check('reactions: like → love (one a device) → taken back', r1.body.counts.like === 1 && r2.body.counts.like === 0 && r2.body.counts.love === 1 && r3.body.counts.love === 0, [r1.body, r2.body, r3.body]);
  check('reactions: «أغضبني» does not exist', (await call('POST', '/v1/bread/talk/react', { key: card.key, seed, kind: 'angry' })).status === 400);
  await call('POST', '/v1/bread/talk/react', { key: card.key, seed, kind: 'pray' }, null, 'react');

  // a member comments
  const m = await member();
  check('a comment needs an account', (await call('POST', '/v1/bread/talk/comment', { key: card.key, text: 'كل سنة وانتو طيبين' })).body.code === 'session');
  const link = await call('POST', '/v1/bread/talk/comment', { key: card.key, text: 'شوفوا www.example.com' }, m.token);
  check('a link is refused', link.body && link.body.reason === 'link', link.body);
  const cm = await call('POST', '/v1/bread/talk/comment', { key: card.key, text: 'كل سنة وانتو طيبين (فحص Staging)' }, m.token, 'comment');
  check('a comment: the first name and the father\'s name', cm.status === 200 && cm.body.comment.name === 'مارك سامي', cm.body);
  const list = await call('GET', '/v1/bread/talk/' + encodeURIComponent(card.key) + '/comments', null, null, 'comments');
  check('the comments list: newest first, no account id / full name', list.status === 200 && list.body.comments[0].text.includes('فحص Staging') && !JSON.stringify(list.body).includes(m.id) && !JSON.stringify(list.body).includes('فوزي'), list.body);
  check('no photo → 404', (await call('GET', '/v1/bread/talk/face/' + cm.body.comment.id)).status === 404);
  const mine = await call('POST', '/v1/bread/talk/mine', { seed }, m.token, 'mine');
  check('mine: my comment', mine.status === 200 && mine.body.mine[card.key] && mine.body.mine[card.key].comments.includes(cm.body.comment.id), mine.body);

  // the admin
  const al = await admin('GET', 'bread/talk', null, 'admin');
  const row = al.body && al.body.comments.find(x => x.id === cm.body.comment.id);
  check('admin: the comment with the full name', al.status === 200 && row && row.name === 'مارك سامي فوزي' && row.shown === 'مارك سامي', al.body && al.body.comments.slice(0, 2));
  const lk = await admin('POST', 'bread/talk/lock', { key: card.key, locked: true });
  check('lock: no new comments', lk.status === 200 && (await call('POST', '/v1/bread/talk/comment', { key: card.key, text: 'تاني' }, m.token)).body.code === 'closed');
  await admin('POST', 'bread/talk/lock', { key: card.key, locked: false });
  check('clear refused while the card shows', (await admin('POST', 'bread/talk/clear', { key: card.key })).body.code === 'closed');
  const del = await admin('POST', 'bread/talk/delete', { id: cm.body.comment.id, why: 'other' });
  check('admin delete with a reason: gone, the count down', del.status === 200 && (await call('GET', '/v1/bread/talk/feed')).body.cards.find(x => x.key === card.key).comments === 0);
  const ahead = al.body.ahead.find(x => !x.shown);
  if (ahead) {
    keys.add(ahead.key);
    const st = await admin('POST', 'bread/talk/stay', { key: ahead.key, days: 3 }, 'admin');
    check('the stay of a card ahead: ' + ahead.key, st.status === 200 && st.body.stay === 3, st.body);
  }
  check('the activity log has the deletes and the view', sql("SELECT COUNT(*) AS n FROM activity WHERE action IN ('bread.talk.view', 'bread.talk.delete', 'bread.talk.lock') AND at >= " + (Date.now() - 600000))[0].n >= 3);
} finally {
  for (const k of keys) {
    sql(`DELETE FROM bread_talk_reactions WHERE key = '${k}'`);
    sql(`DELETE FROM bread_talk_comments WHERE key = '${k}'`);
    sql(`DELETE FROM bread_talk_posts WHERE key = '${k}'`);
  }
  for (const r of before) sql(`UPDATE settings SET value = '${r.value}', updated_at = ${r.updated_at}, updated_by = '${String(r.updated_by).replace(/'/g, "''")}' WHERE key = '${r.key}'`);
  const now = sql(`SELECT key, value, updated_at, updated_by FROM settings WHERE key IN ${SWITCHES}`);
  console.log('Staging switches after: ', now.map(r => r.key + '=' + r.value).join(' '));
  check('every switch exactly as it was, the test rows gone', JSON.stringify(now.sort((a, b) => a.key < b.key ? -1 : 1)) === JSON.stringify(before.sort((a, b) => a.key < b.key ? -1 : 1)) && sql('SELECT COUNT(*) AS n FROM bread_talk_posts')[0].n === 0);
}
for (const [k, v] of Object.entries(times)) console.log(`     ${k}: ${v.join(', ')} ms`);
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
