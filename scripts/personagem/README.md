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
8. A pele que estica: o corpo final não é a malha gerada, é um corpo-molde do MakeHuman (o do modelo anterior, em
   `antigo.glb`) moldado à forma da malha gerada. O molde já traz topologia de animação, dedos separados e pesos
   feitos à mão, por isso os braços, as mãos e a cintura dobram como pele e não como barro.
   - `blender -b dec.blend -P molde_exportar.py -- antigo.glb juntas.json 1.60 molde_in.npz` — exporta o molde, o
     esqueleto antes e depois de encaixado nas juntas novas (`esqueleto.py`) e a malha gerada, em metros.
   - `python molde_ajustar.py molde_in.npz dec mol` — o molde toma a forma da malha gerada:
     - segue o esqueleto novo pelos seus pesos (cada osso roda e estica só entre as suas pontas; os dedos e a cabeça
       não esticam; a mão tem escala fixa);
     - o deslocamento é alisado no tronco (sem isso a mistura de ossos fazia pregas no peito e na barriga);
     - registo não rígido: cada vértice é puxado para a superfície da mesma parte do corpo (braço para braço, perna
       para perna), com um termo laplaciano que guarda a forma do molde; a rigidez desce aos poucos;
     - as mãos do molde ficam com a sua forma (as geradas são blocos) e, no fim do antebraço, o alvo vai perdendo
       força: o molde afina até ao pulso, preso de leve à sua forma (solto, a mão fugia);
     - o pescoço agarra-se ao pescoço da cabeça gerada e o molde é cortado por um plano paralelo à base dela, um pouco
       acima, para o rebordo ficar escondido lá dentro.
   - `CAMS=tex_cams.json BRACO_MALHA=dec python pintar.py mol pasta_das_imagens tex_m 2048 juntas.json` — pinta o
     molde com as câmaras já ajustadas na malha gerada. As mãos do molde não estão na pose das fotos: não se pintam com
     elas, enchem-se com a pele do pulso. A máscara dos braços vem da malha gerada, que coincide com as fotos.
   - `blender -b dec.blend -P molde_rig.py -- antigo.glb juntas.json molde_in.npz mol_molde.npz tex_m 1.60 personagem.glb`
     — junta o molde (com os pesos dele) à cabeça gerada, rígida no osso da cabeça, com o pescoço da cabeça e o do
     corpo a partilhar os mesmos pesos (sem gola ao virar a cabeça). Grava também `personagem_marcos.json` (a posição
     da boca para o cigarro). Acrescenta dois ossos de torção a cada antebraço (`ForeArmTorcao1/2`): o site reparte
     por eles a rotação da mão à volta do antebraço, como faz o rádio, e o pulso não se torce como um rebuçado.
     Alisa também os pesos do ombro (o peito não faz vinco com o braço levantado). O esqueleto do corpo-molde tinha o
     pulso e os nós dos dedos 3 a 5 cm fora da malha (os dedos amarrotavam-se ao fechar): cada junta da mão vai para o
     centro do anel de vértices onde o peso passa de um osso para o seguinte. Depois de mexer no esqueleto, refazer o
     passo 9. Os pesos antebraço/mão também se alisam à volta do pulso (`ALISA_PULSO`), senão o pulso dobrado faz um
     vinco de luva. No `pintar.py` a passagem da foto para a mão segue o peso da mão alisado pela malha (`MAO_ALISA`)
     e a mão ganha o pormenor fino de um pedaço de pele do antebraço (`MAO_PELE`); no `molde_ajustar.py` o pulso
     leva um Taubin (`PULSO_IT`).

   `rig.py` é a versão anterior, que anima a própria malha gerada com pesos automáticos (sem dedos).
9. `python retarget.py personagem.glb anim Xbot.glb:idle:idle Xbot.glb:agree:agree Xbot.glb:headShake:nao Xbot.glb:walk:andar:idle`
   — clipes Mixamo (dos exemplos do three.js) reaproveitados no esqueleto dele -> `anim.bin` + `anim.json`
   (vão para `public/models/personaije-anim.bin` e `src/three/personaije-anim.json`).
   O andar usa o primeiro frame do idle como referência (o `:idle` no fim): com o primeiro frame do próprio andar,
   esse passo passava a ser a pose de descanso dele e a passada saía torta.

