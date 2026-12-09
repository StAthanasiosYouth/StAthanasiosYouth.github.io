/*
 * Stage 03 — the admin's tutorial videos (docs/stage03/STAGE03.md).
 *
 * The films live in a private R2 bucket (binding TUTORIALS): tutorials/<id>/<dev>/<ver>/film.mp4 and poster.webp,
 * dev 'd' (computer, 1920×1080) or 'm' (phone, 1080×1920). Which films exist is catalog.gen.js (written by
 * tools/tutorials/publish.mjs together with the upload — never by hand).
 *
 * GET /v1/admin/tutorials (any admin) → the categories and the films THIS admin may watch: a film needs one of its
 *   `perm` (heldScope 'all' or 'own'), none = every admin. Each film carries short-lived signed links, so the files are
 *   protected on the server, not only by hiding buttons.
 * GET /tut/:id/:dev/:exp/:sig/:file → the file (film.mp4 | poster.webp) while the signature holds and `exp` has not
 *   passed: Range (206), ETag, private cache until `exp`, X-Robots-Tag noindex (never in a search engine).
 */
import { ApiError } from '../lib/http.js';
import { heldScope } from '../lib/perms.js';
import { CATALOG } from './catalog.gen.js';

const LINK_HOURS = 6;
const FILES = { 'film.mp4': 'video/mp4', 'poster.webp': 'image/webp' };
const SAFE = /^[a-z0-9][a-z0-9-]{0,60}$/;
const enc = new TextEncoder();
let keyMemo = null;

async function key(env) {
  const secret = (env.LOG_SALT || env.BOOK_SECRET || 'unsalted-dev') + '|stage03-tutorials';
  if (!keyMemo || keyMemo.secret !== secret) {
    keyMemo = { secret, key: await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  }
  return keyMemo.key;
}
async function sign(env, id, dev, exp) {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await key(env), enc.encode(`${id}/${dev}/${exp}`)));
  let s = '';
  for (const b of mac.subarray(0, 18)) s += b.toString(16).padStart(2, '0');
  return s;
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
export const tutorialKey = (id, dev, ver, file) => `tutorials/${id}/${dev}/${ver}/${file}`;
let CAT = CATALOG;
let byId = new Map(CAT.items.map(t => [t.id, t]));
/* tests only: another catalog */
export function useCatalog(c = CATALOG) { CAT = c; byId = new Map(CAT.items.map(t => [t.id, t])); }

/* may this admin watch `t`? */
async function allowed(ctx, t, memo) {
  if (!t.perm || !t.perm.length) return true;
  for (const p of t.perm) {
    if (!memo.has(p)) memo.set(p, await heldScope(ctx, p).catch(() => ''));
    if (memo.get(p)) return true;
  }
  return false;
}

/* GET /v1/admin/tutorials */
export async function adminTutorials(ctx, { now = Date.now() } = {}) {
  const origin = new URL(ctx.request.url).origin;
  // links end on the hour (6–7 h from now): every request in that hour gets the same links, so the browser's cache holds
  const exp = Math.floor(now / 3600000) * 3600 + (LINK_HOURS + 1) * 3600;
  const memo = new Map();
  const items = [];
  for (const t of CAT.items) {
    if (!(await allowed(ctx, t, memo))) continue;
    const files = {};
    for (const dev of ['d', 'm']) {
      const f = t.files && t.files[dev];
      if (!f) continue;
      const base = `${origin}/tut/${t.id}/${dev}/${exp}/${await sign(ctx.env, t.id, dev, exp)}/`;
      files[dev] = { src: base + 'film.mp4', poster: base + 'poster.webp', duration: f.duration, bytes: f.bytes, w: dev === 'd' ? 1920 : 1080, h: dev === 'd' ? 1080 : 1920 };
    }
    if (!files.d && !files.m) continue;
    items.push({ id: t.id, cat: t.cat, title: t.title, sub: t.sub || '', ctx: t.ctx || [], guide: t.guide || null, welcome: !!t.welcome, files });
  }
  const cats = CAT.cats.filter(c => items.some(t => t.cat === c.key));
  return { v: CAT.v, cats, items, exp: exp * 1000, __cache: 'private, no-store' };
}

/* GET /tut/:id/:dev/:exp/:sig/:file */
export async function tutorialFile(ctx, { now = Date.now() } = {}) {
  const { id, dev, exp, sig, file } = ctx.params;
  if (!SAFE.test(id) || (dev !== 'd' && dev !== 'm') || !/^\d{9,11}$/.test(exp) || !/^[0-9a-f]{36}$/.test(sig) || !FILES[file]) throw new ApiError('notfound');
  const t = byId.get(id);
  const f = t && t.files && t.files[dev];
  if (!f) throw new ApiError('notfound');
  if (Number(exp) * 1000 < now) throw new ApiError('notfound', 'expired');
  if (!same(sig, await sign(ctx.env, id, dev, exp))) throw new ApiError('notfound');
  if (!ctx.env.TUTORIALS) throw new ApiError('notfound');
  const obj = await ctx.env.TUTORIALS.get(tutorialKey(id, dev, f.ver, file), { range: ctx.request.headers, onlyIf: ctx.request.headers });
  if (!obj) throw new ApiError('notfound');
  const left = Math.max(60, Number(exp) - Math.floor(now / 1000));
  const headers = new Headers({
    'content-type': FILES[file],
    'cache-control': `private, max-age=${left}`,
    etag: obj.httpEtag,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex, nofollow, noarchive, nosnippet',
    'cross-origin-resource-policy': 'cross-origin',
    'referrer-policy': 'no-referrer',
    'x-request-id': ctx.rid
  });
  if (!('body' in obj) || !obj.body) return { __response: new Response(null, { status: 304, headers }) };
  let status = 200;
  if (obj.range && ctx.request.headers.has('range')) {
    const off = obj.range.offset ?? (obj.size - obj.range.suffix);
    const len = obj.range.length ?? (obj.size - off);
    headers.set('content-range', `bytes ${off}-${off + len - 1}/${obj.size}`);
    headers.set('content-length', String(len));
    status = 206;
  } else headers.set('content-length', String(obj.size));
  return { __response: new Response(ctx.request.method === 'HEAD' ? null : obj.body, { status, headers }) };
}
