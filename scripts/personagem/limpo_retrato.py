"""Acabamento do Personaije em milímetros, para a folha sem óculos de 1024 x 768."""
import numpy as np
from scipy import ndimage, sparse
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(x, centro, raio):
    return np.exp(-((x - centro) / raio) ** 2)


def esculpir(co, tri, base, orelha, marcos, col):
    # As duas metades do MakeHuman correspondem antes do ajuste. Usar essa
    # correspondência evita emparelhar a frente de uma prega com o seu avesso.
    dist, par = cKDTree(base).query(base * [-1, 1, 1])
    if dist.max() > 1e-5:
        raise ValueError('O acabamento requer o molde simétrico do Personaije')
    p = co * 1000
    q = (p + p[par] * [-1, 1, 1]) / 2
    x, y, z = q.T.copy()
    a = abs(x)
    frente = suave(y, -45, -90)

    # Perfil e três quartos. A nuca prolonga o crânio e a largura
    # mantém-se até ao ângulo do maxilar.
    q[:, 1] += 16 * suave(y, -62, 64) * suave(z, 1330, 1430)
    q[:, 0] *= 1 + .08 * gauss(z, 1370, 47) * suave(a, 14, 58) * suave(y, 60, -30)
    q[:, 1] -= 6 * gauss(a, 48, 23) * gauss(z, 1400, 54) * suave(y, -32, -78)
    q[:, 0] *= 1 + .07 * gauss(z, 1520, 36) * suave(a, 18, 60)
    q[:, 2] += 4 * gauss(a, 38, 22) * suave(z, 1520, 1575)
    q[:, 1] -= 5 * gauss(y, -60, 33) * suave(z, 1532, 1570)
    # A crista pende para um lado no grande plano da frente.
    q[:, 2] += suave(z, 1545, 1575) * gauss(y, -53, 26) * (3 * np.sin(.34 * x) + 1.5)
    # Transição do queixo para o pescoço.
    q[:, 1] += 3 * gauss(z, 1330, 16) * gauss(a, 0, 26) * suave(y, -45, -78)
    # Ponta mais arredondada, asas e base do nariz mais largas.
    nariz = gauss(z, 1422, 15) * gauss(a, 0, 23) * frente
    q[:, 0] += .28 * x * nariz
    q[:, 1] -= nariz * (2 + 3 * gauss(a, 12, 6))
    q[:, 2] += 3.5 * nariz
    q[:, 1] -= 3 * gauss(z, 1473, 10) * gauss(a, 24, 27) * frente
    q[:, 1] -= 4 * gauss(z, 1363, 21) * gauss(a, 0, 30) * frente
    # Fechar os lábios em repouso.
    q[:, 2] += 2.05 * gauss(z, 1387, 6) * gauss(a, 0, 36) * suave(y, -96, -104) * suave(z, 1391.5, 1388.8)
    q[:, 1] -= 2.5 * gauss(z, 1384, 6) * gauss(a, 0, 22) * frente

    # Concha, hélice e lóbulo. Inclinar a orelha para trás e estreitar
    # a metade inferior. A curva do bordo continua pela pele da têmpora.
    d = cKDTree(np.c_[a[orelha], y[orelha], z[orelha]]).query(np.c_[a, y, z])[0]
    w = suave(d, 27, 0)
    q[:, 1] += w * (6 + .065 * (z - 1442) - .245 * (y + 10))
    q[:, 2] += w * (-5 - .055 * (z - 1442))
    q[:, 0] += np.sign(x) * w * (1.4 - .2 * (a - 77) - 2.8 * suave(z, 1456, 1418))
    # Distinguir os anéis de inserção por vizinhança na malha, mesmo onde
    # há duas camadas quase sobrepostas. Alisar mais a raiz do que a hélice.
    i, j = tri.ravel(), np.roll(tri, 1, axis=1).ravel()
    adj = sparse.csr_matrix((np.ones(len(i)), (i, j)), shape=(len(p), len(p)))
    adj = (adj + adj.T).sign()
    adj = sparse.diags(1 / np.maximum(adj.sum(1).A1, 1)) @ adj
    raiz = orelha & (adj @ (~orelha).astype(float) > 0)
    faixa = raiz | ((adj @ raiz.astype(float)) > 0)
    peso = np.where(faixa, .48, np.where(orelha, .045, .18 * w))
    for _ in range(6):
        q += peso[:, None] * (adj @ q - q)

    # Tirar a quina na transição do maxilar para o pescoço.
    papada = .5 * gauss(z, 1326, 21) * suave(a, 56, 20) * suave(y, -38, -75)
    for _ in range(5):
        q += papada[:, None] * (adj @ q - q)
    # Curva do lóbulo e da borda de cima, vistas de frente e de perfil.
    q[:, 0] += np.sign(x) * w * (.55 * gauss(z, 1418, 8) - 1.65 * gauss(z, 1410, 5)
                                 - 1.5 * gauss(z, 1472, 4))

    q[:, 1] += w * gauss(z, 1414, 9) * (1.3 + .24 * (y + 14))
    q[:, 2] += w * gauss(z, 1417, 9) * (1.5 * gauss(y, -26, 6) - 1.6 * gauss(y, -11, 6))

    # Dobrar a arcada das pálpebras e subir o canto externo inferior.
    # O mesmo centro serve para a textura, os globos e os ossos do piscar.
    canto = gauss(a, 45, 8) * gauss(z, 1456, 10) * suave(y, -65, -83)
    q[:, 1] -= 3.8 * canto
    q[:, 2] += 0.55 * canto
    for lado in 'LR':
        sup, inf = col('x:lid_up.' + lado), col('x:lid_lo.' + lado)
        q[:, 2] += .9 * sup * gauss(a, 30, 8) + inf * (1.45 - 1.65 * gauss(a, 31, 8)) * suave(a, 45, 41)
        olho = col('p:olho.' + lado) > .5
        sinal = 1 if lado == 'L' else -1
        centro = np.array([31 * sinal, -78., 1458.25])
        q[olho] = q[olho] - q[olho].mean(0) + centro
        for nome, delta in [('eye', [0, 0, 0]), ('eye-target', [0, -42, 0]),
                            ('upperlid', [0, -35, 10]), ('lowerlid', [0, -35, -13])]:
            marcos[f'joint-{lado.lower()}-{nome}'] = ((centro + delta) / 1000).tolist()

    # Recuo da testa medido de perfil, com a arcada fixa. Atenuar para
    # as têmporas e continuar a curva pela raiz do cabelo sem criar um degrau.
    y0, z0 = q[:, 1].copy(), q[:, 2].copy()
    testa = suave(y0, -16, -95)
    recuo = np.interp(z0, [1488, 1500, 1510, 1523, 1538, 1553, 1568, 1585],
                          [0, 5, 7.8, 12, 17.5, 17, 18, 12])
    q[:, 1] += testa * recuo
    q[:, 2] -= testa * suave(z0, 1490, 1545) * (6 + 8 * suave(z0, 1545, 1575))

    # Atenuar antes de chegar aos ombros.
    peso = suave(p[:, 2], 1308, 1360) * suave(abs(p[:, 0]), 112, 90)
    detalhe = p + peso[:, None] * (q - p)
    forma = perfil(detalhe, marcos, adj)
    return frente_nivel(forma, col, adj) / 1000, marcos, detalhe / 1000


