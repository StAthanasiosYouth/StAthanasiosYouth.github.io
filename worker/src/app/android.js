/*
 * The Android app's own versions (docs/APP-PLAN.md part 10): what the newest one is, and its files, from R2 (binding FILMS,
 * under app/android/). Written there by mobile/tool/release.mjs, never by a request.
 *
 * GET /v1/app/latest       → { code, name, min, kind, news, files }; code 0 when none was given out. Kept a minute.
 * GET /app/android/:file   → an APK or a patch, with Range (a cut download goes on) and `immutable`: a name holds its own version.
 *                            A download from the page is counted (app_downloads); the app's own updates are not.
 * GET /v1/admin/app        → { downloads: { total, today, week, since }, phones, versions: [{ name, n }] } for the app's «الرئيسية».
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { cairoDay } from '../films/films.js';

const NAME = /^[a-z0-9][a-z0-9._-]{0,90}\.(apk|patch)$/;
const KEY = 'app/android/';

export async function appLatest(ctx) {
  const got = await ctx.env.FILMS.get(KEY + 'latest.json');
  let m = null;
  try { m = got && JSON.parse(await new Response(got.body).text()); } catch { /* a broken file is no version */ }
  return { ...(Number.isInteger(m?.code) ? m : { code: 0 }), __cache: 'public, max-age=60' };
}

/* one press on «حمّل»: the whole file or its start, asked by a browser. The app's updater says «Dart/…»; a cut download
   going on asks from the middle; link previews and crawlers are not people. */
function isDownload(req) {
  const ua = req.headers.get('user-agent') || '', range = req.headers.get('range');
  return req.method === 'GET' && /^Mozilla\//.test(ua) && !/bot|crawl|spider|preview|facebookexternalhit/i.test(ua) && (!range || range === 'bytes=0-');
}

export async function adminApp(ctx) {
  const db = ctx.env.DB, now = Date.now();
  const [d, v] = await retry(() => db.batch([
    db.prepare(`SELECT COALESCE(SUM(n), 0) AS total, COALESCE(SUM(CASE WHEN day = ? THEN n END), 0) AS today,
      COALESCE(SUM(CASE WHEN day >= ? THEN n END), 0) AS week, MIN(day) AS since FROM app_downloads`).bind(cairoDay(now), cairoDay(now - 6 * 864e5)),
    db.prepare("SELECT app_version AS name, COUNT(*) AS n FROM push_devices WHERE audience = 'public' AND platform = 'android' GROUP BY app_version ORDER BY n DESC")
  ]));
  return { downloads: d.results[0], phones: v.results.reduce((n, r) => n + r.n, 0), versions: v.results };
}

export async function appFile(ctx) {
  const { file } = ctx.params;
  if (!NAME.test(file) || file.includes('..')) throw new ApiError('notfound');
  const obj = await ctx.env.FILMS.get(KEY + file, { range: ctx.request.headers });
  if (!obj?.body) throw new ApiError('notfound');
  const apk = file.endsWith('.apk');
  // after the answer: a count that fails never stops the download
  if (apk && isDownload(ctx.request)) ctx.defer(ctx.env.DB.prepare('INSERT INTO app_downloads (day, file, n) VALUES (?, ?, 1) ON CONFLICT(day, file) DO UPDATE SET n = n + 1').bind(cairoDay(), file).run());
  const headers = new Headers({
    'content-type': apk ? 'application/vnd.android.package-archive' : 'application/octet-stream',
    'content-disposition': `attachment; filename="${file}"`,
    'cache-control': 'public, max-age=31536000, immutable',
    etag: obj.httpEtag,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'x-request-id': ctx.rid
  });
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
