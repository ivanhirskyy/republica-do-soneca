// As teclas que aparecem no ecrã quando há uma coisa para fazer já, sem apontar para nada (dar um bafo, acender ou
// enrolar uma ganza...): quem as oferece põe-nas em PEDIDO.lista a cada frame; main.tsx mostra-as e a tecla (ou tocar
// nelas) fá-las. E é a principal (a mesma de usar); R a segunda.
export type Pedido = {
  tecla: 'E' | 'R'
  texto: string
  fazer: () => void
  /** quanto resta (0 a 1) do que se está a gastar, para o desenho ao lado */
  resta?: number
}
export const PEDIDO: { lista: Pedido[] } = { lista: [] }
export const pedidoDa = (tecla: Pedido['tecla']) => PEDIDO.lista.find((p) => p.tecla === tecla)
