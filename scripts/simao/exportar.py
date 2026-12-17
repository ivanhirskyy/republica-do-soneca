# blender -b rig.blend -P exportar.py -- simao_cor.jpg simao_normal.jpg out.glb : material limpo (cor + normal) e GLB com esqueleto
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
cor, nor, out = [os.path.abspath(p) for p in a[:3]]
malha = bpy.data.objects['Simao']
m = bpy.data.materials.new('pelo'); m.use_nodes = True
nt = m.node_tree; pb = nt.nodes['Principled BSDF']
ic = nt.nodes.new('ShaderNodeTexImage'); ic.image = bpy.data.images.load(cor)
inn = nt.nodes.new('ShaderNodeTexImage'); inn.image = bpy.data.images.load(nor); inn.image.colorspace_settings.name = 'Non-Color'
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(ic.outputs['Color'], pb.inputs['Base Color'])
nt.links.new(inn.outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs['Normal'], pb.inputs['Normal'])
pb.inputs['Roughness'].default_value = 0.8
pb.inputs['Metallic'].default_value = 0.0
malha.data.materials.clear(); malha.data.materials.append(m)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_skins=True, export_animations=False,
                          export_image_format='JPEG', export_jpeg_quality=90, export_yup=True, export_apply=False)
print('ok', os.path.getsize(out))
