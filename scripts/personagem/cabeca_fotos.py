# Modelo limpo do Personaije: a cor da cabeça tirada diretamente das fotografias (e não da cabeça gerada já pintada).
# A cabeça gerada tinha o cabelo em picos: o couro cabeludo do humano ficou por baixo deles e a cor mais perto era a
# da pele entre os picos (careca). Aqui cada píxel do atlas vai buscar a cor ao ponto da fotografia onde se projeta:
#   - vistas: os grandes planos da cabeça com as câmaras ortográficas do pintar.py (tex_*_cams.json, unidades da
#     malha gerada); visibilidade pelo z-buffer do próprio humano; peso pelo ângulo, alisado pela malha (sem
#     costuras retas entre vistas); fora o fundo cinzento;
#   - óculos: nas vistas a cara tem óculos escuros. À frente dos olhos (lentes, armação, sobrancelhas) a cor vem da
#     folha sem óculos (limpo_folha.py): cada vista da folha é ligada ao humano pelos marcos do mediapipe (thin plate
#     dos marcos projetados para os da folha). A folha tem outra luz: leva-se ao tom das vistas pela diferença à volta
#     da zona, espalhada para dentro. Nas hastes (dos lados) só sai o que é escuro ou azul.
import json, os, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
from scipy.interpolate import RBFInterpolator


