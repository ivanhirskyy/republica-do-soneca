# blender -b -P ver.py -- in.glb out_prefixo [semtex]
import bpy, sys, math, mathutils, os
a = sys.argv[sys.argv.index('--') + 1:]
ent, pref = os.path.abspath(a[0]), os.path.abspath(a[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ent)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if 'semtex' in a:
    m = bpy.data.materials.new('b'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.75, 0.6, 0.45, 1)
    for o in objs: o.data.materials.clear(); o.data.materials.append(m)
mn = mathutils.Vector((1e9,) * 3); mx = -mn
for o in objs:
    for v in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(v)
        mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
c = (mn + mx) / 2; r = (mx - mn).length / 2
print('caixa', tuple(round(x, 3) for x in mn), tuple(round(x, 3) for x in mx))
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 700, 520
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.57, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
for ang, en in ((-40, 3.0), (130, 1.5)):
    l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = en
    l.rotation_euler = (math.radians(50), 0, math.radians(ang)); sc.collection.objects.link(l)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = r * 2.1
vistas = {'frente': (0, -1, 0), 'esq': (-1, 0, 0), 'costas': (0, 1, 0), 'dir': (1, 0, 0), 'cima': (0.001, -0.3, 1), 'tq': (-0.7, -0.7, 0.35)}
for n, d in vistas.items():
    d = mathutils.Vector(d).normalized()
    cam.location = c + d * r * 4
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{pref}_{n}.png'
    bpy.ops.render.render(write_still=True)
