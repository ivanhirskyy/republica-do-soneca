// Falas das personagens da casa: aparecem em legenda no fundo do ecrã durante uns segundos.
import { useEffect, useState } from 'react'

export interface Fala {
  quem: string
  texto: string
}

const OUVINTES = new Set<(f: Fala | null) => void>()
let relogio = 0

/** mostra uma fala (a seguinte substitui a anterior) */
export function dizer(quem: string, texto: string, segundos = 3.8) {
  clearTimeout(relogio)
  OUVINTES.forEach((f) => f({ quem, texto }))
  relogio = window.setTimeout(() => OUVINTES.forEach((f) => f(null)), segundos * 1000)
}

/** a fala que está no ecrã agora (fora do Canvas) */
export function useFala() {
  const [fala, setFala] = useState<Fala | null>(null)
  useEffect(() => {
    OUVINTES.add(setFala)
    return () => {
      OUVINTES.delete(setFala)
    }
  }, [])
  return fala
}
