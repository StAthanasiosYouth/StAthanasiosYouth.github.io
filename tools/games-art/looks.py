# The other looks of the live games, modelled in code: for each one a tall mark with a light on it (it takes the lighthouse's
# place and points at the right answer), a strip for the horizon, and a small thing for each player, in eight colours.
#   blender -b -P tools/games-art/looks.py -- <look> <mark|far|ride> <out folder> [scale %]
# The sky and the ground are drawn live (assets/js/games/looks.js). No face of Christ or of a saint is modelled here.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import bmesh
look, what, folder, *more = sys.argv[sys.argv.index('--') + 1:]
pct = int(more[0]) if more else 100
Q = math.pi / 4
COLORS = ('#d8342f', '#1f9fb5', '#f2a81d', '#7d5be0', '#2f9e5b', '#ef6a2c', '#e0559b', '#e9e4da')
GOLD = mat('gold', '#e7b04a', .25, metal=1)

# (made without bpy.ops: a reef has thousands of these, and an operator walks the whole scene each time)
def rod(a, b, r, m, r2=None):
    a, b = Vector(a), Vector(b); q = (b - a).to_track_quat('Z', 'Y'); r2 = r if r2 is None else r2; n = 14; c = [Vector((math.cos(i * 2 * math.pi / n), math.sin(i * 2 * math.pi / n), 0)) for i in range(n)]
    return mesh('rod', [a + q @ (k * r) for k in c] + [b + q @ (k * r2) for k in c], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], m)
SPHERES = {}
def egg(at, size, m, turn=(0, 0, 0)):
    big = max(size) > .3; key = (m.name, big)
    if key not in SPHERES:
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40 if big else 16, v_segments=20 if big else 10, radius=1); me = bpy.data.meshes.new('ball'); bm.to_mesh(me); bm.free(); me.materials.append(m)
        for p in me.polygons: p.use_smooth = True
        SPHERES[key] = me
    o = bpy.data.objects.new('ball', SPHERES[key]); S.collection.objects.link(o); o.location = at; o.rotation_euler = turn; o.scale = size; return o
def ball(x, y, z, r, m, flat=1): return egg((x, y, z), (r, r, r * flat), m)
def ring(at, r, th, m, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=th, major_segments=48, minor_segments=12, location=at, rotation=turn); return put(bpy.context.object, m, True)
def rocks(n, r1, r2, z, m, size=.5, front=True):
    for i in range(n):
        a = random.random() * 6.28; r = random.uniform(r1, r2); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=size * random.uniform(.8, 1.9), location=(r * math.cos(a), r * math.sin(a) * .8, z + random.random() * .35)); o = bpy.context.object
        for v in o.data.vertices: v.co *= 1 + random.uniform(-.09, .09)
        o.scale = (1.25, 1, .62); put(o, m)
def cross(x, y, z, h, m, t=None):
    t = t or h * .13; box(x, y, z + h / 2, t, t, h, m, bevel=t * .2); box(x, y, z + h * .66, h * .62, t, t, m, bevel=t * .2)
    for dx, dz in ((-.31, .66), (.31, .66), (0, 1)): ball(x + dx * h, y, z + dz * h, t * .85, m)
def land(w, d, n, k, m, f, at=(0, 0, 0), oval=False):
    v = [(at[0] + (i / n - .5) * w, at[1] + (j / k - .5) * d, at[2] + f((i / n - .5) * w, (j / k - .5) * d)) for i in range(n + 1) for j in range(k + 1)]
    return mesh('land', v, [(a, a + k + 1, a + k + 2, a + 1) for i in range(n) for j in range(k) for a in [i * (k + 1) + j] if not oval or ((i + .5) / n * 2 - 1) ** 2 + ((j + .5) / k * 2 - 1) ** 2 < .9], m)
def palm(x, y, z, h, trunk, leaf, lean=.3, size=1.0, n=13):
    p = [Vector((x + lean * (t / 8) ** 2, y, z + h * t / 8)) for t in range(9)]
    for a, b in zip(p, p[1:]): rod(a, b, .12 * size, trunk, .1 * size); ring(b, .11 * size, .025 * size, trunk)
    top = p[-1]
    for i in range(n):
        a = i * 6.283 / n + .3; L = size * random.uniform(1.25, 1.7); up = random.uniform(.25, .75) * size; v, f = [], []
        for s in range(9):
            t = s / 8; c = top + Vector((math.cos(a) * L * t, math.sin(a) * L * t, up * math.sin(t * 2.6) * 1.1 - .95 * size * t * t)); w = .2 * size * math.sin(math.pi * min(1, t * .9 + .1)) ** .8; side = Vector((-math.sin(a), math.cos(a), 0)) * w
            v += [c - side - Vector((0, 0, w * .5)), c, c + side - Vector((0, 0, w * .5))]
        for s in range(8): b = s * 3; f += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
        mesh('leaf', v, f, leaf)
    for i in range(5): ball(top.x + .14 * size * math.cos(i * 1.26), top.y - .14 * size * abs(math.sin(i * 1.26)), top.z - .1 * size, .08 * size, mat('date', '#a3501f', .5))
def dome(x, y, z, r, m, tall=1.0, top=.5):
    egg((x, y, z), (r, r, r * tall), m); cross(x, y, z + r * tall * .96, top, GOLD)
def sun(a=('#9fc0ff', 2300), b=('#b06bff', 1700), c=('#ff8d6a', 260)):
    light('AREA', (-9, -7, 11), a[1], a[0], 4); light('AREA', (9, 3, 6), b[1], b[0], 5); light('AREA', (3, -12, 2), c[1], c[0], 6)
def glowlight(at, e, c=WARM, size=.2): light('POINT', at, e, c, size)
FIRE = [Vector((0, 0, 9))]
def stone(c, k=(9, 9)): return mat('stone', c, .85, .5, bricks=k)

# ---------- the marks ----------
def m_family():
    s = stone('#f1e6d2'); t = mat('trim', '#fff6e2', .6, .2); roof = mat('roof', '#1c4f9c', .32, .1); g = mat('glow', '#ffae45', glow=3.4); wood = mat('wood', '#4b2c22', .7); base = stone('#b9b4c8', (6, 6))
    for i, (w, d) in enumerate(((7.6, 5), (7.1, 4.6), (6.6, 4.2))): box(0, .2, -.45 + i * .22, w, d, .24, base, bevel=.03)
    box(0, .6, 2.1, 4.1, 3, 3.9, s, bevel=.04); box(0, .6, 4.1, 4.4, 3.3, .2, t, bevel=.04)
    cone(8, 1.34, 1.3, 1.3, 4.2, s, at=(0, .6), turn=Q / 2); cone(8, 1.46, 1.46, .13, 5.45, t, at=(0, .6), turn=Q / 2)
    for i in range(8):
        a = -math.pi / 2 + i * Q; arch(1.24 * math.cos(a), .6 + 1.24 * math.sin(a), 4.45, .36, .82, g, turn=a + math.pi / 2, depth=.08)
    egg((0, .6, 5.55), (1.36, 1.36, 1.42), roof); cross(0, .6, 6.95, 1.15, GOLD)
    for x in (-2.35, 2.35):
        box(x, -.75, 2.9, 1.25, 1.25, 5.9, s, bevel=.03)
        for z in (1.9, 3.6, 5.1): box(x, -.75, z, 1.4, 1.4, .1, t)
        for z, h in ((2.25, .95), (3.95, .8)): arch(x, -1.4, z - .04, .52, h + .1, t, depth=.08); arch(x, -1.44, z, .36, h - .06, g, depth=.08)
        for dx in (-.5, .5):
            for dy in (-1.25, -.25): box(x + dx, dy, 6.35, .2, .2, .95, t)
        cone(20, .3, .2, .42, 6.05, GOLD, at=(x, -.75), smooth=True); box(x, -.75, 6.9, 1.4, 1.4, .14, t); egg((x, -.75, 6.95), (.66, .66, .78), roof); cross(x, -.75, 7.7, .75, GOLD); glowlight((x, -.75, 6.5), 40)
    arch(0, -.95, .15, 1.6, 2.6, t, depth=.2); arch(0, -1.05, .15, 1.25, 2.3, wood, depth=.16); arch(0, -1.14, .15, .7, 1.7, g, depth=.1); ring((0, -.95, 3.35), .46, .07, GOLD, (math.pi / 2, 0, 0)); egg((0, -.92, 3.35), (.42, .08, .42), g)
    for i in range(5): box(0, -1.9 - i * .2, .12 - i * .12, 2.2 + i * .1, .24, .14, t)
    FIRE[0] = Vector((0, .6, 7.7)); ball(0, .45, 7.71, .17, mat('fire', '#ffe0a0', glow=40)); glowlight((0, -.4, 7.7), 260); glowlight((0, -2.4, 1.3), 150); sun()

