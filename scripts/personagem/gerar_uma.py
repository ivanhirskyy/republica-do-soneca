# como o gerar.py, mas com o modelo "Pixal3D + TRELLIS 2, de uma imagem" (o fundo sai pelo BiRefNet do próprio modelo).
# uso: [DECIMAR=40000] python gerar_uma.py foto.jpg saida.glb [semente]
import json, sys, time, urllib.request, uuid, shutil, os

SRV = 'http://127.0.0.1:8188'
AQUI = os.path.dirname(os.path.abspath(__file__))
tpl = json.load(open(os.path.join(AQUI, '3d_pixal3d_trellis2_image_to_model.json'), encoding='utf-8'))
info = json.load(open(os.path.join(AQUI, 'object_info.json'), encoding='utf-8'))
foto, saida = sys.argv[1:3]
semente = int(sys.argv[3]) if len(sys.argv) > 3 else None

# copiar as vistas para a pasta input do ComfyUI (no WSL)
# pasta do ComfyUI vista do Windows, p.ex. //wsl.localhost/Ubuntu/home/<utilizador>/comfy
COMFY = os.environ['COMFY_DIR'].rstrip('/') + '/'
ENTRADA = COMFY + 'input/'
FOTO = 'uma_' + os.path.basename(foto)
shutil.copy(foto, ENTRADA + FOTO)

L = {l[0]: l for l in tpl['links']}
nos = {n['id']: n for n in tpl['nodes']}
SO_UI = {'MarkdownNote', 'Note', 'Preview3DAdvanced', 'RenderUVAtlas', 'MeshToFile3D'}
PASSA = {'PreviewImage': 0, 'SaveImageAdvanced': 0, 'GetMeshInfo': 0, 'MaskPreview': 0}   # nós que só deixam passar a entrada


def origem(nid, slot):
    """segue os nós de passagem até ao nó real"""
    n = nos[nid]
    if n['type'] in PASSA:
        i = next(i for i in n['inputs'] if i.get('link') is not None)
        l = L[i['link']]
        return origem(l[1], l[2])
    return [str(nid), slot]


api = {}
for nid, n in nos.items():
    t = n['type']
    if t in SO_UI or t in PASSA or t == 'Save3DAdvanced':
        continue
    if t == 'RemeshMesh':
        l = L[n['inputs'][0]['link']]
        w = n['widgets_values']
        sub = [k for k in info[t]['input']['required']['sign_mode'][1]['options'] if k['key'] == w[1]][0]['inputs']['required']
        ins = {'mesh': origem(l[1], l[2]), 'resolution': w[0], 'sign_mode': w[1]}
        for j, k in enumerate(sub):
            ins['sign_mode.' + k] = w[2 + j]
        rest = ['band', 'project_back', 'fix_poles', 'smooth_iters', 'drop_small_components', 'precluster_max_verts']
        for j, k in enumerate(rest):
            ins[k] = w[2 + len(sub) + j]
        api[str(nid)] = {'class_type': t, 'inputs': ins}
        continue
    spec = info[t]['input']
    ordem = info[t].get('input_order', {})
    nomes_in = list(ordem.get('required', spec.get('required', {}).keys())) + list(ordem.get('optional', spec.get('optional', {}).keys()))
    todos = {**spec.get('required', {}), **spec.get('optional', {})}
    ins = {}
    ligados = {i['name']: L[i['link']] for i in n.get('inputs', []) if i.get('link') is not None}
    for nome, l in ligados.items():
        ins[nome] = origem(l[1], l[2])
    wv = list(n.get('widgets_values') or [])
    k = 0
    for nome in nomes_in:
        s = todos[nome]
        tipo = s[0]
        opts = s[1] if len(s) > 1 and isinstance(s[1], dict) else {}
        e_widget = isinstance(tipo, list) or tipo in ('INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO', 'COLOR', 'COMFY_DYNAMICCOMBO_V3')
        if not e_widget:
            continue
        if k >= len(wv):
            break
        v = wv[k]; k += 1
        if nome not in ins:
            ins[nome] = v
        if tipo == 'COMFY_DYNAMICCOMBO_V3':
            sub = [o for o in opts['options'] if o['key'] == v][0]['inputs'].get('required', {})
            for sk in sub:
                ins[nome + '.' + sk] = wv[k]; k += 1
        if tipo == 'INT' and (opts.get('control_after_generate') or nome in ('seed', 'noise_seed')) and k < len(wv) and wv[k] in ('fixed', 'randomize', 'increment', 'decrement'):
            k += 1
    if t == 'LoadImage':
        ins = {'image': FOTO}
    # DECIMAR=40000: menos faces antes de desdobrar e cozer (a textura e o normal map saem para a malha leve)
    if t == 'DecimateMesh' and os.environ.get('DECIMAR'):
        ins[[k for k in ins if k != 'mesh'][0]] = int(os.environ['DECIMAR'])
    if semente is not None and t == 'KSampler':
        ins['seed'] = semente + nid
    api[str(nid)] = {'class_type': t, 'inputs': ins}

api['gravar'] = {'class_type': 'SaveGLB', 'inputs': {'mesh': ['260', 0], 'filename_prefix': '3d/uma'}}
api['gravar_cru'] = {'class_type': 'SaveGLB', 'inputs': {'mesh': ['241', 0], 'filename_prefix': '3d/uma_cru'}}
cid = str(uuid.uuid4())
req = urllib.request.Request(SRV + '/prompt', json.dumps({'prompt': api, 'client_id': cid}).encode(), {'Content-Type': 'application/json'})
try:
    r = json.loads(urllib.request.urlopen(req).read())
except urllib.error.HTTPError as e:
    print(e.read().decode()[:3000]); sys.exit(1)
pid = r['prompt_id']
print('enviado', pid, flush=True)
t0 = time.time()
while True:
    time.sleep(5)
    h = json.loads(urllib.request.urlopen(SRV + '/history/' + pid).read())
    if pid in h:
        st = h[pid].get('status', {})
        if st.get('status_str') == 'error':
            print(json.dumps(st)[:3000]); sys.exit(1)
        outs = h[pid]['outputs']
        break
print('feito em %.0f s' % (time.time() - t0))
achou = False
for nid, o in outs.items():
    for chave, lista in o.items():
        if not isinstance(lista, list):
            continue
        for item in lista:
            if isinstance(item, dict) and str(item.get('filename', '')).endswith('.glb'):
                src = COMFY + 'output/' + (item.get('subfolder', '') + '/' if item.get('subfolder') else '') + item['filename']
                dst = saida.replace('.glb', '_cru.glb') if 'cru' in item['filename'] else saida
                shutil.copy(src, dst); print('glb', src, '->', dst); achou = True
if not achou:
    print(json.dumps(outs)[:2000])
