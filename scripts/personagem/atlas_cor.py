# A cor de uma malha já pintada (UV + textura) num ponto qualquer perto da superfície dela: amostras densas na
# superfície (pontos ao acaso nos triângulos, com a cor da textura no UV deles) e, para cada ponto pedido, a média
# pesada das amostras mais perto. Faz para o Personaije o que o lider_cor.py faz para o Líder (o limpo_cozer.py usa
# um ou outro): a fonte é a malha pintada com as fotografias pelo pintar.py (o molde do corpo e a cabeça gerada).
# Fonte: "malha.npz::textura.png" (co, tri, tuv; nas unidades da malha gerada, como os dec_*.npz).
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

_cache = {}


def _nuvem(fonte, n=2_000_000):
    if fonte not in _cache:
        malha_f, tex_f = fonte.split('::')
        d = np.load(malha_f); co, tri, tuv = d['co'], d['tri'], d['tuv']
        tex = np.asarray(Image.open(tex_f).convert('RGB')).astype(np.float32); H, W = tex.shape[:2]
        rng = np.random.default_rng(1)
        ar = np.linalg.norm(np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]]), axis=1)
        fi = rng.choice(len(tri), n, p=ar / ar.sum())
        r1, r2 = rng.random(n), rng.random(n); s1 = np.sqrt(r1)
        bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
        p = (co[tri[fi]] * bc[..., None]).sum(1)
        uv = (tuv[fi] * bc[..., None]).sum(1)
        px = np.clip(uv[:, 0] * W - 0.5, 0, W - 1.001); py = np.clip((1 - uv[:, 1]) * H - 0.5, 0, H - 1.001)
        xi, yi = px.astype(int), py.astype(int); fx, fy = (px - xi)[:, None], (py - yi)[:, None]
        c = (tex[yi, xi] * (1 - fx) * (1 - fy) + tex[yi, xi + 1] * fx * (1 - fy) + tex[yi + 1, xi] * (1 - fx) * fy
             + tex[yi + 1, xi + 1] * fx * fy)
        _cache[fonte] = (cKDTree(p), c)
    return _cache[fonte]


def distancia(fonte, p):
    """distância de cada ponto (unidades da malha gerada) à superfície da fonte"""
    return _nuvem(fonte)[0].query(p)[0]


def cor(fonte, p, k=6):
    """RGB 0–255 em cada ponto"""
    arv, c = _nuvem(fonte)
    dd, j = arv.query(p, k=k)
    w = 1 / (dd + 2e-4)
    return (c[j] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
