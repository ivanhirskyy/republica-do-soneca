# Modelo limpo, passo 4: as texturas. O MakeHuman tem um atlas de UV só (corpo, olhos e dentes): a pele leva a cor do
# Líder (as fotografias projetadas, lider_cor.py: a parte do Líder mais perto, corpo ou cabeça, misturadas na
# fronteira); as mãos (as do Líder eram blocos) levam o tom de pele liso; os dentes e o interior da boca cor lisa.
# Os olhos têm outro material: no atlas a frente do globo cabe em meia dúzia de píxeis, por isso levam UV novos
# (projeção plana pelo eixo do olho) e uma textura pequena com a íris pintada.
# uso: python limpo_cozer.py pasta_models ajuste.npz lid_corpo.npz lid_cabeca.npz tamanho saida.png
#   grava saida.png (atlas), saida_olho.png e saida.npz (tuv novos e o material de cada triângulo: 0 atlas, 1 olho)
#   as fontes da cor podem ser "malha.npz::textura.png" (malhas pintadas, atlas_cor.py); FOTOS_CAB / FOLHA pintam a
#   cabeça com as fotografias e a folha sem óculos (cabeca_fotos.py); OCULOS_COR e CABELO_COR são as versões de antes
import sys, os, json, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
import lider_cor, atlas_cor

M, aj_f, lc_f, lh_f, T, saida = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), sys.argv[6]
d = np.load(aj_f); co, tri, tuv = d['co'], d['tri'], d['tuv']
co_cor = d['co_cor'] if 'co_cor' in d.files else co   # onde se tira a cor (antes de a cabeça ser endireitada)
S, base = float(d['S']), float(d['base'])
corpo, dentro = d['corpo'], d['dentro']
marcos = json.loads(str(d['marcos']))

# ---------- rasterizar: para cada píxel do atlas, o ponto 3D e o triângulo ----------
fn_ = np.cross(co_cor[tri[:, 1]] - co_cor[tri[:, 0]], co_cor[tri[:, 2]] - co_cor[tri[:, 0]]); vn_c = np.zeros_like(co_cor)
for k_ in range(3): np.add.at(vn_c, tri[:, k_], fn_)
vn_c /= np.linalg.norm(vn_c, axis=1, keepdims=True) + 1e-12
pts, pts_c, pix, qual, nrm = [], [], [], [], []
detalhe = d.get('co_detalhe')
if detalhe is not None and 'bracos' in d:
    detalhe = np.column_stack((detalhe, d['bracos']))
pts_d = []
for t in range(len(tri)):
    uv = tuv[t] * T; uv[:, 1] = T - uv[:, 1]          # linha 0 em cima
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1 + 1, T)), np.arange(max(y0, 0), min(y1 + 1, T)))
    P = np.c_[xs.ravel() + 0.5, ys.ravel() + 0.5]
    a, b, c = uv; m = np.array([b - a, c - a]).T
    if abs(np.linalg.det(m)) < 1e-12: continue
    l12 = np.linalg.solve(m, (P - a).T).T; l0 = 1 - l12.sum(1)
    den = (l0 >= -0.02) & (l12[:, 0] >= -0.02) & (l12[:, 1] >= -0.02)
    if not den.any(): continue
    bc = np.c_[l0, l12][den]
    if detalhe is not None:
        pts_d.append(bc @ detalhe[tri[t]])
    pts.append(bc @ co[tri[t]]); pts_c.append(bc @ co_cor[tri[t]]); pix.append(P[den].astype(int)); qual.append(np.full(den.sum(), t))
    nrm.append(bc @ vn_c[tri[t]])
pts = np.concatenate(pts); pts_c = np.concatenate(pts_c); pix = np.concatenate(pix); qual = np.concatenate(qual)
nrm = np.concatenate(nrm); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
print('píxeis', len(pix))
img = np.zeros((T, T, 3), np.float32); ok = np.zeros((T, T), bool)

