/*
 * The games' shared engine (docs/PHASE10-PLAN.md; BACKEND-MIGRATION §22.3.2): one live session's rules, and nothing
 * about sockets or storage, so every path of it is tested in plain Node. room.js (the Durable Object) keeps a `room`
 * made here, feeds it actions and sends each device its own view.
 *
 *   roles   host · display · player. A device holds a token; the room keeps only its SHA-256 (room.tokens).
 *           The role comes from the token, never from what a message says, and is checked on every action.
 *   views   view(room, who) is the ONLY thing that leaves for a device. A game gives one view per role: a secret
 *           (an answer, a hidden role, who voted for whom) is simply not in the view of a device that may not see it.
 *   time    the server's clock only: one named timer per room. A late action meets a timer that already rang.
 *
 * A game is a module (kinds/*.js):
 *   { kind, label, teams, lateJoin, check(content) → [errors], facts(content) → {…}, start(g), act(g, who, a), ring(g, name),
 *     view(g, who) → object, result(g) → object, left?(g, seat) }
 * with g = { room, content, settings, mod, now, rand, seats, timer(name, ms), stopTimer(), finish() }.
 */

import { ApiError } from '../lib/http.js';
import { cleanName, nameKey } from '../admin/me.js';

export const MAX_SEATS = 40;           // §22.3.1 expects 10–20
export const NAME_MAX = 24;
export const MEMBERS_MAX = 12;
export const IDLE_END_MS = 6 * 3600 * 1000;     // a session nobody touches ends by itself
export const PURGE_MS = 24 * 3600 * 1000;       // an ended room is forgotten (its result stays in D1)
const HOST_TOKENS = 3;
const DISPLAY_TOKENS = 4;

export const PIC = /^[0-9a-f]{64}$/;              // a question's picture: the SHA-256 of its bytes (pics.js)
export const no = (message, code = 'not_allowed') => new ApiError(code, 'games', { message });

export function createRoom({ id, code, kind, title, settings, hostId, now }) {
  return {
    v: 1, id, code, kind, title, hostId, settings, phase: 'lobby', paused: false,
    createdMs: now, startedMs: 0, endedMs: 0, touchedMs: now,
    tokens: {}, seats: [], nextSeat: 1, mod: null, timer: null, result: null, archived: false
  };
}

const seatOf = (room, id) => room.seats.find(s => s.id === id) || null;

function env(room, module, content, now, rand) {
  return {
    room, content, settings: room.settings, now, rand,
    get mod() { return room.mod; },
    set mod(v) { room.mod = v; },
    seats: room.seats,
    timer(name, ms) { room.timer = { name, endsMs: now + ms, leftMs: 0 }; },
    stopTimer() { room.timer = null; },
    finish() { finish(room, module, content, now, rand); }
  };
}

function finish(room, module, content, now, rand) {
  if (room.phase === 'ended') return;
  room.result = room.mod ? module.result(env(room, module, content, now, rand)) : null;
  room.phase = 'ended';
  room.paused = false;
  room.timer = null;
  room.endedMs = now;
}

/* ---------- who ---------- */

/* a new token for the host's console or the display screen; the oldest of the same role goes when there are too many */
export function addToken(room, role, hash, now) {
  const mine = Object.entries(room.tokens).filter(([, t]) => t.role === role).sort((a, b) => a[1].at - b[1].at);
  const keep = role === 'host' ? HOST_TOKENS : DISPLAY_TOKENS;
  const gone = mine.slice(0, Math.max(0, mine.length - keep + 1)).map(([h]) => h);
  gone.forEach(h => { delete room.tokens[h]; });
  room.tokens[hash] = { role, at: now };
  return gone;
}

export function who(room, hash) {
  const t = Object.prototype.hasOwnProperty.call(room.tokens, hash) ? room.tokens[hash] : null;
  if (!t) return null;
  if (t.role !== 'player') return { role: t.role };
  return seatOf(room, t.seat) ? { role: 'player', seat: t.seat } : null;
}