def perfil(p, marcos, adj):
    # Coordenadas em mm. Origem do perfil direito da folha no ponto
    # (940, 84), à altura dos olhos. Escala de 0,55 píxeis por mm.
    x, y, z = p.T
    a = abs(x)
    q = p.copy()
    face = suave(y, -31, -95)

    def curva(altura, delta):
        return PchipInterpolator(altura, delta)(np.clip(z, altura[0], altura[-1]))

    # Lábios, queixo, ponta e cana do nariz, até à arcada. Os dentes
    # e o interior da boca acompanham o campo de deslocamento da pele.
    altura = [1300, 1320, 1337, 1346, 1356, 1365, 1375, 1385, 1392, 1399, 1410, 1416,
              1426, 1435, 1446, 1458, 1466, 1475, 1483, 1500, 1522, 1534, 1545]
    avanco = [0, -2, 9, 15, 17.8, 17, 16, 15, 15, 14.5, 10.5, 7.2, 7.7, 8, 8, 6, 4, 1, 0, -2, -3, -1, 0]
    subida = [0, 0, 3, 5, 6, 8, 9, 10, 10, 10, 11, 11, 10, 9, 6, 1, 0, 0, 0, 0, 0, 0, 0]
    q[:, 1] -= face * curva(altura, avanco)
    q[:, 2] += face * curva(altura, subida)
    # O canto da boca desce e recua em relação ao centro. O lábio de baixo
    # sobressai um pouco mais. Mais volume nas asas do nariz.
    canto = suave(a, 2, 30) * gauss(z, 1391, 21) * face
    q[:, 2] -= 2.1 * canto
    q[:, 1] += 5 * canto
    q[:, 0] *= 1 + .085 * gauss(z, 1390, 13) * gauss(a, 21, 14) * face
    q[:, 1] -= 4.1 * gauss(a, 15, 6) * gauss(z, 1418, 9) * face
    q[:, 2] -= 3 * gauss(a, 14, 6) * gauss(z, 1417, 7) * face

    # Curva do queixo e a dobra por baixo do lábio.
    q[:, 1] += 1.65 * gauss(z, 1398, 3.2) * gauss(a, 0, 15) * face
    q[:, 1] -= 3 * gauss(z, 1360, 17) * gauss(a, 0, 23) * face
    q[:, 2] -= 3.5 * gauss(z, 1341, 15) * gauss(a, 0, 36) * face
    q[:, 1] += 4.5 * gauss(a, 44, 17) * gauss(z, 1394, 33) * face
    q[:, 1] -= 2.1 * gauss(z, 1413, 5) * gauss(a, 16, 7) * face
    q[:, 1] += 0.6 * gauss(z, 1428, 6) * gauss(a, 0, 9) * face
    q[:, 1] -= 0.65 * gauss(z, 1421, 4) * gauss(a, 2, 8) * face
    q[:, 1] += 1.1 * gauss(z, 1390, 3) * face
    q[:, 1] -= 4.7 * gauss(z, 1441, 10) * gauss(a, 23, 12) * face
    q[:, 1] -= 2.4 * gauss(z, 1415, 6) * gauss(a, 17, 7) * face
    q[:, 0] *= 1 - .12 * gauss(z, 1427, 11) * gauss(a, 0, 15) * face
    # Transição até à nuca e às orelhas.
    q[:, 1] -= suave(y, 15, 63) * gauss(z, 1374, 48) * 12
    nuca = suave(y, 36, 64) * suave(z, 1350, 1400) * suave(z, 1550, 1510)
    for _ in range(3):
        q[:, 1] += .4 * nuca * (adj @ q[:, 1] - q[:, 1])
    orelha = suave(abs(y - 2), 49, 18) * suave(abs(z - 1434), 62, 33) * suave(a, 45, 70)
    q[:, 2] -= (9 + .09 * (1434 - z)) * orelha
    q[:, 1] -= 6 * orelha
    q[:, 0] -= np.sign(x) * 1.8 * orelha * suave(a, 77, 89)
    # A coroa é mais baixa e a linha da frente do cabelo sai da testa.
    q[:, 2] -= suave(z, 1522, 1575) * (12 + 6 * suave(y, -14, 30))
    q[:, 1] -= 7 * gauss(y, -61, 20) * gauss(z, 1554, 14)
    q[:, 2] += suave(z, 1536, 1556) * (2.1 * np.sin(.55 * x - .47 * y) + 1.8 * np.cos(.57 * y))
    q[:, 2] -= 3 * gauss(y, -31, 16) * suave(z, 1545, 1575)
    q[:, 1] += 1.5 * gauss(z, 1540, 8) * gauss(y, -71, 20)
    # Aberturas dos olhos, globos e eixos de rotação no mesmo referencial.
    for lado in 'lr':
        centro = np.array(marcos[f'joint-{lado}-eye']) * 1000
        dist = np.linalg.norm(p - centro, axis=1)
        olho = suave(dist, 38, 17) * suave(a, 6, 18)
        delta = np.array([0., -8., 0.])
        q += olho[:, None] * (p + delta - q)
        for nome in ('eye', 'eye-target', 'upperlid', 'lowerlid'):
            chave = f'joint-{lado}-{nome}'
            marcos[chave] = (np.array(marcos[chave]) + delta / 1000).tolist()
    # Recuar o canto externo para a íris se ver também de perfil.
    q[:, 1] += 4 * gauss(a, 46, 8) * gauss(z, 1457, 9) * face
    q[:, 1] += 1.8 * gauss(a, 29, 14) * gauss(z, 1470, 6) * face
    q[:, 1] -= 3.5 * gauss(a, 30, 14) * gauss(z, 1445, 5) * face
    q[:, 1] += 1.7 * gauss(a, 30, 11) * gauss(z, 1451, 3.5) * face
    # Transições da órbita e do queixo, preservando as margens dos olhos e da boca.
    bochecha = suave(a, 16, 29) * suave(a, 72, 53) * suave(z, 1399, 1425) * suave(z, 1452, 1441)
    queixo = suave(z, 1318, 1345) * suave(z, 1380, 1370)
    orbita = gauss(z, 1446, 5) * gauss(a, 28, 16) + gauss(z, 1469, 6) * gauss(a, 12, 16)
    peso = (.42 * bochecha + .36 * queixo + .42 * orbita) * face
    for _ in range(4):
        q += peso[:, None] * (adj @ q - q)
    return p + suave(z, 1308, 1330)[:, None] * (q - p)


