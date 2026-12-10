# junta a cabeça dos grandes planos ao corpo: corta o corpo acima do pescoço, a cabeça abaixo,
# com uma sobreposição em que o pescoço da cabeça entra no do corpo. Grava .blend + .glb
# uso: blender -b -P juntar.py -- corpo.glb cabeca.glb alinhamento.json zcorte_corpo zcorte_cabeca saida
import bpy, bmesh, sys, os, json, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
corpo_f, cab_f, al_f = map(os.path.abspath, a[:3])
zc, zh = float(a[3]), float(a[4])
INCL = float(a[6]) if len(a) > 6 else 0.0   # corte inclinado: mais baixo à frente (-Y)
corte = lambda c: INCL * c.y
saida = os.path.abspath(a[5])
bpy.ops.wm.read_factory_settings(use_empty=True)


def importar(f, nome):
    antes = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    novos = [o for o in bpy.context.scene.objects if o not in antes and o.type == 'MESH']
    o = novos[0]
    o.name = nome
    # aplicar transformações (vértices em coordenadas do mundo)
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.scene.objects: x.select_set(x == o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


corpo = importar(corpo_f, 'corpo')
cab = importar(cab_f, 'cabeca')
M = mathutils.Matrix(json.load(open(al_f))['M'])
cab.data.transform(M)


def cortar(o, manter):
    bm = bmesh.new(); bm.from_mesh(o.data)
    fora = [v for v in bm.verts if not manter(v.co)]
    bmesh.ops.delete(bm, geom=fora, context='VERTS')
    bm.to_mesh(o.data); bm.free()


# o pescoço da cabeça cola-se à superfície do pescoço do corpo junto ao corte (sem degrau)
from mathutils.bvhtree import BVHTree
bmc = bmesh.new(); bmc.from_mesh(corpo.data)
arv = BVHTree.FromBMesh(bmc)
FAIXA = 0.02
for v in cab.data.vertices:
    if v.co.z < zh + corte(v.co) + FAIXA:
        w = min(1.0, max(0.0, (zh + corte(v.co) + FAIXA - v.co.z) / FAIXA))
        w = w * w * (3 - 2 * w)
        p, n, i, dd = arv.find_nearest(v.co)
        if p is not None and dd < 0.03:
            v.co = v.co.lerp(p + n * 0.0004, w)
bmc.free()
cortar(corpo, lambda c: c.z < zc + corte(c))
cortar(cab, lambda c: c.z > zh + corte(c))
# a cabeça perde os bocados soltos (ombros cortados podem deixar ilhas)
for o in (corpo, cab):
    print(o.name, len(o.data.vertices), 'vértices')
bpy.ops.wm.save_as_mainfile(filepath=saida + '.blend')
for x in bpy.context.scene.objects: x.select_set(x.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=saida + '.glb', use_selection=True, export_format='GLB')
