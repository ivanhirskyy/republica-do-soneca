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

/** escadas do vizinho de cima, por fora da marquise: um lanço sobe da frente para trás até ao patamar e o outro volta
 *  para a frente até à varanda, que é o terraço por cima da marquise */
export const ANDAR = 2.78
export const ESPELHO = ANDAR / 16
export const PISADA = 0.27
export const ESC = {
  /** lanço 1 (junto ao quintal) e lanço 2 (junto à marquise): x */
  l1: [-2.3, -1.2] as const,
  l2: [-1.2, -0.11] as const,
  /** pé dos dois lanços (z), patamar de trás e frente da varanda */
  pe: 9.25,
  patamar: [6.51, 7.36] as const,
  frente: 9.85,
}

/** superfícies por onde se pode subir: [x0, x1, z0, z1, altura(z)] */
const SUBIDAS: [number, number, number, number, (z: number) => number][] = [
  [ESC.l1[0], ESC.l1[1], ESC.patamar[1], ESC.pe, (z) => ESPELHO * (Math.min(6, Math.floor((ESC.pe - z) / PISADA)) + 1)],
  [ESC.l1[0], ESC.l2[1], ESC.patamar[0], ESC.patamar[1], () => 8 * ESPELHO],
  [ESC.l2[0], ESC.l2[1], ESC.patamar[1], ESC.pe, (z) => 8 * ESPELHO + ESPELHO * (Math.min(6, Math.floor((z - ESC.patamar[1]) / PISADA)) + 1)],
  [ESC.l2[0], ESC.l2[1], ESC.pe, ESC.frente, () => ANDAR],
  [ESC.l2[1], 1.79, ESC.patamar[0], ESC.frente, () => ANDAR], // terraço por cima da marquise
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
