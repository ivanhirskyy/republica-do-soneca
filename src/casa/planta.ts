// Planta da Residência Oficial (metros). x ao longo da frente; y das traseiras (muro do pátio, y = -0,9) para a frente.
// No 3D: X = x, Z = y, Y para cima.

export type Piso = 'madeira' | 'mosaico' | 'azulejo' | 'cimento' | 'lajeado' | 'marquise' | 'tijoleira' | 'terracota' | 'granitado'

export interface Divisao {
  id: string
  nome: string
  /** retângulos [x, y, largura, fundo]; o primeiro é o principal */
  rects: [number, number, number, number][]
  piso: Piso
  /** ao ar livre: sem teto nem paredes próprias */
  exterior?: boolean
  /** pé-direito próprio (o bloco da garagem é mais baixo que a casa) */
  alt?: number
  /** as paredes de fora são só um muro com esta altura, abertas por cima até ao teto (a marquise) */
  muro?: number
  /** troços das paredes de fora com muro que são fechados até ao teto: [o, em, de, até] */
  fechado?: ['h' | 'v', number, number, number][]
}

/** abertura numa parede: porta (até ao chão) ou janela (com peitoril) */
export interface Abertura {
  tipo: 'porta' | 'janela' | 'portao'
  /** parede horizontal (y constante) ou vertical (x constante) */
  o: 'h' | 'v'
  /** coordenada da parede (y se 'h', x se 'v') */
  em: number
  /** início e largura ao longo da parede */
  de: number
  larg: number
}

export const PE_DIREITO = 2.6

export const DIVISOES: Divisao[] = [
  { id: 'patio', nome: 'Pátio', rects: [[0, -0.9, 11.9, 1.6], [10.5, 0.7, 1.4, 9.2], [11.9, 9.5, 0.45, 0.4]], piso: 'lajeado', exterior: true },
  { id: 'cozinha', nome: 'Cozinha', rects: [[0, 0.7, 3.6, 4.2]], piso: 'terracota' },
  { id: 'corredor', nome: 'Corredor', rects: [[3.6, 0.7, 1.7, 4.2]], piso: 'madeira' },
  // hall dos quartos: atrás da porta de separação, com as portas dos dois quartos em esquina no canto do fundo
  { id: 'hall', nome: 'Hall dos quartos', rects: [[5.3, 3.7, 1.85, 1.2]], piso: 'madeira' },
  { id: 'wc', nome: 'Casa de banho', rects: [[5.3, 0.7, 1.85, 3.0]], piso: 'azulejo' },
  { id: 'quarto', nome: 'Quarto do Soneca', rects: [[7.15, 0.7, 3.35, 4.2]], piso: 'tijoleira' },
  { id: 'marquise', nome: 'Marquise', rects: [[0, 4.9, 1.9, 5.0]], piso: 'marquise', muro: 1.2, fechado: [['v', 0, 4.9, 7.3]] },
  { id: 'sala', nome: 'Sala', rects: [[1.9, 4.9, 4.5, 5.0]], piso: 'madeira' },
  { id: 'mae', nome: 'Quarto da mãe', rects: [[6.4, 4.9, 4.1, 5.0]], piso: 'madeira' },
  { id: 'arrumos', nome: 'Arrumos', rects: [[11.9, 1.8, 4.2, 2.2]], piso: 'cimento', alt: 2.25 },
  { id: 'garagem', nome: 'Garagem', rects: [[11.9, 4.0, 4.2, 5.5], [12.35, 9.5, 3.75, 0.4]], piso: 'granitado', alt: 2.25 },
]

export const ABERTURAS: Abertura[] = [
  { tipo: 'porta', o: 'h', em: 0.7, de: 2.0, larg: 1.25 }, // cozinha ↔ pátio (caixilho com painel fixo + porta, PortaCozinha)
  { tipo: 'porta', o: 'v', em: 3.6, de: 1.15, larg: 0.8 }, // cozinha ↔ corredor (com ~30 cm de parede até ao canto do pátio)
  { tipo: 'porta', o: 'h', em: 4.9, de: 4.0, larg: 0.9 }, // corredor ↔ sala
  { tipo: 'porta', o: 'h', em: 3.7, de: 6.38, larg: 0.7 }, // wc
  { tipo: 'porta', o: 'v', em: 7.15, de: 3.97, larg: 0.8 }, // quarto do Soneca (junto à parede entre os dois quartos, só com a guarnição pelo meio)
  { tipo: 'porta', o: 'h', em: 4.9, de: 6.46, larg: 0.63 }, // quarto da mãe (frente a frente com a do wc, entre a parede da sala e o canto: porta de 60)
  { tipo: 'porta', o: 'v', em: 5.3, de: 3.85, larg: 0.9 }, // porta de separação corredor ↔ hall dos quartos
  { tipo: 'porta', o: 'h', em: 9.9, de: 3.6, larg: 0.9 }, // entrada (sala)
  { tipo: 'porta', o: 'v', em: 1.9, de: 8.6, larg: 0.8 }, // sala ↔ marquise
  { tipo: 'porta', o: 'v', em: 11.9, de: 2.4, larg: 0.8 }, // arrumos ↔ pátio
  { tipo: 'porta', o: 'v', em: 11.9, de: 4.4, larg: 0.8 }, // garagem ↔ pátio
  { tipo: 'portao', o: 'h', em: 9.9, de: 12.95, larg: 3.0 }, // portão de chapa da garagem (portão + portinha)
  { tipo: 'janela', o: 'h', em: 0.7, de: 4.0, larg: 0.9 }, // corredor → pátio (centrada no corredor)
  { tipo: 'janela', o: 'h', em: 0.7, de: 8.3, larg: 1.0 }, // quarto do Soneca → pátio (até à vitrine)
  { tipo: 'janela', o: 'h', em: 9.9, de: 8.0, larg: 1.2 }, // quarto da mãe → frente
]

/** pé-direito de uma divisão */
export const altura = (d: Divisao) => d.alt ?? PE_DIREITO

export function divisaoEm(x: number, y: number): Divisao | undefined {
  return DIVISOES.find((d) => d.rects.some(([rx, ry, w, h]) => x >= rx && x <= rx + w && y >= ry && y <= ry + h))
}
