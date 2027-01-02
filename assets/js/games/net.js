/**
 * THE LIVE GAMES' LINE to the server (docs/PHASE10-PLAN.md): the small requests, and one socket per device that comes
 * back by itself. Every state the server sends is this device's whole view, so a phone that slept needs only to
 * reconnect: nothing is replayed and nothing is lost.
 */

import { bookApiUrl } from '../page/book-config.js';

const API = bookApiUrl();

/* a question's picture (worker/src/games/pics.js) */
export const picUrl = id => API + '/v1/games/pics/' + id;

export class GameError extends Error {
  constructor(code, message, more = {}) { super(message); this.code = code; Object.assign(this, more); }
}

export async function call(path, body, token) {
  let res, out;
  try {
    res = await fetch(API + '/v1/games' + path, {
      method: body ? 'POST' : 'GET', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    out = await res.json();
  }
  catch { throw new GameError('offline', 'النت مش واصل. جرّب تاني.'); }
  if (!out.ok) throw new GameError(out.code, out.message, { field: out.field });
  return out;
}

/**
 * connect({ code, token, onState(view), onLink('on' | 'off'), onGone('elsewhere' | 'gone') })
 *   → { act(action) → Promise, now() → the server's clock, close() }
 */
export function connect({ code, token, onState, onLink = () => {}, onGone = () => {} }) {
  const url = API.replace(/^http/, 'ws') + '/v1/games/ws?code=' + encodeURIComponent(code);
  const waiting = new Map();
  let ws = null, n = 0, tries = 0, timer = 0, beat = 0, heard = 0, over = false;
  let offset = 0, best = Infinity;          // the server's clock − ours, from the quickest answer

  function drop() {
    for (const w of waiting.values()) w.reject(new GameError('offline', 'النت قطع. بنرجّعك حالًا…'));
    waiting.clear();
  }

  function stop(why) {
    over = true;
    clearTimeout(timer);
    clearInterval(beat);
    drop();
    if (why) onGone(why);
  }

  function again() {
    if (over) return;
    clearTimeout(timer);
    timer = setTimeout(open, Math.min(8000, 400 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
  }

  function open() {
    clearTimeout(timer);
    if (over || (ws && ws.readyState < 2)) return;
    const mine = ws = new WebSocket(url);
    mine.onopen = () => {
      heard = Date.now();
      mine.send(JSON.stringify({ t: 'hello', token }));
      for (let i = 0; i < 4; i++) setTimeout(() => mine.readyState === 1 && mine.send(JSON.stringify({ t: 'sync', at: Date.now() })), i * 350);
    };
    mine.onmessage = event => {
      if (mine !== ws) return;
      heard = Date.now();
      if (event.data === 'pong') return;
      const m = JSON.parse(event.data);
      if (m.t === 'sync') {
        const trip = Date.now() - m.at;
        if (trip < best) { best = trip; offset = m.now + trip / 2 - Date.now(); }
        return;
      }
      if (m.t === 'state') {
        if (best === Infinity) offset = m.now - Date.now();
        tries = 0;
        onLink('on');
        onState(m.v);
        return;
      }
      const w = waiting.get(m.n);
      waiting.delete(m.n);
      if (!w) return;
      if (m.t === 'ok') w.resolve(); else w.reject(new GameError(m.code, m.message));
    };
    mine.onclose = event => {
      if (mine !== ws) return;
      ws = null;
      drop();
      if (event.code === 4001) return stop('elsewhere');
      if (event.code === 4003) return stop('gone');
      if (over) return;
      onLink('off');
      again();
    };
  }

  // a dead line looks open for minutes on a phone: silence after a ping means it is dead
  beat = setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - heard > 25000) { const dead = ws; dead.onclose({ code: 1006 }); dead.close(); return; }
    ws.send('ping');
  }, 10000);

  const wake = () => {
    if (over || document.visibilityState !== 'visible') return;
    tries = 0;
    if (!ws) open(); else if (ws.readyState === 1) ws.send('ping');
  };
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);
  addEventListener('pageshow', wake);
  open();

  return {
    now: () => Date.now() + offset,
    act(action) {
      if (!ws || ws.readyState !== 1) return Promise.reject(new GameError('offline', 'النت قطع. بنرجّعك حالًا…'));
      return new Promise((resolve, reject) => {
        waiting.set(++n, { resolve, reject });
        ws.send(JSON.stringify({ t: 'act', n, a: action }));
      });
    },
    close() { stop(''); if (ws) ws.close(); }
  };
}

/** What this device remembers (a seat, a host's sign-in); a private window simply forgets. */
export const keep = {
  get(key) { try { const v = JSON.parse(localStorage.getItem('athanasios.games.' + key)); return v && v.until > Date.now() ? v : null; } catch { return null; } },
  set(key, value, hours) { try { localStorage.setItem('athanasios.games.' + key, JSON.stringify({ ...value, until: Date.now() + hours * 3600e3 })); } catch { /* not kept */ } },
  drop(key) { try { localStorage.removeItem('athanasios.games.' + key); } catch { /* nothing kept */ } }
};

/** The screen stays lit while a game is on (asked again whenever the page comes back). */
export function stayAwake() {
  if (!('wakeLock' in navigator)) return;
  const ask = () => document.visibilityState === 'visible' && navigator.wakeLock.request('screen').catch(() => {});
  document.addEventListener('visibilitychange', ask);
  document.addEventListener('pointerdown', ask, { once: true });
  ask();
}
