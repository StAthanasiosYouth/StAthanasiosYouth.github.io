/**
 * The world behind a game, in the look the host chose (looks.js): its sky, ground and air are drawn live in one small shader;
 * the mark, the horizon and the players' small things are pictures (tools/games-art/). It tells the game's own state:
 *   look(id, frame)  changes to another look, or another frame for the words, its pictures ready first
 *   dawn(0…1)        the day comes as the questions pass (in the ark's: the rain stops and the rainbow shows)
 *   light(el)        the mark's light points at an element (the right answer); nothing = the lighthouse's turns slowly
 *   fleet([{ id, n, name, at 0…1, tag }])   a ship (camel, dove …) for each player; at = how near the mark
 * moving: false = a still picture (the host's console, which may share its computer with the projector).
 * Without WebGL the same sky stands still. It sleeps in a hidden tab; reduced motion gets one still picture.
 */
import { h } from '../dom.js';
import { FIRST, FRAMES, LOOKS, deepOf, flatOf, frameOf, lookOf, shaderOf } from './looks.js';

const ART = new URL('../../img/games/', import.meta.url).href;
let now = FIRST, framed = LOOKS[FIRST].frame;        // the look on this page, and whose frame its words stand in
export const artOf = (id, name) => `${ART}${lookOf(id)}/${name}.webp`;
export const shipArt = n => artOf(now, 'ride-' + (n - 1) % 8);
export const frameArt = (id, name) => `${ART}frames/${id}/${name}.webp`;
export const signArt = i => frameArt(framed, 'sign-' + i);
export const tileArt = i => frameArt(framed, 'tile-' + i);
export const markArt = id => artOf(id || now, 'mark');
export const words = () => { const [ready, arrived, all] = LOOKS[now].words; return { ready, arrived, all }; };
const still = matchMedia('(prefers-reduced-motion: reduce)');

