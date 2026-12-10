# blender -b -P humano.py -- macros.json saida.blend : cria o humano MPFB com rig mixamo
import bpy, sys, json, os, importlib
a = [os.path.abspath(x) for x in sys.argv[sys.argv.index('--') + 1:]]
mp = importlib.import_module('bl_ext.blender_org.mpfb')
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
cfg = json.load(open(a[0]))
bpy.ops.wm.read_factory_settings(use_empty=True)
macro = TargetService.get_default_macro_info_dict()
macro.update({k: v for k, v in cfg['macro'].items() if k != 'race'})
macro['race'].update(cfg['macro'].get('race', {}))
h = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
for nome, w in cfg.get('alvos', {}).items():
    TargetService.load_target(h, TargetService.target_full_path(nome), weight=w)
rig = HumanService.add_builtin_rig(h, 'mixamo')
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
zs = [ (h.matrix_world @ v.co).z for v in h.evaluated_get(dg).data.vertices ]
print('ALTURA', max(zs) - min(zs), 'verts', len(h.data.vertices), 'bones', len(rig.data.bones))
print('BONES', [b.name for b in rig.data.bones])
bpy.ops.wm.save_as_mainfile(filepath=a[1])
