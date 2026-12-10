# reduz o corpo e a cabeça (solda, decimação, casca de dentro da cabeça fora, UV novos) e exporta cada parte para numpy
# uso: blender -b junto.blend -P decimar.py -- faces_corpo faces_cabeca saida_prefixo
import bpy, sys, os, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
alvo = {'corpo': int(a[0]), 'cabeca': int(a[1])}
pref = os.path.abspath(a[2])
for nome, n in alvo.items():
    o = bpy.data.objects[nome]
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.scene.objects: x.select_set(x == o)
    # soldar primeiro: com os vértices partidos nas costuras dos UV a decimação abre rachas entre os bocados
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data)
    n0 = len(b.verts); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
    b.to_mesh(o.data); b.free(); o.data.update()
    print(nome, 'soldados', n0, '->', len(o.data.vertices))
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = min(1.0, n / len(o.data.polygons))
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    # a cabeça vem como casca dupla (duas camadas a <1 mm): a de dentro fura a de fora no ecrã.
    # Fica só a camada que vê o exterior: de cada face lançam-se raios no hemisfério da normal (contra corpo e cabeça);
    # se nenhum sai, a face é de dentro.
    if nome == 'cabeca':
        import bmesh, random
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.normal_update()
        bc = bmesh.new(); bc.from_mesh(bpy.data.objects['corpo'].data)
        bmesh.ops.create_cube(bc, size=0.001)          # (só para o BVH não ficar vazio)
        tudo = bmesh.new(); tudo.from_mesh(o.data); tudo.from_mesh(bpy.data.objects['corpo'].data)
        t = BVHTree.FromBMesh(tudo)
        random.seed(1)
        dirs = []
        while len(dirs) < 24:
            v = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1)))
            if v.length > 1e-6: dirs.append(v.normalized())
        dentro = []
        for f in b.faces:
            c = f.calc_center_median(); n = f.normal
            sai = False
            for d in dirs:
                if d.dot(n) < 0.05: d = d - 2 * d.dot(n) * n
                if t.ray_cast(c + d * 2e-4, d, 5.0)[0] is None: sai = True; break
            if not sai: dentro.append(f)
        print('cabeça: faces de dentro', len(dentro), 'de', len(b.faces))
        bmesh.ops.delete(b, geom=dentro, context='FACES')
        # bocados soltos
        b.verts.ensure_lookup_table(); vis = set(); comps = []
        for v in b.verts:
            if v in vis: continue
            pil = [v]; cc = []; vis.add(v)
            while pil:
                x = pil.pop(); cc.append(x)
                for e in x.link_edges:
                    w = e.other_vert(x)
                    if w not in vis: vis.add(w); pil.append(w)
            comps.append(cc)
        M = max(len(cc) for cc in comps)
        bmesh.ops.delete(b, geom=[v for cc in comps if len(cc) < 0.01 * M for v in cc], context='VERTS')
        b.to_mesh(o.data); o.data.update(); b.free(); tudo.free(); bc.free()
    # a barba e o cabelo rapado vêm como escamas pequenas na superfície: alisa-se um pouco (só a cabeça)
    if nome == 'cabeca':
        sm = o.modifiers.new('liso', 'SMOOTH'); sm.factor = 0.6; sm.iterations = int(os.environ.get('LISO', '0'))
        bpy.ops.object.modifier_apply(modifier='liso')
    # UV novos: os do gerador, depois de soldar e decimar, têm triângulos a atravessar costuras.
    # A textura é pintada a partir das fotos, por isso qualquer desdobramento serve.
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.002, area_weight=0.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data
    me.calc_loop_triangles()
    co = np.array([v.co[:] for v in me.vertices], np.float32)
    tri = np.array([t.vertices[:] for t in me.loop_triangles], np.int32)
    uvl = me.uv_layers.active.data
    tuv = np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles], np.float32)
    np.savez(pref + '_' + nome + '.npz', co=co, tri=tri, tuv=tuv)
    import bmesh
    b = bmesh.new(); b.from_mesh(me)
    print(nome, len(co), 'vértices', len(tri), 'triângulos', 'arestas de borda', sum(1 for e in b.edges if e.is_boundary)); b.free()
bpy.ops.wm.save_as_mainfile(filepath=pref + '.blend')