def glass(pal, scale, glow):
    m = bpy.data.materials.new('glass'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; g = n.new('ShaderNodeNewGeometry')
    v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = scale; e = n.new('ShaderNodeTexVoronoi'); e.feature = 'DISTANCE_TO_EDGE'; e.inputs['Scale'].default_value = scale
    l.new(g.outputs['Position'], v.inputs['Vector']); l.new(g.outputs['Position'], e.inputs['Vector']); s = n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'], s.inputs[0]); r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'
    while len(r.color_ramp.elements) < len(pal): r.color_ramp.elements.new(.5)
    for i, c in enumerate(pal): r.color_ramp.elements[i].position = i / len(pal); r.color_ramp.elements[i].color = lin(c)
    l.new(s.outputs[0], r.inputs[0]); lt = n.new('ShaderNodeMath'); lt.operation = 'GREATER_THAN'; l.new(e.outputs['Distance'], lt.inputs[0]); lt.inputs[1].default_value = .035; k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(lt.outputs[0], k.inputs[0]); k.inputs[1].default_value = glow
    l.new(r.outputs[0], b.inputs['Emission Color']); l.new(k.outputs[0], b.inputs['Emission Strength']); b.inputs['Base Color'].default_value = (.01, .01, .02, 1); b.inputs['Roughness'].default_value = .2; return m
def candle(x, y, z, h, r=.1):
    cone(20, r, r * .95, h, z, mat('wax', '#fff3dc', .5), at=(x, y), smooth=True); egg((x, y, z + h + r * 1.5), (r * .6, r * .6, r * 1.5), mat('flame', '#ffc45e', glow=26)); glowlight((x, y - .1, z + h + .25), 14, WARM, .08)
def m_church():
    s = stone('#c9a98e', (7, 7)); t = mat('trim', '#f0d9b8', .55, .2); marble = mat('marble', '#8f5a5e', .25, .1); red = mat('carpet', '#8c1f2e', .9, .2)
    for i, (w, d) in enumerate(((7.4, 4.2), (6.6, 3.5), (5.9, 2.9))): box(0, 0, -.5 + i * .24, w, d, .25, marble, bevel=.03)
    for x in (-2.45, 2.45):
        box(x, .2, .55, 1, 1, .7, t, bevel=.04); cone(32, .38, .34, 5.2, .9, s, at=(x, .2), smooth=True)
        for z in (.95, 6): ring((x, .2, z), .4, .07, GOLD)
        cone(4, .5, .72, .5, 6.1, t, at=(x, .2), turn=Q, bevel=.03)
    arch(0, .5, .2, 5.9, 9.6, s, depth=.7); arch(0, .12, .5, 4.5, 8.7, GOLD, depth=.16); arch(0, .04, .62, 4.2, 8.42, glass(('#1a49d8', '#d8263f', '#f2a81d', '#12a08c', '#6a35c9', '#2f8fe8', '#e8632c'), 2.1, 1.1), depth=.14)
    for x in (-.72, .72): rod((x, -.06, .62), (x, -.06, 7.2), .06, GOLD)
    for z in (2.4, 4.3): rod((-2.1, -.06, z), (2.1, -.06, z), .05, GOLD)
    ring((0, -.08, 6.95), 1.25, .11, GOLD, (math.pi / 2, 0, 0)); egg((0, -.02, 6.95), (1.2, .1, 1.2), glass(('#ffd98a', '#ffb33f', '#fff0c8', '#ff8a2c'), 4.2, 1.7)); cross(0, -.2, 6.35, 1.2, GOLD, .13)
    cross(0, .5, 9.75, 1, GOLD)
    for i in range(4): box(0, -1.7 - i * .2, .1 - i * .13, 2.3, .24, .14, red if i else marble)
    for x in (-1.75, 1.75):
        cone(24, .42, .1, .25, .2, GOLD, at=(x, -1.15), smooth=True); rod((x, -1.15, .3), (x, -1.15, 1.7), .055, GOLD); ring((x, -1.15, 1.7), .42, .04, GOLD)
        for i in range(5): a = i * 1.257 + .3; candle(x + .42 * math.cos(a), -1.15 + .42 * math.sin(a), 1.72, .42 + .1 * (i % 3), .065)
        candle(x, -1.15, 1.72, .75, .08)
    FIRE[0] = Vector((0, -.1, 6.95)); glowlight((0, -1.4, 6.9), 240); glowlight((0, -2.4, 2.2), 200, '#ff9a6a', .5); sun(('#ffc890', 1500), ('#a05bff', 1700), ('#ff8d6a', 420))

def m_desert():
    s = stone('#dba971', (6, 6)); t = mat('trim', '#f0cd9a', .8, .3); r = mat('rock', '#a8683f', .95, 1); g = mat('glow', '#ffae45', glow=3.4); wood = mat('wood', '#5b3320', .7); tr = mat('trunk', '#6a4526', .9, .6); lf = mat('leaf', '#3d7a3e', .6, .1)
    rocks(44, 1.7, 3.5, -.6, r)
    def wall(x0, x1, y, h):
        box((x0 + x1) / 2, y, h / 2, x1 - x0, .5, h, s, bevel=.05); n = max(2, int((x1 - x0) / .42))
        for i in range(n): egg((x0 + (i + .5) * (x1 - x0) / n, y, h + .02), (.15, .24, .2), s)
    wall(-3.2, -.75, -1.7, 2.1); wall(.75, 3.2, -1.7, 2.1); box(0, -1.75, 1.45, 1.7, .7, 2.9, s, bevel=.06); egg((0, -1.75, 2.9), (.72, .5, .5), s); cross(0, -1.75, 3.35, .6, GOLD); arch(0, -2.1, .05, 1.05, 1.9, t, depth=.14); arch(0, -2.16, .05, .8, 1.65, wood, depth=.12); arch(0, -2.22, .05, .34, 1, g, depth=.08)
    for x in (-3.1, 3.1): cone(20, .62, .5, 2.9, -.2, s, at=(x, -1.7), smooth=True); egg((x, -1.7, 2.7), (.52, .52, .5), s); arch(x, -2.27, 1.5, .18, .42, g, depth=.08)
    cone(4, 1.75, 1.5, 7.4, 0, s, at=(.35, .5), turn=Q, bevel=.06)                     # the keep
    for z in (2.9, 4.5, 6.0):
        for x in (-.15, .85): arch(x, .5 - 1.17 + (z * .022), z - .03, .32, .74, t, depth=.08); arch(x, .5 - 1.22 + (z * .022), z, .2, .6, g if (x > 0) != (z > 4) or z > 5.5 else wood, depth=.08)
    cone(4, 1.66, 1.66, .16, 7.35, t, at=(.35, .5), turn=Q, bevel=.03)
    for i in range(5):
        for dx, dy in ((i * .5 - 1, -1.05), (-1.05, i * .5 - 1), (1.05, i * .5 - 1)): egg((.35 + dx, .5 + dy, 7.6), (.17, .17, .24), s)
    for a, b in ((-.55, -.4), (.55, -.4), (-.55, .5), (.55, .5)): rod((.35 + a, .5 + b, 7.5), (.35 + a, .5 + b, 8.7), .09, t)
    cone(4, 1.05, 1.05, .14, 8.66, t, at=(.35, .5), turn=Q, bevel=.02); egg((.35, .5, 8.78), (.72, .72, .74), s); cross(.35, .5, 9.45, .95, GOLD)
    for x, y, z, rr in ((-1.9, -.1, 2.5, .8), (2.3, .2, 2.1, .62)): box(x, y, z / 2, rr * 2.1, rr * 2.1, z, s, bevel=.04); dome(x, y, z, rr, s, .95, .55); arch(x, y - rr * 1.07, z - .85, .2, .5, g, depth=.06)
    palm(-3.0, -2.5, -.3, 4.2, tr, lf, -.5, 1); palm(-2.3, -2.7, -.3, 2.9, tr, lf, .4, .8); palm(3.1, -2.6, -.3, 3.3, tr, lf, .45, .85)
    FIRE[0] = Vector((.35, .2, 8.15)); ball(.35, .3, 8.15, .24, mat('fire', '#ffd28a', glow=50)); glowlight((.35, .2, 8.15), 500); glowlight((0, -3, 1.2), 120); sun(('#ffc27a', 2400), ('#8a6bff', 1500), ('#ff9d6a', 380))

def m_ark():
    w = mat('hull', '#8f5730', .6, .5, bricks=(8, 14)); d = mat('dark', '#54301b', .65, .3); t = mat('trim', '#d49a58', .6, .2); r = mat('rock', '#5d6a78', .95, 1); g = mat('glow', '#ffb04a', glow=3.6); roof = mat('roof', '#6f3a22', .7, .4, bricks=(10, 10))
    rocks(60, .6, 3.3, -.5, r, .6); rocks(26, .3, 2.2, .5, r, .55); rocks(14, .2, 1.3, 1.2, r, .45)
    N, M = 48, 16
    def hull(k, grow=0):
        v, f = [], []
        for i in range(N + 1):
            a = i / N * 2 - 1; wd = (1.55 + grow) * (1 - abs(a) ** 3) ** .6 + .02; top = 4.3 + 1.25 * abs(a) ** 2.6; keel = 1.55 + 1.7 * abs(a) ** 3
            for j in range(M + 1): b = math.pi * j / M; v.append((a * (3.9 + grow), wd * math.copysign(abs(math.cos(b)) ** .6, math.cos(b)), top - (top - keel) * math.sin(b) ** .62))
        for i in range(N):
            for j in range(M): a = i * (M + 1) + j; f.append((a, a + 1, a + M + 2, a + M + 1))
        return mesh('hull', v, f, k)
    o = hull(w); me = o.data; uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (c.x / 6, c.z / 6)
    o.modifiers.new('s', 'SOLIDIFY').thickness = .12
    for dz, th in ((0, .1), (-.55, .05), (-1.15, .05), (-1.75, .05)):
        for side in (-1,):
            pts = []
            for i in range(N + 1):
                a = i / N * 2 - 1; top = 4.3 + 1.25 * abs(a) ** 2.6; keel = 1.55 + 1.7 * abs(a) ** 3; s_ = min(1, max(0, -dz / (top - keel))) ** (1 / .62); wd = (1.55 * (1 - abs(a) ** 3) ** .6 + .02) * (math.sqrt(max(0, 1 - s_ * s_)) ** .6); pts.append((a * 3.9, side * (wd + .06), top + dz * (1 - .5 * abs(a) ** 4)))
            for p, q in zip(pts, pts[1:]): rod(p, q, th, t if dz == 0 else d)
    box(0, 0, 4.4, 5.4, 1.9, .16, d); box(0, .1, 5.3, 4.5, 1.6, 1.7, w, bevel=.03); box(0, .1, 6.95, 2.6, 1.3, 1.1, w, bevel=.03)
    def gable(z, L, W, h): mesh('roof', [(-L, -W, z), (L, -W, z), (L, W, z), (-L, W, z), (-L * .96, 0, z + h), (L * .96, 0, z + h)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], roof, False).modifiers.new('s', 'SOLIDIFY').thickness = .1
    gable(6.1, 2.6, 1.15, .62); gable(7.45, 1.6, .95, .85)
    for i in range(5): arch(-1.7 + i * .85, -.74, 4.85, .46, .86, t, depth=.08); arch(-1.7 + i * .85, -.79, 4.89, .32, .7, g, depth=.08)
    for x in (-.75, .75): arch(x, -.6, 6.7, .32, .6, g, depth=.08)
    box(0, -.1, 8.5, .7, .7, .7, t, bevel=.02); arch(0, -.47, 8.25, .34, .52, g, depth=.06); cone(4, .68, .04, .62, 8.84, roof, at=(0, -.1), turn=Q)
    box(-1.3, -2.35, 1.95, .95, 2.9, .1, t).rotation_euler.x = .62; arch(-1.3, -1.6, 2.75, .95, 1.3, g, depth=.1)
    for i in range(6): box(-1.3, -1.35 - i * .42, 2.72 - i * .3, .95, .07, .07, d)
    FIRE[0] = Vector((0, -.45, 8.5)); ball(0, -.55, 8.5, .17, mat('fire', '#ffd98e', glow=40)); glowlight((0, -.9, 8.5), 260); glowlight((-1.3, -2.3, 3.3), 90); sun(('#bfe4ff', 2500), ('#58b8c8', 1500), ('#ffb27a', 320))

def star(at, r, m, n=8, th=.12):
    p = [((r if i % 2 == 0 else r * .32) * (1 if i % 4 == 0 else .68 if i % 2 == 0 else 1) * math.sin(i * math.pi / n), (r if i % 2 == 0 else r * .32) * (1 if i % 4 == 0 else .68 if i % 2 == 0 else 1) * math.cos(i * math.pi / n)) for i in range(2 * n)]
    v = [(at[0] + x, at[1], at[2] + z) for x, z in p] + [(at[0], at[1] - th, at[2]), (at[0], at[1] + th, at[2])]; k = len(p)
    return mesh('star', v, [(i, (i + 1) % k, k) for i in range(k)] + [((i + 1) % k, i, k + 1) for i in range(k)], m, False)
def m_christmas():
    r = mat('rock', '#7d7486', .95, 1); snow = mat('snow', '#eef4ff', .8, .35); wood = mat('wood', '#7a4a2a', .75, .5); d = mat('dark', '#4a2c1b', .8, .3); straw = mat('straw', '#e3b257', .9, .8); g = mat('glow', '#ffb557', glow=3); lf = mat('pine', '#1f5a44', .8, .5)
    rocks(44, 1.9, 3.5, -.6, r); rocks(22, 1.6, 3.4, -.35, snow, .4)
    land(7.4, 4.6, 30, 20, snow, lambda x, y: -.1 + .12 * math.sin(x * 2) * math.cos(y * 2) - .5 * max(0, abs(x) - 3), oval=True)
    for x in (-2.3, 2.3):
        for y in (-1.3, 1.3): rod((x, y, -.1), (x, y, 3.2), .15, wood)
        rod((x, -1.4, 3.2), (x, 1.4, 3.2), .12, wood); rod((x, -1.3, 2.3), (x * .6, -1.3, 3.25), .08, wood)
    box(0, 1.35, 1.6, 4.6, .16, 3.3, d); rod((-2.7, -1.35, 3.2), (2.7, -1.35, 3.2), .13, wood); rod((0, -1.35, 3.2), (0, -1.35, 4.75), .11, wood)
    for s in (-1, 1):
        for i in range(9): box(s * (.2 + i * .33), 0, 4.78 - i * .215, .4, 3.7, .1, wood, bevel=.01).rotation_euler.y = s * .58
        o = box(s * 1.52, .05, 4.13, 3.25, 3.75, .17, snow, bevel=.08); o.rotation_euler.y = s * .58
        rod((s * 2.95, -1.9, 2.98), (0, -1.9, 4.92), .1, wood)
    for i in range(7): egg((-2.6 + i * .88, -1.85, (4.78 - abs(-2.6 + i * .88) * .65) - .12), (.05, .05, .22), mat('ice', '#cfe6ff', .1))
    for s in (-1, 1): rod((-.55 * s, -1.0, .1), (.45 * s, -1.0, 1.0), .06, wood); rod((-.55 * s, -.3, .1), (.45 * s, -.3, 1.0), .06, wood)
    box(0, -.65, .78, 1.25, .8, .14, wood); egg((0, -.65, .98), (.62, .42, .22), straw); egg((0, -.7, 1.12), (.4, .24, .13), mat('linen', '#fff4de', .9, glow=1.6)); glowlight((0, -1.1, 1.75), 190, '#ffcf8a', .3)
    for x, y, rr in ((1.45, .3, .5), (-1.5, .5, .55), (1.9, -.9, .35)): egg((x, y, .3), (rr, rr, rr * .7), straw)
    for x in (-1.7, 1.7): rod((x, -1.35, 3.1), (x, -1.35, 2.75), .02, d); egg((x, -1.35, 2.6), (.15, .15, .2), g); glowlight((x, -1.6, 2.6), 22)
    for x, y, h in ((-3.35, -.9, 3.4), (3.35, -.7, 2.9), (-2.95, -2.2, 1.7), (3.0, -2.2, 1.4)):
        rod((x, y, -.3), (x, y, h * .3), .1, d)
        for i in range(4): cone(16, h * (.24 - i * .045), .03, h * .36, h * (.12 + i * .2), lf, at=(x, y)); cone(16, h * (.15 - i * .03), .02, h * .2, h * (.285 + i * .2), snow, at=(x, y))
    f = mat('star', '#ffe7ab', glow=9); star((0, -.3, 8.4), 1.75, f); star((0, -.25, 8.4), .8, mat('star2', '#fff8e0', glow=26), 4)
    mesh('tail', [(-.13, -.2, 7.7), (.13, -.2, 7.7), (.02, -.2, 5.2), (-.02, -.2, 5.2)], [(0, 1, 2, 3)], mat('tail', '#ffe3a0', glow=3.5), False)
    FIRE[0] = Vector((0, -.3, 8.4)); glowlight((0, -2, 8), 620, '#ffe0a0', .6); sun(('#a9c8ff', 2300), ('#6b7bff', 1700), ('#ffb27a', 260))

def flat(o, z=-.35):                                                       # nothing of a hill below the ground
    o.data = o.data.copy()
    for v in o.data.vertices: v.co.z = max(v.co.z, (z - o.location.z) / o.scale.z)
def m_easter():
    r = mat('rock', '#a58a86', .95, 1); gr = mat('grass', '#5f8f4a', .95, .8); dk = mat('inside', '#ffe6a8', glow=5.5); st = mat('stone', '#cdb6a6', .9, .9); wood = mat('wood', '#6d4527', .8, .5); wh = mat('linen', '#fffaf0', .8, .1); stem = mat('stem', '#3f7d3c', .8); pet = mat('petal', '#fff7ee', .5); mid = mat('mid', '#f2b632', .6, glow=.6)
    rocks(40, 1.9, 3.5, -.6, r)
    o = egg((0, .9, .6), (3.5, 2.4, 4.0), r); flat(o); o.modifiers.new('s', 'SUBSURF').render_levels = 2; tx = bpy.data.textures.new('c', 'CLOUDS'); tx.noise_scale = .9; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = .7; dm.mid_level = .5
    o = egg((0, 1.0, 1.15), (3.3, 2.2, 3.75), gr); flat(o); dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = .8
    arch(0, -1.45, -.1, 2.7, 3.1, st, depth=1.2); arch(0, -2.02, .0, 2.0, 2.6, dk, depth=.12)
    for i in range(3): box(0, -2.3 - i * .25, -.05 - i * .14, 2.3 + i * .3, .3, .16, st)
    o = cone(40, 1.28, 1.28, .42, 0, st, bevel=.06); o.location = (2.15, -2.35, 1.0); o.rotation_euler = (math.pi / 2, .2, .3); ring((2.13, -2.58, 1.0), .8, .05, r, (math.pi / 2, .0, .3))
    box(0, .3, 6.6, .36, .3, 4.9, wood, bevel=.04); box(0, .28, 7.9, 2.9, .3, .36, wood, bevel=.04)
    v, f = [], []                                                                         # the white cloth over its arms
    for i in range(41):
        a = i / 40 * 2 - 1; z = 7.98 - .95 * (1 - a * a) ** 1.1 + .16
        for j in range(7): v.append((a * 1.32, .05 - .04 * math.sin(i * 1.3) - .05, z - j * .1 * (1 + .25 * math.sin(i * .9))))
    for i in range(40):
        for j in range(6): a = i * 7 + j; f.append((a, a + 7, a + 8, a + 1))
    mesh('cloth', v, f, wh).modifiers.new('s', 'SOLIDIFY').thickness = .03
    for s in (-1, 1):
        v, f = [], []
        for i in range(9):
            for j in range(13): v.append((s * (1.18 + (i / 8 - .5) * .46), -.02 - .06 * math.sin(i * 1.7 + j * .3), 8.1 - j * (.16 + .02 * i)))
        for i in range(8):
            for j in range(12): a = i * 13 + j; f.append((a, a + 13, a + 14, a + 1))
        mesh('cloth', v, f, wh).modifiers.new('s', 'SOLIDIFY').thickness = .03
    for k in range(13):
        x = random.choice((-1, 1)) * random.uniform(1.5, 3.3) if k > 3 else (-2.3, -1.8, -2.75, -1.5)[k]; y = -2.5 - random.random() * .5; h = random.uniform(.5, 1.15); rod((x, y, -.3), (x, y, h), .03, stem)
        for i in range(6): a = i * 1.047; egg((x + .12 * math.cos(a), y - .05 + .08 * math.sin(a), h + .06 + .03 * math.sin(a)), (.13, .05, .06), pet, (0, -.5, a))
        ball(x, y - .1, h + .09, .05, mid)
        for s in (-1, 1): egg((x + s * .11, y, h * .35), (.16, .03, .05), stem, (0, s * -.7, 0))
    FIRE[0] = Vector((0, .1, 7.9)); ring((0, .55, 7.9), 1.05, .05, mat('halo', '#ffe7a8', glow=10), (math.pi / 2, 0, 0)); ball(0, -.06, 7.9, .2, mat('fire', '#fff0c0', glow=34)); glowlight((0, -1.3, 7.9), 420, '#ffe2a0', .5); glowlight((0, -3.1, 1.5), 260, '#ffe0a0', .5); sun(('#ffd9b0', 2500), ('#d08bff', 1500), ('#ffb0a0', 420))

def m_nile():
    r = mat('rock', '#8a5a4c', .95, 1); gr = mat('grass', '#4f8a3d', .95, .8); s = stone('#f0c48a', (7, 7)); b = mat('blue', '#1f86b0', .5, .2); wh = mat('white', '#fff1d8', .8, .2); g = mat('glow', '#ffae45', glow=3.4); tr = mat('trunk', '#6f4a2c', .9, .7); lf = mat('leaf', '#2f7a42', .6, .1); wood = mat('wood', '#5b3320', .7); rd = mat('reed', '#5f8a3a', .8)
    rocks(46, 1.6, 3.5, -.65, r); land(6.4, 4.2, 30, 20, gr, lambda x, y: .12 - .1 * (x * x / 6 + y * y / 3) + .05 * math.sin(x * 4 + y * 3), oval=True)
    for x, w, h, m in ((-1.9, 1.7, 1.7, wh), (1.75, 1.8, 1.9, s)):
        box(x, -.6, h / 2, w, 1.7, h, m, bevel=.05); egg((x, -.6, h), (w * .46, .78, .62), m); box(x, -.6, h - .02, w + .08, 1.78, .12, b); arch(x, -1.47, 0, .56, 1.15, b, depth=.1); arch(x, -1.53, 0, .36, .92, wood, depth=.08)
        for dx in (-.55, .55): arch(x + dx, -1.47, .75, .24, .48, g, depth=.06)
    cone(20, .98, .74, 5.2, .1, s, at=(0, .3), smooth=True)                                # the pigeon tower
    for z in (1.5, 2.6, 3.7, 4.8):
        rr = .98 - .24 * (z - .1) / 5.2; ring((0, .3, z), rr + .02, .06, wh)
        for i in range(12): a = -math.pi + i * math.pi / 11; c = (rr + .0) * math.cos(a); arch(c, .3 + rr * math.sin(a), z + .22, .14, .3, wood if (i + int(z)) % 3 else g, turn=a + math.pi / 2, depth=.08)
    for i in range(10): a = i * .628; rod((.8 * math.cos(a), .3 + .8 * math.sin(a), 5.1), (1.12 * math.cos(a), .3 + 1.12 * math.sin(a), 5.25), .035, wood)
    cone(20, .8, .8, .12, 5.25, wh, at=(0, .3)); 
    for i in range(6): a = i * 1.047 + .5; rod((.5 * math.cos(a), .3 + .5 * math.sin(a), 5.3), (.5 * math.cos(a), .3 + .5 * math.sin(a), 6.35), .07, wh)
    cone(20, .72, .72, .12, 6.3, b, at=(0, .3)); egg((0, .3, 6.4), (.62, .62, .78), s); cross(0, .3, 7.12, .8, GOLD)
    palm(-2.5, .4, 0, 8.0, tr, lf, -.5, 1.25); palm(2.5, .7, 0, 7.0, tr, lf, .4, 1.15); palm(-3.1, -1.1, -.1, 4.6, tr, lf, -.3, .95); palm(3.2, -1.2, -.1, 3.9, tr, lf, .15, .85)
    for i in range(34): x = random.choice((-1, 1)) * random.uniform(.9, 3.5); y = -2.1 - random.random() * .6; h = random.uniform(.6, 1.3); rod((x, y, -.6), (x + random.uniform(-.12, .12), y, h - .5), .025, rd); egg((x, y, h - .45), (.05, .05, .15), wood)
    FIRE[0] = Vector((0, .2, 5.85)); ball(0, .3, 5.85, .26, mat('fire', '#ffd28a', glow=50)); glowlight((0, .1, 5.85), 420); glowlight((-1.9, -2.3, 1), 60); glowlight((1.75, -2.3, 1), 60); sun(('#ffc890', 2600), ('#ff7b9a', 1400), ('#ffb27a', 420))

def coral(x, y, z, h, m, n=5, r=.13):
    def grow(p, d, L, k, rr):
        q = p + d * L; rod(p, q, rr, m, rr * .78); egg(q, (rr * .85,) * 3, m)
        if k:
            for i in range(2 if k < n - 1 else 3): grow(q, (d + Vector((random.uniform(-.75, .75), random.uniform(-.4, .4), random.uniform(.1, .5)))).normalized(), L * .74, k - 1, rr * .76)
    grow(Vector((x, y, z)), Vector((random.uniform(-.2, .2), 0, 1)), h * .33, 3, r)
def weed(x, y, z, h, m):
    v, f = [], []; ph = random.random() * 6
    for i in range(13): t = i / 12; c = x + .22 * math.sin(t * 5 + ph) * t; w = .1 * (1 - t * .8); v += [(c - w, y, z + h * t), (c + w, y - .05, z + h * t)]
    for i in range(12): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    mesh('weed', v, f, m)
def m_sea():
    r = mat('rock', '#3f5a78', .95, 1); c = [mat('c%d' % i, k, .55, .3) for i, k in enumerate(('#f0567a', '#ff8d3a', '#b65be8', '#ffc53a', '#3fc7b8'))]; w = [mat('w%d' % i, k, .6) for i, k in enumerate(('#2aa06a', '#5fc25a'))]; wb = mat('whale', '#2f6fb5', .4, .12); be = mat('belly', '#dbeaf5', .5, .2); eye = mat('eye', '#0a0f1c', .1)
    rocks(50, 1.4, 3.5, -.6, r); rocks(26, .3, 1.9, .3, r, .62); rocks(20, .2, 1.3, 1.4, r, .55); rocks(12, .1, .8, 2.5, r, .45)
    for i in range(20): a = random.random() * 6.28; R = random.uniform(.9, 3.2); coral(R * math.cos(a), -abs(R * math.sin(a)) * .8 - .3, .1 + max(0, 2.2 - R), random.uniform(.9, 2.0), random.choice(c))
    for i in range(26): weed(random.uniform(-3.5, 3.5), random.uniform(-2.9, 1), -.4, random.uniform(1.4, 3.6), random.choice(w))
    for s in (1, -1): o = egg((0, -.55 + (.32 if s > 0 else -.1), 3.62 + (.42 if s > 0 else 0)), (.95, .62, .17), mat('shell', '#ffd9c8', .3, .2), (-1.05 if s > 0 else .12, 0, 0))
    for i in range(7): a = (i - 3) * .28; rod((0, -.35, 3.6), (.95 * math.sin(a), -.1, 3.7 + .95 * math.cos(a)), .035, mat('rib', '#ff9d8a', .4))
    # the whale of Jonah, swimming over the reef
    K, J = 44, 24; v, f = [], []
    def spine(t): return Vector((-2.9 + 5.9 * t, -.4, 7.0 + .75 * math.sin(t * 2.9) + 1.25 * max(0, t - .62) ** 1.3 * 2.2))
    def rad(t): return 1.28 * math.sin(math.pi * min(1, .09 + t * .95)) ** .62 * (1 - .62 * t ** 2) + .05
    for i in range(K + 1):
        t = i / K; p = spine(t)
        for j in range(J): a = j * 2 * math.pi / J; v.append((p.x, p.y + rad(t) * .92 * math.cos(a), p.z + rad(t) * .86 * math.sin(a)))
    for i in range(K):
        for j in range(J): f.append((i * J + j, i * J + (j + 1) % J, (i + 1) * J + (j + 1) % J, (i + 1) * J + j))
    f.append(tuple(range(J))); f.append(tuple(range(K * J, K * J + J))); o = mesh('whale', v, f, wb); o.data.materials.append(be)
    for p in o.data.polygons:
        q = p.index % J if p.index < K * J else 0; p.material_index = 1 if p.index < K * J * .68 and math.sin((q + .5) * 2 * math.pi / J) < -.38 else 0
    e = spine(1)
    for s in (-1, 1): egg((e.x + .15, e.y + s * .55, e.z + .22), (.42, .78, .1), wb, (s * .32, -.5, s * .5))
    egg((-1.15, -1.55, 6.55), (.48, .75, .1), wb, (.75, .35, .5)); egg((-2.25, -1.28, 7.05), (.1, .05, .12), eye); ball(-2.28, -1.33, 7.1, .03, be)
    for i in range(5): rod((-1.6 + i * .32, -.4 - 1.02, 6.32 - .05 * i), (-.7 + i * .3, -.4 - .98, 6.24), .016, wb)
    bub = mat('bub', '#bfefff', .05, glow=.8)
    for i in range(16): ball(random.uniform(-3.4, 3.2), -2, random.uniform(3.2, 9.8), random.uniform(.04, .14), bub)
    for i, x in enumerate((-.14, 0, .14)): rod((-1.5 + x * .6, -.4, 8.35), (-1.5 + x * 3, -.4, 9.1 + .2 * (i == 1)), .035, bub)
    FIRE[0] = Vector((0, -.85, 3.95)); ball(0, -.8, 3.95, .27, mat('pearl', '#fff2dc', .1, glow=16)); glowlight((0, -1.5, 4.2), 380, '#ffe9c0', .3); light('AREA', (0, -3, 15), 2600, '#9fe8ff', 6, (0, 0, 4)); light('AREA', (-9, -7, 9), 1500, '#5fc8ff', 4); light('AREA', (9, 3, 5), 1500, '#7b6bff', 5); light('AREA', (3, -12, 2), 420, '#ffb0a0', 6)

def m_space():
    r = mat('rock', '#8a8798', .95, 1); w = mat('white', '#f2f0ea', .35, .05); red = mat('red', '#d8402f', .35); d = mat('dark', '#3a3d52', .5, metal=.6); g = mat('glow', '#ffc46a', glow=4); bl = mat('blue', '#6fd8ff', .1, glow=2.2); st = mat('steel', '#a9b0c4', .35, metal=.9)
    rocks(40, 2.0, 3.5, -.75, r); land(7.2, 4.8, 40, 30, r, lambda x, y: -.1 - .5 * max(0, math.hypot(x, y * 1.4) - 2.9) + .06 * math.sin(x * 5) * math.cos(y * 6), oval=True); cone(48, 2.3, 2.1, .3, 0, d, bevel=.04); cone(48, 1.9, 1.9, .06, .3, st)
    for i in range(16): a = i * .3927; ball(2.1 * math.cos(a), 2.1 * math.sin(a), .33, .07, g)
    P = [(.34, .75), (.62, .95), (.84, 1.7), (.95, 3.0), (.95, 4.9), (.86, 6.2), (.64, 7.3), (.36, 8.1), (.07, 8.7)]; n = 64; v = [(rr * math.cos(j * 2 * math.pi / n), rr * math.sin(j * 2 * math.pi / n), z) for rr, z in P for j in range(n)]
    o = mesh('body', v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(P) - 1) for j in range(n)], w); o.data.materials.append(red)
    for p in o.data.polygons: p.material_index = 1 if p.index // n in (0, 1, 6, 7) else 0
    o.modifiers.new('s', 'SUBSURF').render_levels = 2
    for z in (2.2, 5.35): ring((0, 0, z), .93, .05, GOLD)
    for z, rr in ((4.5, .42), (3.1, .3)): ring((0, -.95, z), rr, .08, GOLD, (math.pi / 2, 0, 0)); egg((0, -.9, z), (rr, .1, rr), bl)
    cross(0, -.93, 5.75, .62, GOLD, .08)
    for i in range(4):
        a = -math.pi / 2 + Q + i * math.pi / 2; c, s = math.cos(a), math.sin(a); prof = [(.72, 2.6), (1.75, 1.0), (1.85, .35), (1.45, .42), (.6, 1.1)]; k = len(prof); v = [(x * c - t * s, x * s + t * c, z) for t in (-.07, .07) for x, z in prof]
        put(mesh('fin', v, [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(j, j + k, (j + 1) % k + k, (j + 1) % k) for j in range(k)], red, False), red, False, .02)
    cone(32, .5, .34, .4, .42, d, smooth=True); egg((0, 0, .42), (.34, .34, .18), g)
    for x in (2.45, 3.05):                                                                 # the tower beside it
        for y in (.25, .85): rod((x, y, 0), (x, y, 7.4), .06, st)
    for i in range(12):
        z = .3 + i * .6; rod((2.45, .25, z), (3.05, .25, z + .6), .03, st); rod((2.45, .25, z), (3.05, .25, z), .035, st); ball(3.05, .2, z, .045, g if i % 3 == 0 else st)
    for z in (3.9, 6.1): box(1.7, .5, z, 1.6, .3, .16, d); box(1.0, .4, z, .2, .5, .4, red)
    egg((-2.7, -.6, .15), (.85, .85, .8), bl if False else mat('dome', '#9fd8ff', .08, glow=.9)); ring((-2.7, -.6, .15), .87, .07, st); rod((-2.7, -.6, .9), (-2.7, -.6, 1.6), .03, st); ball(-2.7, -.6, 1.65, .07, g)
    FIRE[0] = Vector((0, 0, 9.0)); rod((0, 0, 8.6), (0, 0, 9), .03, st); ball(0, 0, 9.05, .2, mat('fire', '#fff0c8', glow=50)); glowlight((0, -.8, 9.05), 300, '#ffe6b0'); glowlight((0, -1.9, 1), 160, '#ffb060', .4); sun(('#dfe8ff', 3000), ('#7b6bff', 2000), ('#ffb27a', 260))

