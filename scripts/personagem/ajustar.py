# base.npz (humano MPFB na pose da folha) -> ajustado.npz: esqueleto nas juntas da folha + malha à medida das silhuetas
import json, sys, numpy as np
from PIL import Image, ImageDraw
d = dict(np.load('base.npz')); co, tri, W = d['co'].copy(), d['tri'], d['W']
nomes = [str(n).replace('mixamorig:', '') for n in d['nomes']]; cab, cau, pai = d['cab'], d['cau'], d['pai']
B = {n: i for i, n in enumerate(nomes)}
J = {k: np.array(v) for k, v in json.load(open('juntas3d.json')).items()}
V = json.load(open('vistas.json')); M = np.load('M.npy'); H, Wimg = M.shape
F = V['front']; HB = F['bot'] - F['top']; m = 1.6 / HB
# ---------- 1. reesqueletizar (LBS de segmento para segmento) ----------
def rot(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    if np.linalg.norm(v) < 1e-9: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def seg(p0, p1, q0, q1, k=None):
    R = rot(p1 - p0, q1 - q0); ax = (p1 - p0) / np.linalg.norm(p1 - p0)
    k = np.linalg.norm(q1 - q0) / np.linalg.norm(p1 - p0) if k is None else k
    S = np.eye(3) + (k - 1) * np.outer(ax, ax)
    return (R @ S, q0 - R @ S @ p0)          # v' = A v + t
z_anca = cab[[B['LeftUpLeg'], B['RightUpLeg']], 2].mean(); z_ombro = cab[[B['LeftArm'], B['RightArm']], 2].mean(); z_topo = co[:, 2].max()
zt_anca = (J['ancaE'][2] + J['ancaD'][2]) / 2; zt_ombro = (J['ombroE'][2] + J['ombroD'][2]) / 2
vz = lambda z: np.interp(z, [0, z_anca, z_ombro, z_topo], [0, zt_anca, zt_ombro, 1.6])
def vmap(p): return np.array([p[0], p[1], vz(p[2])])
A = {}
L = {'Left': 'E', 'Right': 'D'}
for i, n in enumerate(nomes):
    lado = next((s for s in L if n.startswith(s)), None); x = L.get(lado)
    parte = n[len(lado):] if lado else n
    if parte == 'Arm': A[n] = seg(cab[i], cau[i], J['ombro' + x], J['cotovelo' + x])
    elif parte == 'ForeArm': A[n] = seg(cab[i], cau[i], J['cotovelo' + x], J['pulso' + x])
    elif parte == 'UpLeg': A[n] = seg(cab[i], cau[i], J['anca' + x], J['joelho' + x])
    elif parte == 'Leg':
        tz = J['tornozelo' + x].copy(); tz[2] = cau[i][2]          # o pé fica no chão
        A[n] = seg(cab[i], cau[i], J['joelho' + x], tz)
    elif parte == 'Shoulder':
        A[n] = seg(cab[i], cau[i], vmap(cab[i]), J['ombro' + x])
    else:
        A[n] = None                                                 # tronco/cabeça: mapa vertical; mãos/pés/dedos: herdam
for i, n in enumerate(nomes):                                       # herdar: pais vêm antes dos filhos
    if A[n] is not None: continue
    lado = next((s for s in L if n.startswith(s)), None)
    parte = n[len(lado):] if lado else n
    if lado and (parte.startswith('Hand') or parte in ('Foot', 'ToeBase')):
        Ap, tp = A[nomes[pai[i]]]                                   # mesma rotação do pai, sem esticar, colado à ponta do pai
        R = Ap @ np.linalg.inv(np.eye(3) + 0 * Ap); R = Ap / np.cbrt(np.linalg.det(Ap))
        q0 = Ap @ cab[i] + tp
        A[n] = (R, q0 - R @ cab[i])
    else:
        A[n] = seg(cab[i], cau[i], vmap(cab[i]), vmap(cau[i]))
Wn = W / W.sum(1, keepdims=True)
novo = np.zeros_like(co)
for i, n in enumerate(nomes):
    Ai, ti = A[n]; novo += Wn[:, i:i + 1] * (co @ Ai.T + ti)
cab2 = np.array([A[n][0] @ cab[i] + A[n][1] for i, n in enumerate(nomes)])
cau2 = np.array([A[n][0] @ cau[i] + A[n][1] for i, n in enumerate(nomes)])
co = novo
print('altura', co[:, 2].max(), 'ombro', cab2[B['LeftArm']], 'joelho', cab2[B['LeftLeg']])
# ---------- 2. silhuetas ----------
VS = {'front': (lambda P: P[:, 0], 1.0), 'side': (lambda P: P[:, 1], 1.0)}
def uv(nm, P):
    i = V[nm]; s = (i['bot'] - i['top']) / HB
    cx = (i['pose'][23][0] + i['pose'][24][0]) / 2
    h = P[:, 0] if nm == 'front' else P[:, 1]
    return cx + s * h / m, i['bot'] - s * P[:, 2] / m, s
def raster(nm, P):
    u, v, _ = uv(nm, P); img = Image.new('1', (Wimg, H), 0); dr = ImageDraw.Draw(img)
    for t in tri: dr.polygon([(u[k], v[k]) for k in t], fill=1)
    return np.array(img)
def intervalos(lin):
    x = np.flatnonzero(np.diff(np.r_[0, lin.astype(np.int8), 0]))
    return list(zip(x[::2], x[1::2] - 1))
viz = {}
for t in tri:
    for a_, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): viz.setdefault(a_, set()).add(b_); viz.setdefault(b_, set()).add(a_)
