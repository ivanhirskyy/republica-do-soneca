# Modelo limpo, passo 3: o humano base toma a forma do alvo, cabeça incluída.
# 1) segue o esqueleto novo pelos pesos (como o molde_ajustar);
# 2) cabeça: semelhança (escala, rotação, posição) que leva os marcos da cara do MakeHuman aos do alvo (mediapipe,
#    limpo_marcos.py) e depois uma deformação suave (thin plate) para os marcos coincidirem;
# 3) registo não rígido contra a superfície do alvo, com os marcos da cara presos. A frente da cara fica como a
#    deformação a deixou (no alvo os olhos e a boca são só pintura), as orelhas puxam pouco, as mãos não puxam (as do
#    alvo são blocos) e o interior da boca e das narinas segue a pele à volta;
# 4) olhos e dentes (peças à parte) acompanham a cara: translação e escala.
# uso: python limpo_ajustar.py entrada.npz marcos_mh.npz marcos_alvo.npz saida.npz
import sys, os, json, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator

d = dict(np.load(sys.argv[1])); mh_m = np.load(sys.argv[2]); al_m = np.load(sys.argv[3]); saida = sys.argv[4]
env = lambda k, v: float(os.environ.get(k, v))
nomes = [str(n) for n in d['nomes']]; B = {n: i for i, n in enumerate(nomes)}
tco, ttri, W = d['tco'], d['ttri'], d['W']
W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
xn = [str(n) for n in d['xnomes']]; Xg = d['X']
col = lambda n: Xg[:, xn.index(n)]
S, base = float(d['S']), float(d['base'])
nv = len(tco)
corpo = col('p:corpo') > 0.5
pecas = {n: np.nonzero(col(n) > 0.5)[0] for n in ('p:olho.L', 'p:olho.R', 'p:dentes_cima', 'p:dentes_baixo')}

# ---------- 1. reesqueletizar ----------
def rot(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    if np.linalg.norm(v) < 1e-9: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
x = np.zeros_like(tco)
for i, n in enumerate(nomes):
    if not W[:, i].any(): continue
    a0, a1, b0, b1 = d['vh'][i], d['vt'][i], d['nh'][i], d['nt'][i]
    R = rot(a1 - a0, b1 - b0); ax = (a1 - a0) / np.linalg.norm(a1 - a0)
    k = np.linalg.norm(b1 - b0) / np.linalg.norm(a1 - a0)
    if (n.startswith(('LeftHand', 'RightHand')) and n not in ('LeftHand', 'RightHand')) or n == 'Head': k = 1.0
    loc = tco - a0; t = loc @ ax; Lb = np.linalg.norm(a1 - a0); tc = np.clip(t, 0, Lb)
    loc = loc + ((k - 1) * tc)[:, None] * ax
    x += W[:, i:i + 1] * (loc @ R.T + b0)
print('reesqueletizado: deslocamento médio %.3f m' % np.linalg.norm(x - tco, axis=1).mean())

# ---------- marcos da cara ----------
# do MakeHuman: o vértice da cara mais perto de cada marco (as coordenadas do render são as do humano base)
cara_idx = np.nonzero(corpo & (W[:, B['Head']] > 0.5))[0]
# (o render do humano base leva os olhos e os dentes: um raio entre as pálpebras ou os lábios bate no globo ou nos
# dentes, perto da beira, e não no fundo da órbita ou da garganta; o que mesmo assim fica longe da pele sai, e a íris
# (468+) é do globo, não da pele)
mh_p = np.nan_to_num(mh_m['p'], nan=1e3)
dl, j = cKDTree(tco[cara_idx]).query(mh_p)
lm_v = cara_idx[j]
lm_t = al_m['p'] * np.array([S, S, S]) - np.array([0, 0, base * S])
ok = ~np.isnan(lm_t[:, 0]) & ~np.isnan(mh_m['p'][:, 0]) & (dl < env('MARCO_LONGE', '0.006')) & (np.arange(len(dl)) < 468)
print('marcos válidos', ok.sum())
# óculos escuros no alvo (o Personaije): os marcos dos olhos e da cana do nariz caem nas lentes, 1 a 2 cm à frente da
# cara. OCULOS (m, meia largura da faixa dos olhos) faz com que lá só contem de lado (x, z): ficam fora da semelhança e
# a profundidade é a do MakeHuman já encaixado
vidro = np.zeros(len(ok), bool)
if env('OCULOS', '0') > 0:
    ez = json.loads(str(d['marcos']))['joint-l-eye'][2]; pv = tco[lm_v]
    vidro = ok & (np.abs(pv[:, 0]) < env('OCULOS', '0')) & (np.abs(pv[:, 2] - ez) < env('OCULOS_Z', '0.022'))
    print('marcos nas lentes (só x, z):', vidro.sum())
# FOLHA (limpo_folha.py): a profundidade dos marcos das lentes vem de uma folha de vistas sem óculos (triangulada).
# A folha leva-se para o alvo pelos outros marcos (semelhança e mais uma escala só na profundidade, que a triangulação
# com rotações aproximadas não fixa bem). Os marcos de lado (x, z) continuam os do alvo (são os que batem com a cor);
# da folha conta a diferença de profundidade para o MakeHuman encaixado, alisada pela malha do mediapipe, a zero na
# orla da zona e limitada (a triangulação de um marco solto é ruidosa: dava caroços e um bico na têmpora).
dy_folha = None
if os.environ.get('FOLHA') and vidro.any():
    fz = np.load(os.environ['FOLHA']); Pf = fz['P']; Pf = np.r_[Pf, np.zeros((len(ok) - len(Pf), 3))]   # sem a íris (468+)
    m_ = ok & ~vidro
    A_ = Pf[m_]; Bq = lm_t[m_]
    for _ in range(10):   # alterna: semelhança (com A_ já escalado em y) e a escala em y
        ma, mb = A_.mean(0), Bq.mean(0)
        U_, s_, Vt = np.linalg.svd((Bq - mb).T @ (A_ - ma))
        Rf = U_ @ np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt))]) @ Vt; ef = s_.sum() / ((A_ - ma) ** 2).sum()
        Y = ((Bq - mb) @ Rf / ef)
        Pc = Pf[m_] - Pf[m_].mean(0)
        ey = float((Y[:, 1] * Pc[:, 1]).sum() / (Pc[:, 1] ** 2).sum())
        A_ = Pf[m_] * np.array([1, ey, 1])
    Tf = lambda p: ((p * np.array([1, ey, 1])) - ma) @ Rf.T * ef + mb
    err = np.linalg.norm(Tf(Pf[m_]) - lm_t[m_], axis=1)
    print('folha: escala em y %.2f, erro nos outros marcos %.1f mm' % (ey, err.mean() * 1000))
    y_folha = Tf(Pf)[:, 1]
    # o contorno das pálpebras (a abertura do olho): a forma vem da folha, à volta do centro que o alvo dá
    for cont in ([33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
                 [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]):
        cont = [i for i in cont if vidro[i]]
        if len(cont) < 10: continue
        pf_ = Tf(Pf[cont]); c_al = lm_t[cont].mean(0); c_f = pf_.mean(0)
        a_al = np.ptp(lm_t[cont][:, [0, 2]], 0); a_f = np.ptp(pf_[:, [0, 2]], 0)
        print('folha: olho de %.1f x %.1f mm (no alvo %.1f x %.1f)' % (*(a_f * 1000), *(a_al * 1000)))
        lm_t[cont, 0] = c_al[0] + (pf_[:, 0] - c_f[0]) * env('FOLHA_OLHO', '1')
        lm_t[cont, 2] = c_al[2] + (pf_[:, 2] - c_f[2]) * env('FOLHA_OLHO', '1')
    # vizinhos na malha do mediapipe
    viz_f = [set() for _ in range(len(ok))]
    for t_ in fz['tris']:
        for a_ in t_:
            viz_f[a_] |= set(int(b_) for b_ in t_ if b_ != a_)
# FOLHA_TUDO: a cara inteira vem da folha (a cabeça gerada é uma versão mais gorda dele e não se parecia): todos os
# marcos passam a ser os da folha, menos o contorno da cara (é a silhueta; trata-o o casco, FOLHA_FORMA)
if os.environ.get('FOLHA_TUDO') and dy_folha is None and os.environ.get('FOLHA') and 'Tf' in dir():
    OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149,
            150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
    # a profundidade triangulada de cada marco é ruidosa (caroços na cara): Taubin só em y pela malha do mediapipe
    Q_ = Tf(Pf[:468]); y_ = Q_[:, 1].copy()
    nb_ = [np.array(sorted(viz_f[i]), int) for i in range(468)]
    lap = lambda v: np.array([v[n_].mean() - v[i] if len(n_) else 0.0 for i, n_ in enumerate(nb_)])
    for _ in range(int(env('FOLHA_TUDO_ALISA', '10'))):
        y_ = y_ + 0.5 * lap(y_); y_ = y_ - 0.53 * lap(y_)
    print('folha: profundidade alisada, mudou %.1f mm (máx %.1f)' % (np.abs(y_ - Q_[:, 1]).mean() * 1000, np.abs(y_ - Q_[:, 1]).max() * 1000))
    Q_[:, 1] = y_
    lm_t[:468] = Q_; ok[OVAL] = False; vidro[:] = False
    print('folha: a cara toda da folha (%d marcos)' % ok.sum())

# ---------- por dentro: boca e órbitas ----------
# vértices da cabeça cuja normal (no humano base) volta a bater na própria cabeça: o interior da boca, das narinas e
# das órbitas. No alvo não há nada disto (é uma superfície pintada): não puxam no registo, seguem os vizinhos.
def normais(co, tri):
    fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    vn = np.zeros_like(co)
    for k in range(3): np.add.at(vn, tri[:, k], fn)
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)
def dentro_mask():
    cab = corpo & (W[:, B['Head']] > 0.3)
    tc = ttri[cab[ttri].all(1) & corpo[ttri].all(1)]
    vn = normais(tco, ttri[corpo[ttri].all(1)])
    A0, A1, A2 = tco[tc[:, 0]], tco[tc[:, 1]], tco[tc[:, 2]]
    e1, e2 = A1 - A0, A2 - A0
    out = np.zeros(nv, bool)
    for i in np.nonzero(cab)[0]:
        o = tco[i] + vn[i] * 1e-4; dv = vn[i]
        pv = np.cross(dv, e2); det = (e1 * pv).sum(1)
        okd = np.abs(det) > 1e-12; inv = 1 / np.where(okd, det, 1)
        tv = o - A0; u = (tv * pv).sum(1) * inv
        qv = np.cross(tv, e1); v = (qv @ dv) * inv; t = (e2 * qv).sum(1) * inv
        hit = okd & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-4) & (t < 0.06)
        out[i] = hit.any()
    return out