def m_stadium():
    p = mat('purple', '#5b22b8', .4, .05); o_ = mat('orange', '#ff9a1f', .35); c = mat('cyan', '#27b6f2', .35); w = mat('white', '#f4f2fb', .5); d = mat('dark', '#20143f', .5); g = mat('glow', '#fff1c8', glow=7); gd = mat('cup', '#ffc23d', .16, metal=1)
    for i, (rr, h, z, m) in enumerate(((3.3, .6, -.6, d), (2.8, .7, 0, p), (2.2, .7, .7, w), (1.6, .8, 1.4, p))):
        cone(64, rr, rr * .98, h, z, m, bevel=.05); ring((0, 0, z + h), rr * .985, .05, GOLD)
        for k in range(18 if i else 0): a = math.pi + k * math.pi / 17; ball(rr * 1.0 * math.cos(a), rr * 1.0 * math.sin(a), z + h * .5, .055, g)
    cone(6, .95, .8, .6, 2.2, d, bevel=.03); arch(0, -.82, 2.3, .8, .42, gd, depth=.06)
    P = [(.72, 2.8), (.62, 2.95), (.2, 3.2), (.17, 3.8), (.33, 4.0), (.2, 4.2), (.42, 4.5), (1.15, 5.1), (1.5, 6.0), (1.62, 7.1), (1.72, 7.35), (1.6, 7.4), (1.45, 7.0), (1.2, 5.7), (.1, 5.0)]; n = 72
    v = [(rr * math.cos(j * 2 * math.pi / n), rr * math.sin(j * 2 * math.pi / n), z) for rr, z in P for j in range(n)]; cup = mesh('cup', v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(P) - 1) for j in range(n)], gd); cup.modifiers.new('s', 'SUBSURF').render_levels = 2
    for s in (-1, 1):
        q = [Vector((s * (1.45 + .95 * math.sin(t * math.pi / 14)), 0, 6.9 - 1.75 * t / 14 * (1 if t else 1))) for t in range(15)]
        for a, b in zip(q, q[1:]): rod(a, b, .11, gd); ball(b.x, b.y, b.z, .11, gd)
    star((0, -1.58, 6.2), .62, w, 5, .08); star((0, -.2, 8.6), .95, mat('st', '#ffe59a', glow=6), 5, .2); rod((0, 0, 7.0), (0, 0, 8.0), .07, gd)
    for s in (-1, 1):                                                                      # a floodlight on either side, flags in the family's colours
        rod((s * 3.35, .9, -.5), (s * 3.35, .9, 6.6), .09, mat('st%d' % s, '#8d8aa8', .4, metal=.8)); box(s * 3.3, .85, 7.1, 1.5, .18, 1.15, d, bevel=.04)
        for i in range(4):
            for j in range(3): egg((s * 3.3 + (i - 1.5) * .35, .72, 6.75 + j * .36), (.14, .06, .14), g)
        glowlight((s * 2.9, -.6, 7), 120, '#fff0d0', .4); rod((s * 2.5, -1.4, .2), (s * 2.5, -1.4, 4.1), .05, GOLD)
        v, f = [], []
        for i in range(13):
            for j in range(7): v.append((s * (2.5 + i * .1) * 1.0, -1.4 - .12 * math.sin(i * .8), 4.0 - j * .17 - .02 * i))
        for i in range(12):
            for j in range(6): a = i * 7 + j; f.append((a, a + 7, a + 8, a + 1))
        fl = mesh('flag', v, f, o_ if s < 0 else c); fl.modifiers.new('s', 'SOLIDIFY').thickness = .02
    cf = (o_, c, p, w, gd)
    for i in range(70): b = box(random.uniform(-3.6, 3.6), random.uniform(-2, 1), random.uniform(3.4, 10), .1, .02, .16, random.choice(cf), bevel=0); b.rotation_euler = [random.random() * 6 for _ in range(3)]
    FIRE[0] = Vector((0, -.3, 8.6)); glowlight((0, -1.5, 8.6), 420, '#ffe6a0', .4); sun(('#cfe0ff', 2600), ('#a04bff', 2600), ('#ffae5a', 600))

