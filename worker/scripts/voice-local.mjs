// «صوتك يهمنا» on this machine (docs/VOICE-MOVE-PLAN.md): the real Worker code (worker/src/index.js handle)
// over an in-memory SQLite with every migration, VOICE_MODULE on, no Turnstile (ENVIRONMENT 'local').
// For checking the page /your-voice-matters/ end to end before any deploy:
//
//   node --experimental-sqlite worker/scripts/voice-local.mjs 8788
//   http://localhost:8788/your-voice-matters/?api=http://localhost:8788
//
// It serves the site's files too (one origin: the page's CSP allows 'self').
//
// GET /local/messages lists what was stored (this machine only). Nothing leaves the process.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../src/index.js';
import { migratedDb } from '../test/d1-sqlite.mjs';

const port = Number(process.argv[2]) || 8788;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const db = migratedDb();
await db.prepare("UPDATE settings SET value = '1' WHERE key = 'VOICE_MODULE'").run();
const env = {
  ENVIRONMENT: 'local', ALLOWED_ORIGINS: 'http://localhost:' + port + ',http://127.0.0.1:' + port, LOG_SALT: 'local', ADMIN_EMAILS: '', DB: db,
  JOBS: { send: async () => {} }
};

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (req.url === '/local/messages') {
    const rows = (await db.prepare('SELECT * FROM voice_messages ORDER BY created_ms').all()).results;
    const acts = (await db.prepare("SELECT action, entity_title, summary FROM activity WHERE action LIKE 'voice.%'").all()).results;
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ messages: rows, activity: acts }, null, 2));
    return;
  }
  if (!req.url.startsWith('/v1/')) {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(normalize(ROOT))) { res.writeHead(403); res.end(); return; }
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    } catch { res.writeHead(404); res.end('not found'); }
    return;
  }
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request('http://localhost:' + port + req.url, { method: req.method, headers: req.headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body });
  const out = await handle(request, env, { waitUntil: () => {} });
  const headers = Object.fromEntries(out.headers);
  res.writeHead(out.status, headers);
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, () => console.log('voice local API on http://localhost:' + port));
