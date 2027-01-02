# The first frame («مينا ودهب», assets/img/games/frames/enamel/; the others: frames.py), and each look's door and digits.
# The Quiz's pieces, as jewellery: each answer is a different plaque of engraved enamel in a gold frame, with its own outline,
# engraving and raised sign; the question's panel; the clock's dial. The words are live text on top, never in the picture.
#   blender -b -P tools/games-art/plaques.py -- <0|1|2|3|s0|s1|s2|s3|panel|dial|digit|row|door> <out.png> <signs.json> [scale %]
import bpy, math, json, os, sys
from mathutils import Vector
what, out, signs, *more = sys.argv[sys.argv.index('--') + 1:]
DEEP, LIGHT, METAL = (os.environ.get('LOOK') or '#0b0e45,#5b54e0,#f0b64c').split(',')     # a look's own enamel and metal
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c) + (1,)
def gold(rough=.22, color=METAL):
    m = bpy.data.materials.new('gold'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = rough; return m
class E:                                                                # small maths on node sockets
    def __init__(s, t): s.t = t
    def __call__(s, op, a, b=None, c=None):
        n = s.t.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: s.t.links.new(v, n.inputs[i])
        return n.outputs[0]
def enamel(deep, light, cut, centre, strength=.5):
    m = bpy.data.materials.new('enamel'); m.use_nodes = True; t = m.node_tree; n, l = t.nodes, t.links; b = n['Principled BSDF']; e = E(t)
    g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'], s.inputs[0]); X, Y = s.outputs[0], s.outputs[1]
    dx, dy = e('SUBTRACT', X, centre), Y; r = e('SQRT', e('ADD', e('MULTIPLY', dx, dx), e('MULTIPLY', dy, dy))); a = e('ARCTAN2', dy, dx)
    sin = lambda v: e('MULTIPLY_ADD', e('SINE', v), .5, .5)
    if cut == 'scales':                                                 # a fish's scales: two rows of arcs
        row = e('FLOOR', e('MULTIPLY', Y, 4.5)); u = e('ADD', e('MULTIPLY', X, 4.5), e('MULTIPLY', e('MODULO', e('ABSOLUTE', row), 2), .5)); fx = e('SUBTRACT', e('FRACT', u), .5); fy = e('FRACT', e('MULTIPLY', Y, 4.5))
        h = e('FRACT', e('MULTIPLY', e('SQRT', e('ADD', e('MULTIPLY', fx, fx), e('MULTIPLY', fy, fy))), 2.2))
    elif cut == 'lattice': h = e('MAXIMUM', e('POWER', sin(e('MULTIPLY', e('ADD', X, Y), 13)), 6), e('POWER', sin(e('MULTIPLY', e('SUBTRACT', X, Y), 13)), 6))
    elif cut == 'waves': h = sin(e('ADD', e('MULTIPLY', Y, 34), e('MULTIPLY', e('SINE', e('MULTIPLY', X, 4.2)), 2.6)))
    elif cut == 'rings': h = sin(e('ADD', e('MULTIPLY', r, 30), e('MULTIPLY', e('SINE', e('MULTIPLY', a, 24)), 1.3)))
    else: h = e('MULTIPLY', sin(e('ADD', e('MULTIPLY', Y, 22), e('MULTIPLY', e('SINE', e('MULTIPLY', X, 3)), 1.5))), .5)
    near = n.new('ShaderNodeMapRange'); near.inputs['From Min'].default_value = .4; near.inputs['From Max'].default_value = 5.2; near.inputs['To Min'].default_value = 1; near.inputs['To Max'].default_value = 0; l.new(r, near.inputs[0])
    mix = n.new('ShaderNodeMixRGB'); mix.inputs[1].default_value = lin(deep); mix.inputs[2].default_value = lin(light); l.new(e('MULTIPLY', near.outputs[0], e('MULTIPLY_ADD', h, .5, .5)), mix.inputs[0]); l.new(mix.outputs[0], b.inputs['Base Color'])
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = .03; l.new(h, bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Metallic'].default_value = .78; b.inputs['Roughness'].default_value = .36; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .06; return m

def curve(rings, m, z=0, extrude=.05, bevel=.02, offset=0, fill=True):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '2D' if fill else '3D'; c.fill_mode = 'BOTH' if fill else 'FULL'; c.extrude = extrude if fill else 0; c.bevel_depth = bevel; c.bevel_resolution = 5; c.offset = offset
    for pts in rings:
        s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for p, q in zip(s.points, pts): p.co = (q[0], q[1], 0, 1)
    o = bpy.data.objects.new('c', c); S.collection.objects.link(o); o.location.z = z; c.materials.append(m); return o
def arc(cx, cy, r, a, b, k=14): return [(cx + r * math.cos(math.radians(a + (b - a) * i / k)), cy + r * math.sin(math.radians(a + (b - a) * i / k))) for i in range(k + 1)]
def outline(kind, W, H, d=0):
    w, h = W - d, H - d
    if kind == 'round': r = h; return arc(w - r, 0, r, -90, 90, 40) + arc(-w + r, 0, r, 90, 270, 40)
    if kind == 'step':
        c = .2; p = [(w, h - 2 * c), (w - c, h - 2 * c), (w - c, h - c), (w - 2 * c, h - c), (w - 2 * c, h)]
        return p + [(-x, y) for x, y in reversed(p)] + [(-x, -y) for x, y in p] + [(x, -y) for x, y in reversed(p)]
    if kind == 'scoop': r = .42; return arc(w, h, r, 270, 180) + arc(-w, h, r, 360, 270) + arc(-w, -h, r, 90, 0) + arc(w, -h, r, 180, 90)
    if kind == 'point':                                                 # a lamp's pointed ends
        e = lambda t: w - .62 + .62 * (1 - abs(t)) ** .62 * (1 if abs(t) < 1 else 0); ys = [1 - 2 * i / 48 for i in range(49)]
        return [(e(t), h * t) for t in reversed(ys)] + [(-e(t), h * t) for t in ys]
    r = .3; return arc(w - r, h - r, r, 0, 90) + arc(-w + r, h - r, r, 90, 180) + arc(-w + r, -h + r, r, 180, 270) + arc(w - r, -h + r, r, 270, 360)
def circle(r, cx=0, cy=0, k=96): return arc(cx, cy, r, 0, 360 * (k - 1) / k, k - 1)
def piece(kind, W, H, skin, G):
    o = outline(kind, W, H); curve([o], skin, 0, .1, .03)
    curve([outline(kind, W, H, .03)], G, .12, bevel=.062, fill=False); curve([outline(kind, W, H, .2)], G, .125, bevel=.018, fill=False)
def medallion(cx, r, skin, G, sign=None):
    curve([circle(r, cx)], skin, .2, .06, .02); curve([circle(r, cx)], G, .27, bevel=.055, fill=False); curve([circle(r * .84, cx)], G, .28, bevel=.014, fill=False)
    for i in range(36):
        a = i * math.pi / 18; bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.026, location=(cx + r * .92 * math.cos(a), r * .92 * math.sin(a), .28)); bpy.context.object.data.materials.append(G); bpy.ops.object.shade_smooth()
    if sign is not None:                                                # the shape: a raised gem-cut plate in two steps
        ring = json.load(open(signs))[sign][0]; mx = sum(x for x, y in ring) / len(ring); my = sum(y for x, y in ring) / len(ring)
        P = gold(.42, '#ffd677'); P.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = lin('#ffb640'); P.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .5
        for f, z, e, bv in ((1, .3, .03, .02), (.66, .36, .03, .03)):
            k = r * 1.28 / 48; curve([[(cx + (mx - 24) * k * .3 + (x - mx) * k * f, -(my - 24) * k * .3 - (y - my) * k * f) for x, y in ring]], P if f == 1 else gold(.3, '#fff0c0'), z, e, bv)

G = gold(); LOOK = [('round', '#06464d', '#25c4bd', 'scales'), ('step', '#4a0820', '#e0355f', 'lattice'), ('scoop', '#0c1c6b', '#4273f5', 'waves'), ('point', '#6a2c05', '#f6a326', 'rings')]
if what in '0123' and len(what) == 1:
    i = int(what); W, H = 4, 1; kind, deep, light, cut = LOOK[i]; cx = W - 1.02
    piece(kind, W, H, enamel(deep, light, cut, cx), G); medallion(cx, .76, enamel(deep, deep, 'plain', cx, .1), G, i); frame = (8.24, 2.24, 1480)
elif what[0] == 's':                                                    # the phone's button: the same plaque, nearly square, its shape in the middle
    i = int(what[1]); W, H = 2.05, 1.9; kind, deep, light, cut = LOOK[i]
    piece(kind, W, H, enamel(deep, light, cut, 0), G); medallion(0, 1.22, enamel(deep, deep, 'plain', 0, .1), G, i); frame = (4.34, 4.04, 640)
elif what == 'digit':
    piece('scoop', 1, 1.36, enamel(DEEP, LIGHT, 'rings', 0, .3), G); frame = (2.24, 2.96, 380)
elif what == 'row':
    piece('step', 5.6, .62, enamel(DEEP, LIGHT, 'waves', 5, .22), G); frame = (11.44, 1.48, 1500)
elif what == 'door':                                                    # the way in: an arch, its plate for the QR, lamps on its shoulders
    def gate(w, h, k=40): return arc(0, h, w, 0, 180, k) + [(-w, -2), (w, -2)]
    curve([gate(1.9, .1)], enamel(DEEP, LIGHT, 'rings', 0, .35), 0, .1, .03); curve([gate(1.87, .1)], G, .12, bevel=.08, fill=False); curve([gate(1.66, .1)], G, .13, bevel=.02, fill=False)
    for i in range(17):
        a = math.radians(9 + i * 162 / 16); bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.036, location=(1.765 * math.cos(a), .1 + 1.765 * math.sin(a), .13)); bpy.context.object.data.materials.append(G); bpy.ops.object.shade_smooth()
    wh = bpy.data.materials.new('plate'); wh.use_nodes = True; q = wh.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value = lin('#fffaf0'); q.inputs['Roughness'].default_value = .5; q.inputs['Emission Color'].default_value = lin('#fffaf0'); q.inputs['Emission Strength'].default_value = .55
    p = [(1.42, 1.05), (-1.42, 1.05), (-1.42, -1.79), (1.42, -1.79)]; curve([p], wh, .14, .03, .03); curve([p], G, .17, bevel=.035, fill=False)
    for a, b, w, h in ((0, 1.52, .035, .2), (0, 1.57, .12, .035)): curve([[(a + w, b + h), (a - w, b + h), (a - w, b - h), (a + w, b - h)]], G, .2, .03, .012)
    frame = (4.04, 4.24, 1000)
