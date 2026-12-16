# Modelo limpo, passo 5: o GLB. O humano base (limpo_base.py) com a forma do ajuste (limpo_ajustar.py), o esqueleto
# Mixamo nas juntas encaixadas (limpo_exportar.py), as texturas (limpo_cozer.py) e os ossos que o Mixamo não tem:
#   - torção do antebraço (LeftForeArmTorcao1/2, como no molde_rig.py), para o pulso não torcer a pele num sítio só;
#   - Maxilar, OlhoL/OlhoR e as pálpebras (PalpCimaL/R, PalpBaixoL/R), filhos do Head, com os pesos do rig completo do
#     MakeHuman (grupos x:...). Ficam sem o prefixo mixamorig: (o retarget não lhes mexe; o site anima-os à parte).
# uso: blender -b -P limpo_rig.py -- base.blend entrada.npz ajuste.npz textura.png saida.glb
#   (textura.png ao lado de textura_olho.png e textura.npz, do limpo_cozer.py; grava também saida_marcos.json)
import bpy, sys, os, json, numpy as np
from mathutils import Vector

a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
base_f, ent_f, aj_f, tex_f, saida = a
din = np.load(ent_f); aj = np.load(aj_f); uvd = np.load(tex_f.replace('.png', '.npz'))
nomes = [str(n) for n in din['nomes']]
NH, NT = din['nh'], din['nt']
xn = [str(n) for n in din['xnomes']]; X = din['X']
col = lambda n: X[:, xn.index(n)]
marcos = json.loads(str(aj['marcos']))

bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(base_f) as (de, para):
    para.objects = [n for n in de.objects if n in ('Humano', 'Humano.rig')]