def m_eden():
    b = mat('bark', '#7a4e2e', .9, .9); lf = [mat('l%d' % i, k, .75, .9) for i, k in enumerate(('#3f9a3c', '#57b347', '#2c7d3c', '#8fc94c'))]; gr = mat('grass', '#5fa843', .95, .8); r = mat('rock', '#7d8a72', .95, 1); fr = mat('fruit', '#ffb13a', .3, glow=2.6); pk = [mat('p%d' % i, k, .6) for i, k in enumerate(('#ff7aa8', '#ffe14a', '#ffffff', '#b57bff'))]
    rocks(44, 1.9, 3.5, -.65, r); land(7.0, 4.8, 40, 28, gr, lambda x, y: .25 - .09 * (x * x / 2 + y * y) + .05 * math.sin(x * 4 + y * 3), oval=True)
    for i in range(9):                                                                     # the trunk: roots and ropes of wood that turn round each other
        a = i * .698; p = [Vector(((.95 - .5 * min(1, t / 3)) * math.cos(a + t * .22) * (1 + 1.0 * max(0, 1 - t) ** 2), (.95 - .5 * min(1, t / 3)) * math.sin(a + t * .22) * (1 + .6 * max(0, 1 - t) ** 2), -.25 + t * .62)) for t in [k * .5 for k in range(15)]]
        for q, s in zip(p, p[1:]): rod(q, s, .36, b, .34)
    for i in range(11):
        a = i * .571 + .2; L = random.uniform(1.5, 2.9); z = random.uniform(5.2, 8.4); rod((.3 * math.cos(a), .3 * math.sin(a), 3.6), (L * math.cos(a) * .55, L * math.sin(a) * .4, (z + 4) / 2), .22, b, .16); rod((L * math.cos(a) * .55, L * math.sin(a) * .4, (z + 4) / 2), (L * math.cos(a), L * math.sin(a) * .7, z), .16, b, .07)
    tx = bpy.data.textures.new('c', 'CLOUDS'); tx.noise_scale = .32
    spots = [(0, 0, 8.6, 1.5), (-1.6, 0, 7.9, 1.35), (1.6, .1, 7.9, 1.35), (-2.7, 0, 6.5, 1.15), (2.7, 0, 6.5, 1.15), (-1.2, -.9, 6.7, 1.15), (1.2, -.9, 6.8, 1.1), (0, .6, 7.2, 1.5), (0, -1, 7.9, 1.0), (-.8, .2, 9.2, .95), (.9, .2, 9.1, .95), (-2.0, -.7, 5.8, .8), (2.1, -.7, 5.7, .8)]
    for i, (x, y, z, rr) in enumerate(spots):
        o = egg((x, y, z), (rr, rr * .85, rr * .78), lf[i % 4]); o.modifiers.new('s', 'SUBSURF').render_levels = 2; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.texture_coords = 'GLOBAL'; dm.strength = .55
    for i in range(24): x, y, z, rr = random.choice(spots); a = random.uniform(-2.7, -.4); t = random.uniform(-.7, .7); ball(x + rr * 1.02 * math.cos(a) * math.cos(t), y + rr * .95 * math.sin(a) * math.cos(t), z + rr * .8 * math.sin(t), .14, fr)
    for i in range(54): x = random.uniform(-3.3, 3.3); y = random.uniform(-2.5, -1.2); z = .25 - .09 * (x * x / 2 + y * y); rod((x, y, z - .1), (x, y, z + .28), .018, lf[2]); egg((x, y - .03, z + .32), (.1, .06, .1), random.choice(pk)); ball(x, y - .1, z + .32, .035, fr)
    FIRE[0] = Vector((0, -1.95, 7.95)); ball(0, -1.95, 7.95, .32, mat('fire', '#ffdf95', glow=26)); glowlight((0, -2.8, 7.9), 460, '#ffdf9a', .3); glowlight((0, -3, 2), 120, '#ffe0a0', .5); sun(('#fff0c8', 3000), ('#7fd0ff', 1500), ('#ffd0a0', 420))