def frente_nivel(p, col, adj):
    """Proporções da vista frontal da segunda fila, à altura dos olhos."""
    x, y, z = p.T
    a = abs(x)
    q = p.copy()
    face = suave(y, -45, -101)
    # Arredondar as têmporas, abrir espaço para a hélice e afinar a
    # transição do maxilar para o pescoço sem estreitar as maçãs do rosto.
    largura = np.interp(z, [1310, 1350, 1370, 1398, 1420, 1455, 1478, 1500, 1520, 1545, 1570],
                           [0, -2, -1, 1, .6, -4, -2.5, -3, -5.5, -5, -2])
    orelha = suave(abs(y), 39, 20) * suave(abs(z - 1426), 45, 28) * suave(a, 60, 74)
    q[:, 0] += np.sign(x) * (largura * suave(a, 42, 74) * (1 - orelha)
                            + orelha * (.35 * gauss(z, 1449, 8) - 3 * suave(z, 1419, 1396)))
    q[:, 2] += 2.4 * orelha
    q[:, 1] += 2.8 * orelha * suave(z, 1412, 1396)
    q[:, 1] -= 2 * gauss(a, 54, 17) * gauss(z, 1396, 32) * face
    q[:, 1] += 3 * gauss(a, 36, 16) * gauss(z, 1399, 23) * face
    # A curva de baixo do queixo é larga e há uma segunda dobra mais atrás.
    q[:, 2] -= 4 * gauss(z, 1346, 19) * gauss(a, 19, 26) * face
    q[:, 1] -= 5 * gauss(z, 1326, 13) * gauss(a, 22, 23) * suave(y, -45, -78)
    q[:, 1] += 4 * gauss(z, 1363, 32) * suave(y, 30, 59) * suave(a, 100, 72)
    q[:, 1] += 3 * gauss(z, 1470, 43) * suave(y, 34, 65)
    q[:, 1] += 2.8 * gauss(z, 1347, 8) * gauss(a, 0, 36) * face
    q[:, 1] += 1.6 * gauss(z, 1358, 12) * gauss(a, 0, 31) * face
    q[:, 1] += 1.1 * gauss(z, 1383, 5) * gauss(a, 0, 23) * face
    # Espaço entre os olhos e a boca. Baixar mais a ponta do nariz do
    # que as asas e abrir ligeiramente as narinas.
    q[:, 2] -= face * gauss(z, 1408, 43) * (2.8 + .6 * gauss(a, 0, 25))
    nariz = face * gauss(z, 1433, 14)
    q[:, 2] += nariz * (2.4 * gauss(a, 0, 8) - 1.8 * gauss(a, 16, 5))
    q[:, 0] *= 1 + .095 * nariz * gauss(a, 14, 9)
    q[:, 1] += nariz * (1.45 * gauss(a, 10, 4) + 5.2 * gauss(a, 17, 7))
    q[:, 1] -= 1.7 * gauss(a, 0, 8) * gauss(z, 1439, 7) * face
    q[:, 1] -= 2.3 * gauss(a, 0, 8) * gauss(z, 1455, 6) * face
    q[:, 1] += 1.1 * gauss(a, 0, 18) * gauss(z, 1418, 5) * face
    q[:, 1] -= 2.1 * gauss(a, 0, 18) * gauss(z, 1413, 5) * face
    q[:, 1] -= 2.3 * gauss(a, 0, 20) * gauss(z, 1400, 4) * face
    q[:, 1] += 2.6 * gauss(a, 10, 6) * gauss(z, 1446, 9) * face
    q[:, 1] -= 2.4 * gauss(a, 24, 10) * gauss(z, 1429, 14) * face
    # Arredondar a ligação do filtro ao lábio. Alisar apenas a
    # profundidade, sem rebater o bordo do lábio sobre a pele de dentro.
    filtro = suave(a, 23, 8) * suave(z, 1400, 1406) * suave(z, 1429, 1420) * suave(y, -109, -120)
    for _ in range(3):
        q[:, 1] += .5 * filtro * (adj @ q[:, 1] - q[:, 1])
    # Reforçar o arco das pálpebras e descer o canto de fora. Mover
    # ambas as margens em conjunto, deixando as esferas e os pivôs fixos.
    globos = (col('p:olho.L') + col('p:olho.R')) > .5
    olhos = face * gauss(z, 1457, 11) * ~globos
    q[:, 2] += olhos * (.8 * gauss(a, 30, 9) + .35 * gauss(a, 44, 5))
    centro = suave(a, 45, 35) * suave(a, 17, 26)
    q[:, 2] -= .65 * centro * (col('x:lid_up.L') + col('x:lid_up.R'))
    q[:, 2] += centro * (.5 - .38 * gauss(a, 31, 5)) * (col('x:lid_lo.L') + col('x:lid_lo.R'))
    q[:, 1] -= 2.5 * gauss(a, 34, 17) * gauss(z, 1476, 8) * face
    q[:, 1] += 2 * gauss(a, 29, 17) * gauss(z, 1467, 4) * face * ~globos
    # Volume mais concentrado na mecha da frente, com a ponta de lado.
    topo = suave(z, 1534, 1560)
    q[:, 2] += topo * (5.4 * gauss(x, -7, 17) * gauss(y, -45, 27) - 4 * suave(a, 25, 52))
    q[:, 1] -= 4.2 * gauss(y, -70, 13) * gauss(z, 1540, 8)
    q[:, 1] += 1.1 * gauss(y, -75, 14) * gauss(z, 1528, 7)
    q[:, 1] -= 1.6 * gauss(y, -87, 14) * gauss(z, 1513, 7)
    q[:, 2] -= 4 * gauss(y, -70, 15) * gauss(z, 1542, 10)
    q[:, 0] -= 3.8 * topo * gauss(y, -45, 36)
    q[:, 2] += 3 * topo * gauss(y, 12, 23)
    q[globos] = p[globos]
    return p + suave(z, 1308, 1330)[:, None] * (q - p)


