/*
 * The games for those who play (docs/PHASE10-PLAN.md): a code and a name, no account.
 *
 *   GET  /v1/games/peek?code=            what the code opens: { title, kind, mode, phase, open }
 *   POST /v1/games/join { code, name, members? }   → { token, seat }
 *   POST /v1/games/screen { code, pin }            → { token }   the display screen, by the number the host's console shows
 *   GET  /v1/games/ws?code=              the socket (room.js); the token goes in its first message, never in the address
 *
 * A meeting's phones share one Wi-Fi address, so the limits per address are wide; the code and the room do the rest.
 */

import { ApiError, allowedOrigins } from '../lib/http.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { sha256 } from '../lib/hash.js';
import { requireGames, newToken, openSession, callRoom, stub, cleanDigits } from './access.js';

export async function gamesPeek(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.peek', clientIp(ctx.request), 120, 60);
  const s = await openSession(ctx.env, ctx.url.searchParams.get('code'));
  const { ok, ...look } = await callRoom(ctx.env, s.id, '/peek');
  return { code: s.code, ...look };
}

export async function gamesJoin(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.join', clientIp(ctx.request), 90, 60);
  const s = await openSession(ctx.env, ctx.body.code);
  const token = newToken('gp1');
  const { seat } = await callRoom(ctx.env, s.id, '/join', { name: ctx.body.name, members: ctx.body.members, hash: await sha256(token) });
  return { code: s.code, token, seat };
}

export async function gamesScreen(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.screen', clientIp(ctx.request), 15, 60);
  const s = await openSession(ctx.env, ctx.body.code);
  const token = newToken('gd1');
  await callRoom(ctx.env, s.id, '/pair', { pinHash: await sha256(s.id + '|' + cleanDigits(ctx.body.pin)), hash: await sha256(token) });
  return { code: s.code, token };
}

export async function gamesSocket(ctx) {
  // a browser always says where a socket comes from, and CORS does not guard sockets: checked here
  if (!allowedOrigins(ctx.env).includes(ctx.request.headers.get('origin') || '')) throw new ApiError('origin');
  if ((ctx.request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') throw new ApiError('bad', 'upgrade');
  await requireGames(ctx);
  await limit(ctx, 'games.ws', clientIp(ctx.request), 300, 60);
  const s = await openSession(ctx.env, ctx.url.searchParams.get('code'));
  return { __response: await stub(ctx.env, s.id).fetch(new Request('https://room/ws', { headers: ctx.request.headers })) };
}
