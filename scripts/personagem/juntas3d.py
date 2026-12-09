# marcos 3D (metros, coords Blender: X = esquerda dele, Y = trás, Z = cima) a partir das vistas de frente e de lado
import json, numpy as np
V = json.load(open('vistas.json'))
F, S = V['front'], V['side']
HB = F['bot'] - F['top']; m = 1.6 / HB
sS = (S['bot'] - S['top']) / HB
fx = lambda k: np.array(F['pose'][k][:2]); sx = lambda k: np.array(S['pose'][k][:2])
cxF = (fx(23)[0] + fx(24)[0]) / 2
cxS = (sx(23)[0] + sx(24)[0]) / 2
NOMES = {11: 'ombroE', 12: 'ombroD', 13: 'cotoveloE', 14: 'cotoveloD', 15: 'pulsoE', 16: 'pulsoD', 23: 'ancaE', 24: 'ancaD',
         25: 'joelhoE', 26: 'joelhoD', 27: 'tornozeloE', 28: 'tornozeloD', 29: 'calcanharE', 30: 'calcanharD', 31: 'peE', 32: 'peD', 0: 'nariz'}
out = {}
for k, n in NOMES.items():
    par = k + 1 if k % 2 == 1 else k - 1   # o par do outro lado (lado: média dos dois, são quase iguais)
    X = (fx(k)[0] - cxF) * m
    Zf = (F['bot'] - fx(k)[1]) * m
    zs = [sx(k)] + ([sx(par)] if k else [])
    zfront = np.mean([-(p[0] - cxS) / sS for p in zs]) * m   # vista lateral: direita da imagem = trás
    zS = np.mean([(S['bot'] - p[1]) / sS for p in zs]) * m
    out[n] = [float(X), float(-zfront), float((Zf + zS) / 2)]   # Blender: frente = -Y
    print(n, np.round(out[n], 3))
json.dump(out, open('juntas3d.json', 'w'), indent=1)
