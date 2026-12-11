# Molde, passo C: GLB final com o corpo-molde moldado (pesos de animação do MakeHuman, dedos), o esqueleto nas juntas
# novas e a cabeça gerada, rígida, presa ao pescoço com os mesmos pesos do corpo na costura.
# uso: blender -b dec.blend -P molde_rig.py -- antigo.glb juntas.json molde_in.npz molde.npz tex_prefixo altura_m saida.glb
import bpy, sys, os, json, numpy as np, bmesh
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree

a = sys.argv[sys.argv.index('--') + 1:]
antigo_f, juntas_f, min_f, mol_f, tex_pref = [os.path.abspath(x) for x in a[:5]]
ALTURA = float(a[5]); saida = os.path.abspath(a[6])
J = json.load(open(juntas_f))
S = ALTURA / (J['topo'] - J['base']); base = J['base']
m = lambda p: Vector((p[0] * S, p[1] * S, (p[2] - base) * S))
din = np.load(min_f); mol = np.load(mol_f)
nomes = [str(n) for n in din['nomes']]
NH, NT = din['nh'].copy(), din['nt'].copy()

# mãos: o esqueleto do corpo-molde tinha o pulso e os nós dos dedos 3 a 5 cm fora da malha (o dedo rodava à volta de
# um ponto fora dele e amarrotava-se). Cada junta vai para o centro do anel de vértices onde o peso de um osso passa
# para o seguinte; a ponta de cada dedo, para o fim da última falange.
Wn = din['W'] / np.maximum(din['W'].sum(1, keepdims=True), 1e-9)
co_m = mol['co']
def anel(a, b, lim=0.15):
    ia, ib = nomes.index(a), nomes.index(b)
    s = (Wn[:, ia] > lim) & (Wn[:, ib] > lim)
    if s.sum() < 6: return None
    w = np.minimum(Wn[s, ia], Wn[s, ib])
    return (co_m[s] * w[:, None]).sum(0) / w.sum()
for l in ('Left', 'Right'):
    i_h = nomes.index(l + 'Hand')
    pulso = anel(l + 'ForeArm', l + 'Hand')
    if pulso is not None:
        print(l, 'pulso movido %.3f m' % np.linalg.norm(pulso - NH[i_h]))
        NH[i_h] = pulso; NT[nomes.index(l + 'ForeArm')] = pulso
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        cad = [l + 'Hand'] + [l + 'Hand' + f + str(k) for k in (1, 2, 3)]
        jj = [anel(a, b) for a, b in zip(cad[:-1], cad[1:])]
        if any(x is None for x in jj): print('sem anel', l, f); continue
        i3 = nomes.index(cad[3]); d3 = jj[2] - jj[1]; d3 /= np.linalg.norm(d3)
        ponta = jj[2] + d3 * max(0.01, ((co_m[Wn[:, i3] > 0.5] - jj[2]) @ d3).max() - 0.004)
        for k in range(3):
            i = nomes.index(cad[k + 1])
            NH[i] = jj[k]; NT[i] = jj[k + 1] if k < 2 else ponta
        print(l, f, 'nós movidos', ' '.join('%.3f' % np.linalg.norm(jj[k] - din['nh'][nomes.index(cad[k + 1])]) for k in range(3)))
    # o osso da mão aponta para o nó do médio
    NT[i_h] = NH[nomes.index(l + 'HandMiddle1')]

