# The Quiz's world, «المنارة»: Alexandria's lighthouse, the players' ships and the city's shore, modelled in code.
#   blender -b -P tools/games-art/scene.py -- <tower|ship|city> <out.png> [sail colour hex] [scale %]
# Every picture has a clear ground (the sea, the sky and the beam are drawn live by assets/js/games/sea.js).
import bpy, math, random, sys
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
what, out, *more = sys.argv[sys.argv.index('--') + 1:]
pct = int(more[1]) if len(more) > 1 else 100

if what == 'tower':
    stone = mat('stone', '#e9cfae', .85, .5, bricks=(9, 9)); trim = mat('trim', '#f6e3c6', .6, .2); rock = mat('rock', '#6d5a78', .95, 1)
    glow = mat('glow', '#ff9a33', glow=3.2); fire = mat('fire', '#ffd28a', glow=60); gold = mat('gold', '#e7b04a', .25, metal=1); roof = mat('roof', '#2a7f93', .35, .15); wood = mat('wood', '#4b2c22', .7)
    # the rock it stands on
    for i in range(46):
        a = random.random() * 6.28; r = 1.7 + random.random() * 1.9
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=.45 + random.random() * .6, location=(r * math.cos(a), r * math.sin(a) * .8, -.55 + random.random() * .35)); o = bpy.context.object
        for v in o.data.vertices: v.co *= 1 + random.uniform(-.09, .09)
        o.scale = (1.25, 1, .62); put(o, rock)
    for i in range(15):                                                 # and in front, where the steps meet the water
        x = -2.6 + i * .37; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=.5 + random.random() * .3, location=(x, -2.5 - random.random() * .35, -.72)); o = bpy.context.object
        for v in o.data.vertices: v.co *= 1 + random.uniform(-.09, .09)
        o.scale = (1.2, .8, .6); put(o, rock)
    Q = math.pi / 4
    cone(4, 3.05, 2.9, .5, -.15, stone, turn=Q, bevel=.03); cone(4, 3.05, 3.05, .1, .35, trim, turn=Q, bevel=.02)
    for s in range(-5, 6):                                              # the terrace's parapet
        for (x, y) in ((s * .39, -2.08), (-2.08, s * .39), (2.08, s * .39)): box(x, y, .53, .2, .12 if y == -2.08 else .2, .18, trim)
    for k, sx in ((0, -1), (1, 1)):                                     # the gate's two small towers
        cone(12, .34, .31, 1.15, .42, stone, at=(sx * 1.5, -1.55), smooth=True); cone(24, .38, .38, .07, 1.56, trim, at=(sx * 1.5, -1.55)); ball(sx * 1.5, -1.55, 1.62, .31, roof, .85); ball(sx * 1.5, -1.55, 1.92, .05, gold)
        arch(sx * 1.5, -1.9, .85, .13, .36, glow)
    for i in range(6): box(0, -2.12 - i * .13, .36 - i * .1, .95, .16, .12, trim)
    # first storey, square
    cone(4, 1.98, 1.58, 4.3, .4, stone, turn=Q); H = 4.7
    def side(z): return (1.98 + (1.58 - 1.98) * (z - .4) / 4.3) / math.sqrt(2)
    arch(0, -side(.5) - .02, .42, .78, 1.3, trim, depth=.16); arch(0, -side(.5) - .09, .42, .56, 1.12, wood, depth=.1); arch(0, -side(.5) - .13, .42, .34, .84, glow, depth=.08)
    for z, k in ((2.0, 3), (2.85, 3), (3.7, 3)):
        for i in range(k):
            x = (i - 1) * .58
            arch(x, -side(z) - .01, z - .04, .27, .58, trim, depth=.08); arch(x, -side(z) - .05, z, .17, .46, glow if random.random() < .8 else wood, depth=.06)
            arch(side(z) + .01, x, z - .04, .27, .58, trim, turn=Q * 2, depth=.08); arch(side(z) + .05, x, z, .17, .46, glow if random.random() < .5 else wood, turn=Q * 2, depth=.06)
    for z in (1.78, ): cone(4, side(z) * 1.4142 + .06, side(z) * 1.4142 + .06, .09, z, trim, turn=Q, bevel=.02)
    for r, h, z in ((1.7, .1, H - .02), (1.84, .12, H + .08), (1.94, .07, H + .2)): cone(4, r, r, h, z, trim, turn=Q, bevel=.02)
    for s in range(-4, 5):
        for (x, y) in ((s * .3, -1.3), (1.3, s * .3), (-1.3, s * .3)): box(x, y, H + .36, .15, .15, .2, trim)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): cone(16, .12, .03, .34, H + .27, gold, at=(sx * 1.27, sy * 1.27), smooth=True); ball(sx * 1.27, sy * 1.27, H + .66, .07, gold)
    # second, eight-sided
    E = math.pi / 8; cone(8, 1.03, .88, 2.5, H + .25, stone, turn=E); H2 = H + 2.75
    for i in range(8):
        a = -math.pi / 2 + i * math.pi / 4
        for z, w in ((H + .75, .24), (H + 1.75, .2)):
            r = (1.03 - (z - H - .25) * .06) * math.cos(E)
            arch(r * math.cos(a), r * math.sin(a), z - .04, w + .1, .72, trim, turn=a + math.pi / 2, depth=.07); arch((r + .03) * math.cos(a), (r + .03) * math.sin(a), z, w, .6, glow if (i + int(z)) % 3 else wood, turn=a + math.pi / 2, depth=.06)
    for r, h, z in ((.98, .08, H2 - .02), (1.08, .1, H2 + .06), (1.14, .06, H2 + .16)): cone(8, r, r, h, z, trim, turn=E, bevel=.015)
    # third, round, and the fire under its dome
    cone(48, .6, .55, 1.0, H2 + .2, stone, smooth=False); H3 = H2 + 1.2
    for i in range(6):
        a = -math.pi / 2 + i * math.pi / 3; arch(.585 * math.cos(a), .585 * math.sin(a), H2 + .42, .17, .5, glow, turn=a + math.pi / 2, depth=.05)
    cone(48, .72, .72, .1, H3, trim, bevel=.015); cone(48, .78, .78, .05, H3 + .1, trim)
    for i in range(10):
        a = i * math.pi / 5 + .16; cone(20, .055, .048, .85, H3 + .15, trim, at=(.56 * math.cos(a), .56 * math.sin(a)), smooth=True)
    cone(24, .2, .3, .2, H3 + .15, gold, smooth=True); F = ball(0, 0, H3 + .58, .24, fire, 1.35)
    cone(48, .72, .72, .1, H3 + 1, trim, bevel=.015); ball(0, 0, H3 + 1.1, .62, roof, .95); cone(24, .09, .05, .24, H3 + 1.66, gold, smooth=True)
    box(0, 0, H3 + 2.06, .055, .055, .46, gold, bevel=.01); box(0, 0, H3 + 2.13, .3, .055, .055, gold, bevel=.01)
    light('POINT', (0, 0, H3 + .6), 900, WARM, .2)
    light('POINT', (0, -2.9, 1.1), 130, WARM, .25); light('POINT', (0, -1.75, H + .75), 60, WARM, .2); light('POINT', (.9, -1.1, H2 + .5), 30, WARM, .2)
    light('AREA', (-9, -7, 11), 2300, MOON, 4); light('AREA', (9, 3, 6), 1700, VIOLET, 5); light('AREA', (3, -12, 2), 260, '#ff8d6a', 6)
    c = camera((2.6, -26, 3.2), (0, 0, 4.75), 1200, 1800, lens=66)
    bpy.context.view_layer.update(); p = world_to_camera_view(S, c, Vector((0, 0, H3 + .58))); w = world_to_camera_view(S, c, Vector((0, -2, -.45))); print('FIRE', round(p.x, 4), round(1 - p.y, 4), 'WATER', round(1 - w.y, 4))

