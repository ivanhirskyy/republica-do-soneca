# Personagem 3D (folha de referência -> GLB com esqueleto)

Tudo local. Precisa de Blender 5.2 com a extensão MPFB (MakeHuman) e de Python com numpy, scipy, scikit-image, pillow, trimesh e mediapipe.
A folha de referência (`folha.png`) e a máscara não vão para o repositório.

1. `python vistas.py` — painéis da folha e marcos do corpo (mediapipe pose) em cada vista -> `vistas.json`.
2. `python juntas3d.py` — juntas em 3D (frente + lado) -> `juntas3d.json`.
3. `blender -b -P humano.py -- macros.json humano.blend` — humano MPFB (homem, peso máximo, barriga…) com rig Mixamo.
4. `blender -b humano.blend -P posar.py -- juntas3d.json base.npz base.blend` — pose da folha passa a ser a pose de descanso.
5. `python ajustar.py` — esqueleto nas juntas da folha + malha à medida das silhuetas -> `ajustado.npz`.
6. `python textura.py 2048` — pinta a malha com as vistas do corpo e os grandes planos da cabeça -> `textura.png`.
7. `blender -b base.blend -P final.py -- ajustado.npz textura.png personagem.glb [render.png]` — GLB final.
