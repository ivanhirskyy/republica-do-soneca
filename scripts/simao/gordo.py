# blender -b -P gordo.py -- in.glb out.glb largura barriga : engorda o barril entre as patas (blender: x frente, y lado, z cima)
import bpy, sys, os, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
LARG, BARR = float(a[2]), float(a[3])
X0, X1, R = -0.15, 0.06, 0.045
ZC = 0.21
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
o = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
n = len(o.data.vertices)
co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
ss = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))
w = ss((co[:, 0] - (X0 - R)) / R) * ss(((X1 + R) - co[:, 0]) / R)
# mais no meio da barriga do que nas pontas
meio = (X0 + X1) / 2
w = w * (0.75 + 0.25 * np.cos(np.clip((co[:, 0] - meio) / ((X1 - X0) / 2 + R), -1, 1) * np.pi / 2))
w = w * ss((co[:, 2] - 0.07) / 0.05)
yc = np.median(co[w > 0.5, 1]) if (w > 0.5).any() else 0
co[:, 1] = yc + (co[:, 1] - yc) * (1 + (LARG - 1) * w)
baixo = co[:, 2] < ZC
co[baixo, 2] = ZC + (co[baixo, 2] - ZC) * (1 + (BARR - 1) * w[baixo])
o.data.vertices.foreach_set('co', co.ravel()); o.data.update()
print('meio lateral', yc)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(a[1]), export_format='GLB')
