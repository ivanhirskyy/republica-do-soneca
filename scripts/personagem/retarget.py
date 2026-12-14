# retarget de clipes Mixamo (glTF) para o esqueleto do Personaije.
# Cada osso recebe a mesma rotação no mundo que o osso da fonte fez desde uma pose de referência
# (Δ = Wsrc(t) · Wsrc(ref)⁻¹), aplicada à pose de descanso dele: os braços partem de onde ele os tem,
# por isso não entram pela barriga. Saída: Int16 (quaterniões locais × 32767) + JSON com os metadados.
# uso: [ORDEM=anim.json] python retarget.py alvo.glb saida_prefixo fonte.glb:clipe:nome[:ref[:t0:t1]] ...
# ref é um frame do próprio clipe (0 por defeito) ou o nome de outro clipe da mesma fonte (o frame 0 dele): o andar
# usa o idle como referência, senão o primeiro passo passava a ser a pose de descanso e a passada saía torta.
import json, os, struct, sys
import numpy as np

FPS = 30


def ler_glb(f):
    b = open(f, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    off = 20 + n
    bin_ = b[off + 8:off + 8 + struct.unpack('<I', b[off:off + 4])[0]] if off < len(b) else b''
    return j, bin_


def acessor(j, bin_, i):
    a = j['accessors'][i]
    bv = j['bufferViews'][a['bufferView']]
    tipo = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.frombuffer(bin_, tipo, a['count'] * nc, o)
    return arr.reshape(a['count'], nc) if nc > 1 else arr


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q): return q * np.array([-1, -1, -1, 1.0])


def qrot(q, v):
    p = np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1)
    return qmul(qmul(q, p), qinv(q))[..., :3]