dentro = dentro_mask()
print('vértices por dentro (boca, narinas, órbitas):', dentro.sum())

# ---------- 2. cabeça: semelhança e deformação ----------
h_w = np.clip(W[:, B['Head']] + 0.5 * W[:, B['Neck']], 0, 1)
P, Q = x[lm_v[ok & ~vidro]], lm_t[ok & ~vidro]
mp_, mq = P.mean(0), Q.mean(0)
U_, s_, Vt = np.linalg.svd((Q - mq).T @ (P - mp_))
Rh = U_ @ np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt))]) @ Vt
esc = s_.sum() / ((P - mp_) ** 2).sum()
sim = lambda p: (p - mp_) @ Rh.T * esc + mq
from scipy.spatial.transform import Rotation as _R
print('cabeça: rotação (graus, x y z)', np.round(np.degrees(_R.from_matrix(Rh).as_rotvec()), 1))
print('cabeça: escala %.3f, rotação %.1f°, deslocação %.3f m' % (esc, np.degrees(np.arccos(np.clip((np.trace(Rh) - 1) / 2, -1, 1))), np.linalg.norm(mq - mp_)))
x = x + h_w[:, None] * (sim(x) - x)
lm_t[vidro, 1] = x[lm_v[vidro], 1]
if os.environ.get('FOLHA') and vidro.any():
    dy = np.where(vidro, y_folha - x[lm_v, 1], 0.0)
    print('folha: diferença de profundidade para o MakeHuman: mediana %.1f mm' % (np.median(dy[vidro]) * 1000))
    if not env('FOLHA_NIVEL', '1'): dy -= np.median(dy[vidro])   # FOLHA_NIVEL=0: o nível do MakeHuman, da folha só o relevo
    for _ in range(int(env('FOLHA_ALISA', '6'))):
        dy = np.array([np.mean([dy[j] for j in viz_f[i]] + [dy[i]]) if vidro[i] and viz_f[i] else 0.0 for i in range(len(dy))])
    dy = np.clip(dy, -env('FOLHA_MAX', '0.008'), env('FOLHA_MAX', '0.008')) * env('FOLHA_Y', '1')
    lm_t[vidro, 1] += dy[vidro]
    print('folha: relevo dos olhos de %.1f a %.1f mm (+ = para dentro)' % (dy[vidro].min() * 1000, dy[vidro].max() * 1000))
# deformação suave da cara (só onde a cabeça manda; desaparece longe dos marcos)
G = x[lm_v[ok]]
rbf = RBFInterpolator(G, lm_t[ok] - G, kernel='thin_plate_spline', smoothing=env('SUAVE', '1e-4'), degree=1)
print('marcos antes da deformação: erro médio %.1f mm' % (np.linalg.norm(lm_t[ok] - G, axis=1).mean() * 1000))
dist_lm, _ = cKDTree(G).query(x)
fall = h_w * np.exp(-(dist_lm / env('ALCANCE', '0.035')) ** 2)
cab_v = np.nonzero(fall > 1e-3)[0]
x0w = x.copy()
x[cab_v] += fall[cab_v, None] * rbf(x[cab_v])
print('marcos depois da deformação: erro médio %.1f mm' % (np.linalg.norm(lm_t[ok] - x[lm_v[ok]], axis=1).mean() * 1000))
if os.environ.get('ETAPA') == 'deformar':   # depuração: grava a malha só com a deformação pelos marcos
    np.savez(saida, co=x, tri=ttri, tuv=d['ttuv'], corpo=corpo, marcos=d['marcos'], S=S, base=base); sys.exit('parado depois da deformação')

