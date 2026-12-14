// Falas das personagens da casa: aparecem em legenda no fundo do ecrã durante uns segundos.
import { useEffect, useState } from 'react'

export interface Fala {
  quem: string
  texto: string
}

const OUVINTES = new Set<(f: Fala | null) => void>()
let relogio = 0

/** mostra uma fala (a seguinte substitui a anterior) */
/** quem está a falar e até quando (performance.now(), ms): o maxilar mexe enquanto diz a frase */
const AGORA = { quem: '', ate: 0 }
export function dizer(quem: string, texto: string, segundos = 3.8) {
  clearTimeout(relogio)
  AGORA.quem = quem
  AGORA.ate = performance.now() + Math.min(segundos, 0.4 + texto.length * 0.065) * 1000
  OUVINTES.forEach((f) => f({ quem, texto }))
  relogio = window.setTimeout(() => OUVINTES.forEach((f) => f(null)), segundos * 1000)
}

/** se esta personagem está a dizer a frase agora (para a boca mexer) */
export function aFalar(quem: string) {
  return AGORA.quem === quem && performance.now() < AGORA.ate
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
