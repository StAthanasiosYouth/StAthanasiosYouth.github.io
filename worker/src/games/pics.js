/*
 * The pictures of the games' questions (docs/PHASE10-PLAN.md), in the private media bucket under games/.
 *   POST /v1/admin/games/pics (raw image)   games.edit   → { pic }
 *   GET  /v1/games/pics/:id                 public while the games are on
 * A picture's id is the SHA-256 of its bytes: it never changes, so a published game is as frozen as its words, and the
 * address cannot be guessed. A phone is given it only when its owner may read the question (the kind's view()).
 */
import { ApiError, corsHeaders } from '../lib/http.js';
import { limit } from '../lib/ratelimit.js';
import { sha256Bytes } from '../lib/hash.js';
import { sniffImage } from '../lib/image.js';
import { PIC } from './engine.js';
import { requireGamesAdmin } from './access.js';

export const PIC_MAX_BYTES = 400 * 1024;
const SIDE = { min: 64, max: 1600 }, PREFIX = 'games/', ORPHAN_AGE_MS = 48 * 3600 * 1000;

const store = env => { if (!env.MEDIA) throw new ApiError('disabled', 'MEDIA not bound'); return env.MEDIA; };

export async function adminGamePic(ctx) {
  await requireGamesAdmin(ctx);
  await limit(ctx, 'games.pics', ctx.actor.email, 120, 3600);
  const bytes = new Uint8Array(ctx.raw), image = sniffImage(bytes);
  const fit = n => n >= SIDE.min && n <= SIDE.max;
  if (!image || !fit(image.width) || !fit(image.height)) throw new ApiError('invalid', 'pic', { message: 'الصورة دي مش نافعة. جرّب صورة تانية.', field: 'pic' });
  const pic = await sha256Bytes(bytes);
  await store(ctx.env).put(PREFIX + pic, bytes, { httpMetadata: { contentType: image.mime } });
  return { pic };
}

export async function gamesPic(ctx) {
  await requireGamesAdmin(ctx);
  const obj = PIC.test(ctx.params.id) ? await store(ctx.env).get(PREFIX + ctx.params.id) : null;
  if (!obj) throw new ApiError('not_found', 'pic');
  return { __response: new Response(obj.body, { headers: {
    ...corsHeaders(ctx.request, ctx.env), 'content-type': obj.httpMetadata.contentType, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'cross-origin', 'referrer-policy': 'no-referrer', 'cache-control': 'public, max-age=31536000, immutable', 'x-request-id': ctx.rid
  } }) };
}

/* the daily cleanup: a picture no draft and no published version names any more */
export async function sweepPics(env, { now = Date.now() } = {}) {
  if (!env.MEDIA) return { orphans: 0 };
  const orphans = [];
  let cursor;
  do {
    const page = await env.MEDIA.list({ prefix: PREFIX, limit: 1000, cursor });
    for (const o of page.objects) {
      if (now - new Date(o.uploaded).getTime() < ORPHAN_AGE_MS) continue;
      const id = o.key.slice(PREFIX.length);
      const used = await env.DB.prepare('SELECT 1 FROM games WHERE instr(draft, ?) UNION ALL SELECT 1 FROM game_snapshots WHERE instr(content, ?) LIMIT 1').bind(id, id).first();
      if (!used) orphans.push(o.key);
    }
    cursor = page.truncated ? page.cursor : null;
  } while (cursor && orphans.length < 1000);
  if (orphans.length) await env.MEDIA.delete(orphans.slice(0, 1000));
  return { orphans: orphans.length };
}
