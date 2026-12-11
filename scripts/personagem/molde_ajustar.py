# Molde, passo B: o corpo-molde (topologia de animação, dedos, pesos) toma a forma do corpo gerado.
# 1) o molde segue o esqueleto novo pelos seus pesos (cada osso: rotação mínima + escala ao longo do osso);
# 2) registo não rígido: cada vértice é puxado para a superfície do alvo (só para a mesma parte do corpo), com um termo
#    laplaciano que guarda a forma do molde; a rigidez desce aos poucos;
# 3) o que fica acima do corte do pescoço sai (a cabeça é a gerada).
# uso: python molde_ajustar.py molde_in.npz dec_prefixo_cabeca saida_prefixo
import sys, os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy.spatial import cKDTree

d = dict(np.load(sys.argv[1])); dec_cab = sys.argv[2]; saida = sys.argv[3]
nomes = [str(n) for n in d['nomes']]; B = {n: i for i, n in enumerate(nomes)}
tco, ttri, W = d['tco'], d['ttri'], d['W']
W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)

# ---------- 1. reesqueletizar ----------
def rot(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    if np.linalg.norm(v) < 1e-9: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
X = np.zeros_like(tco)
for i, n in enumerate(nomes):
    if not W[:, i].any(): continue
    a0, a1, b0, b1 = d['vh'][i], d['vt'][i], d['nh'][i], d['nt'][i]
    R = rot(a1 - a0, b1 - b0); ax = (a1 - a0) / np.linalg.norm(a1 - a0)
    k = np.linalg.norm(b1 - b0) / np.linalg.norm(a1 - a0)
    if (n.startswith(('LeftHand', 'RightHand')) and n not in ('LeftHand', 'RightHand')) or n == 'Head': k = 1.0   # dedos e cabeça não esticam
    # estica só entre as pontas do osso; para lá delas só acompanha (o pescoço antigo tinha 2 cm e o novo 8,5: os
    # vértices abaixo dele esticavam x4 e a garganta descia até ao peito)
    loc = tco - a0; t = loc @ ax; Lb = np.linalg.norm(a1 - a0); tc = np.clip(t, 0, Lb)
    loc = loc + ((k - 1) * tc)[:, None] * ax
    X += W[:, i:i + 1] * (loc @ R.T + b0)
print('reesqueletizado: deslocamento médio %.3f m' % np.linalg.norm(X - tco, axis=1).mean())

# ---------- soldar o molde (a importação parte os vértices nas costuras dos UV) ----------
_, solda, inv = np.unique(np.round(tco, 6), axis=0, return_index=True, return_inverse=True)
inv = inv.ravel(); nv = solda.size
x0 = X[solda]; tri = inv[ttri]
Wv = W[solda]
I = np.r_[tri[:, 0], tri[:, 1], tri[:, 2]]; Jx = np.r_[tri[:, 1], tri[:, 2], tri[:, 0]]
A = sp.csr_matrix((np.ones(2 * len(I)), (np.r_[I, Jx], np.r_[Jx, I])), shape=(nv, nv)); A.data[:] = 1
deg = np.asarray(A.sum(1)).ravel()
L = sp.diags(np.ones(nv)) - sp.diags(1 / deg) @ A
LtL = (L.T @ L).tocsc()

def normais(co, tri):
    fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    vn = np.zeros_like(co)
    for k in range(3): np.add.at(vn, tri[:, k], fn)
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)

# ---------- partes ----------
def soma(pref): return sum(Wv[:, B[n]] for n in nomes if any(n.startswith(p) for p in pref))
braco = {l: soma([l + 'Arm', l + 'ForeArm', l + 'Hand']) for l in ('Left', 'Right')}
perna = {l: soma([l + 'UpLeg', l + 'Leg', l + 'Foot', l + 'ToeBase']) for l in ('Left', 'Right')}
cabeca_w = Wv[:, B['Head']]
mao = {l: soma([l + 'Hand']) for l in ('Left', 'Right')}
parte_t = np.zeros(nv, int)            # 0 tronco, 1 braço esq., 2 braço dir., 3 perna esq., 4 perna dir.
parte_t[braco['Left'] > 0.5] = 1; parte_t[braco['Right'] > 0.5] = 2
parte_t[(perna['Left'] > 0.5) & (parte_t == 0)] = 3; parte_t[(perna['Right'] > 0.5) & (parte_t == 0)] = 4
e_mao = (mao['Left'] + mao['Right']) > 0.5

