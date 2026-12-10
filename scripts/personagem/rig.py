# esqueleto Mixamo (o do modelo antigo, os mesmos 52 ossos) encaixado nas juntas da malha nova, pesos automáticos,
# texturas pintadas, exporta o GLB final em metros (pés em z=0, frente = -Y).
# uso: blender -b dec.blend -P rig.py -- antigo.glb juntas.json tex_prefixo altura_m saida.glb
import bpy, sys, os, json, math, numpy as np, mathutils
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index('--') + 1:]
antigo_f, juntas_f, tex_pref = os.path.abspath(a[0]), os.path.abspath(a[1]), os.path.abspath(a[2])
ALTURA = float(a[3]); saida = os.path.abspath(a[4])
J = json.load(open(juntas_f))
S = ALTURA / (J['topo'] - J['base'])
base = J['base']
def m(p): return Vector(((p[0]) * S, (p[1]) * S, (p[2] - base) * S))

# ---------- malhas novas em metros ----------
malhas = [bpy.data.objects['corpo'], bpy.data.objects['cabeca']]
T = Matrix.Translation((0, 0, -base * S)) @ Matrix.Scale(S, 4)
for o in malhas:
    o.data.transform(T)
    o.data.update()
    # a importação parte os vértices nas costuras dos UV: soldam-se (os UV ficam por canto)
    import bmesh as _bm
    b = _bm.new(); b.from_mesh(o.data)
    n0 = len(b.verts); _bm.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
    print('soldados', o.name, n0, '->', len(b.verts))
    # o gerador deixa triângulos com a normal para dentro; no site são cortados e vê-se o interior
    nrm0 = [f.normal.copy() for f in b.faces]
    _bm.ops.recalc_face_normals(b, faces=b.faces)
    print('normais viradas', o.name, sum(1 for f, n in zip(b.faces, nrm0) if f.normal.dot(n) < 0), 'de', len(b.faces))
    b.to_mesh(o.data); b.free(); o.data.update()
co_all = np.concatenate([np.array([v.co[:] for v in o.data.vertices]) for o in malhas])

# ---------- esqueleto antigo ----------
antes = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=antigo_f)
novos = [o for o in bpy.data.objects if o not in antes]
arm = [o for o in novos if o.type == 'ARMATURE'][0]
for o in novos:
    if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
# aplicar a transformação do objeto da armadura (o glTF traz rotações no pai)
mw = arm.matrix_world.copy()
arm.parent = None
arm.matrix_world = mw
bpy.context.view_layer.objects.active = arm
for x in bpy.context.scene.objects: x.select_set(x == arm)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in [x for x in bpy.data.objects if x.type == 'EMPTY']:
    bpy.data.objects.remove(o, do_unlink=True)

bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
nome = lambda n: 'mixamorig:' + n
velho = {b.name.replace('mixamorig:', ''): (b.head.copy(), b.tail.copy()) for b in eb}
print('ossos', len(velho))

# ---------- posições novas ----------
H = {}
for l in ('Left', 'Right'):
    for k in ('Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'):
        H[l + k] = m(J[l + k])
    # bola do pé (ToeBase): entre o tornozelo e a ponta, perto do chão, na frente do pé
    pe = co_all[(np.abs(co_all[:, 0] - H[l + 'Foot'].x) < 0.05) & (co_all[:, 2] < 0.06)]
    frente_y = pe[:, 1].min()
    H[l + 'ToeBase'] = Vector((H[l + 'Foot'].x + 0.15 * (m(J[l + 'Ponta']).x - H[l + 'Foot'].x), H[l + 'Foot'].y + 0.62 * (frente_y - H[l + 'Foot'].y), 0.025))
    H[l + '_ponta'] = Vector((m(J[l + 'Ponta']).x, frente_y + 0.01, 0.02))
    # a junta da anca fica dentro da coxa, um pouco abaixo do marco do mediapipe
    H[l + 'UpLeg'] = H[l + 'UpLeg'] + Vector((0, 0, -0.02))

