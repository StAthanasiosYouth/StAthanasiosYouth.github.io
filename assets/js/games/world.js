/**
 * «المنارة», the Quiz's world: a night sea before Alexandria, drawn live behind the page (the sky, the sea and the beam in one
 * small shader; the lighthouse, the city and the ships are pictures: tools/games-art/). It tells the game's own state:
 *   dawn(0…1)        the night turns to morning as the questions pass
 *   light(el)        the lighthouse points at an element (the right answer); nothing = it turns slowly
 *   fleet([{ id, n, name, at 0…1, tag }])   a ship for each player; at = how near the harbour
 * moving: false = a still picture (the host's console, which may share its computer with the projector).
 * Without WebGL the same sky stands still. It sleeps in a hidden tab; reduced motion gets one still picture.
 */
import { h } from '../dom.js';

const ART = new URL('../../img/games/', import.meta.url).href;
export const shipArt = n => `${ART}ship-${(n - 1) % 8}.webp`;
export const signArt = i => `${ART}sign-${i}.webp`;
export const towerArt = ART + 'tower.webp';
const still = matchMedia('(prefers-reduced-motion: reduce)');

const FRAG = `precision highp float;
uniform vec2 R; uniform float T, D, H, B, F; uniform vec2 L;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
vec3 sky(vec2 p){                                   // p.y: 0 at the horizon, 1 at the top
  float y = clamp(p.y, 0., 1.);
  vec3 night = mix(mix(vec3(.62, .25, .52), vec3(.22, .13, .50), smoothstep(0., .34, y)), vec3(.035, .035, .17), smoothstep(.25, 1., y));
  vec3 day = mix(mix(vec3(1., .74, .42), vec3(.93, .46, .48), smoothstep(0., .3, y)), vec3(.20, .24, .56), smoothstep(.2, 1., y));
  vec3 c = mix(night, day, D);
  float cl = fbm(vec2(p.x * 1.7 + T * .006, p.y * 6.5)); cl = smoothstep(.48, .86, cl) * smoothstep(0., .1, y) * (1. - smoothstep(.35, .8, y));
  c += cl * mix(vec3(.24, .12, .30), vec3(.5, .28, .16), D);
  return c;
}
void main(){
  vec2 uv = gl_FragCoord.xy / R; float as = R.x / R.y; vec2 q = vec2(uv.x * as, uv.y); vec3 c; vec2 f = vec2(L.x * as, L.y);
  float w = H - uv.y;
  if (w < 0.) {
    vec2 p = vec2(q.x, -w / (1. - H)); c = sky(p);
    vec2 g = floor(q * 90.); float s = hash(g); vec2 o = fract(q * 90.) - .5 - (vec2(hash(g + 3.), hash(g + 9.)) - .5) * .7;
    c += step(.962, s) * smoothstep(.13, 0., length(o)) * (.45 + .55 * sin(T * (1. + s * 2.) + s * 90.)) * smoothstep(.1, .5, p.y) * (1. - D) * 1.3;
    vec2 sun = vec2(as * .62, H + .02); c += D * vec3(1., .72, .36) * (.9 * exp(-length(q - sun) * 7.) + .35 * exp(-length(q - sun) * 2.2));
  } else {
    float z = 1. / (w / H + .07); vec2 p = vec2((q.x - as * .5) * z * 1.3, z * 2.2);
    float n = fbm(vec2(p.x * 2.4 + T * .18, p.y * 3.4 - T * .32)) + .5 * noise(vec2(p.x * 9. - T * .5, p.y * 11. + T * .6));
    float d = n - .72; vec2 m = vec2(q.x + d * .1, clamp(w / H * .75 + d * .22, 0., 1.));
    c = sky(m) * mix(.56, .74, D) + mix(vec3(.0, .05, .10), vec3(.02, .07, .10), D);
    float spark = smoothstep(.16, .42, d);
    c += spark * mix(vec3(.30, .24, .55), vec3(1., .62, .34), D) * .34;
    float col = exp(-pow((q.x - f.x + d * .12) / (.055 + w * .34), 2.)); c += F * col * (.16 + spark * 1.5) * vec3(1., .62, .22) * (1. - .4 * D);
    float sc = exp(-pow((q.x - as * .62 + d * .1) / (.06 + w * .5), 2.)); c += D * sc * (.14 + spark) * vec3(1., .7, .36);
    c *= 1. - .34 * smoothstep(.3, 1., w / H);
  }
  // the beam: two long cones from the fire, seen in the air's own haze
  vec2 v = q - f; float r = length(v); float a = atan(v.y, v.x); float beam = 0.;
  for (int i = 0; i < 2; i++) { float da = abs(mod(a - B - float(i) * 3.14159 + 3.14159, 6.28318) - 3.14159); beam += exp(-pow(da / (.05 + .012 / (r + .05)), 2.)) * (i == 0 ? 1. : .55); }
  float haze = .62 + .6 * fbm(q * 3.2 + vec2(T * .05, 0.));
  c += F * beam * haze * exp(-r * .85) * vec3(1., .80, .48) * .74 * (1. - .55 * D);
  c += F * (exp(-r * 9.) * 1.25 + exp(-r * 2.6) * .22) * vec3(1., .66, .30) * (.94 + .06 * sin(T * 7.));
  c = c / (1. + max(max(c.r, c.g), c.b) * .16); c += (hash(gl_FragCoord.xy + fract(T)) - .5) * .014;
  gl_FragColor = vec4(c, 1.);
}`;

