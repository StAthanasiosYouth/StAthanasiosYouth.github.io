// Staging check: an event published, deleted for good (never archived), then a publish — the real staging Worker + D1.
// The panel's own steps (AdminPages.html): book/events/:id/purge, then apiEventDelete with force. It flips staging's
// CONTENT_DRAFTS itself and puts it back. The publish also withdraws staging's older live events that no draft lists.
// Library files still waiting for GitHub stop a publish: staging's GITHUB_TOKEN must be valid (or nothing waiting).
//   node scripts/event-delete-check.mjs [path to .staging-test-key.pem]
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';

const base = 'https://athanasios-api-staging.menazak-lab.workers.dev';
const PEM = readFileSync(process.argv[2] || new URL('../.staging-test-key.pem', import.meta.url), 'utf8');
const ORIGIN = 'https://stathanasiosyouth.github.io';
const CLIENT_ID = '246924773718-38p45gji0ouvi7an4jdjsip3obmk6ve4.apps.googleusercontent.com';
const RUN = Date.now().toString(36);
const SLUG = 'del-' + RUN;
const TITLE = 'رحلة مسح ' + RUN;
let failed = 0;
const check = (name, ok, detail) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + String(JSON.stringify(detail)).slice(0, 500))); if (!ok) failed++; };
function google(email, sub) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'RS256', kid: 'staging-test', typ: 'JWT' }) + '.' + enc({ iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, email, email_verified: true, name: email.split('@')[0], iat: now, exp: now + 3600 });
  return 'Bearer ' + head + '.' + createSign('RSA-SHA256').update(head).sign(PEM).toString('base64url');
}
async function call(auth, method, path, body) {
  const res = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(auth ? { authorization: auth } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body: json, text };
}
function d1(sql) {
  // Windows runs npx through a shell: the SQL goes as ONE quoted argument (it never holds a double quote)
  const win = process.platform === 'win32';
  const out = execFileSync(win ? 'npx.cmd' : 'npx', ['wrangler', 'd1', 'execute', 'athanasios-staging', '--remote', '--env', 'staging', '--json', '--command', win ? '"' + sql + '"' : sql], { encoding: 'utf8', shell: win });
  return JSON.parse(out)[0].results;
}
const drafts = v => d1(`UPDATE settings SET value = '${v}', updated_at = ${Date.now()}, updated_by = 'event-delete-check' WHERE key = 'CONTENT_DRAFTS'`);

if (d1("SELECT value FROM settings WHERE key = 'CONTENT_DRAFTS'")[0].value !== '0') { console.error('staging CONTENT_DRAFTS is not 0: stop'); process.exit(1); }
drafts('1');
try {
  const s = await call(google('loadtest@staging.invalid', 'loadtest-1'), 'POST', '/v1/admin/session/start', { device: 'Event delete check', tab: ('tab-' + RUN).padEnd(20, 'x'), force: true });
  const T = 'Bearer ' + (s.body && s.body.token);
  const run = (fn, ...args) => call(T, 'POST', '/v1/admin/content/call', { fn, args });
  const publish = async name => {
    const r = await run('apiReview');
    const p = await run('apiPublish', r.body && r.body.result && r.body.result.revision);
    check(name, p.status === 200, [r.body && r.body.result && r.body.result.errors, p.body]);
  };
  const inFilter = async slug => (await call(T, 'GET', '/v1/admin/book/events')).body.events.some(e => e.slug === slug);
  const day = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10) + ' 10:00';

  const saved = await run('apiEventSave', null, { slug: SLUG, kind: 'trip', title: TITLE, summary: 'فحص', startAt: day(9), locationName: 'سفاجا' });
  check('event saved', saved.status === 200, saved.body);
  await publish('publish with the event');
  const live = await call(null, 'GET', '/v1/public/event/' + SLUG);
  check('its data is public', live.body && live.body.title === TITLE, live.body);
  const other = (await call(null, 'GET', '/v1/public/content')).body.events.find(e => e.slug !== SLUG);
  await call(T, 'POST', `/v1/admin/book/events/${SLUG}/refresh`);
  check('in the bookings filter', await inFilter(SLUG));

  const id = live.body.id;
  const purge = await call(T, 'POST', `/v1/admin/book/events/${id}/purge`, { confirm: TITLE });
  check('bookings purge', purge.status === 200, purge.body);
  const del = await run('apiEventDelete', id, { force: true, confirm: TITLE });
  check('deleted for good', del.status === 200, del.body);
  // a visitor opens the old link before the publish: the booking side reads the event again
  await call(T, 'POST', `/v1/admin/book/events/${SLUG}/refresh`);
  await publish('first publish after the delete');

  const gone = await call(null, 'GET', '/v1/public/event/' + SLUG);
  check('its data is gone', gone.body && gone.body.withdrawn === true && !gone.text.includes(TITLE), gone.body);
  const content = await call(null, 'GET', '/v1/public/content');
  check('out of content.json', !content.text.includes(SLUG), 'listed');
  check('out of the bookings filter', !(await inFilter(SLUG)));
  const rows = d1(`SELECT kind, body FROM published_revisions WHERE live = 1 AND (kind = 'sitemap' OR key = 'events/${SLUG}')`);
  check('out of the sitemap', !rows.find(r => r.kind === 'sitemap').body.includes(SLUG));
  const stub = rows.find(r => r.kind === 'stub').body;
  check('the page keeps no title or poster, noindex', stub.includes('noindex') && !stub.includes(TITLE) && !stub.includes('og:'), stub);
  if (other) {
    const o = await call(null, 'GET', '/v1/public/event/' + other.slug);
    check('another event (' + other.slug + ') still live', o.body && o.body.title === other.title, o.body);
  }
  await publish('publishing again');
  check('still gone', (await call(null, 'GET', '/v1/public/event/' + SLUG)).body.withdrawn === true);
} finally {
  drafts('0');
}
console.log(failed ? `\n${failed} failed` : '\nall ok');
process.exit(failed ? 1 : 0);