# tronco: transformação afim velho -> novo pelas âncoras (ancas, ombros, joelhos), aplicada aos ossos do tronco
ancoras = ['LeftUpLeg', 'RightUpLeg', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg']
A = np.array([list(velho[n][0]) + [1] for n in ancoras]); B = np.array([list(H[n]) for n in ancoras])
Af, *_ = np.linalg.lstsq(A, B, rcond=None)
afim = lambda v: Vector((np.array(list(v) + [1]) @ Af))
for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder'):
    H[n] = afim(velho[n][0])
# pescoço e cabeça: da malha (a cabeça é a da malha nova, não a do esqueleto velho)
topo = co_all[:, 2].max()
orelhas = [m(p) for p in J['orelhas']]
cab_z = (orelhas[0].z + orelhas[1].z) / 2
pesc = co_all[np.abs(co_all[:, 2] - (cab_z - 0.09)) < 0.01]
H['Neck'] = Vector((0, pesc[:, 1].min() * 0.35 + pesc[:, 1].max() * 0.65, cab_z - 0.13))
H['Head'] = Vector((0, H['Neck'].y - 0.005, cab_z - 0.045))
H['_topo'] = Vector((0, H['Head'].y, topo))
# Spine2 a meio caminho entre Spine1 e o pescoço, para o peito não ficar torto
H['Spine2'] = H['Spine1'].lerp(H['Neck'], 0.45)

# mãos e dedos: semelhança velho -> novo pelo referencial da mão
def ref(o, d, s):
    x = (d - o).normalized(); z = x.cross(s).normalized(); y = z.cross(x)
    return Matrix((x, y, z)).transposed()
for l in ('Left', 'Right'):
    o_v = velho[l + 'Hand'][0]
    Rv = ref(o_v, velho[l + 'HandMiddle1'][0], velho[l + 'HandIndex1'][0] - velho[l + 'HandPinky1'][0])
    o_n = H[l + 'Hand']
    nos = (m(J[l + 'Indicador']) + m(J[l + 'Mindinho'])) / 2
    Rn = ref(o_n, nos, m(J[l + 'Indicador']) - m(J[l + 'Mindinho']))
    esc = (H[l + 'Hand'] - H[l + 'ForeArm']).length / (velho[l + 'Hand'][0] - velho[l + 'ForeArm'][0]).length
    R = Rn @ Rv.transposed()
    for n in velho:
        if n.startswith(l + 'Hand') and n != l + 'Hand':
            H[n] = o_n + R @ ((velho[n][0] - o_v) * esc)
            H[n + '_cauda'] = o_n + R @ ((velho[n][1] - o_v) * esc)
    H[l + 'Hand_cauda'] = o_n + R @ ((velho[l + 'Hand'][1] - o_v) * esc)

filhos = {}
for b in eb:
    if b.parent: filhos.setdefault(b.parent.name.replace('mixamorig:', ''), []).append(b.name.replace('mixamorig:', ''))
for b in eb:
    n = b.name.replace('mixamorig:', '')
    b.use_connect = False
for b in eb:
    n = b.name.replace('mixamorig:', '')
    if n not in H: print('sem posição', n); continue
    b.head = H[n]
for b in eb:
    n = b.name.replace('mixamorig:', '')
    if n + '_cauda' in H: b.tail = H[n + '_cauda']
    elif n == 'Head': b.tail = H['_topo']
    elif n.endswith('ToeBase'): b.tail = H[n.replace('ToeBase', '') + '_ponta']
    elif n == 'Hips': b.tail = H['Spine']
    elif n in ('LeftShoulder', 'RightShoulder'): b.tail = H[n.replace('Shoulder', 'Arm')]
    elif n == 'Spine2': b.tail = H['Neck']
    else:
        f = [c for c in filhos.get(n, []) if c in H]
        if f: b.tail = H[f[0]]
    if (b.tail - b.head).length < 1e-3: b.tail = b.head + Vector((0, 0, 0.02))
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- pesos ----------
for o in malhas:
    o.data.materials.clear()
corpo, cab = malhas
bpy.ops.object.select_all(action='DESELECT')
corpo.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg = corpo.vertex_groups
print('grupos no corpo', len(vg), 'vértices sem peso', sum(1 for v in corpo.data.vertices if not v.groups))
# vértices que o calor não alcançou (bocados soltos): copiam os pesos do vértice com peso mais próximo
from mathutils.kdtree import KDTree
com = [v for v in corpo.data.vertices if v.groups]
kd = KDTree(len(com))
for i, v in enumerate(com): kd.insert(v.co, i)
kd.balance()
sem = [v for v in corpo.data.vertices if not v.groups]
for v in sem:
    _, i, _ = kd.find(v.co)
    for g in com[i].groups:
        vg[g.group].add([v.index], g.weight, 'REPLACE')
print('corrigidos', len(sem))
# separação braço / tronco: em cada altura abaixo da axila procura-se a folga entre o tronco e o braço (em x, de frente);
# onde não há folga (braço encostado) interpola-se. Fora da linha só pesos do braço; dentro, nenhum peso do braço.
gi = {g.name.replace('mixamorig:', ''): g.index for g in vg}
me = corpo.data
co_ = np.array([v.co[:] for v in me.vertices])
LIM = {}
for l, sg in (('Left', 1.0), ('Right', -1.0)):
    axila = H[l + 'Arm'].z - 0.05
    dedos = [H[n] for n in H if n.startswith(l + 'Hand') and n != l + 'Hand']
    fundo = min(p.z for p in dedos) - 0.03 if dedos else H[l + 'Hand'].z - 0.12
    zs = np.arange(fundo, axila, 0.01)
    # eixo do braço (x a cada altura) pelas juntas
    cad = [H[l + 'Arm'], H[l + 'ForeArm'], H[l + 'Hand']] + ([min(dedos, key=lambda p: p.z)] if dedos else [])
    cz = np.array([p.z for p in cad])[::-1]; cx = np.array([sg * p.x for p in cad])[::-1]
    thr = np.full(len(zs), np.nan)
    for k, z in enumerate(zs):
        xs = sg * co_[(co_[:, 2] >= z - 0.01) & (co_[:, 2] < z + 0.01), 0]
        eixo = np.interp(z, cz, cx)
        b = np.zeros(80, bool); xs = xs[(xs > 0) & (xs < 0.8)]; b[(xs / 0.01).astype(int)] = True
        vaz = np.nonzero(~b)[0]
        cand = [(i + 0.5) * 0.01 for i in vaz if eixo - 0.085 < (i + 0.5) * 0.01 < eixo - 0.015 and b[:i].any()]
        if cand: thr[k] = min(cand, key=lambda x: abs(x - (eixo - 0.05)))
    ok = ~np.isnan(thr)
    print(l, 'folgas encontradas', ok.sum(), 'de', len(zs))
    thr = np.interp(zs, zs[ok], thr[ok])
    from statistics import median
    thr = np.array([median(thr[max(0, k - 4):k + 5]) for k in range(len(thr))])
    LIM[l] = (sg, axila, zs, thr)
def lado_braco(p):
    """'Left'/'Right' se o ponto está do lado do braço, abaixo da axila; None se é tronco/perna; 'axila' na transição"""
    for l, (sg, axila, zs, thr) in LIM.items():
        if sg * p[0] <= 0: continue
        if p[2] >= axila: return 'axila'
        if p[2] < zs[0]: return None
        return l if sg * p[0] > np.interp(p[2], zs, thr) else None
    return None
cadeia = {l: {gi[n] for n in gi if n.startswith(l + 'Hand') or n in (l + 'ForeArm', l + 'Arm')} for l in ('Left', 'Right')}
todos_braco = cadeia['Left'] | cadeia['Right']
def seg_osso(p, l):
    ds = [(dist_seg(p, H[a], H[b]), a) for a, b in ((l + 'Arm', l + 'ForeArm'), (l + 'ForeArm', l + 'Hand'))]
    return min(ds)[1]
def dist_seg(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.dot(ab), 1e-12))); return (p - (a + ab * t)).length
lado_v = [lado_braco(v.co) for v in me.vertices]
limpos = 0
for v in me.vertices:
    lb = lado_v[v.index]
    if lb == 'axila': continue
    gs = [(g.group, g.weight) for g in v.groups]
    manter = (lambda g: g in cadeia[lb]) if lb else (lambda g: g not in todos_braco)
    resto = [(g, w) for g, w in gs if manter(g)]
    if len(resto) == len(gs) and gs: continue
    for g, _ in gs: vg[g].remove([v.index])
    soma = sum(w for _, w in resto)
    if soma < 1e-4:
        nm = seg_osso(v.co, lb) if lb else ('Spine1' if v.co.z > H['Spine'].z else 'Hips')
        vg[gi[nm]].add([v.index], 1.0, 'REPLACE')
    else:
        for g, w in resto: vg[g].add([v.index], w / soma, 'REPLACE')
    limpos += 1
