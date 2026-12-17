# blender -b -P rig.py -- in.glb out.blend
# arma o Simão: solda as costuras (senão racha ao dobrar), tira fragmentos soltos, pesos automáticos, endireita a
# cabeça (na foto estava rodada ~27° para a direita dele) e grava essa pose como a de repouso
import bpy, bmesh, sys, os, math, mathutils, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ossos import ossos
a = sys.argv[sys.argv.index('--') + 1:]
OLHOS = {'E': (0.2375, 0.0125, 0.3297), 'D': (0.2093, -0.0421, 0.3309)}
NARIZ = (0.263, -0.045, 0.302)
RODAR_CABECA = 27.0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
malha = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
malha.name = 'Simao'
bm = bmesh.new(); bm.from_mesh(malha.data)
antes = len(bm.verts)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
# fragmentos: ilhas pequenas
bm.verts.ensure_lookup_table()
visto = set(); ilhas = []
for v in bm.verts:
    if v.index in visto: continue
    pilha = [v]; ilha = []; visto.add(v.index)
    while pilha:
        u = pilha.pop(); ilha.append(u)
        for e in u.link_edges:
            w = e.other_vert(u)
            if w.index not in visto: visto.add(w.index); pilha.append(w)
    ilhas.append(ilha)
ilhas.sort(key=len, reverse=True)
apagar = [v for il in ilhas[1:] if len(il) < 300 for v in il]
bmesh.ops.delete(bm, geom=apagar, context='VERTS')
print('vertices', antes, '->', len(bm.verts), 'ilhas', [len(i) for i in ilhas[:5]], 'apagados', len(apagar))
bm.to_mesh(malha.data); bm.free()
arm_d = bpy.data.armatures.new('esqueleto')
arm = bpy.data.objects.new('esqueleto', arm_d)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
O = ossos()
for n, (pai, c, t) in O.items():
    e = arm_d.edit_bones.new(n); e.head = c; e.tail = t; e.roll = 0
for n, (pai, c, t) in O.items():
    if pai:
        e = arm_d.edit_bones[n]; p = arm_d.edit_bones[pai]
        e.parent = p; e.use_connect = (p.tail - e.head).length < 1e-4 and n != 'cabeca'
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
malha.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
print('sem peso', sum(1 for v in malha.data.vertices if not v.groups))
# endireitar: o pescoço leva 40%, a cabeça o resto
def rodar(n, eixo, graus):
    pb = arm.pose.bones[n]; bpy.context.view_layer.update()
    M = pb.matrix.copy(); h = M.to_translation()
    R = mathutils.Matrix.Rotation(math.radians(graus), 4, mathutils.Vector(eixo))
    pb.matrix = mathutils.Matrix.Translation(h) @ R @ mathutils.Matrix.Translation(-h) @ M
    bpy.context.view_layer.update()
rodar('pescoco', (0, 0, 1), RODAR_CABECA * 0.4)
rodar('cabeca', (0, 0, 1), RODAR_CABECA * 0.6)
# rodar pela nuca atira a cara para a esquerda: volta a pô-la a meio (entre os olhos e o nariz, em y = 0)
def mid(): 
    bpy.context.view_layer.update()
    M = arm.pose.bones['cabeca'].matrix @ arm.data.bones['cabeca'].matrix_local.inverted()
    e, d, n = (M @ mathutils.Vector(OLHOS['E'])), (M @ mathutils.Vector(OLHOS['D'])), (M @ mathutils.Vector(NARIZ))
    return ((e + d) / 2 + n) / 2
for _ in range(1):
    pb = arm.pose.bones['cabeca']
    M = pb.matrix.copy(); M.translation.y -= mid().y; pb.matrix = M
print('meio da cara', tuple(round(v, 4) for v in mid()))
cab = arm.pose.bones['cabeca']
bpy.context.view_layer.update()
# pontos da cabeça (olhos, nariz) levados pela pose
Mrest = arm.data.bones['cabeca'].matrix_local
Mpose = cab.matrix
leva = lambda p: tuple(round(v, 5) for v in (Mpose @ Mrest.inverted() @ mathutils.Vector(p)))
marcos = {'olhoE': leva(OLHOS['E']), 'olhoD': leva(OLHOS['D']), 'nariz': leva(NARIZ)}
print('marcos', marcos)
# a pose passa a ser o repouso
bpy.context.view_layer.objects.active = malha
mod = [m for m in malha.modifiers if m.type == 'ARMATURE'][0]
bpy.ops.object.modifier_copy(modifier=mod.name)
bpy.ops.object.modifier_apply(modifier=malha.modifiers[0].name)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
json.dump(marcos, open(os.path.splitext(os.path.abspath(a[1]))[0] + '_marcos.json', 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[1]))
