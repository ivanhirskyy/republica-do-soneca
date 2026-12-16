# Modelo limpo do Personaije: os óculos escuros. Na malha gerada os óculos são parte da cabeça (e a cor deles foi
# tirada da cara pelo limpo_cozer.py com OCULOS_COR=1); aqui medem-se as lentes da cabeça pintada para o site lhe pôr
# uns óculos a sério (o componente Oculos do LiderV2.tsx, o mesmo formato do lider2-meta.json):
#   - lentes: os pontos azuis da textura, de frente (x, y do three), cada uma um trapézio pelos cantos;
#   - curvatura da frente: z = Z0 - k (x - cx)^2, ajustada aos pontos das lentes;
#   - hastes: do canto de fora, para trás rente ao crânio do humano ajustado (sem as orelhas), e a descer atrás da
#     orelha.
# Tudo no espaço do glTF antes de a cabeça ser endireitada (co_cor do ajuste): o site aplica a matriz "cabeca" dos
# marcos, como faz aos óculos do Soneca.
# uso: python limpo_oculos.py ajuste.npz entrada.npz cabeca.npz::textura.png saida.json
import sys, os, json, numpy as np
from PIL import Image

aj_f, in_f, fonte, saida = sys.argv[1:5]
aj = np.load(aj_f); d = np.load(in_f)
S, base = float(aj['S']), float(aj['base'])
three = lambda p: np.c_[p[:, 0], p[:, 2], -p[:, 1]]

# a cabeça pintada: a cor de cada vértice (média dos cantos dos triângulos)
malha_f, tex_f = fonte.split('::')
h = np.load(malha_f); tex = np.asarray(Image.open(tex_f).convert('RGB')).astype(float); H, W = tex.shape[:2]
uv = h['tuv'].reshape(-1, 2); px = np.clip((uv[:, 0] * W).astype(int), 0, W - 1); py = np.clip(((1 - uv[:, 1]) * H).astype(int), 0, H - 1)
c_canto = tex[py, px]; cv = np.zeros((len(h['co']), 3)); nv = np.zeros(len(h['co']))
np.add.at(cv, h['tri'].ravel(), c_canto); np.add.at(nv, h['tri'].ravel(), 1); cv /= np.maximum(nv, 1)[:, None]
p = three(np.c_[h['co'][:, :2] * S, (h['co'][:, 2] - base) * S])

# lentes: azuis e de frente (a metade da frente da cabeça)
zc = np.median(p[:, 2])
azul = (cv[:, 2] > cv[:, 0] + 25) & (p[:, 2] > zc + 0.04)
L = p[azul]
print('pontos das lentes', len(L))
# as duas lentes iguais, à volta do meio dos olhos: as medidas (de onde a onde vai o azul, por linhas) são as da
# soma dos dois lados (o azul espelhado tem reflexos escuros: cada lado sozinho dava lentes tortas)
mk = json.loads(str(aj['marcos']))
x0 = (mk['joint-l-eye'][0] + mk['joint-r-eye'][0]) / 2
r = np.abs(L[:, 0] - x0)
y0, y1 = np.percentile(L[:, 1], 4), np.percentile(L[:, 1], 96)
dentro_x = np.percentile(r, 3); fora_x = np.percentile(r, 98)
baixo = L[:, 1] < y0 + 0.25 * (y1 - y0)
fora_b = np.percentile(r[baixo], 95); dentro_b = np.percentile(r[baixo], 8)
# as lentes são quase retângulos (como nas fotografias): o azul de baixo é mais estreito por causa das sombras e dos
# reflexos, por isso em baixo só se aproveita metade do estreitamento medido
dentro_x = max(dentro_x, 0.0085)   # a ponte: o azul passa por cima dela nos reflexos
fora_b = (fora_b + fora_x) / 2; dentro_b = dentro_x + min(0.004, max(0, dentro_b - dentro_x))
y0 += 0.003   # o rebordo de baixo assenta nas bochechas (mais abaixo furava-as)
if aj.get('retrato', False):
    # O novo perfil sobe o nariz e alarga as asas. Abrir o canto inferior
    # junto à ponte e centrar a lente na altura do olho antes da rotação.
    M = aj['cabeca_m']
    olho = (three(np.array([mk['joint-l-eye']]))[0] - M[:3, 3]) @ M[:3, :3]
    deslocamento = olho[1] + .003 - (y0 + y1) / 2
    y0 += deslocamento
    y1 += deslocamento
    dentro_b = max(dentro_b, .022)