elif what == 'panel':
    W, H = 6.6, 2; piece('plain', W, H, enamel(DEEP, LIGHT, 'lattice', 0, .28), G)
    curve([outline('scoop', W, H, .34)], G, .13, bevel=.016, fill=False)
    for x in (-1, 1):
        for y in (-1, 1): curve([[(x * (W - .5) + .13 * math.cos(a * math.pi / 2 + math.pi / 4) * (1 if a % 1 == 0 else .3), y * (H - .5) + .13 * math.sin(a * math.pi / 2 + math.pi / 4) * (1 if a % 1 == 0 else .3)) for a in [j / 2 for j in range(8)]]], G, .16, .02, .012)
    frame = (13.44, 4.24, 1900)
else:
    curve([circle(1)], enamel(DEEP, LIGHT, 'rings', 0, .35), 0, .1, .03); curve([circle(.98)], G, .12, bevel=.07, fill=False); curve([circle(.74)], G, .12, bevel=.02, fill=False)
    for i in range(60):
        a = i * math.pi / 30; big = i % 5 == 0; bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.03 if big else .014, location=(.86 * math.cos(a), .86 * math.sin(a), .13)); bpy.context.object.data.materials.append(G); bpy.ops.object.shade_smooth()
    frame = (2.2, 2.2, 560)