# ---------- the horizons ----------
def town(walls, domes, glow, hi=1, snow=None, cr=True):
    for layer, (y, h0) in enumerate(((3, 1.7), (1.5, 1.25), (0, .85))):
        x = -15.5
        while x < 15.5:
            w = random.uniform(.55, 1.3); h = random.uniform(.45, 1) * h0 * hi * (1.25 - .5 * abs(x) / 15); m = random.choice(walls); cx = x + w / 2; box(cx, y, h / 2 - .1, w, .9, h + .2, m, bevel=.015); k = random.random()
            if snow: box(cx, y, h + .03, w + .05, .95, .08, snow, bevel=.03)
            if k < .24: ball(cx, y, h, w * .4, random.choice(domes), .95); (cross if cr else lambda *a: None)(cx, y, h + w * .36, .26, GOLD)
            elif k < .34 and cr: box(cx, y, h * 1.25, w * .4, w * .4, h * .9, m); ball(cx, y, h * 1.7, w * .24, random.choice(domes)); cross(cx, y, h * 1.7 + w * .2, .26, GOLD)
            for q in range(random.randint(1, 4)): arch(cx + random.uniform(-.34, .34) * w, y - .46, random.uniform(.1, max(.12, h - .3)), .075, .17, glow, depth=.03)
            x += w * random.uniform(.85, 1.05)
    box(0, -.9, -.12, 34, .5, .3, walls[-1])