# alvo: amostras densas na superfície, com normais, e a mesma divisão em partes
aco, atri = d['aco'], d['atri']
# a base da cabeça gerada: o pescoço dela é um tubo aberto em baixo. Fundo do tubo em 24 direções à volta do eixo
# do pescoço e um plano z = c0 + c1*y + c2*x por esses pontos
cco, ctri = d['cco'], d['ctri']
tubo = cco[cco[:, 2] < cco[:, 2].min() + 0.12]
cx_, cy_ = tubo[:, 0].mean(), tubo[:, 1].mean()
ang = np.arctan2(tubo[:, 1] - cy_, tubo[:, 0] - cx_)
kb = ((ang + np.pi) / (2 * np.pi) * 24).astype(int) % 24
fundo = np.array([tubo[kb == k][tubo[kb == k][:, 2].argmin()] for k in range(24) if (kb == k).any()])
(c0, c1, c2), *_ = np.linalg.lstsq(np.c_[np.ones(len(fundo)), fundo[:, 1], fundo[:, 0]], fundo[:, 2], rcond=None)
rim = fundo
base_cab = lambda P: c0 + c1 * P[:, 1] + c2 * P[:, 0]
print('base da cabeça: %d vértices no rebordo, z = %.3f %+.2f*y %+.2f*x' % (len(rim), c0, c1, c2))
# o pescoço da cabeça gerada também é alvo do tronco (senão o pescoço do molde não tem onde se agarrar)
cm = (cco[ctri].mean(1)[:, 2] < base_cab(cco[ctri].mean(1)) + 0.06)
# e o corpo gerado à volta do pescoço não conta: foi cortado em V para a cabeça encaixar e o molde caía na cratera
gc = aco[atri].mean(1)
corte_v = (gc[:, 2] > base_cab(gc) - 0.07) & (np.hypot(gc[:, 0] - cx_, gc[:, 1] - cy_) < 0.10)
print('corpo gerado: triângulos do pescoço ignorados', corte_v.sum())
aco = np.concatenate([aco, cco]); atri = np.concatenate([atri[~corte_v], ctri[cm] + len(d['aco'])])
rng = np.random.default_rng(0)
ar = np.linalg.norm(np.cross(aco[atri[:, 1]] - aco[atri[:, 0]], aco[atri[:, 2]] - aco[atri[:, 0]]), axis=1)
fi = rng.choice(len(atri), 400000, p=ar / ar.sum())
r1, r2 = rng.random(len(fi)), rng.random(len(fi)); s1 = np.sqrt(r1)
bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
amo = (aco[atri[fi]] * bc[..., None]).sum(1)
an = normais(aco, atri)
amo_n = (an[atri[fi]] * bc[..., None]).sum(1); amo_n /= np.linalg.norm(amo_n, axis=1, keepdims=True) + 1e-12
# braços do alvo: pela folga entre braço e tronco a cada altura (como no rig), a partir das juntas novas
nh = d['nh']
def lado_braco(P):
    out = np.zeros(len(P), int)
    for l, sg, cod in (('Left', 1.0, 1), ('Right', -1.0, 2)):
        ombro, cot, pulso = nh[B[l + 'Arm']], nh[B[l + 'ForeArm']], nh[B[l + 'Hand']]
        dedos = [nh[B[n]] for n in nomes if n.startswith(l + 'Hand') and n != l + 'Hand']
        fundo = min(p[2] for p in dedos) - 0.03
        axila = ombro[2] - 0.05
        zs = np.arange(fundo, axila, 0.01)
        cz = np.array([pulso[2] - 0.12, pulso[2], cot[2], ombro[2]]); cx = sg * np.array([pulso[0], pulso[0], cot[0], ombro[0]])
        thr = np.full(len(zs), np.nan)
        for k, z in enumerate(zs):
            xs = sg * aco[(aco[:, 2] >= z - 0.01) & (aco[:, 2] < z + 0.01), 0]
            eixo = np.interp(z, cz, cx)
            b = np.zeros(80, bool); xs = xs[(xs > 0) & (xs < 0.8)]; b[(xs / 0.01).astype(int)] = True
            cand = [(i + 0.5) * 0.01 for i in np.nonzero(~b)[0] if eixo - 0.085 < (i + 0.5) * 0.01 < eixo - 0.015 and b[:i].any()]
            if cand: thr[k] = min(cand, key=lambda x: abs(x - (eixo - 0.05)))
        ok = ~np.isnan(thr); thr = np.interp(zs, zs[ok], thr[ok])
        thr = np.array([np.median(thr[max(0, k - 4):k + 5]) for k in range(len(thr))])
        lim = np.interp(P[:, 2], zs, thr)
        sel = (sg * P[:, 0] > 0) & (P[:, 2] >= zs[0]) & (P[:, 2] < axila) & (sg * P[:, 0] > lim)
        # acima da axila, o braço é o que está para fora do ombro
        sel |= (sg * P[:, 0] > sg * ombro[0] + 0.02) & (P[:, 2] >= axila) & (P[:, 2] < ombro[2] + 0.1)
        out[sel] = cod
    return out