# ---------- pele: a cor do Líder ----------
pele = corpo[tri[qual]].all(1)
p_raw = pts_c / S + np.array([0, 0, base])               # metros -> unidades do pipeline do Líder
p3 = lider_cor.pipeline_para_three(p_raw)
# a fonte da cor: o Líder (lid_*.npz, as fotografias projetadas) ou uma malha pintada ("malha.npz::textura.png",
# atlas_cor.py: o Personaije)
ATLAS = '::' in lc_f
dist = {}
for parte, f in (('corpo', lc_f), ('cabeca', lh_f)):
    dist[parte] = atlas_cor.distancia(f, p_raw[pele]) if ATLAS else cKDTree(np.load(f)['p3']).query(p3[pele])[0]
w_cab = 1 / (1 + np.exp(-(dist['corpo'] - dist['cabeca']) / 0.004))   # 1 = cabeça
cor = np.zeros((pele.sum(), 3))
for parte, f, wp in (('corpo', lc_f, 1 - w_cab), ('cabeca', lh_f, w_cab)):
    usa = wp > 1e-3
    cor[usa] += wp[usa, None] * (atlas_cor.cor(f, p_raw[pele][usa]) if ATLAS else lider_cor.cor(M, parte, f, p3[pele][usa]))
# interior da boca e das narinas: escuro e avermelhado (mistura pela fração de vértices por dentro do triângulo)
# (mais o primeiro anel à volta: a face de dentro dos lábios, que se vê com a boca aberta)
anel = dentro.copy()
for k in range(3):
    t_ = tri[dentro[tri].any(1) & corpo[tri].all(1)]
    anel[t_.ravel()] = True
dv = np.where(dentro, 1.0, np.where(anel, 0.75, 0.0))
fd = dv[tri[qual[pele]]].mean(1)[:, None]
cor = cor * (1 - fd) + np.array([92, 40, 38]) * fd
# mãos: o tom da pele das costas da mão do Líder (os píxeis da mão que estão mesmo em cima da superfície do Líder e
# têm cor de pele), liso, com uma sombra leve nas unhas
mao_t = d['mao'][tri[qual[pele]]].mean(1)
perto = (dist['corpo'] < 0.006) & (mao_t > 0.9)
cp = cor[perto]; lum = cp.mean(1)
pele_cor = (cp[(cp[:, 0] > cp[:, 2] + 12) & (lum > np.percentile(lum, 40))] if perto.sum() > 50 else cp)
tom = np.median(pele_cor, 0) if len(pele_cor) else np.array([170, 120, 95])
print('tom das mãos', tom.round(0), 'de', len(pele_cor), 'píxeis')
wm = np.clip((mao_t - 0.5) / 0.4, 0, 1)[:, None]
cor = cor * (1 - wm) + tom * wm
# pescoço: a cabeça foi erguida e o pescoço que agora fica acima da borda da gola tinha a cor da gola (no Líder estava
# lá dentro) ou a sombra do queixo. Leva o tom das bochechas, um nadinha mais escuro.
if 'w_pesc' in d.files and not ATLAS:
    lc = np.load(lc_f)['co']; lc = np.c_[lc[:, :2] * S, (lc[:, 2] - base) * S]
    gola = lc[(lc[:, 2] > 1.3) & (lc[:, 2] < 1.65)]
    arv_g = cKDTree(gola[:, :2])
    pp = pts[pele]
    dd_, jj_ = arv_g.query(pp[:, :2], k=40, distance_upper_bound=0.015)
    zg = np.where(np.isfinite(dd_), gola[np.minimum(jj_, len(gola) - 1), 2], -np.inf).max(1)
    wpc = (d['w_pesc'] + d['w_cab'])[tri[qual[pele]]].mean(1)
    queixo_z = marcos['queixo'][2]
    # acima da borda da gola (à frente, dos lados e atrás) passa a pele o que tirou a cor do fato do Líder (w_cab
    # pequeno: estava dentro da gola) e, debaixo do queixo, também a sombra da cabeça
    acima = np.clip((pp[:, 2] - zg - 0.002) / 0.008, 0, 1) * (wpc > 0.3)
    do_fato = np.clip((0.6 - w_cab) / 0.3, 0, 1)
    sob_queixo = np.clip((queixo_z + 0.006 - pp[:, 2]) / 0.012, 0, 1)
    wn = acima * np.maximum(do_fato, sob_queixo)
    bochechas = np.zeros(len(pp), bool)
    for l_ in 'lr':
        ponto = np.array(marcos[f'joint-{l_}-eye']) + np.array([0, -0.012, -0.035])
        bochechas |= np.linalg.norm(pp - ponto, axis=1) < 0.012
    tom_p = np.median(cor[bochechas], 0) * 0.93 if bochechas.sum() > 20 else tom
    print('pescoço: tom', tom_p.round(0), 'píxeis', int((wn > 0.5).sum()))
    cor = cor * (1 - wn[:, None]) + tom_p * wn[:, None]