# ---------- 3. registo não rígido (só o corpo; as peças vêm depois) ----------
iv = np.nonzero(corpo)[0]; nb = len(iv)
mapa = np.full(nv, -1); mapa[iv] = np.arange(nb)
tri = mapa[ttri[corpo[ttri].all(1)]]
I = np.r_[tri[:, 0], tri[:, 1], tri[:, 2]]; Jx = np.r_[tri[:, 1], tri[:, 2], tri[:, 0]]
A = sp.csr_matrix((np.ones(2 * len(I)), (np.r_[I, Jx], np.r_[Jx, I])), shape=(nb, nb)); A.data[:] = 1
deg = np.asarray(A.sum(1)).ravel()
L = sp.diags(np.ones(nb)) - sp.diags(1 / deg) @ A
LtL = (L.T @ L).tocsc()
An = sp.diags(1 / deg) @ A

Wb = W[iv]
def soma(pref): return sum(Wb[:, B[n]] for n in nomes if any(n.startswith(p) for p in pref))
braco = {l: soma([l + 'Arm', l + 'ForeArm', l + 'Hand']) for l in ('Left', 'Right')}
perna = {l: soma([l + 'UpLeg', l + 'Leg', l + 'Foot', l + 'ToeBase']) for l in ('Left', 'Right')}
mao = soma(['LeftHand', 'RightHand'])
parte_t = np.zeros(nb, int)            # 0 tronco, 1/2 braços, 3/4 pernas, 5 cabeça
parte_t[braco['Left'] > 0.5] = 1; parte_t[braco['Right'] > 0.5] = 2
parte_t[(perna['Left'] > 0.5) & (parte_t == 0)] = 3; parte_t[(perna['Right'] > 0.5) & (parte_t == 0)] = 4
parte_t[(h_w[iv] > 0.5) & (parte_t == 0)] = 5

# alvo: amostras na superfície (corpo e cabeça), com normais
aco, atri, cco, ctri = d['aco'], d['atri'], d['cco'], d['ctri']
# o corpo alvo à volta do pescoço foi cortado para a cabeça encaixar: dentro do tubo do pescoço da cabeça não conta
tubo = cco[cco[:, 2] < cco[:, 2].min() + 0.12]
cx_, cy_ = tubo[:, 0].mean(), tubo[:, 1].mean(); zc = cco[:, 2].min()
gc = aco[atri].mean(1)
corte = (gc[:, 2] > zc - 0.07) & (np.hypot(gc[:, 0] - cx_, gc[:, 1] - cy_) < 0.10)
# as bordas abertas (o rebordo do corte do corpo e o fundo do pescoço da cabeça) saem para fora da pele: perto delas o
# alvo não conta (BORDA, m; no Personaije o rebordo do corpo fazia um espigão na nuca)
def perto_borda(co_, tri_, r):
    if r <= 0: return np.zeros(len(tri_), bool)
    e = np.sort(np.r_[tri_[:, [0, 1]], tri_[:, [1, 2]], tri_[:, [2, 0]]], 1)
    u, c = np.unique(e, axis=0, return_counts=True); bv = np.unique(u[c == 1])
    if not len(bv): return np.zeros(len(tri_), bool)
    return cKDTree(co_[bv]).query(co_[tri_].mean(1))[0] < r
