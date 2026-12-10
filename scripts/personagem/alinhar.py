# alinha a cabeça (malha dos grandes planos) à cabeça do corpo: escala + translação + rotação (ICP de similaridade)
import numpy as np, json
from scipy.spatial import cKDTree
d = np.load('medidas.npz')
C = d['corpo']; H = d['cabeca'].copy()   # corpo e cabeça vêm ambos com a frente em -Y
rng = np.random.default_rng(0)
topo = C[:, 2].max()
Cc = C[C[:, 2] > topo - 0.115]                 # cabeça do corpo (crista até ao queixo, mais ou menos)
Cc = Cc[rng.choice(len(Cc), min(30000, len(Cc)), replace=False)]
Hs = H[rng.choice(len(H), 60000, replace=False)]
tC = cKDTree(Cc)
cx, cy = np.median(Cc[:, 0]), np.median(Cc[:, 1])
melhor = None
for s in np.linspace(0.08, 0.3, 45):
    P = Hs * s; P = P + np.array([cx - np.median(P[P[:, 2] > P[:, 2].max() - 0.05][:, 0]), cy - np.median(P[P[:, 2] > P[:, 2].max() - 0.05][:, 1]), topo - P[:, 2].max()])
    Pz = P[P[:, 2] > topo - 0.115]
    d1 = tC.query(Pz)[0]; d2 = cKDTree(Pz).query(Cc)[0]
    e = np.mean(np.minimum(d1, 0.02)) + np.mean(np.minimum(d2, 0.02))
    if melhor is None or e < melhor[0]: melhor = (e, s, P[0] - Hs[0] * s)
e, s, t = melhor
print('escala inicial %.4f erro %.5f' % (s, e))
R = np.eye(3)
# ICP de similaridade (Umeyama), só na zona da cabeça, com correspondências cortadas
for it in range(40):
    P = (Hs @ R.T) * s + t
    m = P[:, 2] > topo - 0.115
    Pz = P[m]
    dist, idx = tC.query(Pz)
    ok = dist < np.percentile(dist, 80)
    A = Hs[m][ok]; B = Cc[idx[ok]]
    ma, mb = A.mean(0), B.mean(0)
    A0, B0 = A - ma, B - mb
    # só escala e translação: a cabeça dos grandes planos já vem direita (rodá-la só a entortava)
    R = np.eye(3)
    s = (A0 * B0).sum() / (A0 ** 2).sum()
    t = mb - s * ma
    if it % 10 == 9: print(it, 'escala %.4f erro médio %.4f' % (s, dist[ok].mean()))
ang = np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)))
print('rotação %.1f°' % ang)
# matriz final a aplicar à cabeça ORIGINAL (antes da rotação de 180°)
F = np.eye(3)
M = np.eye(4); M[:3, :3] = s * R @ F; M[:3, 3] = t
json.dump({'M': M.tolist(), 'escala': s}, open('alinhamento.json', 'w'))
P = (H @ R.T) * s + t
print('cabeça alinhada: z de %.3f a %.3f' % (P[:, 2].min(), P[:, 2].max()))
