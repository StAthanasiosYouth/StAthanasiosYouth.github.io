// Stage 01 owner review, local only: serves the repository read-only on 127.0.0.1 so docs/stage01/review.html can show
// the draft cover and the new icons beside the current ones. Usage: node docs/stage01/serve.mjs 4350
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PORT = Number(process.argv[2]) || 4350;
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (path.startsWith('..') || /(^|[/\\])\./.test(path) || !TYPES[extname(path)]) { res.writeHead(404).end('404'); return; }
  try { res.writeHead(200, { 'Content-Type': TYPES[extname(path)], 'Cache-Control': 'no-store' }).end(await readFile(join(ROOT, path))); }
  catch { res.writeHead(404).end('404'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}/docs/stage01/review.html`));
