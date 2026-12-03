/*
 * P7 — the films (docs/daily-bread/saints/P7-PLAN.md §3): «حكاية أب» on the site's own player, from R2 (binding FILMS).
 *
 * GET /films/:slug/:ver/:file and /films/:slug/:ver/:q/:file → the file, read-only: Range (206), ETag / If-None-Match
 * (304), `immutable` (every path carries the film's version), CORS for the site's origins, the right MIME type.
 * Served only while FILMS = '1' and only for a published film at its current version. Which films are published is read
 * from D1 at most once a minute per isolate (never a D1 read per segment).
 * GET /v1/films/state → the page's and the home's switches (OUR_CHURCH, FILMS) and the published films; also the home's
 *   «خبزنا اليومي» slide and card (`bread`: { slide, card } while BREAD_MODULE = 1, else null), read in the same minute.
 * POST /v1/films/:slug/view → +1 on today's views (one request when a viewing starts, not per segment).
 */

import { ApiError, corsHeaders } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { limit, clientIp } from '../lib/ratelimit.js';

const MIME = { m3u8: 'application/vnd.apple.mpegurl', m4s: 'video/iso.segment', mp4: 'video/mp4', jpg: 'image/jpeg', webp: 'image/webp', vtt: 'text/vtt; charset=utf-8' };
const SAFE = /^[a-z0-9][a-z0-9._-]{0,80}$/;   // every part of a film path
const TTL = 60 * 1000;
let memo = null;   // { at, films: bool, church: bool, bread: { slide, card } | null, list: Map(slug → { ver, title, duration }) }
const SLIDES = ['first', 'after', 'last', 'off'];

export const cairoDay = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

export async function filmsState(env, now = Date.now(), fresh = false) {
  if (!fresh && memo && now - memo.at < TTL) return memo;
  const [s, f] = await retry(() => env.DB.batch([
    env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('FILMS', 'OUR_CHURCH', 'BREAD_MODULE', 'bread_slide', 'bread_home_card')"),
    env.DB.prepare("SELECT slug, title, ver, duration FROM films WHERE status = 'published'")
  ]));
  const k = Object.fromEntries(s.results.map(r => [r.key, r.value]));
  memo = { at: now, films: k.FILMS === '1', church: k.OUR_CHURCH === '1',
    bread: k.BREAD_MODULE === '1' ? { slide: SLIDES.includes(k.bread_slide) ? k.bread_slide : 'first', card: k.bread_home_card !== '0' } : null,
    list: new Map(f.results.map(r => [r.slug, { ver: r.ver, title: r.title, duration: r.duration }])) };
  return memo;
}
export const forgetFilmsState = () => { memo = null; };

export const filmKey = (slug, ver, parts) => `films/${slug}/${ver}/${parts.join('/')}`;

/* GET /films/… */
export async function filmFile(ctx) {
  const { slug, ver, q, file } = ctx.params;
  const parts = q ? [q, file] : [file];
  if (![slug, ver, ...parts].every(p => SAFE.test(p)) || parts.some(p => p.includes('..'))) throw new ApiError('notfound');
  const st = await filmsState(ctx.env);
  const film = st.list.get(slug);
  if (!st.films || !film || film.ver !== ver) throw new ApiError('notfound');
  const ext = file.split('.').pop();
  if (!MIME[ext]) throw new ApiError('notfound');
  const obj = await ctx.env.FILMS.get(filmKey(slug, ver, parts), { range: ctx.request.headers, onlyIf: ctx.request.headers });
  if (!obj) throw new ApiError('notfound');
  const headers = new Headers({
    'content-type': MIME[ext],
    'cache-control': 'public, max-age=31536000, immutable',
    etag: obj.httpEtag,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'cross-origin',
    'x-request-id': ctx.rid,
    vary: 'Origin',
    ...corsHeaders(ctx.request, ctx.env)
  });
  if (headers.has('access-control-expose-headers')) headers.set('access-control-expose-headers', 'content-range, content-length, accept-ranges, etag');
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

/* GET /v1/films/state */
export async function filmsPublicState(ctx) {
  const st = await filmsState(ctx.env);
  const films = st.films ? [...st.list].map(([slug, f]) => ({ slug, ver: f.ver, title: f.title, duration: f.duration })) : [];
  return { church: st.church, films: st.films, bread: st.bread, list: films, __cache: 'public, max-age=60' };
}

/* POST /v1/films/:slug/view */
export async function filmView(ctx) {
  const slug = ctx.params.slug;
  const st = await filmsState(ctx.env);
  if (!st.films || !st.list.has(slug)) throw new ApiError('disabled', 'FILMS');
  await limit(ctx, 'films.view', clientIp(ctx.request) || 'ip', 20, 3600);
  const day = cairoDay();
  await retry(() => ctx.env.DB.prepare('INSERT INTO film_views (slug, day, n) VALUES (?, ?, 1) ON CONFLICT(slug, day) DO UPDATE SET n = n + 1').bind(slug, day).run());
  return {};
}
