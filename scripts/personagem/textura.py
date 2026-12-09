# pinta a malha ajustada com as fotografias: vistas do corpo + grandes planos da cabeça -> textura no UV do MakeHuman
import json, numpy as np, time
from PIL import Image
from scipy import ndimage
T = int(__import__('sys').argv[1]) if len(__import__('sys').argv) > 1 else 2048
aj = np.load('ajustado.npz'); bs = np.load('base.npz')
co, tri, tuv, Wv = aj['co'], aj['tri'], bs['tuv'], bs['W']
nomes = [str(n).replace('mixamorig:', '') for n in bs['nomes']]
w_cab = (Wv[:, nomes.index('Head')] + Wv[:, nomes.index('Neck')]) / Wv.sum(1)
w_mao = sum(Wv[:, i] for i, n in enumerate(nomes) if 'Hand' in n) / Wv.sum(1)
w_pe = sum(Wv[:, i] for i, n in enumerate(nomes) if 'Foot' in n or 'Toe' in n) / Wv.sum(1)
img = np.asarray(Image.open('folha.png').convert('RGB')).astype(np.float32) / 255
H, Wimg, _ = img.shape
M = np.load('M.npy'); V = json.load(open('vistas.json')); HB = V['front']['bot'] - V['front']['top']; m = 1.6 / HB
# normais por vértice
fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
vn = np.zeros_like(co)
for k in range(3): np.add.at(vn, tri[:, k], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12

def rasterizar(xy, z, Wd, Hd, attrs=None):
    """xy: (n,3,2) px, z: (n,3) (maior = mais perto). devolve zbuf, id do triângulo e baricêntricas"""
    zb = np.full((Hd, Wd), -np.inf, np.float32); tid = np.full((Hd, Wd), -1, np.int32); bc = np.zeros((Hd, Wd, 3), np.float32)
    x0 = np.floor(xy[:, :, 0].min(1)).astype(int); x1 = np.ceil(xy[:, :, 0].max(1)).astype(int)
    y0 = np.floor(xy[:, :, 1].min(1)).astype(int); y1 = np.ceil(xy[:, :, 1].max(1)).astype(int)
    for t in range(len(xy)):
        a0, a1, b0, b1 = max(x0[t], 0), min(x1[t], Wd - 1), max(y0[t], 0), min(y1[t], Hd - 1)
        if a0 > a1 or b0 > b1: continue
        X, Y = np.meshgrid(np.arange(a0, a1 + 1) + 0.5, np.arange(b0, b1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = xy[t]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12: continue
        l0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den
        l1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den
        l2 = 1 - l0 - l1
        dentro = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not dentro.any(): continue
        zz = l0 * z[t, 0] + l1 * z[t, 1] + l2 * z[t, 2]
        sub = zb[b0:b1 + 1, a0:a1 + 1]
        melhor = dentro & (zz > sub)
        sub[melhor] = zz[melhor]
        tid[b0:b1 + 1, a0:a1 + 1][melhor] = t
        bc[b0:b1 + 1, a0:a1 + 1][melhor] = np.stack([l0, l1, l2], -1)[melhor]
    return zb, tid, bc

# ---------- vistas ----------
class Vista:
    def __init__(s, nome, phi, k, cx, cy, caixa, peso=1.0):
        s.nome, s.phi, s.k, s.cx, s.cy, s.caixa, s.peso = nome, phi, k, cx, cy, caixa, peso
    def cam(s): f = np.radians(s.phi); return np.array([np.sin(f), -np.cos(f), 0])
    def proj(s, P):
        f = np.radians(s.phi)
        return np.stack([s.cx + s.k * (np.cos(f) * P[..., 0] + np.sin(f) * P[..., 1]), s.cy - s.k * P[..., 2]], -1)
    def prof(s, P): return P @ s.cam()
from PIL import ImageDraw
def iou(v, TRI, alvo, sel=None):
    """TRI: (n,3,3) triângulos; silhueta rasterizada a sério dentro da caixa"""
    x0, y0, x1, y1 = v.caixa
    xy = v.proj(TRI) - [x0, y0]
    im_ = Image.new('1', (x1 - x0, y1 - y0), 0); dr = ImageDraw.Draw(im_)
    for t in xy: dr.polygon([tuple(p) for p in t], fill=1)
    sil = np.array(im_); a = alvo[y0:y1, x0:x1]
    return (sil & a).sum() / ((sil | a).sum() + 1)
def procura(fun, x, passos, voltas=4):
    """descida coordenada simples: x lista de parâmetros, passos iniciais (divididos por 2 a cada volta)"""
    best = fun(x)
    for _ in range(voltas):
        melhorou = True
        while melhorou:
            melhorou = False
            for i in range(len(x)):
                for sgn in (-1, 1):
                    y = list(x); y[i] += sgn * passos[i]; sc = fun(y)
                    if sc > best: best, x, melhorou = sc, y, True
        passos = [p / 2 for p in passos]
    return best, x
# pontos densos da superfície (vértices + centros dos triângulos) para as silhuetas
TRI = co[tri]
vistas = []
for nm, phi in (('front', 0), ('q_front', 50), ('side', 90), ('q_back', 125), ('back', 180)):
    i = V[nm]; s_ = (i['bot'] - i['top']) / HB
    cx0 = (i['pose'][23][0] + i['pose'][24][0]) / 2
    caixa = (i['x0'], 0, i['x1'], 740)
    if nm.startswith('q_'):   # afinar ângulo e centro
        sc, (ph, cx) = procura(lambda x: iou(Vista(nm, x[0], s_ / m, x[1], i['bot'], caixa), TRI, M), [phi, cx0], [8, 8])
        print(nm, 'iou %.3f phi %.1f' % (sc, ph))
    else:
        ph, cx = phi, cx0; print(nm, 'iou %.3f' % iou(Vista(nm, ph, s_ / m, cx, i['bot'], caixa), TRI, M))
    vistas.append(Vista(nm, ph, s_ / m, cx, i['bot'], caixa, 0.6 if nm.startswith('q_') else 1.0))
# grandes planos da cabeça
reg = img[:, 1570:]; lum = reg.mean(-1); sat = reg.max(-1) - reg.min(-1)
M2 = np.zeros_like(M); M2[:, 1570:] = (sat > 0.075) | (lum < 0.62)
M2 = ndimage.binary_fill_holes(ndimage.binary_opening(M2, iterations=1))
CX = [(1583, 12, 1754, 222), (1583, 255, 1754, 462), (1583, 495, 1754, 664), (1583, 698, 1754, 855)]
TRIc = co[tri[(co[tri][:, :, 2] > 1.05).all(1)]]
for nm, phi0, cx in zip(('h_front', 'h_q', 'h_side', 'h_back'), (0, 45, 90, 180), CX):
    x0, y0, x1, y1 = cx
    a = M2[y0:y1, x0:x1]; rr = np.flatnonzero(a.any(1)); topo = rr.min() + y0
    cols = np.flatnonzero(a[rr.min():rr.min() + 40].any(0)); meio = cols.mean() + x0
    k0 = 2.3 / m
    ztop = TRIc[:, :, 2].max()
    def cria(x):
        k, dx, dy, phi = x
        v1 = Vista(nm, phi, k, 0, 0, cx)
        u1 = v1.proj(TRIc[(TRIc[:, :, 2] > ztop - 0.04).all(1)]).reshape(-1, 2)[:, 0].mean()
        return Vista(nm, phi, k, meio - u1 + dx, topo + k * ztop + dy, cx, 4.0)
    f = lambda x: iou(cria(x), TRIc, M2)
    sc, x = procura(f, [k0, 0, 0, phi0], [0.25 / m, 6, 6, 8 if phi0 == 45 else 0.0001], voltas=3)
    v = cria(x); v.peso = 1.5 if nm == 'h_q' else 4.0; vistas.append(v)
    print(nm, 'iou %.3f k %.2f phi %.1f' % (sc, v.k * m, v.phi))
# ---------- vistas espelhadas: a folha só fotografa o lado esquerdo; o direito pinta-se com o esquerdo ao espelho ----------
import copy
for v in list(vistas):
    if v.nome in ('q_front', 'side', 'q_back', 'h_q', 'h_side'):
        m_ = copy.copy(v); m_.nome = v.nome + '_m'; m_.espelho = True; m_.peso = v.peso * 0.8; vistas.append(m_)
# ---------- imagem com as cores estendidas para fora das silhuetas (sem fundo a vazar) ----------
Mall = ndimage.binary_erosion(M | M2, iterations=2)
idx = ndimage.distance_transform_edt(~Mall, return_distances=False, return_indices=True)
pad = img[idx[0], idx[1]]
borda = np.clip(ndimage.distance_transform_edt(M | M2) / 4.0, 0, 1)    # confiança: perto da borda vale menos
lum_ = img.mean(-1); sat_ = img.max(-1) - img.min(-1)
borda = borda * ~((lum_ > 0.45) & (sat_ < 0.075))                       # fundo e sombras do chão (cinzentos) não pintam nada
# ---------- rasterizar no UV ----------
t0 = time.time()
uvpx = np.stack([tuv[..., 0] * T, (1 - tuv[..., 1]) * T], -1)
_, tidT, bcT = rasterizar(uvpx, np.zeros(uvpx.shape[:2]), T, T)
cobre = tidT >= 0
tt = tidT[cobre]; bb = bcT[cobre]
P = (co[tri[tt]] * bb[..., None]).sum(1); N = (vn[tri[tt]] * bb[..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
wc = (w_cab[tri[tt]] * bb).sum(1); wm = (w_mao[tri[tt]] * bb).sum(1); wp = (w_pe[tri[tt]] * bb).sum(1)
tri_mao = (w_mao[tri] > 0.3).any(1)
print('uv raster', time.time() - t0, 's, texels', cobre.sum())
CS, WS = [], []
for v in vistas:
    x0, y0, x1, y1 = v.caixa
    S_ = np.array([-1, 1, 1.0]) if getattr(v, 'espelho', False) else np.ones(3)
    coV = co * S_; PV = P * S_; NV = N * S_
    xy = v.proj(coV[tri]); z = v.prof(coV[tri])
    zb, _, _ = rasterizar(xy - [x0, y0], z, x1 - x0, y1 - y0)
    q = v.proj(PV); d = v.prof(PV)
    qi = np.round(q - 0.5).astype(int); qx, qy = qi[:, 0] - x0, qi[:, 1] - y0
    dentro = (qx >= 2) & (qx < x1 - x0 - 2) & (qy >= 2) & (qy < y1 - y0 - 2)
    vis = np.zeros(len(P), bool)
    vis[dentro] = d[dentro] >= zb[qy[dentro], qx[dentro]] - 0.012
    fac = np.clip(NV @ v.cam(), 0, 1)
    w = vis * fac ** 4 * v.peso * (N[:, 2] > -0.55)   # nada de pintar as solas com o chão
    if getattr(v, 'espelho', False): w = w * np.clip((np.abs(P[:, 0]) - 0.03) / 0.04, 0, 1)   # o espelho não pinta o meio (nariz fantasma)
    if v.nome.startswith('h_q'): w = w * np.clip((np.abs(P[:, 0]) - 0.02) / 0.035, 0, 1)   # no meio da cara manda o grande plano de frente
    # onde a mão da fotografia pode estar (mão da malha alargada): só a própria mão pode ir buscar cor lá
    _, tidm, _ = rasterizar(xy[tri_mao] - [x0, y0], z[tri_mao], x1 - x0, y1 - y0)
    zona_mao = ndimage.binary_dilation(tidm >= 0, iterations=9)
    na_mao = np.zeros(len(P), bool); na_mao[dentro] = zona_mao[qy[dentro], qx[dentro]]
    w = w * ~(na_mao & (wm < 0.3))
    if v.nome.startswith('h_'): w *= np.clip((wc - 0.05) / 0.55, 0, 1)       # grandes planos só na cabeça/pescoço
    qcl = np.clip(q, 0, [Wimg - 1.001, H - 1.001]); fx, fy = np.floor(qcl[:, 0]).astype(int), np.floor(qcl[:, 1]).astype(int)
    ax_, ay_ = (qcl[:, 0] - fx)[:, None], (qcl[:, 1] - fy)[:, None]
    c = (pad[fy, fx] * (1 - ax_) * (1 - ay_) + pad[fy, fx + 1] * ax_ * (1 - ay_) + pad[fy + 1, fx] * (1 - ax_) * ay_ + pad[fy + 1, fx + 1] * ax_ * ay_)
    w = w * (0.15 + 0.85 * borda[fy, fx])
    # mãos e pés são pele: nada de ir buscar o escuro dos calções nem o cinzento do chão
    pele = (wm > 0.04) | (wp > 0.3)
    w = w * ~(pele & ((c.mean(1) < 0.3) | ((c.max(1) - c.min(1)) < 0.09)))
    CS.append(c.astype(np.float32)); WS.append(w.astype(np.float32))
    print(v.nome, 'visíveis', int((w > 0).sum()))
tex = np.zeros((T, T, 3), np.float32)
CS = np.stack(CS, 1); WS = np.stack(WS, 1)          # (n, vistas, 3), (n, vistas)

# ---------- óculos da fotografia: a zona das lentes, da ponte e das hastes não vai buscar cor a nenhuma vista ----------
# (os óculos são geometria à parte; por baixo fica pele espalhada a partir da volta)
OC = json.load(open('oculos.json'))
L0, L1 = sorted(OC['lentes'], key=lambda l: l['c'][0])
zc = (L0['c'][1] + L1['c'][1]) / 2; hh = max(L0['h'], L1['h']) / 2
na_cara = np.zeros(len(P), bool)
for L in (L0, L1):   # cada lente com a armação (o nariz entre elas fica com a cor da fotografia)
    na_cara |= (np.abs(P[:, 0] - L['c'][0]) < L['w'] / 2 + 0.013) & (P[:, 2] > L['c'][1] - L['h'] / 2 - 0.012) & \
               (P[:, 2] < L['c'][1] + L['h'] / 2 + 0.011) & (P[:, 1] < -0.075)
# ponte: só a faixa de cima, entre as lentes
na_cara |= (P[:, 0] > L0['c'][0]) & (P[:, 0] < L1['c'][0]) & (P[:, 2] > zc - hh - 0.01) & (P[:, 2] < zc + hh + 0.009) & (P[:, 1] < -0.075)   # ponte e lados do nariz (sombra dos óculos)
hastes = np.zeros(len(P), bool)
for L, o in ((L0, OC['orelhas'][0]), (L1, OC['orelhas'][1])):
    sg = np.sign(L['c'][0])
    a = np.array([L['c'][0] + sg * L['w'] / 2, -L['c'][2], L['c'][1] + L['h'] * 0.3])     # Blender: (x, -z3, y3)
    b = np.array([o[0], -o[2], o[1] + 0.006])
    ab = b - a; u_ = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    hastes |= np.linalg.norm(P - (a + u_[:, None] * ab), axis=1) < 0.011
oculos = na_cara | hastes
WS[oculos] = 0
print('texels dos óculos', int(oculos.sum()))
# ---------- nivelamento entre vistas: cada vista leva um campo de correção suave para concordar com as outras ----------
import scipy.sparse as sp
nv_ = len(co)
I_ = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
J_ = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
A_ = sp.csr_matrix((np.ones(len(I_)), (I_, J_)), shape=(nv_, nv_)); A_.data[:] = 1
An_ = sp.diags(1 / np.asarray(A_.sum(1)).ravel()) @ A_
for volta in range(5):
    W0 = WS / (WS.max(1, keepdims=True) + 1e-9); W0 = W0 ** 1.5 * (W0 > 0.02)
    med = (CS * W0[..., None]).sum(1) / (W0.sum(1, keepdims=True) + 1e-9)
    tem = W0.sum(1) > 1e-5
    corr_max = 0
    for vi in range(CS.shape[1]):
        r = med - CS[:, vi]
        wr = W0[:, vi] * tem / (1 + (np.linalg.norm(r, axis=1) / 0.3) ** 2)      # resíduos grandes = desalinhamento, pesam pouco
        num = np.zeros((nv_, 3)); den = np.zeros(nv_)
        for k in range(3):
            np.add.at(num, tri[tt, k], r * (wr * bb[:, k])[:, None]); np.add.at(den, tri[tt, k], wr * bb[:, k])
        g0 = num / np.maximum(den, 1e-9)[:, None]
        dw = np.clip(den / (np.percentile(den[den > 0], 75) + 1e-9), 0, 1) * 0.08
        g = g0 * (den > 0)[:, None]
        for _ in range(400):
            g = (dw[:, None] * g0 + An_ @ g) / (dw[:, None] + 1)
        gt = (g[tri[tt]] * bb[..., None]).sum(1)
        CS[:, vi] += gt.astype(np.float32)
        corr_max = max(corr_max, float(np.abs(gt[W0[:, vi] > 0.1]).mean()) if (W0[:, vi] > 0.1).any() else 0)
    print('nivelamento volta', volta, 'correção média máx %.3f' % corr_max)
# mistura robusta: a vista que vê melhor manda; vistas que discordam da média perdem peso (fantasmas, mãos nos calções)
WS = WS / (WS.max(1, keepdims=True) + 1e-9); WS = WS ** 1.5 * (WS > 0.02)
for _ in range(3):
    med = (CS * WS[..., None]).sum(1) / (WS.sum(1, keepdims=True) + 1e-9)
    dif = np.linalg.norm(CS - med[:, None], axis=-1)
    WS = WS * np.exp(-(dif / 0.12) ** 2)
wsum = WS.sum(1); ok = wsum > 1e-5
col = np.zeros((len(P), 3), np.float32); col[ok] = (CS[ok] * WS[ok, :, None]).sum(1) / wsum[ok, None]
# zonas que nenhuma fotografia vê (axilas, entre as pernas, solas): cor difundida pela superfície da malha
nv = len(co); vc = np.zeros((nv, 3)); vw = np.zeros(nv)
for k in range(3):
    np.add.at(vc, tri[tt[ok], k], col[ok] * bb[ok, k:k + 1]); np.add.at(vw, tri[tt[ok], k], bb[ok, k])
temv = vw > 0.5; vc[temv] /= vw[temv, None]
viz = [set() for _ in range(nv)]
for a_, b_, c_ in tri: viz[a_].update((b_, c_)); viz[b_].update((a_, c_)); viz[c_].update((a_, b_))
viz = [np.array(sorted(x)) for x in viz]
conhecido = temv.copy()
for _ in range(200):
    falta = np.flatnonzero(~conhecido)
    if not len(falta): break
    novo = []
    for k in falta:
        o = conhecido[viz[k]]
        if o.any(): vc[k] = vc[viz[k][o]].mean(0); novo.append(k)
    conhecido[novo] = True
inv_ = np.flatnonzero(~temv)
for _ in range(20):                                                       # suavizar só o que foi inventado
    vc[inv_] = np.array([vc[viz[k]].mean(0) for k in inv_])
col[~ok] = (vc[tri[tt[~ok]]] * bb[~ok, :, None]).sum(1)
tex[cobre] = col
val = np.zeros((T, T), bool); val[cobre] = True
# preencher buracos e as margens das ilhas com o texel válido mais próximo
idx = ndimage.distance_transform_edt(~val, return_distances=False, return_indices=True)
tex = tex[idx[0], idx[1]]
Image.fromarray((np.clip(tex, 0, 1) * 255).astype(np.uint8)).save('textura.png')
print('sem cor', int((cobre & ~val).sum()), 'feito', time.time() - t0)
json.dump([{'nome': v.nome, 'phi': float(v.phi), 'k': float(v.k), 'cx': float(v.cx), 'cy': float(v.cy)} for v in vistas], open('vistas_tex.json', 'w'), indent=1)
