# deforma a cara (no plano da vista de frente: x e z) para os marcos da geometria irem para os da fotografia
import json, sys, numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial import Delaunay
ent, sai = sys.argv[1], sys.argv[2]
aj = dict(np.load(ent)); co = aj['co'].copy(); tri = aj['tri']
hf = {v['nome']: v for v in json.load(open('vistas_tex.json'))}['h_front']
lm = np.load('cara_lm.npz')
para_m = lambda p: np.stack([(p[:, 0] - hf['cx']) / hf['k'], (hf['cy'] - p[:, 1]) / hf['k']], -1)
G, F = para_m(lm['geo']), para_m(lm['foto'])
rbf = RBFInterpolator(G, F - G, kernel='thin_plate_spline', smoothing=2e-4)
print('resíduo médio nos marcos (mm) %.2f' % (np.linalg.norm(rbf(G) - (F - G), axis=1).mean() * 1000))
# normais (para só mexer na parte da frente da cabeça)
fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
vn = np.zeros_like(co)
for k in range(3): np.add.at(vn, tri[:, k], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
xz = co[:, [0, 2]]
cand = (co[:, 2] > 1.2) & (co[:, 1] < 0.05)
# máscara: dentro do contorno dos marcos (com 1,5 cm de transição para fora), virado para a frente, acima do pescoço
dl = Delaunay(G)
dentro = dl.find_simplex(xz) >= 0
from scipy.spatial import cKDTree
borda = G[np.unique(dl.convex_hull)]
dist = cKDTree(borda).query(xz)[0]
m = np.where(dentro, 1.0, np.clip(1 - dist / 0.015, 0, 1))
m *= np.clip((-vn[:, 1] - 0.05) / 0.35, 0, 1)            # frente = -y no Blender
m *= np.clip((co[:, 2] - 1.24) / 0.06, 0, 1)
m *= cand
d = np.zeros((len(co), 2)); d[m > 0] = rbf(xz[m > 0]) * m[m > 0, None]
co[:, 0] += d[:, 0]; co[:, 2] += d[:, 1]
print('vértices mexidos', int((m > 0).sum()), 'desloc. máx %.1f mm' % (np.abs(d).max() * 1000))
aj['co'] = co
np.savez(sai, **aj)