parte_a = lado_braco(amo)
anca_z = (nh[B['LeftUpLeg']][2] + nh[B['RightUpLeg']][2]) / 2
virilha = amo[:, 2] < anca_z + 0.02
parte_a[(parte_a == 0) & virilha & (amo[:, 0] > 0)] = 3
parte_a[(parte_a == 0) & virilha & (amo[:, 0] <= 0)] = 4
# o tronco do molde pode usar tronco e pernas do alvo (anca); pernas do molde: a sua perna ou o tronco
pode = {0: [0, 3, 4], 1: [1], 2: [2], 3: [3, 0], 4: [4, 0]}
arv = {p: (cKDTree(amo[np.isin(parte_a, v)]), np.nonzero(np.isin(parte_a, v))[0]) for p, v in pode.items()}
print('alvo: amostras por parte', np.bincount(parte_a), '  molde:', np.bincount(parte_t), 'mãos', e_mao.sum())

# ---------- 2. registo não rígido ----------
# tronco: os ossos da coluna e dos ombros esticam de maneira diferente e a mistura dos pesos faz pregas (peito, por
# baixo da barriga). Alisa-se o deslocamento (não a forma): o molde guarda os pormenores e perde as pregas.
tco_s = tco[solda]
Dsp = x0 - tco_s
tronco_v = (parte_t == 0).astype(float)[:, None]
An = sp.diags(1 / deg) @ A
for _ in range(int(os.environ.get('ALISA_D', '150'))): Dsp = Dsp + 0.7 * tronco_v * (An @ Dsp - Dsp)
x0 = tco_s + Dsp
# pescoço: os pesos misturam a cabeça (que não estica) e o pescoço (que estica x4) e o molde fica com pregas por
# baixo do queixo. Alisa-se essa zona antes do registo (e é essa forma lisa que o laplaciano guarda).
zona_p = ((Wv[:, B['Neck']] + cabeca_w) > 0.05) & (x0[:, 2] < base_cab(x0) + 0.08)
mz = zona_p.astype(float)
for _ in range(4): mz = np.maximum(mz, (A @ mz > 0).astype(float) * 0.5 * mz.max())
mz = np.clip(mz, 0, 1)[:, None]
for _ in range(60): x0 = x0 * (1 - 0.6 * mz) + (An @ x0) * 0.6 * mz
print('pescoço alisado: %d vértices' % zona_p.sum())
x = x0.copy()
peso_base = np.ones(nv)
peso_base[e_mao] = 0.0                  # o alvo tem as mãos em bloco: as do molde ficam com a sua forma
# o antebraço do alvo é grosso até ao pulso (os braços gerados são blocos) e a mão do molde é fina: na metade de baixo
# do antebraço o alvo vai perdendo força e o molde afina sozinho até ao pulso (sem degrau nem anel)
for l in ('Left', 'Right'):
    a_, b_ = nh[B[l + 'ForeArm']], nh[B[l + 'Hand']]
    t_ = ((x0 - a_) @ (b_ - a_)) / ((b_ - a_) @ (b_ - a_))
    do_lado = parte_t == (1 if l == 'Left' else 2)
    peso_base[do_lado] *= np.clip((float(os.environ.get('PULSO_T', '0.8')) - t_[do_lado]) / 0.6, 0, 1)