# (na cabeça só no fundo do pescoço: a malha gerada da cabeça tem buraquinhos por todo o lado)
usa_a = ~corte & ~perto_borda(aco, atri, env('BORDA', '0'))
usa_c = ~(perto_borda(cco, ctri, env('BORDA', '0')) & (cco[ctri].mean(1)[:, 2] < cco[:, 2].min() + 0.04))
print('alvo: triângulos fora por estarem na borda', int((~corte).sum() - usa_a.sum()), int((~usa_c).sum()))
todos = np.concatenate([aco, cco]); ttodos = np.concatenate([atri[usa_a], ctri[usa_c] + len(aco)])
e_cab = np.r_[np.zeros(usa_a.sum(), bool), np.ones(usa_c.sum(), bool)]
rng = np.random.default_rng(0)
ar = np.linalg.norm(np.cross(todos[ttodos[:, 1]] - todos[ttodos[:, 0]], todos[ttodos[:, 2]] - todos[ttodos[:, 0]]), axis=1)
fi = rng.choice(len(ttodos), 400000, p=ar / ar.sum())
r1, r2 = rng.random(len(fi)), rng.random(len(fi)); s1 = np.sqrt(r1)
bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
amo = (todos[ttodos[fi]] * bc[..., None]).sum(1)
an = normais(todos, ttodos)
amo_n = (an[ttodos[fi]] * bc[..., None]).sum(1); amo_n /= np.linalg.norm(amo_n, axis=1, keepdims=True) + 1e-12
# partes do alvo: braços pela distância ao osso (os do alvo estão afastados do corpo), pernas abaixo da virilha,
# cabeça a malha da cabeça
nh = d['nh']
def dist_seg(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
parte_a = np.zeros(len(amo), int)
for l, cod in (('Left', 1), ('Right', 2)):
    dd = np.minimum(dist_seg(amo, nh[B[l + 'Arm']], nh[B[l + 'ForeArm']]), dist_seg(amo, nh[B[l + 'ForeArm']], nh[B[l + 'Hand']]) * 0.9)
    dt = np.minimum(dist_seg(amo, nh[B['Hips']], nh[B['Neck']]), 1)
    parte_a[(dd < 0.11) & (dd < dt * 0.8)] = cod
anca_z = (nh[B['LeftUpLeg']][2] + nh[B['RightUpLeg']][2]) / 2
vir = (parte_a == 0) & (amo[:, 2] < anca_z + 0.02)
parte_a[vir & (amo[:, 0] > 0)] = 3; parte_a[vir & (amo[:, 0] <= 0)] = 4
parte_a[e_cab[fi] & (amo[:, 2] > nh[B['Neck']][2] + 0.02)] = 5
pode = {0: [0, 3, 4, 5], 1: [1], 2: [2], 3: [3, 0], 4: [4, 0], 5: [5, 0]}
arv = {p: (cKDTree(amo[np.isin(parte_a, v)]), np.nonzero(np.isin(parte_a, v))[0]) for p, v in pode.items()}
print('alvo: amostras por parte', np.bincount(parte_a), ' humano:', np.bincount(parte_t))

xb0 = x[iv].copy()
# o tronco: o deslocamento do reesqueletizado alisado (sem pregas da mistura de ossos)
Dsp = xb0 - tco[iv]
tr = (parte_t == 0).astype(float)[:, None]
for _ in range(int(env('ALISA_D', '150'))): Dsp = Dsp + 0.7 * tr * (An @ Dsp - Dsp)
# a passagem da cabeça (com a semelhança, que a aumenta) para o pescoço (sem ela): com ALISA_PESCOCO o deslocamento
# alisa-se lá também (sem isso, numa cabeça muito aumentada, a base do occipital fazia uma aba na nuca)
if env('ALISA_PESCOCO', '0') > 0:
    hb = h_w[iv]; tp = ((hb > 0.02) & (hb < 0.98)).astype(float)
    for _ in range(3): tp = np.maximum(tp, np.minimum(1, An @ tp))
    for _ in range(int(env('ALISA_PESCOCO', '0'))): Dsp = Dsp + 0.7 * tp[:, None] * (An @ Dsp - Dsp)
xb0 = tco[iv] + Dsp
xb = xb0.copy()
if os.environ.get('ETAPA') == 'xb0':   # depuração: grava o ponto de partida do registo
    x[iv] = xb0; np.savez(saida, co=x, tri=ttri, tuv=d['ttuv'], corpo=corpo, marcos=d['marcos'], S=S, base=base); sys.exit('parado antes do registo')
peso = np.ones(nb)
peso[mao > 0.5] = 0.0
for l in ('Left', 'Right'):
    a_, b_ = nh[B[l + 'ForeArm']], nh[B[l + 'Hand']]
    t_ = ((xb0 - a_) @ (b_ - a_)) / ((b_ - a_) @ (b_ - a_))
    lado = parte_t == (1 if l == 'Left' else 2)
    peso[lado] *= np.clip((env('PULSO_T', '0.8') - t_[lado]) / 0.6, 0, 1)
# cara: perto dos olhos e da boca o alvo é só pintura; orelhas do alvo são placas
olhos_c = [np.array(json.loads(str(d['marcos']))[k]) for k in ('joint-l-eye', 'joint-r-eye')]
def zona(centro, r):   # pela distância ao ponto (no humano base), suave
    dd = np.linalg.norm(tco[iv] - centro, axis=1); return np.clip(1.5 - dd / r, 0, 1)
olho_z = np.maximum(zona(olhos_c[0], 0.022), zona(olhos_c[1], 0.022))
peso *= 1 - env('OLHOS_SOLTOS', '0.85') * olho_z
peso *= 1 - 0.7 * np.clip(col('g:lips')[iv] * 1.0, 0, 1)
peso[dentro[iv]] = 0
# a frente da cara fica como a deformação pelos marcos a deixou (o MakeHuman com as proporções do alvo): o alvo ali é
# uma superfície com a cara pintada e o registo só a estragava. Conta o crânio, o cabelo, o maxilar e o pescoço.
d_cara, _ = cKDTree(x[lm_v[ok]]).query(xb0)
frente = np.clip((env('CARA_R', '0.022') - d_cara) / 0.01, 0, 1) * (h_w[iv] > 0.05)
peso *= 1 - frente
# e fica presa à forma deformada: sem alvo, o regularizador (bilaplaciano) prolongava o declive da orla e empurrava o
# interior da boca e do nariz para fora
cab_t = h_w[iv] > 0.05
ancora_cara = env('PRENDE_CARA', '2') * frente
# e uma orla à volta (a beira dos lábios e das pálpebras dobra para dentro)
orla = dentro[iv].astype(float)
for _ in range(2): orla = np.maximum(orla, np.minimum(1, A @ orla))
peso *= 1 - 0.8 * orla
# cabelo em pé (o Personaije: picos no alto da cabeça): o couro cabeludo de cima não os segue (dava uma cabeça em
# cone); fica com a forma do crânio do MakeHuman e o cabelo vai pintado. CABELO = quanto solta (0 a 1)
if env('CABELO', '0') > 0:
    ez = json.loads(str(d['marcos']))['joint-l-eye'][2]
    topo = col('g:scalp')[iv] * np.clip((tco[iv, 2] - ez - env('CABELO_Z', '0.035')) / 0.04, 0, 1)
    peso *= 1 - env('CABELO', '0') * topo
orelha = col('g:ears')[iv] > 0.5
peso[orelha] *= env('ORELHAS', '0.25')
# pescoço: PESCOCO_SOLTO > 0 deixa-o com a forma do MakeHuman (fino; sai da gola como um pau). Por omissão segue o
# tubo grosso do pescoço do Líder, que é o que um gordo de fato Mao tem
peso *= 1 - env('PESCOCO_SOLTO', '0') * np.clip((Wb[:, B['Neck']] - 0.2) / 0.4, 0, 1)
ancora = np.where(np.isin(parte_t, [1, 2]), 0.3 * (1 - peso), 0.0) + ancora_cara
# marcos presos (no corpo: índices em iv)
lm_b = mapa[lm_v[ok]]; lm_q = lm_t[ok]; FORCA_LM = env('FORCA_MARCOS', '3')
for alfa, voltas in ((40, 3), (15, 3), (6, 3), (3, 4)):
    for _ in range(voltas):
        vn = normais(xb, tri)
        alvo_p = np.zeros_like(xb); w = np.zeros(nb)
        for p, (t, idx) in arv.items():
            s = np.nonzero(parte_t == p)[0]
            dist, j = t.query(xb[s], k=8)
            j = idx[j]
            okn = (amo_n[j] * vn[s][:, None]).sum(-1) > 0.5
            dist = np.where(okn, dist, np.inf); kk = dist.argmin(1)
            jj = j[np.arange(len(s)), kk]; dd = dist[np.arange(len(s)), kk]
            q = amo[jj]; nq = amo_n[jj]
            proj = xb[s] - ((xb[s] - q) * nq).sum(1, keepdims=True) * nq
            val = np.isfinite(dd) & (dd < 0.08)
            alvo_p[s[val]] = proj[val]; w[s[val]] = peso[s[val]] * np.exp(-(dd[val] / 0.05) ** 2)
        # termo inverso: o alvo puxa o vértice mais perto (formas que o humano não tem)
        tv = cKDTree(xb)
        dist, j = tv.query(amo[::4])
        okr = (dist < 0.06) & (peso[j] > 0.3) & ((parte_a[::4] == parte_t[j]) | np.isin(parte_a[::4], [0, 3, 4]) & np.isin(parte_t[j], [0, 3, 4]))
        acc = np.zeros_like(xb); cnt = np.zeros(nb)
        np.add.at(acc, j[okr], amo[::4][okr]); np.add.at(cnt, j[okr], 1)
        tem = cnt > 0
        alvo_p[tem] = (alvo_p[tem] * w[tem, None] + acc[tem] / cnt[tem, None] * 0.5 * peso[tem, None]) / (w[tem, None] + 0.5 * peso[tem, None] + 1e-9)
        w[tem] = w[tem] + 0.5 * peso[tem]
        # marcos da cara
        alvo_p[lm_b] = (alvo_p[lm_b] * w[lm_b, None] + lm_q * FORCA_LM) / (w[lm_b, None] + FORCA_LM)
        w[lm_b] += FORCA_LM
        alvo_p = (alvo_p * w[:, None] + xb0 * ancora[:, None]) / np.maximum(w + ancora, 1e-9)[:, None]
        w = w + ancora
        M = alfa * LtL + sp.diags(w)
        rhs = alfa * (LtL @ xb0) + w[:, None] * alvo_p
        fac = spl.factorized(M.tocsc())
        xb = np.stack([fac(rhs[:, k]) for k in range(3)], 1)
    dist, _ = cKDTree(amo).query(xb[peso > 0.5])
    print(f'alfa {alfa}: distância ao alvo mediana {np.median(dist) * 1000:.1f} mm, p95 {np.percentile(dist, 95) * 1000:.1f} mm; marcos {np.linalg.norm(xb[lm_b] - lm_q, axis=1).mean() * 1000:.1f} mm')

# o interior (boca, narinas, órbitas) não tem alvo: o deslocamento dele é a interpolação harmónica do da pele à volta
# (fica entre os valores da orla, não sai para fora)
# (o mesmo para os vértices da cabeça e do pescoço que ficaram sem alvo nenhum: o regularizador prolongava o
# deslocamento dos vizinhos e fazia espigões, como na nuca gorda do Personaije)
dd_ = (dentro[iv] | ((w < 0.02) & (os.environ.get('SEM_ALVO', '1') == '1'))) & cab_t
print('cabeça: vértices sem alvo, interpolados', int(((w < 0.02) & cab_t & ~dentro[iv]).sum()))
if dd_.any():
    D_ = xb - xb0; Lc = sp.diags(deg) - A
    li, lo_ = np.nonzero(dd_)[0], np.nonzero(~dd_)[0]
    Ldd = Lc[li][:, li].tocsc(); Lds = Lc[li][:, lo_]
    fac = spl.factorized(Ldd)
    rhs = -(Lds @ D_[lo_])
    xb[li] = xb0[li] + np.stack([fac(rhs[:, k]) for k in range(3)], 1)
if os.environ.get('DEPURAR'):   # depuração: pesos e alvos do registo
    np.savez(os.environ['DEPURAR'], iv=iv, peso=peso, w=w, xb=xb, xb0=xb0, alvo_p=alvo_p, parte_t=parte_t, lm_b=lm_b, lm_q=lm_q)
# pulso: Taubin numa faixa onde o peso passa do antebraço para a mão (o antebraço do alvo acabava em degrau)
fa_w = Wb[:, B['LeftForeArm']] + Wb[:, B['RightForeArm']]; mao_w = Wb[:, B['LeftHand']] + Wb[:, B['RightHand']]
dedo_w = sum(Wb[:, B[n]] for n in nomes if n.startswith(('LeftHand', 'RightHand')) and n not in ('LeftHand', 'RightHand'))
mw = ((fa_w > 0.02) & (mao_w > 0.02)).astype(float)
for _ in range(4): mw = np.maximum(mw, np.minimum(1, A @ mw))
for _ in range(2): mw = An @ mw
mw = (mw * np.clip(1 - dedo_w / 0.3, 0, 1))[:, None]
for _ in range(int(env('PULSO_IT', '30'))):
    xb = xb + 0.5 * mw * (An @ xb - xb); xb = xb - 0.53 * mw * (An @ xb - xb)
x[iv] = xb
# FOLHA_FORMA: a cabeça (crânio com o volume do cabelo, nuca, maxilar, pescoço de cima) não sai das silhuetas da folha
# nem fica aquém delas: cada ponto quer andar pela normal a distância ao casco visual (o máximo das distâncias às
# silhuetas de cada vista; para dentro só os pontos de contorno de alguma vista), e o deslocamento é o campo
# biharmónico que melhor cumpre isso. A frente da cara fica com os marcos (FOLHA_FRENTE); as orelhas vão com a raiz.
# FOLHA_PERFIS: [[caixa, az], ...] as vistas de perfil (sem marcos do mediapipe)
if os.environ.get('FOLHA_FORMA') and 'Tf' in dir():
    import folha_util as fu
    vs = fu.vistas(fz, json.loads(os.environ.get('FOLHA_PERFIS', '[]')))   # (nas cortadas em cima, o de cima não conta)
    volta_f = lambda q: (((q - mb) @ Rf) / ef + ma) / np.array([1, ey, 1])
    def nrm_(p):
        fn = np.cross(p[ttri[:, 1]] - p[ttri[:, 0]], p[ttri[:, 2]] - p[ttri[:, 0]]); vn = np.zeros_like(p)
        for k_ in range(3): np.add.at(vn, ttri[:, k_], fn)
        return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)
    queixo_z = x[lm_v[152], 2]
    z0 = queixo_z - float(env('FOLHA_FORMA_Z', '-0.015'))   # a partir de pouco acima do queixo: mais abaixo afinava o pescoço e fazia um degrau no ombro
    cab_f = (h_w[iv] > 0.05) & (x[iv, 2] > z0 - 0.04)
    # os dados: os pontos onde a silhueta manda (não a frente da cara nem as orelhas, nem o interior da boca e das órbitas)
    wz = np.clip((x[iv, 2] - z0) / 0.04, 0, 1) * cab_f * np.clip(h_w[iv] / 0.5, 0, 1) * (1 - frente) * ~orelha * ~dentro[iv]
    # o deslocamento é um campo suave (biharmónico) sobre a cabeça inteira: a cara vai atrás do crânio e do maxilar
    # em vez de ficar onde estava e ser atravessada por eles; o resto do corpo fica parado
    fixo = (~cab_f).astype(float) * 100.0
    # a frente da cara (já nos marcos, que com FOLHA_TUDO são os da folha) fica onde está
    fixo = fixo + float(env('FOLHA_FRENTE', '1' if os.environ.get('FOLHA_TUDO') else '0')) * frente * cab_f
    lam = float(env('FOLHA_FORMA_LAM', '2.0'))
    dentro_max = float(env('FOLHA_DENTRO', '0.006'))   # crescer para o casco só um pouco (o casco é largo nas diagonais)
    M = (sp.diags(wz + fixo) + lam * LtL).tocsc(); fac_f = spl.factorized(M)
    x_ini = x[iv].copy()
    def voltas(n_it, rotulo=''):
        for it in range(n_it):
            n_ = nrm_(x)[iv]
            dd = np.clip(fu.casco(vs, volta_f(x[iv]), n_ @ Rf, perto=0.008 / ef) * ef, -dentro_max, 0.02)
            T = (x[iv] - x_ini) - dd[:, None] * n_
            rhs = wz[:, None] * T
            x[iv] = x_ini + np.stack([fac_f(rhs[:, k]) for k in range(3)], 1)
            if it % 5 == 0 or it == n_it - 1:
                sel_ = wz > 0.5
                print('casco%s: volta %d, distância mediana %.1f mm, fora >3 mm %.0f%%' % (rotulo, it, np.median(np.abs(dd[sel_])) * 1000, 100 * (dd[sel_] > 0.003).mean()))
    voltas(int(env('FOLHA_FORMA_IT', '15')))
    # FOLHA_COSTAS: [[caixa, az], ...] as vistas de trás (sem marcos nem perfil): a câmara acerta-se pela silhueta da
    # cabeça já encaixada nas outras, e depois entram no casco (sem elas a nuca ficava com uma crista ao meio, a aresta
    # onde os cones das vistas a ±57° se cruzam)
    if os.environ.get('FOLHA_COSTAS'):
        from PIL import Image as _Im
        folha_im = _Im.open(str(fz['imagem'])).convert('RGB'); Qc = volta_f(x)
        tri_c = ttri[corpo[ttri].all(1)]
        costas = json.loads(os.environ['FOLHA_COSTAS'])
        k0 = float(np.mean([v.k for v in vs if abs(v.az) > 40])) * np.mean([c[3] - c[1] for c, _ in costas]) / (vs[1].caixa[3] - vs[1].caixa[1])
        for caixa, az in costas:
            v, iou = fu.ajustar_camara(folha_im, caixa, az, Qc, tri_c, Pf[152, 2], k0)
            print('casco: vista de trás az %.0f, sobreposição %.3f' % (az, iou)); vs.append(v)
        voltas(int(env('FOLHA_FORMA_IT2', '10')), ' (com as de trás)')
    # as orelhas (finas, o campo deformava-as em balão) vão inteiras com a raiz
    Dv = x[iv] - x_ini
    print('casco: a frente da cara andou %.1f mm (máx %.1f)' % (np.linalg.norm(Dv[frente > 0.5], axis=1).mean() * 1000, np.linalg.norm(Dv[frente > 0.5], axis=1).max() * 1000))
    raiz = orelha & (A @ (~orelha).astype(float) > 0)
    for lado in (x_ini[:, 0] > 0, x_ini[:, 0] <= 0):
        if (raiz & lado).any(): Dv[orelha & lado] = Dv[raiz & lado].mean(0)
    x[iv] = x_ini + Dv
    # a orla da frente da cara (presa aos marcos) com o crânio (que veio para o casco) fazia um vinco na testa e nas
    # têmporas: Taubin numa faixa à volta dela (sem as orelhas, os olhos e a boca)
    orla = ((frente > 0.05) & (frente < 0.95)).astype(float)
    for _ in range(3): orla = np.maximum(orla, A @ orla > 0)
    for _ in range(3): orla = An @ orla
    orla = (orla * cab_f * ~orelha * ~dentro[iv])[:, None]
    xb_ = x[iv]
    for _ in range(int(env('FOLHA_ORLA', '20'))):
        xb_ = xb_ + 0.6 * orla * (An @ xb_ - xb_); xb_ = xb_ - 0.63 * orla * (An @ xb_ - xb_)
    x[iv] = xb_
    # FOLHA_ORELHAS: as orelhas para o sítio e o tamanho das da folha (as do MakeHuman ficavam ~1,5 cm atrás e um
    # terço mais pequenas). {"90": [u0, u1, v0, v1], "-90": [...], "0": [u esquerda, u direita]}: a caixa da orelha
    # em cada perfil e, de frente, até onde sai. A orelha (a do humano base) escala-se por igual e muda-se para a
    # caixa, e abre para fora até à largura de frente. A pele à volta acompanha (campo biharmónico, parado a 3 cm).
    if os.environ.get('FOLHA_ORELHAS'):
        alvo_o = json.loads(os.environ['FOLHA_ORELHAS']); cam = {int(round(v.az)): v for v in vs}
        Q = volta_f(x[iv]); Qn = Q.copy(); raiz = orelha & (A @ (~orelha).astype(float) > 0)
        # a forma vem da orelha do humano base, inteira (a que ia sendo deformada pelo ajuste ficava em bico, com a
        # concha esmagada e a frente rasgada): roda com a cabeça (Procrustes da cabeça base para a ajustada) e fica
        # presa ao centro da raiz de agora; depois escala por igual nos três eixos para a altura e o fundo da folha
        B0 = tco[iv]; hc = (h_w[iv] > 0.5) & ~orelha
        a0_, b0_ = B0[hc].mean(0), x[iv][hc].mean(0)
        U_, _, Vt_ = np.linalg.svd((x[iv][hc] - b0_).T @ (B0[hc] - a0_))
        R_o = U_ @ np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt_))]) @ Vt_
        for az_s, sinal in (('90', 1), ('-90', -1)):
            v = cam[int(az_s)]; m = orelha & (np.sign(Q[:, 0]) == sinal)
            if az_s not in alvo_o or not m.any(): continue
            r_ = m & raiz
            Xe = (B0[m] - B0[r_].mean(0)) @ R_o.T + x[iv][r_].mean(0)
            Qe = volta_f(Xe); Qr = volta_f(x[iv][r_]).mean(0)
            u0, u1, v0, v1 = alvo_o[az_s]
            ty = np.sort([sinal * (u0 - v.cx) / v.k, sinal * (u1 - v.cx) / v.k]); tz = np.sort([(v.cy - v1) / v.k, (v.cy - v0) / v.k])
            my = np.array([Qe[:, 1].min(), Qe[:, 1].max()]); mz = np.array([Qe[:, 2].min(), Qe[:, 2].max()])
            e_o = float(np.clip((np.ptp(ty) / np.ptp(my) + np.ptp(tz) / np.ptp(mz)) / 2, 0.7, 1.6))
            c_de = np.array([Qr[0], my.mean(), mz.mean()]); c_para = np.array([Qr[0], ty.mean(), tz.mean()])
            Qm = c_para + (Qe - c_de) * e_o
            # aberta para fora até onde as da folha saem de frente: roda à volta de um eixo vertical na raiz da
            # frente (a parte de trás sai), no máximo FOLHA_ORELHA_ABRE graus
            ab = 0.0
            if '0' in alvo_o:
                v0_ = cam[0]; fora = (alvo_o['0'][1 if sinal > 0 else 0] - v0_.cx) / v0_.k
                rq = np.isin(np.nonzero(m)[0], np.nonzero(r_)[0]); pv = np.array([Qm[rq, 0].mean(), Qm[rq, 1].min()])
                def rodar(a_):
                    d0, d1 = Qm[:, 0] - pv[0], Qm[:, 1] - pv[1]; a_ = a_ * sinal
                    return np.c_[pv[0] + d0 * np.cos(a_) + d1 * np.sin(a_), pv[1] - d0 * np.sin(a_) + d1 * np.cos(a_), Qm[:, 2]]
                angs = np.radians(np.linspace(-10, float(env('FOLHA_ORELHA_ABRE', '12')), 89))
                ext = (lambda q: q[:, 0].max()) if sinal > 0 else (lambda q: q[:, 0].min())
                ab = float(min(angs, key=lambda a_: abs(ext(rodar(a_)) - fora)))
                Qm = rodar(ab)
            Qn[m] = Qm
            print('orelha %s: a do humano base, escala %.2f, aberta %.0f°, centro anda %.1f mm' % (az_s, e_o, np.degrees(ab),
                  np.linalg.norm(Tf(Qn[m]).mean(0) - x[iv][m].mean(0)) * 1000))
        T_o = Tf(Qn) - x[iv]
        d_o = cKDTree(x[iv][orelha]).query(x[iv])[0]
        c_o = np.where(orelha, 1e3, 0.0) + np.where(d_o > 0.03, 1e3, 0.0)
        fac_o = spl.factorized((sp.diags(c_o) + LtL).tocsc())
        x[iv] = x[iv] + np.stack([fac_o(c_o * T_o[:, k]) for k in range(3)], 1)
    xb = x[iv].copy()

