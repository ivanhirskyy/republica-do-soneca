# esqueleto do Simão (coordenadas do Blender: x para a frente, y para a esquerda dele, z para cima; metros)
# cada osso: nome -> (pai, cabeça, cauda)
def ossos():
    O = {}
    def b(n, pai, c, t): O[n] = (pai, c, t)
    b('anca', None, (-0.17, 0.0, 0.215), (-0.06, 0.0, 0.22))
    b('lombo', 'anca', (-0.06, 0.0, 0.22), (0.04, 0.0, 0.225))
    b('peito', 'lombo', (0.04, 0.0, 0.225), (0.10, 0.0, 0.245))
    b('pescoco', 'peito', (0.10, 0.0, 0.245), (0.15, -0.005, 0.30))
    b('cabeca', 'pescoco', (0.15, -0.005, 0.30), (0.27, -0.042, 0.305))
    for lado, s in (('E', 1), ('D', -1)):
        # orelhas: da base no alto da cabeça até à ponta caída
        if s > 0: b('orelha' + lado, 'cabeca', (0.175, 0.055, 0.345), (0.205, 0.09, 0.30))
        else: b('orelha' + lado, 'cabeca', (0.145, -0.06, 0.345), (0.15, -0.082, 0.30))
        # pata da frente: ombro -> cotovelo -> pulso -> dedos
        b('ombro' + lado, 'peito', (0.085, s * 0.045, 0.215), (0.105, s * 0.06, 0.13))
        b('braco' + lado, 'ombro' + lado, (0.105, s * 0.06, 0.13), (0.112, s * 0.068, 0.045))
        b('mao' + lado, 'braco' + lado, (0.112, s * 0.068, 0.045), (0.135, s * 0.072, 0.01))
        # pata de trás: anca -> joelho -> jarrete -> dedos
        yp = 0.038 if s > 0 else -0.027
        xp = -0.194 if s > 0 else -0.214
        b('coxa' + lado, 'anca', (-0.185, s * 0.045, 0.205), (-0.155, s * 0.048, 0.125))
        b('perna' + lado, 'coxa' + lado, (-0.155, s * 0.048, 0.125), (xp - 0.015, yp, 0.06))
        b('pe' + lado, 'perna' + lado, (xp - 0.015, yp, 0.06), (xp + 0.02, yp, 0.01))
    b('cauda1', 'anca', (-0.245, 0.0, 0.265), (-0.262, 0.03, 0.298))
    b('cauda2', 'cauda1', (-0.262, 0.03, 0.298), (-0.258, 0.07, 0.312))
    b('cauda3', 'cauda2', (-0.258, 0.07, 0.312), (-0.245, 0.105, 0.302))
    return O
