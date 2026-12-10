# blender -b base.blend -P final.py -- ajustado.npz textura.png saida.glb [render.png]
import bpy, sys, os, numpy as np, math
from mathutils import Vector
a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
d = np.load(a[0])
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
h = next(o for o in bpy.data.objects if o.type == 'MESH')
h.name = 'Corpo'; rig.name = 'Esqueleto'
# malha nova (o objeto pode ter transformação: passar para local)
inv = np.array(h.matrix_world.inverted())
co = d['co'] @ inv[:3, :3].T + inv[:3, 3]
h.data.vertices.foreach_set('co', co.ravel().astype(np.float32)); h.data.update()
# ossos nas juntas novas
nomes = [b.name for b in rig.data.bones]
bpy.context.view_layer.objects.active = rig
for o in bpy.data.objects: o.select_set(o == rig)
bpy.ops.object.mode_set(mode='EDIT')
ri = rig.matrix_world.inverted()
for i, n in enumerate(nomes):
    eb = rig.data.edit_bones[n]; eb.use_connect = False
    eb.head = ri @ Vector(d['cab'][i]); eb.tail = ri @ Vector(d['cau'][i])
bpy.ops.object.mode_set(mode='OBJECT')
# material com a textura
mat = bpy.data.materials.new('Pele'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(a[1])
nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.62
h.data.materials.clear(); h.data.materials.append(mat)
for p in h.data.polygons: p.use_smooth = True
# tirar modificadores que não sejam a armadura
for md in list(h.modifiers):
    if md.type != 'ARMATURE': h.modifiers.remove(md)
for o in list(bpy.data.objects):
    if o not in (h, rig): bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=a[2], export_format='GLB', use_selection=False, export_skins=True, export_animations=False,
                          export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_apply=False)
print('GLB', os.path.getsize(a[2]))
if len(a) > 3:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 520, 760
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.75, 0.78, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(50), 0, math.radians(20))
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.75
    co_ = bpy.data.objects.new('c', cam); sc.collection.objects.link(co_); sc.camera = co_
    for k, ang in enumerate([0, 40, 90, 180]):
        r = math.radians(ang); co_.location = (6 * math.sin(r), -6 * math.cos(r), 0.8); co_.rotation_euler = (math.radians(90), 0, r)
        sc.render.filepath = a[3].replace('.png', f'_{k}.png'); bpy.ops.render.render(write_still=True)
    co_.data.ortho_scale = 0.45; co_.location.z = 1.38
    for k, ang in enumerate([0, 40, 90]):
        r = math.radians(ang); co_.location.x, co_.location.y = 6 * math.sin(r), -6 * math.cos(r); co_.rotation_euler = (math.radians(90), 0, r)
        sc.render.resolution_x = sc.render.resolution_y = 400
        sc.render.filepath = a[3].replace('.png', f'_c{k}.png'); bpy.ops.render.render(write_still=True)
