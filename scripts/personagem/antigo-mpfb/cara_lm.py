# marcos da cara: na fotografia (grande plano de frente) e na geometria renderizada com a MESMA câmara.
# saída: cara_lm.npz com os 478 marcos de cada uma (em píxeis da folha) e imagens de verificação.
import json, sys, numpy as np
from PIL import Image, ImageDraw
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
ENT = sys.argv[1] if len(sys.argv) > 1 else 'ajustado.npz'; sys.argv = sys.argv[:1]
exec(open('textura.py', encoding='utf8').read().split('# ---------- vistas ----------')[0].split("aj = np.load")[0])   # imports
src = open('textura.py', encoding='utf8').read()
exec(src[src.index('def rasterizar'):src.index('# ---------- vistas ----------')])
aj = np.load(ENT); co, tri = aj['co'], aj['tri']
V = {v['nome']: v for v in json.load(open('vistas_tex.json'))}
hf = V['h_front']; K = 4
x0, y0, x1, y1 = 1583, 12, 1754, 222
folha = Image.open('folha.png').convert('RGB').crop((x0, y0, x1, y1))
foto = folha.resize(((x1 - x0) * K, (y1 - y0) * K), Image.LANCZOS)
# render da geometria: ortográfica de frente, u = cx + k x, v = cy - k z (píxeis da folha), luz de frente-cima
Wd, Hd = (x1 - x0) * K, (y1 - y0) * K
xy = np.stack([(hf['cx'] + hf['k'] * co[:, 0] - x0) * K, (hf['cy'] - hf['k'] * co[:, 2] - y0) * K], -1)[tri]
z = (-co[:, 1])[tri]
zb, tid, bc = rasterizar(xy, z, Wd, Hd)
fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
vn = np.zeros_like(co)
for k in range(3): np.add.at(vn, tri[:, k], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
ok = tid >= 0
N = (vn[tri[tid[ok]]] * bc[ok][..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)
L = np.array([0.25, -1, 0.45]); L /= np.linalg.norm(L)
sh = np.clip(N @ L, 0, 1) * 0.75 + 0.2
img = np.full((Hd, Wd, 3), 235, np.uint8)
img[ok] = (np.array([224, 172, 140]) * sh[:, None]).astype(np.uint8)
geo = Image.fromarray(img)
opt = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path='../../models/face_landmarker.task'), num_faces=1)
det = vision.FaceLandmarker.create_from_options(opt)
res = {}
for nome, im in (('foto', foto), ('geo', geo)):
    r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(im)))
    if not r.face_landmarks: print(nome, 'SEM CARA'); continue
    p = np.array([[l.x * Wd, l.y * Hd] for l in r.face_landmarks[0]])
    res[nome] = p / K + [x0, y0]
    d = ImageDraw.Draw(im)
    for i, (a, b) in enumerate(p): d.ellipse((a - 2, b - 2, a + 2, b + 2), fill=(0, 255, 0) if i not in (1, 2, 13, 14, 61, 291, 152, 98, 327) else (255, 0, 0))
    im.save(f'lm_{nome}.png')
    print(nome, 'ok')
np.savez('cara_lm.npz', **res)
if len(res) == 2:
    d = res['foto'] - res['geo']
    for nm, i in (('ponta nariz', 1), ('base nariz', 2), ('lábio sup', 13), ('lábio inf', 14), ('canto boca E', 61), ('canto boca D', 291), ('queixo', 152), ('asa nariz E', 98), ('asa nariz D', 327)):
        print('%-14s desvio px (folha) %6.2f %6.2f  -> mm %5.1f %5.1f' % (nm, d[i, 0], d[i, 1], d[i, 0] / hf['k'] * 1000, -d[i, 1] / hf['k'] * 1000))
