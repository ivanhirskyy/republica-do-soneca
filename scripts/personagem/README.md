# Personagem 3D (imagens de referência -> GLB com esqueleto)

Tudo local. Precisa de:
- ComfyUI com o modelo Pixal3D multi-vista (template `3d_pixal3d_multi_views.json`). Aqui corre no WSL com uma GPU de 16 GB.
- Blender 5.2.
- Python com numpy, scipy, pillow e mediapipe (mais o `pose_landmarker_heavy.task`).

As imagens de referência não vão para o repositório. São 9:
- 4 do corpo inteiro, de pé e de calções: `1.png` frente, `3.png` o lado esquerdo dele (a olhar para a esquerda da imagem), `2.png` costas e `4.png` o lado direito.
- 5 grandes planos da cabeça: `5.png` frente, `6.png` esquerda, `9.png` costas, `7.png` direita e `8.png` a 3/4.

Todas têm fundo cinzento liso e enquadramento igual dentro de cada grupo.

## Passos

1. `COMFY_DIR=//wsl.localhost/Ubuntu/home/<utilizador>/comfy python gerar.py 1.png 3.png 2.png 4.png corpo.glb`
   — gera a malha do corpo a partir das 4 vistas. O mesmo com `5.png 6.png 9.png 7.png cabeca.glb` gera a cabeça.
   Grava também `*_cru.glb` (a malha antes da textura do gerador). Só se usa a geometria: a textura do gerador inventa
   pormenores.
2. `blender -b -P medir.py -- corpo_cru.glb cabeca_cru.glb medidas.npz` e depois `python alinhar.py`
   — escala e posição da cabeça em cima da cabeça do corpo -> `alinhamento.json`.
3. `blender -b -P juntar.py -- corpo_cru.glb cabeca_cru.glb alinhamento.json 0.365 0.35 junto 0.4`
   — corta o corpo pelo pescoço e encaixa a cabeça, com o corte mais baixo à frente -> `junto.blend`.
4. `blender -b junto.blend -P decimar.py -- 60000 90000 dec` — o que este passo faz:
   - solda os vértices partidos nas costuras (sem isto a malha racha quando se mexe);
   - reduz as faces;
   - tira a casca de dentro da cabeça: o gerador fá-la com duas camadas coladas, e a de dentro fura a de fora;
   - desdobra UV novos;
   - grava `dec.blend` e `dec_*.npz`.
5. `python pintar.py dec pasta_das_imagens tex 2048` — pinta a malha com as fotografias.
   - Cada imagem é uma câmara ortográfica, ajustada pela silhueta.
   - A cor vem da vista que vê melhor cada ponto, com nivelamento entre vistas para não ficarem costuras.
   - O que nenhuma vista vê é preenchido por difusão.
6. `python juntas.py dec tex_cams.json 1.png juntas.json` — juntas do esqueleto: mediapipe na vista de frente e
   profundidade pela malha.
7. `python pintar.py dec pasta_das_imagens tex 2048 juntas.json` — pinta outra vez, agora a saber onde estão os braços:
   - cada vista afina a sua escala (as imagens geradas não têm todas o mesmo enquadramento); se os braços de uma foto
     estiverem noutra pose (na de trás estavam mais abertos), essa vista ajusta-se sem os braços e não os pinta;
   - pele ou calção: cada ponto vota pela cor que cada vista vê e só se misturam cores da classe vencedora (sem cintura
     borrada nem faixas escuras debaixo do calção); pés, pernas abaixo do joelho, braços e peito são sempre pele;
   - vistas de raspão não contam (faziam riscas); a passagem entre o que se vê e o que é preenchido é suave.
8. `blender -b dec.blend -P rig.py -- antigo.glb juntas.json tex 1.60 personagem.glb` — o que este passo faz:
   - usa o esqueleto Mixamo de 52 ossos do modelo anterior, que os gestos do site usam, encaixado nas juntas novas;
   - calcula os pesos automáticos;
   - separa o braço do tronco em cada altura pela folga entre os dois, para que o braço não arraste o flanco;
   - deixa a cabeça rígida, com o pescoço da cabeça e o do corpo a partilhar os mesmos pesos (sem gola ao virar a
     cabeça) e um corte inclinado para o queixo seguir a cabeça;
   - exporta com 1,60 m.

   Grava também `personagem_marcos.json` (a posição da boca para o cigarro).
9. `python retarget.py personagem.glb anim Xbot.glb:idle:idle Xbot.glb:agree:agree Xbot.glb:headShake:nao`
   — clipes Mixamo (dos exemplos do three.js) reaproveitados no esqueleto dele -> `anim.bin` + `anim.json`
   (vão para `public/models/personaije-anim.bin` e `src/three/personaije-anim.json`).

`render.py in.glb prefixo` faz renders de verificação em Blender (corpo de 5 ângulos e grandes planos da cabeça).

Os scripts da versão anterior (humano MakeHuman deformado para a folha) estão em `antigo-mpfb/`.

## Créditos

- Geometria gerada com Pixal3D / TRELLIS.2 (licença MIT) no ComfyUI.
- Animações de base (idle, sim, não) da Mixamo (Adobe), tiradas dos modelos de exemplo do three.js.