# mãos mais finas: o molde vem de um corpo gordo e as mãos eram almofadas (dedos de salsicha, palma inchada). Cada
# falange encolhe à volta do seu osso; a palma achata-se na direção da normal, mais junto aos nós que no pulso.
DEDO_F = float(os.environ.get('DEDO_F', '0.8')); PALMA_F = float(os.environ.get('PALMA_F', '0.78'))
co_m = co_m.copy()
desl = np.zeros_like(co_m)
for l in ('Left', 'Right'):
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        for k in (1, 2, 3):
            i = nomes.index(l + 'Hand' + f + str(k)); w = Wn[:, i]; s_ = w > 1e-3
            a_, b_ = NH[i], NT[i]; ab = b_ - a_
            t = np.clip(((co_m[s_] - a_) @ ab) / (ab @ ab), 0, 1)
            eixo = a_ + t[:, None] * ab
            desl[s_] += w[s_, None] * (eixo - co_m[s_]) * (1 - DEDO_F)
    ih = nomes.index(l + 'Hand'); pulso = NH[ih]
    nos = [NH[nomes.index(l + 'Hand' + f + '1')] for f in ('Index', 'Middle', 'Ring', 'Pinky')]
    fd = np.mean(nos, 0) - pulso; Lp = np.linalg.norm(fd); fd /= Lp
    lat = nos[0] - nos[3]; nrm = np.cross(fd, lat); nrm /= np.linalg.norm(nrm)
    w = Wn[:, ih]; s_ = w > 1e-3
    t = np.clip(((co_m[s_] - pulso) @ fd) / Lp, 0, 1)
    rampa_ = np.clip(t / 0.6, 0, 1)                        # no pulso não mexe (o antebraço continua igual)
    h = (co_m[s_] - pulso) @ nrm
    desl[s_] += (w[s_] * rampa_ * h * (PALMA_F - 1))[:, None] * nrm
co_m = co_m + desl
print('mãos afinadas: dedos x%.2f, palma x%.2f' % (DEDO_F, PALMA_F))

# cabeça gerada em metros (soldada, normais para fora); o corpo gerado sai
cab = bpy.data.objects['cabeca']
cab.data.transform(Matrix.Translation((0, 0, -base * S)) @ Matrix.Scale(S, 4))
b = bmesh.new(); b.from_mesh(cab.data)
bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6); bmesh.ops.recalc_face_normals(b, faces=b.faces)
b.to_mesh(cab.data); b.free(); cab.data.update()
bpy.data.objects.remove(bpy.data.objects['corpo'], do_unlink=True)

# molde e esqueleto
antes = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=antigo_f)
novos = [o for o in bpy.data.objects if o not in antes]
arm = [o for o in novos if o.type == 'ARMATURE'][0]
corpo = [o for o in novos if o.type == 'MESH' and o.vertex_groups][0]
for o in novos:
    if o.type not in ('ARMATURE',) and o != corpo: bpy.data.objects.remove(o, do_unlink=True)
mw_c = corpo.matrix_world.copy()
corpo.parent = None; corpo.matrix_world = mw_c
aw = arm.matrix_world.copy(); arm.parent = None; arm.matrix_world = aw
for o in (arm, corpo):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.scene.objects: x.select_set(x == o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in [x for x in bpy.data.objects if x.type == 'EMPTY']: bpy.data.objects.remove(o, do_unlink=True)
# forma nova do molde
co = co_m
corpo.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); corpo.data.update()
# ossos nas juntas novas
bpy.context.view_layer.objects.active = arm
for x in bpy.context.scene.objects: x.select_set(x == arm)
bpy.ops.object.mode_set(mode='EDIT')
for b_ in arm.data.edit_bones:
    n = b_.name.replace('mixamorig:', ''); i = nomes.index(n)
    b_.use_connect = False
for b_ in arm.data.edit_bones:
    n = b_.name.replace('mixamorig:', ''); i = nomes.index(n)
    b_.head = Vector(NH[i]); b_.tail = Vector(NT[i])
# ossos de torção do antebraço (dois por lado, filhos do antebraço): a rotação do pulso à volta do antebraço espalha-se
# pela pele do cotovelo ao pulso, como faz o rádio, em vez de torcer a pele toda num sítio (o pulso em rebuçado)
TORCAO = [('Torcao1', 0.45), ('Torcao2', 0.8)]
pref_ = 'mixamorig:' if any(b_.name.startswith('mixamorig:') for b_ in arm.data.edit_bones) else ''
for l in ('Left', 'Right'):
    fa = arm.data.edit_bones[pref_ + l + 'ForeArm']
    for nm_t, tk in TORCAO:
        bt = arm.data.edit_bones.new(pref_ + l + 'ForeArm' + nm_t)
        bt.head = fa.head + (fa.tail - fa.head) * tk
        bt.tail = fa.tail + (fa.tail - fa.head) * 0.2
        bt.align_roll(fa.z_axis)
        bt.parent = fa; bt.use_connect = False; bt.use_deform = True
