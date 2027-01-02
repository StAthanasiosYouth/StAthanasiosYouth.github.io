# One picture for each kind of game, for the admin's board («اختار اللعبة»): blender -b -P tools/games-art/kinds.py -- <kind> <out folder> [scale %]
# Transparent; the board draws the colour behind it (apps-script/AdminStyles.html, .gmk-*).
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
kind, folder, *more = sys.argv[sys.argv.index('--') + 1:]
pct = int(more[0]) if more else 100
T = math.pi * 2
GOLD = mat('gold', '#e7b04a', .22, metal=1)

def rod(a, b, r, m, r2=None, v=32):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=(b - a).length, location=(a + b) / 2, rotation=(b - a).to_track_quat('Z', 'Y').to_euler()); return put(bpy.context.object, m, True)
def egg(at, size, m, turn=(0, 0, 0)):
    o = ball(*at, 1, m); o.scale = size; o.rotation_euler = turn; return o
def ring(at, r, th, m, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=th, major_segments=96, minor_segments=20, location=at, rotation=turn); return put(bpy.context.object, m, True)
def lathe(pts, m, n=96, at=(0, 0, 0)):
    k = len(pts); v = [(at[0] + r * math.cos(i * T / n), at[1] + r * math.sin(i * T / n), at[2] + z) for i in range(n) for r, z in pts]
    return mesh('lathe', v, [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + j + 1, i * k + j + 1) for i in range(n) for j in range(k - 1)], m)
def slab(pts, depth, m, at, bevel=.06):
    k = len(pts); o = mesh('slab', [(x, -depth / 2, z) for x, z in pts] + [(x, depth / 2, z) for x, z in pts], [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], m, False)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'; o.location = at; return o
def word(text, size, m, at, turn=(math.pi / 2, 0, 0), deep=.06):
    d = bpy.data.curves.new('t', 'FONT'); d.body = text; d.size = size; d.extrude = deep; d.bevel_depth = .02; d.bevel_resolution = 3; d.align_x = 'CENTER'; d.align_y = 'CENTER'; d.font = bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf')
    o = bpy.data.objects.new('t', d); S.collection.objects.link(o); o.location = at; o.rotation_euler = turn; d.materials.append(m); return o