## O Soneca (o Líder de fato, articulado)

O NPC do Soneca na Residência Oficial é o Líder V2 do site (fato preto, a cabeça com a cara dele) com o corpo-molde
do passo 8 por baixo: a mesma pele que estica, dedos e esqueleto, e as cores tiradas das fotografias do Líder.

1. `python lider_extrair.py public/models` — as malhas do Líder V2 em `lid_corpo.npz` e `lid_cabeca.npz`, com os pesos
   das vistas de cada vértice.
2. `blender -b -P lider_blend.py` — `lid.blend`; a cabeça é decimada (0,3: tinha 52 mil triângulos), lisa e com UV.
3. `python juntas.py lid cams.json frente_q.png juntas.json` — as juntas numa vista de frente do Líder posta num
   quadrado cinzento (num recorte alto o mediapipe não encontra a pose); `cams.json` é a câmara dessa vista.
4. Molde como no passo 8, com 1,776 m: `molde_exportar.py -- antigo.glb juntas.json 1.776 molde_in.npz` (em `lid.blend`)
   e `python molde_ajustar.py molde_in.npz lid mol`.
5. Em vez do `pintar.py`, `cozer.py` coze a cor do Líder (as fotografias projetadas, com os pesos das vistas) nos UV:
   `python cozer.py public/models mol_corpo.npz lid_corpo.npz corpo 2048 tex_corpo.png` e
   `python cozer.py public/models lid_cabeca.npz lid_cabeca.npz cabeca 1024 tex_cabeca.png`.
6. `molde_rig.py -- antigo.glb juntas.json molde_in.npz mol_molde.npz tex 1.776 soneca.glb` e o passo 9 com
   `soneca.glb soneca-anim` (o JSON sai igual ao do Personaije: só o `.bin` vai para `public/models/soneca-anim.bin`).

Os óculos não fazem parte da malha: o site põe os do Líder V2 presos ao osso da cabeça.

`render.py in.glb prefixo` faz renders de verificação em Blender (corpo de 5 ângulos e grandes planos da cabeça).

### Modelo limpo (o Soneca desde dezembro de 2026)

A pele esticada do molde dava pescoço amarrotado, mãos de almofada e a cabeça colada à parte. O modelo limpo é um
humano MakeHuman inteiro (uma malha só, cabeça incluída, ~13,7 mil vértices, mãos e cara do MakeHuman) que toma a
forma do alvo, com a cor do alvo cozida nos UV do MakeHuman, o esqueleto Mixamo e os ossos que lhe faltam (torção do
antebraço, maxilar, olhos e pálpebras). Na pasta de trabalho do Soneca (com `lid.blend`, `lid_*.npz`, `juntas.json`):

1. `blender -b -P limpo_base.py -- macros.json base.blend` — o humano (macros do MakeHuman: género, idade, peso, ...),
   os pesos Mixamo e, do rig completo do MakeHuman, os pesos do maxilar (com os descendentes: lábio de baixo, queixo),
   dos olhos e das pálpebras em grupos `x:`; os marcos das juntas da cara. Soneca:
   `{"gender": 1, "age": 0.5, "muscle": 0.5, "weight": 0.55, "height": 0.6, "proportions": 0.5, "race": {"asian": 1}}`.
2. `blender -b lid.blend -P limpo_exportar.py -- base.blend juntas.json 1.776 in.npz` — o esqueleto nas juntas do alvo
   (as mãos do MakeHuman vão rígidas com o osso da mão: as do alvo são blocos) e tudo em metros.
3. Marcos da cara (mediapipe, `face_landmarker.task`): grandes planos de frente com
   `blender -b -P limpo_render.py -- malha.npz 0 1.63 0.3 cab.png` do humano base (todos os triângulos, olhos e dentes
   incluídos: um raio entre as pálpebras bate no globo e não no fundo da órbita) e do alvo (com cor), e
   `python limpo_marcos.py malha.npz cab.png face_landmarker.task marcos.npz` em cada um.
