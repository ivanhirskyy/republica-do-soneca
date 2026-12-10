# blender -b -P ver.py -- malha.obj saida.png : quatro vistas em workbench
import bpy, sys, math
import os
a = [os.path.abspath(x) if i < 2 else x for i, x in enumerate(sys.argv[sys.argv.index('--') + 1:])]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=a[0], forward_axis='NEGATIVE_Z', up_axis='Y')
ob = bpy.context.selected_objects[0]
for p in ob.data.polygons: p.use_smooth = True
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'VERTEX' if len(a) > 2 and a[2] == 'cor' else 'MATERIAL'
sc.render.resolution_x, sc.render.resolution_y = 520, 760
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.75
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
sc.world = bpy.data.worlds.new('w')
ims = []
for k, ang in enumerate([0, 45, 90, 180]):
    r = math.radians(ang)
    co.location = (6 * math.sin(r), -6 * math.cos(r), 0.8)   # blender: -Y é a frente
    co.rotation_euler = (math.radians(90), 0, r)
    sc.render.filepath = a[1].replace('.png', f'_{k}.png'); bpy.ops.render.render(write_still=True); ims.append(sc.render.filepath)