# FOLHA_OLHOS: as pálpebras do humano base. O ajuste aos marcos (com vários marcos das pálpebras no mesmo vértice)
# amarrotava-as e um globo saía pela abertura (olhos arregalados), e onde o humano base tem duas camadas de pele
# juntas (a prega da pálpebra por trás da sobrancelha, a asa do nariz por cima da cara, o lábio de baixo por cima do
# queixo) a de trás passava para a frente (abas soltas). Esses sítios vão em bloco com a forma do humano base.
if os.environ.get('FOLHA_OLHOS'):
    # cada olho (pálpebras, prega e o debaixo da sobrancelha, até R1) vai rígido (semelhança ajustada no anel R1..R2
    # do deslocamento de agora); entre R1 e R2 o campo biharmónico liga-o à cara. Sem esmagar: a prega da pálpebra,
    # que no humano base fica por trás da sobrancelha, não passa para a frente dela
    B0 = tco[iv]; X0 = x[iv].copy(); alvo_ = X0.copy(); c_ = np.full(nb, 1e3)
    R1, R2 = env('FOLHA_OLHOS_R1', '0.022'), env('FOLHA_OLHOS_R', '0.04')
    blocos = [(tco[pecas[n]].mean(0), R1, R2, 'semelhança') for n in ('p:olho.L', 'p:olho.R')]
    # FOLHA_NARIZ_BOCA: o nariz (as asas por cima da cara) e a boca (o lábio de baixo por cima do queixo) em bloco
    # afim (fica a largura, a altura e o fundo deles, sem as camadas se cruzarem)
    if os.environ.get('FOLHA_NARIZ_BOCA'):
        rn = json.loads(os.environ['FOLHA_NARIZ_BOCA'])   # [[R1, R2] do nariz, [R1, R2] da boca]
        blocos += [(tco[lm_v[1]], rn[0][0], rn[0][1], 'afim'), (tco[lm_v[[13, 14]]].mean(0), rn[1][0], rn[1][1], 'afim')]
    fixo_b = np.zeros(nb, bool)    # os de dentro dos blocos anteriores
    for c0, r1_, r2_, modo in blocos:
        dd = np.linalg.norm(B0 - c0, axis=1); dentro_r = (dd <= r1_) & ~fixo_b
        if modo == 'semelhança':
            anel = (dd > r1_) & (dd < r2_) & ~orelha
            a0_, b0_ = B0[anel].mean(0), X0[anel].mean(0)
            U_, s_, Vt_ = np.linalg.svd((X0[anel] - b0_).T @ (B0[anel] - a0_))
            R_ = U_ @ np.diag([1, 1, np.sign(np.linalg.det(U_ @ Vt_))]) @ Vt_; e_ = s_.sum() / ((B0[anel] - a0_) ** 2).sum()
            alvo_[dentro_r] = (B0[dentro_r] - a0_) @ R_.T * e_ + b0_
            # e a abertura vai para onde a folha tem o olho (x, z: é aí que a cor o pinta), pelos cantos do olho (o
            # contorno do mediapipe no humano base cai todo na pálpebra de baixo: por ele a abertura ficava 3 mm acima,
            # com a íris pintada na pálpebra de baixo)
            cant_ = min(([33, 133], [362, 263]), key=lambda c: np.linalg.norm(tco[lm_v[c]].mean(0) - c0))
            sh_ = lm_t[cant_].mean(0) - alvo_[mapa[lm_v[cant_]]].mean(0); sh_[1] = 0
            alvo_[dentro_r] += sh_
            print('bloco olho: escala %.2f, para o olho da folha %.1f mm (x %.1f, z %.1f)' % (e_, np.linalg.norm(sh_) * 1000, sh_[0] * 1000, sh_[2] * 1000))
        else:
            M_, *_ = np.linalg.lstsq(np.c_[B0[dentro_r], np.ones(dentro_r.sum())], X0[dentro_r], rcond=None)
            alvo_[dentro_r] = np.c_[B0[dentro_r], np.ones(dentro_r.sum())] @ M_
            print('bloco afim: escalas %s' % np.round(np.linalg.svd(M_[:3])[1], 2))
        c_[(dd > r1_) & (dd < r2_) & ~fixo_b] = 0.0; c_[dentro_r] = 1e3; fixo_b |= dentro_r
    fac_ = spl.factorized((sp.diags(c_) + LtL).tocsc())
    x[iv] = np.stack([fac_(c_ * alvo_[:, k_]) for k_ in range(3)], 1)
    print('olhos: pálpebras do humano base (%d blocos, %d vértices à volta ligam-nos à cara)' % (len(blocos), int((c_ == 0).sum())))
    xb = x[iv].copy()