# a cabeça pintada diretamente com as fotografias (cabeca_fotos.py; o Personaije: a cabeça gerada tinha o cabelo em
# picos e óculos escuros). FOTOS_CAB = "câmaras.json::pasta das vistas", FOLHA = os marcos da folha sem óculos
if os.environ.get('FOTOS_CAB'):
    import cabeca_fotos
    cams_f, pasta_v = os.environ['FOTOS_CAB'].split('::')
    wc_t = (d['w_cab'] + d['w_pesc'])[tri[qual[pele]]].mean(1)
    sel = np.nonzero(wc_t > 0.15)[0]
    a_cab = np.clip((wc_t[sel] - 0.15) / 0.35, 0, 1)
    para_raw = lambda p: p / S + np.array([0, 0, base])
    co_raw = para_raw(co_cor); tri_c = tri[corpo[tri].all(1)]
    Pq = p_raw[pele][sel]; Nq = nrm[pele][sel]; pp = pts_c[pele][sel]
    # as zonas dos óculos nas posições de antes de endireitar (as que batem com as fotografias): o meio dos olhos
    # pelos cantos das pálpebras (mediapipe 33, 133, 362, 263)
    ec = co_cor[d['lm_v'][[33, 133, 362, 263]]].mean(0)
    orelha_t = d['orelha'][tri[qual[pele]]].mean(1)[sel] if 'orelha' in d.files else np.zeros(len(sel))
    zf = ((np.abs(pp[:, 0] - ec[0]) < 0.078) & (pp[:, 2] > ec[2] - 0.05) & (pp[:, 2] < ec[2] + 0.04) & (pp[:, 1] < ec[1] + 0.04)).astype(float)
    zh = ((np.abs(pp[:, 0] - ec[0]) > 0.04) & (pp[:, 2] > ec[2] - 0.016 - 0.12 * np.clip(pp[:, 1] - ec[1] - 0.1, 0, 0.1)) & (pp[:, 2] < ec[2] + 0.038) & (pp[:, 1] < ec[1] + 0.17)).astype(float) * (orelha_t < 0.3)
    _, vz = cKDTree(pp).query(pp, k=16)
    for _ in range(4): zh = zh[vz].mean(1)
    for _ in range(12): zf = zf[vz].mean(1)   # a fronteira da folha em degradê (uma linha seca via-se)
    zf = np.clip(zf * 1.6, 0, 1); zh = np.clip(zh * 1.6, 0, 1) * (1 - zf)
    lm_p = co_raw[d['lm_v'][:468]]; lm_ok = d['lm_ok'][:468]
    if os.environ.get('CACHE_CAB') and os.path.exists(os.environ.get('DEPURAR_CAB', '')):   # depuração: as projeções já feitas
        dc_ = np.load(os.environ['DEPURAR_CAB']); r_ = [dc_[f'r{i}'] for i in range(4) if f'r{i}' in dc_.files]
    elif os.environ.get('FOLHA_CAB'):   # a cabeça toda da folha (FOLHA_FORMA: as vistas já não batem com a cabeça)
        r_ = cabeca_fotos.pintar_folha(Pq, Nq, co_raw, tri_c, os.environ['FOLHA'], json.loads(os.environ.get('FOLHA_PERFIS', '[]')),
                                       json.loads(os.environ.get('FOLHA_COSTAS', '[]')), lm_p, lm_ok)
    else:
        r_ = cabeca_fotos.pintar(Pq, Nq, co_raw, tri_c, cams_f, pasta_v, os.environ.get('FOLHA'), lm_p, lm_ok, zf, zh)
    Cv, Wv = r_[0], r_[1]
    if os.environ.get('DEPURAR_CAB'): np.savez(os.environ['DEPURAR_CAB'], P=Pq, pp=pp, zf=zf, zh=zh, ec=ec, **{f'r{i}': v for i, v in enumerate(r_)})
    cv = np.clip(Wv / 0.03, 0, 1)
    novo = Cv.copy()
    if len(r_) > 2:
        Cf, Wf = r_[2], r_[3]
        # a folha só onde se vê bem (onde mal se vê, a cor levada à luz das vistas dava pintas escuras)
        cf = np.clip((Wf / 0.03 - 0.3) / 0.5, 0, 1) * (np.clip(Cf, 0, 255).mean(1) > 50)
        Cf = np.clip(Cf, 0, 255)
        # na zona dos óculos manda a folha; nas hastes a folha só onde as vistas não deram nada
        b_ = np.maximum(zf * cf, zh * cf * (1 - cv))
        novo = novo * (1 - b_[:, None]) + Cf * b_[:, None]
        conhecido = (cv > 0.5) | (b_ > 0.5)
    else:
        conhecido = cv > 0.5
    # a dobradiça dos óculos (à beira da zona da frente, ao canto da sobrancelha): o que lá ficou escuro preenche-se
    rel_ = pp - ec
    dobr = (np.abs(rel_[:, 0]) > 0.055) & (np.abs(rel_[:, 0]) < 0.1) & (rel_[:, 2] > -0.012) & (rel_[:, 2] < 0.042) & (rel_[:, 1] > -0.02) & (rel_[:, 1] < 0.075)
    esc_ = dobr & ((novo.mean(1) < 115) | (novo[:, 0] - novo[:, 2] < 35)) & (len(r_) > 2)
    esc_ = cabeca_fotos.alisar(esc_.astype(float), vz, 3) > 0.15
    print('dobradiça: píxeis escuros', int(esc_.sum()))
    conhecido &= ~esc_
    conhecido |= a_cab < 0.05
    # o tom: as fotografias da cabeça são mais tostadas que as do corpo. Ganho por canal para o tom de antes (o da
    # cabeça gerada pintada, que já casava com o corpo) na pele das bochechas e do pescoço
    pele_n = conhecido & (novo[:, 0] - novo[:, 2] > 30) & (novo.mean(1) > 80) & (zf < 0.05) & (zh < 0.05)
    pele_a = pele_n & (cor[sel][:, 0] - cor[sel][:, 2] > 20) & (cor[sel].mean(1) > 80)
    if pele_a.sum() > 1000:
        ganho = np.median(cor[sel][pele_a], 0) / np.median(novo[pele_a], 0)
        print('cabeça: ganho de cor', ganho.round(3))
        novo = novo * ganho
    novo[a_cab < 0.05] = cor[sel][a_cab < 0.05]
    print('cabeça pelas fotografias: %d píxeis, por preencher %d' % (len(sel), int((~conhecido).sum())))
    novo = cabeca_fotos.preencher(Pq, novo, conhecido)
    cor[sel] = cor[sel] * (1 - a_cab[:, None]) + novo * a_cab[:, None]