const FRAG = `uniform vec2 R; uniform float T, D, H, B, F; uniform vec2 L;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
vec3 sky(vec2 p){                                   // p.y: 0 at the horizon, 1 at the top
  float y = clamp(p.y, 0., 1.);
  vec3 c = mix(mix(mix(N0, N1, smoothstep(0., .34, y)), N2, smoothstep(.25, 1., y)), mix(mix(Y0, Y1, smoothstep(0., .3, y)), Y2, smoothstep(.2, 1., y)), D);
#ifdef CLOUDS
  float cl = fbm(vec2(p.x * 1.7 + T * .006, p.y * 6.5)); cl = smoothstep(.48, .86, cl) * smoothstep(0., .1, y) * (1. - smoothstep(.35, .8, y));
  c += cl * mix(N0 * .42, Y0 * .4, D);
#endif
#ifdef NEBULA
  float nb = fbm(p * 1.5 + vec2(T * .004, 3.)), nc = fbm(p * 2.6 + 11.); c += (vec3(.34, .12, .46) * smoothstep(.42, .85, nb) + vec3(.05, .24, .42) * smoothstep(.45, .9, nc)) * (.5 + .7 * D);
#endif
  return c;
}
/* small things in the air: a grid of them, each with its own place, falling (or rising) at its own pace */
vec3 bits(vec2 q, float n, float fall, float sway){
  float col = floor(q.x * n), sp = .7 + .6 * hash(vec2(col, 1.)); vec2 p = vec2(q.x * n, q.y * n + T * fall * sp); vec2 g = floor(p); float s = hash(g + .5);
  vec2 o = fract(p) - .5 - vec2(.3 * sin(T * sway + s * 40.), (hash(g + 7.) - .5) * .5); return vec3(o, s);
}
void main(){
  vec2 uv = gl_FragCoord.xy / R; float as = R.x / R.y; vec2 q = vec2(uv.x * as, uv.y); vec3 c; vec2 f = vec2(L.x * as, L.y);
  float w = H - uv.y; vec2 sun = vec2(as * .62, H + .02);
  if (w < 0.) {
    vec2 p = vec2(q.x, -w / (1. - H)); c = sky(p);
#ifdef STARS
    vec2 g = floor(q * 90.); float s = hash(g); vec2 o = fract(q * 90.) - .5 - (vec2(hash(g + 3.), hash(g + 9.)) - .5) * .7;
  #ifdef NEBULA
    c += step(.93, s) * smoothstep(.15, 0., length(o)) * (.55 + .45 * sin(T * (1. + s * 2.) + s * 90.));
  #else
    c += step(.962, s) * smoothstep(.13, 0., length(o)) * (.45 + .55 * sin(T * (1. + s * 2.) + s * 90.)) * smoothstep(.1, .5, p.y) * (1. - D) * 1.3;
  #endif
#endif
#ifdef PLANET
    vec2 pc = q - vec2(as * .84, .80); float pr = length(pc), R1 = .105; float ang = .35; vec2 rq = vec2(pc.x * cos(ang) + pc.y * sin(ang), (pc.y * cos(ang) - pc.x * sin(ang)) * 3.6); float rr = length(rq);
    float ring = smoothstep(.15, .156, rr) * smoothstep(.222, .214, rr) * (.55 + .45 * sin(rr * 420.)); vec3 pl = mix(vec3(.93, .58, .34), vec3(.55, .25, .42), fbm(vec2(pc.x * 3., (pc.y - pc.x * .35) * 24.))) * smoothstep(-.12, .11, dot(pc, normalize(vec2(-.6, .8))) + .02);
    float disc = smoothstep(R1, R1 - .003, pr); c = mix(c, pl, disc); c += ring * vec3(.95, .78, .55) * .6 * (rq.y > 0. ? 1. - disc : 1.);
#endif
#ifdef BOW
    float b = length((q - vec2(as * .6, H - .12)) * vec2(.82, 1.)), k = (b - .60) / .085; if (k > 0. && k < 1.) { vec3 bow = clamp(abs(mod((1. - k) * .8 * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); c += bow * sin(k * 3.14159) * .42 * smoothstep(.25, .8, D); }
#endif
#ifdef SUN
    c += D * Y0 * (.8 * exp(-length(q - sun) * 7.) + .32 * exp(-length(q - sun) * 2.2));
#endif
  } else {
    float z = 1. / (w / H + .07); vec2 p = vec2((q.x - as * .5) * z * 1.3, z * 2.2); float near = w / H;
    float glow = exp(-pow((q.x - f.x) / (.16 + w * .9), 2.)) * (1. - near * .5);
#ifdef WATER
    float n = fbm(vec2(p.x * 2.4 + T * .18, p.y * 3.4 - T * .32)) + .5 * noise(vec2(p.x * 9. - T * .5, p.y * 11. + T * .6));
    float d = n - .72; vec2 m = vec2(q.x + d * .1, clamp(near * .75 + d * .22, 0., 1.));
    c = sky(m) * mix(.56, .74, D) + G0 * .5;
    float spark = smoothstep(.16, .42, d);
    c += spark * mix(N0 * .5 + .12, Y0, D) * .34;
    float col = exp(-pow((q.x - f.x + d * .12) / (.055 + w * .34), 2.)); c += F * col * (.16 + spark * 1.5) * vec3(1., .62, .22) * (1. - .4 * D);
    float sc = exp(-pow((q.x - as * .62 + d * .1) / (.06 + w * .5), 2.)); c += D * sc * (.14 + spark) * vec3(1., .7, .36);
    c *= 1. - .34 * smoothstep(.3, 1., near);
#endif
#ifdef LAND
    float n = fbm(vec2(p.x * 1.3, p.y * 2.6)); c = mix(G0, G1, smoothstep(0., .95, near)) * (.72 + .56 * n) * (.8 + .45 * D);
  #ifdef GRASS
    float bl = noise(vec2(q.x * 150., w * 60.)) * .6 + noise(vec2(q.x * 60., w * 34.)) * .4; c *= .74 + .5 * bl; float fl = hash(floor(vec2(p.x * 7., p.y * 7.))); c += step(.965, fl) * smoothstep(.34, .1, length(fract(vec2(p.x * 7., p.y * 7.)) - .5)) * mix(vec3(.5, .2, .36), vec3(.55, .45, .1), hash(vec2(fl, 2.))) * smoothstep(0., .25, near);
  #elif defined(CRATER)
    vec2 cg = vec2(p.x * 1.1, p.y * 1.5), ci = floor(cg), cf = fract(cg) - .5; float cs = hash(ci), cr = length(cf + (cs - .5) * .3); c *= 1. - step(.45, cs) * .42 * smoothstep(.27, .2, cr); c += step(.45, cs) * .1 * smoothstep(.05, 0., abs(cr - .27));
  #elif defined(CAUSTIC)
    float ca = pow(1. - abs(fbm(vec2(p.x * 3. + T * .16, p.y * 4. - T * .1)) * 2. - 1.), 9.); c += ca * vec3(.25, .6, .62) * (.35 + .4 * D) * (1. - near * .4);
  #else
    float dn = fbm(vec2(p.x * .55 + 4., p.y * .9)); c *= .78 + .62 * smoothstep(.3, .7, dn); c *= 1. + .07 * sin((p.y + p.x * .35) * 16. + dn * 22.) * smoothstep(.25, .7, near);      // wide drifts, and the wind's lines near the eye
  #endif
    c += F * glow * vec3(.34, .22, .09);
#endif
#ifdef FLOOR
    vec2 tl = vec2(p.x * 1.15, p.y * 1.2); vec2 id = floor(tl), ed = abs(fract(tl) - .5); float ck = mod(id.x + id.y, 2.); c = mix(G0, G1, .25 + .6 * near) * (.62 + .55 * ck) * (.85 + .25 * fbm(tl * 2.3)); c *= 1. - .4 * smoothstep(.475, .495, max(ed.x, ed.y));
    c = mix(c, sky(vec2(q.x, near * .5)), .22); c += F * exp(-pow((q.x - f.x) / (.1 + w * .5), 2.)) * vec3(.55, .33, .13) * (1. - .55 * near); c *= .85 + .3 * D;
#endif
#ifdef TRACK
    float ln = near * 5.2; float le = abs(fract(ln) - .5); c = mix(G0, G1, near * .8) * (.85 + .25 * noise(vec2(p.x * 20., p.y * 30.))); c += smoothstep(.465, .49, le) * step(.3, near) * vec3(.42, .36, .5) * step(.4, fract(p.x * 1.1 + T * .0)); c += F * glow * vec3(.36, .22, .1); c *= .9 + .25 * D;
#endif
  }
#ifdef RAYS
  { float a0 = (q.x - as * .5) / (1.55 - uv.y) * 5.; float ry = fbm(vec2(a0 * 1.6 + T * .05, T * .03)); ry = smoothstep(.45, .85, ry) * smoothstep(-.1, 1., uv.y); c += ry * (.22 + .26 * D) * mix(Y0, vec3(1., .92, .75), .35); }
#endif
#ifdef SPOTS
  for (int i = 0; i < 4; i++) { float fi = float(i); vec2 o = vec2(as * (.14 + fi * .245), 1.06); vec2 v = o - q; float a = atan(v.x, v.y) - .42 * sin(T * (.22 + fi * .05) + fi * 1.9); float cone = exp(-pow(a / .075, 2.)) * smoothstep(1.25, .1, v.y); c += cone * (mod(fi, 2.) < .5 ? vec3(1., .62, .25) : vec3(.35, .6, 1.)) * .34; }
#endif
#ifdef SNOW
  for (int i = 0; i < 3; i++) { vec3 b = bits(q + float(i) * 3.7, 9. + float(i) * 7., .5 + float(i) * .25, .8); c += step(.45, b.z) * smoothstep(.1 - float(i) * .015, .02, length(b.xy)) * (.62 - float(i) * .13); }
#endif
#ifdef RAIN
  { vec2 r = vec2(q.x + q.y * .16, q.y); float col = floor(r.x * 110.), sp = hash(vec2(col, 4.)); float y = fract(r.y * 1.7 + T * (1.6 + sp) + sp * 9.); c += step(.55, sp) * smoothstep(.5, .1, abs(fract(r.x * 110.) - .5)) * smoothstep(.8, 1., y) * .2 * (1. - smoothstep(.15, .6, D)); }
#endif
#ifdef BUBBLES
  for (int i = 0; i < 2; i++) { vec3 b = bits(q + float(i) * 5.1, 6. + float(i) * 6., -.45, 1.2); float r = length(b.xy), rad = .05 + .07 * fract(b.z * 7.); c += step(.72, b.z) * (smoothstep(.025, 0., abs(r - rad)) * .5 + smoothstep(rad, 0., r) * .12) * vec3(.7, .95, 1.); }
#endif
#ifdef DUST
  { vec3 b = bits(q, 11., -.06, .5); c += step(.55, b.z) * smoothstep(.07, 0., length(b.xy)) * (.3 + .3 * sin(T * 1.3 + b.z * 60.)) * vec3(1., .82, .45); }
#endif
#ifdef CONFETTI
  { vec3 b = bits(q, 13., .55, 1.6); float t = T * 3. + b.z * 50.; vec2 o = vec2(b.x, b.y * (1.3 + .9 * sin(t))); c = mix(c, .55 + .45 * cos(6.283 * (b.z * 7. + vec3(0., .33, .67))), step(.88, b.z) * step(abs(o.x), .09) * step(abs(o.y), .13) * .8); }
#endif
  // the light on the mark; the lighthouse's own has two long cones, seen in the air's haze
  vec2 v = q - f; float r = length(v);
#ifdef BEAM
  float a = atan(v.y, v.x); float beam = 0.;
  for (int i = 0; i < 2; i++) { float da = abs(mod(a - B - float(i) * 3.14159 + 3.14159, 6.28318) - 3.14159); beam += exp(-pow(da / (.05 + .012 / (r + .05)), 2.)) * (i == 0 ? 1. : .55); }
  float haze = .62 + .6 * fbm(q * 3.2 + vec2(T * .05, 0.));
  c += F * beam * haze * exp(-r * .85) * vec3(1., .80, .48) * .74 * (1. - .55 * D);
#endif
  c += F * (exp(-r * 9.) * 1.25 + exp(-r * 2.6) * .22) * vec3(1., .66, .30) * (.94 + .06 * sin(T * 7.));
  c = c / (1. + max(max(c.r, c.g), c.b) * .16); c += (hash(gl_FragCoord.xy + fract(T)) - .5) * .014;
  gl_FragColor = vec4(c, 1.);
}`;

