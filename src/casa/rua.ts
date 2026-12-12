// Nível do chão lá fora à frente da casa: o passeio fica 34 cm abaixo do chão da casa e sobe-se por dois degraus
// na porta da entrada e no portão do pátio, e por uma rampa no portão da garagem.

/** linha da face de fora da fachada (y da planta = 9,9 + meia parede) */
export const FACE = 10.01
export const PASSEIO = -0.34
export const DEGRAU = 0.17

/** degraus: x0, x1, fundo do degrau de cima (z) e do de baixo */
export const DEGRAUS: { x0: number; x1: number; cima: number; baixo: number }[] = [
  { x0: 3.42, x1: 4.68, cima: 0.35, baixo: 0.3 }, // porta da entrada (sala)
  { x0: 10.61, x1: 11.79, cima: 0.3, baixo: 0.28 }, // portão do pátio
  { x0: -3.35, x1: -2.65, cima: 0.3, baixo: 0.28 }, // entrada do quintal ao lado (para as escadas do vizinho)
]
/** rampa do portão da garagem */
export const RAMPA = { x0: 12.95, x1: 15.95, comp: 0.85 }

/** escadas do vizinho de cima, por fora da marquise: um lanço só, virado para a rua, que sobe da frente para trás
 *  até ao patamar de cima, à porta do vizinho, e daí para a varanda por cima da marquise */
export const ANDAR = 2.78
export const ESPELHO = ANDAR / 16
export const PISADA = 0.27
export const ESC = {
  /** x do lanço (encostado à marquise) */
  x: [-1.31, -0.11] as const,
  /** pé do lanço (z), começo do patamar de cima e frente da varanda */
  pe: 9.55,
  topo: 9.55 - 15 * PISADA,
  /** face da frente do corpo do lado (onde está a porta do vizinho) */
  fundo: 5.0,
  frente: 9.85,
}

/** superfícies por onde se pode subir: [x0, x1, z0, z1, altura(z)] */
const SUBIDAS: [number, number, number, number, (z: number) => number][] = [
  [ESC.x[0], ESC.x[1], ESC.topo, ESC.pe, (z) => ESPELHO * (Math.min(14, Math.floor((ESC.pe - z) / PISADA)) + 1)],
  [ESC.x[0], ESC.x[1], ESC.fundo, ESC.topo, () => ANDAR],
  [ESC.x[1], 1.79, ESC.fundo, ESC.frente, () => ANDAR], // varanda por cima da marquise
]

/** altura do chão (para os olhos do jogador) num ponto; `pe` é a altura a que o jogador está, para só subir
 *  degraus ao alcance (dentro da marquise não se vai parar ao terraço por cima) */
export function chao(x: number, z: number, pe = 0) {
  let h = chaoRua(x, z)
  for (const [x0, x1, z0, z1, f] of SUBIDAS)
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
      const v = f(z)
      if (v <= pe + 0.45 && v > h) h = v
    }
  return h
}

function chaoRua(x: number, z: number) {
  if (z <= FACE) return 0
  const d = z - FACE
  for (const g of DEGRAUS)
    if (x >= g.x0 && x <= g.x1) {
      if (d < g.cima) return 0
      if (d < g.cima + g.baixo) return -DEGRAU
      return PASSEIO
    }
  if (x >= RAMPA.x0 && x <= RAMPA.x1 && d < RAMPA.comp) return (PASSEIO * d) / RAMPA.comp
  return PASSEIO
}
