# 1) óculos colados à cara: o plano das lentes passa a ser a ponte do nariz; a pele que ficaria à frente
#    das lentes (bochechas cheias) é empurrada para trás, com uma transição suave.
# 2) crista: o crânio foi ajustado à silhueta COM o cabelo; baixa-se o topo na zona da crista
#    (o cabelo passa a ser geometria à parte, em src/three/Personagem.tsx).
import json, sys, numpy as np
ent, sai = sys.argv[1], sys.argv[2]
aj = dict(np.load(ent)); co = aj['co'].copy(); tri = aj['tri']
OC = json.load(open('oculos.json'))
nv = len(co)
viz = [[] for _ in range(nv)]
for a, b, c in tri: viz[a] += [b, c]; viz[b] += [a, c]; viz[c] += [a, b]
viz = [np.unique(v) for v in viz]
def suavizar_max(d0, voltas):
    d = d0.copy()
    for _ in range(voltas):
        d = np.maximum(d0, np.array([d[v].mean() if len(v) else 0 for v in viz]))
    return d
# ---- óculos ----
zc = np.mean([L['c'][1] for L in OC['lentes']])
ponte = co[(np.abs(co[:, 0]) < 0.006) & (np.abs(co[:, 2] - zc) < 0.01) & (co[:, 1] < 0)][:, 1].min()   # Blender: frente = -y
P0 = -ponte + 0.001                                   # plano das lentes (z three)
SEN = np.sin(0.12)
pen = np.zeros(nv)
for L in OC['lentes']:
    lado = -1 if L['c'][0] < 0 else 1
    cx, cz = L['c'][0], L['c'][1]
    dentro = (np.abs(co[:, 0] - cx) < L['w'] / 2 + 0.011) & (np.abs(co[:, 2] - cz) < L['h'] / 2 + 0.011) & (co[:, 1] < -0.05)
    z_lente = P0 + (co[:, 0] - cx) * (-lado) * SEN
    limite = z_lente - 0.0025
    pen = np.maximum(pen, np.where(dentro, np.maximum(0, -co[:, 1] - limite), 0))
d = suavizar_max(pen, 25)
co[:, 1] += d                                          # para trás (+y no Blender)
print('óculos: plano z %.4f, pele empurrada até %.1f mm (%d vértices)' % (P0, pen.max() * 1000, int((d > 1e-4).sum())))
for L in OC['lentes']: L['c'][2] = P0
OC['plano'] = P0
# ---- crista: baixar o topo do crânio ----
ax = np.abs(co[:, 0])
faixa = np.clip((0.085 - ax) / 0.05, 0, 1); faixa = faixa * faixa * (3 - 2 * faixa)
rampa = np.clip((co[:, 2] - 1.5) / 0.085, 0, 1); rampa = rampa * rampa * (3 - 2 * rampa)
DESCIDA = float(sys.argv[3]) if len(sys.argv) > 3 else 0.012
desce = DESCIDA * faixa * rampa
co[:, 2] -= desce
print('crista: topo de %.3f para %.3f' % ((co[:, 2] + desce).max(), co[:, 2].max()))
OC['crista'] = {'topo': float(co[:, 2].max()), 'descida': DESCIDA}
aj['co'] = co
np.savez(sai, **aj)
json.dump(OC, open('oculos.json', 'w'), indent=1)