def k_quiz():                                                                              # the four answers
    tile = mat('tile', '#1c2f86', .3, .05); circle = [(.5 * math.cos(i * T / 64), .5 * math.sin(i * T / 64)) for i in range(64)]
    signs = (circle, [(-.44, -.44), (.44, -.44), (.44, .44), (-.44, .44)], [(0, -.6), (.6, 0), (0, .6), (-.6, 0)], [(-.56, -.42), (.56, -.42), (0, .56)])
    for i, s in enumerate(signs):
        x, z = (-.98, .98)[i % 2], (1.0, -1.0)[i // 2]; y = (-.25, .1, .1, -.25)[i]
        a = .86; r = .26; c = [(sx * (a - r) + r * math.cos(t), sz * (a - r) + r * math.sin(t)) for sx, sz, t0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for t in [(t0 + j / 8) * math.pi / 2 for j in range(9)]]
        slab([(p * 1.07, q * 1.07) for p, q in c], .3, GOLD, (x, y + .06, z), .07); slab(c, .34, tile, (x, y - .05, z), .05); slab(s, .2, GOLD, (x, y - .28, z), .05)
    return (-3.1, -11, 2.2), (0, 0, 0), 4.9

def k_bell():                                                                              # the bell of a counter
    wood = mat('base', '#3a1a5c', .3, .1)
    lathe([(0, -.5), (1.95, -.5), (2.05, -.42), (2.05, -.18), (1.95, -.08), (0, -.08)], wood); ring((0, 0, -.1), 1.93, .06, GOLD)
    lathe([(1.72, .1), (1.76, .12), (1.74, .22), (1.66, .5), (1.48, .9), (1.18, 1.24), (.8, 1.46), (.4, 1.56), (0, 1.58)], GOLD); ring((0, 0, .12), 1.72, .07, GOLD)
    rod((0, 0, -.1), (0, 0, .5), .5, mat('dark', '#1a1024', .5)); lathe([(.3, 1.52), (.32, 1.7), (.2, 1.76), (.17, 2.05), (.34, 2.1), (.38, 2.2), (.3, 2.3), (0, 2.34)], mat('knob', '#f6efe0', .15, metal=.2))
    g = mat('ray', '#ffd98a', glow=2.2)
    for a in (-.95, -.5, .5, .95): rod((2.05 * math.sin(a), .2, .55 + 2.05 * math.cos(a)), (2.55 * math.sin(a), .2, .55 + 2.55 * math.cos(a)), .06, g); ball(2.05 * math.sin(a), .2, .55 + 2.05 * math.cos(a), .06, g); ball(2.55 * math.sin(a), .2, .55 + 2.55 * math.cos(a), .06, g)
    return (-2.2, -11, 4.2), (0, 0, 1.05), 5.3

def k_who():                                                                               # a portrait of someone not yet known
    f = lambda a, b: [(a * math.cos(i * T / 96), b * math.sin(i * T / 96)) for i in range(96)]
    slab(f(1.72, 2.12), .3, GOLD, (0, 0, 0), .12); slab(f(1.46, 1.86), .34, mat('mat', '#0e4a5c', .5, .08), (0, -.04, 0), .03)
    o = ring((0, -.2, 0), 1.0, .05, GOLD, (math.pi / 2, 0, 0)); o.scale = (1.48, 1.88, 1)
    for i in range(28): a = i * T / 28; ball(1.6 * math.cos(a), -.19, 2.0 * math.sin(a), .065, GOLD)
    d = mat('shade', '#06222e', .6); body = [(1.05 * math.cos(t), -1.28 + 1.0 * math.sin(t)) for t in [i * math.pi / 30 for i in range(31)]]
    slab(body + [(-.8, -1.5), (-.4, -1.68), (.4, -1.68), (.8, -1.5)], .22, d, (0, -.24, 0), .06); egg((0, -.28, .42), (.62, .22, .74), d)
    word('؟', 1.35, mat('ask', '#ffd98a', .2, glow=1.1), (0, -.56, .38)); return (-2.6, -11, 1.2), (0, 0, 0), 4.9

def k_mafioso():                                                                           # a hat, a mask under it
    felt = mat('felt', '#2b2440', .85, .25); band = mat('band', '#7a5cff', .4); n = 96; rows = [(0, 1.5), (.55, 1.5), (.85, 1.42), (1.0, 1.2), (1.06, .75), (1.12, .3), (1.2, .2), (1.6, .14), (2.05, .2), (2.16, .3), (2.05, .24), (1.6, .05), (1.1, .05)]
    v = []
    for i in range(n):
        a = i * T / n
        for r, z in rows:
            x, y = r * math.cos(a) * 1.0, r * math.sin(a) * .86
            if z > .7: z -= .34 * math.exp(-((y / .2) ** 2)) * (1 if r < .95 else .35); x *= 1 - .12 * (z > 1.1) * (math.sin(a) < 0)
            if r > 1.3: z += .2 * abs(math.cos(a)) ** 2 - .2 * max(0, -math.sin(a))
            v.append((x, y, z + .55))
    k = len(rows); mesh('hat', v, [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + j + 1, i * k + j + 1) for i in range(n) for j in range(k - 1)], felt)
    o = lathe([(1.085, .0), (1.14, .02), (1.13, .32), (1.07, .34)], band, at=(0, 0, .84)); o.scale = (1, .86, 1)
    m = mat('mask', '#f1e9da', .25); w, h = 1.35, .62; top = [(w * t, .34 + .14 * math.cos(t * 3.1) + .2 * abs(t) ** 2) for t in [1 - i / 20 for i in range(41)]]; low = [(w * t, -.62 * (1 - abs(t) ** 2.2) + .22 - .3 * math.exp(-(t / .16) ** 2) * -1.15) for t in [-1 + i / 20 for i in range(41)]]
    s = slab(top + low, .16, m, (0, -1.0, -.2), .05)
    for x in (-.58, .58): egg((x, -1.07, -.08), (.34, .1, .17), mat('hole', '#0d0a18', .6), (0, -.22 * (1 if x > 0 else -1), 0)); q = ring((x, -1.1, -.08), .36, .035, GOLD, (math.pi / 2, 0, 0)); q.scale = (1, .55, 1); q.rotation_euler.y = -.22 * (1 if x > 0 else -1)
    return (-2.4, -11, 1.5), (0, -.3, .62), 4.7

