# The frames: what the question, the four choices and the scores stand in. Each is its own thing (glass, neon, a jewel, papyrus,
# cloth, stone …): its own outline, edge, material and way of holding the sign, not one plate in other colours.
# Every frame gives the same pieces, so any goes with any look. The words are live text on top, never in the picture.
#   blender -b -P tools/games-art/frames.py -- <out dir> <signs.json> <scale %> <pieces: all | panel,t0,…> <frame …>
import bpy, math, json, os, random, sys
from mathutils import Vector
OUT, SIGNS, PCT, PIECES, *IDS = sys.argv[sys.argv.index('--') + 1:]
RINGS = [s[0] for s in json.load(open(SIGNS))]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
# Each frame has four colours of its own, far from one another (the sign says the same as the colour, for who cannot tell them apart).
COLOURS = dict(
    glass=('#16a3b8', '#d9487e', '#7a52e0', '#d08a1a'), neon=('#39ff88', '#ff2fa8', '#22c8ff', '#ffe02a'), gem=('#0fa05a', '#d0122f', '#1c4fe0', '#9a34d6'), balloon=('#0a94a8', '#dd2f86', '#7a45d8', '#df6410'),
    papyrus=('#1f6b4a', '#a3271c', '#1d4a8a', '#b06a10'), ribbon=('#0d7a5f', '#b3163a', '#3a2f9e', '#c2571a'), wood=('#2f7d4a', '#b8392a', '#2b6c9c', '#d79a1e'), stone=('#3dffb0', '#ff5a3d', '#b07cff', '#ffd23f'),
    stained=('#0f9a8a', '#c81f4a', '#5a35c8', '#cf7d10'), mosaic=('#1c8a8f', '#b5452c', '#2b57b0', '#b98a1e'), ice=('#1a9a6a', '#c23a6b', '#3a5bd6', '#c9771c'), metal=('#3dff9a', '#ff4a3a', '#3ab8ff', '#ffd02e'),
    race=('#1db954', '#e0172b', '#1668e8', '#f2b705'), leaf=('#3f9a3a', '#c4422a', '#7a3f9e', '#d39a1c'), pearl=('#18a0a0', '#e0604f', '#8a62d0', '#c8923a'), bricks=('#189a3c', '#d81e26', '#1b5fd0', '#e69a08'),
    bulbs=('#0c7c78', '#b4142e', '#5a2a9e', '#c46a0c'), marble=('#0c7a50', '#a01c30', '#1f3f9e', '#b5761a'), chalk=('#8ff0a8', '#ff9ac0', '#8fd6ff', '#ffe27a'), leather=('#1f6b4f', '#8f2430', '#3a3f8f', '#9a5a20'), pixel=('#1f9e4a', '#d8304a', '#2f6fe8', '#a83fd0'))
MID, FOUR = [], []                                                      # the colours of the frame being drawn, and each as (deep, light)

def lin(h):
    if not isinstance(h, str): return h
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c) + (1,)
def blend(a, b, t): a, b = lin(a), lin(b); return tuple(x + (y - x) * t for x, y in zip(a, b))

# ---------- materials ----------
class E:                                                                # small maths on node sockets
    def __init__(s, t):
        s.t = t; g = t.nodes.new('ShaderNodeNewGeometry'); s.P = g.outputs['Position']; q = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(s.P, q.inputs[0]); s.X, s.Y = q.outputs[0], q.outputs[1]
    def m(s, op, a, b=None, c=None):
        n = s.t.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: s.t.links.new(v, n.inputs[i])
        return n.outputs[0]
    def add(s, a, b): return s.m('ADD', a, b)
    def mul(s, a, b): return s.m('MULTIPLY', a, b)
    def sin(s, v): return s.m('MULTIPLY_ADD', s.m('SINE', v), .5, .5)
    def at(s, kx, ky):
        n = s.t.nodes.new('ShaderNodeMapping'); n.inputs['Scale'].default_value = (kx, ky, 1); s.t.links.new(s.P, n.inputs[0]); return n.outputs[0]
    def noise(s, kx, ky=None, detail=5, warp=0):
        n = s.t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = detail; n.inputs['Distortion'].default_value = warp; s.t.links.new(s.at(kx, ky or kx), n.inputs['Vector']); return n.outputs['Fac']
    def cells(s, k, edge=False, shade=False, kx=1):
        n = s.t.nodes.new('ShaderNodeTexVoronoi'); n.inputs['Scale'].default_value = k; n.feature = 'DISTANCE_TO_EDGE' if edge else 'F1'; s.t.links.new(s.at(kx, 1), n.inputs['Vector'])
        if not shade: return n.outputs['Distance']
        q = s.t.nodes.new('ShaderNodeSeparateColor'); s.t.links.new(n.outputs['Color'], q.inputs[0]); return q.outputs[0]
    def grid(s, k, half=False):
        """squares of a net: (where in its square, -.5 … .5 both ways, a number of its own)"""
        row = s.m('FLOOR', s.mul(s.Y, k)); u = s.mul(s.X, k)
        if half: u = s.add(u, s.mul(s.m('MODULO', s.m('ABSOLUTE', row), 2), .5))
        fx = s.m('SUBTRACT', s.m('FRACT', u), .5); fy = s.m('SUBTRACT', s.m('FRACT', s.mul(s.Y, k)), .5)
        w = s.t.nodes.new('ShaderNodeTexWhiteNoise'); w.noise_dimensions = '2D'; c = s.t.nodes.new('ShaderNodeCombineXYZ'); s.t.links.new(s.m('FLOOR', u), c.inputs[0]); s.t.links.new(row, c.inputs[1]); s.t.links.new(c.outputs[0], w.inputs['Vector']); return fx, fy, w.outputs['Value']
def M(a, b=None, tex=None, metal=0, rough=.4, coat=0, glow=0, alpha=1, bump=.3, film=0, light=None):
    """a → b where tex goes 0 → 1 (tex also lifts the surface); glow shines with its own colour (or `light`)."""
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = lin(a)
    p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .05; p.inputs['Alpha'].default_value = alpha
    p.inputs['Emission Color'].default_value = lin(light or a); p.inputs['Emission Strength'].default_value = glow
    if film: p.inputs['Thin Film Thickness'].default_value = film
    if tex:
        h = tex(E(t))
        if b:
            x = t.nodes.new('ShaderNodeMixRGB'); x.use_clamp = True; x.inputs[1].default_value = lin(a); x.inputs[2].default_value = lin(b); t.links.new(h, x.inputs[0]); t.links.new(x.outputs[0], p.inputs['Base Color'])
            if glow and not light: t.links.new(x.outputs[0], p.inputs['Emission Color'])
        if bump: q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = .03; t.links.new(h, q.inputs['Height']); t.links.new(q.outputs[0], p.inputs['Normal'])
    return m