bpy.ops.object.mode_set(mode='OBJECT')
H = {n: Vector(NH[i]) for i, n in enumerate(nomes)}
# tirar a cabeça do molde
b = bmesh.new(); b.from_mesh(corpo.data); b.verts.ensure_lookup_table()
fora = mol['fora']
bmesh.ops.delete(b, geom=[v for v in b.verts if fora[v.index]], context='VERTS')
b.to_mesh(corpo.data); b.free(); corpo.data.update()
# o molde fica filho da armadura com o modificador
corpo.parent = arm
for md in corpo.modifiers:
    if md.type == 'ARMATURE': md.object = arm
if not any(md.type == 'ARMATURE' for md in corpo.modifiers):
    md = corpo.modifiers.new('Armature', 'ARMATURE'); md.object = arm
for p in corpo.data.polygons: p.use_smooth = True
# ombro e axila: no molde o peso passa do peito para o braço numa só aresta e, com o braço levantado, o peito faz
# um vinco a direito. Alisam-se os pesos nessa zona (peito, ombro, braço; o antebraço e a mão ficam como estão).
ALISA_OMBRO = int(os.environ.get('ALISA_OMBRO', '12'))
if ALISA_OMBRO > 0:
    gn = [g.name for g in corpo.vertex_groups]; nvx = len(corpo.data.vertices)
    Wd = np.zeros((nvx, len(gn)))
    for v in corpo.data.vertices:
        for g in v.groups: Wd[v.index, g.group] = g.weight
    gi = lambda suf: [k for k, n in enumerate(gn) if n.replace('mixamorig:', '') in suf]
    ombro_b = gi(['LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm'])
    longe = gi(['LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'Neck', 'Head'])
    zona = (Wd[:, ombro_b].sum(1) > 0.01) & (Wd[:, ombro_b].sum(1) < 0.97) & (Wd[:, longe].sum(1) < 0.01)
    ed = np.array([e.vertices[:] for e in corpo.data.edges])
    I_, J_ = np.r_[ed[:, 0], ed[:, 1]], np.r_[ed[:, 1], ed[:, 0]]
    gr_ = np.maximum(np.bincount(I_, minlength=nvx), 1)
    class _Viz:   # média dos vizinhos (o Python do Blender não tem scipy)
        def __matmul__(self, X):
            out = np.zeros_like(X); np.add.at(out, I_, X[J_]); return out / (gr_[:, None] if X.ndim == 2 else gr_)
    An_ = _Viz()
    m_ = zona.astype(float)
    for _ in range(2): m_ = np.maximum(m_, (An_ @ m_) * 0.6)   # orla suave
    m_ = m_ * (Wd[:, longe].sum(1) < 0.01)
    W0_ = Wd.copy()
    for _ in range(ALISA_OMBRO): Wd = Wd + 0.6 * m_[:, None] * (An_ @ Wd - Wd)
    Wd[m_ == 0] = W0_[m_ == 0]
    Wd[Wd < 0.01] = 0
    Wd /= np.maximum(Wd.sum(1, keepdims=True), 1e-9)
    mud = np.nonzero(np.abs(Wd - W0_).max(1) > 1e-4)[0]
    for i in mud:
        for g in list(corpo.data.vertices[i].groups): corpo.vertex_groups[g.group].remove([int(i)])
        for k in np.nonzero(Wd[i] > 0)[0]: corpo.vertex_groups[int(k)].add([int(i)], float(Wd[i, k]), 'REPLACE')
    print('ombros: pesos alisados em', len(mud), 'vértices')
print('molde', len(corpo.data.vertices), 'vértices')
# pulso: o peso passa do antebraço para a mão numa só aresta e, com o pulso dobrado, a pele faz um vinco a direito
# (linha de luva). Alisam-se os pesos antebraço/mão numa faixa à volta do pulso; os dedos ficam como estão.
ALISA_PULSO = int(os.environ.get('ALISA_PULSO', '10'))
if ALISA_PULSO > 0:
    gn = [g.name for g in corpo.vertex_groups]; nvx = len(corpo.data.vertices)
    Wd = np.zeros((nvx, len(gn)))
    for v in corpo.data.vertices:
        for g in v.groups: Wd[v.index, g.group] = g.weight
    ed = np.array([e.vertices[:] for e in corpo.data.edges])
    I_, J_ = np.r_[ed[:, 0], ed[:, 1]], np.r_[ed[:, 1], ed[:, 0]]
    gr_ = np.maximum(np.bincount(I_, minlength=nvx), 1)
    def viz(X):
        o = np.zeros_like(X); np.add.at(o, I_, X[J_]); return o / (gr_[:, None] if X.ndim == 2 else gr_)
    # a importação parte os vértices nas costuras dos UV: os pesos dos gémeos têm de ficar iguais
    cov = np.array([v.co[:] for v in corpo.data.vertices])
    _, sold_ = np.unique(np.round(cov, 5), axis=0, return_inverse=True); sold_ = sold_.ravel()
    cnt_ = np.bincount(sold_)
    def soldar(X):
        s_ = np.zeros((cnt_.size, X.shape[1])); np.add.at(s_, sold_, X); return (s_ / cnt_[:, None])[sold_]
    for l in ('Left', 'Right'):
        ifa, ih = gn.index(pref_ + l + 'ForeArm'), gn.index(pref_ + l + 'Hand')
        dedos_c = [k for k, n in enumerate(gn) if n.startswith(pref_ + l + 'Hand') and n != pref_ + l + 'Hand']
        fa_, mh_ = Wd[:, ifa], Wd[:, ih]
        zona = ((fa_ > 0.01) & (mh_ > 0.01)).astype(float)
        for _ in range(3): zona = np.maximum(zona, np.minimum(1, viz(zona) * 3))
        zona = zona * (Wd[:, dedos_c].sum(1) < 0.01) * ((fa_ + mh_) > 0.9)
        cols = [ifa, ih]
        Ws = Wd[:, cols].copy(); tot = Ws.sum(1, keepdims=True)
        for _ in range(ALISA_PULSO): Ws = soldar(Ws + 0.6 * zona[:, None] * (viz(Ws) - Ws))
        Ws = Ws / np.maximum(Ws.sum(1, keepdims=True), 1e-9) * tot
        mud = np.nonzero((zona > 0) & (np.abs(Ws - Wd[:, cols]).max(1) > 1e-4))[0]
        for i in mud:
            for c_, k in enumerate(cols):
                if Ws[i, c_] > 1e-3: corpo.vertex_groups[k].add([int(i)], float(Ws[i, c_]), 'REPLACE')
                else: corpo.vertex_groups[k].remove([int(i)])
        print('pulso', l, 'pesos alisados em', len(mud), 'vértices')

# pesos dos ossos de torção: a parte do antebraço passa, ao longo dele, do antebraço ao Torcao1 e ao Torcao2
nvx = len(corpo.data.vertices)
for l in ('Left', 'Right'):
    ia, ib = nomes.index(l + 'ForeArm'), nomes.index(l + 'Hand')
    A_, B_ = NH[ia], NH[ib]; AB = B_ - A_
    g_fa = corpo.vertex_groups[pref_ + l + 'ForeArm']
    g_t = [corpo.vertex_groups.new(name=pref_ + l + 'ForeArm' + nm_t) for nm_t, _ in TORCAO]
    nos = [0.15] + [tk for _, tk in TORCAO]   # nós: antebraço puro até 0,15; Torcao1 a 0,45; Torcao2 a partir de 0,8
    nmud = 0
    for v in corpo.data.vertices:
        w_f = next((g.weight for g in v.groups if g.group == g_fa.index), 0.0)
        if w_f <= 1e-4: continue
        t = float((np.array(v.co[:]) - A_) @ AB / (AB @ AB))
        hat = np.zeros(3)   # antebraço, Torcao1, Torcao2
        if t <= nos[0]: hat[0] = 1
        elif t >= nos[2]: hat[2] = 1
        else:
            k = 0 if t < nos[1] else 1; u = (t - nos[k]) / (nos[k + 1] - nos[k]); hat[k] = 1 - u; hat[k + 1] = u
        if hat[0] >= 0.9999: continue
        g_fa.add([v.index], w_f * hat[0], 'REPLACE') if hat[0] > 1e-4 else g_fa.remove([v.index])
        for k in range(2):
            if hat[k + 1] > 1e-4: g_t[k].add([v.index], w_f * hat[k + 1], 'REPLACE')
        nmud += 1
    print('torção', l, 'vértices repartidos', nmud)

# cabeça: rígida no Head; em baixo copia os pesos do molde (o pescoço mexe-se junto, sem gola); corte inclinado
nome = lambda n: 'mixamorig:' + n
bpy.ops.object.select_all(action='DESELECT')
cab.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_NAME')
nomes_corpo = {g.index: g.name for g in corpo.vertex_groups}
kdc = KDTree(len(corpo.data.vertices))
for v in corpo.data.vertices: kdc.insert(v.co, v.index)
kdc.balance()
z0, z1 = H['Neck'].z + 0.005, H['Head'].z - 0.01
INCL_PESC = 0.9; ny = H['Neck'].y
def t_de(c):
    ze = c.z - INCL_PESC * min(0.0, c.y - ny)
    t = min(1, max(0, (ze - z0) / (z1 - z0))); return t * t * (3 - 2 * t)
for v in cab.data.vertices:
    t = t_de(v.co)
    for g in list(v.groups): cab.vertex_groups[g.group].remove([v.index])
    pesos = {nome('Head'): t}
    if t < 1:
        _, j, _ = kdc.find(v.co)
        for g in corpo.data.vertices[j].groups:
            n = nomes_corpo[g.group]; pesos[n] = pesos.get(n, 0) + (1 - t) * g.weight
    for n, w in pesos.items():
        if w > 1e-4: cab.vertex_groups[n].add([v.index], w, 'REPLACE')
alterados = []
for v in corpo.data.vertices:
    t = t_de(v.co)
    if t <= 0: continue
    pesos = {nomes_corpo[g.group]: (1 - t) * g.weight for g in v.groups}
    pesos[nome('Head')] = pesos.get(nome('Head'), 0) + t
    alterados.append((v.index, pesos))
for i, pesos in alterados:
    for g in list(corpo.data.vertices[i].groups): corpo.vertex_groups[g.group].remove([i])
    for n, w in pesos.items():
        if w > 1e-4: corpo.vertex_groups[n].add([i], w, 'REPLACE')
print('pescoço: vértices do molde ajustados', len(alterados))

# materiais
for nm_, o in (('corpo', corpo), ('cabeca', cab)):
    img = bpy.data.images.load(f'{tex_pref}_{nm_}.png', check_existing=False)
    mat = bpy.data.materials.new('pele_' + nm_); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img
    nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.62
    o.data.materials.clear(); o.data.materials.append(mat)
    o.name = nm_

# marcos para o site
boca = m(J['boca'])
cab_v = np.array([v.co[:] for v in cab.data.vertices])
perto = cab_v[(np.abs(cab_v[:, 0] - boca.x) < 0.012) & (np.abs(cab_v[:, 2] - boca.z) < 0.008)]
boca.y = perto[:, 1].min() if len(perto) else boca.y
json.dump({'boca': [boca.x, boca.y, boca.z], 'topo': float(cab_v[:, 2].max())}, open(saida.replace('.glb', '_marcos.json'), 'w'), indent=1)
print('boca', tuple(round(x, 3) for x in boca))

bpy.ops.wm.save_as_mainfile(filepath=saida.replace('.glb', '.blend'))
bpy.ops.object.select_all(action='DESELECT')
for o in (arm, corpo, cab): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=saida, use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88,
                          export_skins=True, export_animations=False, export_morph=False)
print('exportado', saida, os.path.getsize(saida))
