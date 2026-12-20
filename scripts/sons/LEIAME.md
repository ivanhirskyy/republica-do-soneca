# Os sons da Residência Oficial

Quase tudo o que se ouve na Residência Oficial (`casa.html`) é **sintetizado no próprio código**, com Web Audio:
ruído e osciladores filtrados, com os números escolhidos à mão. Não há amostras de jogos, de filmes nem de bancos de
sons. O código está em:

- `src/casa/somSintese.ts`: os sons em si;
- `src/casa/somMotor.ts`: o contexto único, o volume geral e o silêncio (M), as paredes que abafam o som;
- `src/casa/Ambiente.tsx`: o ambiente por divisão, os passos, o Simão e o altifalante do canto.

| Som | Como é feito |
| --- | --- |
| Passos (madeira, ladrilho, tijoleira e barro, pedra, cimento, alcatrão, tapete) | ruído em banda estreita (o estalo da sola), um seno que cai de tom (o chão a ressoar) e grão de areia (estalidos agudos), diferentes em cada chão |
| Soco, soco na guarda, assobio do braço, queda no K.O. | baques de seno a cair de tom e estouros de ruído filtrado |
| Sino do ringue | parciais de sino (inarmónicas, desafinadas entre si) e a pancada do martelo |
| Vizinhos (vivas e palmas, "óóó" no K.O.) | ruído por formantes de vogais, a ondular, palmas em estalidos e um assobio |
| Isqueiro (substitui `public/sons/isqueiro.mp3`) | faíscas (a rodinha aos solavancos e as faíscas), a chama a pegar e a arder e a ganza a estalar; feito uma vez num contexto fora de linha |
| Bafo (substitui `public/sons/bafo.mp3`) | ar por formantes de boca e o chiar do papel, com o laço (0,38 s a 0,74 s) emendado para não se notar |
| Latidos, choramingar e unhas na porta (Simão) | dente de serra por formantes; seno a ondular; ruído agudo aos golpes |
| Trânsito ao longe e carros a passar | ruído grave a ondular; ruído e motor (dente de serra) com efeito Doppler |
| Pássaros | senos com o tom a varrer (piu-piu, trinados, assobios de melro) |
| A bola na TV | uma "voz" (dente de serra por três formantes que mudam a cada sílaba) que não diz nada mas soa a relato, e o estádio em ruído |
| Rádio da garagem | um lo-fi composto aqui (Ré m9, Sol 13, Dó maj9, Lá m7; baixo, bateria, melodia pentatónica com semente fixa e o chiar do vinil), pelo altifalante pequeno do rádio |
| Casa por dentro e frigorífico | ruído grave baixinho; o motor a 100 Hz e harmónicos |

`public/sons/isqueiro.mp3` e `public/sons/bafo.mp3` (de origem desconhecida) foram **retirados**: o isqueiro e o bafo
são agora os sintetizados acima, com a mesma duração e os mesmos tempos (o gesto do Soneca não mudou).

## As gravações que ficam

- `public/sons/tosse-2.mp3`: a tosse do Soneca, uma amostra dada pelo dono do projeto (cortada e com o volume
  acertado). Já cá estava antes deste trabalho e ficou tal e qual.
- `public/sons/soneca-abre-a-porta.mp3`: a voz do Soneca ("Fds, abre a porta, caralho!"), recortada de um vídeo do
  próprio dono do projeto. Também já cá estava.

## Ouvir e medir sem o jogo

Com `npm run dev`, a página `casa.html` expõe `window.__som` (só em desenvolvimento; não vai para o site):

- `__som.estado()`: o volume de cada camada agora (trânsito, pássaros, casa, frigorífico, TV, rádio), o corte do
  filtro das paredes, a divisão e o chão debaixo dos pés;
- `__som.nomes()` e `__som.gravar(nome)`: faz um dos sons num contexto fora de linha, ao volume a que se ouve no jogo,
  e devolve-o em PCM de 16 bits (base64, mono, 44,1 kHz), para guardar em WAV e medir;
- `__som.tosse()`: a tosse gravada, para comparar níveis.

Medidos assim (BS.1770): a tosse está a ~-16 LUFS; os socos a ~-22 LUFS (pico ~-2 dBFS); os passos entre -33 e
-36 LUFS (o tapete a -45); o bafo a ~-21 LUFS; o isqueiro a ~-23 LUFS; o ambiente entre -33 (rua) e -42 LUFS (cozinha).
Nenhum passa de -2 dBFS de pico, e no fim de tudo há um limitador.
