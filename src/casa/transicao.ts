// A cortina das transições: um preto rápido (com vinheta) para esconder os saltos de sítio, como acordar na cama depois de levar uma
// tareia ou voltar ao meio do ringue entre rondas. `escurecer` fecha e abre (para quando se sabe antes que vai
// haver salto); `cobrir` põe logo preto e abre (para um salto que já aconteceu). A Cortina (Cortina.tsx) desenha-a.
// Com menos movimento pedido no sistema abre mais depressa.

export const CORTINA = {
  /** quanto está fechada agora (0 = nada, 1 = preto) */
  k: 0,
  /** a fechar até este instante (s, performance.now), segura até `ate` e depois abre em `abrir` s */
  fechaAte: 0,
  ate: 0,
  abrir: 0.3,
  desde: 0,
  de: 0,
}

const MENOS = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
const agora = () => performance.now() / 1000
const escala = () => (MENOS?.matches ? 0.5 : 1)

/** fecha em `fechar` s, fica fechada `ficar` s e abre em `abrir` s */
export function escurecer(fechar = 0.2, ficar = 0.08, abrir = 0.3) {
  const t = agora()
  CORTINA.desde = t
  CORTINA.de = CORTINA.k
  CORTINA.fechaAte = t + fechar
  CORTINA.ate = CORTINA.fechaAte + ficar
  CORTINA.abrir = abrir * escala()
}

/** preto já, e abre devagarinho */
export function cobrir(abrir = 0.35) {
  const t = agora()
  CORTINA.k = 1
  CORTINA.de = 1
  CORTINA.desde = CORTINA.fechaAte = t
  CORTINA.ate = t + 0.04
  CORTINA.abrir = abrir * escala()
}

/** quanto está fechada neste instante (a Cortina chama isto a cada frame) */
export function cortinaAgora() {
  const t = agora()
  const c = CORTINA
  let k = 0
  if (t < c.fechaAte) k = c.de + (1 - c.de) * Math.min(1, (t - c.desde) / Math.max(1e-3, c.fechaAte - c.desde))
  else if (t < c.ate) k = 1
  else if (t < c.ate + c.abrir) k = 1 - (t - c.ate) / c.abrir
  // (a abrir é mais suave no fim)
  c.k = k * k * (3 - 2 * k)
  return c.k
}
