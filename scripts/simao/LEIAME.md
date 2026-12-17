# Simão realista (public/models/simao-casa.glb)

Malha gerada de uma foto (fotos de referência privadas, fora do repositório) e corrigida à mão, por ordem:

1. `python scripts/personagem/gerar_uma.py foto.jpg a.glb` — Pixal3D + TRELLIS 2 a partir de uma imagem
   (`DECIMAR=40000` para a malha leve).
2. `blender -b -P nivelar.py -- a.glb n.glb` — patas no chão (z = 0), cabeça para +x.
3. `blender -b -P proporcoes.py -- n.glb p.glb 2.1 0.7 0.30` — tronco mais comprido, pernas mais curtas, garrote a 30 cm.
4. `blender -b -P gordo.py -- p.glb g.glb 1.22 1.12` — barril mais largo e barriga a descer.
5. `blender -b -P rig.py -- g.glb rig.blend` — solda costuras, esqueleto de `ossos.py` (22 ossos), pesos automáticos,
   endireita a cabeça e grava a pose de repouso; escreve `rig_marcos.json` (olhos, nariz).
6. `python texturas.py cor.png normal.png pasta` — tira o verde das zonas que a foto não via, reduz para 2048 px.
7. `blender -b rig.blend -P exportar.py -- simao_cor.jpg simao_normal.jpg simao-casa.glb` — material cor + normal, GLB com pele.

Para ver: `ver.py`, `angulos.py`, `cara.py`, `ver_ossos.py`, `poses.py` (renders de teste).
Eixos do Blender: x frente, y esquerda do cão, z cima. No glTF/three: x frente, y cima, z direita.
