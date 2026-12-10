# blender -b -P testepose.py -- pers.glb out.png : importa o GLB e dobra as articulações
import bpy, sys, os, math
a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
P = 'mixamorig:'
def rodar(n, x=0, y=0, z=0):
    pb = rig.pose.bones[P + n]; pb.rotation_mode = 'XYZ'; pb.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
rodar('LeftArm', 0, 0, -70); rodar('LeftForeArm', 0, 0, -80)
rodar('RightArm', 60, 0, 0); rodar('RightForeArm', 0, 0, 90)
rodar('LeftUpLeg', -70, 0, 0); rodar('LeftLeg', 90, 0, 0)
rodar('Head', 0, 35, 0); rodar('Spine1', 0, 0, 12)
for f in ('Index', 'Middle', 'Ring', 'Pinky'):
    for k in (1, 2, 3): rodar(f'RightHand{f}{k}', 70, 0, 0)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 600, 760
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.75, 0.78, 1)
sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(50), 0, math.radians(20))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.9
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
for k, ang in enumerate([20, 100]):
    r = math.radians(ang); co.location = (6 * math.sin(r), -6 * math.cos(r), 0.85); co.rotation_euler = (math.radians(90), 0, r)
    sc.render.filepath = a[1].replace('.png', f'_{k}.png'); bpy.ops.render.render(write_still=True)
