# pinta o corpo e a cabeça (malhas reduzidas, com UV) com as imagens reais: 4 vistas do corpo + 5 grandes planos da cabeça.
# Cada vista é uma câmara ortográfica com azimute conhecido; escala e centro ajustam-se pela silhueta.
# uso: python pintar.py dec_prefixo pasta_imagens saida_prefixo [T]
import json, os, sys, time, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

pref, pasta, saida = sys.argv[1:4]
T = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
AXILA_R = float(os.environ.get('AXILA_R', '0'))   # alisamento das axilas (desligado: os remendos já têm cor uniforme)
CAMS_FIXAS = {c['nome']: c for c in json.load(open(os.environ['CAMS']))} if os.environ.get('CAMS') else None
JUNTAS = json.load(open(sys.argv[5])) if len(sys.argv) > 5 else None   # opcional: juntas.json para limpar os braços
partes = {k: dict(np.load(f'{pref}_{k}.npz')) for k in ('corpo', 'cabeca')}
# malha toda (para a visibilidade e para as silhuetas)
co_all = np.concatenate([partes['corpo']['co'], partes['cabeca']['co']])
tri_all = np.concatenate([partes['corpo']['tri'], partes['cabeca']['tri'] + len(partes['corpo']['co'])])
ZTOPO = co_all[:, 2].max()

# imagens: nome, ficheiro, azimute (0 = frente, 90 = lado esquerdo dele, 180 = costas, 270 = lado direito), tipo
VISTAS = [('frente', '1.png', 0, 'corpo'), ('esquerda', '3.png', 90, 'corpo'), ('costas', '2.png', 180, 'corpo'), ('direita', '4.png', 270, 'corpo'),
          ('c_frente', '5.png', 0, 'cab'), ('c_esquerda', '6.png', 90, 'cab'), ('c_direita', '7.png', 270, 'cab'), ('c_34', '8.png', 40, 'cab'), ('c_costas', '9.png', 180, 'cab')]


def normais(co, tri):
    fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    vn = np.zeros_like(co)
    for k in range(3): np.add.at(vn, tri[:, k], fn)
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)


def rasterizar(xy, z, Wd, Hd):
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
        if abs(den) < 1e-14: continue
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


def procura(fun, x, passos, voltas=4):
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


class Vista:
    def __init__(s, az, k, cx, cy):
        s.az, s.k, s.cx, s.cy = az, k, cx, cy
    def dir(s):
        a = np.radians(s.az); return np.array([np.sin(a), -np.cos(a), 0.0])     # do modelo para a câmara (frente = -Y)
    def dir_img(s):
        a = np.radians(s.az); return np.array([np.cos(a), np.sin(a), 0.0])      # direita da imagem
    def proj(s, P):
        return np.stack([s.cx + s.k * (P @ s.dir_img()), s.cy - s.k * P[..., 2]], -1)
    def prof(s, P): return P @ s.dir()


def mascara(img):
    """figura vs fundo cinzento liso"""
    bg = np.median(np.concatenate([img[:20].reshape(-1, 3), img[:, :20].reshape(-1, 3), img[:, -20:].reshape(-1, 3)]), 0)
    d = np.abs(img - bg).sum(-1)
    sat = img.max(-1) - img.min(-1)
    m = (d > 0.10) | (sat > 0.08)
    m = ndimage.binary_opening(m, iterations=2)
    lab, n = ndimage.label(m)
    if n > 1:
        tam = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (1 + np.argmax(tam))
    return ndimage.binary_fill_holes(m)


