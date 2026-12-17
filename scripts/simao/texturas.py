# python texturas.py cor.png normal.png pasta_saida : tira o verde das zonas que a foto não via e reduz para a web
import sys, numpy as np
from PIL import Image
cor, nor, out = sys.argv[1:4]
a = np.asarray(Image.open(cor).convert('RGB')).astype(float)
R, G, B = a[..., 0], a[..., 1], a[..., 2]
# castanho/creme verdadeiro: R > G > B com G/R ~0.75-0.9; o esverdeado tem G quase igual a R
verde = (G > R * 0.9) & (G > B * 1.15) & (R > 40)
t = np.clip((G / np.maximum(R, 1) - 0.9) / 0.15, 0, 1) * verde
G2 = G * (1 - t) + R * 0.84 * t
B2 = B * (1 - t) + R * 0.66 * t
a[..., 1], a[..., 2] = G2, B2
print('pixeis esverdeados', int(verde.sum()), 'de', verde.size)
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((2048, 2048), Image.LANCZOS).save(out + '/simao_cor.jpg', quality=88)
Image.open(nor).convert('RGB').resize((2048, 2048), Image.LANCZOS).save(out + '/simao_normal.jpg', quality=92)
