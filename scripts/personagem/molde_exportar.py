# Molde, passo A: exporta o corpo-molde (MakeHuman do modelo antigo, com pesos de animação e dedos), o esqueleto
# antes e depois de encaixado nas juntas novas, e o corpo gerado (alvo), tudo em metros.
# uso: blender -b dec.blend -P molde_exportar.py -- antigo.glb juntas.json altura_m saida.npz
import bpy, sys, os, json, numpy as np, bmesh
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import esqueleto

a = sys.argv[sys.argv.index('--') + 1:]
antigo_f, juntas_f = os.path.abspath(a[0]), os.path.abspath(a[1])
ALTURA = float(a[2]); saida = os.path.abspath(a[3])
J = json.load(open(juntas_f))
S = ALTURA / (J['topo'] - J['base']); base = J['base']
m = lambda p: Vector((p[0] * S, p[1] * S, (p[2] - base) * S))

# alvo em metros, soldado e com as normais acertadas
T = Matrix.Translation((0, 0, -base * S)) @ Matrix.Scale(S, 4)
alvo = {}
for nome in ('corpo', 'cabeca'):
    o = bpy.data.objects[nome]
    o.data.transform(T)
    b = bmesh.new(); b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(o.data); b.free(); o.data.update()
    o.data.calc_loop_triangles()
    alvo[nome] = (np.array([v.co[:] for v in o.data.vertices]), np.array([t.vertices[:] for t in o.data.loop_triangles]))
co_all = np.concatenate([alvo['corpo'][0], alvo['cabeca'][0]])

# molde e esqueleto antigos
antes = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=antigo_f)
novos = [o for o in bpy.data.objects if o not in antes]
arm = [o for o in novos if o.type == 'ARMATURE'][0]
tpl = [o for o in novos if o.type == 'MESH' and o.vertex_groups][0]
me = tpl.data; me.calc_loop_triangles()
mw = np.array(tpl.matrix_world)
tco = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
ttri = np.array([t.vertices[:] for t in me.loop_triangles])
uvl = me.uv_layers.active.data
ttuv = np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles])
nomes_g = {g.index: g.name.replace('mixamorig:', '') for g in tpl.vertex_groups}

aw = arm.matrix_world.copy()
arm.parent = None; arm.matrix_world = aw
bpy.context.view_layer.objects.active = arm
for x in bpy.context.scene.objects: x.select_set(x == arm)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
nomes = [b.name.replace('mixamorig:', '') for b in eb]
velho = {b.name.replace('mixamorig:', ''): (b.head.copy(), b.tail.copy()) for b in eb}
H = esqueleto.encaixar(eb, J, m, co_all, velho)
novo = {b.name.replace('mixamorig:', ''): (b.head.copy(), b.tail.copy()) for b in eb}
pai = [nomes.index(b.parent.name.replace('mixamorig:', '')) if b.parent else -1 for b in eb]
bpy.ops.object.mode_set(mode='OBJECT')

W = np.zeros((len(me.vertices), len(nomes)), np.float32)
for v in me.vertices:
    for g in v.groups:
        W[v.index, nomes.index(nomes_g[g.group])] = g.weight
np.savez(saida, tco=tco, ttri=ttri, ttuv=ttuv, W=W, nomes=np.array(nomes), pai=np.array(pai),
         vh=np.array([velho[n][0][:] for n in nomes]), vt=np.array([velho[n][1][:] for n in nomes]),
         nh=np.array([novo[n][0][:] for n in nomes]), nt=np.array([novo[n][1][:] for n in nomes]),
         aco=alvo['corpo'][0], atri=alvo['corpo'][1], cco=alvo['cabeca'][0], ctri=alvo['cabeca'][1], S=S, base=base)
print('molde', tco.shape, ttri.shape, 'alvo', alvo['corpo'][0].shape, 'ossos', len(nomes), 'sem peso', int((W.sum(1) == 0).sum()))
