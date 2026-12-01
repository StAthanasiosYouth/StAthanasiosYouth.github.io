// «خبزنا اليومي» P6 on STAGING (docs/daily-bread/saints/P6-PLAN.md §5): the automatic notifications against the Staging
// Worker and D1 (migration 0043 applied).
//   off → the bell's route and a device's switches answer `disabled` · the admin list from Staging's published files ·
//   a rule (a time of its own, a stop, back) · the settings (the gap) · a device's two switches (a test device row,
//   removed at the end) · the minute cron: today's notes planned and sent at their minute — to NO device: the run refuses
//   to start unless Staging has no public and no admin device, so nothing can reach anyone.
// Switches are set on Staging only for the run and put back exactly (value, by, when); keys Staging did not have are
// removed again. Production is never asked. Run from the repo root:
//   STAGING_KEYS_DIR=<folder with .staging-test-key.pem> node tools/notify-staging.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/gs.mjs';

const { cairoText } = await import(pathToFileURL(join(ROOT, 'worker/src/lib/db.js')).href);
const BASE = 'https://athanasios-api-staging.menazak-lab.workers.dev';
const ORIGIN = 'https://stathanasiosyouth.github.io';
const CLIENT_ID = '246924773718-38p45gji0ouvi7an4jdjsip3obmk6ve4.apps.googleusercontent.com';
const KEYS = process.env.STAGING_KEYS_DIR || join(ROOT, 'worker');
const PEM = readFileSync(join(KEYS, '.staging-test-key.pem'), 'utf8');
const WRANGLER = process.env.WRANGLER || 'npx wrangler';
const KEYS_TOUCHED = ['BREAD_NOTIFY', 'BREAD_MODULE', 'PUSH_SENDER', 'bread_note_feast_time', 'bread_note_occ_time', 'bread_note_gap', 'bread_note_planned'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const times = {};
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(detail).slice(0, 400)));
  if (!ok) failed++;
}
function sql(command) {
  const r = spawnSync(WRANGLER, ['d1', 'execute', 'athanasios-staging', '--remote', '--env', 'staging', '--json', '--command', `"${command}"`], { shell: true, encoding: 'utf8', cwd: join(ROOT, 'worker') });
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
  return { status: res.status, ms, body: await res.json().catch(() => null) };
}
const P = google('loadtest@staging.invalid', 'loadtest-1');
const admin = (method, path, body, label) => call(method, '/v1/admin/' + path, body, P, label);
const q = s => String(s).replace(/'/g, "''");
const setKey = (k, v) => sql(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('${k}', '${q(v)}', ${Date.now()}, 'notify-staging') ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`);

// ---------- guards: nobody can be reached ----------
const devices = sql("SELECT audience, COUNT(*) AS n FROM push_devices GROUP BY audience");
if (devices.some(r => r.n > 0)) { console.error('refusing: Staging has devices that could get a real push', JSON.stringify(devices)); process.exit(2); }
const before = sql(`SELECT key, value, updated_at, updated_by FROM settings WHERE key IN (${KEYS_TOUCHED.map(k => `'${k}'`).join(', ')})`);
console.log('Staging before:', before.map(r => r.key + '=' + r.value).join(' '));
const tables = sql("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'bread_note%'").map(r => r.name).sort();
check('0043 applied: the four tables, BREAD_NOTIFY = 0', JSON.stringify(tables) === JSON.stringify(['bread_note_optout', 'bread_note_rules', 'bread_note_waits', 'bread_notes']) && (before.find(r => r.key === 'BREAD_NOTIFY') || {}).value === '0', { tables, before });

const TOKEN = ('staging-notify-' + Date.now().toString(36) + '-').padEnd(150, 'x');
// the Worker's pushHash: sha-256 hex of the token, 'h' + 40 (push/devices.js)
const { pushHash } = await import(pathToFileURL(join(ROOT, 'worker/src/push/devices.js')).href);
const DEVICE = await pushHash(TOKEN);
let ruleTouched = null;
try {
  const bell0 = (await call('GET', '/v1/bread/notes/recent')).body;
  check('the bell route: 200 and empty while off', bell0 && bell0.on === false && bell0.notes.length === 0, bell0);
  check('a device\'s switches: `disabled` while off', (await call('POST', '/v1/bread/notes/optout', { token: TOKEN })).body.code === 'disabled');

  // the admin list from Staging's published files
  const g = await admin('GET', 'bread/notify', null, 'admin');
  check('admin list: settings (occasions 09:00, gap 30) and the coming notes', g.status === 200 && g.body.settings.occTime === '09:00' && g.body.settings.gap === 30 && Array.isArray(g.body.upcoming), g.body);
  const occ = g.body.upcoming.find(n => n.kind === 'occ');
  console.log('     next occasion: ' + (occ ? occ.day + ' ' + occ.time + ' ' + occ.title : 'none') + ' · coming: ' + g.body.upcoming.length + ' · months not published: ' + (g.body.missingMonths || []).join(' '));
  if (occ) {
    ruleTouched = occ.ref;
    const own = await admin('POST', 'bread/notify/rule', { occasion: occ.ref, time: '19:30' }, 'admin');
    const g2 = await admin('GET', 'bread/notify');
    check('a rule: a time of its own, saved at once', own.status === 200 && g2.body.upcoming.find(n => n.id === occ.id).time === '19:30', own.body);
    await admin('POST', 'bread/notify/rule', { occasion: occ.ref, time: null, off: 'year' });
    check('a rule: stopped this year', /موقوف/.test((await admin('GET', 'bread/notify')).body.upcoming.find(n => n.id === occ.id).why || ''));
    await admin('POST', 'bread/notify/rule', { occasion: occ.ref, off: null, time: null });
    check('a rule: back to the default', !sql(`SELECT 1 AS y FROM bread_note_rules WHERE occasion_id = '${occ.ref}'`).length);
  }
  check('settings: the gap saved, 20 refused', (await admin('POST', 'bread/notify', { gap: 45 })).status === 200 && (await admin('POST', 'bread/notify', { gap: 20 })).status === 400);

  // switched on (Staging only): a test device's two switches
  setKey('BREAD_NOTIFY', '1'); setKey('BREAD_MODULE', '1');
  sql(`INSERT INTO push_devices (id, token, audience, topics, created_ms, last_ms) VALUES ('${DEVICE}', '${TOKEN}', 'public', '[]', ${Date.now()}, ${Date.now()})`);
  const o1 = await call('POST', '/v1/bread/notes/optout', { token: TOKEN }, null, 'optout');
  const o2 = await call('POST', '/v1/bread/notes/optout', { token: TOKEN, kind: 'occ', on: false }, null, 'optout');
  const o3 = await call('POST', '/v1/bread/notes/optout', { token: TOKEN, kind: 'occ', on: true }, null, 'optout');
  check('a device: on by default → occasions off → on again', o1.body.occ === true && o2.body.occ === false && o3.body.occ === true, [o1.body, o2.body, o3.body]);
  sql(`DELETE FROM push_devices WHERE id = '${DEVICE}'`);
  sql(`DELETE FROM bread_note_optout WHERE device_id = '${DEVICE}'`);
  const devicesNow = sql('SELECT COUNT(*) AS n FROM push_devices')[0].n;
  check('the test device gone: Staging has no device again', devicesNow === 0, devicesNow);

  // the minute cron: today planned from the published files (Staging may have none for today)…
  const wall = cairoText(Date.now() + 2 * 60000).slice(11, 16);
  const today = cairoText(Date.now()).slice(0, 10);
  setKey('bread_note_feast_time', wall); setKey('bread_note_occ_time', wall); setKey('PUSH_SENDER', 'worker'); setKey('bread_note_planned', '');
  console.log('     both kinds at ' + wall + ' Cairo; waiting for the plan…');
  for (let k = 0; k < 6 && sql(`SELECT value FROM settings WHERE key = 'bread_note_planned'`)[0].value !== today; k++) await sleep(30000);
  check('the cron planned today once from the published files', sql(`SELECT value FROM settings WHERE key = 'bread_note_planned'`)[0].value === today);
  // …then a note of the run's own, due 2 minutes from now, goes through the real tick and startSend (to no device)
  const at = cairoText(Date.now() + 2 * 60000).slice(11, 16);
  const minute = Number(at.slice(0, 2)) * 60 + Number(at.slice(3, 5));
  sql(`DELETE FROM bread_notes WHERE day = '${today}'`);
  sql(`INSERT INTO bread_notes (id, day, kind, ref, minute, title, body, url, status, planned_ms) VALUES ('note:feast:${today}', '${today}', 'feast', 'staging-check', ${minute}, 'نحب نفكّرك 🤍', 'فحص Staging', '/daily-bread/?from=push', 'due', ${Date.now()})`);
  console.log('     a note of the run due at ' + at + '; waiting for the cron…');
  let rows = [];
  for (let k = 0; k < 10; k++) {
    await sleep(30000);
    rows = sql(`SELECT id, minute, status, why, targets FROM bread_notes WHERE day = '${today}'`);
    if (rows.length && rows.every(r => r.status !== 'due')) break;
  }
  console.log('     today: ' + JSON.stringify(rows));
  check('the note handled at its minute by the tick (no device: «مفيش أجهزة»)', rows.length === 1 && rows[0].status === 'skipped' && rows[0].why === 'مفيش أجهزة', rows);
  check('nothing reached anyone: no push_sends with targets', sql(`SELECT COUNT(*) AS n FROM push_sends WHERE ref LIKE 'note:%' AND targets > 0`)[0].n === 0);
} finally {
  for (const k of KEYS_TOUCHED) {
    const r = before.find(x => x.key === k);
    if (r) sql(`UPDATE settings SET value = '${q(r.value)}', updated_at = ${r.updated_at}, updated_by = '${q(r.updated_by)}' WHERE key = '${k}'`);
    else sql(`DELETE FROM settings WHERE key = '${k}'`);
  }
  if (ruleTouched) sql(`DELETE FROM bread_note_rules WHERE occasion_id = '${ruleTouched}'`);
  sql(`DELETE FROM push_devices WHERE id = '${DEVICE}'`);
  sql(`DELETE FROM bread_note_waits`);
  sql(`DELETE FROM bread_notes`);
  const after = sql(`SELECT key, value, updated_at, updated_by FROM settings WHERE key IN (${KEYS_TOUCHED.map(k => `'${k}'`).join(', ')})`);
  console.log('Staging after: ', after.map(r => r.key + '=' + r.value).join(' '));
  const sort = l => JSON.stringify(l.slice().sort((a, b) => (a.key < b.key ? -1 : 1)));
  check('every switch exactly as it was; the test rows gone', sort(after) === sort(before) && sql('SELECT COUNT(*) AS n FROM bread_notes')[0].n === 0);
}
for (const [k, v] of Object.entries(times)) console.log(`     ${k}: ${v.join(', ')} ms`);
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
