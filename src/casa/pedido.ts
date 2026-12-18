// As teclas que aparecem no ecrã quando há uma coisa para fazer já, sem apontar para nada (dar um bafo, acender ou
// enrolar uma ganza...): quem as oferece põe-nas em PEDIDO.lista a cada frame; main.tsx mostra-as e a tecla (ou tocar
// nelas) fá-las. E é a principal (a mesma de usar); R a segunda. As que têm `largar` seguram-se (o bafo: quanto mais
// tempo se segura, mais forte).
export type Pedido = {
  tecla: 'E' | 'R'
  texto: string
  fazer: () => void
  /** quanto resta (0 a 1) do que se está a gastar, para o desenho ao lado */
  resta?: number
  /** para as que se seguram (o bafo): chamado ao largar a tecla, o clique ou o dedo */
  largar?: () => void
  /** a segurar: quanto já encheu (0 a 1; no 1 passa do limite) */
  carga?: number
  /** uma dica curta por baixo (ex.: "segura para puxar mais") */
  dica?: string
}
export const PEDIDO: { lista: Pedido[] } = { lista: [] }
export const pedidoDa = (tecla: Pedido['tecla']) => PEDIDO.lista.find((p) => p.tecla === tecla)
