# Marcos da cara em 3D: mediapipe (478 pontos) no grande plano de frente feito pelo limpo_render.py, e cada ponto
# levado à superfície da malha por um raio de frente (de -Y para +Y, no referencial do pipeline).
# uso: python limpo_marcos.py malha.npz render.png face_landmarker.task saida.npz
import sys, json, numpy as np
from PIL import Image, ImageDraw
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

malha_f, img_f, modelo_f, saida = sys.argv[1:5]
d = np.load(malha_f); co, tri = d['co'], d['tri']
cam = json.load(open(img_f.replace('.png', '.json')))
img = Image.open(img_f).convert('RGB')
det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=modelo_f), num_faces=1))
r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(img)))
if not r.face_landmarks: sys.exit('sem cara em ' + img_f)
W, H = img.size
uv = np.array([[p.x * W, p.y * H] for p in r.face_landmarks[0]])
X = (uv[:, 0] - cam['cx']) / cam['k']; Z = (cam['cy'] - uv[:, 1]) / cam['k']

# raio (X, -inf, Z) -> +Y: o primeiro triângulo que contém (X, Z) na projeção x/z, com y mínimo
A, B, C = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
lo = np.minimum(np.minimum(A, B), C); hi = np.maximum(np.maximum(A, B), C)
P = np.full((len(X), 3), np.nan)
for i, (x, z) in enumerate(zip(X, Z)):
    s = np.nonzero((lo[:, 0] <= x) & (hi[:, 0] >= x) & (lo[:, 2] <= z) & (hi[:, 2] >= z))[0]
    if not len(s): continue
    a, b, c = A[s][:, [0, 2]], B[s][:, [0, 2]], C[s][:, [0, 2]]
    v0, v1, v2 = b - a, c - a, np.array([x, z]) - a
    den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]
    ok = np.abs(den) > 1e-14
    u = np.where(ok, (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / np.where(ok, den, 1), -1)
    v = np.where(ok, (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / np.where(ok, den, 1), -1)
    dentro = (u >= 0) & (v >= 0) & (u + v <= 1)
    if not dentro.any(): continue
    y = A[s][:, 1] + u * (B[s][:, 1] - A[s][:, 1]) + v * (C[s][:, 1] - A[s][:, 1])
    k = np.argmin(np.where(dentro, y, np.inf))
    P[i] = (x, y[k], z)
np.savez(saida, p=P, uv=uv)
print('marcos', len(P), 'sem superfície', int(np.isnan(P[:, 0]).sum()))
dr = ImageDraw.Draw(img)
for x, y in uv: dr.ellipse([x - 1.5, y - 1.5, x + 1.5, y + 1.5], fill=(255, 40, 40))
img.save(saida.replace('.npz', '_ver.png'))