ancora_w = np.where(np.isin(parte_t, [1, 2]), float(os.environ.get('ANCORA', '0.3')) * (1 - peso_base), 0.0)
peso_base[cabeca_w > 0.6] = 0.0         # a cabeça é a gerada
topo_corpo = aco[:, 2].max()
for alfa, voltas in [(a_, v_) for a_, v_ in ((40, 3), (15, 3), (6, 3), (3, 4), (1.5, 4)) if a_ >= float(os.environ.get("ALFA_MIN", "3"))]:
    for _ in range(voltas):
        vn = normais(x, tri)
        alvo_p = np.zeros_like(x); w = np.zeros(nv)
        for p, (t, idx) in arv.items():
            s = np.nonzero(parte_t == p)[0]
            dist, j = t.query(x[s], k=8)
            j = idx[j]
            # escolhe o vizinho com normal compatível mais perto
            ok = (amo_n[j] * vn[s][:, None]).sum(-1) > float(os.environ.get("COMPAT", "0.5"))
            dist = np.where(ok, dist, np.inf); kk = dist.argmin(1)
            jj = j[np.arange(len(s)), kk]; dd = dist[np.arange(len(s)), kk]
            # ponto no plano tangente do alvo (desliza ao longo da superfície)
            q = amo[jj]; nq = amo_n[jj]
            proj = x[s] - ((x[s] - q) * nq).sum(1, keepdims=True) * nq
            val = np.isfinite(dd) & (dd < 0.08)
            alvo_p[s[val]] = proj[val]; w[s[val]] = peso_base[s[val]] * np.exp(-(dd[val] / 0.05) ** 2)
        # termo inverso: amostras do alvo puxam o vértice do molde mais perto (barriga, nádegas que o molde não tem)
        tv = cKDTree(x)
        dist, j = tv.query(amo[::4])
        okr = (dist < 0.06) & (peso_base[j] > 0) & (np.isin(parte_a[::4], [0, 3, 4]) | (parte_a[::4] == parte_t[j]))
        acc = np.zeros_like(x); cnt = np.zeros(nv)
        np.add.at(acc, j[okr], amo[::4][okr]); np.add.at(cnt, j[okr], 1)
        tem = cnt > 0
        alvo_p[tem] = (alvo_p[tem] * w[tem, None] + acc[tem] / cnt[tem, None] * 0.5) / (w[tem, None] + 0.5)
        w[tem] = w[tem] + 0.5
        # braços onde o alvo perdeu força (fim do antebraço, mãos): presos de leve à forma do molde no esqueleto novo;
        # soltos, o laplaciano prolongava o deslocamento em linha reta e a mão fugia 15 cm
        anc = ancora_w
        alvo_p = (alvo_p * w[:, None] + x0 * anc[:, None]) / np.maximum(w + anc, 1e-9)[:, None]
        w = w + anc
        M = alfa * LtL + sp.diags(w)
        rhs = alfa * (LtL @ x0) + w[:, None] * alvo_p
        fac = spl.factorized(M.tocsc())
        x = np.stack([fac(rhs[:, k]) for k in range(3)], 1)
    dist, _ = cKDTree(amo).query(x[peso_base > 0])
    print(f'alfa {alfa}: distância ao alvo mediana {np.median(dist) * 1000:.1f} mm, p95 {np.percentile(dist, 95) * 1000:.1f} mm')

