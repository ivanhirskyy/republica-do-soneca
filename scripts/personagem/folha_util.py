# A folha de vistas sem óculos (limpo_folha.py) como referência da cabeça do Personaije: o alinhamento da folha ao
# humano, as silhuetas de cada vista (para o casco visual: a cabeça não pode sair delas) e as câmaras das vistas
# onde o mediapipe não apanha a cara (perfis e costas).
# Referencial da folha: o dos marcos triangulados (x para a esquerda dele, y para trás, z para cima; píxeis da vista
# de frente). Uma câmara (az, k, cx, cy) leva P a (cx + k (P . dimg(az)), cy - k P_z) na folha inteira.
import numpy as np
from PIL import Image
from scipy import ndimage

dimg = lambda a: np.array([np.cos(np.radians(a)), np.sin(np.radians(a)), 0.0])
dcam = lambda a: np.array([np.sin(np.radians(a)), -np.cos(np.radians(a)), 0.0])


def alinhar(Pf, Q, m, it=10):
    """semelhança + escala só em y que leva os marcos da folha Pf[m] aos Q[m] (metros do humano);
    devolve (folha -> humano, humano -> folha)"""
    A = Pf[m]
    for _ in range(it):
        ma, mb = A.mean(0), Q[m].mean(0)
        U, s, Vt = np.linalg.svd((Q[m] - mb).T @ (A - ma))
        R = U @ np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))]) @ Vt; e = s.sum() / ((A - ma) ** 2).sum()
        Y = (Q[m] - mb) @ R / e; Pc = Pf[m] - Pf[m].mean(0)
        ey = float((Y[:, 1] * Pc[:, 1]).sum() / (Pc[:, 1] ** 2).sum())
        A = Pf[m] * np.array([1, ey, 1])
    ida = lambda p: ((np.asarray(p) * np.array([1, ey, 1])) - ma) @ R.T * e + mb
    volta = lambda q: (((np.asarray(q) - mb) @ R) / e + ma) / np.array([1, ey, 1])
    return ida, volta


class Vista:
    """uma célula da folha: a imagem ampliada, a silhueta (cabeça e ombros contra o fundo liso) e a câmara"""
    AMP = 4

    def __init__(s, folha, caixa, az, k, cx, cy):
        s.caixa = [int(v) for v in caixa]; s.az, s.k, s.cx, s.cy = float(az), float(k), float(cx), float(cy)
        x0, y0, x1, y1 = s.caixa; A = s.AMP
        im = folha.crop((x0, y0, x1, y1)).resize(((x1 - x0) * A, (y1 - y0) * A), Image.LANCZOS)
        s.img = np.asarray(im).astype(np.float32)
        fundo = np.median(np.r_[s.img[:6 * A].reshape(-1, 3), s.img[:, :3 * A].reshape(-1, 3), s.img[:, -3 * A:].reshape(-1, 3)], 0)
        fig = np.abs(s.img - fundo).sum(2) > 40
        fig[-2 * A:] |= fig[-2 * A - 1]          # o corpo continua para baixo da célula
        fig = ndimage.binary_closing(fig, iterations=2 * A)
        fig = ndimage.binary_fill_holes(fig)
        # os picos do cabelo: a silhueta alisada (o volume do cabelo, não as pontas)
        fig = ndimage.gaussian_filter(fig.astype(np.float32), 1.5 * A) > 0.5
        s.fig = fig
        s.fora = ndimage.distance_transform_edt(~fig) / A     # píxeis da folha até à silhueta (fora)
        s.dentro = ndimage.distance_transform_edt(fig) / A

    def proj(s, P):
        return np.stack([s.cx + s.k * (P @ dimg(s.az)), s.cy - s.k * P[..., 2]], -1)

    def dist(s, P):
        """distância com sinal à silhueta (+ fora), em unidades da folha (as dos marcos)"""
        uv = s.proj(P); x0, y0 = s.caixa[:2]; A = s.AMP
        u = np.clip(((uv[:, 0] - x0) * A).astype(int), 0, s.fig.shape[1] - 1)
        v = np.clip(((uv[:, 1] - y0) * A).astype(int), 0, s.fig.shape[0] - 1)
        d = s.fora[v, u] - s.dentro[v, u]
        # fora da célula: longe; acima dela, se a cabeça toca no topo (cortada), não se sabe: não conta (dentro)
        fora_c = (uv[:, 0] < x0) | (uv[:, 0] > s.caixa[2]) | (uv[:, 1] < y0)
        d = np.where(fora_c, 50.0, d)
        if s.fig[0].any():
            d = np.where(uv[:, 1] < y0 + 2, np.minimum(d, -50.0), d)
        return d / s.k


