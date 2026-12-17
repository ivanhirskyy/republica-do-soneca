# blender -b rig.blend -P poses.py -- out_prefixo : renders de poses de teste
import bpy, sys, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
pref = os.path.abspath(a[0])
arm = bpy.data.objects['esqueleto']
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 640, 480
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.57, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
l = bpy.data.objects.new('L', bpy.data.lights.new('L', 'SUN')); l.data.energy = 2.5
l.rotation_euler = (math.radians(35), 0, math.radians(-30)); sc.collection.objects.link(l)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 40
def rodar(n, eixo, graus):
    """roda o osso à volta de um eixo do mundo, pela sua cabeça (acumula)"""
    pb = arm.pose.bones[n]
    bpy.context.view_layer.update()
    M = pb.matrix.copy()
    h = M.to_translation()
    R = mathutils.Matrix.Rotation(math.radians(graus), 4, mathutils.Vector(eixo))
    pb.matrix = mathutils.Matrix.Translation(h) @ R @ mathutils.Matrix.Translation(-h) @ M
    bpy.context.view_layer.update()
def limpar():
    for pb in arm.pose.bones:
        pb.matrix_basis = mathutils.Matrix.Identity(4)
    bpy.context.view_layer.update()
def endireitar():
    pass
def foto(nome, az, el, alvo=(0, 0, 0.17), dist=1.0):
    az, el = math.radians(az), math.radians(el)
    d = mathutils.Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
    cam.location = mathutils.Vector(alvo) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{pref}_{nome}.png'
    bpy.ops.render.render(write_still=True)
limpar(); endireitar()
foto('frente', 0, 12, dist=0.8); foto('cima', 0, 80, dist=0.9); foto('lado', 90, 10); foto('lado2', -90, 10)
# um passo: diagonal FE + TD à frente
limpar(); endireitar()
rodar('ombroE', (0, 1, 0), -25); rodar('maoE', (0, 1, 0), 40)
rodar('ombroD', (0, 1, 0), 18)
rodar('coxaD', (0, 1, 0), -22); rodar('coxaE', (0, 1, 0), 20); rodar('peE', (0, 1, 0), -25)
rodar('cauda1', (0, 0, 1), 30)
foto('passo', 90, 10); foto('passo34', 45, 20)
# a farejar o chão com a cabeça virada
limpar(); endireitar()
rodar('pescoco', (0, 1, 0), 35); rodar('cabeca', (0, 1, 0), 20); rodar('cabeca', (0, 0, 1), -25)
rodar('orelhaE', (1, 0, 0), 25); rodar('orelhaD', (1, 0, 0), -25)
foto('fareja', 45, 20)
# sentado
limpar(); endireitar()
rodar('anca', (0, 1, 0), -35)
for l in 'ED':
    rodar('coxa' + l, (0, 1, 0), -55); rodar('perna' + l, (0, 1, 0), 110); rodar('pe' + l, (0, 1, 0), -55)
rodar('pescoco', (0, 1, 0), -20)
foto('sentado', 90, 10); foto('sentado34', -40, 15)
