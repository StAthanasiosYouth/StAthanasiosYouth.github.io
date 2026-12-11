/* Ordis "voice" — no words: the sweet chirps a small companion robot makes.
   Every sound is a short melodic phrase of soft FM sine chirps (glassy, round),
   with a touch of echo, never buzzy or harsh. Synthesized, no files.
   Site rules (DESIGN.md › Sound): same on/off as the 🔇/🔊 button
   (localStorage 'athanasios.sound'), nothing before the first gesture,
   soft master (0.12), never in a hidden tab, each kind throttled.
   On the site this should share the AudioContext from assets/js/sound.js. */
(function () {
  const KEY = 'athanasios.sound';
  let ctx = null, bus = null, live = 0;
  const last = {};

  function enabled() {
    try { const s = localStorage.getItem(KEY); if (s) return s === 'on'; } catch {}
    return true;
  }
  function setEnabled(on) { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} if (on) audio(); }

  function audio() {
    const act = navigator.userActivation;
    try {
      if (!ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A || (act && !act.hasBeenActive)) return null;
        ctx = new A();
        const master = ctx.createGain(); master.gain.value = 0.12;
        const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200;
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
        // a small room: short echo so chirps feel round, not dry
        const delay = ctx.createDelay(); delay.delayTime.value = 0.085;
        const fb = ctx.createGain(); fb.gain.value = 0.22;
        const wet = ctx.createGain(); wet.gain.value = 0.18;
        bus = ctx.createGain();
        bus.connect(soft); soft.connect(master);
        soft.connect(delay); delay.connect(fb).connect(delay); delay.connect(wet).connect(master);
        master.connect(comp).connect(ctx.destination);
      }
      if (ctx.state === 'suspended' && (!act || act.hasBeenActive)) ctx.resume();
    } catch { ctx = null; }
    return ctx;
  }
  const wake = () => { if (enabled() && audio()) ['pointerdown', 'keydown', 'touchend'].forEach(t => removeEventListener(t, wake, true)); };
  ['pointerdown', 'keydown', 'touchend'].forEach(t => addEventListener(t, wake, true));

  /* one chirp: a sine carrier with a gentle FM shimmer (ratio 2 = glassy robot timbre)
     f0 → f1 glide, optional vibrato, smooth envelope */
  function chirp(at, dur, f0, f1 = f0, { gain = .32, fm = .35, ratio = 2, vib = 0, vibRate = 8, curve = 'exp' } = {}) {
    const t = ctx.currentTime + at, end = t + dur;
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), modG = ctx.createGain(), env = ctx.createGain();
    car.type = 'sine'; mod.type = 'sine';
    car.frequency.setValueAtTime(f0, t); mod.frequency.setValueAtTime(f0 * ratio, t);
    if (f1 !== f0) {
      const ramp = curve === 'lin' ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime';
      car.frequency[ramp](f1, end); mod.frequency[ramp](f1 * ratio, end);
    }
    modG.gain.setValueAtTime(f0 * fm, t); modG.gain.exponentialRampToValueAtTime(Math.max(1, f1 * fm * .4), end);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vibRate; lg.gain.value = vib; l.connect(lg); lg.connect(car.frequency); lg.connect(mod.frequency); l.start(t); l.stop(end + .05); }
    const a = Math.min(.02, dur * .25);
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + a);
    env.gain.setValueAtTime(gain, Math.max(t + a, end - dur * .35));
    env.gain.exponentialRampToValueAtTime(.0001, end);
    mod.connect(modG).connect(car.frequency);
    car.connect(env).connect(bus);
    live++; car.onended = () => live--;
    car.start(t); mod.start(t); car.stop(end + .05); mod.stop(end + .05);
  }
  /* a small bell: pure sine + soft octave, long gentle tail */
  function bell(at, f, { gain = .2, dur = .6 } = {}) {
    chirp(at, dur, f, f, { gain, fm: .08, ratio: 3.5 });
    chirp(at, dur * .6, f * 2, f * 2, { gain: gain * .25, fm: 0 });
  }
  /* a syllable of robot babble (the Vector / EMO feel): a soft tone shaped by two
     vowel formants, so it sounds like a tiny voice saying 'bi', 'doo', 'ah' — still sweet */
  const VOWELS = { i: [300, 2400], e: [480, 1950], a: [760, 1250], o: [460, 880], u: [330, 760] };
  function click(at, { gain = .09, f = 3600 } = {}) {
    const t = ctx.currentTime + at, n = Math.ceil(ctx.sampleRate * .012);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.8; g.gain.value = gain;
    src.connect(bp).connect(g).connect(bus); src.start(t);
  }
  function syl(at, dur, f0, f1 = f0, v = 'a', { gain = .5, vib = 0, vibRate = 7, cons = true } = {}) {
    const t = ctx.currentTime + at, end = t + dur;
    if (cons) click(at, { gain: gain * .16, f: 2600 + Math.random() * 2200 });
    const o = ctx.createOscillator(), env = ctx.createGain(), out = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, end);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vibRate; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(end + .05); }
    const a = Math.min(.018, dur * .2);
    env.gain.setValueAtTime(.0001, t); env.gain.exponentialRampToValueAtTime(gain, t + a);
    env.gain.setValueAtTime(gain, Math.max(t + a, end - dur * .3)); env.gain.exponentialRampToValueAtTime(.0001, end);
    o.connect(env);
    for (const [i, f] of VOWELS[v].entries()) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 5;
      const g = ctx.createGain(); g.gain.value = i ? .7 : 1.2;
      env.connect(bp).connect(g).connect(out);
    }
    out.gain.value = 1.6; out.connect(bus);
    chirp(at, dur, f0, f1, { gain: gain * .18, fm: .1 });   // a little pure body under the voice
    live++; o.onended = () => live--;
    o.start(t); o.stop(end + .05);
  }
  /* babble: [[delay, dur, from, to, vowel, opts?], ...] */
  const babble = list => list.forEach(([at, d, a, b, v, o]) => syl(at, d, a, b, v, o));

  /* a phrase: [[delay, dur, from, to, opts?], ...] */
  const phrase = list => list.forEach(([at, d, a, b, o]) => chirp(at, d, a, b, o));

  /* the kit: [throttle ms, play()] — notes kept in one bright, friendly key */
  const KIT = {
    // he notices you: a tiny curious "bip?"
    hover:  [1600, () => phrase([[0, .07, 1400, 1900, { gain: .16 }]])],
    // grabbed: surprised "wOOp!" then a little "bi"
    grab: [300, () => { babble([[0, .13, 520, 900, 'o', { gain: .55 }]]); phrase([[.1, .09, 1500, 1900, { gain: .16 }]]); }],
    whee:   [1400, () => phrase([[0, .7, 900, 2100, { gain: .24, vib: 60, vibRate: 7, curve: 'lin' }]])],
    // bumps a wall: soft "bop" + small "oof"
    bonk:   [160, () => phrase([[0, .07, 520, 380, { gain: .3, fm: .6 }], [.08, .16, 820, 560, { gain: .16 }]])],
    // a hard hit: a deep thud with a crack, then a dazed "ow"
    thud:   [140, () => { chirp(0, .2, 230, 55, { gain: .55, fm: .9, ratio: 1.4 }); click(0, { gain: .24, f: 900 }); phrase([[.14, .18, 900, 520, { gain: .14, vib: 40, vibRate: 9 }]]); }],
    // into one of the site's bars: a metal clang
    clang:  [140, () => { [523, 761, 1187].forEach((f, i) => bell(0, f * (1 + i * .013), { gain: .11, dur: .55 })); click(0, { gain: .18, f: 2600 }); chirp(0, .12, 320, 120, { gain: .3, fm: .7 }); }],
    // dizzy: a warbly falling "wooo-ooo", then little twinkles circling
    dizzy:  [1600, () => {
      phrase([[0, .5, 1300, 700, { gain: .22, vib: 70, vibRate: 6 }], [.5, .55, 1000, 520, { gain: .2, vib: 80, vibRate: 5 }]]);
      [1.1, 1.22, 1.34].forEach((d, i) => bell(d, [2093, 2637, 2349][i], { gain: .09, dur: .35 }));
    }],
    // settles down: content "doo-dee"
    land:   [450, () => phrase([[0, .09, 1046, 1046, { gain: .2 }], [.1, .14, 1318, 1396, { gain: .2 }]])],
    // flip in the air: rising "bi-bi-bi-biii!"
    flip:   [700, () => phrase([[0, .07, 1046, 1100], [.08, .07, 1318, 1380], [.16, .07, 1568, 1650], [.24, .28, 2093, 2350, { vib: 30 }]])],
    // playful laugh: "hi-hi-hi"
    giggle: [900, () => babble([[0, .07, 820, 760, 'i'], [.1, .07, 780, 720, 'i'], [.2, .09, 740, 640, 'i']])],
    tada:   [1500, () => [1046, 1318, 1568, 2093].forEach((f, i) => bell(i * .09, f, { gain: .16, dur: .7 }))],
    // a cute pout ("hmm-mm…" enough now): two soft falling notes
    pout: [1600, () => babble([[0, .22, 420, 380, 'u', { vib: 8 }], [.26, .38, 400, 300, 'u', { vib: 8 }]])],
    open: [500, () => babble([[0, .09, 600, 660, 'i'], [.11, .22, 700, 880, 'o', { vib: 10 }]])],
    wake: [1300, () => babble([[0, .3, 380, 720, 'e', { vib: 14, vibRate: 9 }]])],
    snore:  [3800, () => phrase([[0, .8, 330, 300, { gain: .07, fm: .05, vib: 6, vibRate: 2.5 }]])],
    // idle trick: quick "wee-oo"
    trick:  [1500, () => phrase([[0, .16, 1200, 1900, { gain: .18 }], [.17, .2, 1900, 1400, { gain: .16 }]])],
    // the chat (04B): a screen powering up, a soft fold back, a message leaving, a card landing, a sweep
    chatOpen:  [600, () => { phrase([[0, .32, 520, 1560, { gain: .16, curve: 'lin' }]]); [1318, 1760, 2349].forEach((f, i) => bell(.18 + i * .07, f, { gain: .1, dur: .5 })); }],
    chatClose: [600, () => phrase([[0, .26, 1400, 520, { gain: .14, curve: 'lin' }], [.24, .08, 660, 600, { gain: .1 }]])],
    send:      [250, () => phrase([[0, .14, 700, 1800, { gain: .14, curve: 'lin' }]])],
    card:      [400, () => { bell(0, 1568, { gain: .12, dur: .45 }); bell(.08, 2093, { gain: .1, dur: .6 }); }],
    tick:      [45, () => phrase([[0, .03, 1900, 2100, { gain: .07, fm: .1 }]])],
    burst:     [500, () => { phrase([[0, .12, 800, 1600, { gain: .14 }]]); [1568, 2093, 2637].forEach((f, i) => bell(.08 + i * .05, f, { gain: .09, dur: .4 })); }],
    wipe:      [800, () => phrase([[0, .4, 2200, 300, { gain: .12, fm: .3, curve: 'lin' }]])]
  };

  /* passive sounds (not right after a gesture) play only if audio is already awake */
  function play(name, { passive = false } = {}) {
    const k = KIT[name];
    if (!k || !enabled() || document.hidden) return;
    const now = performance.now();
    if (now - (last[name] || 0) < k[0]) return;
    if (passive && (!ctx || ctx.state !== 'running')) return;
    if (!audio() || live > 12) return;
    last[name] = now;
    try { k[1](); } catch (e) { console.warn('ordis sound', name, e); }
  }

  /* talk(text): he "says" a bubble line in EMO-style babble. Syllables follow the length
     of the line, vowels follow its letters, the melody follows its punctuation:
     ؟ rises at the end, ! is bright and bouncy, … trails off. calm = slower, lower, softer. */
  const VOWEL_OF = { 'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'a', 'و': 'u', 'ي': 'i', 'ى': 'a', 'ه': 'e', 'ة': 'e', 'ع': 'a', 'ء': 'a' };
  let lastTalk = 0;
  function talk(text, { calm = false } = {}) {
    if (!enabled() || document.hidden || !ctx || ctx.state !== 'running') return;   // never before the visitor's first gesture
    const now = performance.now();
    if (now - lastTalk < 500 || live > 8) return;
    lastTalk = now;
    const letters = [...String(text)].filter(c => /[\u0600-\u06FFa-zA-Z]/.test(c));
    const n = Math.max(3, Math.min(calm ? 8 : 12, Math.round(letters.length / 3.2)));
    const ask = /[؟?]\s*\S*$/.test(text), shout = /!/.test(text), trail = /…|\.\.\./.test(text);
    const base = (calm ? 360 : shout ? 640 : 560) * (0.94 + Math.random() * 0.12);
    const VOW = ['a', 'i', 'o', 'e', 'u'];
    let at = 0;
    try {
      for (let i = 0; i < n; i++) {
        const ch = letters[Math.min(letters.length - 1, Math.floor(i * letters.length / n))] || 'ا';
        const v = VOWEL_OF[ch] || VOW[ch.charCodeAt(0) % 5];
        const last = i === n - 1;
        const dur = calm ? 0.12 + Math.random() * 0.05 : 0.055 + Math.random() * 0.045 + (last ? 0.06 : 0);
        // a natural melody: small steps around the base, a lift in the middle, the ending by punctuation
        let f = base * (1 + 0.1 * Math.sin(i * 1.7) + (Math.random() - 0.5) * 0.12 + (shout ? 0.08 * (i % 2) : 0));
        let to = f * (1 + (Math.random() - 0.5) * 0.12);
        if (last && ask) to = f * 1.55;
        if (last && trail) { to = f * 0.7; }
        if (last && shout && !ask) { f *= 1.12; to = f * 0.88; }
        syl(at, dur * (trail && last ? 1.8 : 1), f, to, v, { gain: calm ? 0.32 : 0.46, vib: last ? 10 : 0, cons: !calm || i % 2 === 0 });
        at += dur + (calm ? 0.05 : 0.018 + Math.random() * 0.02);
      }
    } catch (e) { console.warn('ordis talk', e); }
  }

  window.OrdisSound = { play, talk, enabled, setEnabled, kit: Object.keys(KIT) };
})();
