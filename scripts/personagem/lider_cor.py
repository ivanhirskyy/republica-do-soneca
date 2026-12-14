# A cor do Líder V2 num ponto qualquer perto da superfície: as fotografias projetadas, misturadas com os pesos das
# vistas do vértice do Líder mais perto (média de 4). Usado pelo cozer.py e pelos marcos da cara.
import json, numpy as np
from PIL import Image
from scipy.spatial import cKDTree

_cache = {}


def _parte(M, parte, lid_f):
    k = (M, parte, lid_f)
    if k not in _cache:
        meta = json.load(open(M + '/lider2-meta.json'))[parte]
        U = np.array([v['u'] for v in meta['vistas']]); V = np.array([v['v'] for v in meta['vistas']])
        atlas = np.asarray(Image.open(f'{M}/lider2-{parte}.jpg').convert('RGB')).astype(np.float32)
        lid = np.load(lid_f)
        _cache[k] = (U, V, atlas, cKDTree(lid['p3']), lid['pesos'][:, :len(U)])
    return _cache[k]


def cor(M, parte, lid_f, p3):
    """p3: pontos no referencial do three (y para cima, frente +z). Devolve RGB 0–255."""
    U, V, atlas, arv, pesos_l = _parte(M, parte, lid_f)
    AH, AW = atlas.shape[:2]
    _, j = arv.query(p3, k=4)
    w = pesos_l[j].mean(1) + 1e-6
    p4 = np.c_[p3, np.ones(len(p3))]
    out = np.zeros((len(p3), 3)); ws = np.zeros(len(p3))
    for i in range(len(U)):
        u = p4 @ U[i]; v = p4 @ V[i]
        px = np.clip(u * AW - 0.5, 0, AW - 1.001); py = np.clip((1 - v) * AH - 0.5, 0, AH - 1.001)
        xi, yi = px.astype(int), py.astype(int); fx, fy = (px - xi)[:, None], (py - yi)[:, None]
        s = (atlas[yi, xi] * (1 - fx) * (1 - fy) + atlas[yi, xi + 1] * fx * (1 - fy) + atlas[yi + 1, xi] * (1 - fx) * fy + atlas[yi + 1, xi + 1] * fx * fy)
        usa = w[:, i] > 0.002
        out[usa] += w[usa, i:i + 1] * s[usa]; ws[usa] += w[usa, i]
    return out / np.maximum(ws, 1e-6)[:, None]


def pipeline_para_three(p):
    return np.c_[p[:, 0], p[:, 2], -p[:, 1]]