def rasterizar_z(xy, z, Wd, Hd):
    """z-buffer (maior = mais perto) de triângulos já projetados em píxeis"""
    zb = np.full((Hd, Wd), -np.inf, np.float32)
    x0 = np.floor(xy[:, :, 0].min(1)).astype(int); x1 = np.ceil(xy[:, :, 0].max(1)).astype(int)
    y0 = np.floor(xy[:, :, 1].min(1)).astype(int); y1 = np.ceil(xy[:, :, 1].max(1)).astype(int)
    for t in range(len(xy)):
        a0, a1, b0, b1 = max(x0[t], 0), min(x1[t], Wd - 1), max(y0[t], 0), min(y1[t], Hd - 1)
        if a0 > a1 or b0 > b1: continue
        X, Y = np.meshgrid(np.arange(a0, a1 + 1) + 0.5, np.arange(b0, b1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = xy[t]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-14: continue
        l0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den
        l1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den
        l2 = 1 - l0 - l1
        dentro = (l0 >= -1e-3) & (l1 >= -1e-3) & (l2 >= -1e-3)
        if not dentro.any(): continue
        zz = l0 * z[t, 0] + l1 * z[t, 1] + l2 * z[t, 2]
        sub = zb[b0:b1 + 1, a0:a1 + 1]
        m = dentro & (zz > sub); sub[m] = zz[m]
    return zb


def bilinear(img, u, v):
    H, W = img.shape[:2]
    u = np.clip(u - 0.5, 0, W - 1.001); v = np.clip(v - 0.5, 0, H - 1.001)
    x, y = u.astype(int), v.astype(int); fx, fy = (u - x)[:, None], (v - y)[:, None]
    return (img[y, x] * (1 - fx) * (1 - fy) + img[y, x + 1] * fx * (1 - fy) + img[y + 1, x] * (1 - fx) * fy
            + img[y + 1, x + 1] * fx * fy)


dimg = lambda a: np.array([np.cos(np.radians(a)), np.sin(np.radians(a)), 0.0])   # direita da imagem
dcam = lambda a: np.array([np.sin(np.radians(a)), -np.cos(np.radians(a)), 0.0])  # do modelo para a câmara


def alisar(w, viz, n):
    for _ in range(n): w = w[viz].mean(1)
    return w


def pintar(P, N, co, tri, cams_f, pasta, folha_f, lm_p, lm_ok, zona_f, zona_h, ESP=4.0, TOL=0.004):
    """P, N: pontos (unidades da malha gerada) e normais dos píxeis a pintar; co, tri: a malha do humano (mesmas
    unidades) para a visibilidade; lm_p: os 468 marcos no humano (mesmas unidades); zona_f, zona_h (0–1 por ponto):
    a frente dos óculos (só a folha) e as hastes (das vistas só o que não é armação).
    Devolve a cor (n, 3) e o peso (n,) (0 onde nada a viu)."""
    n = len(P)
    _, viz = cKDTree(P).query(P, k=12)
    # ---------- vistas (fotografias da cabeça) ----------
    cams = [c for c in json.load(open(cams_f)) if c['nome'].startswith('c_')]
    Cv = np.zeros((n, 3)); Wv = np.zeros(n)
    sobe = co[tri].mean(1)[:, 2] > P[:, 2].min() - 0.02   # só os triângulos daqui para cima tapam
    for c in cams:
        img = np.asarray(Image.open(os.path.join(pasta, {'c_frente': '5.png', 'c_esquerda': '6.png', 'c_direita': '7.png', 'c_34': '8.png', 'c_costas': '9.png'}[c['nome']])).convert('RGB')).astype(np.float32)
        H, W = img.shape[:2]
        pr = lambda X: np.stack([c['cx'] + c['k'] * (X @ dimg(c['az'])), c['cy'] - c['k'] * X[..., 2]], -1)
        dz = dcam(c['az'])
        zb = rasterizar_z(pr(co[tri[sobe]]), co[tri[sobe]] @ dz, W, H)
        uv = pr(P); dentro = (uv[:, 0] > 1) & (uv[:, 0] < W - 2) & (uv[:, 1] > 1) & (uv[:, 1] < H - 2)
        ui = np.clip(uv[:, 0].astype(int), 0, W - 1); vi = np.clip(uv[:, 1].astype(int), 0, H - 1)
        # o z-buffer num píxel e nos vizinhos (o ponto pode cair à beira)
        zmax = np.max([zb[np.clip(vi + dy, 0, H - 1), np.clip(ui + dx, 0, W - 1)] for dx in (-1, 0, 1) for dy in (-1, 0, 1)], 0)
        vis = dentro & (P @ dz >= zmax - TOL)
        cor = bilinear(img, uv[:, 0], uv[:, 1])
        lum = cor.mean(1); sat = cor.max(1) - cor.min(1)
        fundo = (np.linalg.norm(cor / 255 - np.array([0.71, 0.715, 0.73]), axis=1) < 0.09) & (cor[:, 2] >= cor[:, 0])
        fundo |= (lum > 150) & (sat < 18) & (cor[:, 2] >= cor[:, 0] - 4)
        fundo |= (lum > 105) & (sat < 28) & (cor[:, 2] >= cor[:, 0] - 6)   # o fundo misturado com a ponta do cabelo
        # armação e lentes (nas hastes): escuro e sem cor de pele, ou azul
        # (perto de um píxel escuro: a haste tem orla e sombra com cor de pele escura)
        lmin = ndimage.minimum_filter(img.mean(2), 7)
        armacao = (lmin[vi, ui] < 120) | ((lum < 125) & (cor[:, 0] - cor[:, 2] < 32)) | (cor[:, 2] > cor[:, 0] + 12)
        w = np.clip(N @ dz, 0, 1) ** ESP * vis * ~fundo
        # a máscara da armação contínua (píxel a píxel dava pintas no cabelo rapado)
        arm = alisar(armacao.astype(float), viz, 6) > 0.3
        w *= (1 - zona_f) * ~((zona_h > 0.15) & arm)
        w = alisar(w, viz, 3) * (w > 0)
        print('  vista %s: %d pontos' % (c['nome'], int((w > 0.01).sum())))
        Cv += w[:, None] * cor; Wv += w
    Cv /= np.maximum(Wv, 1e-9)[:, None]
    if folha_f is None: return Cv, Wv
    # ---------- folha (sem óculos) ----------
    f = np.load(folha_f); folha = np.asarray(Image.open(str(f['imagem'])).convert('RGB')).astype(np.float32)
    lm_n = N[cKDTree(P).query(lm_p)[1]]
    Cf = np.zeros((n, 3)); Wf = np.zeros(n)
    quer = (zona_f > 0) | (zona_h > 0)
    perto_z = np.zeros(n, bool); perto_z[np.unique(np.concatenate(cKDTree(P).query_ball_point(P[quer][::5], 0.012)))] = True
    for v in range(len(f['az'])):
        a = float(f['az'][v]); dz = dcam(a)
        q = lambda X: np.stack([X @ dimg(a), -X[..., 2]], -1)
        ok = lm_ok & ((lm_n @ dz) > 0.25)
        if ok.sum() < 60: continue
        tps = RBFInterpolator(q(lm_p[ok]), f['uv'][v][ok], kernel='thin_plate_spline', smoothing=1e-4)
        # visibilidade: z-buffer do humano nesta direção (grelha de 0,5 mm)
        k_ = 1 / 0.0005 / 1.62; Q = q(co[tri[sobe]]); o_ = Q.reshape(-1, 2).min(0) - 0.01
        xy = (Q - o_) * k_; Wd, Hd = (np.ceil(xy.reshape(-1, 2).max(0)) + 2).astype(int)
        zb = rasterizar_z(xy, co[tri[sobe]] @ dz, Wd, Hd)
        sel = np.nonzero(perto_z)[0]
        pxy = (q(P[sel]) - o_) * k_; ui = np.clip(pxy[:, 0].astype(int), 0, Wd - 1); vi = np.clip(pxy[:, 1].astype(int), 0, Hd - 1)
        zmax = np.max([zb[np.clip(vi + dy, 0, Hd - 1), np.clip(ui + dx, 0, Wd - 1)] for dx in (-1, 0, 1) for dy in (-1, 0, 1)], 0)
        vis = P[sel] @ dz >= zmax - TOL
        # dentro da cara (perto dos marcos que se veem): o thin plate não extrapola bem
        dl = cKDTree(q(lm_p[ok])).query(q(P[sel]))[0]
        dentro = dl < 0.008
        uv = tps(q(P[sel])); x0, y0, x1, y1 = f['caixas'][v]
        dentro &= (uv[:, 0] > x0 + 1) & (uv[:, 0] < x1 - 2) & (uv[:, 1] > y0 + 1) & (uv[:, 1] < y1 - 2)
        w = np.zeros(n); w[sel] = np.clip(N[sel] @ dz, 0, 1) ** ESP * vis * dentro * np.clip(1 - dl / 0.008, 0, 1)
        # a vista de frente da 2.ª fila tem o dobro da resolução: vale mais
        w[sel] *= 2.0 if (x1 - x0) > 150 else 1.0
        cor = np.zeros((n, 3)); cor[sel] = bilinear(folha, uv[:, 0], uv[:, 1])
        w = alisar(w, viz, 3) * (w > 0)
        print('  folha az %.0f: %d pontos' % (a, int((w > 0.01).sum())))
        Cf += w[:, None] * cor; Wf += w
    Cf /= np.maximum(Wf, 1e-9)[:, None]
    # a luz da folha levada à das vistas: a diferença onde as duas veem, à volta da zona, espalhada (Shepard) para dentro
    lv_ = Cv.mean(1)
    anel = (Wv > 0.02) & (Wf > 0.02) & (zona_f < 0.05) & (zona_h < 0.2) & perto_z
    anel &= (lv_ > 90) & (Cv[:, 0] - Cv[:, 2] > 25)   # pele nas vistas (não a armação nem o reflexo das lentes)
    print('  folha: anel de acerto da cor', int(anel.sum()))
    D = Cv[anel] - Cf[anel]
    lo_, hi_ = np.percentile(D, 10, 0), np.percentile(D, 90, 0); D = np.clip(D, lo_, hi_)
    arv = cKDTree(P[anel]); dd, jj = arv.query(P[Wf > 0], k=min(96, anel.sum()))
    wd = np.exp(-(dd / 0.018) ** 2) + 1e-12
    Cf[Wf > 0] += (wd[..., None] * D[jj]).sum(1) / wd.sum(1)[:, None]
    return Cv, Wv, Cf, Wf


def pintar_folha(P, N, co, tri, folha_f, perfis, costas, lm_p, lm_ok, ESP=4.0, TOL=0.004, log=print):
    """a cabeça toda pintada pela folha sem óculos (FOLHA_FORMA: a cabeça já tem a forma das silhuetas dela): cada
    vista projeta-se direto pela câmara dela (folha_util), com a folha levada ao humano pelos marcos. perfis: as vistas
    de perfil [(caixa, az)]; costas: as de trás [(caixa, az)], com a câmara acertada pela silhueta.
    Devolve a cor (n, 3) e o peso (n,)."""
    import folha_util as fu
    fz = np.load(folha_f); Pf = fz['P']
    ida, volta = fu.alinhar(Pf, lm_p, lm_ok)
    folha = Image.open(str(fz['imagem'])).convert('RGB')
    vs = fu.vistas(fz, perfis)
    Qm = volta(co); Qp = volta(P)
    Nf = volta(P + N * 1e-3) - Qp; Nf /= np.linalg.norm(Nf, axis=1, keepdims=True) + 1e-12
    tol = TOL * np.linalg.norm(volta(np.array([[1.0, 0, 0]])) - volta(np.zeros((1, 3))))   # TOL nas unidades da folha
    if costas:
        k0 = float(np.mean([v.k for v in vs if abs(v.az) > 40]))
        k0 *= np.mean([c[3] - c[1] for c, _ in costas]) / (vs[1].caixa[3] - vs[1].caixa[1])
        for caixa, az in costas:
            v, iou = fu.ajustar_camara(folha, caixa, az, Qm, tri, Pf[152, 2], k0)
            log('  folha: vista de trás az %.0f, sobreposição %.2f' % (az, iou)); vs.append(v)
    sobe = Qm[tri].mean(1)[:, 2] > Qp[:, 2].min() - 20
    _, viz = cKDTree(P).query(P, k=12)
    n = len(P); C = np.zeros((n, 3)); W = np.zeros(n)
    for v in vs:
        x0, y0, x1, y1 = v.caixa; A = v.AMP; dz = fu.dcam(v.az)
        xy = (v.proj(Qm[tri[sobe]]) - np.array([x0, y0])) * A
        Hd, Wd = v.fig.shape
        zb = rasterizar_z(xy, Qm[tri[sobe]] @ dz, Wd, Hd)
        uv = (v.proj(Qp) - np.array([x0, y0])) * A
        dentro = (uv[:, 0] > 2) & (uv[:, 0] < Wd - 3) & (uv[:, 1] > 2) & (uv[:, 1] < Hd - 3)
        ui = np.clip(uv[:, 0].astype(int), 0, Wd - 1); vi = np.clip(uv[:, 1].astype(int), 0, Hd - 1)
        zmax = np.max([zb[np.clip(vi + dy, 0, Hd - 1), np.clip(ui + dx, 0, Wd - 1)] for dx in (-2, 0, 2) for dy in (-2, 0, 2)], 0)
        vis = dentro & (Qp @ dz >= zmax - tol)
        # dentro da silhueta (sem o fundo), com folga de 2 px da folha
        dentro_s = ndimage.binary_erosion(v.fig, iterations=2 * A)[vi, ui]
        w = np.clip(Nf @ dz, 0, 1) ** ESP * vis * dentro_s
        w *= 2.0 if (x1 - x0) > 150 else 1.0          # a de frente da 2.ª fila tem o dobro da resolução
        w *= 0.6 if y0 > 300 and (x1 - x0) < 150 else 1.0   # as de trás são mais pequenas
        w = alisar(w, viz, 3) * (w > 0)
        cor = bilinear(v.img, uv[:, 0], uv[:, 1])
        log('  folha az %.0f: %d pontos' % (v.az, int((w > 0.01).sum())))
        C += w[:, None] * cor; W += w
    C /= np.maximum(W, 1e-9)[:, None]
    return C, W


def preencher(P, C, conhecido, raio=0.012):
    """preenchimento harmónico (raio nas unidades de P): os pontos não conhecidos levam a cor que interpola a dos
    conhecidos à volta (grafo dos vizinhos mais perto, só perto dos buracos)"""
    import scipy.sparse as sp, scipy.sparse.linalg as spl
    falta = ~conhecido
    if not falta.any(): return C
    arv = cKDTree(P)
    sub = np.unique(np.concatenate(arv.query_ball_point(P[falta][::5], raio)))
    sub = np.union1d(sub, np.nonzero(falta)[0])
    _, jn = cKDTree(P[sub]).query(P[sub], k=9)
    n_ = len(sub); I_ = np.repeat(np.arange(n_), 8); J_ = jn[:, 1:].ravel()
    A_ = sp.csr_matrix((np.ones(len(I_)), (I_, J_)), shape=(n_, n_)); A_ = ((A_ + A_.T) > 0).astype(float)
    L_ = sp.diags(np.asarray(A_.sum(1)).ravel()) - A_
    u = falta[sub]; f_ = ~u
    if not f_.any(): return C
    rhs = -(L_[u][:, f_] @ C[sub][f_])
    M_ = L_[u][:, u].tocsc() + sp.identity(u.sum()) * 1e-9
    fac = spl.factorized(M_)
    C = C.copy(); c_ = C[sub].copy(); c_[u] = np.stack([fac(rhs[:, k]) for k in range(3)], 1); C[sub] = c_
    return C
