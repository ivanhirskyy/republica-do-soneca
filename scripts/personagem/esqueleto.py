import os
# encaixa o esqueleto Mixamo antigo nas juntas da malha nova (partilhado por rig.py e molde_*.py)
import numpy as np
from mathutils import Vector, Matrix


def encaixar(eb, J, m, co_all, velho):
    """eb: edit_bones da armadura; J: juntas.json; m: unidades da malha -> metros; co_all: vértices em metros;
    velho: {osso: (head, tail)} antes. Move os ossos e devolve o dicionário H das posições novas."""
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

    # tronco: altura mapeada entre ancas e ombros (velho -> novo); a vértebra fica no centro da secção do corpo,
    # um pouco para trás. (Uma afim pelas âncoras dava a Spine fora do corpo: as âncoras são quase coplanares.)
    zav = (velho['LeftUpLeg'][0].z + velho['RightUpLeg'][0].z) / 2; zov = (velho['LeftArm'][0].z + velho['RightArm'][0].z) / 2
    zan = (H['LeftUpLeg'].z + H['RightUpLeg'].z) / 2 + 0.02; zon = (H['LeftArm'].z + H['RightArm'].z) / 2
    mapz = lambda z: zan + (z - zav) * (zon - zan) / (zov - zav)
    def ymeio(z, larg=0.12):
        p = co_all[(np.abs(co_all[:, 2] - z) < 0.012) & (np.abs(co_all[:, 0]) < larg)]
        return float(p[:, 1].min() * 0.45 + p[:, 1].max() * 0.55) if len(p) else 0.0
    for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'):
        z = mapz(velho[n][0].z); H[n] = Vector((0, ymeio(z), z))
    for l in ('Left', 'Right'):
        v = velho[l + 'Shoulder'][0]; z = mapz(v.z)
        H[l + 'Shoulder'] = Vector((v.x * H[l + 'Arm'].x / velho[l + 'Arm'][0].x, ymeio(z), z))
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
        # a mão do molde (MakeHuman) já é grande para 1,60 m (18 cm do pulso à ponta): não cresce com o antebraço
        esc = float(os.environ.get('MAO_ESC', '0.92'))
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
    return H