# óculos escuros pintados na cara (o Personaije: o site põe-lhe uns óculos de verdade por cima): à volta dos olhos, o
# que não tem cor de pele (as lentes azuis, a armação escura) passa a pele, por difusão a partir da pele à volta
if os.environ.get('OCULOS_COR'):
    import scipy.sparse as sp, scipy.sparse.linalg as spl
    pp = pts[pele]; ec = (np.array(marcos['joint-l-eye']) + np.array(marcos['joint-r-eye'])) / 2
    # a frente (lentes e armação) e as hastes, para trás até depois das orelhas
    frente_o = (np.abs(pp[:, 0] - ec[0]) < 0.085) & (pp[:, 2] > ec[2] - 0.046) & (pp[:, 2] < ec[2] + 0.038) & (pp[:, 1] < ec[1] + 0.05)
    caixa = frente_o.copy()
    caixa |= (np.abs(pp[:, 0] - ec[0]) < 0.1) & (pp[:, 2] > ec[2] - 0.01) & (pp[:, 2] < ec[2] + 0.03) & (pp[:, 1] < ec[1] + 0.16)
    # a pele (mesmo na sombra) é bem mais vermelha que azul; as lentes são azuis e a armação cinzenta
    vid = caixa & (cor[:, 0] - cor[:, 2] < np.where(frente_o, 28, 20))
    arv_p = cKDTree(pp)
    m2 = np.zeros(len(pp), bool); m2[np.unique(np.concatenate(arv_p.query_ball_point(pp[vid], 0.005)))] = True
    vid = m2 & caixa   # alargada: a orla tem cor misturada
    print('óculos pintados: píxeis', int(vid.sum()))
    # preenchimento harmónico (a cor da pele à volta, sem manchas): grafo dos vizinhos mais perto, só onde interessa
    sub = np.unique(np.concatenate(arv_p.query_ball_point(pp[vid][::7], 0.012)))
    _, jn = cKDTree(pp[sub]).query(pp[sub], k=9)
    n_ = len(sub); I_ = np.repeat(np.arange(n_), 8); J_ = jn[:, 1:].ravel()
    A_ = sp.csr_matrix((np.ones(len(I_)), (I_, J_)), shape=(n_, n_)); A_ = ((A_ + A_.T) > 0).astype(float)
    L_ = sp.diags(np.asarray(A_.sum(1)).ravel()) - A_
    u = vid[sub]; f_ = ~u
    rhs = -(L_[u][:, f_] @ cor[sub][f_])
    fac = spl.factorized(L_[u][:, u].tocsc())
    c_ = cor[sub].copy(); c_[u] = np.stack([fac(rhs[:, k]) for k in range(3)], 1)
    cor[sub] = c_
