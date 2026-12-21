// Mobília (formas simples com materiais): quarto do Soneca e sala, a partir das fotos
// Repartida por divisões: mobiliaQuarto.tsx (com o mobiliaNicho.tsx), mobiliaSala.tsx, mobiliaGaragem.tsx,
// mobiliaCozinha.tsx, mobiliaMesaCozinha.tsx, mobiliaParedes.tsx (rodapés e corredor) e mobiliaComum.tsx.
import { COLISOES_CENTRO } from './CentroControlo'
import { QuartoSoneca } from './mobiliaQuarto'
import { Sala } from './mobiliaSala'
import { Garagem } from './mobiliaGaragem'
import { Cozinha } from './mobiliaCozinha'
import { MesaCozinha } from './mobiliaMesaCozinha'
import { Corredor, Rodapes } from './mobiliaParedes'

export function Mobilia() {
  return (
    <>
      <QuartoSoneca />
      <Sala />
      <Garagem />
      <Cozinha />
      <MesaCozinha />
      <Rodapes />
      <Corredor />
    </>
  )
}

/** caixas de colisão dos móveis grandes (x0, z0, x1, z1 e, nos baixos, y0, y1: a câmara passa-lhes por cima) */
export const COLISOES_MOVEIS: (readonly [number, number, number, number] | readonly [number, number, number, number, number, number])[] = [
  [7.21, 1.49, 9.31, 2.91, -1, 0.62], // cama (só até ao colchão: deitado, a cabeça fica por cima)
  [7.21, 0.81, 7.69, 1.27, -1, 1.25], // cómoda com o candeeiro
  [9.3, 0.81, 10.06, 1.25], // vitrine
  [10.09, 0.81, 10.4, 4.84], // parede do nicho
  [9.3, 3.54, 10.09, 4.84], // roupeiro cinzento e escadote
  [7.21, 3.0, 7.81, 3.88], // secretária
  [1.97, 6.4, 2.9, 8.54, -1, 0.9], // sofá
  [3.66, 6.7, 4.34, 7.9, -1, 0.55], // mesinha
  [5.95, 6.36, 6.36, 7.86, -1, 1.45], // móvel da TV
  [5.85, 4.96, 6.36, 5.45], // suporte alto das plantas
  [5.99, 5.82, 6.31, 6.14], // suporte do bambu
  [1.97, 4.97, 2.97, 5.97, -1, 1.0], // cadeirão
  [0.11, 4.2, 3.54, 4.84], // bancada da cozinha (com o gaveteiro)
  [3.1, 2.34, 3.54, 2.74], // armário de vidro na diagonal
  [2.94, 2.74, 3.54, 3.94], // frigorífico e armário alto
  [2.94, 3.94, 3.54, 4.25], // balcão de 30 cm
  [0.08, 0.81, 1.97, 1.42], // placa, coluna do forno e armário de vidro
  [0.11, 2.0, 1.3, 3.6, -1, 0.85], // mesa da cozinha e bancos
  [12.02, 5.5, 12.7, 7.85], // armário e arca da garagem
  [14.0, 5.55, 14.8, 7.05, -1, 0.55], // mesinha da garagem
  [15.09, 4.85, 16.0, 7.15, -1, 0.9], // sofá da garagem (só até ao encosto: sentado, a cabeça fica por cima)
  ...COLISOES_CENTRO, // secretária e cadeira do centro de controlo, no quarto da mãe (CentroControlo.tsx)
]