def silhueta(v, co, Wd, Hd, red, zmin=None):
    """vértices projetados a 1/red da resolução + fecho morfológico"""
    q = v.proj(co) / red
    if zmin is not None: q = q[co[:, 2] > zmin]
    s = np.zeros((Hd // red, Wd // red), bool)
    qi = np.round(q).astype(int)
    ok = (qi[:, 0] >= 0) & (qi[:, 0] < s.shape[1]) & (qi[:, 1] >= 0) & (qi[:, 1] < s.shape[0])
    s[qi[ok, 1], qi[ok, 0]] = True
    return ndimage.binary_fill_holes(ndimage.binary_closing(s, iterations=2))


def e_braco_f(P):
    def dseg(X, a, b):
        a, b = np.array(a), np.array(b); ab = b - a
        t = np.clip(((X - a) @ ab) / (ab @ ab), 0, 1)
        return np.linalg.norm(X - (a + t[:, None] * ab), axis=1)
    J = JUNTAS
    braco = np.full(len(P), np.inf); resto = np.full(len(P), np.inf)
    for l in ('Left', 'Right'):
        mao = (np.array(J[l + 'Indicador']) + np.array(J[l + 'Mindinho'])) / 2
        for a_, b_ in ((J[l + 'Arm'], J[l + 'ForeArm']), (J[l + 'ForeArm'], J[l + 'Hand']), (J[l + 'Hand'], mao)):
            braco = np.minimum(braco, dseg(P, a_, b_))
        for a_, b_ in ((J[l + 'UpLeg'], J[l + 'Leg']), (J[l + 'Leg'], J[l + 'Foot'])):
            resto = np.minimum(resto, dseg(P, a_, b_))
    anca = (np.array(J['LeftUpLeg']) + np.array(J['RightUpLeg'])) / 2
    pesc = (np.array(J['LeftArm']) + np.array(J['RightArm'])) / 2
    resto = np.minimum(resto, dseg(P, anca, pesc) - 0.08)   # o tronco é largo
    return braco < resto


# ---------- ajustar as câmaras ----------
# com as juntas, as vistas do corpo ajustam-se sem os braços (nas imagens geradas os braços nem sempre estão na mesma pose)
co_sil = co_all[~e_braco_f(co_all)] if JUNTAS is not None else co_all
t0 = time.time()
cams = []
K_CORPO = None   # as 4 vistas do corpo foram geradas com o mesmo enquadramento: a mesma escala
for nome, f, az, tipo in VISTAS:
    img = np.asarray(Image.open(f'{pasta}/{f}').convert('RGB')).astype(np.float32) / 255
    Hd, Wd, _ = img.shape
    M = mascara(img)
    red = 4
    Mr = M[::red, ::red][:Hd // red, :Wd // red]
    rr = np.flatnonzero(M.any(1)); topo_px = rr.min()
    if tipo == 'corpo':
        k0 = (rr.max() - rr.min()) / (co_all[:, 2].max() - co_all[:, 2].min())
        zmin = None
    else:
        k0 = 0.80 * Hd / 0.16
        zmin = ZTOPO - 0.13          # só a cabeça (os ombros dos grandes planos não contam)
    cols = np.flatnonzero(M[topo_px:topo_px + Hd // 6].any(0)) if tipo == 'cab' else np.flatnonzero(M.any(0))
    v0 = Vista(az, k0, 0, 0)
    u_topo = v0.proj(co_all[co_all[:, 2] > ZTOPO - 0.03])[:, 0].mean()
    meio = (cols.min() + cols.max()) / 2
    def cria(x):
        k, dx, dy, daz = x
        v = Vista(az + daz, k, 0, 0)
        if tipo == 'cab':
            ut = v.proj(co_all[co_all[:, 2] > ZTOPO - 0.03])[:, 0].mean()
        else:
            px = v.proj(co_all)[:, 0]; ut = (px.min() + px.max()) / 2
        return Vista(az + daz, k, meio - ut + dx, topo_px + k * ZTOPO + dy)
    alvo = {'co': co_all, 'a': Mr}
    def score(x):
        v = cria(x)
        s = silhueta(v, alvo['co'], Wd, Hd, red, zmin)
        a = alvo['a']
        if zmin is not None:
            lim = int((v.cy - v.k * zmin) / red); a = a.copy(); a[max(lim, 0):] = False; s[max(lim, 0):] = False
        return (s & a).sum() / ((s | a).sum() + 1)
    if tipo == 'corpo' and K_CORPO is not None: k0 = K_CORPO
    # as imagens geradas por IA não têm todas exatamente o mesmo enquadramento: cada vista afina a sua escala
    passos = [k0 * 0.015 if (tipo == 'corpo' and K_CORPO is not None) else k0 * 0.04, Wd * 0.01, Hd * 0.01, 6.0 if az % 90 else (0.0 if tipo == 'corpo' else 3.0)]
    if CAMS_FIXAS is not None:
        # câmaras já ajustadas noutra malha da mesma pessoa (p.ex. a gerada, densa, quando se pinta o molde)
        cf = CAMS_FIXAS[nome]; v = Vista(cf['az'], cf['k'], cf['cx'], cf['cy']); sc = float('nan')
    else:
        sc, x = procura(score, [k0, 0.0, 0.0, 0.0], passos, voltas=4)
        v = cria(x)
    if tipo == 'corpo' and JUNTAS is not None and CAMS_FIXAS is None:
        # braços da foto noutra pose? reajusta sem os braços, contra um alvo fixo (a silhueta da foto sem o que fica
        # longe do tronco da malha), para não puxar para uma malha mais pequena
        qa = np.round(v.proj(co_all[e_braco_f(co_all)])).astype(int)
        dq = (qa[:, 0] >= 0) & (qa[:, 0] < Wd) & (qa[:, 1] >= 0) & (qa[:, 1] < Hd)
        if ndimage.binary_erosion(M, iterations=3)[qa[dq, 1], qa[dq, 0]].mean() < 0.7:
            alvo['co'] = co_sil
            alvo['a'] = Mr & ndimage.binary_dilation(silhueta(v, co_sil, Wd, Hd, red), iterations=8)
            sc, x = procura(score, x, [p_ * 0.5 for p_ in passos], voltas=4)
            v = cria(x)
            print(f'   {nome}: reajustada sem os braços')
    if tipo == 'corpo' and K_CORPO is None: K_CORPO = v.k
    print(f'{nome}: iou {sc:.3f} k {v.k:.0f} az {v.az:.1f}  ({time.time() - t0:.0f} s)', flush=True)
    braco_ok = 1.0
    if tipo == 'corpo' and JUNTAS is not None:
        qa = np.round(v.proj(co_all[e_braco_f(co_all)])).astype(int)
        dentro_ = (qa[:, 0] >= 0) & (qa[:, 0] < Wd) & (qa[:, 1] >= 0) & (qa[:, 1] < Hd)
        Me_ = ndimage.binary_erosion(M, iterations=3)
        braco_ok = Me_[qa[dentro_, 1], qa[dentro_, 0]].mean()
        print(f'   braços dentro da silhueta: {braco_ok:.2f}')
    cams.append(dict(nome=nome, img=img, M=M, v=v, tipo=tipo, braco_ok=braco_ok))
    # verificação: silhueta da malha sobre a imagem
    chk = (img * 0.6).copy(); s = ndimage.zoom(silhueta(v, co_all, Wd, Hd, red, zmin), red, order=0)[:Hd, :Wd]
    chk[:s.shape[0], :s.shape[1]][s] = chk[:s.shape[0], :s.shape[1]][s] * 0.5 + np.array([0, 0.5, 0])
    Image.fromarray((np.clip(chk, 0, 1) * 255).astype(np.uint8)).resize((Wd // 3, Hd // 3)).save(f'{saida}_chk_{nome}.png')

json.dump([{'nome': c['nome'], 'az': c['v'].az, 'k': c['v'].k, 'cx': c['v'].cx, 'cy': c['v'].cy} for c in cams], open(f'{saida}_cams.json', 'w'), indent=1)
if os.environ.get('SO_CAMS'): sys.exit(0)

# ---------- pintar cada parte ----------


vn_all = normais(co_all, tri_all)
BRACO_M = dict(np.load(os.environ['BRACO_MALHA'] + '_corpo.npz')) if os.environ.get('BRACO_MALHA') else None
zbufs = {}
for c in cams:
    v = c['v']; Hd, Wd = c['M'].shape
    xy = v.proj(co_all[tri_all]); z = v.prof(co_all[tri_all])
    zbufs[c['nome']], tidc, _ = rasterizar(xy, z, Wd, Hd)
    c['braco'] = None
    if JUNTAS is not None:
        nc = len(partes['corpo']['tri'])
        tb = np.zeros(len(tri_all) + 1, bool)
        tb[:nc] = e_braco_f(co_all[tri_all[:nc]].mean(1))
        if 'braco' in partes['corpo']: tb[:nc] = partes['corpo']['braco'][partes['corpo']['tri']].mean(1) > 0.5
        bm = tb[tidc] & (tidc >= 0)
        if c['tipo'] == 'corpo' and 'braco' in partes['corpo']:
            # malha-molde: os braços dela estão em pose A, não na das fotos; não tapam o tronco (z-buffer só do resto)
            # nem entram na máscara dos braços da foto
            sem = ~tb[:len(tri_all)]
            zbufs[c['nome'] + '_tronco'], _, _ = rasterizar(xy[sem], z[sem], Wd, Hd)
            bm = np.zeros_like(bm)
        if os.environ.get('BRACO_MALHA') and c['tipo'] == 'corpo':
            # os braços da malha densa (a que deu as câmaras) coincidem com os das fotos; os do molde nem sempre
            bmc = BRACO_M['co']; bmt = BRACO_M['tri']
            _, tid2, _ = rasterizar(v.proj(bmc[bmt]), v.prof(bmc[bmt]), Wd, Hd)
            tb2 = np.r_[e_braco_f(bmc[bmt].mean(1)), False]
            bm = bm | (tb2[tid2] & (tid2 >= 0))
        c['braco'] = ndimage.binary_dilation(bm, iterations=max(2, int(round(c['v'].k * 0.012))))
        c['braco_suave'] = np.clip(2 * ndimage.gaussian_filter(c['braco'].astype(np.float32), c['v'].k * 0.01), 0, 1)   # sem corte seco
    print('z-buffer', c['nome'], f'{time.time() - t0:.0f} s', flush=True)
    # imagem com as cores estendidas para fora da silhueta (o fundo não vaza) e confiança perto da borda
    Me = ndimage.binary_erosion(c['M'], iterations=2)
    idx = ndimage.distance_transform_edt(~Me, return_distances=False, return_indices=True)
    c['pad'] = c['img'][idx[0], idx[1]]
    c['borda'] = np.clip(ndimage.distance_transform_edt(c['M']) / 6.0, 0, 1)

desloc = 0
for parte in ('corpo', 'cabeca'):
    co, tri, tuv = partes[parte]['co'], partes[parte]['tri'], partes[parte]['tuv']
    vn = vn_all[desloc:desloc + len(co)]
    uvpx = np.stack([tuv[..., 0] * T, (1 - tuv[..., 1]) * T], -1)
    _, tidT, bcT = rasterizar(uvpx, np.zeros(uvpx.shape[:2]), T, T)
    cobre = tidT >= 0
    tt = tidT[cobre]; bb = bcT[cobre]
    P = (co[tri[tt]] * bb[..., None]).sum(1); N = (vn[tri[tt]] * bb[..., None]).sum(1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    print(parte, 'texels', cobre.sum(), f'{time.time() - t0:.0f} s', flush=True)
    CS, WS = [], []
    e_braco_P = e_braco_f(P) if (JUNTAS is not None and parte == 'corpo') else None
    # malha-molde: as mãos têm outra pose que a das fotos; não se pintam com elas, enchem-se com a pele do pulso
    h_mao = (partes[parte]['mao'][tri[tt]] * bb).sum(1) if 'mao' in partes[parte] else np.zeros(len(P))
    h_suave = h_mao
    braco_s = None   # quanto é braço, de 0 a 1 (transição gradual: uma fronteira seca faz um corte na textura)
    if e_braco_P is not None and 'braco' in partes[parte]:
        import scipy.sparse as sp
        _, sold = np.unique(np.round(co, 6), axis=0, return_inverse=True); sold = sold.ravel(); ts = sold[tri]
        I_ = np.r_[ts[:, 0], ts[:, 1], ts[:, 2]]; J_ = np.r_[ts[:, 1], ts[:, 2], ts[:, 0]]; nsv = sold.max() + 1
        A_ = sp.csr_matrix((np.ones(2 * len(I_)), (np.r_[I_, J_], np.r_[J_, I_])), shape=(nsv, nsv)); A_.data[:] = 1
        An_ = sp.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
        bw = np.bincount(sold, partes[parte]['braco'], nsv) / np.maximum(np.bincount(sold, None, nsv), 1)
        for _ in range(int(os.environ.get('BRACO_ALISA', '40'))): bw = An_ @ bw   # os pesos do molde saltam de 0 a 1 num triângulo
        hb = (bw[ts[tt]] * bb).sum(1)   # malha-molde: o braço sai dos pesos
        e_braco_P = hb > 0.5; braco_s = np.clip((hb - 0.5) / 0.4, 0, 1)
        # a mão alisada pela malha: o peso da mão do molde salta de 0 a 1 em um ou dois anéis e a passagem da foto
        # para a cor da mão fazia uma linha de luva no pulso
        hsw = np.zeros(nsv); np.maximum.at(hsw, sold, partes[parte]['mao'])
        for _ in range(int(os.environ.get('MAO_ALISA', '30'))): hsw = An_ @ hsw
        h_suave = (hsw[ts[tt]] * bb).sum(1)
    if e_braco_P is not None: e_braco_P = e_braco_P | (h_mao > 0.2)
    for c in cams:
        v = c['v']; Hd, Wd = c['M'].shape
        q = v.proj(P); d = v.prof(P)
        qi = np.floor(q).astype(int)
        dentro = (qi[:, 0] >= 1) & (qi[:, 0] < Wd - 2) & (qi[:, 1] >= 1) & (qi[:, 1] < Hd - 2)
        vis = np.zeros(len(P), bool)
        zb = zbufs[c['nome']]
        vis[dentro] = d[dentro] >= zb[qi[dentro, 1], qi[dentro, 0]] - 0.004
        if c['nome'] + '_tronco' in zbufs and e_braco_P is not None:
            zt = zbufs[c['nome'] + '_tronco']; vt = np.zeros(len(P), bool)
            vt[dentro] = d[dentro] >= zt[qi[dentro, 1], qi[dentro, 0]] - 0.004
            vis = np.where(e_braco_P, vis, vt)
        fac = np.abs(N @ v.dir())   # há triângulos com a normal ao contrário; a visibilidade já escolhe a superfície da frente
        if c['tipo'] == 'cab':
            peso = 4.0 if parte == 'cabeca' else 1.0
            peso_z = np.clip((P[:, 2] - (ZTOPO - 0.2)) / 0.04, 0, 1)         # os grandes planos só pintam da clavícula para cima
        else:
            peso = 0.3 if parte == 'cabeca' else 1.0
            peso_z = 1.0
        w = vis * fac ** 3 * peso * peso_z * (fac > 0.25)   # de raspão a imagem estica e faz riscas
        if parte == 'corpo' and c['nome'] in ('esquerda', 'direita'):
            # na frente do tronco manda a foto de frente: as de lado veem as pregas (debaixo do peito) de perfil,
            # como linhas nítidas, e projetam-nas onde a forma do molde já não lhes corresponde
            frontal = (P[:, 1] < 0) * np.abs(N[:, 1])
            if e_braco_P is not None: frontal = frontal * (~e_braco_P if braco_s is None else 1 - braco_s)
            w = w * (1 - 0.95 * np.clip((frontal - float(os.environ.get('FRENTE_F', '0.35'))) / 0.2, 0, 1))
        if c['braco'] is not None and parte == 'corpo':
            if c['braco_ok'] < 0.7:   # braços desta foto noutra pose
                w = w * (np.where(e_braco_P, 0.02, 1.0) if braco_s is None else 1 - 0.98 * braco_s)
            fora = ~e_braco_P
            fora_s = fora.astype(np.float32) if braco_s is None else 1 - braco_s
            tapa = fora_s * c['braco_suave'][np.clip(qi[:, 1], 0, Hd - 1), np.clip(qi[:, 0], 0, Wd - 1)]
            # o braço da foto à frente do tronco: a amostra é a cor do braço; nem como último recurso (a difusão enche)
            w = w * (1 - 0.99 * tapa) * (tapa < 0.9)
        qc = np.clip(q, 0, [Wd - 1.001, Hd - 1.001]); fx, fy = np.floor(qc[:, 0]).astype(int), np.floor(qc[:, 1]).astype(int)
        ax_, ay_ = (qc[:, 0] - fx)[:, None], (qc[:, 1] - fy)[:, None]
        pad = c['pad']
        col = pad[fy, fx] * (1 - ax_) * (1 - ay_) + pad[fy, fx + 1] * ax_ * (1 - ay_) + pad[fy + 1, fx] * (1 - ax_) * ay_ + pad[fy + 1, fx + 1] * ax_ * ay_
        w = w * (0.01 + 0.99 * c['borda'][fy, fx])
        w = w * np.clip((0.6 - h_mao) / 0.4, 0, 1) * np.clip((0.5 - h_suave) / 0.35, 0, 1)
        CS.append(col.astype(np.float32)); WS.append(w.astype(np.float32))
        print('   ', c['nome'], 'dentro %.2f vis %.2f fac>0 %.2f w>0 %.2f' % (dentro.mean(), vis.mean(), (fac > 0).mean(), (w > 0).mean()))
    CS = np.stack(CS, 1); WS = np.stack(WS, 1)
    if parte == 'corpo':
        # cor do fundo das fotos (cinzento azulado): as vistas de raspão apanham-no à beira da silhueta (riscas brancas)
        fundo_c = np.array([0.71, 0.715, 0.73], np.float32)
        e_fundo = (np.linalg.norm(CS - fundo_c, axis=-1) < 0.09) & (CS[..., 2] >= CS[..., 0])
        # claro e sem cor não é pele nem calção (o calção é escuro): reflexos e restos do fundo à beira da silhueta
        sat_ = CS.max(-1) - CS.min(-1); lum_ = CS @ np.array([0.3, 0.59, 0.11], np.float32)
        e_fundo |= (lum_ > 0.5) & (sat_ < 0.08)
        WS = WS * ~e_fundo
        print('   amostras com a cor do fundo: %.2f%%' % (100 * (e_fundo & (WS == 0)).mean()))
    # pele ou calção: cada vista diz o que vê (pela cor), vota-se por texel (suavizado na malha) e só se misturam
    # as amostras da classe vencedora. Pés, pernas abaixo do joelho, braços e peito são sempre pele.
    pele_t = None
    if JUNTAS is not None and parte == 'corpo':
        J = JUNTAS
        e_pele = lambda C: (C[..., 0] / (C[..., 2] + 0.03) > 1.18) & (C[..., 0] > 0.2)
        pele_s = e_pele(CS)
        Wn = WS ** 2   # peso absoluto: vistas fracas (de raspão, tapadas) quase não votam
        Wn = Wn / np.percentile(Wn.max(1)[Wn.max(1) > 0], 50)
        nvx = len(co); num = np.zeros(nvx); den = np.zeros(nvx)
        sw = (Wn * pele_s).sum(1); wt = Wn.sum(1)
        for k in range(3):
            np.add.at(num, tri[tt, k], sw * bb[:, k]); np.add.at(den, tri[tt, k], wt * bb[:, k])
        import scipy.sparse as sp
        I_ = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2]]); J_ = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0]])
        A_ = sp.csr_matrix((np.ones(2 * len(I_)), (np.r_[I_, J_], np.r_[J_, I_])), shape=(nvx, nvx)); A_.data[:] = 1
        An_ = sp.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
        # o voto espalha-se pela malha com o peso: onde a evidência é fraca manda a vizinhança
        den0 = den.copy()
        for _ in range(40):
            num = 0.5 * num + 0.5 * (An_ @ num); den = 0.5 * den + 0.5 * (An_ @ den)
        sv = np.where(den > 1e-9, num / np.maximum(den, 1e-9), 0.5)
        if 'braco' in partes[parte] and os.environ.get('CINTA', '1') == '1':
            # cintura onde nenhuma foto vê (de lado, tapada pelo braço): o voto espalhado fazia uma faixa cinzenta
            # esborratada. Aí o cós segue a altura a que está nas fotos, interpolada à volta do corpo.
            anca_ = (J['LeftUpLeg'][2] + J['RightUpLeg'][2]) / 2
            cv_ = co; bv_ = partes[parte]['braco']
            faixa_ = (cv_[:, 2] > anca_ - 0.06) & (cv_[:, 2] < anca_ + 0.2) & (bv_ < 0.3)
            thr_ = 0.08 * np.median(den0[den0 > 0])
            conf_ = den0 > thr_
            ar_ = np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]
            fr_ = ar_[conf_[ar_].all(1) & faixa_[ar_].all(1) & ((sv[ar_[:, 0]] - 0.5) * (sv[ar_[:, 1]] - 0.5) < 0)]
            if len(fr_) > 20:
                u_ = (0.5 - sv[fr_[:, 0]]) / (sv[fr_[:, 1]] - sv[fr_[:, 0]])
                pz = cv_[fr_[:, 0]] + (cv_[fr_[:, 1]] - cv_[fr_[:, 0]]) * u_[:, None]
                th = np.arctan2(pz[:, 1], pz[:, 0]); nb = 36
                kb = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb
                hz = np.full(nb, np.nan)
                for k in range(nb):
                    if (kb == k).sum() >= 3: hz[k] = np.median(pz[kb == k, 2])
                okb = ~np.isnan(hz)
                if okb.sum() >= 4:
                    xs = np.nonzero(okb)[0]
                    hz = np.interp(np.arange(nb), np.r_[xs - nb, xs, xs + nb], np.r_[hz[xs], hz[xs], hz[xs]])
                    tv = (np.arctan2(cv_[:, 1], cv_[:, 0]) + np.pi) / (2 * np.pi) * nb - 0.5
                    hv = np.interp(tv, np.arange(-1, nb + 1), np.r_[hz[-1], hz, hz[0]])
                    sv_h = np.clip(0.5 + (cv_[:, 2] - hv) / 0.006, 0, 1)
                    c_ = np.clip(den0 / thr_, 0, 1) * faixa_ + (~faixa_)
                    sv = c_ * sv + (1 - c_) * sv_h
                    print('   cintura: cós a %d alturas, %d vértices sem evidência' % (okb.sum(), ((c_ < 0.5) & faixa_).sum()))
        S_t = (sv[tri[tt]] * bb).sum(1)
        joelho = (J['LeftLeg'][2] + J['RightLeg'][2]) / 2
        anca = (J['LeftUpLeg'][2] + J['RightUpLeg'][2]) / 2; ombro = (J['LeftArm'][2] + J['RightArm'][2]) / 2
        peito = anca + 0.45 * (ombro - anca)
        forca = e_braco_P | (P[:, 2] < joelho) | (P[:, 2] > peito)
        pele_t = (S_t > 0.5) | forca
        lum_s = CS @ np.array([0.3, 0.59, 0.11], np.float32)
        ref_p = np.median(lum_s[pele_s & (WS > 0)])
        WS = WS * (pele_s == pele_t[:, None]) * ~(pele_t[:, None] & (lum_s < 0.5 * ref_p))
        print('   pele: %.1f%% dos texels, %.1f%% forçados; amostras rejeitadas %.1f%%' % (100 * pele_t.mean(), 100 * forca.mean(), 100 * (1 - (WS > 0).sum() / max((Wn > 0).sum(), 1))))
    # nivelamento entre vistas: cada vista leva um campo de correção de cor suave para concordar com as outras
    import scipy.sparse as sp
    nv_ = len(co)
    I_ = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
    J_ = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
    A_ = sp.csr_matrix((np.ones(len(I_)), (I_, J_)), shape=(nv_, nv_)); A_.data[:] = 1
    An_ = sp.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
    for volta in range(4):
        W0 = WS / (WS.max(1, keepdims=True) + 1e-9); W0 = W0 ** 1.5 * (W0 > 0.02)
        med = (CS * W0[..., None]).sum(1) / (W0.sum(1, keepdims=True) + 1e-9)
        tem = W0.sum(1) > 1e-5
        for vi in range(CS.shape[1]):
            r = med - CS[:, vi]
            wr = W0[:, vi] * tem / (1 + (np.linalg.norm(r, axis=1) / 0.25) ** 2)
            num = np.zeros((nv_, 3)); den = np.zeros(nv_)
            for k in range(3):
                np.add.at(num, tri[tt, k], r * (wr * bb[:, k])[:, None]); np.add.at(den, tri[tt, k], wr * bb[:, k])
            if not (den > 0).any(): continue
            g0 = num / np.maximum(den, 1e-9)[:, None]
            dw = np.clip(den / (np.percentile(den[den > 0], 75) + 1e-9), 0, 1) * 0.08
            g = g0 * (den > 0)[:, None]
            for _ in range(300):
                g = (dw[:, None] * g0 + An_ @ g) / (dw[:, None] + 1)
            CS[:, vi] += (g[tri[tt]] * bb[..., None]).sum(1).astype(np.float32)
        print('   nivelamento', volta, flush=True)
    # a vista que vê melhor manda (expoente alto), as que discordam da média perdem peso
    W0 = WS / (WS.max(1, keepdims=True) + 1e-9); W0 = W0 ** 3 * (W0 > 0.05)
    for _ in range(3):
        med = (CS * W0[..., None]).sum(1) / (W0.sum(1, keepdims=True) + 1e-9)
        dif = np.linalg.norm(CS - med[:, None], axis=-1)
        W0 = W0 * np.exp(-(dif / 0.15) ** 2)
    if parte == 'corpo' and int(os.environ.get('COSTURA_IT', '25')) > 0:
        # costuras entre vistas: o expoente alto troca de foto em poucos texels e as fotos não têm o mesmo tom nem as
        # mesmas sombras (fazia arestas retas no peito). Os pesos espalham-se pela malha (soldada nas costuras dos UV).
        import scipy.sparse as sp
        _, sl = np.unique(np.round(co, 6), axis=0, return_inverse=True); sl = sl.ravel(); ts_ = sl[tri]; nsl = sl.max() + 1
        I_ = np.r_[ts_[:, 0], ts_[:, 1], ts_[:, 2]]; J_ = np.r_[ts_[:, 1], ts_[:, 2], ts_[:, 0]]
        A_ = sp.csr_matrix((np.ones(2 * len(I_)), (np.r_[I_, J_], np.r_[J_, I_])), shape=(nsl, nsl)); A_.data[:] = 1
        An_ = sp.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
        Wn0 = W0 / (W0.sum(1, keepdims=True) + 1e-12)
        num = np.zeros((nsl, W0.shape[1])); den = np.zeros(nsl)
        for k in range(3):
            np.add.at(num, ts_[tt, k], Wn0 * bb[:, k:k + 1]); np.add.at(den, ts_[tt, k], bb[:, k])
        wv = num / np.maximum(den, 1e-9)[:, None]
        for _ in range(int(os.environ.get('COSTURA_IT', '25'))): wv = An_ @ wv
        W0s = (wv[ts_[tt]] * bb[..., None]).sum(1) * np.clip(WS / (WS.max(1, keepdims=True) + 1e-12) / 0.15, 0, 1)   # vistas fracas aqui (braço da foto à frente, de raspão) continuam de fora
        W0 = np.where((W0.sum(1) > 1e-5)[:, None], W0s + 1e-6 * W0, W0)
    wsum = W0.sum(1); ok = wsum > 1e-5
    col = np.zeros((len(P), 3), np.float32); col[ok] = (CS[ok] * W0[ok, :, None]).sum(1) / wsum[ok, None]
    # braços: o lado de dentro nunca se vê bem e apanha o calção ou sombras. Texels do braço muito mais escuros
    # que a pele do braço passam a ser preenchidos pela difusão.
    if JUNTAS is not None and parte == 'corpo':
        e_braco = e_braco_P
        lum = col @ np.array([0.3, 0.59, 0.11], np.float32)
        ref = np.median(lum[e_braco & ok & (wsum > np.percentile(wsum[ok], 50))])
        escuro = e_braco & (lum < float(os.environ.get('BRACO_ESCURO', '0')) * ref)   # (a votação pele/calção já trata disto)
        print('   braço: texels %d, escuros apagados %d (ref %.2f)' % (e_braco.sum(), (escuro & ok).sum(), ref))
        ok = ok & ~escuro
    # axilas: em repouso a dobra é minúscula e, com o braço no ar, estica muito; qualquer pormenor vira riscas.
    # Perto da axila fica só o tom médio da pele à volta (cor muito suavizada pela malha).
    axila_m = None
    if JUNTAS is not None and parte == 'corpo':
        mx = np.zeros(len(P))
        for l, sg in (('Left', 1), ('Right', -1)):
            A = np.array(J[l + 'Arm']) + np.array([-sg * 0.02, 0, -0.06])
            mx = np.maximum(mx, np.clip((AXILA_R - np.linalg.norm(P - A, axis=1)) / 0.03, 0, 1))
        axila_m = mx
    # o que nenhuma imagem vê: cor difundida pela malha
    _, solda = np.unique(np.round(co, 6), axis=0, return_inverse=True); solda = solda.ravel()
    tri = solda[tri]; nv = solda.max() + 1
    vc = np.zeros((nv, 3)); vw = np.zeros(nv)
    for k in range(3):
        np.add.at(vc, tri[tt[ok], k], col[ok] * bb[ok, k:k + 1]); np.add.at(vw, tri[tt[ok], k], bb[ok, k])
    temv = vw > 0.3; vc[temv] /= vw[temv, None]
    import scipy.sparse as sp
    I_ = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
    J_ = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
    A = sp.csr_matrix((np.ones(len(I_)), (I_, J_)), shape=(nv, nv)); A.data[:] = 1
    An = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    if pele_t is None:
        for _ in range(300):
            nov = An @ vc
            vc[~temv] = nov[~temv]
        col[~ok] = (vc[tri[tt[~ok]]] * bb[~ok, :, None]).sum(1)
    else:
        # cada classe preenche-se só com cor da mesma classe
        cls = np.zeros(nv); cw = np.zeros(nv)
        for k in range(3):
            np.add.at(cls, tri[tt, k], pele_t * bb[:, k]); np.add.at(cw, tri[tt, k], bb[:, k])
        pele_v = cls / np.maximum(cw, 1e-9) > 0.5
        for classe in (True, False):
            vcc = vc.copy(); conhecido = temv & (pele_v == classe)
            if not conhecido.any(): continue
            vcc[~conhecido] = vcc[conhecido].mean(0)
            if classe and 'mao' in partes[parte]:
                # mãos (nenhuma foto as pinta): começam com a cor do pulso do mesmo lado, não com a média do corpo
                # (a difusão não chega ao fundo da mão e ficavam mais pálidas que o antebraço)
                mv = np.zeros(nv); np.maximum.at(mv, solda, partes[parte]['mao'])
                cw_ = np.zeros((nv, 3)); cw_[solda] = co
                for sg in (-1, 1):
                    lado_ = np.sign(cw_[:, 0]) == sg
                    anel = lado_ & (mv > 0.3) & (mv < 0.6)
                    if anel.sum() < 5: continue
                    c0 = cw_[anel].mean(0)
                    # a pele do antebraço junto ao pulso (até ~13 cm), a que as fotos pintaram
                    pulso_ = conhecido & lado_ & (mv < 0.3) & (np.linalg.norm(cw_ - c0, axis=1) < 0.08)
                    if pulso_.sum() > 5: vcc[~conhecido & lado_ & (mv >= 0.3)] = np.median(vcc[pulso_], axis=0)
            for _ in range(400):
                nov = An @ vcc
                vcc[~conhecido] = nov[~conhecido]
            alvo = ~ok & (pele_t == classe)
            col[alvo] = (vcc[tri[tt[alvo]]] * bb[alvo, :, None]).sum(1)
    if pele_t is not None:
        # transição suave entre o que as fotos veem e o que foi preenchido (sem degraus serrilhados)
        # (a versão desfocada é por classe: pele com pele, calção com calção; misturadas faziam a mancha cinzenta na cintura)
        sv_ = np.zeros(nv); sw_ = np.zeros(nv)
        for k in range(3):
            np.add.at(sv_, tri[tt, k], ok * bb[:, k]); np.add.at(sw_, tri[tt, k], bb[:, k])
        sv_ /= np.maximum(sw_, 1e-9)
        for _ in range(int(os.environ.get('TRANS_IT', '30'))): sv_ = An @ sv_   # largo: com o braço no ar a axila (que nenhuma foto vê) fica à mostra
        borr = np.zeros_like(col)
        for classe in (True, False):
            m_ = (pele_t == classe).astype(np.float64)
            vs_ = np.zeros((nv, 3)); ws_ = np.zeros(nv)
            for k in range(3):
                np.add.at(vs_, tri[tt, k], col * (m_ * bb[:, k])[:, None]); np.add.at(ws_, tri[tt, k], m_ * bb[:, k])
            for _ in range(25): vs_ = An @ vs_; ws_ = An @ ws_
            vb_ = vs_ / np.maximum(ws_, 1e-9)[:, None]
            sel = pele_t == classe
            borr[sel] = (vb_[tri[tt[sel]]] * bb[sel, :, None]).sum(1)
        a_ = np.clip(((sv_[tri[tt]] * bb).sum(1) - 0.3) / 0.65, 0, 1)[:, None]
        a_ = np.minimum(a_, np.clip((0.5 - h_suave) / 0.35, 0, 1)[:, None])   # o pulso passa devagar da foto para a cor da mão
        col = col * a_ + borr * (1 - a_)
    if 'mao' in partes[parte] and (h_mao > 0.3).any():
        # mãos: só cor de preenchimento, ficavam lisas como uma luva. Escurecem-se as concavidades da malha (entre os
        # dedos, nas pregas, junto às unhas) e clareiam-se um pouco os nós, como faria a luz ambiente
        cw_ = np.zeros((nv, 3)); cw_[tri.ravel()] = co[partes[parte]['tri'].ravel()]
        nr_ = np.zeros((nv, 3)); e1 = cw_[tri[:, 1]] - cw_[tri[:, 0]]; e2 = cw_[tri[:, 2]] - cw_[tri[:, 0]]; fn = np.cross(e1, e2)
        for k in range(3): np.add.at(nr_, tri[:, k], fn)
        nr_ /= np.linalg.norm(nr_, axis=1, keepdims=True) + 1e-12
        cv = ((An @ cw_ - cw_) * nr_).sum(1)
        for _ in range(2): cv = An @ cv
        mv_ = np.zeros(nv); np.maximum.at(mv_, tri.ravel(), partes[parte]['mao'][partes[parte]['tri'].ravel()])
        ref_ = np.percentile(np.abs(cv[mv_ > 0.3]), 90) + 1e-12
        cvt = (cv[tri[tt]] * bb).sum(1) / ref_
        som = np.clip(1 - float(os.environ.get('MAO_AO', '0.22')) * np.clip(cvt, -0.6, 1.5), 0.6, 1.12)
        hm = np.clip((h_mao - 0.3) / 0.3, 0, 1)
        col = col * (1 + hm * (som - 1))[:, None]
        print('   mãos: sombreado das concavidades em %d texels' % (hm > 0).sum())
    if axila_m is not None and (axila_m > 0).any():
        vs = np.zeros((nv, 3)); vw2 = np.zeros(nv)
        for k in range(3):
            np.add.at(vs, tri[tt, k], col * bb[:, k:k + 1]); np.add.at(vw2, tri[tt, k], bb[:, k])
        vs /= np.maximum(vw2, 1e-9)[:, None]
        for _ in range(150): vs = An @ vs
        liso = (vs[tri[tt]] * bb[..., None]).sum(1)
        col = col * (1 - axila_m[:, None]) + liso * axila_m[:, None]
        print('   axilas alisadas: %d texels' % (axila_m > 0).sum())
    tex = np.zeros((T, T, 3), np.float32); tex[cobre] = col
    idx = ndimage.distance_transform_edt(~cobre, return_distances=False, return_indices=True)
    tex = tex[idx[0], idx[1]]
    if pele_t is not None and 'mao' in partes[parte] and float(os.environ.get('MAO_PELE', '0.9')) > 0:
        # mãos: a cor de preenchimento é lisa como borracha. Ganham o pormenor fino (poros, pelos, manchas) de um
        # pedaço de pele do antebraço bem visto, em mosaico, na medida em que não vêm da foto
        bom = ok & pele_t & (h_suave < 0.02) & (wsum > np.percentile(wsum[ok], 60))
        if e_braco_P is not None: bom &= e_braco_P
        vis_m = np.zeros((T, T), bool); vis_m[cobre] = bom
        dist_m = ndimage.distance_transform_edt(vis_m)
        r_ = int(min(dist_m.max(), 120))
        if r_ > 12:
            cy_, cx_ = np.unravel_index(np.argmax(dist_m), dist_m.shape); rr = int(r_ / 1.5)
            patch = tex[cy_ - rr:cy_ + rr, cx_ - rr:cx_ + rr]
            hp = patch - ndimage.gaussian_filter(patch, (4, 4, 0))
            hp -= hp.mean((0, 1))
            ph, pw = hp.shape[:2]
            # mosaico em espelho (sem costuras entre ladrilhos)
            hp2 = np.concatenate([hp, hp[::-1]], 0); hp2 = np.concatenate([hp2, hp2[:, ::-1]], 1)
            yy, xx = np.mgrid[0:T, 0:T]
            det = hp2[yy % (2 * ph), xx % (2 * pw)]
            mh = np.zeros((T, T), np.float32); mh[cobre] = pele_t * (1 - a_[:, 0]) * np.clip(h_suave / 0.15, 0, 1)
            mh = ndimage.gaussian_filter(mh, 2)[..., None]
            tex = tex + det * mh * float(os.environ.get('MAO_PELE', '0.9'))
            print('   mãos: pele de um pedaço do antebraço %dx%d em %d texels' % (pw, ph, (mh[..., 0] > 0.05).sum()))
    if pele_t is not None and os.environ.get('TRAMA', '1') == '1':
        # calção que nenhuma foto vê (de lado, atrás do braço): a difusão dá a cor certa mas lisa, uma mancha no meio
        # do tecido. Ganha o pormenor fino (passa-alto) de um pedaço do calção bem visto, em mosaico.
        vis_c = np.zeros((T, T), bool); vis_c[cobre] = ok & ~pele_t
        cego = np.zeros((T, T), np.float32); cego[cobre] = (~pele_t) * (1 - a_[:, 0])   # a_: quanto a foto conta (bloco da transição)
        dist_v = ndimage.distance_transform_edt(vis_c)
        r_ = int(min(dist_v.max(), 160))
        if r_ > 24 and (cego > 0.05).any():
            cy_, cx_ = np.unravel_index(np.argmax(dist_v), dist_v.shape)
            rr = int(r_ / 1.5)
            patch = tex[cy_ - rr:cy_ + rr, cx_ - rr:cx_ + rr]
            hp = patch - ndimage.gaussian_filter(patch, (5, 5, 0))
            ph, pw = hp.shape[:2]
            yy, xx = np.mgrid[0:T, 0:T]
            det = hp[yy % ph, xx % pw]
            mcego = ndimage.gaussian_filter(cego, 3)[..., None]
            tex = tex + det * np.clip(mcego * 1.5, 0, 1)
            print('   calção às cegas: trama de um pedaço %dx%d em %d texels' % (pw, ph, (cego > 0.05).sum()))
    Image.fromarray((np.clip(tex, 0, 1) * 255).astype(np.uint8)).save(f'{saida}_{parte}.png')
    print(parte, 'feito', 'sem vista: %.1f%%' % (100 * (~ok).mean()), f'{time.time() - t0:.0f} s', flush=True)
    desloc += len(co)