def hills(m, h, y, k, seed, sharp=1.0):
    def f(x, q):
        s = sum(math.sin(x * k * a + seed * b) / a for a, b in ((1, 1), (2.1, 2.3), (4.3, 3.7), (8.7, 5.1))); return h * (abs(s) ** sharp * .5 + .25) * max(0, 1 - abs(q) / 1.0) - .12
    land(34, 2, 420, 14, m, f, (0, y, 0))
def f_family(): town([mat('w%d' % i, c, .9, .35) for i, c in enumerate(('#8f9dc4', '#6f82b5', '#a9a9c4', '#566a9e'))], [mat('d', '#1c4f9c', .4, .1), GOLD], mat('glow', '#ffb04a', glow=3))
def f_church():
    s = mat('s', '#8f5a5e', .6, .3); t = mat('t', '#d9a878', .5, .2); g = [glass(('#1a49d8', '#d8263f', '#f2a81d', '#12a08c', '#6a35c9'), 7, .8), mat('g2', '#ffb04a', glow=1)]; d = mat('d', '#4b2420', .6, .2)
    box(0, .6, 1.25, 34, .3, 2.9, d)
    for i in range(23):
        x = -15.4 + i * 1.4; cone(20, .12, .11, 2.0, 0, t, at=(x - .7, 0), smooth=True); box(x - .7, 0, 2.1, .36, .36, .2, GOLD); box(x - .7, 0, .06, .36, .36, .2, t); arch(x, .3, .25, 1.0, 1.85, GOLD, depth=.1); arch(x, .22, .3, .82, 1.68, g[i % 2 * 0] if i % 2 else g[1], depth=.1)
        rod((x, -.3, 2.9), (x, -.3, 2.35), .01, GOLD); egg((x, -.3, 2.28), (.08, .08, .1), mat('l', '#ff5a3a', glow=4))
    box(0, 0, 2.35, 34, .5, .2, t); box(0, 0, -.08, 34, .8, .2, s)
def f_desert():
    hills(mat('a', '#c98550', .95, .3), 1.5, 3, .32, 2, 1.2); hills(mat('b', '#dba066', .95, .3), 1.0, 1.4, .45, 5, 1.1); hills(mat('c', '#b87242', .95, .3), .6, 0, .7, 9); tr = mat('t', '#5a3b22', .9); lf = mat('l', '#33663a', .7); s = mat('s', '#e5b985', .9, .3); g = mat('g', '#ffb04a', glow=3)
    for x in (-11.6, -10.9, -5.2, 3.1, 3.7, 9.6, 12.8): palm(x, -.6, 0, random.uniform(.9, 1.6), tr, lf, .15, .38, 9)
    for x in (-8.6, 6.2, 13.9): box(x, .2, .35, 1, .8, .9, s); ball(x, .2, .8, .42, s); cross(x, .2, 1.2, .3, GOLD); arch(x, -.22, .2, .16, .34, g, depth=.04)
def f_ark(): hills(mat('a', '#6d90a8', .95, .6), 2.6, 3, .42, 3, 1.5); hills(mat('b', '#4f7288', .95, .6), 1.6, 1.4, .6, 7, 1.4); hills(mat('c', '#3b5a70', .95, .6), .8, 0, .9, 1, 1.3)
def f_christmas(): town([mat('w%d' % i, c, .9, .35) for i, c in enumerate(('#8d8fb0', '#7478a5', '#a59aa8', '#5f6795'))], [mat('d', '#e6eeff', .6, .1)], mat('glow', '#ffb04a', glow=3.4), .8, mat('snow', '#eef4ff', .8, .2), False); hills(mat('h', '#b9c8ea', .9, .2), 1.5, 4.6, .3, 4, 1.2)
def f_easter():
    hills(mat('a', '#a98bb0', .95, .5), 2.0, 3.4, .35, 6, 1.2); hills(mat('b', '#7f9a68', .95, .6), 1.1, 1.6, .5, 2, 1.1); hills(mat('c', '#5f8a4e', .95, .6), .55, 0, .8, 8); cy = mat('cy', '#2f5f45', .9, .6); ol = mat('ol', '#8aa56a', .9, .8); t = mat('t', '#5b3d28', .9); w = mat('w', '#5b3d28', .8)
    for i in range(30):
        x = random.uniform(-15.5, 15.5); h = random.uniform(.6, 1.5)
        if i % 2: cone(12, .17, .02, h, 0, cy, at=(x, -.3), smooth=True)
        else: rod((x, -.3, 0), (x, -.3, .4), .05, t); egg((x, -.3, .62), (.36, .3, .28), ol)
    for x, h in ((7.6, 1.2), (8.5, 1.6), (9.4, 1.2)): box(x, 2.4, .8 + h / 2, .09, .09, h, w); box(x, 2.4, .8 + h * .74, h * .5, .09, .09, w)
def f_nile():
    hills(mat('a', '#c98a6a', .95, .3), .9, 4, .3, 3, 1.1); s = mat('s', '#d9a878', .95, .4); tr = mat('t', '#5a3b22', .9); lf = mat('l', '#2c6e3e', .7); g = mat('g', '#ffb04a', glow=3); w = [mat('w%d' % i, c, .9, .3) for i, c in enumerate(('#e0b080', '#f0d9b8', '#7fb0c8', '#c98a5a'))]; gr = mat('gr', '#3f7a3a', .95, .6)
    for x, r, h in ((-9.8, 2.1, 2.1), (-7.4, 1.5, 1.5), (-5.7, .9, .9)): cone(4, r, .01, h, 0, s, at=(x, 3), turn=.3)
    hills(gr, .35, 0, 1.1, 5)
    for i in range(20):
        x = -3.6 + i * .95 + random.uniform(-.2, .2); h = random.uniform(.4, .8); m = random.choice(w); box(x, 1, h / 2, .8, .7, h, m, bevel=.03)
        if i % 3 == 0: ball(x, 1, h, .32, m, .9)
        if i % 5 == 2: cone(12, .22, .15, 1.5, 0, w[0], at=(x + .4, 1.5), smooth=True); ball(x + .4, 1.5, 1.5, .16, w[1])
        arch(x, .62, .12, .1, .22, g, depth=.04)
    for i in range(26): palm(random.uniform(-15.5, 15.5), -.2, 0, random.uniform(.9, 1.9), tr, lf, random.uniform(-.25, .25), .4, 9)
def f_sea():
    hills(mat('a', '#2c5a80', .95, .6), 1.5, 3, .5, 3, 1.1); hills(mat('b', '#23486e', .95, .6), .7, 1, .9, 7); c = [mat('c%d' % i, k, .55, .3) for i, k in enumerate(('#f0567a', '#ff8d3a', '#b65be8', '#ffc53a', '#3fc7b8'))]; w = mat('w', '#2aa06a', .6)
    for i in range(54): coral(random.uniform(-15.5, 15.5), random.uniform(-.8, .6), -.1, random.uniform(.5, 1.2), random.choice(c), r=.06)
    for i in range(80): weed(random.uniform(-15.5, 15.5), random.uniform(-.6, 1), -.1, random.uniform(.6, 1.9), w)
def f_space():
    m = mat('a', '#8a8798', .95, .8); hills(mat('b', '#6f6d86', .95, .8), 2.0, 3.2, .4, 5, 1.5); hills(m, .8, 1.2, .7, 2, 1.2); hills(m, .4, 0, 1.2, 8); g = mat('g', '#ffc46a', glow=4); d = mat('d', '#b9dcff', .1, glow=.9); st = mat('st', '#a9b0c4', .4, metal=.8)
    for x, r in ((-11.5, .6), (-10.3, .4), (-2.4, .5), (4.6, .7), (5.9, .45), (11.8, .55)): ball(x, -.3, .05, r, d); ring((x, -.3, .08), r * 1.02, .04, st); rod((x, -.3, r), (x, -.3, r + .5), .015, st); ball(x, -.3, r + .52, .04, g)
def f_stadium():
    d = mat('d', '#2a1a55', .7, .2); s = [mat('s%d' % i, c, .8) for i, c in enumerate(('#ff9a1f', '#27b6f2', '#8a3ff0', '#f4f2fb', '#ffd34a', '#e8508a'))]; g = mat('g', '#fff1c8', glow=8); st = mat('st', '#8d8aa8', .4, metal=.8)
    for k in range(7): box(0, .2 + k * .42, .12 + k * .24, 34, .44, .28 + k * .02, d, bevel=.01)
    me = [[], []]
    for k in range(7):
        x = -16
        while x < 16: egg((x, .1 + k * .42, .38 + k * .24), (.085, .07, .11), random.choice(s)); x += random.uniform(.2, .34)
    for x in (-13.5, -8, -2.7, 2.7, 8, 13.5):
        rod((x, 3.3, 0), (x, 3.3, 2.5), .05, st); box(x, 3.25, 2.7, 1.1, .1, .5, d)
        for i in range(5):
            for j in range(2): egg((x + (i - 2) * .2, 3.15, 2.6 + j * .2), (.075, .04, .075), g)
    box(0, -.25, .05, 34, .1, .34, s[2])
def f_eden():
    lf = [mat('l%d' % i, k, .8, .8) for i, k in enumerate(('#3f9a3c', '#57b347', '#2c7d3c', '#8fc94c', '#4a8f5f'))]; hills(mat('a', '#7fb58a', .95, .5), 2.2, 3.6, .35, 3, 1.2); hills(lf[4], 1.0, 1.8, .6, 6); hills(lf[2], .4, 0, 1, 4); b = mat('b', '#6a4426', .9); pk = [mat('p%d' % i, k, .6) for i, k in enumerate(('#ff7aa8', '#ffe14a', '#ffffff', '#b57bff'))]
    for i in range(44):
        x = random.uniform(-15.6, 15.6); h = random.uniform(.3, 1.3); y = random.uniform(-.3, 1); rod((x, y, 0), (x, y, h), .05, b)
        for k in range(3): egg((x + random.uniform(-.22, .22), y, h + random.uniform(-.05, .3)), (.34, .3, .28), random.choice(lf))
    for i in range(120): ball(random.uniform(-15.6, 15.6), -.8, random.uniform(0, .22), .05, random.choice(pk))