gold = lambda c='#f0b64c', r=.22: M(c, metal=1, rough=r)
fall = lambda cx, far=5.2: (lambda e: e.m('SUBTRACT', 1, e.m('MINIMUM', e.m('DIVIDE', e.m('ABSOLUTE', e.m('SUBTRACT', e.X, cx)), far), 1)))      # (bright at the sign, quiet under the words)

# ---------- shapes ----------
def put(o, m, z=0): S.collection.objects.link(o); o.location.z = z; o.data.materials.append(m); return o
def slab(pts, m, z=0, deep=.08, bevel=.04, soft=5):
    """a plate whose outer edge is exactly pts"""
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = deep; c.bevel_depth = bevel; c.bevel_resolution = soft; c.offset = -bevel; s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
    for p, q in zip(s.points, pts): p.co = (q[0], q[1], 0, 1)
    return put(bpy.data.objects.new('c', c), m, z)
def tube(pts, m, z=.12, r=.03, ring=True):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = ring; c.use_fill_caps = True
    for p, q in zip(s.points, pts): p.co = (q[0], q[1], q[2] if len(q) > 2 else 0, 1)
    return put(bpy.data.objects.new('t', c), m, z)
BALL = {}
def ball(x, y, z, r, m, squash=1, sy=1):
    if m.name not in BALL:
        import bmesh
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=24, v_segments=14, radius=1); d = bpy.data.meshes.new('b'); b.to_mesh(d); b.free(); d.materials.append(m); BALL[m.name] = d
        for f in d.polygons: f.use_smooth = True
    o = bpy.data.objects.new('b', BALL[m.name]); S.collection.objects.link(o); o.location = (x, y, z); o.scale = (r, r * sy, r * squash); return o
def box(x, y, z, sx, sy, sz, m, turn=0, tilt=(0, 0)):
    v = [(a * sx, b * sy, c * sz) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]; d = bpy.data.meshes.new('x'); d.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o = bpy.data.objects.new('x', d); put(o, m); o.location = (x, y, z); o.rotation_euler = (*tilt, turn); q = o.modifiers.new('b', 'BEVEL'); q.width = min(sx, sy, sz) * .35; q.segments = 2; return o
def loft(rings, m):
    """rings of the same count, each (points, z): flat faces between them, the last one closed: a cut stone"""
    n = len(rings[0][0]); v = [(x, y, z) for pts, z in rings for x, y in pts]; f = []
    for k in range(len(rings) - 1):
        for i in range(n): a, b = k * n + i, k * n + (i + 1) % n; f += [(a, b, a + n), (b, b + n, a + n)]
    f.append(tuple(range((len(rings) - 1) * n, len(rings) * n))); d = bpy.data.meshes.new('l'); d.from_pydata(v, [], f); return put(bpy.data.objects.new('l', d), m)
def arc(cx, cy, r, a, b, k=14): return [(cx + r * math.cos(math.radians(a + (b - a) * i / k)), cy + r * math.sin(math.radians(a + (b - a) * i / k))) for i in range(k + 1)]
def circle(r, cx=0, cy=0, k=96): return arc(cx, cy, r, 0, 360 * (k - 1) / k, k - 1)
def rr(w, h, r): r = min(r, w, h); return arc(w - r, h - r, r, 0, 90) + arc(-w + r, h - r, r, 90, 180) + arc(-w + r, -h + r, r, 180, 270) + arc(w - r, -h + r, r, 270, 360)
def octo(w, h, c): return [(w, h - c), (w - c, h), (-w + c, h), (-w, h - c), (-w, -h + c), (-w + c, -h), (w - c, -h), (w, -h + c)]
def scoop(w, h, r): return arc(w, h, r, 270, 180) + arc(-w, h, r, 360, 270) + arc(-w, -h, r, 90, 0) + arc(w, -h, r, 180, 90)
def walk(pts, step, close=True):
    """points at equal steps along a line: (x, y, the way it goes)"""
    P = list(pts) + ([pts[0]] if close else []); L = [math.dist(a, b) for a, b in zip(P, P[1:])]; T = sum(L); n = max(3, round(T / step)); out, k, done = [], 0, 0
    for i in range(n if close else n + 1):
        s = T * i / n
        while k < len(L) - 1 and done + L[k] < s: done += L[k]; k += 1
        t = (s - done) / (L[k] or 1); a, b = P[k], P[k + 1]; out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, math.atan2(b[1] - a[1], b[0] - a[0])))
    return out
def rough(pts, amp, step=.05, seed=1, wave=3):
    R = random.Random(seed); f = [(R.uniform(.5, 1) / (k + 1) ** .6, R.randint(2 + k * 9, 10 + k * 14), R.uniform(0, 6.3)) for k in range(wave)]; w = walk(pts, step); n = len(w); out = []
    for i, (x, y, a) in enumerate(w): d = -amp * (.5 + .5 * sum(g * math.sin(6.283 * q * i / n + p) for g, q, p in f) / sum(g for g, q, p in f)) - R.random() * amp * .25; out.append((x - d * -math.sin(a), y - d * math.cos(a)) if False else (x - math.sin(a) * d * -1 * -1, y + math.cos(a) * d * -1))
    return out
def sign(i, cx, r, f=1):
    """one of the four signs, its middle at cx, its half-size r"""
    g = RINGS[i]; x0, x1, y0, y1 = min(x for x, y in g), max(x for x, y in g), min(y for x, y in g), max(y for x, y in g); k = 2 * r / max(x1 - x0, y1 - y0); return [(cx + (x - (x0 + x1) / 2) * k * f, -(y - (y0 + y1) / 2) * k * f) for x, y in g]
def raised(i, cx, r, a, b=None, z=.16):
    slab(sign(i, cx, r), a, z, .05, .035); b and slab(sign(i, cx, r, .62), b, z + .06, .05, .03)

