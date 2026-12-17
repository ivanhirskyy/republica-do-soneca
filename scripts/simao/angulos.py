# blender -b -P angulos.py -- in.glb out_prefixo az:elev[:lente] ...   (o cão olha para +x; az 0 = de frente)
import bpy, sys, math, mathutils, os
a = sys.argv[sys.argv.index('--') + 1:]
ent, pref = os.path.abspath(a[0]), os.path.abspath(a[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ent)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
mn = mathutils.Vector((1e9,) * 3); mx = -mn
for o in objs:
    for v in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(v)
        mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
c = (mn + mx) / 2; r = (mx - mn).length / 2
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 600, 800
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.57, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = 2.5
l.rotation_euler = (math.radians(35), 0, math.radians(-30)); sc.collection.objects.link(l)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
for spec in a[2:]:
    p = spec.split(':'); az, el = math.radians(float(p[0])), math.radians(float(p[1]))
    cam.data.lens = float(p[2]) if len(p) > 2 else 26
    d = mathutils.Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    dist = r * 2.6 * (cam.data.lens / 26)
    cam.location = c + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{pref}_{p[0]}_{p[1]}.png'
    bpy.ops.render.render(write_still=True)