# ---------- 4. olhos e dentes acompanham a cara ----------
arv_r = cKDTree(tco[iv])
def seguir(p, k=24):
    dd, j = arv_r.query(p, k=k); w_ = 1 / (dd + 1e-3) ** 2; w_ /= w_.sum(-1, keepdims=True)
    return p + (w_[..., None] * (xb[j] - tco[iv][j])).sum(-2)
# a abertura de cada peça: os olhos pelo contorno das pálpebras, os dentes pelos lábios (marcos do mediapipe); a peça guarda a posição em relação à abertura que tinha no humano base
LABIOS = [61, 291, 0, 17, 13, 14, 78, 308, 37, 267, 84, 314]   # mediapipe: cantos e meio dos lábios
OLHOS_MP = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
            [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]]
for n, idx in pecas.items():
    c0 = tco[idx].mean(0)
    if n.startswith('p:olho'):
        # o contorno do olho (mediapipe) que fica mais perto desta peça
        sel = min(OLHOS_MP, key=lambda c: np.linalg.norm(tco[lm_v[c]].mean(0) - c0))
    else:
        sel = LABIOS
    sel = [i for i in sel if ok[i]]
    r0, r1 = tco[lm_v[sel]].mean(0), x[lm_v[sel]].mean(0)
    c1 = r1 + (c0 - r0) @ Rh.T * esc
    x[idx] = c1 + (tco[idx] - c0) @ Rh.T * esc
    print(n, 'centro desloca %.3f m' % np.linalg.norm(c1 - c0), '(abertura com %d marcos)' % len(sel))
