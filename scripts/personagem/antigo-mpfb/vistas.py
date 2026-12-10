# painéis da folha e marcos do corpo (mediapipe pose) em cada vista
import json, numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
M = np.load('M.npy'); H, W = M.shape
PAINEIS = {'front': (18, 374), 'q_front': (376, 690), 'side': (705, 900), 'q_back': (910, 1215), 'back': (1216, 1570)}
info = {}
for nm, (x0, x1) in PAINEIS.items():
    m = M[:, x0:x1]; rows = np.nonzero(m.any(1))[0]
    info[nm] = {'x0': x0, 'x1': x1, 'top': int(rows.min()), 'bot': int(rows.max())}
im = Image.open('folha.png').convert('RGB')
det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path='../../models/pose_landmarker_heavy.task')))
for nm, i in info.items():
    x0, x1 = i['x0'], i['x1']; K = 2
    crop = im.crop((x0 - 40, 0, x1 + 40, 760)); big = crop.resize((crop.width * K, crop.height * K), Image.LANCZOS)
    big.save(f'_c_{nm}.png')
    r = det.detect(mp.Image.create_from_file(f'_c_{nm}.png'))
    if r.pose_landmarks:
        L = [[x0 - 40 + p.x * big.width / K, p.y * big.height / K, p.visibility] for p in r.pose_landmarks[0]]
        i['pose'] = L
    print(nm, i['top'], i['bot'], 'pose' in i)
json.dump(info, open('vistas.json', 'w'), indent=1)
# desenho de verificação
from PIL import ImageDraw
d = ImageDraw.Draw(im)
for nm, i in info.items():
    for k, (x, y, v) in enumerate(i.get('pose', [])):
        if k in (11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32,0):
            d.ellipse((x-4,y-4,x+4,y+4), fill=(255,0,0) if k%2 else (0,160,255))
im.save('pose_check.png')
