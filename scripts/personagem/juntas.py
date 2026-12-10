# juntas do esqueleto para a malha nova: mediapipe pose na vista de frente dá (x, z); a profundidade (y)
# é o centro da secção da malha à volta da junta. Saída em unidades da malha (frente = -Y, z para cima).
# uso: python juntas.py dec_prefixo cams.json imagem_frente saida.json
import json, os, sys, numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from scipy.spatial import cKDTree

pref, camf, frente, saida = sys.argv[1:5]
MOD = sys.argv[5] if len(sys.argv) > 5 else os.environ.get('POSE_TASK', 'pose_landmarker_heavy.task')   # modelo do mediapipe
co = np.concatenate([np.load(f'{pref}_corpo.npz')['co'], np.load(f'{pref}_cabeca.npz')['co']])
cam = [c for c in json.load(open(camf)) if c['nome'] == 'frente'][0]
det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=MOD)))
im = mp.Image.create_from_file(frente)
r = det.detect(im)
L = np.array([[p.x * im.width, p.y * im.height] for p in r.pose_landmarks[0]])
# imagem -> (x, z) da malha. Na vista de frente (az 0): direita da imagem = +X
X = (L[:, 0] - cam['cx']) / cam['k']
Z = (cam['cy'] - L[:, 1]) / cam['k']
arv = cKDTree(co[:, [0, 2]])


def prof(x, z, raio=0.025, frac=0.5):
    """centro (ou fração) da secção em y dos vértices perto de (x, z)"""
    idx = arv.query_ball_point([x, z], raio)
    if len(idx) < 5:
        idx = arv.query([x, z], 30)[1]
    y = co[idx, 1]
    return y.min() + frac * (y.max() - y.min())


def junta(i, frac=0.5, raio=0.025):
    return [float(X[i]), float(prof(X[i], Z[i], raio, frac)), float(Z[i])]


# mediapipe: 11/12 ombros, 13/14 cotovelos, 15/16 pulsos, 17/18 mindinho, 19/20 indicador, 21/22 polegar,
# 23/24 ancas, 25/26 joelhos, 27/28 tornozelos, 29/30 calcanhar, 31/32 ponta do pé. Ímpar = esquerda DELE.
J = {}
for lado, o in (('Left', 0), ('Right', 1)):
    J[lado + 'Arm'] = junta(11 + o, 0.5, 0.03)
    J[lado + 'ForeArm'] = junta(13 + o, 0.5, 0.02)
    J[lado + 'Hand'] = junta(15 + o, 0.5, 0.015)
    J[lado + 'Mindinho'] = junta(17 + o, 0.5, 0.012)
    J[lado + 'Indicador'] = junta(19 + o, 0.5, 0.012)
    J[lado + 'Polegar'] = junta(21 + o, 0.5, 0.012)
    J[lado + 'UpLeg'] = junta(23 + o, 0.5, 0.04)
    J[lado + 'Leg'] = junta(25 + o, 0.5, 0.03)
    J[lado + 'Foot'] = junta(27 + o, 0.5, 0.02)
    J[lado + 'Calcanhar'] = junta(29 + o, 0.5, 0.015)
    J[lado + 'Ponta'] = junta(31 + o, 0.5, 0.015)
# a anca do mediapipe fica alta e larga demais para um esqueleto: aproxima-se do meio e desce um pouco
for lado in ('Left', 'Right'):
    a = np.array(J[lado + 'UpLeg'])
J['nariz'] = [float(X[0]), 0.0, float(Z[0])]
J['orelhas'] = [[float(X[7]), 0, float(Z[7])], [float(X[8]), 0, float(Z[8])]]
J['boca'] = [float((X[9] + X[10]) / 2), 0.0, float((Z[9] + Z[10]) / 2)]
J['topo'] = float(co[:, 2].max())
J['base'] = float(co[:, 2].min())
json.dump(J, open(saida, 'w'), indent=1)
for k, v in J.items(): print(k, np.round(v, 3) if not isinstance(v, float) else round(v, 3))
