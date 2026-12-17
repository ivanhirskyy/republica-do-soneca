# blender -b -P cara.py -- in.glb out_prefixo [x,y,z ...] : grandes planos da cabeça com marcas
import bpy, sys, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
mk = bpy.data.materials.new('m'); mk.use_nodes = True
bs = mk.node_tree.nodes['Principled BSDF']; bs.inputs['Emission Color'].default_value = (0, 1, 0, 1); bs.inputs['Emission Strength'].default_value = 3
for s in a[2:]:
    p = [float(v) for v in s.split(',')]
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.003, location=p); bpy.context.object.data.materials.append(mk)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x = sc.render.resolution_y = 600
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.2
c = mathutils.Vector((0.2, 0, 0.31))
for nome, d in (('frente', (1, 0, 0)), ('cima', (0, 0, 1)), ('esq', (0, 1, 0)), ('dir', (0, -1, 0))):
    d = mathutils.Vector(d)
    cam.location = c + d * 1
    up = 'Y'
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{os.path.abspath(a[1])}_{nome}.png'
    bpy.ops.render.render(write_still=True)
