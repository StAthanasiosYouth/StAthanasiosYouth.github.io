/*
 * The games for those who play (docs/PHASE10-PLAN.md): a code and a name. An account is never asked for;
 * a phone signed in to one may bring it, so the admin knows who played (rewards.js).
 *
 *   GET  /v1/games/peek?code=            what the code opens: { title, kind, mode, phase, open }
 *   POST /v1/games/join { code, name, members?, mine? }   → { token, seat }   mine: with this phone's signed-in account
 *   POST /v1/games/with { code, team }             → { team }   a signed-in member of a team that plays from another phone
 *   POST /v1/games/screen { code, pin }            → { token }   the display screen, by the number the host's console shows
 *   GET  /v1/games/ws?code=              the socket (room.js); the token goes in its first message, never in the address
 *
 * A meeting's phones share one Wi-Fi address, so the limits per address are wide; the code and the room do the rest.
 */

import { ApiError, allowedOrigins } from '../lib/http.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { sha256 } from '../lib/hash.js';
import { gate } from '../account/routes.js';
import { requireAccount } from '../account/session.js';
import { requireGames, newToken, openSession, callRoom, stub, cleanDigits } from './access.js';

export async function gamesPeek(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.peek', clientIp(ctx.request), 300, 60);
  const s = await openSession(ctx.env, ctx.url.searchParams.get('code'));
  const { ok, ...look } = await callRoom(ctx.env, s.id, '/peek');
  return { code: s.code, ...look };
}

export async function gamesJoin(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.join', clientIp(ctx.request), 90, 60);
  const s = await openSession(ctx.env, ctx.body.code);
  // a sign-in that ended is no reason to keep someone out of the game: they play by their name alone
  const person = ctx.body.mine === true ? await requireAccount(ctx, await gate(ctx)).then(r => r.account.id, err => { if (err instanceof ApiError) return null; throw err; }) : null;
  const token = newToken('gp1');
  const { seat } = await callRoom(ctx.env, s.id, '/join', { name: ctx.body.name, members: ctx.body.members, person, hash: await sha256(token) });
  return { code: s.code, token, seat };
}

export async function gamesWith(ctx) {
  await requireGames(ctx);
  await limit(ctx, 'games.with', clientIp(ctx.request), 200, 60);       // a whole hall is one address
  const { account } = await requireAccount(ctx, await gate(ctx));
  const s = await openSession(ctx.env, ctx.body.code);
  const { team } = await callRoom(ctx.env, s.id, '/with', { team: ctx.body.team, person: account.id });
  return { team };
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