print('lentes: y %.4f..%.4f, x de %.4f a %.4f (em baixo %.4f a %.4f)' % (y0, y1, dentro_x, fora_x, dentro_b, fora_b))
lentes = {}
for nome, s_ in (('lenteE', -1), ('lenteD', 1)):
    cantos = [[x0 + s_ * fora_x, y1], [x0 + s_ * dentro_x, y1], [x0 + s_ * dentro_b, y0], [x0 + s_ * fora_b, y0]]
    if s_ > 0: cantos = [cantos[1], cantos[0], cantos[3], cantos[2]]   # a mesma ordem do Líder: x a crescer em cima
    lentes[nome] = [[round(float(a), 5) for a in c] for c in cantos]
    print(nome, lentes[nome])
# curvatura: z = Z0 - k (x - cx)^2 (mínimos quadrados em Z0, k, cx via z = a + b x + c x^2)
A = np.c_[np.ones(len(L)), L[:, 0], L[:, 0] ** 2]; a_, b_, c_ = np.linalg.lstsq(A, L[:, 2], rcond=None)[0]
k = -c_; cx = b_ / (2 * k); Z0 = a_ + k * cx ** 2
Z0 += float(os.environ.get('OCULOS_FRENTE', '0.005'))   # a armação à frente das lentes (mais atrás as bochechas furavam-nas)
print('curvatura: Z0 %.4f k %.2f cx %.4f' % (Z0, k, cx))

# hastes: rente ao crânio do humano ajustado (posições de antes de endireitar), por cima da raiz da orelha
co = three(aj['co_cor'] if 'co_cor' in aj.files else aj['co'])
if aj.get('retrato', False):
    # A forma final das orelhas já inclui a rotação que o site aplica aos óculos.
    M = aj['cabeca_m']
    co = (three(aj['co']) - M[:3, 3]) @ M[:3, :3]
    # Inclui os 6,3 mm da espessura do aro e do bisel.
    limite = np.interp(co[:, 1], [y0, y1], [dentro_b, dentro_x])
    aro = (co[:, 1] >= y0 - .005) & (co[:, 1] <= y1 + .005) & (abs(co[:, 0]) >= limite - .005)
    Z0 = max(Z0, (co[aro, 2] + k * (co[aro, 0] - cx) ** 2).max() + .0065)
xn = [str(n) for n in d['xnomes']]; X = d['X']
orelha = X[:, xn.index('g:ears')] > 0.3
pele = (X[:, xn.index('p:corpo')] > 0.5) & ~orelha
orc = co[orelha]
hastes = []
for nome in ('lenteE', 'lenteD'):
    s = -1 if nome == 'lenteE' else 1
    c0 = lentes[nome][0] if nome == 'lenteE' else lentes[nome][1]   # canto de cima, de fora
    y_h = c0[1] - 0.006
    ore = orc[np.sign(orc[:, 0]) == s]
    z_tras = ore[:, 2].min() - 0.004              # para lá da orelha
    zs = np.linspace(Z0 - k * (c0[0] - cx) ** 2 - 0.004, z_tras, 12)
    pts = []
    for z in zs:
        perto = pele & (np.abs(co[:, 1] - y_h) < 0.012) & (np.abs(co[:, 2] - z) < 0.008) & (np.sign(co[:, 0]) == s)
        xs = np.abs(co[perto, 0]).max() if perto.any() else abs(c0[0])
        pts.append([s * max(xs + 0.004, 0), y_h, z])
    pts = np.array(pts)
    pts[0, 0] = c0[0] + s * 0.003
    pts[:, 0] = s * np.maximum.accumulate(np.abs(pts[:, 0]))   # nunca volta para dentro (fica aberta)
    # desce atrás da orelha
    xf = pts[-1, 0]
    queda = [[xf - s * 0.003, y_h - 0.008, z_tras - 0.006], [xf - s * 0.006, y_h - 0.02, z_tras - 0.008], [xf - s * 0.009, y_h - 0.032, z_tras - 0.006]]
    hastes.append([[round(float(v), 5) for v in q] for q in np.r_[pts, queda]])
json.dump({**lentes, 'Z0': round(float(Z0), 5), 'k': round(float(k), 3), 'cx': round(float(cx), 5), 'hastes': hastes},
          open(saida, 'w'), indent=1)
print('gravado', saida)