# covas e pregas que sobram no tronco (o umbigo do molde ficava no cós; as pregas do peito): alisam-se só essas
vn = normais(x, tri)
curv = ((An @ x - x) * vn).sum(1)
ct = np.abs(curv[parte_t == 0]); print('curvatura do tronco p50 %.4f p95 %.4f p99 %.4f' % tuple(np.percentile(ct, [50, 95, 99])))
cova = (parte_t == 0) & (np.abs(curv) > np.percentile(ct, float(os.environ.get('CURV_P', '98'))))
mz = cova.astype(float)
for _ in range(1): mz = np.maximum(mz, np.minimum(1, A @ mz) * 0.7)
mz = mz[:, None]
for _ in range(12): x = x * (1 - 0.6 * mz) + (An @ x) * 0.6 * mz
# o umbigo do molde não é o da fotografia (o da foto vem na textura): tira-se a cova
zh = nh[B['Hips']][2]
umb = (parte_t == 0) & (np.abs(x[:, 0]) < 0.04) & (x[:, 1] < -0.05) & (x[:, 2] > zh - 0.02) & (x[:, 2] < zh + 0.16)
mu = umb.astype(float)[:, None]
for _ in range(30): x = x * (1 - 0.6 * mu) + (An @ x) * 0.6 * mu
print('umbigo: %d vértices' % umb.sum())
# antebraço e mão: o registo acaba no pulso (as mãos do alvo estão em bloco) e o antebraço gordo do alvo terminava
# num degrau antes da mão fina do molde. O deslocamento do registo alisa-se do cotovelo aos dedos: afina sem degrau.
Wsd = W[solda]
ant_m = sum(Wsd[:, B[n]] for n in nomes if n.replace('Left', '').replace('Right', '').startswith(('ForeArm', 'Hand')))
zona_a = np.clip((ant_m - 0.2) / 0.5, 0, 1)[:, None]
Da = x - x0
for _ in range(int(os.environ.get('ALISA_ANTEBRACO', '0'))): Da = Da + 0.7 * zona_a * (An @ Da - Da)
x = x0 + Da
print('antebraço: deslocamento alisado em %d vértices' % (zona_a[:, 0] > 0.05).sum())
# peito: o mamilo e a prega por baixo do peito do molde não coincidem com os da foto; a projeção estica-os numa
# crista com sombra. Alisamento de Taubin (não encolhe) numa zona suave à frente do peito.
PZ = [float(v) for v in os.environ.get('PEITO_Z', '1.02,1.27').split(',')]
def rampa(v, a, b, m): return np.clip((v - a) / m, 0, 1) * np.clip((b - v) / m, 0, 1)
mp = (parte_t == 0) * rampa(x[:, 2], PZ[0], PZ[1], 0.04) * rampa(x[:, 0], -0.24, 0.24, 0.05) * np.clip((-x[:, 1] - 0.02) / 0.04, 0, 1)
mp = mp[:, None]
for _ in range(int(os.environ.get('PEITO_IT', '40'))):
    x = x + 0.5 * mp * (An @ x - x)
    x = x - 0.53 * mp * (An @ x - x)
print('peito alisado: %d vértices' % (mp[:, 0] > 0.05).sum())
# pulso: o antebraço (do alvo) acabava num rebordo por cima da mão (do molde), uma linha de luva. Taubin numa faixa
# à volta do pulso (onde o peso passa do antebraço para a mão, mais uns anéis para cada lado; os dedos não)
fa_w = Wsd[:, B['LeftForeArm']] + Wsd[:, B['RightForeArm']]
mao_w = Wsd[:, B['LeftHand']] + Wsd[:, B['RightHand']]
dedo_w = sum(Wsd[:, B[n]] for n in nomes if n.startswith(('LeftHand', 'RightHand')) and n not in ('LeftHand', 'RightHand'))
mw = ((fa_w > 0.02) & (mao_w > 0.02)).astype(float)
for _ in range(int(os.environ.get('PULSO_ANEIS', '4'))): mw = np.maximum(mw, np.minimum(1, A @ mw))
for _ in range(2): mw = An @ mw
mw = (mw * np.clip(1 - dedo_w / 0.3, 0, 1))[:, None]
for _ in range(int(os.environ.get('PULSO_IT', '30'))):
    x = x + 0.5 * mw * (An @ x - x)
    x = x - 0.53 * mw * (An @ x - x)
print('pulso alisado: %d vértices' % (mw[:, 0] > 0.05).sum())
print('covas alisadas: %d vértices, zona %d' % (cova.sum(), (mz > 0.05).sum()))