print('vértices separados', limpos)
# membranas: triângulos com vértices dos dois lados da linha (abaixo da axila) apagam-se; e bocados soltos
import bmesh
bm = bmesh.new(); bm.from_mesh(me)
apagar = set()
for f in bm.faces:
    ls = {lado_v[v.index] for v in f.verts}
    if 'axila' in ls: continue
    if len(ls) > 1: apagar.add(f)
borda_v = {v for f in apagar for v in f.verts}
bmesh.ops.delete(bm, geom=list(apagar), context='FACES')
# tapa cada buraco que ficou (lado do braço e lado do tronco ficam fechados em separado), UV do vizinho
borda = [e for e in bm.edges if e.is_boundary and e.verts[0] in borda_v and e.verts[1] in borda_v]
uvl = bm.loops.layers.uv.active
uv_v = {}
for v in borda_v:
    if v.is_valid and v.link_loops: uv_v[v] = v.link_loops[0][uvl].uv.copy()
novas = bmesh.ops.holes_fill(bm, edges=borda, sides=0)['faces']
_img = bpy.data.images.load(f'{tex_pref}_corpo.png', check_existing=False)
_W, _H = _img.size; _px = np.array(_img.pixels[:], np.float32).reshape(_H, _W, 4)[..., :3]
def _cor(uv):
    return _px[min(_H - 1, max(0, int(uv[1] * _H))), min(_W - 1, max(0, int(uv[0] * _W)))]
