/* Ordis floating companion.
   - Full body hovering in a corner; the face keeps changing until someone opens him.
   - Drag him anywhere; throw him and he glides, bumps the walls, wobbles.
   - Grab = surprised, fast flight = laughing, shaking = dizzy, idle 40 s = asleep.
   - Tap / Enter = open the chat (with chat: false, a playful reaction instead).
   Needs ordis-face.classic.js (window.OrdisFace) and ordis-widget.css. */
(function () {
  const { faceSVG } = window.OrdisFace;
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const IDLE_LOOP = [['neutral', 7000], ['happy', 3600], ['neutral', 5500], ['wink', 3200], ['neutral', 6000], ['thinking', 4200], ['happy', 3200],
    ['neutral', 6500], ['smug', 2800], ['neutral', 5000], ['skeptical', 2600], ['happy', 3000], ['neutral', 6000], ['excited', 1800], ['mischief', 2200]];
  // the face that goes with a line's emoji (owner 2026-12-11: every feeling shows on his screen)
  const EMO = [[/😭/u, 'crying'], [/😤|😠|😡|🤬/u, 'angry'], [/😩|😮‍💨|🙄|😒|😑/u, 'fedup'], [/😢|🥺|😞|😔|💔/u, 'sad'], [/😵‍💫|😵|🤯/u, 'fainted'],
    [/😱|😨|😰|🫣/u, 'scared'], [/😈/u, 'mischief'], [/🤨|🧐/u, 'skeptical'], [/😏/u, 'smug'], [/😳|☺️|🙈/u, 'shy'], [/🥰|😍|❤️|💛|💙|🤍|♥/u, 'love'],
    [/🤩|🌟/u, 'starry'], [/🎉|🥳|🔥|🚀/u, 'excited'], [/😂|🤣|😆|😹/u, 'laughing'], [/😎/u, 'confident'], [/😉|😜/u, 'wink'], [/🤔/u, 'thinking'], [/😴/u, 'sleepy']];
  const faceOf = text => { for (const [re, f] of EMO) if (re.test(text)) return f; return null; };
  const CALM_LOOP = [['calm', 9000], ['neutral', 6000]];   // «حكاية كنيستنا»: quiet, no jokes
  const SLEEP_AFTER = 40000;

  function mount(opts) {
    const o = Object.assign({
      master: 'ordis-front-blank-markB.png',
      onOpen: () => {},
      chat: true,                                 // false: no chat yet (until 04B), a tap is just for fun
      // where he rests by default: desktop bottom-right, phone bottom-left above the tab bar
      home: (vw, vh, w, h) => vw < 768
        ? { x: 12, y: vh - h - 96 }
        : { x: vw - w - 28, y: vh - h - 28 },
      bottomInset: vw => (vw < 768 ? 84 : 0),   // keep clear of the phone tab bar
      storageKey: 'ordis-pos',
      page: 'home'                                // page key from OrdisLines.keyFor(location.pathname)
    }, opts);

    // the body without its flame, and the original flame as its own layer
    const bodySrc = o.body || o.master.replace('-blank-', '-body-');
    const flameSrc = o.flame || o.master.replace(/[^/]*$/, 'ordis-flame.png');
    const el = document.createElement('div');
    el.className = 'ow ow--arrive';
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-label', o.chat ? 'أورديس، المساعد الذكي — اضغط علشان تسأله' : 'أورديس، رفيقك في الموقع');
    el.innerHTML = `
      <div class="ow-tilt"><div class="ow-bob">
        <div class="ow-body">
          <div class="ow-flame"><img src="${flameSrc}" alt="" draggable="false"><img class="ow-flame-glow" src="${flameSrc}" alt="" draggable="false"></div>
          <img class="ow-img" src="${bodySrc}" alt="" draggable="false">
          <svg class="ow-fx" viewBox="168 0 939 1194" aria-hidden="true">
            <defs><filter id="owb" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs>
            <ellipse class="ow-sweep" cx="560" cy="126" rx="210" ry="36" fill="none" stroke="#fff8e0" stroke-width="7" pathLength="100" stroke-dasharray="12 88" filter="url(#owb)" opacity=".9"/>
            <ellipse class="ow-sweep" cx="560" cy="150" rx="186" ry="22" fill="none" stroke="#7ff4ff" stroke-width="6" pathLength="100" stroke-dasharray="18 82" stroke-dashoffset="50" filter="url(#owb)"/>
          </svg>
          <div class="ow-screen"></div>
        </div>
      </div></div>`;
    document.body.append(el); window.OrdisTop && OrdisTop.lift(el);
    const tiltEl = el.querySelector('.ow-tilt');
    const screen = el.querySelector('.ow-screen');
    setTimeout(() => { el.classList.remove('ow--arrive'); settled(); }, 950);

    /* ---------- face ---------- */
    let face = '';
    function setFace(name) {
      if (name === face) return;
      const old = screen.firstElementChild;
      const put = () => {
        screen.innerHTML = faceSVG(name);
        face = name;
        const n = screen.firstElementChild;
        n.classList.add('in');
        setTimeout(() => n.classList.remove('in'), 170);
      };
      if (old && !RM.matches) { old.classList.add('out'); setTimeout(put, 110); } else put();
    }

    // one timer drives the idle loop; reactions borrow the face for a while
    let loopI = 0, loopT = 0, reactT = 0, reacting = false;
    function loop() {
      clearTimeout(loopT);
      if (reacting || mode !== 'idle') return;
      const list = mood === 'calm' ? CALM_LOOP : IDLE_LOOP;
      const [name, ms] = list[loopI++ % list.length];
      setFace(name);
      loopT = setTimeout(loop, ms);
    }
    function react(steps) {           // steps: [[face, ms], ...] then back to the loop
      clearTimeout(loopT); clearTimeout(reactT);
      reacting = true;
      const run = i => {
        if (i >= steps.length) { reacting = false; loop(); return; }
        setFace(steps[i][0]);
        reactT = setTimeout(() => run(i + 1), steps[i][1]);
      };
      run(0);
    }

    /* ---------- sound + effects (optional modules) ---------- */
    const S = window.OrdisSound || { play() {} };
    const FX = window.OrdisFX || null;
    const pick = list => list[Math.floor(Math.random() * list.length)];
    // a point on his body (fractions of the body box), following tilt and spin
    function at(fx, fy) {
      const hb = w * 1194 / 939, px = x + w / 2, py = y + hb * 0.2;
      const lx = x + fx * w - px, ly = y + fy * hb - py;
      const r = (tilt + spin) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      return { x: px + lx * c - ly * s, y: py + lx * s + ly * c };
    }
    const headTop = () => { const p = at(0.5, -0.04); return { x: p.x, y: p.y - 4 }; };
    const halo = () => { const p = at(0.5, 0.1); return { x: p.x, y: p.y, r: w * 0.55, s: Math.max(7, w * 0.1) }; };
    // a bubble over his head; talk: he "says" it in robot babble. Jokes stay silent in calm pages.
    let mood = 'fun', lastSay = 0;
    function say(text, { joke = true, talk = false } = {}) {
      // while the chat is open he is inside it: no bubble over an empty spot (owner 2026-12-11)
      if (!FX || !text || (joke && mood === 'calm') || el.classList.contains('ow--away')) return;
      lastSay = Date.now();
      FX.say(text, headTop, () => at(0.5, 1.05));
      const f = mood !== 'calm' && faceOf(text);
      if (f) setTimeout(() => { if (mode === 'idle' && !down) { react([[f, 2600], ['happy', 900]]); if (MOVE_OF[f] && Math.random() < .75) move(MOVE_OF[f]); } }, 0);
      if (talk && S.talk) S.talk(text, { calm: mood === 'calm' });
    }
    // he stopped somewhere new: the site's spotlight tour re-measures him (tour/spotlight.js listens)
    const settled = () => setTimeout(() => document.dispatchEvent(new CustomEvent('ordis:moved')), 60);
    function hop() { el.classList.remove('ow--hey'); void el.offsetWidth; el.classList.add('ow--hey'); setTimeout(() => el.classList.remove('ow--hey'), 900); }
    // has the visitor touched him in this visit? (for the "you're ignoring me" calls)
    const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch {} return null; };
    const touch = () => ss('ordis-touched', '1');
    const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
    const lsSet = k => { try { localStorage.setItem(k, '1'); } catch {} };

    /* ---------- tricks: a full spin in the air ---------- */
    let spin = 0, spinStart = 0, spinTurns = 1, spinDur = 650;
    function doSpin(turns = 1, dur = 650) { if (RM.matches) return; spinTurns = turns; spinDur = dur; spinStart = performance.now(); }
    /* more moves (owner 2026-12-11: «حركات وتفاعلات أكتر»): a body move for a moment (ordis.css .ow--m-…) */
    const MOVES = { wiggle: 700, flip: 900, bounce: 1100, jelly: 800, nod: 900, peek: 1400, shiver: 700, twist: 900 };
    let moveT = 0;
    function move(name) {
      if (RM.matches || !MOVES[name] || el.classList.contains('ow--away')) return;
      for (const k of Object.keys(MOVES)) el.classList.remove('ow--m-' + k);
      void el.offsetWidth;
      el.classList.add('ow--m-' + name);
      clearTimeout(moveT);
      moveT = setTimeout(() => el.classList.remove('ow--m-' + name), MOVES[name]);
    }
    // the move that goes with a face
    const MOVE_OF = { angry: 'shiver', fedup: 'nod', sad: 'peek', crying: 'shiver', love: 'jelly', starry: 'bounce', excited: 'bounce', shy: 'twist',
      scared: 'shiver', smug: 'twist', skeptical: 'peek', mischief: 'wiggle', laughing: 'jelly', fainted: 'flip' };

    /* ---------- position + physics ---------- */
    let w = 0, h = 0, x = 0, y = 0, vx = 0, vy = 0, tilt = 0, tiltV = 0, mode = 'idle';
    let homeTo = null, plays = [], cheered = false, whee = false, lookAt = null;
    const size = () => { const r = el.getBoundingClientRect(); w = r.width; h = r.width * 1194 / 939 + r.width * 0.22; };   // + room for the flame
    function bounds() {
      const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
      return { minX: 6, maxX: vw - w - 6, minY: 6, maxY: vh - h - 6 - o.bottomInset(vw) };
    }
    function place() { el.style.transform = `translate3d(${x}px, ${y}px, 0)`; tiltEl.style.transform = `rotate(${tilt + spin}deg)`; }
    function save() {
      const b = bounds();
      try { localStorage.setItem(o.storageKey, JSON.stringify({ rx: (x - b.minX) / Math.max(1, b.maxX - b.minX), ry: (y - b.minY) / Math.max(1, b.maxY - b.minY) })); } catch {}
    }
    function restore() {
      size();
      const b = bounds();
      let p = null;
      try { p = JSON.parse(localStorage.getItem(o.storageKey)); } catch {}
      if (p && isFinite(p.rx) && isFinite(p.ry)) { x = b.minX + p.rx * (b.maxX - b.minX); y = b.minY + p.ry * (b.maxY - b.minY); }
      else { const hm = o.home(document.documentElement.clientWidth || innerWidth, innerHeight, w, h); x = hm.x; y = hm.y; }
      x = clamp(x, b.minX, b.maxX); y = clamp(y, b.minY, b.maxY);
      place();
    }
    addEventListener('resize', () => { restore(); });

    // spring for the body tilt: leans into movement, wobbles when it stops
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(40, now - last); last = now;
      if (mode === 'fly') {
        x += vx * dt; y += vy * dt;
        const k = Math.pow(0.9, dt / 16); vx *= k; vy *= k;
        const b = bounds(); let hit = false;
        if (x < b.minX) { x = b.minX; vx = -vx * 0.55; hit = true; }
        if (x > b.maxX) { x = b.maxX; vx = -vx * 0.55; hit = true; }
        if (y < b.minY) { y = b.minY; vy = -vy * 0.55; hit = true; }
        if (y > b.maxY) { y = b.maxY; vy = -vy * 0.55; hit = true; }
        if (hit && Math.hypot(vx, vy) > 0.25) bump(x <= b.minX ? 'l' : x >= b.maxX ? 'r' : y <= b.minY ? 't' : 'b');
        if (Math.hypot(vx, vy) < 0.03) land();
      }
      if (mode === 'home' && homeTo) {          // flies back to his corner by himself
        const nx = x + (homeTo.x - x) * Math.min(1, dt * 0.006), ny = y + (homeTo.y - y) * Math.min(1, dt * 0.006);
        vx = (nx - x) / Math.max(1, dt); vy = (ny - y) / Math.max(1, dt); x = nx; y = ny;
        if (Math.hypot(homeTo.x - x, homeTo.y - y) < 1.5) { x = homeTo.x; y = homeTo.y; homeTo = null; vx = vy = 0; mode = 'idle'; el.classList.remove('ow--boost'); settled(); if (!parked) save(); if (!reacting) react([['happy', 1800]]); }
      }
      // pixel exhaust while moving fast
      if (FX && (mode === 'drag' || mode === 'fly' || mode === 'home') && Math.hypot(vx, vy) > 0.45) { const p = at(0.5, 0.99); FX.trail(p.x, p.y, vx, vy); }
      if (spinStart) {
        const p = Math.min(1, (now - spinStart) / spinDur);
        spin = spinTurns * 360 * (1 - Math.pow(1 - p, 3));
        if (p >= 1) { spin = 0; spinStart = 0; }
      }
      const moving = mode === 'drag' || mode === 'fly' || mode === 'home';
      const lean = !moving && lookAt && performance.now() < lookAt.until ? clamp((lookAt.x - (x + w / 2)) / 40, -11, 11) : 0;
      const target = RM.matches ? 0 : (moving ? clamp(vx * 22, -32, 32) : lean);
      tiltV += (target - tilt) * 0.12; tiltV *= 0.8; tilt += tiltV;
      if (Math.abs(tilt) < 0.01 && Math.abs(tiltV) < 0.01) tilt = 0;
      place();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    function bump(side) {
      el.classList.remove('ow--squash'); void el.offsetWidth; el.classList.add('ow--squash');
      S.play('bonk');
      if (FX) {
        const hb = w * 1194 / 939;
        const p = side === 'l' ? { x, y: y + hb * .5 } : side === 'r' ? { x: x + w, y: y + hb * .5 } : side === 't' ? { x: x + w / 2, y } : { x: x + w / 2, y: y + hb * 1.05 };
        FX.sparks(p.x, p.y, 12, { colors: ['#f2d28b', '#ffffff', '#7ff4ff'], speed: 3.6 });
      }
      if (!dizzy) { setFace(Math.hypot(vx, vy) > 1.6 ? 'fainted' : pick(['surprised', 'scared', 'surprised'])); if (Math.random() < .5) say(window.OrdisLines.play('bump')); }
    }
    function land() {
      mode = 'idle'; vx = vy = 0; settled();
      el.classList.remove('ow--fly', 'ow--boost');
      save();
      S.play('land');
      if (FX) { const p = at(0.5, 1.02); FX.ring(p.x, p.y, w * .5, { flat: .3 }); }
      const now = Date.now();
      plays = plays.filter(t => now - t < 20000);
      if (dizzy) {
        dizzy = false;
        react([['dizzy', 1600], ['fainted', 1200], ['fedup', 1000], ['happy', 1600]]);
        setTimeout(() => FX && FX.dizzyStars(null), 2400);
        return;
      }
      if (mood !== 'calm' && plays.length >= 7) {              // too much play: a cute pout, then he goes home himself
        plays = []; cheered = false;
        S.play('pout'); say(window.OrdisLines.play('enough'));
        react([['angry', 1600], ['fedup', 2200], ['sad', 1400], ['neutral', 60000]]);
        setTimeout(() => goHome(), 1300);
        return;
      }
      if (mood !== 'calm' && plays.length >= 4 && !cheered) {  // he is having fun: a show-off double spin
        cheered = true;
        S.play('giggle'); setTimeout(() => S.play('tada'), 280);
        doSpin(2, 900); say(window.OrdisLines.play('show'));
        if (FX) { const p = headTop(); setTimeout(() => FX.confetti(p.x, p.y + w * .3), 250); }
        react([['laughing', 900], ['starry', 1600], ['excited', 1400], ['confident', 1400], ['happy', 1500]]);
        return;
      }
      react([['happy', 1800]]);
    }
    function goHome() {
      size();
      const b = bounds(), hm = o.home(document.documentElement.clientWidth || innerWidth, innerHeight, w, h);
      homeTo = { x: clamp(hm.x, b.minX, b.maxX), y: clamp(hm.y, b.minY, b.maxY) };
      mode = 'home'; el.classList.add('ow--boost');
      S.play('trick');
    }

    /* ---------- pointer: tap to open, drag to move, throw to fly ---------- */
    let down = null, samples = [], flips = [], lastSign = 0, dizzy = false;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      size();
      down = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - x, oy: e.clientY - y, moved: false };
      samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
      flips = []; lastSign = 0;
      try { el.setPointerCapture(e.pointerId); } catch {}
      document.documentElement.classList.add('ow-dragging');   // frames under him stop eating the pointer
      if (mode === 'fly' || mode === 'home') { mode = 'drag'; vx = vy = 0; homeTo = null; }   // catch him mid-air
    });
    const onMove = e => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved) {
        if (Math.hypot(e.clientX - down.sx, e.clientY - down.sy) < 7) return;
        down.moved = true; mode = 'drag';
        el.classList.add('ow--held', 'ow--boost'); el.classList.remove('ow--hover', 'ow--sleep');
        clearTimeout(loopT); clearTimeout(reactT); reacting = true;
        setFace('surprised');
        homeTo = null; whee = false;
        plays.push(Date.now()); touch();
        S.play('grab');
        if (FX) { const p = at(0.5, 0.45); FX.ring(p.x, p.y, w * .75, { flat: .9, life: 380 }); FX.sparks(p.x, p.y, 8, { speed: 2.4 }); }
        say(window.OrdisLines.play('grab'));
      }
      const b = bounds();
      x = clamp(e.clientX - down.ox, b.minX, b.maxX);
      y = clamp(e.clientY - down.oy, b.minY, b.maxY);
      samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      while (samples.length > 2 && e.timeStamp - samples[0].t > 90) samples.shift();
      const s0 = samples[0], dtt = Math.max(1, e.timeStamp - s0.t);
      vx = (e.clientX - s0.x) / dtt; vy = (e.clientY - s0.y) / dtt;
      // shaking: quick left-right reversals
      const sign = Math.abs(vx) > 0.6 ? Math.sign(vx) : 0;
      if (sign && lastSign && sign !== lastSign) flips.push(e.timeStamp);
      if (sign) lastSign = sign;
      flips = flips.filter(t => e.timeStamp - t < 1000);
      if (flips.length >= 4 && !dizzy) {
        dizzy = true;
        S.play('dizzy'); say(window.OrdisLines.play('dizzy'));
        FX && FX.dizzyStars(halo);
      }
      if (dizzy) setFace('dizzy');
      else if (Math.hypot(vx, vy) > 1.3) {
        setFace('laughing');
        if (!whee) { whee = true; S.play('whee'); say(window.OrdisLines.play('whee')); }
      }
      else if (Math.hypot(vx, vy) < 0.2 && face === 'laughing') setFace('surprised');
    };
    // listen on the window too, in case pointer capture is lost
    addEventListener('pointermove', onMove);
    const up = e => {
      if (!down || e.pointerId !== down.id) return;
      const moved = down.moved; down = null;
      document.documentElement.classList.remove('ow-dragging');
      el.classList.remove('ow--held');
      if (!moved) { open(); return; }
      reacting = false;
      if (RM.matches) { mode = 'fly'; vx = vy = 0; land(); return; }
      const s0 = samples[0], dtt = Math.max(1, e.timeStamp - s0.t);
      if (e.timeStamp - samples[samples.length - 1].t > 80) { vx = vy = 0; }   // held still before letting go
      else { vx = clamp((e.clientX - s0.x) / dtt, -3, 3); vy = clamp((e.clientY - s0.y) / dtt, -3, 3); }
      mode = 'fly'; el.classList.add('ow--fly');
      const speed = Math.hypot(vx, vy);
      if (speed > 1.6 && !dizzy) {           // a big throw: he flips in the air
        doSpin(speed > 2.4 ? 2 : 1, speed > 2.4 ? 800 : 620);
        S.play('flip'); setFace('laughing');
      }
      if (speed < 0.05) land();
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);

    // hover (mouse only): he notices you
    el.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || mode !== 'idle' || down) return;
      el.classList.add('ow--hover');
      touch();
      if (asleep) wake(); else { react([[mood === 'calm' ? 'calm' : 'happy', 60000]]); S.play('hover', { passive: true }); }
    });
    el.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'mouse') return;
      el.classList.remove('ow--hover');
      if (mode === 'idle' && !down) { reacting = false; clearTimeout(reactT); loop(); }
    });

    // keyboard: Enter/Space open, arrows nudge him
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); return; }
      const step = e.shiftKey ? 60 : 20, b = bounds();
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault(); size();
      x = clamp(x + d[0], b.minX, b.maxX); y = clamp(y + d[1], b.minY, b.maxY);
      tiltV += d[0] * 0.15; save();
    });

    /* ---------- sleep when the page is quiet ---------- */
    let lastAct = Date.now(), asleep = false, zi = 0;
    function wake() {
      asleep = false; el.classList.remove('ow--sleep');
      S.play('wake', { passive: true }); say('هاه؟');
      react([['surprised', 700], ['happy', 1500]]);
    }
    // only the visitor's own input counts (carousels that scroll by themselves do not keep him awake)
    const active = e => { if (e && e.isTrusted === false) return; lastAct = Date.now(); if (asleep && mode === 'idle' && !el.classList.contains('ow--away')) wake(); };
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'])
      addEventListener(ev, active, { passive: true, capture: true });
    // every second: fall asleep, breathe while asleep, or now and then show off a little spin
    let lastTrick = Date.now(), trickGap = 30000 + Math.random() * 20000;
    setInterval(() => {
      const now = Date.now();
      if (!asleep && mode === 'idle' && !reacting && now - lastAct > SLEEP_AFTER && !el.classList.contains('ow--away')) {
        asleep = true; clearTimeout(loopT); el.classList.add('ow--sleep'); setFace('sleepy');
      }
      if (asleep && !el.classList.contains('ow--away')) {
        S.play('snore', { passive: true });
        if (FX && !document.hidden) { const p = at(0.78, 0.02); zi++; FX.glyph(p.x, p.y, zi % 3 === 2 ? 'Z' : 'z', { size: w * (zi % 3 === 2 ? .2 : .14), drift: .22, rise: .75, sway: 7, life: 2600, color: '#bff9ff' }); }
      }
      if (mood !== 'calm' && !asleep && mode === 'idle' && !reacting && !down && !el.classList.contains('ow--hover') && !el.classList.contains('ow--away')
          && now - lastTrick > trickGap && now - lastAct < 15000) {
        lastTrick = now; trickGap = 16000 + Math.random() * 20000;
        const t = pick(['spin', 'spin2', 'wiggle', 'flip', 'bounce', 'jelly', 'twist', 'peek']);
        if (t === 'spin') doSpin(1, 700); else if (t === 'spin2') doSpin(2, 1000); else move(t);
        S.play('trick', { passive: true });
        if (FX) { const p = at(0.5, 0.5); setTimeout(() => FX.sparks(p.x, p.y, 10, { speed: 2.6 }), 300); }
        react([['happy', 1400]]);
      }
    }, 1000);

    /* ---------- open / close ---------- */
    function open() {
      touch();
      if (!o.chat) {                    // no chat yet: he enjoys the tap and stays where he is
        hop(); react([[pick(['happy', 'love', 'shy', 'excited', 'smug', 'starry', 'laughing']), 1800]]); S.play('open');
        if (FX) { const p = at(0.5, 0.45); FX.sparks(p.x, p.y, 12, { speed: 2.6 }); }
        const L = window.OrdisLines; if (L && L.play) say(L.play('tap'), { talk: true });
        return;
      }
      react([['welcome', 600]]);
      S.play('open');
      if (FX) { const p = at(0.5, 0.45); FX.sparks(p.x, p.y, 16, { speed: 3 }); }
      setTimeout(() => { el.classList.add('ow--away'); o.onOpen(); }, 260);
    }
    // the chat folded back into him: he pops out of it (chat.js calls this as the fold ends)
    function show() {
      if (asleep) { asleep = false; el.classList.remove('ow--sleep'); }
      lastAct = Date.now();
      el.classList.remove('ow--away');
      el.classList.remove('ow--catch'); void el.offsetWidth; el.classList.add('ow--catch');
      setTimeout(() => el.classList.remove('ow--catch'), 700);
      if (FX) { const p = at(0.5, 0.45); FX.sparks(p.x, p.y, 14, { speed: 2.8 }); }
      react([['welcome', 2200]]);
      const L = window.OrdisLines; if (L) setTimeout(() => say(pick(L.BACK), { talk: true }), 450);
    }

    /* ---------- the page he is on: greeting, a quip now and then, calls when ignored ---------- */
    let page = 'home', pageAt = Date.now(), quips = 0, greetT = 0;
    const P = () => (window.OrdisLines && window.OrdisLines.PAGES[page]) || null;
    function setPage(key) {
      const L = window.OrdisLines;
      page = L && L.PAGES[key] ? key : 'home';
      mood = (P() ? P().mood : 'fun');
      if (L && L.calmNow && L.calmNow()) mood = 'calm';     // Holy Week: calm everywhere
      el.classList.toggle('ow--calm', mood === 'calm');
      quips = 0; pageAt = Date.now();
      if (mode === 'idle' && !asleep) { reacting = false; clearTimeout(reactT); loopI = 0; loop(); }
      clearTimeout(greetT); greetT = setTimeout(greet, 2600);
    }
    function greet() {
      const p = P();
      if (!p || !p.greet.length || (ss('ordis-greet-' + page) && !(document.documentElement.hasAttribute('data-intro') && !ss('ordis-intro'))) || el.classList.contains('ow--away') || down || mode !== 'idle') return;
      ss('ordis-greet-' + page, '1');
      if (asleep) { asleep = false; el.classList.remove('ow--sleep'); }
      const L = window.OrdisLines, season = L && L.seasonLine && L.seasonLine(mood);
      let text = pick(p.greet);
      const seasonDue = season && !lsGet('ordis-season-' + season.key + '-' + new Date().toDateString());
      const sayLater = (t, ms, cond) => setTimeout(() => { if ((!cond || cond()) && Date.now() - lastSay > 3500 && !el.classList.contains('ow--away')) { say(t, { joke: false, talk: true }); hop(); } }, ms);
      const inIntro = () => document.documentElement.hasAttribute('data-intro');
      if (inIntro() && L && L.INTRO && !ss('ordis-intro')) {
        // a new visitor at the opening: he introduces himself (the launch film promised he'd be here), then the
        // season's greeting once the opening is done
        ss('ordis-intro', '1');
        text = pick(L.INTRO[0]);
        sayLater(pick(L.INTRO[1]), 7500, inIntro);
        sayLater(pick(L.INTRO[2]), 15000, () => inIntro() && !document.querySelector('.ic__cta.is-on'));
        if (seasonDue) { lsSet('ordis-season-' + season.key + '-' + new Date().toDateString()); sayLater(season.text, 26000); }
      } else if (seasonDue) { lsSet('ordis-season-' + season.key + '-' + new Date().toDateString()); text = season.text; }
      say(text, { joke: false, talk: true }); hop();
      react([[mood === 'calm' ? 'calm' : 'welcome', 2600]]);
    }
    let activeSec = 0;
    setInterval(() => {
      const now = Date.now(), L = window.OrdisLines, p = P();
      if (now - lastAct < 8000 && !document.hidden) activeSec++;
      if (!L || mode !== 'idle' || down || asleep || el.classList.contains('ow--away') || now - lastSay < 9000) return;
      const nags = +(ss('ordis-nags') || 0);
      if (mood !== 'calm' && !(p && p.noNag) && !ss('ordis-touched') && nags < L.IGNORED.length && activeSec >= [40, 100, 190][nags]) {
        ss('ordis-nags', String(nags + 1));
        say(L.IGNORED[nags], { talk: true }); hop();
        react([[['skeptical', 'fedup', 'sad'][nags], 2600], ['happy', 1200]]);
        return;
      }
      if (mood !== 'calm' && p && p.idle.length && quips < 2 && now - lastSay > 55000 && now - pageAt > 20000 && now - lastAct < 8000 && Math.random() < 0.15) {
        quips++;
        say(pick(p.idle), { talk: true });
        react([['happy', 2200]]);
      }
    }, 1000);

    /* ---------- music: a hymn or a song plays on the page, he grooves with it ---------- */
    let grooving = false, noteT = 0, grooveFace = 0, notesI = 0;
    // kind: 'hymn' (church: he listens and sways gently, never dances) or 'music' (he grooves)
    let tune = 'hymn';
    // kind: hymn (calm, soft notes, never a dance) · music (he dances on a fun page) · welcome (the intro's music:
    // soft notes, a gentle sway) · show (a play / film / video with sound: he WATCHES, quiet, no notes, applause at
    // the end) · sound (anything else: he listens, no notes)
    const NOTES = { hymn: 1, music: 1, welcome: 1 };
    let saidTune = '', saidAt = 0;
    function groove(on, kind = 'sound') {
      if (on === grooving && (!on || kind === tune)) return;
      const was = tune;
      // owner 2026-12-10: music (the welcome music too) = he dances; a hymn = he stays as he is, calm and listening
      const dance = k => (k === 'music' || k === 'welcome') && mood !== 'calm';
      const paint = k => {
        el.classList.toggle('ow--groove', on && dance(k));
        el.classList.toggle('ow--listen', on && !dance(k) && !!NOTES[k]);
        el.classList.toggle('ow--watch', on && !NOTES[k]);
      };
      const L = window.OrdisLines;
      const start = k => {                                   // one line per new kind, never a stream of them
        if (k === saidTune && Date.now() - saidAt < 60000) return;
        saidTune = k; saidAt = Date.now();
        const line = L && L.line(k + 'Start', null, page, mood); if (line) setTimeout(() => say(line, { joke: false }), 500);
      };
      if (on && grooving) { tune = kind; paint(kind); start(kind); restartNotes(); return; }   // what plays changed
      tune = kind;
      grooving = on;
      paint(kind);
      if (on) {
        if (asleep) { asleep = false; el.classList.remove('ow--sleep'); }
        start(kind);
        restartNotes();
      } else {
        clearInterval(noteT);
        const line = L && L.line(was + 'Stop', null, page, mood);
        if (line) say(line, { joke: false });
        if (was === 'show' && FX && mood !== 'calm') { const p = at(0.5, 0.1); FX.glyph(p.x, p.y, '👏', { size: w * .22, rise: .7, life: 1800 }); }
        react([[mood === 'calm' ? 'calm' : 'happy', 1600]]);
      }
    }
    function restartNotes() {
      clearInterval(noteT);
      if (!grooving) return;
      const soft = tune !== 'music' || mood === 'calm';
      noteT = setInterval(() => {
        if (document.hidden || el.classList.contains('ow--away')) return;
        if (!NOTES[tune]) {                                 // watching: eyes on the show, now and then a quiet glyph
          if (mode === 'idle' && !reacting && !down) setFace(['thinking', 'happy', 'thinking', 'surprised'][grooveFace++ % 4]);
          if (FX && mood !== 'calm' && tune === 'show' && grooveFace % 3 === 0) { const p = at(0.85, 0.05); FX.glyph(p.x, p.y, pick(['🍿', '👀']), { size: w * .16, rise: .45, life: 2200 }); }
          return;
        }
        if (!FX) return;
        const side = notesI++ % 2 ? 0.12 : 0.88, p = at(side, 0.12);
        FX.glyph(p.x, p.y, pick(['♪', '♫', '♪', '♬']), { color: pick(['#f2d28b', '#7ff4ff', '#ffffff']), size: w * (soft ? .16 : .2), drift: (side < .5 ? -.2 : .2), rise: soft ? .55 : .9, life: soft ? 2600 : 2200, sway: soft ? 8 : 14 });
        if (mode === 'idle' && !reacting && !down) setFace(soft ? ['calm', 'calm', 'happy'][grooveFace++ % 3] : ['happy', 'calm', 'happy', 'wink'][grooveFace++ % 4]);
      }, NOTES[tune] ? (soft ? 1400 : 750) : 2600);
    }

    /* ---------- notice: something happened on the page; he reacts like a curious little robot ----------
       kind: linkHover, linkClick, typing, password, scrollFast, scrollBottom, scrollTop, tabBack, copy,
             select, videoStart, soundOff, soundOn, offline, online, rotate, submit, night, season, button…
       info: { sub, x, y } — sub picks a finer line (link kind…), x,y is where it happened */
    const lastKind = {};
    const FACE_OF = { sheet: 'surprised', person: 'happy', linkHover: 'thinking', linkClick: 'surprised', typing: 'typing', password: 'wink', scrollFast: 'dizzy',
      scrollBottom: 'surprised', scrollTop: 'happy', tabBack: 'welcome', copy: 'confident', select: 'thinking', videoStart: 'surprised',
      soundOff: 'unsure', soundOn: 'happy', offline: 'confused', online: 'happy', rotate: 'dizzy', submit: 'confident', button: 'happy', image: 'surprised', night: 'sleepy', season: 'welcome', theme: 'surprised', idleLong: 'thinking' };
    const GLYPH_OF = { sheet: '!', person: '♥', linkHover: '?', select: '?', idleLong: '?', linkClick: '!', videoStart: '!', scrollBottom: '!', offline: '?', submit: '♥', online: '♥', tabBack: '♥', copy: '!' };
    function notice(kind, info = {}) {
      const L = window.OrdisLines, now = Date.now();
      if (!L || el.classList.contains('ow--away') || down || mode !== 'idle') return false;
      const gap = L.GAP[kind] != null ? L.GAP[kind] : 20000;
      if (lastKind[kind] && now - lastKind[kind] < gap) return false;
      if (now - lastSay < (L.URGENT.includes(kind) ? 1200 : 4500)) return false;
      let line = L.line(kind, info.sub, page, mood);
      if (line && line.includes('{name}')) line = line.replace('{name}', info.name || (info.sub === 'dev' ? 'مينا زكريا' : 'أمين الخدمة'));
      if (!line) return false;
      lastKind[kind] = now;
      if (asleep) { asleep = false; el.classList.remove('ow--sleep'); }
      if (info.x != null) lookAt = { x: info.x, until: performance.now() + 2600 };
      say(line, { joke: false, talk: true });
      const fc = mood === 'calm' ? 'calm' : (FACE_OF[kind] || 'happy');
      react([[fc, kind === 'typing' ? 3200 : 2400], [mood === 'calm' ? 'calm' : 'happy', 1200]]);
      if (FX && mood !== 'calm' && GLYPH_OF[kind]) { const p = at(0.82, 0.0); FX.glyph(p.x, p.y, GLYPH_OF[kind], { color: '#f2d28b', size: w * .22, rise: .8, life: 1400, sway: 5 }); }
      if (mood !== 'calm' && ['linkClick', 'tabBack', 'videoStart', 'scrollBottom', 'season', 'submit'].includes(kind)) hop();
      if (kind === 'rotate' || kind === 'scrollFast') { doSpin(1, 700); }
      else if (kind === 'spot' || kind === 'person') move(pick(['peek', 'nod', 'wiggle', 'bounce']));
      return true;
    }

    /* ---------- stay out of the way: fly to a free spot (rects = things he must not cover), and back ---------- */
    let parked = null;
    function avoid(rects) {
      if (mode !== 'idle' || down) return;
      size();
      const b = bounds(), mine = { x, y };
      const over = (px, py) => rects.reduce((s, r) => s + Math.max(0, Math.min(px + w, r.right) - Math.max(px, r.left)) * Math.max(0, Math.min(py + h, r.bottom) - Math.max(py, r.top)), 0);
      if (over(x, y) < w * h * 0.04) return;                       // already out of the way
      const midY = (b.minY + b.maxY) / 2;
      const spots = [[b.maxX, midY], [b.minX, midY], [b.maxX, b.minY + 70], [b.minX, b.minY + 70], [b.maxX, b.maxY], [b.minX, b.maxY],
        [b.maxX, (b.minY + midY) / 2], [b.minX, (b.minY + midY) / 2], [b.maxX, (midY + b.maxY) / 2], [b.minX, (midY + b.maxY) / 2]];
      let best = null, bestS = Infinity;
      for (const [sx, sy] of spots) { const s = over(sx, sy) + Math.hypot(sx - x, sy - y) * 0.5; if (s < bestS) { bestS = s; best = { x: sx, y: sy }; } }
      if (!best) return;
      if (!parked) parked = mine;
      homeTo = { x: clamp(best.x, b.minX, b.maxX), y: clamp(best.y, b.minY, b.maxY) };
      mode = 'home'; el.classList.add('ow--boost');
    }
    function comeBack() {
      if (!parked || down) { parked = null; return; }
      const b = bounds();
      homeTo = { x: clamp(parked.x, b.minX, b.maxX), y: clamp(parked.y, b.minY, b.maxY) };
      parked = null;
      if (mode === 'idle') { mode = 'home'; el.classList.add('ow--boost'); }
    }

    restore();
    setPage(o.page);
    react([[mood === 'calm' ? 'calm' : 'welcome', 2600]]);
    // Stage 04B (chat.js): the brain is on for this visitor: a tap opens the chat instead of the playful reaction
    function enableChat(onOpen) {
      o.chat = true; o.onOpen = onOpen;
      el.setAttribute('aria-label', 'أورديس، رفيقك في الموقع — اضغط علشان تكلمه');
    }
    return { el, setFace, react, show, open, setPage, notice, groove, avoid, comeBack, enableChat, move, get page() { return page; }, get mood() { return mood; }, say: t => say(t, { joke: false, talk: true }),
      reset() {
        try { localStorage.removeItem(o.storageKey); for (const k of Object.keys(sessionStorage)) if (k.startsWith('ordis-')) sessionStorage.removeItem(k); } catch {}
        activeSec = 0; restore(); setPage(page);
      } };
  }

  window.OrdisWidget = { mount };
})();
