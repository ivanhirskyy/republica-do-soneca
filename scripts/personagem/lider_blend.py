# cria lid.blend com os objetos corpo e cabeca (a cabeça decimada, lisa e com UV, para a textura cozida)
# uso: blender -b -P lider_blend.py  (na pasta do lid_*.npz)
import bpy, bmesh, numpy as np, sys
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for nome in ('corpo', 'cabeca'):
    d = np.load(f'lid_{nome}.npz')
    me = bpy.data.meshes.new(nome); me.from_pydata(d['co'].tolist(), [], d['tri'].tolist()); me.update()
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o)
    b = bmesh.new(); b.from_mesh(me)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
    print(nome, 'bordas abertas', sum(1 for e in b.edges if e.is_boundary), 'vértices', len(b.verts))
    b.free()
cab = bpy.data.objects['cabeca']
bpy.context.view_layer.objects.active = cab
for x in bpy.context.scene.objects: x.select_set(x == cab)
# cabeça mais leve (52 mil triângulos -> ~16 mil) e lisa
md = cab.modifiers.new('dec', 'DECIMATE'); md.ratio = 0.3
bpy.ops.object.modifier_apply(modifier='dec')
for p in cab.data.polygons: p.use_smooth = True
print('cabeça decimada', len(cab.data.polygons))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
me = cab.data; me.calc_loop_triangles(); uvl = me.uv_layers.active.data
tuv = np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles], np.float32)
tri = np.array([t.vertices[:] for t in me.loop_triangles])
d = dict(np.load('lid_cabeca.npz')); d['tri'] = tri; d['tuv'] = tuv; d['co'] = np.array([v.co[:] for v in me.vertices])
np.savez('lid_cabeca.npz', **d)
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath('//') + 'lid.blend' if bpy.data.filepath else __import__('os').path.abspath('lid.blend'))
print('ok')
