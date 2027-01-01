/*
 * The sky behind the whole page of the app: every place has its own light, and one flows into the next with the scroll.
 * One WebGL picture, drawn small and stretched. On the way in it is a tunnel of light, and the app's icon is a window:
 * outside it the first sky, inside it the other world. Without WebGL, app.css's own gradients stay.
 */

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAG = `
precision highp float;
uniform vec2 R; uniform float T, G, W, L;
uniform vec3 A0, A1, A2, B0, B1, B2;
uniform vec4 X;
uniform float P, K[7], O[7];
uniform vec4 D;
uniform vec4 S;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }

vec3 ground(vec2 u, vec3 top, vec3 low, vec3 glow) {
  vec2 q = u * 1.25;
  float n = fbm(q + vec2(T * .025, -G * .22));
  float m = fbm(q * 1.5 + n * 1.7 + vec2(G * .12, T * .02));
  vec3 c = mix(low, top, smoothstep(-.62, .62, u.y + (n - .5) * .95));
  c += glow * smoothstep(.36, .86, m) * .8;
  c += glow * .3 * exp(-dot(u - vec2(.0, -.1), u - vec2(.0, -.1)) * 5.);
  return c;
}

// points of light coming at you; the faster you go in, the longer they are drawn
float stars(vec2 u) {
  float r = length(u), a = atan(u.y, u.x) / 6.28318 + .5, s = 0.;
  for (int i = 0; i < 4; i++) {
    float f = float(i), n = 46. + f * 38., id = floor(a * n), h = hash(vec2(id, f + 3.1)), k = hash(vec2(id + 9.7, f));
    float z = fract(h * 7.3 + G * (.22 + .3 * k) + T * .008), far = z * z * z * 1.35 + .015;
    float len = .006 + W * .3 * z, d = smoothstep(far - len, far, r) * smoothstep(far + .006, far, r);
    float side = abs(fract(a * n) - .5) * r / n * 6.28, thin = smoothstep(max(P, .0012 + .0022 * z), 0., side);
    s += d * thin * smoothstep(0., .25, z) * (.35 + .65 * k);
  }
  return s;
}

// the doors, one behind the other: a round top on straight sides
float arch(vec2 p, vec2 h) { return p.y > h.y - h.x ? length(vec2(p.x, p.y - h.y + h.x)) - h.x : max(abs(p.x) - h.x, -h.y - p.y); }

float box(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }

void main() {
  vec2 px = gl_FragCoord.xy, u = (px - .5 * R) / min(R.x, R.y);
  u.y *= mix(1., .78, step(R.x, R.y));
  float d = box(px - X.xy, X.z, X.w), in_ = smoothstep(1., -1., d);
  vec3 c = vec3(0.);
  if (in_ < 1.) c += (1. - in_) * ground(u, A0, A1, A2);
  if (in_ > 0.) {
    vec3 w = ground(u, B0, B1, B2);
    if (W > .01) {
      float r = length(u) + .0001; vec2 way = u / r;
      float ring = pow(.5 + .5 * cos(6.28318 * (log(r) * .9 - G * 1.3)), 14.);
      float beams = pow(noise(way * 5.07 + vec2(20.37, 20.71 + G * .8)) * noise(way * 13.13 + 50.41), 1.6);
      w += W * (B2 * ring * .55 * smoothstep(.03, .5, r) + (B2 + .25) * beams * 1.5 * smoothstep(.02, .7, r));
      w += W * (B2 * .6 + .4) * .05 / (r + .05);
    }
    for (int i = 0; i < 7; i++) {
      if (O[i] < .01) continue;
      float a = abs(arch((px - D.xy) / K[i], D.zw)) * K[i], line = 2. * D.z / 420. * K[i] + .6;
      w += O[i] * vec3(.97, .86, .61) * (smoothstep(line + 1., line - .4, a) * .8 + exp(-a / (line * 9.)) * .22);
    }
    c += in_ * w;
  }
  c += stars(u) * mix(smoothstep(.06, .4, length(u)), 1., W) * mix(vec3(1.), B2 + .45, .5) * (.55 + W * .9);
  c += (B2 * .7 + .3) * exp(-abs(d) / (X.z * .05 + 2.)) * .7 * step(X.z, max(R.x, R.y));
  c += L * vec3(1., .93, .8) * exp(-dot(u, u) * 3.);
  // the day opens as a circle of light over the night, with its sun coming up
  if (S.z > 0.) {
    float y = 1. - px.y / R.y, e = length(px - S.xy) - S.z, r = min(1.2 * R.x, .92 * R.y);
    vec3 day = mix(vec3(.81, .9, .98), vec3(.99, .95, .89), smoothstep(0., .42, y));
    day = mix(day, vec3(1., .88, .71), smoothstep(.42, .74, y)); day = mix(day, vec3(1., .79, .63), smoothstep(.74, 1., y));
    float s = length(px - vec2(R.x * .5, R.y * .66 - r * .5 - S.w * r)) / r;
    day = mix(day, vec3(1., .94, .74), .85 * smoothstep(.36, .1, s)); day = mix(day, vec3(1.), smoothstep(.15, .1, s));
    c = mix(c, day, smoothstep(2., -2., e)) + vec3(1., .8, .45) * exp(-abs(e) / (R.y * .02)) * .5;
  }
  c += (hash(px + fract(T)) - .5) / 110.;
  gl_FragColor = vec4(c, 1.);
}`;

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export function sky(canvas, k) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries('R T G W L A0 A1 A2 B0 B1 B2 X P K O D S'.split(' ').map(n => [n, gl.getUniformLocation(prog, n)]));

  let w = 0, h = 0, slow = 0, lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; document.documentElement.classList.remove('sky'); });
  document.documentElement.classList.add('sky');

  function size() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  return {
    size,
    /* a phone that cannot keep up gets a smaller picture; true = drawn anew now, or it would blink */
    felt(ms) {
      if (ms < 100) slow = slow * .97 + (ms > 24 ? .03 : 0);
      if (slow < .4 || k < .32) return false;
      k *= .75; slow = 0; size(); return true;
    },
    draw({ t, go, warp, flash, out, into, box, doors, sun }) {
      if (lost) return;
      gl.uniform2f(u.R, canvas.width, canvas.height);
      gl.uniform1f(u.T, t); gl.uniform1f(u.G, go); gl.uniform1f(u.W, warp); gl.uniform1f(u.L, flash);
      out.forEach((c, i) => gl.uniform3fv(u['A' + i], c)); into.forEach((c, i) => gl.uniform3fv(u['B' + i], c));
      gl.uniform4f(u.X, box[0] * k, (h - box[1]) * k, box[2] * k, box[3] * k);
      gl.uniform1f(u.P, 1.300 / Math.min(canvas.width, canvas.height)); gl.uniform1fv(u.K, doors.map(d => d[0])); gl.uniform1fv(u.O, doors.map(d => d[1]));
      const m = Math.max(w, h) * k; gl.uniform4f(u.D, w * k / 2, h * k * .44, m * .29, m * .42);
      gl.uniform4f(u.S, sun[0] * k, (h - sun[1]) * k, sun[2] * k, sun[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
}

/* the light of each place: above, below, and what glows in it */
export const light = (...c) => c.map(rgb);

/* the light at [v] along [[v, light], …] */
export function between(list, v) {
  let i = list.findIndex(p => p[0] > v);
  if (i < 0) return list[list.length - 1][1];
  if (!i) return list[0][1];
  const [a, A] = list[i - 1], [b, B] = list[i], t = (v - a) / (b - a), e = t * t * (3 - 2 * t);
  return A.map((c, n) => c.map((x, m) => x + (B[n][m] - x) * e));
}