# ---------- 3. cortar a cabeça do molde ----------
# corte paralelo à base da cabeça gerada, um pouco acima dela: o rebordo do molde fica escondido dentro do pescoço da
# cabeça; nessa faixa o molde recua uns milímetros para dentro, para as duas superfícies não lutarem.
FOLGA = 0.025
acima = x[:, 2] - base_cab(x)
fora = acima > FOLGA
vn = normais(x, tri)
faixa = np.clip((acima + 0.01) / 0.02, 0, 1)
x = x - (0.005 * faixa)[:, None] * vn
co_full = x[inv]                                # volta à ordem original (com as costuras)
fora_full = fora[inv]
manter = ~fora_full[ttri].any(1)
# só a peça principal (pedaços soltos do crânio do molde que ficaram abaixo do corte saem)
import scipy.sparse.csgraph as csg
tk = inv[ttri[manter]]
G = sp.csr_matrix((np.ones(3 * len(tk)), (np.r_[tk[:, 0], tk[:, 1], tk[:, 2]], np.r_[tk[:, 1], tk[:, 2], tk[:, 0]])), shape=(nv, nv))
_, comp = csg.connected_components(G, directed=False)
cm_ = comp[tk[:, 0]]; principal = np.bincount(cm_).argmax()
idx_m = np.nonzero(manter)[0]; manter[idx_m[cm_ != principal]] = False
fora_full = fora_full | (comp[inv] != principal)
print('triângulos do molde', len(ttri), '-> sem a cabeça', manter.sum())
S, base = float(d['S']), float(d['base'])
np.savez(saida + '_molde.npz', co=co_full, tri=ttri[manter], tuv=d['ttuv'][manter], fora=fora_full)
# formato do pintar.py (unidades da malha gerada)
def para_malha(p): return np.stack([p[:, 0] / S, p[:, 1] / S, p[:, 2] / S + base], 1)
usados = np.unique(ttri[manter]); nova = np.full(len(co_full), -1); nova[usados] = np.arange(len(usados))
# para pintar, o molde é subdividido (só pontos médios: a superfície e os UV são os mesmos), para a fronteira
# pele/calção não seguir as arestas grossas do molde (fazia degraus na cintura)
def subdividir(co, tri, tuv, extra):
    ar = np.sort(np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]], axis=1)
    ue, ie = np.unique(ar, axis=0, return_inverse=True); ie = ie.ravel().reshape(3, -1).T + len(co)
    co2 = np.r_[co, (co[ue[:, 0]] + co[ue[:, 1]]) / 2]; ex2 = np.r_[extra, (extra[ue[:, 0]] + extra[ue[:, 1]]) / 2]
    a, b, c = tri.T; ab, bc_, ca = ie.T
    tri2 = np.concatenate([np.c_[a, ab, ca], np.c_[ab, b, bc_], np.c_[ca, bc_, c], np.c_[ab, bc_, ca]])
    ua, ub, uc = tuv[:, 0], tuv[:, 1], tuv[:, 2]; uab, ubc, uca = (ua + ub) / 2, (ub + uc) / 2, (uc + ua) / 2
    tuv2 = np.concatenate([np.stack([ua, uab, uca], 1), np.stack([uab, ub, ubc], 1), np.stack([uca, ubc, uc], 1), np.stack([uab, ubc, uca], 1)])
    return co2, tri2, tuv2, ex2
# as mãos do molde não são as das fotos; o braço pelos pesos (o cilindro à volta do osso apanhava o peito)
ext = np.c_[mao['Left'] + mao['Right'], braco['Left'] + braco['Right']][inv][usados]
pc, pt, pu, pm = co_full[usados], nova[ttri[manter]], d['ttuv'][manter], ext
for _ in range(int(os.environ.get('SUBDIV', '1'))): pc, pt, pu, pm = subdividir(pc, pt, pu, pm)
np.savez(saida + '_corpo.npz', co=para_malha(pc).astype(np.float32), tri=pt.astype(np.int32), tuv=pu.astype(np.float32), mao=pm[:, 0].astype(np.float32), braco=pm[:, 1].astype(np.float32))
print('para pintar: %d vértices, %d triângulos' % (len(pc), len(pt)))
c = np.load(dec_cab + '_cabeca.npz')
np.savez(saida + '_cabeca.npz', co=c['co'], tri=c['tri'], tuv=c['tuv'])
print('gravado', saida)
