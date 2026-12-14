# coze a cor do Líder V2 (fotografias projetadas, com os pesos de cada vista) nos UV do molde e da cabeça
# uso: python cozer.py pasta_models malha.npz lid_parte.npz parte(corpo|cabeca) tamanho saida.png
import sys, json, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage
M, malha_f, lid_f, parte, T, saida = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), sys.argv[6]
meta = json.load(open(M + '/lider2-meta.json'))[parte]
U = np.array([v['u'] for v in meta['vistas']]); V = np.array([v['v'] for v in meta['vistas']])
atlas = np.asarray(Image.open(f'{M}/lider2-{parte}.jpg').convert('RGB')).astype(np.float32)
AH, AW = atlas.shape[:2]
lid = np.load(lid_f); arv = cKDTree(lid['p3']); pesos_l = lid['pesos'][:, :len(U)]
d = np.load(malha_f); co, tri, tuv = d['co'], d['tri'], d['tuv']
img = np.zeros((T, T, 3), np.float32); ok = np.zeros((T, T), bool)
pts = []; pix = []
for t in range(len(tri)):
    uv = tuv[t] * T; uv[:, 1] = T - uv[:, 1]          # linha 0 em cima
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1 + 1, T)), np.arange(max(y0, 0), min(y1 + 1, T)))
    P = np.c_[xs.ravel() + 0.5, ys.ravel() + 0.5]
    a, b, c = uv; m = np.array([b - a, c - a]).T
    if abs(np.linalg.det(m)) < 1e-12: continue
    l12 = np.linalg.solve(m, (P - a).T).T; l0 = 1 - l12.sum(1)
    dentro = (l0 >= -0.02) & (l12[:, 0] >= -0.02) & (l12[:, 1] >= -0.02)
    if not dentro.any(): continue
    bc = np.c_[l0, l12][dentro]
    pts.append(bc @ co[tri[t]]); pix.append(P[dentro].astype(int) - 0)
pts = np.concatenate(pts); pix = np.concatenate(pix)
p3 = np.c_[pts[:, 0], pts[:, 2], -pts[:, 1]]          # pipeline -> three
_, j = arv.query(p3, k=4)
w = pesos_l[j].mean(1) + 1e-6                          # pesos das vistas (média de 4 vizinhos)
p4 = np.c_[p3, np.ones(len(p3))]
cor = np.zeros((len(p3), 3)); ws = np.zeros(len(p3))
for i in range(len(U)):
    u = p4 @ U[i]; v = p4 @ V[i]
    px = np.clip(u * AW - 0.5, 0, AW - 1.001); py = np.clip((1 - v) * AH - 0.5, 0, AH - 1.001)
    xi, yi = px.astype(int), py.astype(int); fx, fy = (px - xi)[:, None], (py - yi)[:, None]
    s = (atlas[yi, xi] * (1 - fx) * (1 - fy) + atlas[yi, xi + 1] * fx * (1 - fy) + atlas[yi + 1, xi] * (1 - fx) * fy + atlas[yi + 1, xi + 1] * fx * fy)
    usa = w[:, i] > 0.002
    cor[usa] += w[usa, i:i + 1] * s[usa]; ws[usa] += w[usa, i]
cor /= np.maximum(ws, 1e-6)[:, None]
img[pix[:, 1], pix[:, 0]] = cor; ok[pix[:, 1], pix[:, 0]] = True
# margem: estende as ilhas uns píxeis para fora (sem costuras ao filtrar)
for _ in range(8):
    viz = ndimage.uniform_filter(img * ok[..., None], (3, 3, 1)); n = ndimage.uniform_filter(ok.astype(np.float32), 3)
    novo = (~ok) & (n > 0)
    img[novo] = viz[novo] / n[novo][:, None]; ok |= novo
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(saida)
print(saida, 'píxeis', len(pix))