export function world({ tower = true, horizon = .24, fleet: withFleet = true, moving = true, sharp = 1, look = FIRST, frame } = {}) {
  const canvas = h('canvas', { class: 'gw-sky' });
  const house = tower ? h('img', { class: 'gw-tower', alt: '', width: 860, height: 1290 }) : null;
  const ships = h('div', { class: 'gw-fleet' });
  const ray = h('div', { class: 'gw-ray' });
  const far = h('img', { class: 'gw-city', alt: '' });
  const root = h('div', { class: 'gw', 'aria-hidden': 'true' }, canvas, far, house, withFleet ? ships : null);
  document.body.prepend(root);
  document.body.append(ray);
  document.documentElement.style.setProperty('--horizon', String(horizon));
  const gl = moving && canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  let u = null, program = null, asked = '', dawn = 0, dawnTo = 0, angle = .5, target = null, last = 0, tick = 0, slow = 0, scale = Math.min(1, 1280 / innerWidth) * (tower ? 1 : .6) * sharp;

  const shade = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  if (gl) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  /* the sky of this look */
  function skyOf(id) {
    if (!gl) return;
    const p = gl.createProgram();
    gl.attachShader(p, shade(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(p, shade(gl.FRAGMENT_SHADER, 'precision highp float;\n' + shaderOf(id) + FRAG));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!ok) console.warn('games: the sky did not compile', id, gl.getProgramInfoLog(p), gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' '));
    if (program) gl.deleteProgram(program);
    program = ok ? p : null;
    if (ok) gl.useProgram(p);
    u = ok ? Object.fromEntries(['R', 'T', 'D', 'H', 'B', 'F', 'L'].map(k => [k, gl.getUniformLocation(p, k)])) : null;
  }
  function dress(frame) {
    framed = frame;
    for (const name of ['panel', 'row', 'dial', ...[0, 1, 2, 3].flatMap(i => ['tile-' + i, 'sign-' + i])]) document.documentElement.style.setProperty('--art-' + name, `url("${frameArt(frame, name)}")`);
    document.documentElement.toggleAttribute('data-ink', !!FRAMES[frame].ink);
    document.documentElement.dataset.frame = frame;
  }
  function wear(id) {
    now = id;
    const css = document.documentElement.style;
    css.setProperty('--deep', deepOf(id));
    css.setProperty('--flat', flatOf(id, horizon));
    for (const name of ['door', 'digit']) css.setProperty('--art-' + name, `url("${artOf(id, name)}")`);
    document.documentElement.dataset.look = id;
    far.src = artOf(id, 'far');
    if (house) house.src = markArt(id);
    skyOf(id);
    root.classList.toggle('is-flat', !u);
    ships.classList.toggle('is-walk', !!LOOKS[id].walk);
    for (const b of boats.values()) b.firstChild.src = shipArt(Number(b.dataset.n));
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still.matches ? 1 : 600 });
    go();
  }
  const ready = src => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); };
  const boats = new Map();

  const fire = () => { if (!house) return { x: innerWidth * .5, y: -innerHeight * .2 }; const r = house.getBoundingClientRect(); return { x: r.left + r.width * LOOKS[now].fire[0], y: r.top + r.height * LOOKS[now].fire[1] }; };

  function paint(ms) {
    tick = 0;
    const dt = Math.min(.1, (ms - last) / 1000 || 0);
    last = ms;
    dawn += (dawnTo - dawn) * Math.min(1, dt * .7);
    const f = fire();
    if (target && target.isConnected) {
      const r = target.getBoundingClientRect(), to = Math.atan2(-(r.top + r.height / 2 - f.y), r.left + r.width / 2 - f.x);
      angle += Math.atan2(Math.sin(to - angle), Math.cos(to - angle)) * Math.min(1, dt * 5);
    } else angle += dt * .16;
    if (u) {
      const w = Math.round(innerWidth * scale), ht = Math.round(innerHeight * scale);
      if (canvas.width !== w || canvas.height !== ht) { canvas.width = w; canvas.height = ht; gl.viewport(0, 0, w, ht); }
      gl.uniform2f(u.R, w, ht); gl.uniform1f(u.T, ms / 1000 % 3600); gl.uniform1f(u.D, dawn); gl.uniform1f(u.H, horizon); gl.uniform1f(u.B, angle); gl.uniform1f(u.F, tower ? 1 : 0);
      gl.uniform2f(u.L, f.x / innerWidth, 1 - f.y / innerHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (dt > .034 && ++slow > 40 && scale > .35) { scale *= .75; slow = 0; }      // a weak computer gets a softer sky, not a slow game
    }
    if (!document.hidden && !still.matches) tick = requestAnimationFrame(paint);
  }
  const go = () => { if (moving && !tick) tick = requestAnimationFrame(paint); };
  const settle = () => { if (still.matches) { dawn = dawnTo; if (target) { const f = fire(), r = target.getBoundingClientRect(); angle = Math.atan2(-(r.top + r.height / 2 - f.y), r.left + r.width / 2 - f.x); } go(); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); go(); } });
  addEventListener('resize', () => { go(); aim(); });

  function aim() {
    ray.classList.toggle('is-on', !!target);
    if (!target) return;
    // a cone of light with no edge: it opens from the fire to the answer's height and melts away across the answer
    const f = fire(), r = target.getBoundingClientRect(), dx = r.left + r.width / 2 - f.x, dy = r.top + r.height / 2 - f.y, far = Math.hypot(dx, dy), open = Math.atan2(r.height * .8, far - r.width * .3);
    const put = (k, v) => ray.style.setProperty('--' + k, v);
    put('x', f.x.toFixed(1) + 'px'); put('y', f.y.toFixed(1) + 'px'); put('turn', Math.atan2(dy, dx).toFixed(4) + 'rad'); put('open', open.toFixed(4) + 'rad');
    put('long', (far + r.width * .42).toFixed(1) + 'px'); put('wide', (2 * Math.tan(open) * (far + r.width * .42)).toFixed(1) + 'px');
  }

  if (look) { const id = lookOf(look), fr = frameOf(frame, id); asked = id + fr; dress(fr); wear(id); }
  return {
    /* (its pictures are fetched first: the wall goes from one whole look to another) */
    look(id, frame) {
      id = lookOf(id);
      frame = frameOf(frame, id);
      const want = id + frame;
      if (want === asked) return;
      asked = want;
      Promise.all([ready(artOf(id, 'far')), house && ready(markArt(id)), ...['panel', 'tile-0', 'tile-1', 'tile-2', 'tile-3'].map(n => ready(frameArt(frame, n)))]).then(() => { if (asked !== want) return; dress(frame); if (now !== id || !document.documentElement.dataset.look) wear(id); });
    },
    dawn(v) { dawnTo = v; if (!last) dawn = v; settle(); },
    light(el) { target = el || null; aim(); settle(); },
    fleet(list, mode = '') {
      ships.dataset.mode = mode;
      const here = new Set(list.map(s => String(s.id)));
      for (const [id, b] of boats) if (!here.has(id)) { b.remove(); boats.delete(id); }
      list.forEach((s, i) => {
        let b = boats.get(String(s.id));
        if (!b) {
          b = h('div', { class: 'gw-ship' }, h('img', { src: shipArt(s.n), alt: '' }), h('span', {}, s.name));
          b.dataset.n = s.n;
          b.style.setProperty('--n', String(s.n % 9));
          b.style.setProperty('--bob', `-${(s.n * 1.37) % 5}s`);
          boats.set(String(s.id), b);
          ships.append(b);
        }
        b.style.setProperty('--at', s.at.toFixed(4));
        b.style.setProperty('--row', String(s.row ?? s.n % 3));
        b.style.zIndex = String(10 + (s.row ?? s.n % 3));
        b.classList.toggle('is-named', !!s.tag);
        b.dataset.i = i;
      });
    }
  };
}
