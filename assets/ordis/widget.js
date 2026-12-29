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
  const IDLE_LOOP = [['neutral', 3600], ['happy', 2600], ['neutral', 3000], ['wink', 2200], ['neutral', 3200], ['thinking', 2800], ['happy', 2400],
    ['neutral', 3000], ['smug', 2400], ['neutral', 2800], ['skeptical', 2200], ['happy', 2400], ['neutral', 3000], ['excited', 1800], ['mischief', 2000],
    ['neutral', 2800], ['love', 2000], ['neutral', 3000], ['shy', 2000], ['laughing', 1600]];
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
    const ghost = window.__ordisGhost && window.__ordisGhost.isConnected ? window.__ordisGhost : null;
    el.className = ghost ? 'ow' : 'ow ow--arrive';      // from another page: he is already here, no entrance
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
    setTimeout(() => { el.classList.remove('ow--arrive'); settled(); }, ghost ? 60 : 950);
    // the copy from the last page leaves once the real one is drawn (its picture decoded) in the same spot
    if (ghost) {
      const img = el.querySelector('.ow-img');
      const swap = () => requestAnimationFrame(() => requestAnimationFrame(() => { ghost.remove(); window.__ordisGhost = null; }));
      (img && img.decode ? img.decode() : Promise.resolve()).then(swap, swap);
      setTimeout(() => { if (ghost.isConnected) ghost.remove(); }, 2500);
    }
    // leaving the page: save how he looks, so the next page shows him at once (load.js)
    addEventListener('pagehide', () => {
      try {
        dx = dy = 0; dTo = { x: 0, y: 0 }; place();
        if (mode !== 'idle') { mode = 'idle'; vx = vy = 0; save(); }
        sessionStorage.setItem('ordis-ghost', JSON.stringify({ at: Date.now(), iw: innerWidth, ih: innerHeight, html: el.outerHTML }));
      } catch {}
    });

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
      const hb = w * 1194 / 939, X = x + dx, Y = y + dy, px = X + w / 2, py = Y + hb * 0.2;
      const lx = X + fx * w - px, ly = Y + fy * hb - py;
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
    const held = () => document.documentElement.classList.contains('spot-on');
    function move(name) {
      if (RM.matches || !MOVES[name] || el.classList.contains('ow--away') || held()) return;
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
    /* the four walls (owner 2026-12-11): the screen's sides, and at the top and bottom the site's own bars when they
       stay on screen (the top bar, the phone tab bar): he hits them, they feel it */
    let bars = { top: null, bottom: null, at: -1e9 };
    function walls() {
      const t = performance.now();
      if (t - bars.at < 400) return bars;
      bars = { top: null, bottom: null, at: t };
      const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
      for (const b of document.querySelectorAll('header, nav, .topbar, .tabbar, .lbar, .cbar')) {
        if (b.closest('.ow, .ochat')) continue;
        const cs = getComputedStyle(b);
        if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < .2) continue;
        const r = b.getBoundingClientRect();
        if (r.width < vw * .5 || r.height < 24 || r.height > 160) continue;
        if (r.top <= 4 && r.bottom > 20 && (!bars.top || r.bottom > bars.top.y)) bars.top = { el: b, y: r.bottom };
        if (r.bottom >= vh - 40 && r.top < vh - 20 && (!bars.bottom || r.top < bars.bottom.y)) bars.bottom = { el: b, y: r.top };
      }
      return bars;
    }
    function bounds() {
      const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight, wl = walls();
      const minY = wl.top ? wl.top.y + 4 : 6;
      const maxY = wl.bottom ? wl.bottom.y - h - 2 : vh - h - 6 - o.bottomInset(vw);
      return { minX: 6, maxX: vw - w - 6, minY, maxY: Math.max(minY, maxY) };
    }
    function place() { el.style.transform = `translate3d(${x + dx}px, ${y + dy}px, 0)`; tiltEl.style.transform = `rotate(${tilt + spin}deg)`; }
    // drift: he floats a little around his spot on his own (owner 2026-12-11). Only the drawing moves (dx, dy):
    // his spot, his state and what he notices stay as they are
    let dx = 0, dy = 0, dTo = { x: 0, y: 0 }, lastWander = Date.now(), wanderGap = 2500, wanders = 0;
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
      const raw = now - last, dt = Math.min(40, raw); last = now;
      if (raw > 500 && mode === 'idle') { vx = vy = 0; dx += (dTo.x - dx); dy += (dTo.y - dy); }   // after a pause (hidden tab): no jump, no streak
      if (mode === 'fly') {
        x += vx * dt; y += vy * dt;
        const k = Math.pow(0.9, dt / 16); vx *= k; vy *= k;
        const b = bounds(); let hit = false; const speed = Math.hypot(vx, vy);
        if (x < b.minX) { x = b.minX; vx = -vx * 0.55; hit = true; }
        if (x > b.maxX) { x = b.maxX; vx = -vx * 0.55; hit = true; }
        if (y < b.minY) { y = b.minY; vy = -vy * 0.55; hit = true; }
        if (y > b.maxY) { y = b.maxY; vy = -vy * 0.55; hit = true; }
        if (hit && speed > 0.25) bump(x <= b.minX ? 'l' : x >= b.maxX ? 'r' : y <= b.minY ? 't' : 'b', speed);
        if (Math.hypot(vx, vy) < 0.03) land();
      }
      if (mode === 'home' && homeTo) {          // flies back to his corner by himself
        const nx = x + (homeTo.x - x) * Math.min(1, dt * 0.006), ny = y + (homeTo.y - y) * Math.min(1, dt * 0.006);
        vx = (nx - x) / Math.max(1, dt); vy = (ny - y) / Math.max(1, dt); x = nx; y = ny;
        if (Math.hypot(homeTo.x - x, homeTo.y - y) < 1.5) { x = homeTo.x; y = homeTo.y; homeTo = null; vx = vy = 0; mode = 'idle'; el.classList.remove('ow--boost'); settled(); if (!parked) save(); if (!reacting) react([['happy', 1800]]); }
      }
      // the drift: only while he rests; touched or flying, it melts back to his real spot
      if (mode !== 'idle' || down) dTo = { x: 0, y: 0 };
      // the page tour is on (tour/spotlight.js, html.spot-on): he holds still where he is, so its light stays on him (owner 2026-12-11)
      if (held()) { dTo = { x: 0, y: 0 }; dx = dy = 0; }
      const dk = Math.min(1, dt * (mode === 'idle' ? 0.0026 : 0.02));
      dx += (dTo.x - dx) * dk; dy += (dTo.y - dy) * dk;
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

    function bump(side, speed = 1) {
      const sq = side === 'l' || side === 'r' ? 'ow--squash-x' : 'ow--squash-y';
      el.classList.remove('ow--squash', 'ow--squash-x', 'ow--squash-y'); void el.offsetWidth; el.classList.add(sq);
      const wl = walls(), bar = side === 't' ? wl.top : side === 'b' ? wl.bottom : null;
      // the sound: a bar rings like metal, a hard hit thuds, a soft one bops
      S.play(bar ? 'clang' : speed > 1.3 ? 'thud' : 'bonk');
      wallHit(side, speed, bar);
      if (FX) {
        const hb = w * 1194 / 939;
        const p = side === 'l' ? { x, y: y + hb * .5 } : side === 'r' ? { x: x + w, y: y + hb * .5 } : side === 't' ? { x: x + w / 2, y } : { x: x + w / 2, y: y + hb * 1.05 };
        FX.sparks(p.x, p.y, 12, { colors: ['#f2d28b', '#ffffff', '#7ff4ff'], speed: 3.6 });
      }
      if (!dizzy) { setFace(speed > 1.6 ? 'fainted' : pick(['surprised', 'scared', 'surprised'])); if (Math.random() < .6) say(window.OrdisLines.play('bump')); }
    }
    // the wall itself feels it: a light flash along the wall where he hit, and the bar jumps a little
    function wallHit(side, speed, bar) {
      if (RM.matches) return;
      const hb = w * 1194 / 939, vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
      const f = document.createElement('div');
      f.className = 'ow-hit ow-hit--' + side;
      const strong = Math.min(1, speed / 2);
      f.style.setProperty('--hs', String(.5 + strong));
      if (side === 'l' || side === 'r') { f.style.top = (y + hb * .5) + 'px'; f.style[side === 'l' ? 'left' : 'right'] = '0px'; }
      else { f.style.left = (x + w / 2) + 'px'; f.style.top = (side === 't' ? (bar ? bar.y : 0) : (bar ? bar.y : vh)) + 'px'; }
      document.body.append(f);
      setTimeout(() => f.remove(), 700);
      if (bar && bar.el) {
        const c = side === 't' ? 'ow-bar-hit-t' : 'ow-bar-hit-b';
        bar.el.classList.remove('ow-bar-hit-t', 'ow-bar-hit-b'); void bar.el.offsetWidth; bar.el.classList.add(c);
        setTimeout(() => bar.el.classList.remove(c), 450);
      }
      if (FX && speed > 1.1) { const p = side === 'l' ? { x, y: y + hb * .5 } : side === 'r' ? { x: x + w, y: y + hb * .5 } : side === 't' ? { x: x + w / 2, y } : { x: x + w / 2, y: y + hb }; FX.ring(p.x, p.y, w * .9, { flat: side === 'l' || side === 'r' ? 1.6 : .4, color: '#f2d28b' }); }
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
        // and he stays upset a while, blaming the one who built him (owner 2026-12-11)
        [8000, 17000].forEach((ms, i) => setTimeout(() => { if (mode === 'idle' && !down && !el.classList.contains('ow--away')) { say(window.OrdisLines.play('grumble'), { talk: true }); react([[i ? 'fedup' : 'angry', 2400], ['neutral', 1500]]); move(i ? 'nod' : 'shiver'); } }, ms));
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
        homeTo = null; whee = false; if (dodging) { placed = true; parked = null; }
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
    let lastTrick = Date.now(), trickGap = 5000 + Math.random() * 4000;
    setInterval(() => {
      if (document.hidden) return;          // a hidden tab: no tricks, no floating, nothing piles up for later
      const now = Date.now();
      if (!asleep && mode === 'idle' && !reacting && now - lastAct > SLEEP_AFTER && !el.classList.contains('ow--away')) {
        asleep = true; clearTimeout(loopT); el.classList.add('ow--sleep'); setFace('sleepy');
      }
      if (asleep && !el.classList.contains('ow--away')) {
        S.play('snore', { passive: true });
        if (FX && !document.hidden) { const p = at(0.78, 0.02); zi++; FX.glyph(p.x, p.y, zi % 3 === 2 ? 'Z' : 'z', { size: w * (zi % 3 === 2 ? .2 : .14), drift: .22, rise: .75, sway: 7, life: 2600, color: '#bff9ff' }); }
      }
      if (mood !== 'calm' && !asleep && mode === 'idle' && !reacting && !down && !el.classList.contains('ow--hover') && !el.classList.contains('ow--away')
          && now - lastTrick > trickGap && now - lastAct < 120000) {
        if (held()) { lastTrick = now; return; }
        lastTrick = now; trickGap = 5000 + Math.random() * 6000;     // owner 2026-12-11: more moves, short gaps
        const t = pick(['spin', 'spin2', 'wiggle', 'flip', 'bounce', 'jelly', 'twist', 'peek']);
        if (t === 'spin') doSpin(1, 700); else if (t === 'spin2') doSpin(2, 1000); else move(t);
        S.play('trick', { passive: true });
        if (FX) { const p = at(0.5, 0.5); setTimeout(() => FX.sparks(p.x, p.y, 10, { speed: 2.6 }), 300); }
        react([['happy', 1400]]);
      }
      // a little float around his spot every few seconds, back to it every third time
      if (!RM.matches && mood !== 'calm' && !asleep && mode === 'idle' && !down && !parked && !document.hidden
          && !el.classList.contains('ow--away') && !el.classList.contains('ow--hover') && !reacting && now - lastWander > wanderGap) {
        lastWander = now; wanderGap = 2000 + Math.random() * 3000;
        size();
        const b = bounds(), back = ++wanders % 3 === 0;
        const ang = Math.random() * Math.PI * 2, r = 14 + Math.random() * 34;
        dTo = back ? { x: 0, y: 0 } : { x: clamp(x + Math.cos(ang) * r, b.minX, b.maxX) - x, y: clamp(y + Math.sin(ang) * r * .7, b.minY, b.maxY) - y };
      }
    }, 1000);

    /* ---------- open / close ---------- */
    /* the opening (intro-card.js) is still on: the chat would open behind it (owner 2026-12-11). He still jokes, but
       every line says why the chat stays shut and what to press now (owner 2026-12-24): the reason first, the joke after */
    const INTRO_TAP = {
      gate: ['الشات مش بيفتح وإحنا لسه في المقدمة 🙈 دوس على اللوجو وادخل الموقع، وبعدها دوس عليّا نتكلم 💬',
        'عايز تكلمني؟ لازم تدخل الموقع الأول 👆 ابدأ من اللوجو، وأنا جوه مستنيك 🤖',
        'مش مطنشك والله 😂 الشات بيشتغل جوه الموقع بس. دوس على اللوجو الأول، وبعدها كلمني 💬'],
      film: ['الشات بيفتح بعد المقدمة 🎬 استناها تخلص، أو اضغط مرتين على الشاشة تتخطاها 💬',
        'مش هعرف أفتحلك الشات والمقدمة شغالة 🙈 خلّصها وادخل الموقع، وبعدها دوس عليّا 💬',
        'بتزغزغني والمقدمة شغالة؟ 😆 الشات لسه مقفول: خلّصها الأول، وبعدها نرغي 🤖'],
      cta: ['فاضل خطوة والشات يفتح 💬 دوس «ادخل الموقع»، وبعدها دوس عليّا نتكلم',
        'الشات جوه الموقع مش هنا 😄 دوس «ادخل الموقع» الأول، وأنا مستنيك 🤖'],
      guide: ['الشات بيفتح بعد الشرح ده على طول 💬 كمّله، أو دوس «تخطّي» فوق، وبعدها دوس عليّا',
        'خلّص الشرح الأول وأفتحلك الشات 😄 مستعجل؟ دوس «تخطّي» فوق، وبعدها كلمني 🤖']
    };
    let introTaps = 0;
    const introLine = () => {
      const gate = document.querySelector('.ic__gate');
      const set = INTRO_TAP[document.querySelector('.ic.is-guiding') ? 'guide' : document.querySelector('.ic__cta.is-on') ? 'cta' : gate && !gate.classList.contains('is-on') ? 'gate' : 'film'];
      return set[introTaps++ % set.length];       // in turn, so a second tap never repeats the first
    };
    const introOn = () => document.documentElement.hasAttribute('data-intro') || !!document.querySelector('div.ic:not([hidden])');   // div: an icon svg.ic is not the opening
    function open() {
      touch();
      if (introOn()) {
        hop(); react([['laughing', 1600], [pick(['shy', 'wink']), 1200]]); move('jelly'); S.play('giggle');
        if (FX) { const p = at(0.5, 0.45); FX.sparks(p.x, p.y, 10, { speed: 2.4 }); }
        say(introLine(), { joke: false, talk: true });
        return;
      }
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
      if (mood !== 'calm' && p && p.idle.length && quips < 4 && now - lastSay > 30000 && now - pageAt > 15000 && now - lastAct < 8000 && Math.random() < 0.2) {
        quips++;
        say((L.named && L.named('idle')) || pick(p.idle), { talk: true });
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
      if (line && line.includes('{name}')) line = line.replace(/\{name\}/g, info.name || (info.sub === 'dev' ? 'مينا زكريا' : 'أمين الخدمة'));
      if (line && line.includes('{title}')) line = info.title ? line.replace(/\{title\}/g, info.title) : null;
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
      else if (kind === 'churchSpot') move('nod');
      return true;
    }

    /* ---------- stay out of the way: fly to a free spot (rects = things he must not cover), and back ---------- */
    // dodging: a window is open; placed: the person moved him meanwhile, so he stays where they put him (owner 2026-12-29)
    let parked = null, dodging = false, placed = false;
    function avoid(rects) {
      dodging = true;
      if (placed) return;
      if (mode !== 'idle' || down || held()) return;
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
      dodging = placed = false;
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