for f in novas:
    # um remendo pode ligar vértices de ilhas UV diferentes: fica todo com o UV de um só canto (cor uniforme),
    # o canto com a cor mais perto da mediana dos cantos (nada de um texel solto mais claro ou mais escuro)
    uvs = [uv_v[l.vert] for l in f.loops if l.vert in uv_v]
    if not uvs: continue
    cs = np.array([_cor(u) for u in uvs]); med_ = np.median(cs, 0)
    uv0 = uvs[int(np.argmin(np.linalg.norm(cs - med_, axis=1)))]
    for l in f.loops: l[uvl].uv = uv0
bpy.data.images.remove(_img)
print('buracos tapados', len(novas), 'faces', sum(len(f.verts) for f in novas), 'cantos', 'arestas de borda', len(borda), 'bordas na malha', sum(1 for e in bm.edges if e.is_boundary), 'não-variedade', sum(1 for e in bm.edges if len(e.link_faces) > 2))
# bocados soltos pequenos
bm.verts.ensure_lookup_table()
vistos = set(); comps = []
for v in bm.verts:
    if v.index in vistos: continue
    pilha = [v]; c = []; vistos.add(v.index)
    while pilha:
        x = pilha.pop(); c.append(x)
        for e in x.link_edges:
            o = e.other_vert(x)
            if o.index not in vistos: vistos.add(o.index); pilha.append(o)
    comps.append(c)
maior = max(len(c) for c in comps)
soltos = [v for c in comps if len(c) < 0.02 * maior for v in c]
bmesh.ops.delete(bm, geom=soltos, context='VERTS')
bm.to_mesh(corpo.data); bm.free(); corpo.data.update()
print('membranas: triângulos apagados', len(apagar), 'vértices soltos', len(soltos), 'componentes', len(comps))
# ombros (opcional, OMB_IT=n): suaviza os pesos à volta da articulação do ombro, ao longo da malha.
# Por omissão desligado: com a separação braço/tronco acima já não é preciso.
OMB_R = float(os.environ.get('OMB_R', '0.12')); OMB_IT = int(os.environ.get('OMB_IT', '0'))
me = corpo.data; nv_ = len(me.vertices); ng_ = len(vg)
Wt = np.zeros((nv_, ng_), np.float32)
for v in me.vertices:
    for g in v.groups: Wt[v.index, g.group] = g.weight
E_ = np.array([e.vertices[:] for e in me.edges]); co_ = np.array([v.co[:] for v in me.vertices])
grau_ = np.bincount(E_.ravel(), minlength=nv_).astype(np.float32)[:, None]
def An_mul(X):
    S_ = np.zeros_like(X); np.add.at(S_, E_[:, 0], X[E_[:, 1]]); np.add.at(S_, E_[:, 1], X[E_[:, 0]])
    return S_ / np.maximum(grau_, 1)
f_ = np.zeros(nv_)
for l in ('Left', 'Right'):
    d_ = np.linalg.norm(co_ - np.array(H[l + 'Arm'][:]), axis=1)
    f_ = np.maximum(f_, np.clip((OMB_R - d_) / 0.05, 0, 1))
f_ = f_[:, None] * 0.6
for _ in range(OMB_IT):
    Wt = (1 - f_) * Wt + f_ * An_mul(Wt)