if what == 'ship':
    wood = mat('hull', '#8a4b2b', .55, .35); dark = mat('dark', '#4a2618', .6, .2); gold = mat('gold', '#e7b04a', .28, metal=1); sail = mat('sail', more[0], .75, .12); glow = mat('glow', '#ffab45', glow=5); stripe = mat('stripe', '#fff3dc', .8)
    N, M = 40, 14; v, f = [], []
    for i in range(N + 1):
        t = i / N * 2 - 1; w = .62 * (1 - abs(t) ** 2.6) ** .7 + .012; top = .42 + .62 * abs(t) ** 3.2 + (.18 * max(0, t) ** 4); keel = -.34 + .55 * abs(t) ** 3.5
        for j in range(M + 1):
            a = math.pi * j / M; c_, s_ = math.cos(a), math.sin(a); v.append((t * 1.75, w * math.copysign(abs(c_) ** .75, c_), top - (top - keel) * s_ ** .8))
    for i in range(N):
        for j in range(M): a = i * (M + 1) + j; f.append((a, a + 1, a + M + 2, a + M + 1))
    o = mesh('hull', v, f, wood); o.modifiers.new('s', 'SOLIDIFY').thickness = .05
    for side in (-1, 1):                                                # rails and a painted band
        for dz, th, m in ((0, .045, gold), (-.2, .05, stripe), (-.31, .028, gold)):
            cu = bpy.data.curves.new('r', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = th; sp = cu.splines.new('POLY'); sp.points.add(N)
            for i in range(N + 1):
                t = i / N * 2 - 1; w = .62 * (1 - abs(t) ** 2.6) ** .7 + .012; top = .42 + .62 * abs(t) ** 3.2 + (.18 * max(0, t) ** 4); q = 1 - .12 * (dz / -.3) if dz else 1; sp.points[i].co = (t * 1.75, side * (w * q + .07), top + dz * (1 - abs(t) ** 4), 1)
            r = bpy.data.objects.new('r', cu); S.collection.objects.link(r); cu.materials.append(m)
    box(0, 0, .3, 2.5, .9, .05, dark)
    cone(20, .06, .045, 3.0, .2, dark, at=(.1, 0), smooth=True); ball(.1, 0, 3.24, .08, gold)
    G = 20; v, f = [], []
    for i in range(G + 1):
        for j in range(G + 1):
            x, z = i / G * 2 - 1, j / G; belly = .55 * (1 - x * x) * math.sin(math.pi * min(1, z * .9 + .08)) ** .8
            v.append((x * (1.12 - .2 * z), -belly - .1, .95 + z * 1.95 + .12 * (1 - z) * (x * x)))
    for i in range(G):
        for j in range(G): a = i * (G + 1) + j; f.append((a, a + G + 1, a + G + 2, a + 1))
    o = mesh('sail', v, f, sail); o.data.materials.append(mat('pale', more[2], .75, .12))
    for k, p in enumerate(o.data.polygons): p.material_index = 1 if (k // G) % 8 in (3, 4) else 0
    o.modifiers.new('x', 'SUBSURF').render_levels = 1; o.modifiers.new('s', 'SOLIDIFY').thickness = .02; o.location.x = .1; o.rotation_euler.z = .12
    bpy.ops.mesh.primitive_cylinder_add(radius=.045, depth=2.1, location=(.1, -.1, 2.92), rotation=(0, math.pi / 2, .12)); put(bpy.context.object, dark, True)
    mesh('flag', [(.1, 0, 3.28), (.1, 0, 3.62), (-.62, .03, 3.5), (-.3, .05, 3.44)], [(0, 1, 2, 3)], sail, False); cone(12, .018, .014, .4, 3.26, gold, at=(.1, 0))
    cone(12, .03, .03, .75, .75, dark, at=(-1.5, 0)); ball(-1.5, 0, 1.58, .13, glow); light('POINT', (-1.3, -.5, 1.6), 26, WARM, .1)
    light('AREA', (-4, -7, 6), 620, '#dfe6ff', 3, (0, 0, 1)); light('AREA', (5, 3, 4), 700, VIOLET, 3, (0, 0, 1)); light('AREA', (2, -6, -1), 110, '#ff9d7a', 4, (0, 0, 1))
    camera((-5.2, -11, 2.9), (.03, 0, 1.62), 560, 560, ortho=4.35)

if what == 'stand':
    stone = mat('stone', '#e9cfae', .85, .5, bricks=(7, 3)); trim = mat('trim', '#f6e3c6', .6, .2); gold = mat('gold', '#e7b04a', .25, metal=1)
    for x, h in ((0, 2.3), (-2.15, 1.55), (2.15, 1.05)):
        cone(64, 1, .96, h, 0, stone, at=(x, 0)); cone(64, 1.08, 1.08, .12, h, trim, at=(x, 0), bevel=.02); cone(64, 1.03, 1.03, .05, h - .05, gold, at=(x, 0)); cone(64, 1.08, 1.08, .14, 0, trim, at=(x, 0), bevel=.02)
    light('AREA', (-6, -8, 8), 900, '#ffe0b0', 4, (0, 0, 1)); light('AREA', (7, 2, 5), 900, VIOLET, 4, (0, 0, 1)); light('AREA', (0, -9, 1), 200, '#ff9d7a', 6, (0, 0, 1))
    camera((0, -14, 3.2), (0, 0, 1.22), 1300, 560, ortho=6.6)

if what == 'city':
    walls = [mat('w%d' % i, c, .9, .35) for i, c in enumerate(('#a8808c', '#8f6f96', '#b98d84', '#7a6596'))]; dome = mat('dome', '#3b7f9a', .5, .1); glow = mat('glow', '#ff9f3d', glow=3); palm = mat('palm', '#2f4a4a', .9); gold = mat('gold', '#e7b04a', .3, metal=1)
    for layer, (y, hi) in enumerate(((3, 1.7), (1.5, 1.25), (0, .85))):
        x = -15.5
        while x < 15.5:
            w = random.uniform(.55, 1.3); h = random.uniform(.45, 1) * hi * (1.25 - .5 * abs(x) / 15); m = random.choice(walls); cx = x + w / 2
            box(cx, y, h / 2 - .1, w, .9, h + .2, m, bevel=.015); kind = random.random()
            if kind < .2: ball(cx, y, h, w * .4, dome, .95); cone(8, .02, .02, .22, h + w * .36, gold, at=(cx, y))
            elif kind < .3: cone(4, w * .4, w * .36, h * .8, h, m, at=(cx, y), turn=math.pi / 4); ball(cx, y, h * 1.8, w * .24, dome)
            elif kind < .55: box(cx - w * .2, y, h + .08, w * .4, .7, .2, m, bevel=.01)
            for k in range(random.randint(1, 4)): arch(cx + random.uniform(-.34, .34) * w, y - .46, random.uniform(.1, max(.12, h - .3)), .075, .17, glow, depth=.03)
            if layer == 2 and random.random() < .22:
                cone(8, .035, .025, h + .55, -.1, palm, at=(x, y - .7))
                for q in range(9):
                    a = q * .7; mesh('leaf', [(x, y - .7, h + .45), (x + .25 * math.cos(a), y - .7 + .2 * math.sin(a), h + .56), (x + .5 * math.cos(a), y - .7 + .4 * math.sin(a), h + .3), (x + .22 * math.cos(a), y - .7 + .2 * math.sin(a), h + .47)], [(0, 1, 2, 3)], palm, False)
            x += w * random.uniform(.85, 1.05)
    box(0, -.9, -.12, 34, .5, .3, walls[3])
    light('AREA', (-12, -9, 12), 2600, MOON, 6, (0, 0, 0)); light('AREA', (14, 6, 7), 3200, VIOLET, 8, (0, 0, 0)); light('AREA', (0, -14, 1), 700, '#ff8d6a', 14, (0, 0, .5))
    camera((0, -30, 2.2), (0, 0, 1.55), 2600, 360, ortho=30)

shot(out, pct)
