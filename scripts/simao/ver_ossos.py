# blender -b -P ver_ossos.py -- in.glb out_prefixo : malha meio transparente + juntas
import bpy, sys, os, math, mathutils
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ossos import ossos
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
o = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
m = bpy.data.materials.new('vidro'); m.use_nodes = True
pb = m.node_tree.nodes['Principled BSDF']; pb.inputs['Base Color'].default_value = (0.8, 0.6, 0.4, 1); pb.inputs['Alpha'].default_value = 0.25
m.surface_render_method = 'BLENDED'
o.data.materials.clear(); o.data.materials.append(m)
vermelho = bpy.data.materials.new('v'); vermelho.use_nodes = True
vermelho.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.9, 0.05, 0.05, 1)
vermelho.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0.9, 0.05, 0.05, 1)
vermelho.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.0
for n, (pai, c, t) in ossos().items():
    c, t = mathutils.Vector(c), mathutils.Vector(t)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.006, location=c); bpy.context.object.data.materials.append(vermelho)
    d = t - c
    bpy.ops.mesh.primitive_cylinder_add(radius=0.0025, depth=d.length, location=(c + t) / 2)
    cy = bpy.context.object; cy.rotation_mode = 'QUATERNION'; cy.rotation_quaternion = d.to_track_quat('Z', 'Y'); cy.data.materials.append(vermelho)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 900, 700
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.9, 0.9, 1)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
c = mathutils.Vector((0, 0, 0.19))
for nome, d, esc in (('lado', (0, 1, 0), 0.62), ('cima', (0, 0, 1), 0.62), ('frente', (1, 0, 0), 0.45), ('cabeca', (0.3, 1, 0.3), 0.22)):
    d = mathutils.Vector(d).normalized(); cam.data.ortho_scale = esc
    cc = c if nome != 'cabeca' else mathutils.Vector((0.19, 0, 0.31))
    cam.location = cc + d * 2
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{os.path.abspath(a[1])}_{nome}.png'
    bpy.ops.render.render(write_still=True)
