# Modelo limpo do Personaije: a cara sem óculos. As vistas que serviram para gerar a cabeça têm óculos escuros, e por
# trás deles não há olhos, sobrancelhas nem forma. Uma folha de vistas da cabeça sem óculos (várias rotações à volta
# do eixo vertical, a mesma pessoa) dá o que falta:
#   - os marcos da cara (mediapipe) em cada vista;
#   - os marcos em 3D, por triangulação: câmaras ortográficas com a rotação de cada vista conhecida (escala e centro
#     ajustados), cada marco só nas vistas onde está virado para a câmara;
# grava tudo num npz para o limpo_ajustar.py (FOLHA: os marcos dos olhos passam a ser estes) e para o limpo_cozer.py
# (FOLHA: a pele à volta dos olhos pintada com estas vistas).
# folha.json: {"imagem": "folha.png", "ampliar": 4, "vistas": [{"caixa": [x0, y0, x1, y1], "az": 0}, ...]}
#   az como no pintar.py: 0 de frente, 90 o lado esquerdo dele (a cara virada para a esquerda da imagem)
# uso: python limpo_folha.py folha.json face_landmarker.task saida.npz
import sys, os, json, numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

cfg_f, modelo_f, saida = sys.argv[1:4]
cfg = json.load(open(cfg_f)); pasta = os.path.dirname(os.path.abspath(cfg_f))
img = Image.open(os.path.join(pasta, cfg['imagem'])).convert('RGB'); amp = cfg.get('ampliar', 4)
det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=modelo_f), num_faces=1))
tess = np.array([(c.start, c.end) for c in vision.FaceLandmarksConnections.FACE_LANDMARKS_TESSELATION])

uv, az, caixas = [], [], []
for v in cfg['vistas']:
    x0, y0, x1, y1 = v['caixa']
    cr = img.crop((x0, y0, x1, y1)); cr = cr.resize((cr.width * amp, cr.height * amp), Image.LANCZOS)
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(cr)))
    if not r.face_landmarks: print('sem cara: az', v['az']); continue
    p = np.array([[q.x * cr.width / amp + x0, q.y * cr.height / amp + y0] for q in r.face_landmarks[0][:468]])
    uv.append(p); az.append(float(v['az'])); caixas.append(v['caixa'])
uv = np.array(uv); az = np.array(az); nv = len(az)
print('vistas com cara', nv, az)

# triângulos da malha do mediapipe (para as normais dos marcos): das arestas da tesselação
ar = {}
for a, b in tess: ar.setdefault(a, set()).add(b); ar.setdefault(b, set()).add(a)
tris = set()
for a, b in tess:
    for c in ar[a] & ar[b]: tris.add(tuple(sorted((a, b, c))))
tris = np.array(sorted(tris))


def normais(P):
    fn = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
    vn = np.zeros_like(P)
    for k in range(3): np.add.at(vn, tris[:, k], fn)
    # orientação: para a frente (-Y) em média
    if vn[:, 1].sum() > 0: vn = -vn
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)


dimg = lambda a: np.array([np.cos(np.radians(a)), np.sin(np.radians(a)), 0.0])   # direita da imagem (pintar.py)
dcam = lambda a: np.array([np.sin(np.radians(a)), -np.cos(np.radians(a)), 0.0])  # do modelo para a câmara
# começo: a vista mais de frente dá x e z; y = 0
f0 = int(np.argmin(np.abs(az)))
k = np.ones(nv); cx = np.zeros(nv); cy = np.zeros(nv)
P = np.c_[(uv[f0, :, 0] - uv[f0, :, 0].mean()), np.zeros(468), -(uv[f0, :, 1] - uv[f0, :, 1].mean())] / 100.0
vis = np.ones((nv, 468), bool)
for it in range(40):
    # câmaras (k, cx, cy) por vista, dados os pontos (a vista de frente fixa a escala)
    for v in range(nv):
        m = vis[v]
        a_ = P[m] @ dimg(az[v]); b_ = -P[m, 2]
        A = np.r_[np.c_[a_, np.ones(m.sum()), np.zeros(m.sum())], np.c_[b_, np.zeros(m.sum()), np.ones(m.sum())]]
        sol = np.linalg.lstsq(A, np.r_[uv[v, m, 0], uv[v, m, 1]], rcond=None)[0]
        k[v], cx[v], cy[v] = sol
    k_ref = k[f0]; P = P * k_ref; k = k / k_ref  # escala fixa: px da vista de frente
    # pontos, dadas as câmaras
    for i in range(468):
        vv = np.nonzero(vis[:, i])[0]
        if len(vv) < 2: vv = np.argsort(np.abs(az))[:2]
        A = []; bb = []
        for v in vv:
            A.append(k[v] * dimg(az[v])); bb.append(uv[v, i, 0] - cx[v])
            A.append(k[v] * np.array([0, 0, -1.0])); bb.append(uv[v, i, 1] - cy[v])
        P[i] = np.linalg.lstsq(np.array(A), np.array(bb), rcond=None)[0]
    # o yaw de cada vista afina-se (as rotações da folha são aproximadas)
    if it % 5 == 4:
        for v in range(nv):
            if v == f0: continue
            def erro(a):
                m = vis[v]; a_ = P[m] @ dimg(a)
                A = np.c_[a_, np.ones(m.sum())]
                s = np.linalg.lstsq(A, uv[v, m, 0], rcond=None)
                return float(((A @ s[0] - uv[v, m, 0]) ** 2).mean())
            cand = az[v] + np.linspace(-6, 6, 25)
            az[v] = cand[np.argmin([erro(a) for a in cand])]
    n = normais(P)
    vis = np.stack([(n @ dcam(a)) > 0.2 for a in az])
    vis[f0] = True
res = []
for v in range(nv):
    pr = np.c_[cx[v] + k[v] * (P @ dimg(az[v])), cy[v] - k[v] * P[:, 2]]
    res.append(np.linalg.norm(pr - uv[v], axis=1)[vis[v]].mean())
print('az afinados', az.round(1))
print('erro médio por vista (px da folha)', np.round(res, 2))
np.savez(saida, P=P, uv=uv, az=az, k=k, cx=cx, cy=cy, vis=vis, caixas=np.array(caixas), tris=tris,
         imagem=os.path.join(pasta, cfg['imagem']))
print('gravado', saida)