for o in para.objects: bpy.context.scene.collection.objects.link(o)
hum = bpy.data.objects['Humano']; arm = bpy.data.objects['Humano.rig']
for o in (arm, hum):
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.scene.objects: x.select_set(x == o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = hum.data
assert len(me.vertices) == len(aj['co']), 'o ajuste não é deste humano base'
co = aj['co']
if 'nh' in aj.files: NH, NT = aj['nh'], aj['nt']   # o ajuste endireitou e ergueu a cabeça
me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.update()
for p in me.polygons: p.use_smooth = True

# ---------- esqueleto ----------
bpy.context.view_layer.objects.active = arm
for x in bpy.context.scene.objects: x.select_set(x == arm)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
pref = 'mixamorig:'
for b in eb: b.use_connect = False
for b in eb:
    i = nomes.index(b.name.replace(pref, ''))
    b.head = Vector(NH[i]); b.tail = Vector(NT[i])
# torção do antebraço
TORCAO = [('Torcao1', 0.45), ('Torcao2', 0.8)]
for l in ('Left', 'Right'):
    fa = eb[pref + l + 'ForeArm']
    if aj.get('retrato', False):
        # Mesmo referencial do antebraço, mas filho do braço. O site
        # orienta-o a meio da flexão já depois da IK e da torção do pulso.
        meio = eb.new('Cotovelo' + l[0])
        meio.head, meio.tail, meio.roll = fa.head, fa.tail, fa.roll
        meio.parent = fa.parent
        meio.use_deform = True
    for nm, tk in TORCAO:
        bt = eb.new(pref + l + 'ForeArm' + nm)
        bt.head = fa.head + (fa.tail - fa.head) * tk; bt.tail = fa.tail + (fa.tail - fa.head) * 0.2
        bt.align_roll(fa.z_axis); bt.parent = fa; bt.use_deform = True
# cara
cabeca = eb[pref + 'Head']
def osso(nome, h, t):
    b = eb.new(nome); b.head = Vector(h); b.tail = Vector(t); b.parent = cabeca; b.use_deform = True
    b.align_roll(Vector((0, 0, 1)))   # o x local fica de lado: as rotações à volta dele abrem e fecham
    return b
osso('Maxilar', marcos['joint-mouth'], marcos['queixo'])
for lado, L in (('l', 'L'), ('r', 'R')):
    c = np.array(marcos[f'joint-{lado}-eye'])
    osso('Olho' + L, c, np.array(marcos[f'joint-{lado}-eye-target']))
    # pálpebras: rodam à volta do centro do olho; o osso aponta para a junta da pálpebra
    osso('PalpCima' + L, c, np.array(marcos[f'joint-{lado}-upperlid']))
    osso('PalpBaixo' + L, c, np.array(marcos[f'joint-{lado}-lowerlid']))
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- pesos ----------
gid = {g.name: g.index for g in hum.vertex_groups}
nv = len(me.vertices)
def ler(nome):
    w = np.zeros(nv); k = gid.get(nome)
    if k is None: return w
    for v in me.vertices:
        for g in v.groups:
            if g.group == k: w[v.index] = g.weight
    return w
def gravar(nome, w):
    g = hum.vertex_groups.get(nome) or hum.vertex_groups.new(name=nome)
    g.remove(list(range(nv)))
    for i in np.nonzero(w > 1e-4)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
# torção: a parte do antebraço passa, ao longo dele, do antebraço ao Torcao1 e ao Torcao2
for l in ('Left', 'Right'):
    ia, ib = nomes.index(l + 'ForeArm'), nomes.index(l + 'Hand')
    A_, AB = NH[ia], NH[ib] - NH[ia]
    wf = ler(pref + l + 'ForeArm'); t = np.clip((co - A_) @ AB / (AB @ AB), -1, 2)
    if aj.get('retrato', False):
        # Uma única interpolação braço/antebraço esmaga a secção do
        # cotovelo em flexão. Repartir a influência pelos três ossos
        # ao longo do eixo do membro, conservando os pesos do pulso.
        braco = pref + l + 'Arm'
        wa = ler(braco)
        if 'bracos' not in aj or aj['bracos'].shape[1] != 5:
            raise ValueError('Refazer o ajuste para obter as coordenadas da dobra dos cotovelos')
        dist, frente = aj['bracos'][:, 3:5].T  # mm no referencial da articulação
        # Do lado de fora a transição é curta para manter o relevo da ponta do osso.
        k = np.clip((frente + 34) / 64, 0, 1)
        k = k * k * (3 - 2 * k)
        u = np.clip(.5 + dist / (105 + 135 * k), 0, 1)
        u = u * u * (3 - 2 * u)
        faixa = np.clip((165 - abs(dist)) / 40, 0, 1)
        total = (wa + wf) * faixa
        ponta = .68 * np.exp(-(dist / 24)**2) - .12
        prega = .82 * np.exp(-(dist / 35)**2)
        meio = 2 * u * (1 - u) * (1 + (1 - k) * ponta + k * prega)
        # Por dentro, cada margem acompanha mais de perto o seu osso.
        # Aliviar a meia rotação no fundo da prega deixa a pele fechar em V.
        interior = np.clip((frente + 4) / 33, 0, 1)
        interior = interior * interior * (3 - 2 * interior)
        biceps = .055 * np.exp(-((dist + 39) / 24)**2)
        antebraco = .066 * np.exp(-((dist - 24) / 33)**2)
        u = np.clip(u + interior * (antebraco - biceps), 0, 1)
        meio *= 1 - .54 * interior * np.exp(-((dist + 8) / 30)**2)
        # Tirar metade a cada vizinho sem criar pesos negativos.
        meio = np.minimum(meio, 2 * np.minimum(u, 1 - u))
        gravar(braco, wa * (1 - faixa) + total * (1 - u - .5 * meio))
        gravar('Cotovelo' + l[0], total * meio)
        wf = wf * (1 - faixa) + total * (u - .5 * meio)
    nos = [0.15, 0.45, 0.8]
    h0 = np.interp(t, nos, [1, 0, 0]); h1 = np.interp(t, nos, [0, 1, 0]); h2 = np.interp(t, nos, [0, 0, 1])
    gravar(pref + l + 'ForeArm', wf * h0); gravar(pref + l + 'ForeArmTorcao1', wf * h1); gravar(pref + l + 'ForeArmTorcao2', wf * h2)
    print('torção', l, 'vértices', int((wf * (h1 + h2) > 1e-4).sum()))
# cara: a parte do Head que no rig completo era do maxilar, dos olhos ou das pálpebras
wh = ler(pref + 'Head'); tot = np.maximum(col('x:cabeca'), 1e-6)
CARA = {'Maxilar': 'x:jaw', 'OlhoL': 'x:eye.L', 'OlhoR': 'x:eye.R', 'PalpCimaL': 'x:lid_up.L', 'PalpCimaR': 'x:lid_up.R',
        'PalpBaixoL': 'x:lid_lo.L', 'PalpBaixoR': 'x:lid_lo.R'}
fr = {k: np.where(col('x:cabeca') > 1e-3, col(v) / tot, 0) for k, v in CARA.items()}
if aj.get('retrato', False):
    # A abertura em repouso é mais estreita, sobretudo no canto externo.
    # Limitar o curso pelo vão medido entre as margens de cada pálpebra.
    curso = np.interp(abs(co[:, 0]) * 1000, [18, 20, 23, 27, 31, 35, 39, 42, 44, 45, 46],
                      [.66, .64, .54, .56, .64, .575, .448, .46, .41, .15, .09])
    for k in fr:
        if k.startswith('Palp'):
            fr[k] *= curso
soma = sum(fr.values()); esc = np.where(soma > 1, 1 / np.maximum(soma, 1e-9), 1)
for k in fr: gravar(k, wh * fr[k] * esc); print(k, 'vértices', int((wh * fr[k] > 1e-3).sum()))
gravar(pref + 'Head', wh * (1 - soma * esc))
# fora os grupos de trabalho (x:, p:, g:)
for g in list(hum.vertex_groups):
    if g.name.startswith(('x:', 'p:', 'g:')): hum.vertex_groups.remove(g)
# normalizar (no máximo 4 ossos por vértice, como no glTF)
bpy.context.view_layer.objects.active = hum
for x in bpy.context.scene.objects: x.select_set(x == hum)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)

