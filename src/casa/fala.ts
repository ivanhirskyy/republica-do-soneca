// Falas das personagens da casa: aparecem em legenda no fundo do ecrã durante uns segundos.
import { useEffect, useState } from 'react'
import { prepararVoz } from './somMotor'

export interface Fala {
  quem: string
  texto: string
}

const OUVINTES = new Set<(f: Fala | null) => void>()
let relogio = 0

/** mostra uma fala (a seguinte substitui a anterior) */
/** quem está a falar e até quando (performance.now(), ms): o maxilar mexe enquanto diz a frase */
const AGORA = { quem: '', ate: 0 }
/** quem quer saber de cada fala logo que é dita (o Ambiente: os latidos do Simão, o golo na TV...) */
export const AO_DIZER = new Set<(quem: string, texto: string) => void>()
export function dizer(quem: string, texto: string, segundos = 3.8) {
  clearTimeout(relogio)
  AGORA.quem = quem
  AGORA.ate = performance.now() + Math.min(segundos, 0.4 + texto.length * 0.065) * 1000
  OUVINTES.forEach((f) => f({ quem, texto }))
  AO_DIZER.forEach((f) => f(quem, texto))
  relogio = window.setTimeout(() => OUVINTES.forEach((f) => f(null)), segundos * 1000)
}

// vozes gravadas (curtas, em public/sons): um <audio> por ficheiro, carregado logo à partida
const SONS = new Map<string, HTMLAudioElement>()
function som(url: string) {
  let a = SONS.get(url)
  if (!a) {
    a = new Audio(url)
    a.preload = 'auto'
    SONS.set(url, a)
  }
  return a
}
export const precarregar = (url: string) => void som(url)
/** toca uma voz gravada (volume 0–1); se o browser ainda não deixar tocar som, fica só a legenda. Passa pelo motor
 *  do som: com o volume geral e, se quem fala (por omissão, quem disse a última fala) estiver noutra divisão, abafada
 *  pelas paredes (mais baixa e sem agudos); na mesma divisão ou à vista, limpa */
export function tocar(url: string, volume = 1, quem = AGORA.quem) {
  const a = som(url)
  prepararVoz(a, quem, Math.max(0, Math.min(1, volume)))
  a.currentTime = 0
  a.play().catch(() => {})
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
