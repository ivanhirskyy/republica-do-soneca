// Barra de ações (tecla F): o que se pode fazer sem apontar para nada (chamar o Simão, os gestos do Soneca...).
// Cada personagem regista uma lista que pode mudar com o estado; a barra junta-as pela ordem pedida.
import { useEffect, useRef } from 'react'

export type AcaoMenu = { nome: string; fazer: () => void }

const FONTES = new Map<() => AcaoMenu[], number>()

/** regista as ações de uma personagem (ordem: as mais baixas aparecem primeiro) */
export function useAcoes(ordem: number, lista: () => AcaoMenu[]) {
  const r = useRef(lista)
  r.current = lista
  useEffect(() => {
    const f = () => r.current()
    FONTES.set(f, ordem)
    return () => {
      FONTES.delete(f)
    }
  }, [ordem])
}

/** as ações que há agora */
export function listarAcoes() {
  return [...FONTES].sort((a, b) => a[1] - b[1]).flatMap(([f]) => f())
}