# ---------- the players' small things: m = this player's colour, all look to the left, 3.6 high at most ----------
def r_family(m):                                                                           # a lantern
    g = mat('pane', m, .15, glow=.55); d = mat('brass', '#d9a441', .28, metal=1)
    cone(6, .95, .75, .2, 0, d, bevel=.02); cone(6, .55, .62, .25, .2, d); cone(6, .62, .92, 1.55, .45, g); cone(6, .98, .98, .1, 1.98, d, bevel=.02)
    for i in range(6): a = i * 1.047; rod((.62 * math.cos(a), .62 * math.sin(a), .45), (.93 * math.cos(a), .93 * math.sin(a), 2.0), .055, d); ball(.97 * math.cos(a), .97 * math.sin(a), 2.05, .08, d)
    for z, r in ((.95, .74), (1.5, .84)): ring((0, 0, z), r * .96, .028, d)
    cone(6, .95, .35, .5, 2.08, d, bevel=.02); egg((0, 0, 2.6), (.36, .36, .36), g); ring((0, 0, 3.17), .24, .045, d, (math.pi / 2, 0, .4)); cross(0, -.96, 1.0, .5, d, .06); light('POINT', (0, -.6, 1.3), 60, m, .2)
def r_church(m):                                                                           # a glass oil lamp
    g = mat('glass', m, .08, glow=.35); egg((0, 0, 1.15), (.92, .92, .78), g); cone(40, .74, .95, .55, 1.6, g, smooth=True); ring((0, 0, 2.15), .95, .07, GOLD); ring((0, 0, 1.55), .85, .05, GOLD); cone(32, .7, .25, .22, 0, GOLD, smooth=True); cone(24, .14, .3, .3, .2, GOLD, smooth=True)
    for i in range(8): a = i * .785; ball(.95 * math.cos(a), .95 * math.sin(a), 2.15, .1, GOLD)
    egg((0, 0, 2.5), (.17, .17, .46), mat('flame', '#ffc45e', glow=18)); egg((0, 0, 2.42), (.09, .09, .26), mat('fl2', '#fff3cf', glow=34)); cross(0, -.93, .92, .55, GOLD, .07); light('POINT', (0, -.5, 2.7), 90, WARM, .15)
def r_desert(m):                                                                           # a camel
    c = mat('camel', '#d39a5c', .85, .35); d = mat('dk', '#7d5330', .85, .3); k = mat('cloth', m, .8, .2); egg((0, 0, 1.5), (1.05, .48, .55), c); egg((.05, 0, 2.05), (.5, .36, .52), c)
    for x, y in ((-.72, -.25), (-.6, .25), (.62, -.25), (.75, .25)): rod((x, y, 1.4), (x * .97, y, .72), .17, c, .11); rod((x * .97, y, .75), (x, y, .08), .11, c, .09); egg((x - .04, y, .07), (.16, .13, .08), d)
    p = [Vector(q) for q in ((-.85, 0, 1.55), (-1.25, 0, 1.45), (-1.5, 0, 1.75), (-1.55, 0, 2.25), (-1.6, 0, 2.65))]
    for a, b in zip(p, p[1:]): rod(a, b, .22, c, .18); ball(b.x, b.y, b.z, .185, c)
    egg((-1.85, 0, 2.72), (.42, .2, .2), c, (0, -.18, 0)); egg((-2.15, 0, 2.63), (.16, .15, .13), d)
    for s in (-1, 1): egg((-1.55, s * .17, 2.94), (.06, .05, .13), c); ball(-1.8, s * .18, 2.8, .045, mat('eye', '#120a08', .2))
    o = egg((.05, 0, 1.78), (.66, .55, .56), k); egg((.05, 0, 2.28), (.44, .4, .38), k); ring((.05, 0, 1.58), .6, .05, GOLD)
    for i in range(6): x = -.5 + i * .22; rod((x, -.54, 1.52), (x, -.56, 1.25), .03, GOLD); ball(x, -.56, 1.2, .055, GOLD)
    for a, b in zip(((-1.62, -.2, 2.55), (-1.55, -.24, 2.2)), ((-1.95, -.17, 2.62), (-.6, -.5, 1.95))): rod(a, b, .025, k)
    rod((1.02, 0, 1.6), (1.25, 0, 1.0), .05, c, .03); ball(1.26, 0, .95, .09, d)
def r_ark(m):                                                                              # a dove with an olive branch
    w = mat('dove', '#f7f4ee', .7, .2); k = mat('wing', m, .6, .15); o = mat('beak', '#f0942c', .4); g = mat('olive', '#4f8f3a', .7)
    egg((0, 0, 1.4), (1.0, .5, .52), w, (0, .22, 0)); egg((-.92, 0, 1.95), (.4, .36, .38), w); egg((-.6, 0, 1.7), (.5, .36, .42), w); cone(12, .1, .01, .3, 0, o).location = (-1.38, 0, 1.92); bpy.context.object.rotation_euler = (0, -math.pi / 2 - .1, 0)
    for s in (-1, 1): ball(-1.1, s * .31, 2.04, .05, mat('eye', '#120a08', .1))
    for s, t in ((-1, 0), (1, .1)):
        for i in range(7): a = .55 + i * .2; L = 1.75 - abs(i - 1.5) * .12; egg((.1 + L * .5 * math.cos(a) - .15, s * (.38 + .05 * i), 1.65 + L * .5 * math.sin(a)), (L * .52, .05, .17), k if i < 5 else w, (0, -a, 0))
    for i in range(5): a = -.35 + i * .17; egg((1.25, (i - 2) * .12, 1.18 + .25 * a), (.55, .1, .05), k, (0, .15 - a * .6, (i - 2) * .18))
    rod((-1.4, -.05, 1.88), (-1.75, -.12, 1.35), .025, g)
    for i in range(6): egg((-1.45 - i * .055 + (.1 if i % 2 else -.1), -.12, 1.78 - i * .085), (.14, .03, .06), g, (0, .6 if i % 2 else -.6, 0))
def r_christmas(m):                                                                        # a lamb in a scarf
    w = mat('wool', '#f6efe2', .95, .6); d = mat('face', '#4a3a38', .8); k = mat('scarf', m, .85, .3)
    for i in range(70):
        z = 1 - 2 * (i + .5) / 70; a = i * 2.39996; r = math.sqrt(1 - z * z); egg((.15 + .92 * r * math.cos(a), .58 * r * math.sin(a), 1.35 + .62 * z), (.25,) * 3, w)
    for x, y in ((-.45, -.25), (-.4, .25), (.65, -.25), (.7, .25)): rod((x, y, .9), (x, y, .1), .11, d, .1)
    egg((.2, 0, 1.5), (.62, .9, .66), k); egg((-1.05, 0, 1.95), (.4, .31, .38), d, (0, .5, 0))      # (a cloth on its back: its colour is seen from the last row)
    for i in range(12): a = i * .52; egg((-.88 + .2 * math.cos(a), .22 * math.sin(a), 2.28), (.17,) * 3, w)
    for s in (-1, 1): egg((-.85, s * .42, 2.02), (.1, .22, .08), d, (s * -.4, 0, 0)); ball(-1.27, s * .17, 2.07, .065, mat('ew', '#ffffff', .2)); ball(-1.33, s * .18, 2.07, .035, mat('eye', '#0c0808', .1))
    ring((-.78, 0, 1.62), .42, .13, k, (0, .7, 0)); egg((-.95, -.44, 1.3), (.13, .07, .36), k, (.1, .1, 0)); egg((-1.17, 0, 1.28), (.15, .15, .16), GOLD); ball(-1.18, 0, 1.12, .05, GOLD); egg((1.15, 0, 1.5), (.2, .16, .16), w)
def r_easter(m):                                                                           # a butterfly
    k = mat('wing', m, .45, .1, glow=.5); e = mat('edge', '#3a2440', .6); s_ = mat('spot', '#fff6dc', .5, glow=.8); b = mat('body', '#3a2440', .6)
    egg((0, -.05, 1.6), (.12, .12, .72), b); ball(0, -.05, 2.38, .16, b)
    for s in (-1, 1):
        rod((0, -.05, 2.45), (s * .35, -.1, 3.0), .022, b); ball(s * .36, -.1, 3.02, .055, b); t = s * -.25
        egg((s * .88, 0, 2.15), (.92, .035, .66), e, (0, s * -.5, t)); egg((s * .86, -.03, 2.15), (.8, .035, .55), k, (0, s * -.5, t)); egg((s * .68, 0, 1.05), (.66, .035, .56), e, (0, s * .6, t)); egg((s * .66, -.03, 1.06), (.56, .035, .46), k, (0, s * .6, t))
        for x, z, r in ((1.2, 2.45, .13), (.95, 2.1, .18), (1.35, 2.15, .09), (.75, .95, .15), (1.0, .8, .08)): egg((s * x, -.09 + abs(x) * .05 * 0, z), (r, .03, r), s_, (0, 0, t))
def r_nile(m):                                                                             # a felucca
    w = mat('hull', '#f2e6cf', .6, .2); d = mat('dark', '#5b3320', .6, .2); k = mat('sail', m, .75, .12); pl = mat('pale', '#fff3dc', .75, .1); N, M = 40, 12; v, f = [], []
    for i in range(N + 1):
        t = i / N * 2 - 1; wd = .5 * (1 - abs(t) ** 2.6) ** .7 + .01; top = .42 + .4 * max(0, -t) ** 2.4 + .14 * max(0, t) ** 2; keel = -.05 + .4 * abs(t) ** 3
        for j in range(M + 1): a = math.pi * j / M; v.append((t * 1.8, wd * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), top - (top - keel) * math.sin(a) ** .8))
    for i in range(N):
        for j in range(M): a = i * (M + 1) + j; f.append((a, a + 1, a + M + 2, a + M + 1))
    o = mesh('hull', v, f, w); o.modifiers.new('s', 'SOLIDIFY').thickness = .05
    for dz, th, mm in ((.0, .05, d), (-.16, .045, k)):
        q = []
        for i in range(N + 1): t = i / N * 2 - 1; q.append((t * 1.8, -(.5 * (1 - abs(t) ** 2.6) ** .7 * (1 if dz == 0 else .93) + .04), .42 + .4 * max(0, -t) ** 2.4 + .14 * max(0, t) ** 2 + dz * (1 - abs(t) ** 4)))
        for a, b in zip(q, q[1:]): rod(a, b, th, mm)
    box(0, 0, .3, 2.4, .7, .05, d); rod((-.35, 0, .2), (-.35, 0, 2.2), .055, d); A, B, C = Vector((-1.35, -.1, .95)), Vector((.95, -.1, 3.5)), Vector((1.3, -.1, .75)); rod(A - (B - A) * .06, B + (B - A) * .05, .05, d, .03); G = 18; v, f = [], []; ix = {}
    for i in range(G + 1):
        for j in range(G + 1 - i): a, b = i / G, j / G; p = A * (1 - a - b) + B * a + C * b; p.y -= .5 * max(0, 27 * a * b * (1 - a - b)) ** .7 * .9; ix[i, j] = len(v); v.append(p)
    for i in range(G):
        for j in range(G - i):
            f.append((ix[i, j], ix[i, j + 1], ix[i + 1, j]))
            if i + j < G - 1: f.append((ix[i, j + 1], ix[i + 1, j + 1], ix[i + 1, j]))
    o = mesh('sail', v, f, k); o.data.materials.append(pl)
    for p in o.data.polygons: c = sum((o.data.vertices[q].co for q in p.vertices), Vector()) / 3; p.material_index = 1 if 1.55 < c.z < 1.95 else 0
    o.modifiers.new('s', 'SOLIDIFY').thickness = .02; rod(C, (1.55, 0, .5), .018, d)