def pintar(cor, pts, orelha, folha, final):
    """Projetar os grandes planos da última fila só na zona que lhes pertence."""
    img = np.asarray(folha, float)
    if img.shape != (768, 1024, 3):
        raise ValueError('Esperava a folha do Personaije (1024 x 768)')

    def misturar(m, u, v, w):
        rgb = np.stack([ndimage.map_coordinates(c, [v, u], order=1) for c in img.transpose(2, 0, 1)], 1)
        cor[m] += w[:, None] * (rgb * [1.035, 1.015, 1.] - cor[m])

    x, y, z = (pts * 1000).T
    # O topo não se vê nas vistas horizontais. Usar a vista de cima
    # para que a cor do fundo não entre no cabelo.
    m = z > 1545
    u = 518 + .54 * x[m]
    v = 495 - .47 * (y[m] + 20)
    misturar(m, u, v, suave(z[m], 1545, 1572) * suave(abs(x[m]), 55, 37))

    # Perfil: cobrir também a orla onde a projeção antiga pintava um segundo lóbulo.
    m = (abs(x) > 61) & (y > -32) & (y < 34) & (z > 1398) & (z < 1474)
    h = z[m] - 1436
    u = 572 + 1.64 * (y[m] - 3) + .05 * h
    v = 680 - 1.95 * h
    # A mistura de vistas deixou vestígios do lóbulo à frente da raiz.
    # Recuperar a pele a partir da têmpora na mesma vista de perfil.
    pele = suave(y[m], -32, -19) * suave(y[m], 6, -8) * suave(abs(h), 38, 22)
    misturar(m, 67 + .22 * (y[m] + 20), 99 - .48 * h, pele)
    w = np.maximum(orelha[m], suave(u, 539, 552) * suave(u, 610, 601)
                   * suave(v, 620, 632) * suave(v, 741, 728))
    u = np.where(x[m] > 0, np.clip(u, 539, 614), np.clip(1241 - u, 620, 704))
    misturar(m, u, np.clip(v, 618, 736), w)
    cor[m] *= (1 + .095 * w)[:, None]

    # Cada pálpebra recebe a pele entre a margem e a sobrancelha ou olheira.
    # Nunca projetar a íris da fotografia, mesmo com as pálpebras fechadas.
    m = (abs(x) < 55) & (abs(x) > 7) & (y < -75) & (abs(z - 1457) < 25)
    a = abs(x[m])
    r = a - 31
    u = 55 + r * 2.62
    cima = np.interp(a, [16, 20, 23, 27, 31, 35, 39, 42, 46], [1456, 1457.5, 1458.4, 1459.8, 1460.6, 1460.3, 1459.4, 1458.4, 1456])
    baixo = np.interp(a, [16, 20, 23, 27, 31, 36, 40, 43, 46], [1454.8, 1454.5, 1454.4, 1453.7, 1453.3, 1454, 1454.6, 1455, 1456])
    sup = np.interp(u, [16, 28, 40, 54, 68, 80, 95], [694, 691, 685, 682, 684, 689, 695])
    inf = np.interp(u, [16, 28, 40, 54, 68, 80, 95], [696, 697, 700, 702, 700, 695, 695])
    v = np.where(z[m] > (cima + baixo) / 2, sup - 2.6 * np.maximum(z[m] - cima, 0),
                 inf + 2.4 * np.maximum(baixo - z[m], 0))
    w = suave(abs(r), 21, 14) * suave(abs(z[m] - 1457), 18, 9) * suave(y[m], -75, -88)
    u = np.where(x[m] > 0, np.clip(u, 6, 115), np.clip(234 - u, 122, 227))
    misturar(m, u, np.clip(v, 620, 736), w * .9)
    # Prega curta por cima do bordo móvel, sem duplicar a íris.
    prega = cima + 3.6 + 1.5 * gauss(r, 0, 9)
    cor[m] *= (1 - .34 * w * gauss(z[m], prega, .95))[:, None]

    # Nariz e boca. A projeção só contribui perto do centro, para não
    # atravessar as asas do nariz nem os cantos dos lábios de perfil.
    m = (abs(x) < 23) & (y < -100) & (abs(z - 1429) < 23)
    u = 280 + 2.05 * x[m]
    v = 696 - 2.22 * (z[m] - 1425)
    w = suave(abs(x[m]), 20, 12) * suave(y[m], -103, -116) * suave(abs(z[m] - 1429), 20, 10)
    misturar(m, np.clip(u, 234, 322), np.clip(v, 619, 736), .52 * w)
    m = (abs(x) < 33) & (y < -95) & (abs(z - 1391) < 25)
    u = 462 + 2.28 * x[m]
    v = 671 - 2.58 * (z[m] - 1391)
    w = suave(abs(x[m]), 30, 20) * suave(y[m], -98, -108) * suave(abs(z[m] - 1391), 22, 10)
    misturar(m, np.clip(u, 393, 533), np.clip(v, 619, 736), .9 * w)
    acabamento(cor, final, orelha, img)


