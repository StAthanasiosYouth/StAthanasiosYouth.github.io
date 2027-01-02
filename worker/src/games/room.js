/*
 * GameRoom: one Durable Object per live session (docs/PHASE10-PLAN.md). It holds the sockets and the storage; every rule
 * is the engine's (engine.js). Hibernation: between messages nothing runs and nothing is billed; what must live is in
 * storage ('room', 'content'), and each socket carries its own token's hash.
 *
 * Reached only through the Worker (games/public.js, host.js, admin.js):
 *   POST /create /join /with /ticket /pair /end /drop-host     JSON in, JSON out ({ ok } or { ok: false, code, … })
 *   GET  /peek                                     what a person who typed the code may know before joining
 *   GET  /ws                                       the socket. First message: { t: 'hello', token }
 *
 * From a device:  { t: 'act', n, a: { type, … } } · { t: 'sync', at } · 'ping'
 * To a device:    { t: 'state', now, v } (its own view, whole, only when it changed) · { t: 'ok', n } ·
 *                 { t: 'err', n, code, message } · { t: 'sync', at, now } · 'pong'
 * Closed with:    4001 opened elsewhere · 4003 not (or no longer) a member of this session · 4008 too many messages
 */

import { ApiError } from '../lib/http.js';
import { sha256 } from '../lib/hash.js';
import { logLine } from '../lib/log.js';
import { kindOf } from './kinds/index.js';
import { createRoom, addToken, who, join, due, nextWake, act, view, joinTeam } from './engine.js';