Wt[Wt < 0.01] = 0; Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9)
mud = np.where(f_[:, 0] > 0)[0]
for i in mud:
    for g in list(me.vertices[i].groups): vg[g.group].remove([int(i)])
    for gidx in np.nonzero(Wt[i])[0]: vg[int(gidx)].add([int(i)], float(Wt[i, gidx]), 'REPLACE')
print('ombros suavizados', len(mud))
# cabeça: rígida no osso da cabeça, com o fundo do pescoço a passar para o Neck
bpy.ops.object.select_all(action='DESELECT')
cab.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_NAME')
# Cabeça rígida no osso Head; em baixo, o pescoço da cabeça copia os pesos do corpo que lhe fica por baixo, para as
# duas superfícies se mexerem juntas (sem gola). O corte é inclinado: à frente (queixo, papada) é mais baixo, para
# o queixo seguir a cabeça e não o pescoço.
from mathutils.kdtree import KDTree
nomes_corpo = {g.index: g.name for g in corpo.vertex_groups}
kdc = KDTree(len(corpo.data.vertices))
for v in corpo.data.vertices: kdc.insert(v.co, v.index)
kdc.balance()
z0, z1 = H['Neck'].z + 0.005, H['Head'].z - 0.01
INCL_PESC = 0.9
ny = H['Neck'].y
for v in cab.data.vertices:
    ze = v.co.z - INCL_PESC * min(0.0, v.co.y - ny)        # frente = -Y: à frente sobe
    t = min(1, max(0, (ze - z0) / (z1 - z0))); t = t * t * (3 - 2 * t)
    for g in list(v.groups): cab.vertex_groups[g.group].remove([v.index])
    pesos = {nome('Head'): t}
    if t < 1:
        _, j, _ = kdc.find(v.co)
        for g in corpo.data.vertices[j].groups:
            n = nomes_corpo[g.group]; pesos[n] = pesos.get(n, 0) + (1 - t) * g.weight
    for n, w in pesos.items():
        if w > 1e-4: cab.vertex_groups[n].add([v.index], w, 'REPLACE')
# o corpo à volta do pescoço usa a mesma regra (calor misturado com Head pelo mesmo t), para coincidir com a cabeça
head_c = nome('Head')
alterados = []
for v in corpo.data.vertices:
    ze = v.co.z - INCL_PESC * min(0.0, v.co.y - ny)
    t = min(1, max(0, (ze - z0) / (z1 - z0))); t = t * t * (3 - 2 * t)
    if t <= 0: continue
    pesos = {}
    for g in v.groups: pesos[nomes_corpo[g.group]] = (1 - t) * g.weight
    pesos[head_c] = pesos.get(head_c, 0) + t
    alterados.append((v.index, pesos))
for i, pesos in alterados:
    for g in list(corpo.data.vertices[i].groups): corpo.vertex_groups[g.group].remove([i])
    for n, w in pesos.items():
        if w > 1e-4: corpo.vertex_groups[n].add([i], w, 'REPLACE')
print('pescoço: vértices do corpo ajustados', len(alterados))

# ---------- materiais ----------
for nm_, o in (('corpo', corpo), ('cabeca', cab)):
    img = bpy.data.images.load(f'{tex_pref}_{nm_}.png', check_existing=False)
    mat = bpy.data.materials.new('pele_' + nm_); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img
    nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.62
    o.data.materials.append(mat)
    o.name = nm_

# marcos úteis para o site (em coordenadas Blender, metros)
boca = m(J['boca'])
cab_v = np.array([v.co[:] for v in cab.data.vertices])
perto = cab_v[(np.abs(cab_v[:, 0] - boca.x) < 0.012) & (np.abs(cab_v[:, 2] - boca.z) < 0.008)]
boca.y = perto[:, 1].min() if len(perto) else boca.y
json.dump({'boca': [boca.x, boca.y, boca.z], 'topo': float(co_all[:, 2].max())}, open(saida.replace('.glb', '_marcos.json'), 'w'), indent=1)
print('boca', tuple(round(x, 3) for x in boca))

bpy.ops.wm.save_as_mainfile(filepath=saida.replace('.glb', '.blend'))
bpy.ops.object.select_all(action='DESELECT')
for o in (arm, corpo, cab): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=saida, use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88,
                          export_skins=True, export_animations=False, export_morph=False)
print('exportado', saida, os.path.getsize(saida))