def acabamento(cor, pts, orelha, img):
    """Cor do perfil, da linha do cabelo e do corte lateral na forma final."""
    def ler(u, v):
        return np.stack([ndimage.map_coordinates(c, [v, u], order=1) for c in img.transpose(2, 0, 1)], 1)
    def misturar(m, alvo, peso):
        cor[m] += peso[:, None] * (alvo - cor[m])

    x, y, z = (pts * 1000).T
    a = abs(x)
    # O perfil acrescenta o degradê da têmpora e a barba. Excluir o fundo
    # cinzento, a orelha, o interior da boca e a abertura dos olhos.
    m = (z > 1320) & (z < 1545) & (a > 15)
    u, v = 940 - .55 * y[m], 84 - .55 * (z[m] - 1457)
    ref = ler(u, v)
    pele = suave(ref[:, 0] - ref[:, 2], 12, 39)
    olho = suave(a[m], 64, 46) * suave(abs(z[m] - 1463), 27, 16)
    peso = suave(a[m], 24, 58) * suave(z[m], 1332, 1380) * suave(z[m], 1545, 1510)
    peso *= (1 - suave(orelha[m], 0, .4)) * (1 - olho) * pele
    peso *= suave(np.hypot((u - 941) / 14, (v - 100) / 20), 1, 1.25)
    peso *= suave(y[m], 50, 24) * suave(y[m], -113, -95)
    misturar(m, ref * [1.09, 1.105, 1.11], .78 * peso)

    # A linha do cabelo segue o recorte em V da última fila.
    m = (z > 1503) & (y < -28)
    u = 760 + .91 * x[m]
    v = 691 - 1.42 * (z[m] - 1534) + .36 * (y[m] + 74)
    ref = ler(np.clip(u, 710, 811), np.clip(v, 637, 734))
    peso = suave(abs(x[m]), 55, 37) * suave(z[m], 1503, 1525) * suave(y[m], -28, -52)
    peso *= suave(ref.mean(1), 165, 122) + suave(ref[:, 0] - ref[:, 2], 20, 42) * suave(ref.mean(1), 122, 165)
    misturar(m, ref, peso * .88)

    # Corte rapado junto às têmporas e madeixas no alto da cabeça.
    m = (z > 1480) & (y < 59)
    u = 967 - .83 * (y[m] + 7) + .16 * (z[m] - 1530)
    v = 665 - 1.16 * (z[m] - 1535)
    ref = ler(np.clip(u, 920, 1018), np.clip(v, 639, 735))
    peso = suave(y[m], -58, -35) * suave(y[m], 59, 36) * suave(z[m], 1480, 1533)
    peso *= suave(a[m], 24, 55) * suave(ref[:, 2] - ref[:, 0], 4, -5)
    peso *= suave(u, 920, 928) * suave(u, 1019, 1013) * suave(ref.mean(1), 155, 110)
    misturar(m, ref, peso * .88)
    m = z > 1540
    ref = ler(868 + .72 * x[m], 677 - .58 * (y[m] + 5))
    peso = suave(z[m], 1540, 1559) * suave(y[m], -74, -45)
    misturar(m, ref, peso * suave(ref.mean(1), 150, 103))
    # A faixa lateral do corte segue a curva do crânio. Os fios no
    # topo e na têmpora têm a mesma direção quando a cabeça roda.
    m = (z > 1490) & (y > -61) & (y < 62) & (a > 23)
    u = 969 - .73 * y[m]
    v = 675 - 1.24 * (z[m] - 1528) + .18 * y[m]
    ref = ler(u, np.clip(v, 640, 735))
    peso = suave(a[m], 23, 49) * suave(z[m], 1490, 1517) * suave(y[m], -61, -32)
    peso *= suave(y[m], 62, 42) * suave(z[m], 1552, 1533)
    misturar(m, ref * 1.12, peso * .54)

    # A sombra da fotografia acumula-se com a da iluminação do modelo.
    m = (z > 1320) & (z < 1540) & (y < -56)
    frente = suave(y[m], -56, -109) * suave(z[m], 1320, 1360) * suave(z[m], 1540, 1490)
    sulco = gauss(a[m], 17, 15) * gauss(z[m], 1439, 24)
    olhos = gauss(z[m], 1458, 14) * gauss(a[m], 28, 19)
    cor[m] *= (1 + frente * (.08 + .055 * sulco + .23 * olhos))[:, None]

    # A vista frontal maior da segunda fila tem escala de 0,71 px/mm.
    # Dar-lhe prioridade no bigode, maçãs do rosto, queixo e testa. As
    # pálpebras e os lábios ficam com os respetivos grandes planos.
    m = (z > 1320) & (z < 1540) & (y < -55)
    h, r = z[m], a[m]
    u = 516 + .71 * x[m]
    v = 300.5 - .71 * (h - 1457)
    retrato = ler(u, v)
    frente = suave(y[m], -55, -99) * suave(r, 75, 58) * suave(h, 1320, 1345) * suave(h, 1540, 1522)
    olhos = suave(r, 5, 15) * suave(r, 61, 51) * suave(abs(h - 1457), 15, 8)
    boca = suave(r, 37, 26) * suave(abs(h - 1396), 13, 6)
    nariz = suave(r, 24, 16) * suave(abs(h - 1425), 14, 6)
    peso = frente * (1 - olhos) * (1 - boca) * (1 - nariz)
    misturar(m, retrato * [1.08, 1.11, 1.12], .84 * peso)

    # O recorte inferior das narinas aparece melhor no grande plano frontal.
    # As asas ficam de fora, para a sombra não sair pelo lado do nariz.
    m = (a < 20) & (y < -109) & (abs(z - 1427) < 14)
    u = 279 + 2.47 * x[m]
    v = 716 - 2.5 * (z[m] - 1428.8)
    nariz = ler(np.clip(u, 234, 322), np.clip(v, 650, 735))
    peso = suave(a[m], 18, 12) * suave(z[m], 1419, 1426) * suave(z[m], 1441, 1433)
    misturar(m, nariz * [1.07, 1.06, 1.04], peso * .89)

    # A sobrancelha vem do mesmo lado que a pálpebra, com o arco e
    # a inclinação da fotografia frontal, sem arrastar o canto do olho.
    m = (z > 1460) & (z < 1498) & (a < 64) & (a > 4) & (y < -65)
    h, r = z[m], a[m]
    u = 6 + 2.28 * (r - 11)
    v = 645 - 2.37 * (h - 1475) - .12 * (r - 31)
    u = np.where(x[m] > 0, np.clip(u, 5, 115), np.clip(234 - u, 121, 228))
    sobrancelha = ler(u, np.clip(v, 619, 674))
    peso = suave(r, 6, 15) * suave(r, 60, 49) * suave(h, 1460, 1468) * suave(h, 1493, 1484)
    misturar(m, sobrancelha * [1.09, 1.09, 1.07], .74 * peso)

    # Atenuar a sombra da fotografia na dobra do nariz e sob a arcada.
    m = (z > 1400) & (z < 1490) & (y < -69)
    sulco = gauss(a[m], 19, 9) * gauss(z[m], 1422, 14)
    orbita = gauss(a[m], 30, 13) * gauss(z[m], 1449, 8)
    cor[m] *= (1 + suave(y[m], -69, -93) * (.13 * sulco + .18 * orbita))[:, None]

    # A barba e o corte curto perdem definição quando se misturam as vistas.
    # Repor só a variação local da pele, sem repetir as sombras da fotografia.
    m = (z > 1320) & (z < 1540) & (y < 58)
    v = 84 - .55 * (z[m] - 1457)
    lateral = suave(a[m], 36, 64) * suave(y[m], 58, 31)
    barba = suave(y[m], -76, -111) * suave(z[m], 1395, 1376)
    peso = np.maximum(lateral, barba) * suave(z[m], 1320, 1360) * suave(z[m], 1540, 1516)
    peso *= 1 - suave(orelha[m], 0, .35)
    # Amostra de barba do grande plano do lábio, repetida em espelho.
    textura = img[621:647, 394:433].mean(2)
    textura -= ndimage.gaussian_filter(textura, 1.35)
    angulo = np.arctan2(x[m], -y[m])
    detalhe = ndimage.map_coordinates(textura, [3.4 * v + 24 * angulo, 155 * angulo - .7 * v],
                                      order=1, mode='reflect')
    cor[m] += (.46 * peso * detalhe)[:, None]

    # A câmara vê o fundo da boca quando o maxilar roda durante a fala.
    # Estes pontos interiores não recebem luz das vistas da pele.
    m = (z > 1340) & (z < 1425) & (a < 44) & (y > -91) & (y < 15)
    fundo = suave(a[m], 44, 34) * suave(z[m], 1340, 1360) * suave(z[m], 1425, 1415)
    fundo *= suave(y[m], -91, -56) * suave(y[m], 15, 5)
    cor[m] += fundo[:, None] * ([34, 13, 14] - cor[m])


