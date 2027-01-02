# Shared by scene.py (the lighthouse) and looks.py (every other look): materials, shapes, lights, and one way to take the picture.
import bpy, math, random, sys
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
random.seed(7)

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c) + (1,)

def mat(name, color, rough=.8, bump=0, glow=0, bricks=None, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = lin(color); b.inputs['Emission Strength'].default_value = glow
    if bump or bricks:
        noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 7; noise.inputs['Detail'].default_value = 9
        geo = n.new('ShaderNodeNewGeometry'); l.new(geo.outputs['Position'], noise.inputs['Vector'])
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump or .3; bp.inputs['Distance'].default_value = .05
        mix = n.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = .75; mix.inputs[1].default_value = lin(color)
        ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = .3; ramp.color_ramp.elements[0].color = (.45, .4, .42, 1); ramp.color_ramp.elements[1].position = .7
        l.new(noise.outputs['Fac'], ramp.inputs[0]); l.new(ramp.outputs[0], mix.inputs[2])
        src = mix.outputs[0]; h = noise.outputs['Fac']
        if bricks:
            t = n.new('ShaderNodeTexBrick'); uv = n.new('ShaderNodeUVMap'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = bricks + (1,)
            l.new(uv.outputs[0], mp.inputs[0]); l.new(mp.outputs[0], t.inputs['Vector'])
            t.inputs['Color1'].default_value = (1, 1, 1, 1); t.inputs['Color2'].default_value = (.72, .68, .66, 1); t.inputs['Mortar'].default_value = (.3, .26, .28, 1)
            t.inputs['Scale'].default_value = 1; t.inputs['Mortar Size'].default_value = .018; t.inputs['Brick Width'].default_value = .5; t.inputs['Row Height'].default_value = .25
            m2 = n.new('ShaderNodeMixRGB'); m2.blend_type = 'MULTIPLY'; m2.inputs[0].default_value = .9; l.new(src, m2.inputs[1]); l.new(t.outputs['Color'], m2.inputs[2]); src = m2.outputs[0]
            add = n.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; l.new(t.outputs['Color'], add.inputs[0]); add.inputs[1].default_value = .9; l.new(h, add.inputs[2]); h = add.outputs[0]
        l.new(src, b.inputs['Base Color']); l.new(h, bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    return m

def put(o, m, smooth=False, bevel=0):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    return o
def cone(v, r1, r2, h, z, m, at=(0, 0), turn=0, smooth=False, bevel=0):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r2, depth=h, location=(at[0], at[1], z + h / 2), rotation=(0, 0, turn)); return put(bpy.context.object, m, smooth, bevel)
def box(x, y, z, sx, sy, sz, m, rot=0, bevel=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(0, 0, rot)); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False); return put(o, m, False, bevel)
def ball(x, y, z, r, m, flat=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale.z = flat; return put(o, m, True)
def mesh(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return put(o, m, smooth)
def arch(x, y, z, w, h, m, turn=0, depth=.06):
    pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h - w / 2)] + [(w / 2 * math.cos(a), h - w / 2 + w / 2 * math.sin(a)) for a in [i * math.pi / 12 for i in range(1, 12)]] + [(-w / 2, h - w / 2)]
    k = len(pts); v = [(p[0], -depth / 2, p[1]) for p in pts] + [(p[0], depth / 2, p[1]) for p in pts]
    o = mesh('arch', v, [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + k, (i + 1) % k + k, (i + 1) % k) for i in range(k)], m, False)
    o.location = (x, y, z); o.rotation_euler.z = turn; return o
def light(kind, at, energy, color, size=1, look=(0, 0, 3)):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = lin(color)[:3]
    if kind == 'AREA': d.size = size
    if kind == 'POINT': d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def camera(at, look, w, h, ortho=None, lens=70):
    d = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', d); S.collection.objects.link(o); o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    if ortho: d.type = 'ORTHO'; d.ortho_scale = ortho
    else: d.lens = lens
    S.camera = o; S.render.resolution_x = w; S.render.resolution_y = h; return o

WARM, MOON, VIOLET = '#ffb057', '#9fc0ff', '#b06bff'
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = lin('#3b3f9a'); W.node_tree.nodes['Background'].inputs[1].default_value = .32


def gpu():
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA'):
            try: p.compute_device_type = kind
            except TypeError: continue
            p.get_devices(); on = [d for d in p.devices if d.type == kind]
            if on:
                for d in p.devices: d.use = d.type == kind
                return True
    except Exception as e: print('no gpu', e)
    return False
def shot(out, pct=100, samples=90, exposure=.55):
    R = S.render; R.engine = 'CYCLES'; S.cycles.device = 'GPU' if gpu() else 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.max_bounces = 5; R.threads_mode = 'FIXED'; R.threads = 5
    R.film_transparent = True; R.resolution_percentage = pct; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = exposure
    R.filepath = out; bpy.ops.render.render(write_still=True)