def k_odd():                                                                               # one of them is not like the others
    a = mat('same', '#1f7f8f', .28, .03); body = [(0, 0), (.62, 0), (.66, .1), (.6, .2), (.42, .34), (.27, .8), (.22, 1.15), (.36, 1.22), (.36, 1.3), (0, 1.32)]
    def pawn(x, y, m, s=1): o = lathe([(r * s, z * s) for r, z in body], m, at=(x, y, 0)); ball(x, y, 1.62 * s, .42 * s, m); ring((x, y, .1 * s), .63 * s, .03, GOLD)
    for x, y in ((-1.75, .55), (-.62, 1.0), (.62, 1.0), (1.75, .55), (-1.05, -.55), (1.05, -.55)): pawn(x, y, a)
    pawn(0, -1.0, GOLD, 1.12); light('POINT', (0, -2.4, 2.9), 90, WARM, .3); return (-1.6, -11, 5.6), (0, 0, .8), 5.2

def k_hunt():                                                                              # a chest, just opened
    w = mat('wood', '#7a4322', .6, .5); g = mat('inside', '#ffd27a', glow=5); box(0, 0, .55, 3.0, 1.7, 1.1, w, bevel=.06); box(0, 0, 1.1, 2.72, 1.42, .06, g)
    for x in (-1.2, 0, 1.2): box(x, 0, .55, .2, 1.8, 1.16, GOLD, bevel=.03)
    for z in (.06, 1.06): box(0, -.86, z, 3.06, .08, .14, GOLD, bevel=.03)
    parts = []; N = 24
    for x0, x1, r, m in [(-1.5, 1.5, .85, w)] + [(x - .1, x + .1, .91, GOLD) for x in (-1.2, 0, 1.2)]:
        p = [(r * math.cos(i * math.pi / N), r * .8 * math.sin(i * math.pi / N)) for i in range(N + 1)]; k = N + 1
        parts.append(mesh('lid', [(x0, y, z) for y, z in p] + [(x1, y, z) for y, z in p], [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], m, False))
    for o in parts: o.location = (0, 1.3, 1.62); o.rotation_euler = (-1.15, 0, 0)
    for i in range(70): r = ring((random.uniform(-1.2, 1.2), random.uniform(-.55, .55), 1.16 + random.random() * .22), .13, .05, GOLD, (random.uniform(-.7, .7), random.uniform(-.7, .7), 0)); r.scale.z = .8
    for x, z, s in ((-.55, 1.5, .24), (.7, 1.48, .2)): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(x, -.3, z)); put(bpy.context.object, mat('gem', ('#2fb39b', '#7a5cff')[x > 0], .05, glow=.4))
    box(0, -.96, .78, .5, .12, .56, GOLD, bevel=.06); egg((0, -1.03, .84), (.09, .04, .09), mat('key', '#1a1024', .5)); box(0, -1.03, .7, .07, .05, .2, mat('key2', '#1a1024', .5), bevel=.01)
    light('POINT', (0, -.1, 1.9), 160, WARM, .4); return (-3.4, -11, 4.6), (0, .15, 1.15), 5.2

at, look, wide = globals()['k_' + kind]()
c = Vector(look)
light('AREA', c + Vector((-5, -7, 6)), 900, '#fff0df', 3, look); light('AREA', c + Vector((6, 2, 4)), 900, '#9a8bff', 3, look); light('AREA', c + Vector((1, -8, -2)), 160, '#ffb27a', 5, look); light('AREA', c + Vector((0, -6, 9)), 350, '#ffffff', 6, look)
camera(at, look, 720, 540, ortho=wide * 4 / 3); shot(f'{folder}/{kind}.png', pct, exposure=.4)