4. `python limpo_ajustar.py in.npz marcos_mh.npz marcos_alvo.npz aj.npz` — esqueleto, cabeça (semelhança e deformação
   pelos marcos) e registo não rígido contra o alvo. A frente da cara fica fora do registo (no alvo é uma superfície
   com a cara pintada) e o interior da boca e das narinas segue a pele por interpolação harmónica. `ETAPA=deformar` ou
   `ETAPA=xb0` param a meio e `DEPURAR=x.npz` grava os pesos do registo, para ver onde é que a malha se estraga.
   No fim endireita a cabeça (`ENDIREITA`, fração da inclinação que o encaixe pela cara lhe deu: a do Líder olha 12°
   para cima; 0,6) e pode erguê-la (`ERGUE`, m, esticando o pescoço; 0: comparadas três variantes, a cabeça erguida
   num pescoço fino a sair da gola alta ficava pior que o pescoço grosso do Líder); grava
   `co_cor` (as posições de antes, para tirar a cor), os ossos novos do pescoço e da cabeça e `cabeca_m`, a mesma
   transformação no espaço do glTF (o site aplica-a aos óculos).
5. `python limpo_cozer.py public/models aj.npz lid_corpo.npz lid_cabeca.npz 2048 tex.png` — o atlas (cor do Líder;
   mãos com o tom de pele liso; o pescoço que ficou acima da gola com o tom das bochechas; dentes e boca), `tex_olho.png` (a íris) e `tex.npz` (UV planares dos olhos).
6. `blender -b -P limpo_rig.py -- base.blend in.npz aj.npz tex.png soneca.glb` — o GLB e `soneca_marcos.json` (boca).
7. `ORDEM=src/three/personaije-anim.json python retarget.py soneca.glb soneca-anim Xbot.glb:idle:idle ...` (como no
   passo 9; `ORDEM` mantém a ordem dos ossos do JSON partilhado).

O Personaije faz o mesmo, com a cor tirada das malhas pintadas (`"mol_corpo.npz::tex_m3_corpo.png"`, atlas_cor.py)
e os marcos do alvo em unidades da malha gerada. Por ter óculos escuros e cabelo em picos na cabeça gerada, leva mais:

- `limpo_folha.py folha.json face_landmarker.task folha_marcos.npz`: uma folha de vistas da cabeça sem óculos
  (rotações à volta do eixo vertical; as caixas e os azimutes no json). Dá os marcos do mediapipe em cada vista e,
  triangulados, em 3D (as rotações da folha afinam-se: as "45°" eram ~35°).
- no ajuste: `OCULOS=0.065` (os marcos das lentes contam só de lado), `FOLHA=folha_marcos.npz` (a forma das pálpebras e
  o relevo à volta dos olhos vêm da folha), `CABELO=0.9` (o couro cabeludo não segue os picos), `CABELO_VOL=0.02`
  (o volume do cabelo por cima do crânio), `BARRIGA=0.14` (a barriga mais cheia, à frente), `BORDA=0.02` e
  `ALISA_PESCOCO=100` (sem aba na nuca).
- na textura: `FOTOS_CAB="tex_m3_cams.json::pasta_das_vistas" FOLHA=folha_marcos.npz` (cabeca_fotos.py): a cabeça
  pintada diretamente com as fotografias (o cabelo deixa de sair careca), e à frente dos olhos com a folha, levada à
  luz das vistas; nas hastes só sai o que não é armação e o resto preenche-se.