/* a name only, no account (§22.3.1). team: the team's name + its members' names, once. → the seat */
export function join(room, module, { name, members, person }, hash, now) {
  if (room.phase === 'ended') throw no('الجلسة دي خلصت.', 'closed');
  if (room.phase === 'live' && !module.lateJoin) throw no('اللعبة بدأت خلاص. استنى الجلسة الجاية.', 'closed');
  if (room.seats.length >= MAX_SEATS) throw no('العدد كمل في الجلسة دي.', 'full');
  const team = room.settings.mode === 'team';
  const clean = cleanName(name);
  if (clean.length < 2 || clean.length > NAME_MAX) throw new ApiError('invalid', 'name', { field: 'name', message: team ? 'اكتب اسم الفريق (من حرفين لـ٢٤).' : 'اكتب اسمك (من حرفين لـ٢٤).' });
  const key = nameKey(clean);
  if (!key || !/[\p{L}\p{N}]/u.test(clean)) throw new ApiError('invalid', 'name', { field: 'name', message: 'الاسم لازم يكون فيه حروف.' });
  if (room.seats.some(s => nameKey(s.name) === key)) throw new ApiError('conflict', 'name taken', { field: 'name', message: 'الاسم ده موجود في الجلسة. زوّد حرف أو اسم تاني.' });
  let people = [];
  if (team) {
    people = (Array.isArray(members) ? members : []).slice(0, MEMBERS_MAX).map(m => cleanName(m).slice(0, NAME_MAX)).filter(m => m.length >= 2);
  }
  const seat = { id: 'p' + room.nextSeat++, name: clean, members: people, joinedMs: now };
  room.seats.push(seat);
  if (person) sit(room, seat, person);
  room.tokens[hash] = { role: 'player', seat: seat.id, at: now };
  room.touchedMs = now;
  return seat;
}

/* an account is in one seat, the last it chose. No view ever shows it: only the admin reads it, after the game */
function sit(room, seat, person) {
  for (const s of room.seats) if (s.people) s.people = s.people.filter(p => p !== person);
  seat.people = [...(seat.people || []), person];
}

/* a member of a team that plays from another phone says so with their own account */
export function joinTeam(room, { team, person }) {
  const seat = seatOf(room, String(team || ''));
  if (room.phase === 'ended') throw no('الجلسة دي خلصت.', 'closed');
  if (room.settings.mode !== 'team' || !seat) throw no('الفريق ده مش موجود.', 'not_found');
  if ((seat.people || []).length >= MEMBERS_MAX && !seat.people.includes(person)) throw no('العدد كمل في الفريق ده.', 'full');
  sit(room, seat, person);
  return seat;
}

/* ---------- time ---------- */

/* rings the timer if its moment passed. → did anything change */
export function due(room, module, content, now, rand) {
  if (room.phase === 'live' && !room.paused && room.timer && room.timer.endsMs <= now) {
    const { name } = room.timer;
    room.timer = null;
    module.ring(env(room, module, content, now, rand), name);
    return true;
  }
  if (room.phase !== 'ended' && room.touchedMs + IDLE_END_MS <= now) {
    finish(room, module, content, now, rand);
    return true;
  }
  return false;
}

/* when the room must wake by itself next */
export function nextWake(room) {
  if (room.phase === 'ended') return room.endedMs + PURGE_MS;
  const idle = room.touchedMs + IDLE_END_MS;
  return room.timer && !room.paused ? Math.min(room.timer.endsMs, idle) : idle;
}

/* ---------- actions ---------- */

