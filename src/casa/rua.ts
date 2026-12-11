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
]
/** rampa do portão da garagem */
export const RAMPA = { x0: 12.95, x1: 15.95, comp: 0.85 }

/** altura do chão (para os olhos do jogador) num ponto */
export function chao(x: number, z: number) {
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