# ---------- UV e materiais ----------
me.calc_loop_triangles()
uvl = me.uv_layers.active.data
tuv = uvd['tuv']; mat_t = uvd['mat']
for t, lt in enumerate(me.loop_triangles):
    for k, lp in enumerate(lt.loops): uvl[lp].uv = tuv[t, k]
mi = np.zeros(len(me.polygons), int)
for t, lt in enumerate(me.loop_triangles): mi[lt.polygon_index] = mat_t[t]
me.materials.clear()
for nome, f, rug in (('pele', tex_f, 0.62), ('olho', tex_f.replace('.png', '_olho.png'), 0.25)):
    mat = bpy.data.materials.new(nome); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(f, check_existing=False)
    nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rug
    me.materials.append(mat)
me.polygons.foreach_set('material_index', mi.astype(np.int32))
hum.name = 'corpo'; arm.name = 'Armature'
if not any(md.type == 'ARMATURE' for md in hum.modifiers):
    md = hum.modifiers.new('Armature', 'ARMATURE'); md.object = arm
for md in hum.modifiers:
    if md.type == 'ARMATURE': md.object = arm
hum.parent = arm

# ---------- marcos para o site (espaço do glTF: y para cima, +z para a frente) ----------
lab = col('g:lips') > 0.5
cl = co[lab]; frente = cl[cl[:, 1] < np.percentile(cl[:, 1], 30)]
boca = np.array([frente[:, 0].mean(), cl[:, 1].min(), cl[:, 2].mean()])
three = lambda p: [float(p[0]), float(p[2]), float(-p[1])]
M = aj['cabeca_m'] if 'cabeca_m' in aj.files else np.eye(4)
json.dump({'boca': three(boca), 'topo': float(co[:, 2].max()), 'cabeca': [round(float(x), 6) for x in M.ravel()],
           'olhos': {L: three(marcos[f'joint-{l}-eye']) for l, L in (('l', 'L'), ('r', 'R'))}},
          open(saida.replace('.glb', '_marcos.json'), 'w'), indent=1)
print('boca', np.round(three(boca), 3), 'altura %.3f' % co[:, 2].max())

bpy.ops.wm.save_as_mainfile(filepath=saida.replace('.glb', '.blend'))
bpy.ops.object.select_all(action='DESELECT')
for o in (arm, hum): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=saida, use_selection=True, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_morph=False)
print('exportado', saida, os.path.getsize(saida), 'bytes;', len(me.vertices), 'vértices,', len(me.loop_triangles), 'triângulos,', len(arm.data.bones), 'ossos')