def ajustar_bracos(co, juntas, nomes, pesos, unhas):
    """Modelar em repouso e guardar as coordenadas da dobra para a textura e o rig."""
    regiao = np.zeros(len(co))
    distancia = np.zeros(len(co))
    dobra = np.zeros((len(co), 2))
    pontos = co.copy()
    for lado in ('Left', 'Right'):
        ids = [i for i, n in enumerate(nomes) if n in (lado + 'Arm', lado + 'ForeArm') or n.startswith(lado + 'Hand')]
        w = pesos[:, ids].sum(1)
        ombro, centro, pulso = [juntas[nomes.index(lado + n)] for n in ('Arm', 'ForeArm', 'Hand')]
        sinal = 1 if lado == 'Left' else -1
        eixo = pulso - ombro
        eixo /= np.linalg.norm(eixo)
        frente = np.array([-.34 * sinal, -.94, 0.])
        frente -= eixo * (eixo @ frente)
        frente /= np.linalg.norm(frente)
        fora = np.cross(frente, eixo) * sinal
        # Medir cada secção em mm a partir do osso local. O cotovelo do
        # molde já está ligeiramente dobrado na pose de descanso.
        p = (co - centro) * 1000
        d = p @ eixo
        a, b = centro - ombro, pulso - centro
        raio = p - np.minimum(d, 0)[:, None] * (a / (eixo @ a)) - np.maximum(d, 0)[:, None] * (b / (eixo @ b))
        x, y = raio @ fora, raio @ frente
        def g(c, r):
            return gauss(d, c, r)

        # Afinar o tríceps junto à inserção e manter a espessura do
        # antebraço mais perto do pulso. Deixar os dois extremos intactos.
        m = np.clip((w - .5) * 2, 0, 1) * np.clip((200 - abs(d)) / 45, 0, 1)
        dy = (15 * g(-34, 65) + 12 * g(36, 47) + 6 * g(101, 39)) * np.clip(-y / 55, 0, 1)
        dy += (8 * g(-72, 40) - 2 * g(3, 28) + 5 * g(65, 45)) * np.clip(y / 40, 0, 1)
        dx = -x * (.09 * g(2, 46) + .052 * g(-57, 51) - .035 * g(71, 32))
        lado_dobra = np.clip((x + 10) / 46, 0, 1) * np.clip((y + 20) / 46, 0, 1)
        dx += lado_dobra * (5 * g(-72, 37) + 4 * g(59, 34) - 10 * g(-7, 21))
        dy += lado_dobra * (4 * g(-71, 41) + 4 * g(57, 42))
        if lado == 'Right':  # o eixo do braço direito ficou descentrado no ajuste à folha
            dx -= 7 * g(23, 110)
        # Acertar a proporção nas vistas frontal e lateral da folha de corpo.
        # As secções vão do ombro ao pulso, com o cotovelo em zero. Medir a
        # partir do centro da carne, que se desvia do osso no antebraço.
        cortes = [-295, -240, -180, -135, -105, -70, -35, 0, 40, 80, 120, 165, 200, 225]
        largura = [0, -.02, -.04, -.05, -.03, .04, .16, .225, .21, .22, .215, .18, .09, 0]
        espessura = [0, -.06, -.135, -.125, -.075, .005, .12, .17, .18, .19, .21, .19, .105, 0]
        secao = np.clip(d, cortes[0], cortes[-1])
        cx = (13 if lado == 'Right' else 5) * g(96, 90)
        cy = -8 * g(115, 72)
        rx, ry = x + dx * m - cx, y + dy * m - cy
        # Dar volume sobretudo por fora, para a dobra continuar a fechar.
        prega = suave(ry, -5, 35) * g(18, 83)
        lateral = rx * PchipInterpolator(cortes, largura)(secao)
        fundo = ry * PchipInterpolator(cortes, espessura)(secao) * (1 - .92 * prega)
        lateral -= (7 if lado == 'Right' else 4) * g(90, 74) * suave(d, 215, 155)
        fundo -= 3 * g(79, 45) * suave(d, 215, 155)
        peso = suave(w, .22, .93) * suave(d, cortes[0], cortes[1]) * (d < cortes[-1])
        dx = m * dx + peso * lateral
        dy = m * dy + peso * fundo
        pontos += (dy[:, None] * frente + dx[:, None] * fora) * .001
        lado_ativo = co[:, 0] * sinal >= 0
        dobra[lado_ativo, 0] = d[lado_ativo]
        dobra[lado_ativo, 1] = ((pontos[lado_ativo] - centro) @ frente) * 1000
        distancia += w * ((co - centro) @ b) / (b @ b)
        regiao += w
    return pontos, np.column_stack((regiao, distancia / np.maximum(regiao, 1e-8), unhas, dobra))