marcos = {k: seguir(np.array(v)[None])[0].tolist() for k, v in json.loads(str(d['marcos'])).items()}
# os centros dos olhos: os das peças (o osso do olho roda o globo à volta do seu centro)
for lado, n in (('l', 'p:olho.L'), ('r', 'p:olho.R')):
    c = x[pecas[n]].mean(0); marcos[f'joint-{lado}-eye-target'] = (np.array(marcos[f'joint-{lado}-eye-target']) - np.array(marcos[f'joint-{lado}-eye']) + c).tolist()
    marcos[f'joint-{lado}-eye'] = c.tolist()
# FOLHA_PALPEBRAS = [graus da de cima, graus da de baixo]: fecha um pouco as pálpebras (rodam à volta do centro do
# globo, como no piscar, pelos pesos x:lid_up / x:lid_lo). Ele tem os olhos estreitos, a de cima por cima da íris
if os.environ.get('FOLHA_PALPEBRAS'):
    g_c, g_b = json.loads(os.environ['FOLHA_PALPEBRAS'])
    eixo = Rh @ np.array([1.0, 0, 0])
    for lado, n in (('L', 'p:olho.L'), ('R', 'p:olho.R')):
        c = x[pecas[n]].mean(0)
        for grupo, g in ((f'x:lid_up.{lado}', g_c), (f'x:lid_lo.{lado}', -g_b)):
            w = col(grupo); m = w > 0.01
            if not m.any(): continue
            for i in np.nonzero(m)[0]:
                x[i] = c + _R.from_rotvec(eixo * np.radians(g * w[i])).apply(x[i] - c)
    print('pálpebras: de cima %.0f°, de baixo %.0f°' % (g_c, g_b))


def normais_v(p, t_):
    fn = np.cross(p[t_[:, 1]] - p[t_[:, 0]], p[t_[:, 2]] - p[t_[:, 0]]); vn = np.zeros_like(p)
    for k_ in range(3): np.add.at(vn, t_[:, k_], fn)
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)


# o alto da cabeça (o Personaije: a cabeça gerada tem o cabelo numa crista estreita, e ele tem-no espalhado por cima):
# CABELO_ALISA voltas de Taubin no couro cabeludo de cima (arredonda a crista sem encolher a cabeça)
if env('CABELO_ALISA', '0') > 0:
    ec_ = (np.array(marcos['joint-l-eye']) + np.array(marcos['joint-r-eye'])) / 2
    ta = col('g:scalp').astype(float) * np.clip((x[:, 2] - ec_[2] - 0.03) / 0.04, 0, 1)
    tb = ta[iv]
    for _ in range(3): tb = An @ tb
    tb = tb[:, None]; xb_ = x[iv]
    for _ in range(int(env('CABELO_ALISA', '0'))):
        xb_ = xb_ + 0.6 * tb * (An @ xb_ - xb_); xb_ = xb_ - 0.63 * tb * (An @ xb_ - xb_)
    x[iv] = xb_