export function world({ tower = true, horizon = .24, fleet: withFleet = true, moving = true, sharp = 1 } = {}) {
  const canvas = h('canvas', { class: 'gw-sky' });
  const house = tower ? h('img', { class: 'gw-tower', src: ART + 'tower.webp', alt: '', width: 860, height: 1290 }) : null;
  const ships = h('div', { class: 'gw-fleet' });
  const ray = h('div', { class: 'gw-ray' });
  const root = h('div', { class: 'gw', 'aria-hidden': 'true' }, canvas, h('img', { class: 'gw-city', src: ART + 'city.webp', alt: '' }), house, withFleet ? ships : null);
  document.body.prepend(root);
  document.body.append(ray);
  document.documentElement.style.setProperty('--horizon', String(horizon));
  const gl = moving && canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  let u = null, dawn = 0, dawnTo = 0, angle = .5, target = null, last = 0, frame = 0, slow = 0, scale = Math.min(1, 1280 / innerWidth) * (tower ? 1 : .6) * sharp;

  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(p, 'a');
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      u = Object.fromEntries(['R', 'T', 'D', 'H', 'B', 'F', 'L'].map(k => [k, gl.getUniformLocation(p, k)]));
    } else console.warn('games: the sky did not compile', gl.getProgramInfoLog(p));
  }
  if (!u) root.classList.add('is-flat');

  const fire = () => { if (!house) return { x: innerWidth * .5, y: -innerHeight * .2 }; const r = house.getBoundingClientRect(); return { x: r.left + r.width * .5, y: r.top + r.height * .19 }; };

  function paint(now) {
    frame = 0;
    const dt = Math.min(.1, (now - last) / 1000 || 0);
    last = now;
    dawn += (dawnTo - dawn) * Math.min(1, dt * .7);
    const f = fire();
    if (target && target.isConnected) {
      const r = target.getBoundingClientRect(), to = Math.atan2(-(r.top + r.height / 2 - f.y), r.left + r.width / 2 - f.x);
      angle += Math.atan2(Math.sin(to - angle), Math.cos(to - angle)) * Math.min(1, dt * 5);
    } else angle += dt * .16;
    if (u) {
      const w = Math.round(innerWidth * scale), ht = Math.round(innerHeight * scale);
      if (canvas.width !== w || canvas.height !== ht) { canvas.width = w; canvas.height = ht; gl.viewport(0, 0, w, ht); }
      gl.uniform2f(u.R, w, ht); gl.uniform1f(u.T, now / 1000 % 3600); gl.uniform1f(u.D, dawn); gl.uniform1f(u.H, horizon); gl.uniform1f(u.B, angle); gl.uniform1f(u.F, tower ? 1 : 0);
      gl.uniform2f(u.L, f.x / innerWidth, 1 - f.y / innerHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (dt > .034 && ++slow > 40 && scale > .35) { scale *= .75; slow = 0; }      // a weak computer gets a softer sky, not a slow game
    }
    if (!document.hidden && !still.matches) frame = requestAnimationFrame(paint);
  }
  const go = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const settle = () => { if (still.matches) { dawn = dawnTo; if (target) { const f = fire(), r = target.getBoundingClientRect(); angle = Math.atan2(-(r.top + r.height / 2 - f.y), r.left + r.width / 2 - f.x); } go(); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); go(); } });
  addEventListener('resize', () => { go(); aim(); });
  if (moving) go();

  function aim() {
    ray.classList.toggle('is-on', !!target);
    if (!target) return;
    const f = fire(), r = target.getBoundingClientRect(), x = n => (n / innerWidth * 100).toFixed(2) + '%', y = n => (n / innerHeight * 100).toFixed(2) + '%';
    const side = f.x < r.left ? r.left + r.height * .16 : r.right - r.height * .16;
    ray.style.setProperty('--ray', `polygon(${x(f.x)} ${y(f.y - 3)}, ${x(side)} ${y(r.top + r.height * .12)}, ${x(side)} ${y(r.bottom - r.height * .12)}, ${x(f.x)} ${y(f.y + 3)})`);
    ray.style.setProperty('--fx', x(f.x)); ray.style.setProperty('--fy', y(f.y));
  }

  const boats = new Map();
  return {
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
