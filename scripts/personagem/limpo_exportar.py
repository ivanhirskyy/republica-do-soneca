# Modelo limpo, passo 2: junta o humano base (limpo_base.py) à malha alvo, encaixa o esqueleto Mixamo nas juntas do
# alvo (esqueleto.py) e grava tudo em metros para o ajuste (limpo_ajustar.py).
# uso: blender -b alvo.blend -P limpo_exportar.py -- base.blend juntas.json altura_m saida.npz
#   alvo.blend: objetos 'corpo' e 'cabeca' (unidades da malha gerada, z para cima, frente = -Y)
import bpy, sys, os, json, numpy as np, bmesh
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import esqueleto

a = sys.argv[sys.argv.index('--') + 1:]
base_f, juntas_f = os.path.abspath(a[0]), os.path.abspath(a[1])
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

# humano base
with bpy.data.libraries.load(base_f) as (de, para):
    para.objects = [n for n in de.objects if n in ('Humano', 'Humano.rig')]
for o in para.objects: bpy.context.scene.collection.objects.link(o)
hum = bpy.data.objects['Humano']; arm = bpy.data.objects['Humano.rig']
me = hum.data; me.calc_loop_triangles()
mw = np.array(hum.matrix_world)
tco = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
ttri = np.array([t.vertices[:] for t in me.loop_triangles])
uvl = me.uv_layers.active.data
ttuv = np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles])
gn = {g.index: g.name for g in hum.vertex_groups}
marcos = json.loads(hum['marcos'])

aw = arm.matrix_world.copy(); arm.parent = None; arm.matrix_world = aw
bpy.context.view_layer.objects.active = arm
for x in bpy.context.scene.objects: x.select_set(x == arm)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
nomes = [b.name.replace('mixamorig:', '') for b in eb]
velho = {b.name.replace('mixamorig:', ''): (b.head.copy(), b.tail.copy()) for b in eb}
esqueleto.encaixar(eb, J, m, co_all, velho)
# dedos: as mãos do alvo são blocos e as juntas dos dedos que o encaixe lhes tira não querem dizer nada (punham os nós
# num leque de frente). A mão do MakeHuman vai inteira, rígida, com o osso da mão: a rotação mínima que leva a
# direção velha da mão à nova, e os dedos na posição que tinham em relação ao pulso.
def rot_min(a_, b_):
    a_ = a_.normalized(); b_ = b_.normalized(); return a_.rotation_difference(b_).to_matrix()
for l in ('Left', 'Right'):
    hb = eb['mixamorig:' + l + 'Hand']; h0, t0 = velho[l + 'Hand']
    R = rot_min(t0 - h0, hb.tail - hb.head)
    for b in eb:
        n = b.name.replace('mixamorig:', '')
        if n.startswith(l + 'Hand') and n != l + 'Hand':
            vh, vt = velho[n]
            b.head = hb.head + R @ (vh - h0); b.tail = hb.head + R @ (vt - h0)
novo = {b.name.replace('mixamorig:', ''): (b.head.copy(), b.tail.copy()) for b in eb}
pai = [nomes.index(b.parent.name.replace('mixamorig:', '')) if b.parent else -1 for b in eb]
bpy.ops.object.mode_set(mode='OBJECT')

# pesos dos ossos, pesos da cara (x:), peças (p:) e zonas (g:)
outros = sorted({n for n in gn.values() if not n.startswith('mixamorig:')})
W = np.zeros((len(me.vertices), len(nomes)), np.float32)
X = np.zeros((len(me.vertices), len(outros)), np.float32)
for v in me.vertices:
    for g in v.groups:
        n = gn[g.group]
        if n.startswith('mixamorig:'): W[v.index, nomes.index(n[10:])] = g.weight
        else: X[v.index, outros.index(n)] = g.weight
np.savez(saida, tco=tco, ttri=ttri, ttuv=ttuv, W=W, nomes=np.array(nomes), pai=np.array(pai), X=X, xnomes=np.array(outros),
         vh=np.array([velho[n][0][:] for n in nomes]), vt=np.array([velho[n][1][:] for n in nomes]),
         nh=np.array([novo[n][0][:] for n in nomes]), nt=np.array([novo[n][1][:] for n in nomes]),
         aco=alvo['corpo'][0], atri=alvo['corpo'][1], cco=alvo['cabeca'][0], ctri=alvo['cabeca'][1], S=S, base=base,
         marcos=json.dumps(marcos))
print('humano', tco.shape, ttri.shape, 'alvo', alvo['corpo'][0].shape, alvo['cabeca'][0].shape, 'ossos', len(nomes), 'outros', outros)
