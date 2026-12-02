// Study-only static server: serves the repository root INCLUDING docs/ (tools/serve.mjs hides docs/).
// Usage: node docs/daily-bread/tools/static.mjs [port]  → http://localhost:4340/docs/daily-bread/
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'));
const PORT = Number(process.argv[2] || 4340);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.csv': 'text/csv; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  // P7: audio and the film's HLS (as GitHub Pages / the Worker send them)
  '.m4a': 'audio/mp4', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webm': 'video/webm',
  '.m3u8': 'application/vnd.apple.mpegurl', '.m4s': 'video/iso.segment', '.vtt': 'text/vtt; charset=utf-8'
};
const MEDIA = /\.(mp4|m4a|opus|mp3|wav|webm|m4s)$/;
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let path = decodeURIComponent(url.pathname);
    if (/\/\./.test(path)) throw new Error('hidden');
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT) || !(await stat(file)).isFile()) throw new Error('no');
    const type = TYPES[extname(file)] || 'application/octet-stream';
    let body = await readFile(file);
    // P7 step A: /?p7=home is the site's real home with the proposed «كنيستنا» parts added (preview only, never built)
    if (path === '/index.html' && url.searchParams.get('p7') === 'home') body = Buffer.from(String(body).replace('</body>', '<script type="module" src="/docs/daily-bread/saints/p7/home-boot.js"></script></body>'));
    // media: byte ranges, so audio and video can seek (P7's hymn sheet and player)
    const range = MEDIA.test(file) && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : body.length - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      res.end(body.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', ...(MEDIA.test(file) ? { 'Accept-Ranges': 'bytes', 'Content-Length': body.length } : {}) });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  }
}).listen(PORT, () => console.log('daily-bread study on http://localhost:' + PORT + '/docs/daily-bread/'));
