// The account's server on this machine, for the Android app (docs/APP-PLAN.md): the real Worker code
// (worker/src/index.js handle) over an in-memory SQLite with every migration, accounts on. Nothing leaves the
// process and nothing is kept: no email is sent (ENVIRONMENT 'staging' + @staging.invalid: the reply carries the code).
//
//   node --experimental-sqlite worker/scripts/app-local.mjs 8790
//   flutter build apk --dart-define=API=http://10.0.2.2:8790     (the emulator's name for this computer)
//
// GET  /local/seed?email=…   gives that account bookings, points, results' place and an order to look at
// GET  /local/servant?email=… makes it a servant's account
// GET  /local/end?email=…    ends every sign-in of that account, as the server would
// GET  /local/site           the site's own account page against this server (adb reverse tcp:8790 tcp:8790, and
//                            --dart-define=SITE=http://localhost:8790/, for «ادخل بحسابك اللي على الموقع»)
// a second word, check, asks for the «not a robot» check, with Cloudflare's published test keys (needs the internet).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../src/index.js';
import { migratedDb } from '../test/d1-sqlite.mjs';
import { fakeR2 } from '../test/helpers.mjs';

const port = Number(process.argv[2]) || 8790;
const db = migratedDb();
await db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
const env = {
  ENVIRONMENT: 'staging', ALLOWED_ORIGINS: 'http://localhost:' + port, LOG_SALT: 'local', ADMIN_EMAILS: '', DB: db,
  JOBS: { send: async () => {} }, PROOFS: fakeR2(), SYNC_SECRET: 'local',
  // made for this run only
  PW_PEPPER: crypto.randomUUID(), OTP_PEPPER: crypto.randomUUID(), PW_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
  // Cloudflare's published always-passes test pair
  ...(process.argv[3] === 'check' ? { TURNSTILE_SITEKEY: '1x00000000000000000000AA', TURNSTILE_SECRET: '1x0000000000000000000000000000000AA' } : {})
};

const wall = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
async function seed(id) {
  const now = Date.now();
  const run = (sql, ...v) => db.prepare(sql).bind(...v).run();
  const booking = async (n, title, days, status, total, paid) => {
    await run("INSERT INTO event_cfg (id, slug, title, start_at, end_ms, booking, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?)", 'evt-' + n, 'local-' + n, title, wall(days) + 'T06:00', now + days * 86400000, JSON.stringify({ payment: { mode: 'installments', finalDueAt: wall(days - 5) + 'T20:00' } }), now);
    await run("INSERT INTO bookings (id, ref, event_id, participant_id, source, status, name, phone, requested, seats_requested, quoted_total, amount_due, price_rev, request_key, reject_reason, created_at, created_ms, updated_ms) VALUES (?, ?, ?, ?, 'site', ?, 'تجربة', '+201000000000', '{}', 1, ?, ?, '', ?, ?, '', ?, ?)",
      'bkg-' + n, 'B-LOCA' + n, 'evt-' + n, id, status, total, status === 'pending' ? null : total, 'bk-' + n, status === 'rejected' ? 'العدد اكتمل' : null, now - n, now);
    if (paid) await run("INSERT INTO payments (id, booking_id, event_id, kind, amount, received_at, received_ms, recorded_at, recorded_ms, recorded_by, idem_key) VALUES (?, ?, ?, 'payment', ?, '', ?, '', ?, 'local', ?)", 'pay-' + n, 'bkg-' + n, 'evt-' + n, paid, now, now, 'pk-' + n);
  };
  const out = [];
  await run("DELETE FROM seasons WHERE status = 'active'");   // the empty one the migrations open with
  const step = async (name, f) => { try { await f(); out.push(name + ' ok'); } catch (e) { out.push(name + ': ' + e.message); } };
  await step('season', () => run("INSERT INTO seasons (id, name, status, start_at, end_at, created_ms, updated_ms) VALUES ('sea-1', 'موسم الشتا', 'active', ?, ?, 0, 0)", wall(-60) + 'T00:00', wall(30) + 'T00:00'));
  await step('points', () => run("INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, ref, idem_key, actor, created_ms) VALUES ('led-1', ?, 'sea-1', 80, 'manual', 'x:1', 'k1', 'system', ?)", id, now - 86400000));
  await step('order', () => run("INSERT INTO redemptions (id, item_id, item_name, participant_id, season_id, cost, status, request_key, created_ms, updated_ms) VALUES ('r-0000000001', 'itm-1', 'ميدالية البابا أثناسيوس', ?, 'sea-1', 30, 'approved', 'k-1', ?, ?)", id, now, now));
  await step('trip', () => booking(1, 'رحلة دير الأنبا أنطونيوس', 22, 'confirmed', 900, 300));
  await step('conference', () => booking(2, 'مؤتمر الشتا', 40, 'pending', 1200, 0));
  await step('refused', () => booking(3, 'يوم رياضي', 12, 'rejected', 100, 0));
  await step('past', () => booking(4, 'رحلة Back to University', -99, 'confirmed', 300, 300));
  return out;
}

const root = normalize(fileURLToPath(new URL('../../', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
async function page(path, res) {
  const file = normalize(join(root, decodeURIComponent(path), path.endsWith('/') ? 'index.html' : ''));
  const type = TYPES[extname(file)];
  // the site's own public files only
  if (!type || !file.startsWith(root) || file.slice(root.length).split(sep).some(p => p.startsWith('.') || p === 'node_modules')) return false;
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) return false;
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(bytes);
  return true;
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, 'http://localhost:' + port);
  if (url.pathname === '/local/site') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end("<script>localStorage.setItem('athanasios.book.api', location.origin); location.replace('/account/');</script>");
    return;
  }
  if (req.method === 'GET' && !url.pathname.startsWith('/v1/') && !url.pathname.startsWith('/local/') && await page(url.pathname, res)) return;
  if (url.pathname.startsWith('/local/')) {
    const who = await db.prepare('SELECT id FROM participants WHERE email = ?').bind(url.searchParams.get('email')).first();
    let said = 'no such account';
    if (who && url.pathname === '/local/seed') said = await seed(who.id);
    if (who && url.pathname === '/local/end') { await db.prepare('UPDATE account_sessions SET revoked_at = ? WHERE participant_id = ?').bind(Date.now(), who.id).run(); said = 'ended'; }
    if (who && url.pathname === '/local/servant') { await db.prepare('UPDATE participants SET is_servant = 1 WHERE id = ?').bind(who.id).run(); said = 'servant'; }
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(said));
    return;
  }
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  const out = await handle(request, env, { waitUntil: () => {} });
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
  // the path alone: no address, no code, no password in the log
  console.log(req.method, url.pathname, out.status);
}).listen(port, '127.0.0.1', () => console.log('app local API on http://localhost:' + port));
