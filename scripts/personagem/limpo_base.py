# Modelo limpo, passo 1: o humano base do MakeHuman (MPFB) inteiro, cabeça incluída, com o rig Mixamo e os pesos dele.
# O Mixamo não tem cara: do rig completo do MakeHuman ("default") guardam-se os pesos do maxilar, dos olhos e das
# pálpebras em grupos "x:...", para o passo do rig. Ficam o corpo, os olhos e os dentes (o resto das ajudas sai) e as
# posições das juntas da cara (olhos, pálpebras, boca, maxilar) como marcos.
# uso: blender -b -P limpo_base.py -- macros.json base.blend
#   macros.json: {"gender": 1, "age": 0.5, "muscle": 0.5, "weight": 0.5, "height": 0.5, "proportions": 0.5,
#                 "race": {"asian": 1, "african": 0, "caucasian": 0}}
import bpy, sys, os, json, importlib, bmesh
import numpy as np

a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
cfg = json.load(open(a[0])); saida = a[1]
importlib.import_module('bl_ext.blender_org.mpfb')
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

bpy.ops.wm.read_factory_settings(use_empty=True)
macro = TargetService.get_default_macro_info_dict()
macro.update({k: v for k, v in cfg.items() if k != 'race'})
macro['race'].update(cfg.get('race', {}))
h = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
# as formas (macros) passam a ser a malha
bpy.context.view_layer.objects.active = h
for x in bpy.context.scene.objects: x.select_set(x == h)
for md in list(h.modifiers): h.modifiers.remove(md)
ev = h.evaluated_get(bpy.context.evaluated_depsgraph_get())
mix = [v.co.copy() for v in ev.data.vertices]
h.shape_key_clear()
for v, c in zip(h.data.vertices, mix): v.co = c

def grupo(nome):
    g = h.vertex_groups.get(nome)
    if g is None: return np.zeros(len(h.data.vertices))
    w = np.zeros(len(h.data.vertices))
    for v in h.data.vertices:
        for e in v.groups:
            if e.group == g.index: w[v.index] = e.weight
    return w

# ---------- cara: pesos do rig completo ----------
rig_d = HumanService.add_builtin_rig(h, 'default', import_weights=True)
ossos_d = {b.name for b in rig_d.data.bones}
# o maxilar leva os descendentes (o lábio de baixo e o queixo são ossos filhos do jaw: oris, special04)
desc = lambda n: [n] + [c.name for c in rig_d.data.bones[n].children_recursive]
CARA = {'x:jaw': desc('jaw'), 'x:eye.L': ['eye.L'], 'x:eye.R': ['eye.R'],
        'x:lid_up.L': ['orbicularis03.L'], 'x:lid_up.R': ['orbicularis03.R'],
        'x:lid_lo.L': ['orbicularis04.L'], 'x:lid_lo.R': ['orbicularis04.R'],
        # o peso total da cabeça (para saber quanto destes vem tirar ao Head do Mixamo)
        'x:cabeca': [n for n in ossos_d if n.startswith(('head', 'jaw', 'eye', 'orbicularis', 'oculi', 'oris', 'levator', 'risorius', 'temporalis', 'special', 'tongue'))]}
pesos_cara = {k: sum(grupo(n) for n in v) for k, v in CARA.items()}
for k, w in pesos_cara.items(): print(k, 'vértices', int((w > 0.01).sum()), 'soma', round(float(w.sum()), 1))
# marcos da cara: centro das juntas (cubos de 8 vértices)
co = np.array([v.co[:] for v in h.data.vertices])
JUNTAS = ['joint-l-eye', 'joint-r-eye', 'joint-l-eye-target', 'joint-r-eye-target', 'joint-l-upperlid', 'joint-r-upperlid', 'joint-l-lowerlid', 'joint-r-lowerlid',
          'joint-mouth', 'joint-jaw', 'joint-head', 'joint-head-2', 'joint-neck']
marcos = {j: co[grupo(j) > 0.5].mean(0).tolist() for j in JUNTAS}
marcos['queixo'] = co[991].tolist()   # a ponta do maxilar no rig completo
for n in ossos_d:
    g = h.vertex_groups.get(n)
    if g: h.vertex_groups.remove(g)
bpy.data.objects.remove(rig_d, do_unlink=True)
for md in list(h.modifiers): h.modifiers.remove(md)
h.parent = None

# ---------- rig Mixamo ----------
rig = HumanService.add_builtin_rig(h, 'mixamo', import_weights=True)
for k, w in pesos_cara.items():
    g = h.vertex_groups.new(name=k)
    for i in np.nonzero(w > 1e-3)[0]: g.add([int(i)], float(w[i]), 'REPLACE')

# ---------- peças: corpo, olhos, dentes (o resto das ajudas sai) ----------
# zonas da pele que o ajuste trata à parte (orelhas, lábios, couro cabeludo, unhas)
for n in ('ears', 'lips', 'scalp', 'fingernails', 'toenails'):
    w = grupo(n); g = h.vertex_groups.new(name='g:' + n)
    g.add([int(i) for i in np.nonzero(w > 0.5)[0]], 1.0, 'REPLACE')
PECAS = {'p:corpo': 'body', 'p:olho.L': 'helper-l-eye', 'p:olho.R': 'helper-r-eye', 'p:dentes_cima': 'helper-upper-teeth', 'p:dentes_baixo': 'helper-lower-teeth'}
manter = np.zeros(len(h.data.vertices), bool)
for k, n in PECAS.items():
    w = grupo(n) > 0.5; manter |= w
    g = h.vertex_groups.new(name=k)
    g.add([int(i) for i in np.nonzero(w)[0]], 1.0, 'REPLACE')
b = bmesh.new(); b.from_mesh(h.data); b.verts.ensure_lookup_table()
bmesh.ops.delete(b, geom=[v for v in b.verts if not manter[v.index]], context='VERTS')
b.to_mesh(h.data); b.free(); h.data.update()
# só ficam os grupos dos ossos, os da cara e as peças
for g in list(h.vertex_groups):
    if not (g.name.startswith(('mixamorig:', 'x:', 'p:', 'g:'))): h.vertex_groups.remove(g)
h.name = 'Humano'; rig.name = 'Humano.rig'
h['marcos'] = json.dumps(marcos)
print('humano', len(h.data.vertices), 'vértices', len(h.data.polygons), 'faces; ossos', len(rig.data.bones))
print('marcos', {k: [round(x, 3) for x in v] for k, v in marcos.items()})
bpy.ops.wm.save_as_mainfile(filepath=saida)