def r_sea(m):                                                                              # a fish
    k = mat('fish', m, .3, .1); w = mat('white', '#fff6e6', .4); d = mat('fin', m, .5, glow=.25); v, f = [], []; K, J = 36, 24
    for i in range(K + 1):
        t = i / K; r = .95 * math.sin(math.pi * min(1, .05 + t * .93)) ** .72 * (1 - .35 * t) + .03
        for j in range(J): a = j * 2 * math.pi / J; v.append((-1.35 + 2.3 * t, .42 * r * math.cos(a), 1.6 + r * math.sin(a)))
    for i in range(K):
        for j in range(J): f.append((i * J + j, i * J + (j + 1) % J, (i + 1) * J + (j + 1) % J, (i + 1) * J + j))
    f.append(tuple(range(J))); o = mesh('fish', v, f, k); o.data.materials.append(w)
    for p in o.data.polygons: i = p.index // J; p.material_index = 1 if i in (11, 12, 13, 22, 23, 24) else 0
    def fin(pts): mesh('fin', [(x, y, z) for y in (-.03, .03) for x, z in pts], [tuple(range(len(pts))), tuple(range(2 * len(pts) - 1, len(pts) - 1, -1))] + [(i, i + len(pts), (i + 1) % len(pts) + len(pts), (i + 1) % len(pts)) for i in range(len(pts))], d, False)
    fin([(.8, 1.6), (1.35, 2.45), (1.75, 2.55), (1.5, 1.6), (1.75, .7), (1.35, .78)]); fin([(-.6, 2.35), (-.25, 3.05), (.35, 3.0), (.7, 2.35), (.4, 2.0), (-.3, 2.2)]); fin([(-.2, .85), (.1, .25), (.55, .3), (.45, 1.1)]); egg((-.25, -.42, 1.4), (.32, .05, .2), d, (.3, .35, -.35))
    egg((-.95, -.27, 1.85), (.2, .09, .2), w); egg((-1.0, -.36, 1.86), (.1, .05, .11), mat('eye', '#0c0a14', .1)); ball(-1.04, -.41, 1.92, .03, w); ring((-1.3, 0, 1.45), .1, .035, d, (0, math.pi / 2, 0))
def r_space(m):                                                                            # a small saucer
    k = mat('hull', m, .3, metal=.25); s = mat('steel', '#dfe3ee', .25, metal=.8); g = mat('lamp', '#ffe3a0', glow=8); d = mat('dome', m, .08, glow=.3); egg((0, 0, 1.45), (1.6, 1.6, .4), k); ring((0, 0, 1.45), 1.56, .1, s); cone(40, 1.05, .6, .3, .95, s, smooth=True); egg((0, 0, 1.7), (.82, .82, .85), d); ring((0, 0, 1.75), .84, .07, GOLD)
    for i in range(14): a = i * .449; ball(1.28 * math.cos(a), 1.28 * math.sin(a), 1.62, .1, g)
    egg((0, 0, .92), (.5, .5, .14), g); rod((0, 0, 2.5), (0, 0, 2.95), .03, s); ball(0, 0, 3.02, .12, g)
    egg((0, -.1, 1.95), (.3, .28, .34), mat('suit', '#fff8ea', .6)); egg((0, -.32, 1.98), (.2, .1, .16), mat('visor', '#1a2244', .05)); light('POINT', (0, -.9, .6), 30, WARM, .2)
def r_stadium(m):                                                                          # a racing car
    k = mat('paint', m, .18, metal=.1); d = mat('tyre', '#17141f', .8); s = mat('rim', '#dfe3ee', .25, metal=.9); w = mat('white', '#fff8ea', .4); gl = mat('glass', '#16213f', .05); egg((.05, 0, .85), (1.65, .55, .36), k); egg((-.9, 0, .72), (.95, .42, .24), k); box(.35, 0, .62, 2.2, 1.0, .3, k, bevel=.12)
    for x, y, r in ((-1.05, -.62, .4), (-1.05, .62, .4), (1.05, -.66, .5), (1.05, .66, .5)): o = cone(36, r, r, .34, 0, d, bevel=.06); o.location = (x, y, r); o.rotation_euler = (math.pi / 2, 0, 0); ring((x, y - math.copysign(.0, y) - .17, r), r * .58, .05, s, (math.pi / 2, 0, 0)); egg((x, y - .17, r), (r * .3, .06, r * .3), GOLD)
    egg((.15, 0, 1.22), (.5, .38, .34), gl); egg((.3, 0, 1.38), (.27, .27, .3), w); egg((.14, -.05, 1.4), (.17, .24, .12), gl); box(1.5, 0, 1.45, .5, 1.5, .09, k, bevel=.03); 
    for y in (-.45, .45): rod((1.4, y, .9), (1.5, y, 1.42), .05, s)
    box(-1.72, 0, .36, .45, 1.45, .08, w, bevel=.03); egg((.62, -.55, .95), (.3, .06, .3), w); box(-.35, 0, 1.08, 1.2, .2, .04, w, bevel=.01).rotation_euler.y = .18
def r_eden(m):                                                                             # a ladybird
    k = mat('shell', m, .18, .02); d = mat('dark', '#1f1a24', .35); w = mat('white', '#fff8ea', .4); egg((.15, 0, .55), (1.2, .95, .95), k); egg((.15, 0, .48), (1.24, .98, .3), d); egg((-1.0, 0, .68), (.48, .52, .46), d)
    for s in (-1, 1):
        egg((-1.28, s * .25, .92), (.15, .17, .2), w); egg((-1.4, s * .27, .94), (.07, .09, .12), d); rod((-1.15, s * .2, 1.1), (-1.5, s * .42, 1.65), .03, d); ball(-1.52, s * .43, 1.68, .08, d)
        for x in (-.55, .15, .85): rod((x, s * .8, .4), (x - .1, s * 1.15, .03), .07, d)
    for a, t, r in ((-.75, .3, .22), (-.95, 1.0, .2), (-.55, 1.15, .17), (-1.1, -.45, .17), (-.45, -.45, .2), (-2.35, 1.1, .18), (-1.55, .1, .0)):
        if r: p = Vector((math.sin(t) * .82, math.cos(t) * math.cos(a) * -.0 - .0, 0)); n = Vector((math.sin(t) * .8, -math.cos(t) * abs(math.cos(a)) * .9, max(.2, math.cos(t) * abs(math.sin(a))))).normalized(); egg((.15 + n.x * 1.19, n.y * .94, .55 + n.z * .94), (r, r, .05), d, n.to_track_quat('Z', 'Y').to_euler())
    rod((.15 - .95, 0, 1.15), (.15, 0, 1.52), .025, d); rod((.15, 0, 1.52), (.15 + .95, 0, 1.15), .025, d)

RIDE = dict(family=(3.6, 1.7), church=(3.4, 1.5), desert=(4.0, 1.55), ark=(4.0, 1.75), christmas=(3.5, 1.4), easter=(3.7, 1.6), nile=(4.1, 1.8), sea=(3.8, 1.65), space=(3.7, 1.6), stadium=(3.9, 1.1), eden=(3.5, 1.0))
g = globals()
if what == 'mark':
    g['m_' + look](); c = camera((2.6, -26, 3.2), (0, 0, 4.75), 1200, 1800, lens=66); bpy.context.view_layer.update(); p = world_to_camera_view(S, c, FIRE[0]); print('FIRE', look, round(p.x, 4), round(1 - p.y, 4)); shot(f'{folder}/{look}-mark.png', pct)
elif what == 'far':
    g['f_' + look](); tint = dict(family=('#9fc0ff', '#4f8bff', '#ffb27a'), church=('#ffc890', '#b06bff', '#ff8d6a'), desert=('#ffc27a', '#8a6bff', '#ff9d6a'), ark=('#bfe4ff', '#58b8c8', '#ffb27a'), christmas=('#a9c8ff', '#6b7bff', '#ffb27a'), easter=('#ffd9b0', '#d08bff', '#ffb0a0'), nile=('#ffc890', '#ff7b9a', '#ffb27a'), sea=('#5fc8ff', '#7b6bff', '#9fe8ff'), space=('#dfe8ff', '#7b6bff', '#ffb27a'), stadium=('#cfe0ff', '#a04bff', '#ffae5a'), eden=('#fff0c8', '#7fd0ff', '#ffd0a0'))[look]
    light('AREA', (-12, -9, 12), 2600, tint[0], 6, (0, 0, 0)); light('AREA', (14, 6, 7), 3200, tint[1], 8, (0, 0, 0)); light('AREA', (0, -14, 1), 700, tint[2], 14, (0, 0, .5)); camera((0, -30, 2.2), (0, 0, 1.55), 2600, 360, ortho=30); shot(f'{folder}/{look}-far.png', pct, 64)
else:
    for i, c in enumerate(COLORS if pct >= 60 else COLORS[:1]):
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        random.seed(7); size, mid = RIDE[look]; g['r_' + look](c)
        light('AREA', (-4, -7, 6), 620, '#fff0df', 3, (0, 0, 1)); light('AREA', (5, 3, 4), 700, '#9a8bff', 3, (0, 0, 1)); light('AREA', (2, -6, -1), 110, '#ff9d7a', 4, (0, 0, 1)); camera((-5.2, -11, 2.9), (.03, 0, mid), 560, 560, ortho=size + .5); shot(f'{folder}/{look}-ride-{i}.png', pct, 64)