def slerp(a, b, t):
    d = (a * b).sum(-1, keepdims=True)
    b = np.where(d < 0, -b, b); d = np.abs(d)
    t = t[..., None] if np.ndim(t) else t
    lin = d > 0.9995
    th = np.arccos(np.clip(d, -1, 1)); s = np.sin(th) + 1e-12
    r = np.where(lin, a + (b - a) * t, (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / s)
    return r / np.linalg.norm(r, axis=-1, keepdims=True)


class Cena:
    def __init__(s, f):
        s.j, s.bin = ler_glb(f)
        s.nos = s.j['nodes']
        s.pai = [-1] * len(s.nos)
        for i, n in enumerate(s.nos):
            for c in n.get('children', []): s.pai[c] = i
        s.R = np.array([n.get('rotation', [0, 0, 0, 1.0]) for n in s.nos], float)
        s.T = np.array([n.get('translation', [0, 0, 0.0]) for n in s.nos], float)
        s.S = np.array([n.get('scale', [1, 1, 1.0]) for n in s.nos], float)
        s.nome = {n.get('name', ''): i for i, n in enumerate(s.nos)}
        # ordem topológica
        s.ordem = []
        vist = set()
        def visita(i):
            if i in vist: return
            if s.pai[i] >= 0: visita(s.pai[i])
            vist.add(i); s.ordem.append(i)
        for i in range(len(s.nos)): visita(i)

    def amostrar(s, clipe, ts):
        """devolve R (len(ts), nós, 4) e T (len(ts), nós, 3) locais"""
        a = next(x for x in s.j['animations'] if x['name'] == clipe)
        R = np.repeat(s.R[None], len(ts), 0); T = np.repeat(s.T[None], len(ts), 0)
        for ch in a['channels']:
            sm = a['samplers'][ch['sampler']]
            tin = acessor(s.j, s.bin, sm['input']).astype(float)
            vout = acessor(s.j, s.bin, sm['output']).astype(float)
            no, cam = ch['target']['node'], ch['target']['path']
            if cam not in ('rotation', 'translation'): continue
            tt = np.clip(ts, tin[0], tin[-1])
            k = np.clip(np.searchsorted(tin, tt) - 1, 0, len(tin) - 2)
            u = (tt - tin[k]) / np.maximum(tin[k + 1] - tin[k], 1e-9)
            if cam == 'rotation': R[:, no] = slerp(vout[k], vout[k + 1], u)
            else: T[:, no] = vout[k] + (vout[k + 1] - vout[k]) * u[:, None]
        return R, T

    def mundo(s, R, T):
        """rotações e posições no mundo (com escalas uniformes dos pais)"""
        F = R.shape[0]; n = len(s.nos)
        WR = np.zeros((F, n, 4)); WT = np.zeros((F, n, 3)); WS = np.ones((F, n))
        for i in s.ordem:
            p = s.pai[i]
            sc = s.S[i].mean()
            if p < 0:
                WR[:, i] = R[:, i]; WT[:, i] = T[:, i]; WS[:, i] = sc
            else:
                WR[:, i] = qmul(WR[:, p], R[:, i])
                WT[:, i] = WT[:, p] + qrot(WR[:, p], T[:, i] * WS[:, p, None])
                WS[:, i] = WS[:, p] * sc
        return WR, WT


alvo = Cena(sys.argv[1])
pref = sys.argv[2]
ossos = [n['name'] for n in alvo.nos if n['name'].startswith('mixamorig:')]
# ORDEM=x.json: os ossos pela ordem de um JSON que já existe (um modelo novo com o mesmo esqueleto usa o mesmo JSON)
if os.environ.get('ORDEM'): ossos = ['mixamorig:' + n for n in json.load(open(os.environ['ORDEM']))['ossos']]
ia = [alvo.nome[o] for o in ossos]
WRa, WTa = alvo.mundo(alvo.R[None], alvo.T[None])
anca_a = alvo.nome['mixamorig:Hips']
altura_a = WTa[0, anca_a, 1]

meta = {'fps': FPS, 'ossos': [o.replace('mixamorig:', '') for o in ossos], 'clipes': {}}
blocos = []
pos = 0
for arg in sys.argv[3:]:
    k_ = arg.index('.glb') + 4
    partes = [arg[:k_]] + arg[k_ + 1:].split(':')
    fonte, clipe, nome = partes[0], partes[1], partes[2]
    ref = partes[3] if len(partes) > 3 and partes[3] else '0'
    src = Cena(fonte)
    a = next(x for x in src.j['animations'] if x['name'] == clipe)
    dur = max(acessor(src.j, src.bin, sm['input']).max() for sm in a['samplers'])
    t0 = float(partes[4]) if len(partes) > 4 else 0.0
    t1 = float(partes[5]) if len(partes) > 5 else float(dur)
    ts = np.arange(t0, t1 + 1e-6, 1 / FPS)
    if ref.isdigit():
        R, T = src.amostrar(clipe, np.concatenate([[int(ref) / FPS], ts]))
    else:
        R0, T0 = src.amostrar(ref, np.zeros(1))
        R, T = src.amostrar(clipe, ts)
        R, T = np.concatenate([R0, R]), np.concatenate([T0, T])
    WR, WT = src.mundo(R, T)
    anca_s = src.nome['mixamorig:Hips']
    altura_s = WT[0, anca_s, 1]
    escala = altura_a / altura_s
    F = len(ts)
    WRt = np.zeros((F, len(alvo.nos), 4)); WRt[:] = WRa[0]
    for o, i in zip(ossos, ia):
        if o in src.nome:
            si = src.nome[o]
            d = qmul(WR[1:, si], qinv(WR[0, si])[None])          # Δ no mundo desde a referência
            WRt[:, i] = qmul(d, WRa[0, i][None])
    # locais = pai⁻¹ · mundo (o pai do Hips é o Esqueleto, identidade)
    L = np.zeros((F, len(ossos), 4))
    for k, (o, i) in enumerate(zip(ossos, ia)):
        p = alvo.pai[i]
        L[:, k] = qmul(qinv(WRt[:, p]), WRt[:, i]) if alvo.nos[p]['name'].startswith('mixamorig:') else WRt[:, i]
    # continuidade de sinal (para interpolar sem saltos)
    for f in range(1, F):
        neg = (L[f] * L[f - 1]).sum(-1) < 0
        L[f, neg] *= -1
    dp = (WT[1:, anca_s] - WT[0, anca_s]) * escala                # deslocamento da anca (mundo)
    blocos.append(np.round(L.reshape(F, -1) * 32767).astype(np.int16))
    blocos.append(np.round(dp * 10000).astype(np.int16))         # 0,1 mm
    meta['clipes'][nome] = {'frames': F, 'q': pos, 'p': pos + L.size}
    pos += L.size + dp.size
    print(nome, F, 'frames', '%.1f s' % (F / FPS), 'escala anca %.3f' % escala, 'desl. máx %.3f m' % np.abs(dp).max())
np.concatenate([b.ravel() for b in blocos]).tofile(pref + '.bin')
json.dump(meta, open(pref + '.json', 'w'))
print('bytes', pos * 2)