def pintar_bracos(cor, pts, dados):
    """Estender a pele do antebraço às mãos sem transportar sombras da pose original."""
    m = (dados[:, 0] > .25) & (dados[:, 1] > -.85)
    area, t, unha, d, frente = dados[m].T
    rgb = cor[m]
    # Amostrar entre o cotovelo e o pulso, fora da transição da mão.
    amostra = rgb[(t > .22) & (t < .72) & (area > .95)]
    tom = np.percentile(amostra, 70, axis=0)
    # As sombras fortes da fotografia moviam-se com a pele ao dobrar o
    # cotovelo. Preservar a variação local e deixar a luz da cena dar volume.
    mistura = suave(area, .25, .93) * suave(t, -.85, -.32)
    original = np.clip(rgb - tom, -34, 34)
    pele = tom + original * (.29 * suave(t, 1.01, .61))[:, None]
    # Amostrar no espaço da pele em repouso. As duas margens de cada
    # costura UV recebem o mesmo grão e não há uma faixa lisa no pulso.
    p = pts[m].T * 1000
    rng = np.random.default_rng(42)
    ruido = rng.standard_normal((48, 48, 48))
    def grao(escala):
        return ndimage.map_coordinates(ruido, p / escala, order=1, mode='grid-wrap')
    detalhe = 4 * grao(11) + 5 * grao(2.4) + 8 * grao(.95)
    pele += detalhe[:, None] * [1, .84, .76]
    # Pele mais quente na ponta do cotovelo e mais clara na face interna.
    ponta = suave(frente, 5, -38) * gauss(d, -2, 32)
    pele -= ponta[:, None] * [10, 17, 15]
    interior = suave(frente, -5, 36)
    pele += (interior * gauss(d, 56, 106))[:, None] * [7, 6, 5]
    pele -= (suave(frente, -16, 22) * gauss(d, -8, 8))[:, None] * [9, 12, 11]
    pele += suave(t, 1.23, 1.65)[:, None] * [5, -1, 0]
    pele += suave(unha, .2, .95)[:, None] * [17, 15, 17]
    cor[m] += mistura[:, None] * (pele - rgb)


def iris(n):
    """Íris castanha com anel limbar e sombra da pálpebra superior."""
    y, x = (np.indices((n, n)) + .5) * (2 / n) - 1
    y -= .048
    r = np.hypot(x, y)
    a = np.arctan2(y, x)
    fibra = .08 * np.sin(51 * a + 8 * r) + .05 * np.cos(83 * a - 16 * r)
    olho = np.array([166, 144, 136]) * (1 - .69 * suave(r, .36, 1))[:, :, None]
    castanho = np.array([93, 60, 39]) * (.46 + (.62 + fibra) * gauss(r, .29, .094))[:, :, None]
    olho += suave(r, .465, .425)[:, :, None] * (castanho - olho)
    olho += suave(r, .166, .12)[:, :, None] * ([12, 9, 8] - olho)
    olho *= (.67 + .33 * suave(y, -.18, .18))[:, :, None]
    for cx, cy, raio in [(.085, -.09, .033), (-.035, -.1, .018)]:
        olho += gauss(np.hypot(x - cx, y - cy), 0, raio)[:, :, None] * [215, 222, 230]
    return np.clip(olho, 0, 255).astype(np.uint8)
