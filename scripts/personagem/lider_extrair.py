# malhas do Líder V2 (site) -> npz no referencial do pipeline (x, -z, y: z para cima, frente = -Y), com os pesos das vistas
# uso: python lider_extrair.py public/models  (grava lid_corpo.npz e lid_cabeca.npz na pasta atual)
import json, sys, numpy as np
M = sys.argv[1]  # pasta public/models
meta = json.load(open(M + '/lider2-meta.json'))
def ler(nome):
    mb = json.load(open(f'{M}/lider2-{nome}.json')); b = open(f'{M}/lider2-{nome}.bin', 'rb').read(); n = mb['count']
    out = {}
    for a in mb['attrs']:
        dt = {'uint16': np.uint16, 'int8': np.int8, 'uint8': np.uint8, 'float32': np.float32}[a['type']]
        out[a['name']] = np.frombuffer(b, dt, n * a['itemSize'], a['offset']).reshape(n, a['itemSize'])
    ix = mb['index']; idt = np.uint16 if ix['type'] == 'uint16' else np.uint32
    tri = np.frombuffer(b, idt, ix['count'], ix['offset']).reshape(-1, 3).astype(np.int64)
    lo, ext = np.array(meta[nome]['lo']), np.array(meta[nome]['ext'])
    p3 = lo + out['position'].astype(np.float64) / 65535 * ext       # three: y para cima, frente +z
    pesos = out['pesos0'].astype(np.float32) / 255
    if 'pesos1' in out: pesos = np.c_[pesos, out['pesos1'].astype(np.float32) / 255]
    mat = out['mat'].astype(np.float32) / 255
    return p3, tri, pesos, mat
for nome in ('corpo', 'cabeca'):
    p3, tri, pesos, mat = ler(nome)
    co = np.c_[p3[:, 0], -p3[:, 2], p3[:, 1]]
    np.savez(f'lid_{nome}.npz', co=co, tri=tri, tuv=np.zeros((len(tri), 3, 2), np.float32), p3=p3, pesos=pesos, mat=mat)
    print(nome, co.shape, tri.shape, 'z', co[:, 2].min().round(3), co[:, 2].max().round(3), 'y', co[:, 1].min().round(3), co[:, 1].max().round(3))
