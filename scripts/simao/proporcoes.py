# blender -b -P proporcoes.py -- in.glb out.glb s_meio k_pernas garrote_m
# estica o tronco entre as patas (x em [A, B]) e encurta as pernas (z em [Z0, Z1]); depois põe à escala real
import bpy, sys, os, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
S_MEIO, K_PERNA, GARROTE = float(a[2]), float(a[3]), float(a[4])
A, B, RAMPA = -0.18, 0.06, 0.035
Z0, Z1, RZ = 0.07, 0.26, 0.03
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
o = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
def mapa(lo, hi, rampa, k, x0, x1):
    # factor de escala que passa suavemente de 1 a k dentro de [lo, hi]; integra-se para ter a nova coordenada
    g = np.linspace(x0, x1, 20001)
    w = np.clip((g - lo) / rampa, 0, 1) * np.clip((hi - g) / rampa, 0, 1)
    w = w * w * (3 - 2 * w)
    f = 1 + (k - 1) * w
    cum = np.concatenate([[0], np.cumsum((f[1:] + f[:-1]) / 2 * np.diff(g))]) + x0
    return lambda x: np.interp(x, g, cum)
n = len(o.data.vertices)
co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
mx = mapa(A, B, RAMPA, S_MEIO, co[:, 0].min() - 0.1, co[:, 0].max() + 0.1)
mz = mapa(Z0, Z1, RZ, K_PERNA, -0.1, co[:, 2].max() + 0.1)
x = mx(co[:, 0]); cx = (mx(np.array([A]))[0] + mx(np.array([B]))[0]) / 2 - (A + B) / 2
co[:, 0] = x - cx - (A + B) / 2 * 0
co[:, 2] = mz(co[:, 2]) - mz(np.array([0.0]))[0]
# o garrote: o ponto mais alto do tronco por cima das patas da frente
fr = (co[:, 0] > 0.08) & (co[:, 0] < 0.16) & (np.abs(co[:, 1]) < 0.05)
alt = co[fr, 2].max()
co *= GARROTE / alt
print('garrote', alt, '-> escala', GARROTE / alt, 'comprimento', co[:, 0].max() - co[:, 0].min(), 'altura', co[:, 2].max())
o.data.vertices.foreach_set('co', co.ravel())
o.data.update()
bpy.ops.export_scene.gltf(filepath=os.path.abspath(a[1]), export_format='GLB')
