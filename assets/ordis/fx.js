/* Ordis VFX — one transparent canvas over the page, drawn only while something is alive.
   LED-pixel look to match his face: square cyan/gold pixels, soft glow.
   sparks · trail · ring · confetti · orbiting dizzy stars · speech bubble (DOM). */
(function () {
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const COLORS = ['#7ff4ff', '#00e3ff', '#f2d28b', '#d7aa50', '#ffffff'];
  let cv, cx, dpr = 1, parts = [], running = false, stars = null, bubble = null;

  function ensure() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.className = 'ofx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv); window.OrdisTop && OrdisTop.lift(cv);
    cx = cv.getContext('2d');
    size(); addEventListener('resize', size);
  }
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(tick); } }
  /* a hidden tab draws nothing, so nothing may pile up for it: no new effects while hidden, and the screen starts
     clean when the visitor comes back (owner 2026-12-11: back from another window he was slow with a long streak) */
  const away = () => document.hidden;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    parts = []; lastT = performance.now();
    if (cv) { const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); }
  });
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* emitters */
  function sparks(x, y, n = 14, { speed = 3.2, colors = COLORS, size = 3, life = 520 } = {}) {
    if (away()) return;
    if (RM.matches) n = Math.min(n, 4);
    ensure();
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(speed * .4, speed);
      parts.push({ k: 'px', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: .04, d: .94, c: colors[i % colors.length], s: rnd(size * .6, size * 1.3), t: 0, life: rnd(life * .7, life) });
    }
    kick();
  }
  function trail(x, y, vx, vy) {
    if (away()) return;
    if (RM.matches) return;
    ensure();
    for (let i = 0; i < 2; i++)
      parts.push({ k: 'px', x: x + rnd(-4, 4), y: y + rnd(-2, 4), vx: -vx * 3 + rnd(-.5, .5), vy: -vy * 3 + rnd(.2, 1.2), g: .02, d: .92, c: i ? '#7ff4ff' : '#00e3ff', s: rnd(2, 4), t: 0, life: rnd(260, 420) });
    kick();
  }
  function ring(x, y, r = 40, { color = '#7ff4ff', flat = .35, life = 520 } = {}) {
    if (away()) return;
    ensure();
    parts.push({ k: 'ring', x, y, r0: r * .3, r1: r, flat, c: color, t: 0, life });
    kick();
  }
  function confetti(x, y, n = 36) {
    if (away()) return;
    if (RM.matches) n = 8;
    ensure();
    for (let i = 0; i < n; i++) {
      const a = rnd(-Math.PI * .95, -Math.PI * .05), s = rnd(3, 7.5);
      parts.push({ k: 'conf', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: .16, d: .985, c: COLORS[i % 4], s: rnd(3, 6), rot: rnd(0, 6), vr: rnd(-.3, .3), t: 0, life: rnd(1100, 1600) });
    }
    kick();
  }
  // gold stars circling his head while he is dizzy: call with a getter of the head point, null to stop
  function dizzyStars(getHead) { stars = getHead ? { get: getHead, t0: performance.now() } : null; if (stars) { ensure(); kick(); } }

  /* a glyph that floats up and sways out of him: ♪ ♫ for music, z Z for sleep, ? ! ♥ for moods */
  function glyph(x, y, ch, { color = '#7ff4ff', size = 18, rise = 1.1, drift = 0, life = 1900, sway = 14, font = '700 SIZEpx Cairo, system-ui, sans-serif' } = {}) {
    if (away()) return;
    if (RM.matches) life *= .6;
    ensure();
    parts.push({ k: 'glyph', ch, x, y, x0: x, vx: drift, vy: -rise, g: 0, d: 1, c: color, s: size, sway, ph: rnd(0, 6), font, t: 0, life });
    kick();
  }

  /* a short line over his head, Egyptian. Stays inside the screen: slides sideways at the
     edges (the tail keeps pointing at him) and drops under him when there is no room above.
     Time on screen follows the length of the line. */
  function say(text, getHead, getFoot) {
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.className = 'ofx-bubble'; bubble.dir = 'rtl'; bubble.setAttribute('aria-hidden', 'true');
      document.body.append(bubble); window.OrdisTop && OrdisTop.lift(bubble);
    }
    bubble.textContent = text;
    bubble._get = getHead; bubble._foot = getFoot;
    bubble.classList.remove('show'); void bubble.offsetWidth; bubble.classList.add('show');
    clearTimeout(bubble._t);
    bubble._t = setTimeout(() => bubble.classList.remove('show'), Math.min(5200, 1500 + [...text].length * 55));
    follow();
  }
  function follow() {
    if (!bubble || !bubble.classList.contains('show') || !bubble._get) return;
    const p = bubble._get(), bw = bubble.offsetWidth, bh = bubble.offsetHeight, m = 8;
    let below = p.y - bh - 10 < m;
    let y = below ? (bubble._foot ? bubble._foot().y + 10 : p.y + 10) : p.y - bh - 10;
    y = Math.max(m, Math.min(innerHeight - bh - m, y));
    const x = Math.max(m, Math.min((document.documentElement.clientWidth || innerWidth) - bw - m, p.x - bw / 2));
    bubble.classList.toggle('below', below);
    bubble.style.setProperty('--tail', Math.max(14, Math.min(bw - 14, p.x - x)) + 'px');
    bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    requestAnimationFrame(follow);
  }

  function star(x, y, r, rot, c) {
    cx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
      cx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    cx.closePath(); cx.fillStyle = c; cx.fill();
  }

  let lastT = performance.now();
  function tick(now) {
    const dt = Math.min(40, now - lastT); lastT = now;
    const f = dt / 16;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, innerWidth, innerHeight);
    cx.globalCompositeOperation = 'lighter';
    parts = parts.filter(p => (p.t += dt) < p.life);
    for (const p of parts) {
      const k = 1 - p.t / p.life;
      if (p.k === 'glyph') {
        p.y += p.vy * f; p.x0 += p.vx * f;
        p.x = p.x0 + Math.sin(p.t / 260 + p.ph) * p.sway * (p.t / p.life + .2);
        const grow = .6 + .7 * Math.min(1, p.t / (p.life * .5));
        cx.globalAlpha = Math.min(1, (p.t / 220)) * Math.min(1, k * 2.2);
        cx.shadowColor = p.c; cx.shadowBlur = 10; cx.fillStyle = p.c;
        cx.font = p.font.replace('SIZE', Math.round(p.s * grow)); cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText(p.ch, p.x, p.y);
        continue;
      }
      if (p.k === 'ring') {
        const r = p.r0 + (p.r1 - p.r0) * (1 - k * k);
        cx.globalAlpha = k * .9; cx.strokeStyle = p.c; cx.lineWidth = 3 * k + .5;
        cx.shadowColor = p.c; cx.shadowBlur = 12;
        cx.beginPath(); cx.ellipse(p.x, p.y, r, r * p.flat, 0, 0, Math.PI * 2); cx.stroke();
        continue;
      }
      p.vx *= Math.pow(p.d, f); p.vy = p.vy * Math.pow(p.d, f) + p.g * f;
      p.x += p.vx * f; p.y += p.vy * f;
      cx.globalAlpha = Math.min(1, k * 1.4);
      cx.shadowColor = p.c; cx.shadowBlur = p.k === 'conf' ? 0 : 8;
      cx.fillStyle = p.c;
      if (p.k === 'conf') { p.rot += p.vr * f; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }
      else cx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    if (stars) {
      const h = stars.get(), t = (now - stars.t0) / 1000;
      cx.globalAlpha = 1; cx.shadowColor = '#f2d28b'; cx.shadowBlur = 10;
      for (let i = 0; i < 3; i++) {
        const a = t * 4.2 + i * Math.PI * 2 / 3;
        const x = h.x + Math.cos(a) * h.r, y = h.y + Math.sin(a) * h.r * .32;
        const front = Math.sin(a) > 0;
        star(x, y, (front ? 1 : .7) * h.s, t * 3 + i, front ? '#f2d28b' : '#a98436');
      }
    }
    cx.shadowBlur = 0; cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    if (parts.length || stars) requestAnimationFrame(tick);
    else { running = false; cx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  window.OrdisFX = { glyph, sparks, trail, ring, confetti, dizzyStars, say };
})();