nb = [np.array(sorted(viz[k])) for k in range(len(co))]
def suavizar(D, it):
    for _ in range(it): D = 0.5 * D + 0.5 * np.array([D[n].mean(0) for n in nb])
    return D
wsum = lambda pref: sum(Wn[:, B[n]] for n in nomes if any(n.startswith(l + pref) for l in ('Left', 'Right')))
rigido = (wsum('Hand') > 0.2) | (wsum('Foot') > 0.2) | (wsum('ToeBase') > 0.2)
w_cab = Wn[:, B['Head']] + Wn[:, B['Neck']]
z_tornoz = cab2[B['LeftFoot'], 2]
from scipy.ndimage import gaussian_filter1d
co_ret = co.copy()
for volta in range(2):
    for nm, eixo in (('front', 0), ('side', 1)):
        i = V[nm]; sil = raster(nm, co); alvo = M.copy(); alvo[:, :i['x0']] = False; alvo[:, i['x1']:] = False
        u, v, s = uv(nm, co); r = np.clip(np.round(v).astype(int), 0, H - 1)
        du = np.zeros(len(co)); ok = np.zeros(len(co), bool)
        # cabeça: bloco rígido com escala própria (afinada nas linhas do crânio, longe do queixo e da crista)
        zh = cab2[B['Head'], 2]; ztop = co[:, 2].max()
        cabeca = Wn[:, B['Head']] > 0.5
        L1, L2 = [], []
        for row in np.unique(r[(co[:, 2] > zh + 0.05) & (co[:, 2] < ztop - 0.04)]):
            a1, a2 = np.flatnonzero(sil[row]), np.flatnonzero(alvo[row])
            if len(a1) and len(a2): L1 += [a1.min(), a1.max()]; L2 += [a2.min(), a2.max()]
        ka, kb = np.polyfit(L1, L2, 1)
        du[cabeca] = ka * u[cabeca] + kb - u[cabeca]; ok[cabeca] = True
        print('   cabeça', nm, 'escala %.3f' % ka)
        for row in np.unique(r):
            mi, ti = intervalos(sil[row]), intervalos(alvo[row])
            if not mi or not ti: continue
            sel = np.flatnonzero(r == row)
            for (l, rr) in mi:
                ov = [(l2, r2) for (l2, r2) in ti if min(rr, r2) >= max(l, l2)]
                if not ov: continue
                l2, r2 = ov[0][0], ov[-1][1]
                # um alvo partilhado por vários intervalos da malha: só mexer na borda de fora
                outros = [(a, b) for (a, b) in mi if (a, b) != (l, rr) and min(b, r2) >= max(a, l2)]
                if any(b < l for a, b in outros): l2 = l
                if any(a > rr for a, b in outros): r2 = rr
                k = (r2 - l2 + 1) / (rr - l + 1)
                if not 0.55 < k < 1.9: continue
                ss = sel[(u[sel] >= l - 0.5) & (u[sel] <= rr + 0.5) & ~rigido[sel] & ~cabeca[sel]]
                if nm == 'side': ss = ss[co[ss, 2] > z_tornoz + 0.03]
                du[ss] = l2 + (u[ss] - l) * k - u[ss]; ok[ss] = True
        D = np.zeros_like(co); D[:, eixo] = du * m / s
        # vértices sem intervalo herdam dos vizinhos
        for _ in range(30):
            if ok.all(): break
            fal = np.flatnonzero(~ok)
            for k in fal:
                o = ok[nb[k]]
                if o.any(): D[k] = D[nb[k][o]].mean(0); ok[k] = True
        D = suavizar(D, 12)
        D[rigido] = suavizar(D, 4)[rigido]
        # pescoço: transição larga entre a cabeça rígida e o tronco (sem anel)
        zona = (Wn[:, B['Neck']] + 0.6 * Wn[:, B['Head']] * (co[:, 2] < cab2[B['Head'], 2] + 0.06)) > 0.15
        Ds = suavizar(D, 40); D[zona] = Ds[zona]
        co = co + D
        print(volta, nm, 'desloc. médio mm', np.abs(D[:, eixo]).mean() * 1000, 'máx', np.abs(D[:, eixo]).max() * 1000)
# suavizar o deslocamento total à volta da base do pescoço (sem vincos)
zn = cab2[B['Neck'], 2]
al = np.clip(1 - np.abs(co_ret[:, 2] - zn) / 0.12, 0, 1)[:, None]
Dt = co - co_ret
co = co_ret + Dt * (1 - al) + suavizar(Dt, 50) * al
# comparação final
for nm in ('front', 'side'):
    i = V[nm]; sil = raster(nm, co)[:, i['x0']:i['x1']]; al = M[:, i['x0']:i['x1']]
    print(nm, 'IoU', (sil & al).sum() / (sil | al).sum())
    o = np.zeros(sil.shape + (3,), np.uint8); o[al] = [90, 90, 90]; o[sil & ~al] = [255, 60, 60]; o[al & ~sil] = [60, 160, 255]; o[sil & al] = [220, 220, 220]
    Image.fromarray(o).save(f'cmp_{nm}.png')
np.savez('ajustado.npz', co=co, tri=tri, cab=cab2, cau=cau2)
import trimesh; trimesh.Trimesh(np.c_[co[:, 0], co[:, 2], -co[:, 1]], tri, process=False).export('ajustado.obj')
