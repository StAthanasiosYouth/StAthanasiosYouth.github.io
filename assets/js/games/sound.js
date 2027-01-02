/**
 * The projector's sound, for every game (docs/PHASE10-PLAN.md). Only the projector plays: the phones and the console's
 * small copy are silent. A game says what to play for a change of view (kind.hear); the host turns it on and off.
 * The files: assets/audio/games/, made with earshot, free to use.
 */
const ONCE = ['join', 'start', 'ask', 'tick', 'right', 'scores', 'win', 'cheer'];
const LOOPS = { lobby: 22.857, think: 16 };       // seconds; each file carries a little more, so the seam is exact
const LEVEL = { join: .5, tick: .7, scores: .7, cheer: .6, lobby: .8, think: .9 };

export function speaker(onState = () => {}) {
  const ctx = new AudioContext(), out = ctx.createGain(), files = {};
  out.connect(ctx.destination);
  for (const name of [...ONCE, ...Object.keys(LOOPS)]) files[name] = fetch(new URL(`../../audio/games/${name}.mp3`, import.meta.url)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(b => ctx.decodeAudioData(b)).catch(() => null);
  const wake = () => { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ctx.addEventListener('statechange', () => onState(ctx.state === 'running'));
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  wake();
  let now = null, on = true;
  const source = (name, buffer, to) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(to).connect(out); to.gain.value = LEVEL[name] || 1; return s; };
  return {
    /* a browser that waits for a press keeps nothing for later: an old sound must not come after its moment */
    play(name, wait = 0) { files[name]?.then(b => { if (b && on && ctx.state === 'running') source(name, b, ctx.createGain()).start(ctx.currentTime + wait); }); },
    loop(name) {
      if (now && now.name === name) return;
      const old = now, mine = now = name ? { name, gain: ctx.createGain(), s: null } : null;
      if (old && old.s) { old.gain.gain.setTargetAtTime(0, ctx.currentTime, .18); old.s.stop(ctx.currentTime + 1.2); }
      if (mine) files[name].then(b => {
        if (!b || now !== mine) return;
        mine.s = source(name, b, mine.gain);
        Object.assign(mine.s, { loop: true, loopStart: .1, loopEnd: .1 + LOOPS[name] });
        mine.s.start();
      });
    },
    set(yes) { if (on !== yes) { on = yes; out.gain.setTargetAtTime(yes ? 1 : 0, ctx.currentTime, .08); } },
    get state() { return { running: ctx.state === 'running', on, loop: now && now.name }; }
  };
}

/** hears the views one after the other: ear(view, kind). The clock's last five seconds are ticked from here. */
export function ears(out, now) {
  let last = null, ticked = 0;
  setInterval(() => {
    const t = last && last.phase === 'live' && !last.paused && last.timer && last.timer.name === 'ask' ? last.timer.endsMs - now() : 0, s = Math.ceil(t / 1000);
    if (t > 0 && s <= 5 && s !== ticked) out.play('tick');
    ticked = t > 0 ? s : 0;
  }, 100);
  return (v, kind) => {
    const was = last;
    last = v;
    out.set(v.sound !== false);
    if (v.phase === 'lobby') { out.loop('lobby'); if (was && v.players > was.players) out.play('join'); return; }
    const heard = v.phase === 'live' && kind.hear ? kind.hear(was && was.phase === 'live' ? was.game : null, v.game) : {};
    out.loop(v.paused ? null : heard.loop || null);
    if (!was) return;                                       // the page was opened again in the middle
    if (was.phase === 'lobby' && v.phase === 'live') out.play('start');
    for (const [name, wait] of heard.play || []) out.play(name, wait);
  };
}