# CABELO_LADO (m): volume dos dois lados do alto (o alto da cabeça fica largo e quase raso, como o cabelo espetado
# por cima todo, em vez de um ovo com a crista no meio)
if env('CABELO_LADO', '0') > 0:
    ec_ = (np.array(marcos['joint-l-eye']) + np.array(marcos['joint-r-eye'])) / 2
    sc_ = col('g:scalp').astype(float)
    for _ in range(4): sc_[iv] = An @ sc_[iv]
    t_l = env('CABELO_LADO', '0') * np.exp(-((np.abs(x[:, 0] - ec_[0]) - 0.045) / 0.022) ** 2)         * np.clip((x[:, 2] - ec_[2] - 0.045) / 0.035, 0, 1) * np.clip(sc_ * 1.5, 0, 1) * corpo
    x = x + t_l[:, None] * normais_v(x, ttri)
# cabelo em pé (o Personaije, com CABELO): o couro cabeludo ficou com a forma do crânio e o cabelo curto e espetado
# faz-lhe um volume por cima. CABELO_VOL (m) é a altura dele na risca do meio (dos lados é um terço: o corte é rapado
# dos lados); a pele afasta-se pela normal, a crescer da testa para cima. A cor do cabelo vem depois, pintada.
if env('CABELO_VOL', '0') > 0:
    ec = (np.array(marcos['joint-l-eye']) + np.array(marcos['joint-r-eye'])) / 2
    sc_ = col('g:scalp').astype(float)
    for _ in range(4): sc_[iv] = An @ sc_[iv]
    alt_ = np.clip((x[:, 2] - ec[2] - 0.035) / 0.045, 0, 1)
    meio = np.exp(-((x[:, 0] - ec[0]) / 0.045) ** 2)
    t_cab = env('CABELO_VOL', '0') * (0.33 + 0.67 * meio) * alt_ * np.clip(sc_ * 1.5, 0, 1) * corpo
    x = x + t_cab[:, None] * normais_v(x, ttri)
    print('cabelo: volume até %.0f mm' % (t_cab.max() * 1000))

# ---------- 5. pose da cabeça ----------
# A cabeça gerada do Líder olha para cima (o encaixe pela cara inclinou-a ~12°): endireita-se 60% (o pescoço roda 40%,
# a cabeça o resto). ERGUE sobe-a, esticando o pescoço; por omissão não (ficava um pescoço comprido e fino a sair
# da gola alta).
# A cor continua a ser tirada das posições de antes (co_cor), que são as que coincidem com o Líder.
x_cor = x.copy()
# barriga (BARRIGA, fração): a forma gerada tinha a barriga mais vazia que a dele. Cresce à volta do eixo do tronco,
# sobretudo para a frente (dos lados um terço, atrás nada), com o máximo um pouco abaixo do osso Spine. Depois de
# x_cor: a cor continua a vir das posições de antes.
if env('BARRIGA', '0') > 0:
    pS = d['nh'][B['Spine']]; zc_ = pS[2] + env('BARRIGA_Z', '0.0')
    tw = sum(W[:, B[n]] for n in ('Hips', 'Spine', 'Spine1', 'Spine2')) + 0.5 * (W[:, B['LeftUpLeg']] + W[:, B['RightUpLeg']])
    q_ = x[:, :2] - np.array([0, pS[1]]); r_ = np.linalg.norm(q_, axis=1) + 1e-9
    frente_ = np.clip(-q_[:, 1] / r_, -1, 1)
    f_ = np.clip(0.33 + 0.67 * frente_, 0, 1) ** 1.2
    g_ = np.exp(-((x[:, 2] - zc_) / env('BARRIGA_S', '0.12')) ** 2)
    k_ = env('BARRIGA', '0') * f_ * g_ * np.clip(tw, 0, 1) * corpo
    x[:, :2] = x[:, :2] + q_ * k_[:, None]
    print('barriga: até %.0f mm' % ((k_ * r_).max() * 1000))
ang = -float(_R.from_matrix(Rh).as_rotvec()[0]) * env('ENDIREITA', '0.6'); ergue = env('ERGUE', '0')
def rx(p, piv, a_):
    c_, s_ = np.cos(a_), np.sin(a_); q = p - piv
    return piv + np.stack([q[..., 0], c_ * q[..., 1] - s_ * q[..., 2], s_ * q[..., 1] + c_ * q[..., 2]], -1)
NHc, NTc = d['nh'].copy(), d['nt'].copy()
pN, pH0 = NHc[B['Neck']], NHc[B['Head']]
pH = rx(pH0, pN, 0.4 * ang)
sobe = np.array([0, 0, ergue])
def TN(p):   # o pescoço roda e estica (a base fica, o topo sobe com a cabeça)
    p = np.asarray(p, float); t_ = np.clip((p[..., 2] - pN[2]) / (pH0[2] - pN[2]), 0, 1)
    return rx(p, pN, 0.4 * ang) + t_[..., None] * sobe
TH = lambda p: rx(rx(np.asarray(p, float), pN, 0.4 * ang), pH, 0.6 * ang) + sobe
wN, wH = W[:, B['Neck']], W[:, B['Head']]
x = x + wN[:, None] * (TN(x) - x) + wH[:, None] * (TH(x) - x)
NTc[B['Neck']] = pH + sobe; NHc[B['Head']] = pH + sobe; NTc[B['Head']] = TH(NTc[B['Head']])
marcos = {k: TH(np.array(v)).tolist() for k, v in marcos.items()}
# Guardar co_cor intacta para a projeção das vistas gerais no atlas.
retrato = os.environ.get('FOLHA_RETRATO') == '1'
extras = {}
if retrato:
    import limpo_retrato
    x, marcos, extras['co_detalhe'] = limpo_retrato.esculpir(x, ttri, tco, col('g:ears') > .5, marcos, col)
    x, extras['bracos'] = limpo_retrato.ajustar_bracos(x, NHc, nomes, W, col('g:fingernails'))
# a mesma transformação no espaço do glTF (y para cima, +z para a frente), para o que vai preso à cabeça (óculos)
para3 = lambda p: np.array([p[0], p[2], -p[1]]); de3 = lambda q: np.array([q[0], -q[2], q[1]])
o3 = para3(TH(de3(np.zeros(3)))); cab_m = np.eye(4); cab_m[:3, 3] = o3
for k in range(3): cab_m[:3, k] = para3(TH(de3(np.eye(3)[k]))) - o3
print('cabeça: endireitada %.1f°, erguida %.0f mm' % (np.degrees(ang), ergue * 1000))
mao_v = sum(W[:, B[n]] for n in nomes if n.startswith(('LeftHand', 'RightHand')))
np.savez(saida, co=x, co_cor=x_cor, retrato=retrato, **extras, tri=ttri, tuv=d['ttuv'], corpo=corpo, dentro=dentro, mao=mao_v, w_cab=wH, w_pesc=wN,
         nh=NHc, nt=NTc, cabeca_m=cab_m, marcos=json.dumps(marcos), S=S, base=base, lm_v=lm_v, lm_ok=ok, orelha=col('g:ears'))
print('gravado', saida)
