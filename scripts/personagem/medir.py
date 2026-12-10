# exporta vértices (amostra) do corpo e da cabeça para alinhar em numpy. uso: blender -b -P medir.py -- corpo.glb cabeca.glb saida.npz
import bpy, sys, numpy as np, os
a = sys.argv[sys.argv.index('--') + 1:]
out = {}
for k, f in (('corpo', a[0]), ('cabeca', a[1])):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
    vs = []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        m = o.matrix_world
        co = np.array([(m @ v.co)[:] for v in o.data.vertices])
        vs.append(co)
        print(k, o.name, len(o.data.vertices), len(o.data.polygons), [s.name for s in o.data.materials])
    out[k] = np.concatenate(vs)
np.savez(a[2], **out)