# cabelo em pé (o Personaije, com CABELO no ajuste): o couro cabeludo ficou com a forma do crânio, abaixo dos picos, e
# a cor mais perto era a do fundo entre eles (pele). Onde a cabeça gerada tem cabelo acima do crânio, a cor passa a ser
# a do cabelo (a mediana desses pontos), com a variação de luz que lá estava
if os.environ.get('CABELO_COR') and ATLAS:
    pc = pts_c[pele]; ec = (np.array(marcos['joint-l-eye']) + np.array(marcos['joint-r-eye'])) / 2
    topo = np.nonzero(pc[:, 2] > ec[2] + 0.03)[0]
    arv_c, cores_c = atlas_cor._nuvem(lh_f)
    Q = arv_c.data * np.array([S, S, S]) - np.array([0, 0, base * S])   # a cabeça gerada em metros
    perto_t = Q[:, 2] > ec[2] + 0.03
    dq, jq = cKDTree(pc[topo]).query(Q[perto_t])
    alto = dq > float(os.environ.get('CABELO_ALTO', '0.008'))
    cnt = np.zeros(len(topo)); np.add.at(cnt, jq[alto & (dq < 0.03)], 1)
    _, jn = cKDTree(pc[topo]).query(pc[topo], k=16)
    wc = (cnt > 0).astype(float)
    for _ in range(10): wc = wc[jn].mean(1)
    wc = np.clip((wc - 0.12) * 2.5, 0, 1)   # orla limpa (sem pintas soltas na testa)
    cab_cor = np.median(cores_c[perto_t][alto], 0)
    lum = cor[topo].mean(1); var = np.clip(lum / np.median(lum), 0.7, 1.3) ** 0.4
    print('cabelo: cor', cab_cor.round(0), 'píxeis', int((wc > 0.5).sum()))
    cor[topo] = cor[topo] * (1 - wc[:, None]) + (cab_cor * var[:, None]) * wc[:, None]
retrato = bool(d.get('retrato', False))
if retrato:
    import limpo_retrato
    with np.load(os.environ['FOLHA']) as folha:
        foto = Image.open(str(folha['imagem'])).convert('RGB')
    if detalhe is None or 'bracos' not in d or d['bracos'].shape[1] != 5:
        raise ValueError('Refazer o ajuste com FOLHA_RETRATO=1 para obter co_detalhe e bracos')
    amostras = np.concatenate(pts_d)[pele]
    limpo_retrato.pintar(cor, amostras[:, :3], d['orelha'][tri[qual[pele]]].mean(1), foto, pts[pele])
    limpo_retrato.pintar_bracos(cor, pts[pele], amostras[:, 3:])
