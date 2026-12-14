# Modelo limpo, passo 4: as texturas. O MakeHuman tem um atlas de UV só (corpo, olhos e dentes): a pele leva a cor do
# Líder (as fotografias projetadas, lider_cor.py: a parte do Líder mais perto, corpo ou cabeça, misturadas na
# fronteira); as mãos (as do Líder eram blocos) levam o tom de pele liso; os dentes e o interior da boca cor lisa.
# Os olhos têm outro material: no atlas a frente do globo cabe em meia dúzia de píxeis, por isso levam UV novos
# (projeção plana pelo eixo do olho) e uma textura pequena com a íris pintada.
# uso: python limpo_cozer.py pasta_models ajuste.npz lid_corpo.npz lid_cabeca.npz tamanho saida.png
#   grava saida.png (atlas), saida_olho.png e saida.npz (tuv novos e o material de cada triângulo: 0 atlas, 1 olho)
import sys, json, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
import lider_cor

M, aj_f, lc_f, lh_f, T, saida = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), sys.argv[6]
d = np.load(aj_f); co, tri, tuv = d['co'], d['tri'], d['tuv']
co_cor = d['co_cor'] if 'co_cor' in d.files else co   # onde se tira a cor (antes de a cabeça ser endireitada)
S, base = float(d['S']), float(d['base'])
corpo, dentro = d['corpo'], d['dentro']
marcos = json.loads(str(d['marcos']))

# ---------- rasterizar: para cada píxel do atlas, o ponto 3D e o triângulo ----------
pts, pts_c, pix, qual = [], [], [], []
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
    pts.append(bc @ co[tri[t]]); pts_c.append(bc @ co_cor[tri[t]]); pix.append(P[den].astype(int)); qual.append(np.full(den.sum(), t))
pts = np.concatenate(pts); pts_c = np.concatenate(pts_c); pix = np.concatenate(pix); qual = np.concatenate(qual)
print('píxeis', len(pix))
img = np.zeros((T, T, 3), np.float32); ok = np.zeros((T, T), bool)

# ---------- pele: a cor do Líder ----------
pele = corpo[tri[qual]].all(1)
p_raw = pts_c / S + np.array([0, 0, base])               # metros -> unidades do pipeline do Líder
p3 = lider_cor.pipeline_para_three(p_raw)
dist = {}
for parte, f in (('corpo', lc_f), ('cabeca', lh_f)):
    dist[parte], _ = cKDTree(np.load(f)['p3']).query(p3[pele])
w_cab = 1 / (1 + np.exp(-(dist['corpo'] - dist['cabeca']) / 0.004))   # 1 = cabeça
cor = np.zeros((pele.sum(), 3))
for parte, f, wp in (('corpo', lc_f, 1 - w_cab), ('cabeca', lh_f, w_cab)):
    usa = wp > 1e-3
    cor[usa] += wp[usa, None] * lider_cor.cor(M, parte, f, p3[pele][usa])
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
if 'w_pesc' in d.files:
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
olho = np.ones((TO, TO, 3)) * np.array([196, 186, 176])
olho[rr > 0.75] = [150, 136, 126]
olho[rr < 0.56] = [52, 34, 24]
olho[(rr < 0.56) & (rr > 0.36)] = [74, 50, 34]
olho[(rr >= 0.50) & (rr < 0.58)] = [24, 17, 14]
olho[rr < 0.2] = [8, 7, 7]
olho[(np.hypot(xx - TO * 0.42, yy - TO * 0.40) < TO * 0.045)] = [245, 245, 245]   # o brilho
olho = ndimage.gaussian_filter(olho, (0.8, 0.8, 0))
Image.fromarray(olho.astype(np.uint8)).save(saida.replace('.png', '_olho.png'))
np.savez(saida.replace('.png', '.npz'), tuv=tuv, mat=mat)
ok_olho = (pec[tri[qual]] > 0).all(1)
img[pix[ok_olho, 1], pix[ok_olho, 0]] = [226, 220, 210]; ok[pix[ok_olho, 1], pix[ok_olho, 0]] = True

# ---------- dentes ----------
dentes = (~pele) & ~ok[pix[:, 1], pix[:, 0]]
img[pix[dentes, 1], pix[dentes, 0]] = np.array([206, 198, 176]); ok[pix[dentes, 1], pix[dentes, 0]] = True

# margem: estende as ilhas uns píxeis para fora (sem costuras ao filtrar)
for _ in range(8):
    viz = ndimage.uniform_filter(img * ok[..., None], (3, 3, 1)); n = ndimage.uniform_filter(ok.astype(np.float32), 3)
    novo = (~ok) & (n > 0)
    img[novo] = viz[novo] / n[novo][:, None]; ok |= novo
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(saida, quality=92)
print('gravado', saida)
