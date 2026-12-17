# blender -b -P nivelar.py -- in.glb out.glb : assenta as patas no chão (z=0), focinho para -y... (cabeça para +x)
import bpy, bmesh, sys, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0]))
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
o = objs[0]
M = o.matrix_world.copy()
pts = [M @ v.co for v in o.data.vertices]
bm = bmesh.new()
for p in pts[::7]: bm.verts.new(p)
r = bmesh.ops.convex_hull(bm, input=bm.verts)
bm.faces.ensure_lookup_table()
c = sum(pts, mathutils.Vector()) / len(pts)
melhor = None
for f in bm.faces:
    n = f.normal.copy()
    if (f.calc_center_median() - c).dot(n) < 0: n = -n
    # a foto foi tirada de cima (~45°): o chão está para baixo e para a frente da câmara (+y)
    if n.dot(mathutils.Vector((0, 0.7, -0.7))) < 0.75: continue
    # o plano do chão toca as patas: conta quantos vértices ficam a menos de 1,5 cm dele, em grupos separados
    q = f.calc_center_median()
    perto = [p for p in pts[::5] if abs((p - q).dot(n)) < 0.015]
    grupos = []
    for p in perto:
        if not any((p - g).length < 0.08 for g in grupos): grupos.append(p)
    if len(grupos) < 3: continue
    ar = f.calc_area() + len(grupos)
    if melhor is None or ar > melhor[0]: melhor = (ar, n.normalized(), f.calc_center_median())
ar, n, p0 = melhor
print('grupos', len(grupos) if False else '', 'chao normal', tuple(round(x, 3) for x in n), 'area', round(ar, 4))
R = n.rotation_difference(mathutils.Vector((0, 0, -1))).to_matrix().to_4x4()
pts2 = [R @ p for p in pts]
zmin = min(p.z for p in pts2)
# eixo comprido no plano: PCA 2D
import statistics
xs = [p.x for p in pts2]; ys = [p.y for p in pts2]
mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
sxx = sum((x - mx) ** 2 for x in xs); syy = sum((y - my) ** 2 for y in ys); sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
ang = 0.5 * math.atan2(2 * sxy, sxx - syy)
Rz = mathutils.Matrix.Rotation(-ang, 4, 'Z')
pts3 = [Rz @ p for p in pts2]
# a cabeça: o lado com a ponta mais alta à frente? usa o nariz = vértice mais escuro não dá; usa a metade com o ponto mais alto da cabeça... decide pelo argumento
T = Rz @ R
if '--virar' in a: T = mathutils.Matrix.Rotation(math.pi, 4, 'Z') @ T
cx = sum(p.x for p in pts3) / len(pts3); cy = sum(p.y for p in pts3) / len(pts3)
T = mathutils.Matrix.Translation((-cx, -cy, -zmin)) @ T if '--virar' not in a else mathutils.Matrix.Translation((cx, cy, -zmin)) @ T
o.matrix_world = T @ M
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(a[1]), export_format='GLB')