W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; t = W.node_tree; bg = t.nodes['Background']
tc = t.nodes.new('ShaderNodeTexCoord'); wv = t.nodes.new('ShaderNodeTexGradient'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2); rp = t.nodes.new('ShaderNodeValToRGB')
t.links.new(tc.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], wv.inputs[0]); t.links.new(wv.outputs[0], rp.inputs[0]); t.links.new(rp.outputs[0], bg.inputs[0])
rp.color_ramp.elements[0].color = lin('#1a1440'); rp.color_ramp.elements[1].color = lin('#ffe2b8'); rp.color_ramp.elements.new(.55).color = lin('#6a5ab8'); bg.inputs[1].default_value = .7
def light(at, e, c, sx, sy):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = sx, sy; d.energy = e; d.color = lin(c)[:3]; o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
k = frame[0] / 8
light((-1.5 * k, 5 * k, 5 * k), 520 * k * k, '#fff0d8', 9 * k, 1.4 * k); light((6 * k, 2, 4 * k), 240 * k * k, '#ffc27a', 2 * k, 4 * k); light((-6 * k, -4 * k, 4 * k), 200 * k * k, '#8f9bff', 5 * k, 2 * k)
d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = max(frame[0], frame[1]); c = bpy.data.objects.new('c', d); c.location = (0, 0, 20); S.collection.objects.link(c); S.camera = c
R = S.render; R.resolution_x = frame[2]; R.resolution_y = round(frame[2] * frame[1] / frame[0]); R.resolution_percentage = int(more[0]) if more else 100
R.engine = 'CYCLES'; S.cycles.device = 'CPU'
p = bpy.context.preferences.addons['cycles'].preferences                # the graphics card, when there is one
try:
    p.compute_device_type = 'OPTIX'; p.get_devices()
    if any(d.type == 'OPTIX' for d in p.devices):
        for d in p.devices: d.use = d.type == 'OPTIX'
        S.cycles.device = 'GPU'
except TypeError: pass
S.cycles.samples = 110; S.cycles.use_denoising = True; R.threads_mode = 'FIXED'; R.threads = 4; R.film_transparent = True; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.view_settings.exposure = .35
R.filepath = out; bpy.ops.render.render(write_still=True)
