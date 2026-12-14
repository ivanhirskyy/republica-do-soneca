// Registo das portas que abrem, por nome, para quem anda pela casa sem ser o jogador (o Personaije e o Soneca) as
// poder abrir, e de onde estão esses, para as portas não se fecharem em cima deles.

interface EstadoPorta {
  aberta: { current: boolean }
  /** ângulo da folha agora (rad) */
  ang: { current: number }
  /** caixa de colisão da folha (y0 lá em cima quando está aberta) */
  col: number[]
}
const ESTADO = new Map<string, EstadoPorta>()

/** a porta regista-se ao montar; devolve o que a desregista */
export function registarPorta(nome: string, e: EstadoPorta) {
  ESTADO.set(nome, e)
  return () => {
    ESTADO.delete(nome)
  }
}
/** abre uma porta pelo nome (as que já estão abertas ficam) */
export function abrirPorta(nome: string) {
  const e = ESTADO.get(nome)
  if (!e) return
  e.aberta.current = true
  e.col[4] = 100
}
/** a porta já está aberta o bastante para se passar? (as que não existem contam como abertas) */
export const portaAberta = (nome: string) => (ESTADO.get(nome)?.ang.current ?? 2) > 1.2
/** onde estão (x, z) os que andam pela casa sem ser o jogador: as portas não se fecham em cima deles */
export const OCUPANTES = new Set<{ x: number; z: number }>()