img[pix[pele, 1], pix[pele, 0]] = cor; ok[pix[pele, 1], pix[pele, 0]] = True

# ---------- olhos: UV planares e a textura da íris ----------
tuv = tuv.copy(); mat = np.zeros(len(tri), np.int8)
pec = np.zeros(len(co), int)                      # 1/2 = olho esquerdo/direito
for k, lado in ((1, 'l'), (2, 'r')):
    c = np.array(marcos[f'joint-{lado}-eye']); fr = np.array(marcos[f'joint-{lado}-eye-target']) - c; fr /= np.linalg.norm(fr)
    v_ = np.nonzero(~corpo & (np.linalg.norm(co - c, axis=1) < 0.025))[0]; pec[v_] = k
    e1 = np.cross(fr, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, fr)
    t_ = np.nonzero((pec[tri] == k).all(1))[0]; mat[t_] = 1
    p = co[tri[t_]] - c; r = np.linalg.norm(p, axis=-1).mean()
    tuv[t_] = 0.5 + 0.5 * np.stack([p @ e1, p @ e2], -1) / r
    print('olho', lado, 'triângulos', len(t_), 'raio %.1f mm' % (r * 1000))
TO = 128; yy, xx = np.mgrid[0:TO, 0:TO]; rr = np.hypot(xx + 0.5 - TO / 2, yy + 0.5 - TO / 2) / (TO / 2)
# esclera nada branca de mais (senão os olhos estreitos dele ficam arregalados) e íris grande, castanha-escura
# (OLHO_IRIS, OLHO_COR, OLHO_ESCLERA: o Personaije tem a íris mais pequena e castanha-clara e vê-se mais o branco)
ri = float(os.environ.get('OLHO_IRIS', '0.56')); k_ = ri / 0.56
esclera = np.array([float(v) for v in os.environ.get('OLHO_ESCLERA', '196,186,176').split(',')])
iris = np.array([float(v) for v in os.environ.get('OLHO_COR', '74,50,34').split(',')])
olho = np.ones((TO, TO, 3)) * esclera
olho[rr > 0.75] = esclera * 0.77
olho[rr < ri] = iris * 0.7
olho[(rr < ri) & (rr > 0.36 * k_)] = iris
olho[(rr >= 0.50 * k_) & (rr < 0.58 * k_)] = iris * 0.35
olho[rr < 0.2 * k_] = [8, 7, 7]
olho[(np.hypot(xx - TO * 0.42, yy - TO * 0.40) < TO * 0.045)] = [245, 245, 245]   # o brilho
olho = ndimage.gaussian_filter(olho, (0.8, 0.8, 0))
if retrato:
    olho = limpo_retrato.iris(TO)
Image.fromarray(olho.astype(np.uint8)).save(saida.replace('.png', '_olho.png'))
np.savez(saida.replace('.png', '.npz'), tuv=tuv, mat=mat)
ok_olho = (pec[tri[qual]] > 0).all(1)
img[pix[ok_olho, 1], pix[ok_olho, 0]] = [226, 220, 210]; ok[pix[ok_olho, 1], pix[ok_olho, 0]] = True

# ---------- dentes ----------
dentes = (~pele) & ~ok[pix[:, 1], pix[:, 0]]
img[pix[dentes, 1], pix[dentes, 0]] = np.array([206, 198, 176]); ok[pix[dentes, 1], pix[dentes, 0]] = True
if retrato:
    # Sombra da boca nos molares, que apareciam brancos nos cantos dos lábios.
    sombra = 1 - .86 * limpo_retrato.suave(abs(pts[dentes, 0]), .009, .018)
    img[pix[dentes, 1], pix[dentes, 0]] *= sombra[:, None]

# margem: estende as ilhas uns píxeis para fora (sem costuras ao filtrar)
for _ in range(8):
    viz = ndimage.uniform_filter(img * ok[..., None], (3, 3, 1)); n = ndimage.uniform_filter(ok.astype(np.float32), 3)
    novo = (~ok) & (n > 0)
    img[novo] = viz[novo] / n[novo][:, None]; ok |= novo
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(saida, quality=92)
print('gravado', saida)