# ---------- the frames: f(w, h, i, cx, s)  w, h = half the piece · i = which answer (None = the question's or a score's plate) · cx = where its sign goes · s = the sign's half-size ----------
def glass(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#141a3c', '#5b6bb0'); p = rr(w, h, h * .62)
    slab(p, M(a, b, lambda e: e.m('MINIMUM', e.m('MAXIMUM', e.m('MULTIPLY_ADD', e.Y, .42 / h, .3), 0), 1), rough=.12, coat=1, alpha=.8, bump=0, glow=.12), 0, .03, .07, 8)
    slab([(x * (1 - .16 / w), y * .44 + h * .44) for x, y in rr(w, h, h * .9)], M('#ffffff', rough=.9, alpha=.025, glow=.05), .12, .002, .004); tube(rr(w - .03, h - .03, h * .6), M('#ffffff', rough=.1, glow=1.1), .09, .018)
    if i is not None: raised(i, cx, s, M('#ffffff', rough=.15, coat=1, glow=.55))
def neon(w, h, i, cx, s):
    c, c2 = (MID[i],) * 2 if i is not None else ('#ff3fb4', '#35e0ff'); p = rr(w, h, .26)
    slab(p, M('#090818', rough=.22, coat=1, tex=lambda e: e.noise(9), bump=.06), 0, .05, .05); tube(rr(w - .05, h - .05, .22), M('#3c3c52', metal=1, rough=.3), .1, .03)
    def lit(pts, c, r):                                                 # the tube, and its light in the air around it
        for k, a in ((5.2, .05), (3.6, .08), (2.3, .14)): o = tube(pts, M(c, glow=1, alpha=a), .1, r * k); o.scale.z = .2
        tube(pts, M(blend(c, '#ffffff', .12), glow=1.9), .24, r)
    lit(rr(w - .22, h - .22, .2), c, .034)
    if i is None and h > 1: lit(rr(w - .42, h - .42, .14), c2, .02)
    if i is not None: lit(sign(i, cx, s * .95), c, .045); lit(sign(i, cx, s * .48), c, .018)
def gem(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#1a0f52', '#7a55ea'); cut = h * .5
    def ring(d, half):
        q = walk(octo(w - d, h - d, max(.06, cut - d * .5)), .46); return [(x + math.cos(t) * .23 * half, y + math.sin(t) * .23 * half) for x, y, t in q]
    n = len(ring(0, 0)); R = []
    for d, z, half in ((0, 0, 0), (.1, .16, 1), (.26, .3, 0), (.36, .33, 1)):
        o = octo(w - d, h - d, max(.06, cut - d * .5)); T = sum(math.dist(x, y) for x, y in zip(o, o[1:] + o[:1])); q = walk(o, T / n); q = q[:n]; R.append(([(x + math.cos(t) * .2 * half, y + math.sin(t) * .2 * half) for x, y, t in q], z))
    loft(R, M(a, b, lambda e: e.mul(fall(cx, 6)(e), .8), metal=.35, rough=.07, coat=1, bump=0, glow=.25)); tube(walk2(octo(w - .005, h - .005, cut)), M('#fff3d8', metal=1, rough=.12), .02, .022)
    if i is not None: loft([(sign(i, cx, s), .33), (sign(i, cx, s * .8), .5)], M('#ffffff', rough=.06, coat=1, glow=.35)); tube(sign(i, cx, s * 1.04), gold(), .36, .03)
def walk2(p): return [(x, y) for x, y, t in walk(p, .05)]
def balloon(w, h, i, cx, s):
    c = MID[i] if i is not None else '#4a28ac'; b = h * .46
    slab(rr(w, h, h), M(c, rough=.12, coat=1, glow=.08), 0, .02, b, 16); slab(rr(w - h * .9, h * .035, h * .035), M('#ffffff', alpha=.16, rough=.9, glow=.1), b + .05, .002, .004).location.y = h * .8
    if i is not None: slab(sign(i, cx, s * 1.04), M('#ffffff', rough=.14, coat=1, glow=.25), b + .02, .03, .11, 10)
def papyrus(w, h, i, cx, s):
    fib = lambda e: e.add(e.mul(e.noise(1.2, 26), .6), e.mul(e.noise(22, 1.6), .4))
    edge = lambda e: e.m('MINIMUM', e.add(e.mul(e.m('SUBTRACT', fib(e), .3), 1.3), e.m('POWER', e.m('DIVIDE', e.m('ABSOLUTE', e.X), w), 9)), 1)
    k = MID[i] if i is not None else '#7a3a18'; slab(rough(rr(w - .2, h * .9, .05), .07, seed=7 + (i or 0)), M('#f2dcae', '#b98848', edge, rough=.9, bump=.3), 0, .02, .02)
    for y in (-1, 1): tube([(-w + .45, y * h * .74), (w - .45, y * h * .74)], M(k, rough=.8), .03, .022, False)
    for x in (-1, 1):
        X = x * (w - .17); tube([(X, -h * .9), (X, h * .9)], M('#e5c68c', '#a87a3e', fib, rough=.9), .1, .15, False); tube([(X, -h * .98), (X, h * .98)], M(k, rough=.35, coat=1), .1, .075, False)
        for y in (-1, 1): ball(X, y * (h * .97 - .03), .12, .085, gold())
    if i is not None: slab([(cx + s * (1.5 + .05 * math.sin(a * 5 + i) + .04 * math.sin(a * 3 + 2 * i)) * math.cos(a), s * (1.5 + .05 * math.sin(a * 5 + i) + .04 * math.sin(a * 3 + 2 * i)) * math.sin(a)) for a in [j * math.pi / 60 for j in range(120)]], M(k, rough=.3, coat=1), .1, .05, .06); tube(circle(s * 1.26, cx), M(k, rough=.3, coat=1), .22, .035); raised(i, cx, s * .85, M(blend(k, '#ffffff', .78), rough=.3, coat=1), None, .22)
def ribbon(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#3c0f4e', '#9a4cc0'); weave = lambda e: e.mul(e.add(e.sin(e.mul(e.X, 120)), e.sin(e.mul(e.Y, 120))), .5); cloth = lambda d, l: M(d, l, lambda e: e.m('MULTIPLY_ADD', e.sin(e.add(e.mul(e.X, 2.4), .6)), .5, e.mul(weave(e), .22)), rough=.75, bump=.12)
    t = min(.62, h * .7)
    for x in (-1, 1):
        slab([(x * (w - t - .35), -h * .6), (x * w, -h), (x * (w - t * .55), -h * .14), (x * w, h * .62), (x * (w - t - .35), h * .6)][::x], cloth(blend(a, '#000000', .25), a), -.25, .02, .02)
        slab([(x * (w - t), -h * .84), (x * (w - t - .33), -h * .84), (x * (w - t - .33), -h * .98 + .0)][::-x], M(blend(a, '#000000', .6), rough=.8), -.2, .02, .01)
    W = w - t; slab([(W, h * .96), (-W, h * .96), (-W, -h * .84), (W, -h * .84)], cloth(a, b), 0, .03, .04); thread = M('#ffe3a0', rough=.5, metal=.3)
    for y in (h * .96 - .1, -h * .84 + .1):
        for j in range(int(2 * W / .2)): X = -W + .12 + j * .2; tube([(X, y), (X + .11, y)], thread, .07, .017, False)
    if i is not None:
        cx -= .24; slab(sign(i, cx, s * 1.1), M('#c9962f', rough=.5, metal=.5), .06, .02, .02); slab(sign(i, cx, s), M('#fff3cf', '#e5c27a', lambda e: e.sin(e.mul(e.add(e.X, e.Y), 70)), rough=.45, bump=.5), .12, .02, .05)
def wood(w, h, i, cx, s):
    h > .1 and slab(rr(w - .3, h - .1, .03), M('#1c0d05', rough=.9), -.12, .02, .01)
    grain = lambda e: e.add(e.mul(e.sin(e.add(e.mul(e.noise(.7, 3.6), 46), e.mul(e.Y, 9))), .6), e.mul(e.noise(2, 30), .4)); R = random.Random(i or 9); n = 3 if h > 1 else 2
    for j in range(n):
        y = h - (2 * j + 1) * h / n; d = [R.uniform(0, .22), R.uniform(0, .16)]; q = [(w - d[0], y + h / n - .02), (-w + d[1], y + h / n - .02), (-w + d[1] + R.uniform(0, .1), y - h / n + .02), (w - d[0] - R.uniform(0, .1), y - h / n + .02)]
        slab(rough(q, .035, seed=j + 5 * (i or 0)), M(('#4a2410', '#3f1e0c', '#522a12')[j], ('#a5662c', '#925623', '#ad6c30')[j], grain, rough=.55, bump=.5), 0, .1, .04)
    rope = M('#d8b67a', '#8a6230', lambda e: e.sin(e.mul(e.add(e.X, e.Y), 60)), rough=.9, bump=.8)
    for X in ([-w + .62] if i is not None else [-w + .62, w - .62]) if h > .8 else []:
        for k in (-1, 0, 1): tube([(X + k * .1, -h * 1.0, .0), (X + k * .1, -h * .96, .18), (X + k * .1 + .03, h * .96, .18), (X + k * .1 + .03, h, .0)], rope, .05, .05, False)
    iron = M('#5a5560', metal=1, rough=.4)
    for X in (-w + .36, w - .36): [ball(X, y, .14, .055, iron, .6) for y in (h * .55, -h * .55)]
    if i is not None: slab(rough(circle(s * 1.5, cx), .03), M(MID[i], blend(MID[i], '#000000', .5), lambda e: e.m('POWER', e.noise(6, 14), 2.2), rough=.6, bump=.5), .14, .05, .04); tube(circle(s * 1.5, cx), rope, .2, .06); raised(i, cx, s * .84, M('#ffeac2', '#d9b075', grain, rough=.5), None, .22)
def stone(w, h, i, cx, s):
    c = MID[i] if i is not None else '#ffb45a'; rock = lambda e: e.add(e.mul(e.noise(2.2, detail=9), .7), e.mul(e.noise(14, detail=4), .35))
    slab(rough(octo(w, h, h * .22), .13, .07, seed=3 + (i or 0), wave=5), M('#2f261f', '#7d6a55', rock, rough=.95, bump=1), 0, .12, .09, 2); lit = M(c, glow=.75); dark = M('#17110d', rough=1)
    q = rr(w - .3, h - .27, .08); tube(q, dark, .2, .05); tube(q, lit, .24, .026)
    if i is not None: slab(sign(i, cx, s * 1.16), dark, .2, .01, .02); slab(sign(i, cx, s), lit, .22, .01, .02)
def stained(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#3a0f5c', '#8a3fd0'); pane = lambda e: e.mul(e.m('MULTIPLY_ADD', e.cells(1.1, shade=True), .8, .12), e.m('MULTIPLY_ADD', fall(cx, 5)(e), .75, .12) if i is not None else .5); lead = M('#17151c', metal=.8, rough=.45)
    gothic = arc(w - h * .9, -h * .0, h, -90, 90, 30) + arc(-w + h * .9, 0, h, 90, 270, 30) if i is not None else scoop(w, h, h * .24); gothic = [(max(-w, min(w, x)), y) for x, y in gothic]
    slab(gothic, M(blend(a, '#000000', .3), b, pane, rough=.1, coat=1, glow=.42, bump=0), 0, .03, .03); slab(gothic, M('#15131a', metal=.6, rough=.5), -.1, .02, .02)
    m = bpy.data.materials.new('lead'); m.use_nodes = True; t = m.node_tree; e = E(t); p = t.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = lin('#17151c'); p.inputs['Metallic'].default_value = .7; p.inputs['Roughness'].default_value = .45; t.links.new(e.m('LESS_THAN', e.cells(1.1, True), .02), p.inputs['Alpha']); slab(gothic, m, .075, .002, .002)
    tube(gothic, lead, .06, .085); tube([(x * (1 - .17 / w), y * (1 - .17 / h)) for x, y in gothic], gold('#d99a34'), .1, .02)
    if i is not None: slab(circle(s * 1.42, cx), M(a, glow=.15, rough=.1, coat=1), .09, .01, .01); tube(circle(s * 1.42, cx), lead, .12, .06); slab(sign(i, cx, s * .92), M('#fff2cc', rough=.1, coat=1, glow=1), .12, .02, .02); tube(sign(i, cx, s * .95), lead, .15, .04)
def mosaic(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#0c1f4e', '#2f62b8')
    def tiles(k): return lambda e: (lambda g: e.mul(e.m('MINIMUM', e.mul(e.m('SUBTRACT', .5, e.m('MAXIMUM', e.m('ABSOLUTE', g[0]), e.m('ABSOLUTE', g[1]))), 12), 1), e.m('MULTIPLY_ADD', g[2], .8, .2)))(e.grid(k))
    slab(rr(w, h, .1), M('#2a211c', rough=.95), 0, .05, .03); slab(rr(w - .2, h - .2, .03), M(blend(a, '#000000', .35), blend(a, b, .62), (lambda e: e.mul(tiles(6.2)(e), e.m('MULTIPLY_ADD', fall(cx, 6)(e), .6, .4))), rough=.22, coat=.6, bump=.9), .03, .05, .01); R = random.Random(4); G = [M(c, metal=.9, rough=.25) for c in ('#f0b64c', '#d8942c', '#ffd784')]; K = [M(blend(a, b, t), rough=.2, coat=1) for t in (.5, .9)]
    for d, B in ((.1, G), (.28, K) if h > .8 else (None, None)):
        if d is None: continue
        for x, y, t in walk(rr(w - d, h - d, .02), .17): box(x, y, .12, .07, .07, .04, R.choice(B), t + R.uniform(-.09, .09), (R.uniform(-.13, .13), R.uniform(-.13, .13)))
    if i is not None:
        for x, y, t in walk(circle(s * 1.42, cx), .17): box(x, y, .15, .068, .068, .05, R.choice(G), t, (R.uniform(-.13, .13), R.uniform(-.13, .13)))
        slab(circle(s * 1.34, cx), M(blend(a, '#000000', .4), rough=.4), .1, .02, .01); slab(sign(i, cx, s * .95), M('#c99a3c', '#fff0c4', tiles(7), metal=.25, rough=.25, bump=.9, glow=.12), .15, .03, .02)
def ice(w, h, i, cx, s):
    a, b = '#103660', '#6fa3cc'; c = MID[i] if i is not None else a; H = h * .84; up = h - H - .02 * h; crack = lambda e: e.add(e.mul(e.m('SUBTRACT', 1, e.m('MINIMUM', e.mul(e.cells(.6, True), 34), 1)), .34), e.mul(e.m('POWER', e.noise(1.6, warp=1.2), 3), 1.1)); R = random.Random(i or 7)
    I = M(a, b, crack, rough=.1, coat=1, glow=.16, bump=.35, alpha=.96); slab([(x, y + .02 * h) for x, y in rough(rr(w, H, .2), .05, seed=2, wave=4)], I, 0, .06, .12, 3)
    for j in range(int(2 * w / .3)):
        x = -w + .2 + j * .3 + R.uniform(-.06, .06); l = R.uniform(.08, .26) * min(1, h); d = bpy.data.meshes.new('k'); n = 10; r = .09 * min(1, h * .9); d.from_pydata([(r * math.cos(q * 6.283 / n), 0, r * math.sin(q * 6.283 / n)) for q in range(n)] + [(0, -l, 0)], [], [(q, (q + 1) % n, n) for q in range(n)]); o = put(bpy.data.objects.new('k', d), I); o.location = (x, -H + .06, .04); [setattr(f, 'use_smooth', True) for f in d.polygons]
    snow = M('#f4f9ff', rough=.8, glow=.12, tex=lambda e: e.noise(8), bump=.3); n = int(2 * w / .14)
    for j in range(n + 1): x = -w + .12 + (2 * w - .24) * j / n; k = (.1 + .07 * math.sin(j * .9) + R.uniform(0, .04)) * min(1, h); ball(x, H - .03 + .3 * k, .1, .1 + k * .5, snow, 1, .85 * min(1, h * .9))
    if i is not None: slab([(cx - s * 2.3, H - .06), (cx - s * 2.0, -H + .06), (w - .07, -H + .06), (w - .07, H - .06)][::-1], M(c, blend(c, '#ffffff', .25), crack, rough=.25, coat=.4, glow=.12), .1, .04, .06) if w > 3 else slab(rr(w - .16, H - .12, .14), M(c, blend(c, '#ffffff', .25), crack, rough=.25, coat=.4, glow=.12), .1, .04, .06); tube(circle(s * 1.36, cx), snow, .22, .065); raised(i, cx, s * .9, M('#ffffff', rough=.12, coat=1, glow=.45), None, .22)
def metal(w, h, i, cx, s):
    c = MID[i] if i is not None else '#6fd0ff'; brush = lambda e: e.noise(.6, 60, 3); k = h * .32; p = [(w, h - k), (w - k, h), (-w * .35, h), (-w * .35 - .1, h - .1), (-w + k, h - .1), (-w, h - .1 - k), (-w, -h + k), (-w + k, -h), (w * .35, -h), (w * .35 + .1, -h + .1), (w - k, -h + .1), (w, -h + .1 + k)]
    slab(p, M('#4a5068', '#8e97b4', brush, metal=1, rough=.34, bump=.12), 0, .08, .05, 2); slab([(x * (1 - .24 / w), y * (1 - .24 / h)) for x, y in p], M('#171a28', '#2b3048', brush, metal=.9, rough=.4, bump=.1), .1, .03, .03, 2); lit = M(c, glow=.8)
    for X in (-1, 1):
        for y in (-h * .42, h * .42): ball(X * (w - .12), y, .16, .05, M('#c8cede', metal=1, rough=.25), .6)
    tube([(-w + .55, h - .24), (-w * .35 - .2, h - .24)], lit, .15, .024, False); tube([(w * .35 + .2, -h + .24), (w - .55, -h + .24)], lit, .15, .024, False)
    if i is not None:
        o = [(cx + s * 1.5 * math.cos(t * math.pi / 3), s * 1.5 * math.sin(t * math.pi / 3)) for t in range(6)]; slab(o, M('#aab2c8', '#dfe4f2', brush, metal=1, rough=.28, bump=.1), .14, .05, .04, 2); slab([(cx + (x - cx) * .84, y * .84) for x, y in o], M('#05070f', rough=.1, coat=1), .22, .02, .01); slab(sign(i, cx, s * .8), lit, .25, .01, .01)
def race(w, h, i, cx, s):
    c = MID[i] if i is not None else '#ff3d7a'; k = min(.5, h * .3); para = lambda x0, x1, y=1: [(x1 + k * y, h * y), (x0 + k * y, h * y), (x0 - k * y, -h * y), (x1 - k * y, -h * y)]
    def carbon(e): g = e.grid(7); return e.m('MODULO', e.add(e.m('ABSOLUTE', e.m('FLOOR', e.mul(e.X, 7))), e.m('ABSOLUTE', e.m('FLOOR', e.mul(e.Y, 7)))), 2)
    L = w - k; slab(para(-L, L), M('#101018', '#2c2c3c', carbon, rough=.28, coat=1, bump=.2), 0, .05, .04, 2); P = M(c, rough=.12, coat=1, metal=.3, glow=.15); wh = M('#ffffff', rough=.2, coat=1, glow=.3)
    if i is not None: a = cx - s * 1.42; slab(para(a, L), P, .06, .06, .04, 2); slab(para(a - .15, a - .07), wh, .06, .05, .01, 2); raised(i, cx - .07, s, wh, None, .2)
    else: slab(para(L - .42, L), P, .06, .05, .03, 2); slab(para(L - .6, L - .52), wh, .06, .05, .01, 2)
    slab(para(-L, -L + .22), P, .06, .05, .03, 2); tube([(-L - k + .1, -h + .05), (L - k - .05, -h + .05)], M(c, glow=2.5), .12, .022, False)
def leaf(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#123f16', '#4f9a2c'); n = 120; q = 5 if i is not None else 9
    Y = lambda t: h * max(0, 1 - abs(t) ** q) ** .75; saw = lambda j: .03 * (j % 4) / 4 * h; pts = [(w * math.cos(math.pi * j / n), 0) for j in range(n + 1)]; top = [(x, Y(x / w) - saw(j)) for j, (x, _) in enumerate(pts)]; p = top + [(x, -y) for x, y in top[::-1][1:-1]]
    vein = lambda e: e.add(e.mul(e.m('POWER', e.sin(e.m('SUBTRACT', e.mul(e.m('ABSOLUTE', e.Y), 5.5), e.mul(e.X, 6.5))), 24), .32), e.add(e.mul(e.noise(3), .35), e.mul(e.m('LESS_THAN', e.m('ABSOLUTE', e.Y), .0), .5)))
    slab(p, M(a, b, vein, rough=.35, coat=.5, bump=.7), 0, .02, .05); tube([(-w, 0), (w, 0)], M(blend(a, b, .55), rough=.4), .03, .035, False) if i is None and h > 1 else None; tube(p, M(blend(a, b, .8), rough=.35, coat=.5), .05, .03); R = random.Random(i or 5); dew = M('#ffffff', rough=.02, alpha=.45, coat=1, glow=.15)
    for j in range(16 if h > 1 else 9): t = R.uniform(-.85, .8); ball(t * w, R.choice((-1, 1)) * Y(t) * R.uniform(.72, .88), .08, R.uniform(.03, .075) * min(1, h), dew, .6)
    if i is not None:
        fl = M(('#ffe9f2', '#fff3c8', '#fff6da', '#ffffff')[i], rough=.5, glow=.1)
        for j in range(8): t = j * math.pi / 4; o = ball(cx + s * 1.1 * math.cos(t), s * 1.1 * math.sin(t), .1, s * .58, fl, .22, .74); o.rotation_euler.z = t
        slab(circle(s * 1.06, cx), M(blend(a, '#000000', .25), rough=.4), .2, .04, .05); raised(i, cx, s * .74, M('#fff2c2', rough=.3, coat=1, glow=.3), None, .28)
def pearl(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#1d2a66', '#6a7fe0'); m = .17; sc = .34; p = []
    for x, y, t in walk(rr(w - m, h - m, .3), sc): p += [(x + .14 * math.cos(t - math.pi / 2 + u), y + .14 * math.sin(t - math.pi / 2 + u)) for u in [-1.5 + j * .375 for j in range(9)]]
    slab(p, M(blend(b, '#ffffff', .45), metal=.7, rough=.2, film=420, coat=1), 0, .03, .03); slab(rr(w - m - .06, h - m - .06, .26), M(a, b, lambda e: e.mul(e.add(e.sin(e.add(e.mul(e.m('SQRT', e.add(e.m('POWER', e.m('SUBTRACT', e.X, cx), 2), e.m('POWER', e.add(e.Y, h * 1.2), 2))), 9), e.mul(e.noise(1.2), 6))), .2), e.mul(fall(cx, 7)(e), .6)), metal=.3, rough=.2, coat=1, bump=.25, glow=.1), .05, .04, .05); P = M('#fdf3ec', rough=.15, coat=1, metal=.2, film=350, glow=.1)
    for x, y, t in walk(rr(w - m - .05, h - m - .05, .26), .19): ball(x, y, .15, .065, P)
    if i is not None: ball(cx, 0, .1, s * 1.5, P, .22); raised(i, cx, s * .92, M(MID[i], rough=.15, coat=1), None, .4); [ball(x, y, .2, .05, gold()) for x, y, t in walk(circle(s * 1.52, cx), .17)]
def bricks(w, h, i, cx, s):
    c = MID[i] if i is not None else '#5b35b8'; p = M(c, rough=.18, coat=.7, glow=.06); H = h * .9; y0 = -h * .1; n = max(4, round(w / .5)); step = 2 * w / n; u = min(.2, h * .2)
    for j in range(n): x = -w + step * (j + .5); slab([(x + step * .3, h), (x - step * .3, h), (x - step * .3, h * .7), (x + step * .3, h * .7)], p, 0, .1, .03)
    slab([(x, y + y0) for x, y in rr(w, H - .0, .06)], p, 0, .14, .05); slab([(x, y + y0) for x, y in rr(w - .16, H - .16, .05)], M(blend(c, '#000000', .3), rough=.2, coat=.6), .17, .02, .02)
    if i is not None: slab(circle(s * 1.5, cx, y0), p, .2, .1, .05); slab(circle(s * 1.3, cx, y0), M(blend(c, '#000000', .3), rough=.2, coat=.6), .34, .03, .02); o = sign(i, cx, s * .86); slab([(x, y + y0) for x, y in o], M('#ffffff', rough=.18, coat=.8, glow=.2), .42, .06, .04)
def bulbs(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#3a0614', '#a01c34'); p = rr(w, h, .34); q = .3 if h > .8 else .19; slab(p, M('#c98a2c', metal=1, rough=.3), 0, .1, .05); slab(rr(w - .07, h - .07, .3), M('#5a1420', rough=.4, coat=.6), .1, .04, .02); slab(rr(w - q, h - q, .16), M(a, b, lambda e: e.mul(e.add(e.sin(e.mul(e.X, 11)), fall(cx, 7)(e)), .4), rough=.35, coat=.6, bump=.25), .14, .03, .02); tube(rr(w - q, h - q, .16), gold(), .18, .03)
    B = M('#ffd88a', glow=5, light='#ffc45e'); D = M('#fff6e0', glow=1.2, light='#ffcf80', rough=.1)
    for j, (x, y, t) in enumerate(walk(rr(w - (.18 if h > .8 else .11), h - (.18 if h > .8 else .11), .24), .26 if h > .8 else .2)): ball(x, y, .2, .062 if h > .8 else .038, B if j % 2 else D)
    if i is not None:
        slab(sign(i, cx, s * 1.25), gold(), .16, .04, .04); slab(sign(i, cx, s * 1.04), M('#fff3d6', glow=.9, light='#ffe2a8'), .22, .02, .02)
def marble(w, h, i, cx, s):
    k = MID[i] if i is not None else '#8a6420'; vein = lambda e: e.m('MINIMUM', e.add(e.mul(e.m('POWER', e.m('SUBTRACT', 1, e.m('ABSOLUTE', e.m('MULTIPLY_ADD', e.noise(.7, 1.1, 6, 1.6), 2, -1))), 26), .42), e.mul(e.noise(1.1), .16)), 1)
    p = scoop(w, h, min(.34, h * .34)); slab(p, M('#f6f1ea', '#8d8794', vein, rough=.14, coat=1, bump=0), 0, .1, .05); G = gold(); d = lambda q: [(x * (1 - q / w), y * (1 - q / h)) for x, y in p]; tube(d(.03), G, .13, .035); tube(d(.19), G, .15, .016)
    if i is not None:
        slab(circle(s * 1.5, cx), G, .13, .04, .03); slab(circle(s * 1.34, cx), M(FOUR[i][0], FOUR[i][1], lambda e: e.noise(2), metal=.3, rough=.08, coat=1, bump=0), .18, .03, .03); raised(i, cx, s * .86, M('#fff6e4', rough=.15, coat=1, glow=.25), None, .24)
        slab([(-w + .5, h * .5), (-w + .42, h * .5), (-w + .42, -h * .5), (-w + .5, -h * .5)], M(k, rough=.1, coat=1), .15, .01, .01)
def chalk(w, h, i, cx, s):
    c = MID[i] if i is not None else '#fff6dc'; dust = lambda e: e.m('MULTIPLY_ADD', e.m('POWER', e.noise(.8, 1.4, 6, 1), 2), .9, e.mul(e.noise(20, 6), .12)); g = lambda e: e.add(e.mul(e.sin(e.add(e.mul(e.noise(.8, .8), 30), e.mul(e.add(e.X, e.Y), 4))), .6), e.mul(e.noise(12), .4)); t = min(.2, h * .2)
    slab(rr(w - .05, h - .05, .02), M('#10261f', '#3f6355', dust, rough=.95, bump=.1), 0, .03, .01); W = M('#6a3a16', '#bd7c3c', g, rough=.5, bump=.4)
    for x in (-1, 1): slab([(x * w, h), (x * (w - t), h - t), (x * (w - t), -h + t), (x * w, -h)][::x], W, .08, .07, .03)
    for y in (-1, 1): slab([(w, y * h), (-w, y * h), (-w + t, y * (h - t)), (w - t, y * (h - t))][::y], W, .08, .07, .03)
    C = M(c, '#3b5a4e', lambda e: e.m('GREATER_THAN', e.noise(26), .6), rough=1, glow=.45); wob = lambda p, q: [(x + .02 * math.sin(j * .31 + q), y + .02 * math.sin(j * .23 + q * 2)) for j, (x, y, _) in enumerate(walk(p, .07))]
    if i is not None: [tube(wob(sign(i, cx, s * k), k * 9), C, .04, .034) for k in (1.08, .72)]
    elif h > 1: tube(wob(rr(w - t - .16, h - t - .16, .1), 2), C, .04, .02)
def leather(w, h, i, cx, s):
    a, b = FOUR[i] if i is not None else ('#0c1a3e', '#345aa8'); skin = lambda e: e.m('MULTIPLY_ADD', e.cells(11), .5, e.mul(e.noise(1.4), .25)); p = rr(w, h, .16); slab(rr(w - .03, h, .08), M('#efe2c2', '#b89f6c', lambda e: e.sin(e.mul(e.Y, 90)), rough=.9), -.16, .06, .02); slab(rr(w, h - .05, .16), M(a, b, skin, rough=.45, coat=.15, bump=.55), 0, .08, .07); G = gold(r=.3); tube(rr(w - .26, h - .3, .04), G, .15, .016); h > .8 and tube(rr(w - .33, h - .37, .03), G, .15, .009)
    k = min(.62, h * .5)
    for x in (-1, 1):
        for y in (-1, 1):
            q = [(x * (w + .0), y * (h - .05)), (x * (w - k), y * (h - .05)), (x * (w - k * .62), y * (h - .05 - k * .3)), (x * (w - k * .3), y * (h - .05 - k * .62)), (x * w, y * (h - .05 - k))]; slab(q if x * y > 0 else q[::-1], G, .15, .03, .02); ball(x * (w - k * .28), y * (h - .05 - k * .28), .2, .05 * min(1, h), gold('#fff0c0'), .6)
    if i is not None:
        for x in (cx - s * 1.85, cx - s * 1.7): tube([(x, h - .32), (x, -h + .32)], G, .15, .014, False)
        tube(circle(s * 1.34, cx), G, .15, .03); [ball(x, y, .15, .026, G) for x, y, t in walk(circle(s * 1.52, cx), .16)]; raised(i, cx, s * .92, M('#f2bd55', metal=.5, rough=.35, glow=.25), M('#fff0c4', metal=.2, rough=.35, glow=.35), .15)
def pixel(w, h, i, cx, s):
    c = MID[i] if i is not None else '#4a2aa8'; u = .14 if h > .8 else .1
    def steps(W, H, n): q = [(W - k * u, H - (n - k) * u) if j == 0 else (W - (k + 1) * u, H - (n - k) * u) for k in range(n) for j in (0, 1)]; q = [(W, H - n * u)] + [v for k in range(n) for v in ((W - (k + 1) * u, H - (n - k) * u), (W - (k + 1) * u, H - (n - k - 1) * u))]; return q + [(-x, y) for x, y in q[::-1]] + [(-x, -y) for x, y in q] + [(x, -y) for x, y in q[::-1]]
    F = lambda c, g=.12: M(c, rough=.9, glow=g); slab(steps(w, h, 3), F('#0c0820', .2), 0, .05, .002, 0); slab(steps(w - u, h - u, 2), F(blend(c, '#ffffff', .4)), .06, .03, .002, 0); slab([(x + u * .0, y - u * .5) for x, y in steps(w - u, h - u * 1.5, 2)], F(blend(c, '#000000', .5)), .1, .02, .002, 0); slab(steps(w - u * 2, h - u * 2, 1), F(blend(c, '#000000', .12)), .14, .02, .002, 0)
    for x, y in ((-w + u * 3.5, h - u * 3.5), (-w + u * 4.5, h - u * 3.5), (-w + u * 3.5, h - u * 4.5)): h > .8 and slab([(x + u / 2, y + u / 2), (x - u / 2, y + u / 2), (x - u / 2, y - u / 2), (x + u / 2, y - u / 2)], F('#ffffff', .8), .17, .01, .001, 0)
    if i is not None:
        g = sign(i, 0, s * 1.1); n = 11; z = 2 * s * 1.1 / n
        def inside(x, y): r = False; [r := not r for (a, b), (d, e) in zip(g, g[1:] + g[:1]) if (b > y) != (e > y) and x < (d - a) * (y - b) / (e - b) + a]; return r
        on = {(a, b) for a in range(n) for b in range(n) if inside((a - n // 2) * z, (b - n // 2) * z + .001)}
        for lay, col, zz, dx, dy in ((0, '#0c0820', .18, z * .6, -z * .6), (1, '#ffffff', .24, 0, 0)):
            K = F(col, .7 if lay else .05); [slab([(cx + (a - n // 2 + .5) * z + dx, (b - n // 2 + .5) * z + dy), (cx + (a - n // 2 - .5) * z + dx, (b - n // 2 + .5) * z + dy), (cx + (a - n // 2 - .5) * z + dx, (b - n // 2 - .5) * z + dy), (cx + (a - n // 2 + .5) * z + dx, (b - n // 2 - .5) * z + dy)], K, zz, .02, .0005, 0) for a, b in on]

# the clock's dial of each: its face, its edge
def dial(f):
    face, edge, dot = dict(glass=(M('#141a3c', rough=.1, coat=1, alpha=.88), M('#ffffff', glow=1), M('#ffffff', glow=1)), neon=(M('#090818', rough=.2, coat=1), M('#35e0ff', glow=1.8), M('#ff3fb4', glow=1.8)), gem=(M('#1a0f52', '#5a3ac0', lambda e: e.cells(3, shade=True), metal=.3, rough=.08, coat=1), M('#fff3d8', metal=1, rough=.12), M('#ffffff', glow=.6)), balloon=(M('#3a2090', rough=.15, coat=1), M('#ffffff', rough=.15, coat=1, glow=.2), M('#ffd23f', rough=.2, coat=1)),
        papyrus=(M('#3c1f0e', rough=.6), M('#e5c68c', '#a87a3e', lambda e: e.noise(9), rough=.9), gold()), ribbon=(M('#3c0f4e', rough=.8), M('#ffe3a0', metal=.5, rough=.4), M('#ffe3a0', rough=.4)), wood=(M('#2c1408', '#5a3014', lambda e: e.noise(1, 14), rough=.6), M('#d8b67a', '#8a6230', lambda e: e.sin(e.mul(e.add(e.X, e.Y), 40)), rough=.9, bump=.8), M('#5a5560', metal=1, rough=.4)), stone=(M('#1f1813', '#4a3d31', lambda e: e.noise(4, detail=8), rough=.95, bump=.8), M('#6a5846', '#8d7a64', lambda e: e.noise(6, detail=8), rough=.95, bump=1), M('#ffb45a', glow=1.4)),
        stained=(M('#2a0a44', '#6a2fa8', lambda e: e.cells(2.6, shade=True), rough=.1, coat=1, glow=.25), M('#17151c', metal=.8, rough=.45), gold()), mosaic=(M('#0c1f4e', '#1d3f80', lambda e: e.grid(9)[2], rough=.3, coat=.5), M('#2a211c', rough=.9), gold()), ice=(M('#0c2c58', rough=.1, coat=1), M('#f4f9ff', rough=.8, glow=.1), M('#a8d8ff', glow=1)), metal=(M('#0a0c16', rough=.15, coat=1), M('#8e97b4', metal=1, rough=.3), M('#6fd0ff', glow=1.5)), race=(M('#101018', rough=.2, coat=1), M('#ff3d7a', rough=.15, coat=1, metal=.3), M('#ffffff', glow=.8)), leaf=(M('#0c2c10', rough=.5), M('#6fbf3c', rough=.35, coat=.5), M('#fff2c2', rough=.4, glow=.2)),
        pearl=(M('#1d2a66', metal=.6, rough=.2, coat=1, film=380), M('#e9dcf0', metal=.7, rough=.2, film=420), M('#fdf3ec', rough=.15, coat=1)), bricks=(M('#2a1766', rough=.2, coat=.6), M('#ffc928', rough=.18, coat=.7), M('#ffffff', rough=.2, coat=.7)), bulbs=(M('#3a0614', rough=.4), gold(), M('#ffd88a', glow=5, light='#ffc45e')), marble=(M('#2a2230', rough=.15, coat=1), gold(), M('#f6f1ea', rough=.15, coat=1)), chalk=(M('#10261f', rough=.95), M('#8a5224', '#bd7c3c', lambda e: e.noise(2, 12), rough=.5), M('#fff6dc', rough=1, glow=.3)), leather=(M('#0c1a3e', '#1f3a78', lambda e: e.cells(11), rough=.5), gold(r=.3), gold('#fff0c0')), pixel=(M('#0c0820', rough=.8, glow=.1), M('#b9a4ff', rough=.7, glow=.5), M('#ffffff', glow=.8)))[f]
    if f == 'mosaic': slab(circle(1), edge, 0, .05, .03); [box(x, y, .1, .05, .05, .04, dot, t) for x, y, t in walk(circle(.9), .125)]; slab(circle(.8), face, .04, .04, .01); return
    if f == 'pixel':
        for r, m, z in ((1, edge, 0), (.84, face, .1)): n = round(r / .1); top = [(q * .1, math.floor(math.sqrt(n * n - min(abs(x), abs(x - 1)) ** 2) + .3) * .1) for x in range(n, -n, -1) for q in (x, x - 1)]; slab(top + [(-x, -y) for x, y in top], m, z, .04, .001, 0)
        return
    slab(circle(1), face, 0, .06, .03); tube(circle(.95), edge, .1, .05 if f == 'neon' else .085); [ball(.8 * math.cos(j * math.pi / 6), .8 * math.sin(j * math.pi / 6), .1, .035, dot, .7) for j in range(12)]

# ---------- light, camera, and one picture after another ----------
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; t = W.node_tree; bg = t.nodes['Background']
tc = t.nodes.new('ShaderNodeTexCoord'); wv = t.nodes.new('ShaderNodeTexGradient'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2); rp = t.nodes.new('ShaderNodeValToRGB')
t.links.new(tc.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], wv.inputs[0]); t.links.new(wv.outputs[0], rp.inputs[0]); t.links.new(rp.outputs[0], bg.inputs[0])
rp.color_ramp.elements[0].color = lin('#1a1440'); rp.color_ramp.elements[1].color = lin('#ffeedb'); rp.color_ramp.elements.new(.55).color = lin('#7f78b0'); bg.inputs[1].default_value = .7
def lamp(at, e, c, sx, sy):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = sx, sy; d.energy = e; d.color = lin(c)[:3]; o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
R = S.render; R.engine = 'CYCLES'; S.cycles.device = 'CPU'
p = bpy.context.preferences.addons['cycles'].preferences                # the graphics card, when there is one
try:
    p.compute_device_type = 'OPTIX'; p.get_devices()
    if any(d.type == 'OPTIX' for d in p.devices):
        for d in p.devices: d.use = d.type == 'OPTIX'
        S.cycles.device = 'GPU'
except TypeError: pass
S.cycles.samples = 40; S.cycles.max_bounces = 4; S.cycles.use_denoising = True; R.use_persistent_data = False; R.film_transparent = True; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.view_settings.exposure = .35; R.resolution_percentage = int(PCT)
ALL = dict(panel=(13.44, 4.24, 1700), row=(11.44, 1.48, 1120), dial=(2.2, 2.2, 420), **{f'tile-{i}': (8.24, 2.24, 1180) for i in range(4)}, **{f'sign-{i}': (4.34, 4.04, 520) for i in range(4)})
for f in IDS:
    MID[:] = COLOURS[f]; FOUR[:] = [(blend(c, '#000000', .8), blend(c, '#ffffff', .1)) for c in MID]
    for name in (ALL if PIECES == 'all' else PIECES.split(',')):
        for o in list(S.collection.objects): bpy.data.objects.remove(o)
        for d in list(bpy.data.materials): bpy.data.materials.remove(d)
        BALL.clear(); fw, fh, px = ALL[name]; draw = globals().get(f)
        try:
            if name == 'dial': dial(f)
            elif name == 'panel': draw(6.6, 2, None, 0, 0)
            elif name == 'row': draw(5.6, .62, None, 0, 0)
            elif name[0] == 't': draw(4, 1, int(name[-1]), 2.98, .44)
            else: draw(2.05, 1.9, int(name[-1]), 0, .86)
        except Exception as x: print('FAIL', f, name, repr(x), x.__traceback__.tb_lineno, x.__traceback__.tb_next and x.__traceback__.tb_next.tb_lineno); continue
        k = fw / 8; lamp((-1.5 * k, 5 * k, 5 * k), 520 * k * k, '#fff4e4', 9 * k, 1.4 * k); lamp((6 * k, 2, 4 * k), 200 * k * k, '#ffd9ae', 2 * k, 4 * k); lamp((-6 * k, -4 * k, 4 * k), 180 * k * k, '#a9b2ff', 5 * k, 2 * k)
        d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = max(fw, fh); c = bpy.data.objects.new('c', d); c.location = (0, 0, 20); S.collection.objects.link(c); S.camera = c
        R.resolution_x = px; R.resolution_y = round(px * fh / fw); R.filepath = f'{OUT}/{f}-{name}.png'; bpy.ops.render.render(write_still=True)
    print('done', f, flush=True)