def vistas(fz, perfis=None):
    """as vistas da folha com câmara: as dos marcos (fz) e os perfis ([(caixa, az)]; a câmara estima-se pelas
    vizinhas da mesma fila e pela ponta do nariz, que é o ponto mais à frente da silhueta)"""
    folha = Image.open(str(fz['imagem'])).convert('RGB')
    vs = [Vista(folha, fz['caixas'][i], fz['az'][i], fz['k'][i], fz['cx'][i], fz['cy'][i]) for i in range(len(fz['az']))]
    P = fz['P']
    for caixa, az in (perfis or []):
        fila = [v for v in vs if v.caixa[1] == caixa[1]]
        k = float(np.mean([v.k for v in fila if abs(v.az) > 40])); cy = float(np.mean([v.cy for v in fila]))
        v = Vista(folha, caixa, az, k, 0.0, cy)
        # ponta do nariz (marco 1) à altura dela: o x mais à frente da silhueta
        row = int((cy - k * P[1, 2] - caixa[1]) * v.AMP)
        cols = np.nonzero(v.fig[np.clip(row, 0, v.fig.shape[0] - 1)])[0]
        xn = caixa[0] + (cols.min() if az > 0 else cols.max()) / v.AMP
        v.cx = xn - k * (P[1] @ dimg(az))
        vs.append(v)
    return vs


def casco(vs, P, N=None, perto=0.008, rasante=0.3):
    """distância (aproximada) ao casco visual: o máximo das distâncias às silhuetas, + fora.
    Com as normais N, um ponto dentro de todas só conta (negativo) se for do contorno de alguma vista (a normal rasante
    a ela e a silhueta a menos de `perto`): os outros pontos de dentro não têm de chegar ao casco (0)"""
    d = np.array([v.dist(P) for v in vs]); m = d.max(0)
    if N is None: return m
    cont = np.array([(np.abs(N @ dcam(v.az)) < rasante) & (d[i] > -perto) & (d[i] < 1) for i, v in enumerate(vs)])
    dentro_c = np.where(cont, d, -np.inf).max(0)      # a vista onde está mais perto do contorno
    return np.where(m > 0, m, np.where(np.isfinite(dentro_c), np.minimum(dentro_c, 0), 0.0))


def mascara(v, Q, tri):
    """a silhueta (na grelha ampliada da célula) da malha Q (referencial da folha) pela câmara da vista"""
    from PIL import ImageDraw
    x0, y0 = v.caixa[:2]; A = v.AMP
    uv = (v.proj(Q) - np.array([x0, y0])) * A
    m = Image.new('L', (v.fig.shape[1], v.fig.shape[0]), 0); dr = ImageDraw.Draw(m)
    for t in uv[tri]:
        dr.polygon([tuple(p) for p in t], fill=255)
    return np.asarray(m) > 0


def ajustar_camara(folha, caixa, az, Q, tri, queixo_z, k0):
    """a câmara de uma vista sem marcos (as de trás): k, cx, cy que põem a silhueta da cabeça (acima do queixo) em cima
    da da célula (máximo da sobreposição)"""
    from scipy.optimize import minimize
    v = Vista(folha, caixa, az, k0, 0.0, 0.0)
    x0, y0 = v.caixa[:2]; A = v.AMP
    cab = tri[Q[tri][:, :, 2].min(1) > queixo_z - 15]
    rows = np.nonzero(v.fig.any(1))[0]; topo = rows.min() / A + y0
    cols = np.nonzero(v.fig[int((topo - y0 + 25) * A)])[0]; meio = x0 + (cols.min() + cols.max()) / 2 / A
    def custo(p):
        v.k, v.cx, v.cy = p
        m = mascara(v, Q, cab)
        lim = int(np.clip((v.cy - v.k * queixo_z - y0) * A, 1, m.shape[0]))
        a_, b_ = m[:lim], v.fig[:lim]
        return 1 - (a_ & b_).sum() / max((a_ | b_).sum(), 1)
    # o ponto de partida: o topo e o meio da cabeça
    v.k = k0; v.cx = meio - k0 * (Q[cab.ravel()] @ dimg(az)).mean(); v.cy = topo + k0 * Q[cab.ravel(), 2].max()
    r = minimize(custo, [v.k, v.cx, v.cy], method='Nelder-Mead', options={'xatol': 0.05, 'fatol': 1e-4, 'maxiter': 150,
                 'initial_simplex': np.array([[v.k, v.cx, v.cy], [v.k * 1.08, v.cx, v.cy], [v.k, v.cx + 4, v.cy], [v.k, v.cx, v.cy + 4]])})
    v.k, v.cx, v.cy = r.x
    return v, 1 - r.fun
