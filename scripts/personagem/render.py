# renders de um GLB: corpo de 5 ângulos + grandes planos da cabeça. uso: blender -b -P render.py -- in.glb out_prefixo
import bpy, sys, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
import os
ent, pref = os.path.abspath(a[0]), os.path.abspath(a[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ent)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
RODAR = 180 if '--rodar' in a else 0
# caixa
mn = mathutils.Vector((1e9,) * 3); mx = -mn
for o in objs:
    for v in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(v)
        mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
c = (mn + mx) / 2; h = mx.z - mn.z
print('caixa', tuple(round(x, 3) for x in mn), tuple(round(x, 3) for x in mx))
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 600, 900
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.57, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
for ang, en in ((-40, 3.0), (130, 1.5)):
    l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = en
    l.rotation_euler = (math.radians(50), 0, math.radians(ang)); sc.collection.objects.link(l)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 85


def foto(nome, az, alvo, dist, rx=600, ry=900, el=0.0):
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    r = math.radians(az + RODAR)
    # frente do modelo = -Y
    cam.location = alvo + mathutils.Vector((math.sin(r) * dist, -math.cos(r) * dist, el))
    d = alvo - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = pref + '_' + nome + '.png'
    bpy.ops.render.render(write_still=True)


for nome, az in (('f', 0), ('q', 35), ('l', 90), ('t', 180), ('r', -90)):
    foto(nome, az, c, h * 3.6)
cab = mathutils.Vector((c.x, c.y, mx.z - h * 0.075))
for nome, az in (('cf', 0), ('cq', 35), ('cl', 90)):
    foto(nome, az, cab, h * 0.75, 600, 600, h * 0.05)