const MAX_MESSAGE = 8 * 1024;
const BURST = 20;                 // messages a socket may send in a 2 s window
const HELLO_SOCKETS = 80;         // sockets in all, known and not yet known
const PIN_MS = 10 * 60 * 1000;
const PIN_TRIES = 5;
const RETRY_MS = 30 * 1000;

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.room = null;
    this.content = null;
    this.sent = new WeakMap();    // socket → the last view it got, as text
    this.rate = new WeakMap();
    if (state.setWebSocketAutoResponse && typeof WebSocketRequestResponsePair !== 'undefined') {
      state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
  }

  get module() { return kindOf(this.room.kind); }

  async load() {
    if (this.room) return this.room;
    const got = await this.state.storage.get(['room', 'content']);
    if (!this.room) { this.room = got.get('room') || null; this.content = got.get('content') || null; }
    return this.room;
  }

  /* after every change: keep it, send each device what changed for it, and set the next wake */
  async settle(now = Date.now()) {
    await this.state.storage.put('room', this.room);
    this.broadcast(now);
    if (this.room.phase === 'ended' && !this.room.archived) await this.archive();
    const at = this.room.phase === 'ended' && !this.room.archived ? Date.now() + RETRY_MS : nextWake(this.room);
    await this.state.storage.setAlarm(at);
  }

  /* the result goes to D1 once; a failed write is tried again by the alarm */
  async archive() {
    const r = this.room;
    try {
      const db = this.env.DB;
      await db.batch([
        db.prepare("UPDATE game_sessions SET status = 'ended', ended_ms = ?, started_ms = ?, players = ?, result = ? WHERE id = ?")
          .bind(r.endedMs, r.startedMs || null, r.seats.length, r.result ? JSON.stringify(r.result) : null, r.id),
        ...(r.result ? r.seats.flatMap(s => (s.people || []).map(p => db.prepare("INSERT OR IGNORE INTO game_people (session_id, participant_id, seat, via, at_ms) VALUES (?, ?, ?, 'phone', ?)").bind(r.id, p, s.id, r.endedMs))) : [])
      ]);
      r.archived = true;
      await this.state.storage.put('room', r);
    } catch (err) {
      logLine({ lvl: 'warn', msg: 'games archive failed', id: r.id, err: String(err && err.message).slice(0, 200) });
    }
  }

  /* ---------- sockets ---------- */

  sockets() { return this.state.getWebSockets(); }

  me(ws) {
    const at = ws.deserializeAttachment();
    return at && at.hash ? who(this.room, at.hash) : null;
  }

  online() {
    const on = new Set();
    for (const ws of this.sockets()) {
      if (ws.readyState !== undefined && ws.readyState !== 1) continue;
      const me = this.me(ws);
      if (me && me.seat) on.add(me.seat);
    }
    return on;
  }

  broadcast(now) {
    const online = this.online();
    for (const ws of this.sockets()) {
      const at = ws.deserializeAttachment();
      if (!at || !at.hash) continue;                       // has not said who it is
      const me = who(this.room, at.hash);
      if (!me) { this.close(ws, 4003, 'gone'); continue; }   // removed by the host, or its link was replaced
      this.sendView(ws, me, online, now);
    }
  }

  sendView(ws, me, online, now) {
    const v = JSON.stringify(view(this.room, this.module, this.content, me, { online, now }));
    if (this.sent.get(ws) === v) return;
    this.sent.set(ws, v);
    this.send(ws, '{"t":"state","now":' + now + ',"v":' + v + '}');
  }

  send(ws, text) {
    try { ws.send(typeof text === 'string' ? text : JSON.stringify(text)); } catch { /* it is closing */ }
  }

  close(ws, code, reason) {
    try { ws.serializeAttachment(null); ws.close(code, reason); } catch { /* closed already */ }
  }

  async webSocketMessage(ws, raw) {
    if (!await this.load()) return this.close(ws, 4003, 'gone');
    const now = Date.now();
    const w = this.rate.get(ws);
    if (w && now - w.from < 2000) { if (++w.n > BURST) return this.close(ws, 4008, 'rate'); } else this.rate.set(ws, { from: now, n: 1 });
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return this.close(ws, 4008, 'size');
    let m = null;
    try { m = JSON.parse(raw); } catch { /* answered below */ }
    if (!m || typeof m !== 'object') return this.send(ws, { t: 'err', n: null, code: 'bad', message: 'الطلب مش مفهوم.' });

    if (m.t === 'sync') return this.send(ws, { t: 'sync', at: Number(m.at) || 0, now: Date.now() });
    if (m.t === 'hello') return this.hello(ws, String(m.token || ''), now);
    if (m.t !== 'act') return;

    const me = this.me(ws);
    if (!me) return this.close(ws, 4003, 'gone');
    const n = Number.isInteger(m.n) ? m.n : null;
    let changed = false;
    try {
      changed = due(this.room, this.module, this.content, now, rand);   // what the clock already decided comes first
      const before = structuredClone(this.room);
      try { act(this.room, this.module, this.content, me, m.a, now, rand); } catch (err) { this.room = before; throw err; }
      changed = true;
      this.send(ws, { t: 'ok', n });
    } catch (err) {
      if (!(err instanceof ApiError)) logLine({ lvl: 'error', msg: 'games act', kind: this.room.kind, err: String(err && err.stack).slice(0, 400) });
      this.send(ws, { t: 'err', n, code: err instanceof ApiError ? err.code : 'error', message: (err.extra && err.extra.message) || 'حصلت مشكلة. جرّب تاني.' });
    }
    if (changed) await this.settle(now);
  }

  async hello(ws, token, now) {
    const hash = await sha256(token);
    const me = who(this.room, hash);
    if (!me) return this.close(ws, 4003, 'unknown');
    if (me.role === 'player') {
      // one phone per seat: the newest connection is the seat's (a screen that slept comes back this way)
      for (const other of this.sockets()) {
        if (other === ws) continue;
        const at = other.deserializeAttachment();
        if (at && at.hash === hash) this.close(other, 4001, 'elsewhere');
      }
    }
    ws.serializeAttachment({ hash });
    this.sent.delete(ws);
    if (due(this.room, this.module, this.content, now, rand)) return this.settle(now);
    this.broadcast(now);
  }

  async webSocketClose(ws) {
    try { ws.serializeAttachment(null); ws.close(1000); } catch { /* closed already */ }
    if (await this.load()) this.broadcast(Date.now());
  }

  webSocketError(ws) { return this.webSocketClose(ws); }

  async alarm() {
    if (!await this.load()) return;
    const now = Date.now();
    if (this.room.phase === 'ended' && this.room.archived && nextWake(this.room) <= now) {
      for (const ws of this.sockets()) this.close(ws, 4003, 'over');
      this.room = null;
      this.content = null;
      await this.state.storage.deleteAll();
      return;
    }
    due(this.room, this.module, this.content, now, rand);
    await this.settle(now);
  }

  /* ---------- the Worker's calls ---------- */

  async fetch(request) {
    const path = new URL(request.url).pathname;
    try {
      await this.load();
      if (path === '/ws') return this.open(request);
      const body = request.method === 'POST' ? await request.json() : {};
      const call = CALLS[path];
      if (!call) throw new ApiError('notfound');
      if (!this.room && path !== '/create') throw new ApiError('not_found', 'room', { message: 'الجلسة دي مش موجودة أو خلصت.' });
      return Response.json({ ok: true, ...(await call.call(this, body, Date.now())) });
    } catch (err) {
      if (!(err instanceof ApiError)) logLine({ lvl: 'error', msg: 'games room', path, err: String(err && err.stack).slice(0, 400) });
      return Response.json({ ok: false, code: err instanceof ApiError ? err.code : 'error', extra: err.extra || null });
    }
  }

  open(request) {
    if ((request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') throw new ApiError('bad', 'upgrade');
    if (!this.room) throw new ApiError('not_found', 'room');
    if (this.sockets().length >= HELLO_SOCKETS) throw new ApiError('full');
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}

const CALLS = {
  async '/create'(b, now) {
    if (this.room) throw new ApiError('conflict');
    this.content = b.content;
    this.room = createRoom({ ...b.session, now });
    await this.state.storage.put('content', this.content);
    await this.settle(now);
    return {};
  },

  async '/peek'() {
    const r = this.room;
    return { title: r.title, kind: r.kind, mode: r.settings.mode, look: r.settings.look, frame: r.settings.frame, phase: r.phase, open: r.phase === 'lobby' || (r.phase === 'live' && !!this.module.lateJoin),
      ...(r.settings.mode === 'team' && r.phase !== 'ended' ? { teams: r.seats.map(s => ({ id: s.id, name: s.name })) } : {}) };
  },

  async '/join'(b, now) {
    const seat = join(this.room, this.module, b, b.hash, now);
    await this.settle(now);
    return { seat: { name: seat.name, members: seat.members } };
  },

  async '/with'(b, now) {
    const seat = joinTeam(this.room, b);
    await this.settle(now);
    return { team: seat.name };
  },

  /* the console's or a screen's token; role display + pin: a number typed on the screen instead (used once) */
  async '/ticket'(b, now) {
    if (b.pinHash) this.room.pin = { hash: b.pinHash, untilMs: now + PIN_MS, left: PIN_TRIES };
    else addToken(this.room, b.role, b.hash, now);
    await this.settle(now);
    return {};
  },

  async '/pair'(b, now) {
    const pin = this.room.pin;
    const good = pin && pin.untilMs > now && pin.left > 0 && pin.hash === b.pinHash;
    if (good) { delete this.room.pin; addToken(this.room, 'display', b.hash, now); } else if (pin) pin.left--;
    await this.settle(now);
    if (!good) throw new ApiError('expired', 'pin', { message: 'رقم الشاشة غلط أو انتهى. هات رقم جديد من لوحة الخادم.' });
    return {};
  },

  /* the host's account was stopped or its password reset: its consoles close; the session itself stays for another host */
  async '/drop-host'(b, now) {
    for (const [h, t] of Object.entries(this.room.tokens)) if (t.role === 'host') delete this.room.tokens[h];
    await this.settle(now);
    return {};
  },

  async '/end'(b, now) {
    if (this.room.phase !== 'ended') act(this.room, this.module, this.content, { role: 'host' }, { type: 'end' }, now, rand);
    await this.settle(now);
    return {};
  }
};
