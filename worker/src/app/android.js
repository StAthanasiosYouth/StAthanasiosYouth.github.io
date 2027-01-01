/*
 * The Android app's own versions (docs/APP-PLAN.md part 10): what the newest one is, and its files, from R2 (binding FILMS,
 * under app/android/). Written there by mobile/tool/release.mjs, never by a request.
 *
 * GET /v1/app/latest       → { code, name, min, kind, news, files }; code 0 when none was given out. Kept a minute.
 * GET /app/android/:file   → an APK or a patch, with Range (a cut download goes on) and `immutable`: a name holds its own version.
 */

import { ApiError } from '../lib/http.js';

const NAME = /^[a-z0-9][a-z0-9._-]{0,90}\.(apk|patch)$/;
const KEY = 'app/android/';

export async function appLatest(ctx) {
  const got = await ctx.env.FILMS.get(KEY + 'latest.json');
  let m = null;
  try { m = got && JSON.parse(await new Response(got.body).text()); } catch { /* a broken file is no version */ }
  return { ...(Number.isInteger(m?.code) ? m : { code: 0 }), __cache: 'public, max-age=60' };
}

export async function appFile(ctx) {
  const { file } = ctx.params;
  if (!NAME.test(file) || file.includes('..')) throw new ApiError('notfound');
  const obj = await ctx.env.FILMS.get(KEY + file, { range: ctx.request.headers });
  if (!obj?.body) throw new ApiError('notfound');
  const apk = file.endsWith('.apk');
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
