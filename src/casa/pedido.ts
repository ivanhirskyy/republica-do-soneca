// A tecla que aparece no ecrã quando há uma coisa para fazer já, sem apontar para nada (dar um bafo na ganza...):
// quem a oferece põe-na em PEDIDO.atual a cada frame (ou null); main.tsx mostra-a e o E (ou tocar nela) fá-la.
export type Pedido = {
  texto: string
  fazer: () => void
  /** quanto resta (0 a 1) do que se está a gastar, para o desenho ao lado */
  resta?: number
}
export const PEDIDO: { atual: Pedido | null } = { atual: null }
