# Grande plano de frente (ortográfico) de uma malha guardada em npz, para os marcos da cara (mediapipe).
# O npz tem co (referencial do pipeline: z para cima, frente = -Y), tri e, opcional, cor (0–1 por vértice).
# O npz pode trazer tuv (UV por canto de triângulo) e tex (caminho da textura): então o render é com a textura.
# uso: blender -b -P limpo_render.py -- malha.npz cx cz lado_m saida.png [graus]   (grava também saida.json com a
#      câmara: píxel x = cx + k*x, píxel y = cy - k*z; graus roda a malha à volta do eixo vertical, para ver de lado)
import bpy, sys, os, json, numpy as np

a = sys.argv[sys.argv.index('--') + 1:]
d = np.load(os.path.abspath(a[0])); cx, cz, lado = float(a[1]), float(a[2]), float(a[3]); saida = os.path.abspath(a[4])
N = 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('m'); me.from_pydata(d['co'].tolist(), [], d['tri'].tolist()); me.update()
for p in me.polygons: p.use_smooth = True
o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
if len(a) > 5: o.rotation_euler = (0, 0, np.radians(float(a[5])))
if 'tex' in d.files:
    uvl = me.uv_layers.new(name='uv')
    uvl.data.foreach_set('uv', d['tuv'].reshape(-1, 2).astype(np.float32).ravel())   # from_pydata: cantos pela ordem dos triângulos
    for t in [d['tex']] + ([d['tex2']] if 'tex2' in d.files else []):   # tex2: o 2.º material (mat = 1 por triângulo)
        mat = bpy.data.materials.new('t'); mat.use_nodes = True
        tx = mat.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(str(t))
        mat.node_tree.links.new(tx.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        me.materials.append(mat)
    if 'mat' in d.files: me.polygons.foreach_set('material_index', d['mat'].astype(np.int32))
    sh.color_type = 'TEXTURE'
elif 'cor' in d.files:
    at = me.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT')
    c = np.c_[d['cor'], np.ones(len(d['cor']))].astype(np.float32)
    at.data.foreach_set('color', c.ravel())
    sh.color_type = 'VERTEX'
else:
    sh.color_type = 'SINGLE'; sh.single_color = (0.8, 0.66, 0.56)
    sh.show_cavity = True
sc.render.resolution_x = sc.render.resolution_y = N
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.5, 0.5, 0.5)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = lado
cam.location = (cx, -3.0, cz); cam.rotation_euler = (np.pi / 2, 0, 0)
sc.camera = cam
sc.render.filepath = saida
bpy.ops.render.render(write_still=True)
k = N / lado
json.dump({'k': k, 'cx': N / 2 - k * cx, 'cy': N / 2 + k * cz}, open(saida.replace('.png', '.json'), 'w'))
print('render', saida)