- a cabeça gerada era uma versão mais gorda dele (não se parecia, sobretudo de perfil); agora a cabeça vem toda da
  folha (folha_util.py): `FOLHA_TUDO=1` (os marcos da cara são todos os da folha, com a profundidade alisada),
  `FOLHA_FORMA=1` (a cabeça vai para o casco visual das silhuetas da folha: um campo de deslocamento biharmónico em
  toda a cabeça, só os pontos de contorno crescem, a frente da cara presa aos marcos com `FOLHA_FRENTE=0.2`, as orelhas
  inteiras com a raiz), `FOLHA_PERFIS` (as caixas dos perfis, a câmara pela ponta do nariz) e `FOLHA_COSTAS` (as vistas
  de trás, com a câmara acertada pela silhueta da cabeça; sem elas a nuca ficava com uma crista). `CABELO=0.3`,
  `CABELO_ALISA=40` e sem `CABELO_LADO`. `FOLHA_ORELHAS` (as caixas das orelhas nos perfis e, de frente, até onde
  saem): as do MakeHuman ficavam ~1,5 cm atrás, um terço mais baixas e coladas. A orelha que lá fica é a do humano
  base inteira (a que o ajuste ia deformando ficava em bico, com a concha esmagada), rodada com a cabeça, escalada por
  igual para a caixa e aberta até à largura de frente; a pele à volta acompanha. `FOLHA_OLHOS=1`: as pálpebras do
  humano base em bloco (semelhança, até `FOLHA_OLHOS_R1`=2,2 cm do globo, ligada à cara até `FOLHA_OLHOS_R`=4 cm);
  sem isto ficavam amarrotadas, um globo saía pela abertura e a prega da pálpebra passava à frente da sobrancelha.
  O bloco vai para os cantos do olho da folha (o contorno do mediapipe no humano base cai todo na pálpebra de baixo:
  por ele a abertura ficava 3 mm acima do olho pintado). `FOLHA_PALPEBRAS='[8,2]'`: fecha a de cima 8° e a de baixo
  2° (rodam como no piscar), que ele tem os olhos estreitos.
  `FOLHA_NARIZ_BOCA='[[0.022,0.035],[0.028,0.042]]'`: o nariz e a boca em bloco afim (raios de dentro e de fora), pela
  mesma razão (as asas do nariz e o lábio de baixo são duas camadas de pele juntas, que se cruzavam). Na textura, `FOLHA_CAB=1` pinta a cabeça toda projetando cada vista da folha
  (cabeca_fotos.pintar_folha) em vez das fotografias, que já não batem com a cabeça mais pequena.
- `FOLHA_RETRATO=1` no ajuste do Personaije, com as opções acima e a folha sem óculos de 1024 × 768.
  `limpo_retrato.py` usa a simetria do molde antes do ajuste para alinhar os olhos, corrige o perfil e o maxilar
  e alisa a ligação das orelhas à cabeça pelos anéis da malha. O ajuste grava a opção no NPZ. Manter `FOLHA`
  ao cozer a textura. As vistas gerais usam `co_cor`. Os grandes planos das duas orelhas, pálpebras, nariz e
  boca usam `co_detalhe`, antes de se acertar o perfil, para que as cores acompanhem a deformação da pele.
  A silhueta segue o perfil direito à escala de 0,55 píxeis por mm, com a origem horizontal em 940 e os
  olhos à altura da linha 84. A vista frontal da segunda fila (0,71 píxeis por mm) orienta o ajuste das
  têmporas, pálpebras, asas do nariz e queixo. A textura usa esta vista à volta dos grandes planos,
  sem sobrepor a íris da fotografia ao globo animado. O corte lateral e o topo do cabelo usam as posições
  finais. Refazer o ajuste antes de cozer um NPZ antigo que ainda não tenha `co_detalhe` ou as cinco
  colunas de `bracos`. As duas últimas indicam a posição ao longo do membro e a profundidade na dobra
  em milímetros. O tríceps afunila junto à articulação e a pele dobra numa faixa mais curta por fora.
  A textura das mãos usa o tom do antebraço e o grão é contínuo no espaço de repouso, mesmo nas costuras UV.
  O rig inclui dois ossos auxiliares, `CotoveloL` e `CotoveloR`. O site aplica-lhes metade da rotação
  dos antebraços depois da IK e da torção dos pulsos. Não é preciso alterar os clipes de animação.
  Os olhos têm uma íris própria neste modo. Refazer as hastes dos óculos e o rig, que adapta o curso
  do piscar à abertura em repouso. A topologia,
  o atlas de 2048 × 2048 e a textura ocular de 128 × 128 mantêm-se.
- `limpo_oculos.py`: as medidas dos óculos de sol (os do site são uma peça à parte, `oculos` no `Personagem`, por
  omissão sem eles).

O site anima os ossos da cara por fora das animações (Personagem.tsx): os olhos vão à frente da cabeça, pestaneja de
vez em quando e, enquanto a fala dele está no ecrã (`aFalar` em `casa/fala.ts`), o maxilar abre e fecha às sílabas.

Os scripts da versão anterior (humano MakeHuman deformado para a folha) estão em `antigo-mpfb/`.

## Créditos

- Geometria gerada com Pixal3D / TRELLIS.2 (licença MIT) no ComfyUI.
- Animações de base (idle, sim, não) da Mixamo (Adobe), tiradas dos modelos de exemplo do three.js.
- Corpo-molde do MakeHuman (via MPFB), licença CC0.
