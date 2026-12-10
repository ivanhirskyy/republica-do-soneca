# blender -b humano.blend -P posar.py -- juntas3d.json saida.npz [saida.blend]
# pÃµe o rig na pose da folha, aplica-a como pose de descanso e exporta a malha
import bpy, sys, json, os, numpy as np
from mathutils import Vector, Matrix
a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
J = {k: Vector(v) for k, v in json.load(open(a[0])).items()}
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
h = next(o for o in bpy.data.objects if o.type == 'MESH')
P = 'mixamorig:'
def cabeca(n): return rig.matrix_world @ rig.pose.bones[P + n].head
print('ANTES', {n: [round(c, 3) for c in cabeca(n)] for n in ['LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'Head']})
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='POSE')
def alinhar(osso, de, para, filho=None):
    pb = rig.pose.bones[P + osso]
    bpy.context.view_layer.update()
    hd = rig.matrix_world @ pb.head
    tl = rig.matrix_world @ (rig.pose.bones[P + filho].head if filho else pb.tail)
    q = (tl - hd).rotation_difference(J[para] - J[de])
    M = Matrix.Translation(hd) @ q.to_matrix().to_4x4() @ Matrix.Translation(-hd)
    pb.matrix = rig.matrix_world.inverted() @ M @ rig.matrix_world @ pb.matrix
    bpy.context.view_layer.update()
for lado, L in (('Left', 'E'), ('Right', 'D')):
    alinhar(lado + 'Arm', 'ombro' + L, 'cotovelo' + L, lado + 'ForeArm')
    alinhar(lado + 'ForeArm', 'cotovelo' + L, 'pulso' + L, lado + 'Hand')
    alinhar(lado + 'UpLeg', 'anca' + L, 'joelho' + L, lado + 'Leg')
    alinhar(lado + 'Leg', 'joelho' + L, 'tornozelo' + L, lado + 'Foot')
print('DEPOIS', {n: [round(c, 3) for c in cabeca(n)] for n in ['LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot']})
bpy.ops.object.mode_set(mode='OBJECT')
# fixar: alvos -> malha, tirar ajudantes, pose atual -> pose de descanso
bpy.context.view_layer.objects.active = h
for o in bpy.data.objects: o.select_set(o == h)
if h.data.shape_keys: bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
for md in list(h.modifiers):
    if md.type == 'MASK': bpy.ops.object.modifier_apply(modifier=md.name)
arm = next(md for md in h.modifiers if md.type == 'ARMATURE')
nome = arm.name
bpy.ops.object.modifier_copy(modifier=nome)
bpy.ops.object.modifier_apply(modifier=nome)
for md in h.modifiers:
    if md.type == 'ARMATURE': md.name = 'Armature'
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
# apagar grupos de vértices que não são ossos (ajudantes, body, etc.)
ossos = {b.name for b in rig.data.bones}
for g in list(h.vertex_groups):
    if g.name not in ossos: h.vertex_groups.remove(g)
# exportar
me = h.data
me.calc_loop_triangles()
co = np.array([v.co[:] for v in me.vertices]) @ np.array(h.matrix_world)[:3, :3].T + np.array(h.matrix_world)[:3, 3]
tri = np.array([t.vertices[:] for t in me.loop_triangles])
uvl = me.uv_layers.active.data
tuv = np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles])
gi = {g.index: g.name for g in h.vertex_groups}
nomes = [b.name for b in rig.data.bones]
W = np.zeros((len(me.vertices), len(nomes)), np.float32)
for v in me.vertices:
    for g in v.groups:
        W[v.index, nomes.index(gi[g.group])] = g.weight
cab = np.array([rig.matrix_world @ b.head_local for b in rig.data.bones]); cau = np.array([rig.matrix_world @ b.tail_local for b in rig.data.bones])
pai = np.array([nomes.index(b.parent.name) if b.parent else -1 for b in rig.data.bones])
np.savez(a[1], co=co, tri=tri, tuv=tuv, W=W, nomes=np.array(nomes), cab=cab, cau=cau, pai=pai)
print('EXPORT', co.shape, tri.shape, W.shape, 'sem peso', int((W.sum(1) == 0).sum()))
if len(a) > 2: bpy.ops.wm.save_as_mainfile(filepath=a[2])