const HOST_ACTIONS = {
  start(g, module) {
    if (g.room.phase !== 'lobby') throw no('اللعبة بدأت خلاص.');
    const min = module.minSeats || 1;
    if (g.seats.length < min) throw no(min === 1 ? 'لسه محدش دخل.' : 'اللعبة محتاجة ' + min + ' على الأقل.');
    g.room.phase = 'live';
    g.room.qr = false;
    g.room.startedMs = g.now;
    module.start(g);
  },
  /* the way in, large on the projector, and small again */
  qr(g, module, a) {
    if (g.room.phase === 'ended') throw no('الجلسة خلصت.');
    g.room.qr = a.on === true;
  },
  end(g) {
    if (g.room.phase === 'ended') throw no('الجلسة خلصت خلاص.');
    g.finish();
  },
  /* the projector's sound, on and off */
  sound(g, module, a) { g.room.mute = a.on !== true; },
  pause(g) {
    if (g.room.phase !== 'live' || g.room.paused) throw no('مفيش حاجة تقف دلوقتي.');
    g.room.paused = true;
    if (g.room.timer) g.room.timer = { ...g.room.timer, leftMs: Math.max(0, g.room.timer.endsMs - g.now) };
  },
  resume(g) {
    if (!g.room.paused) throw no('اللعبة شغالة أصلًا.');
    g.room.paused = false;
    if (g.room.timer) g.room.timer = { ...g.room.timer, endsMs: g.now + g.room.timer.leftMs, leftMs: 0 };
  },
  extend(g, module, a) {
    const s = Number(a.seconds);
    if (!g.room.timer) throw no('مفيش وقت شغال دلوقتي.');
    if (!Number.isInteger(s) || s < 5 || s > 600) throw no('المدة مش مفهومة.', 'invalid');
    g.room.timer.addedMs = (g.room.timer.addedMs || 0) + s * 1000;
    if (g.room.paused) g.room.timer.leftMs += s * 1000; else g.room.timer.endsMs += s * 1000;
  },
  remove(g, module, a) {
    const i = g.seats.findIndex(s => s.id === a.seat);
    if (i < 0) throw no('اللاعب ده مش موجود.', 'not_found');
    const [seat] = g.seats.splice(i, 1);
    for (const [h, t] of Object.entries(g.room.tokens)) if (t.seat === seat.id) delete g.room.tokens[h];
    if (g.room.phase === 'live' && module.left) module.left(g, seat);
  }
};

/* one action from one device. Throws ApiError and changes nothing when it may not happen. */
export function act(room, module, content, me, action, now, rand) {
  if (!me) throw new ApiError('session');
  const a = action && typeof action === 'object' && !Array.isArray(action) ? action : {};
  const type = String(a.type || '');
  if (me.role === 'display' && type !== 'qr') throw new ApiError('denied', 'display', { message: 'شاشة العرض للفرجة بس.' });
  const g = env(room, module, content, now, rand);
  if (Object.prototype.hasOwnProperty.call(HOST_ACTIONS, type)) {
    if (me.role !== 'host' && me.role !== 'display') throw new ApiError('denied', 'host only', { message: 'ده للخادم اللي بيدير اللعبة بس.' });
    HOST_ACTIONS[type](g, module, a);
  } else {
    if (room.phase !== 'live') throw no(room.phase === 'lobby' ? 'اللعبة لسه ما بدأتش.' : 'الجلسة خلصت.');
    if (room.paused) throw no('اللعبة واقفة شوية.');
    module.act(g, me, { ...a, type });
    if (me.role === 'host') room.qr = false;       // the game went on: it does not stay under the code
  }
  room.touchedMs = now;
}

/* ---------- views ---------- */

/* what this device may know now. online: the seats with an open connection (the host's list only). */
export function view(room, module, content, me, { online = new Set(), now = 0 } = {}) {
  const g = env(room, module, content, now, null);
  const out = {
    phase: room.phase, kind: room.kind, title: room.title, code: room.code, mode: room.settings.mode, paused: room.paused,
    players: room.seats.length, ...(room.settings.look ? { look: room.settings.look, frame: room.settings.frame } : {}),
    timer: room.timer ? { name: room.timer.name, endsMs: room.paused ? 0 : room.timer.endsMs, leftMs: room.paused ? room.timer.leftMs : 0 } : null
  };
  if (me.role !== 'player') { out.qr = !!room.qr && room.phase !== 'ended'; out.sound = !room.mute; }
  if (me.role === 'host') out.seats = room.seats.map(s => ({ id: s.id, n: Number(s.id.slice(1)), name: s.name, members: s.members, online: online.has(s.id), ...(room.settings.mode === 'team' ? { with: (s.people || []).length } : {}) }));
  if (me.role === 'display') out.seats = room.seats.map(s => ({ n: Number(s.id.slice(1)), name: s.name }));
  if (me.role === 'player') {
    const s = seatOf(room, me.seat);
    out.me = { n: Number(s.id.slice(1)), name: s.name, members: s.members, ...(room.settings.mode === 'team' ? { with: (s.people || []).length } : {}) };
  }
  out.game = room.mod ? module.view(g, me) : null;
  return out;
}
