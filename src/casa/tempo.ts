// O relógio da Residência: começa à hora a que se entra (a do relógio de quem joga) e anda depressa, um dia em 24
// minutos (uma hora de jogo por minuto). Não se guarda nada: cada visita volta à hora verdadeira.
// Daqui saem o céu e as luzes (Ceu.tsx), a hora de deitar do Personaije, a hora da câmara da garagem e os grilos.
// ?hora=HH (ou HH:MM) começa a essa hora; ?parado deixa o relógio parado (para as capturas).
import { useSyncExternalStore } from 'react'
import { escurecer } from './transicao'

const q = new URLSearchParams(location.search)
/** horas de jogo por segundo verdadeiro (24 h em 24 min) */
const ESCALA = 1 / 60
const PARADO = q.has('parado')

/** a hora de partida: a de ?hora, ou a de agora */
function horaInicial() {
  const h = q.get('hora')
  if (h) {
    const [hh, mm] = h.split(':').map(Number)
    if (Number.isFinite(hh)) return ((hh + (Number.isFinite(mm) ? mm / 60 : 0)) % 24 + 24) % 24
  }
  const d = new Date()
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}

const H0 = horaInicial()
/** o dia em que se entrou, à meia-noite (para a data da câmara) */
const DIA0 = (() => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
})()
const agora = () => performance.now() / 1000
const T0 = agora()
/** horas saltadas (dormir até de manhã) */
let salto = 0

/** horas de jogo desde a meia-noite do dia em que se entrou (passa das 24 nos dias seguintes) */
export const horasJogo = () => H0 + salto + (PARADO ? 0 : (agora() - T0) * ESCALA)
/** a hora do dia (0 a 24, com fração) */
export const hora = () => ((horasJogo() % 24) + 24) % 24

/** a data e a hora de jogo (para a câmara da garagem) */
export function dataJogo() {
  return new Date(DIA0.getTime() + horasJogo() * 3600 * 1000)
}

/** "23:40" */
export function horaTexto(h = hora()) {
  const m = Math.floor(h * 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** o Personaije está na cama: da meia-noite às 7h30 */
export const horaDeDormir = (h = hora()) => h < 7.5
/** de noite (para dormir até de manhã na cama do Soneca): das 20h às 7h30 */
export const deNoite = (h = hora()) => h >= 20 || h < 7.5
const suave = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** quanto é de noite para os sons (0 de dia, 1 das 21h às 6h, a passar devagar ao anoitecer e de manhã cedo) */
export const escuro = (h = hora()) => (h >= 12 ? suave(h, 19.3, 21) : 1 - suave(h, 6, 7.4))
/** a hora em que se acorda */
export const MANHA = 7.5

/** salta para a próxima vez que forem `h` horas (sempre para a frente) */
export function saltarPara(h: number) {
  const d = (((h - hora()) % 24) + 24) % 24
  salto += d
  mudou()
}

let aDormir = false
/** o Soneca adormeceu na cama de noite: fecha-se a cortina, passa a noite e acorda às 7h30 */
export function dormirAteDeManha() {
  if (aDormir || !deNoite()) return false
  aDormir = true
  escurecer(1.1, 1.4, 1.2)
  setTimeout(() => {
    saltarPara(MANHA)
    aDormir = false
  }, 1500)
  return true
}

// ---------- para o React (o relógio no canto): muda a cada minuto de jogo, um segundo verdadeiro ----------
const OUVINTES = new Set<() => void>()
let texto = horaTexto()
function mudou() {
  const t = horaTexto()
  if (t === texto) return
  texto = t
  OUVINTES.forEach((f) => f())
}
let relogio = 0
/** a hora como "HH:MM", para mostrar */
export function useHoraTexto() {
  return useSyncExternalStore(
    (f) => {
      OUVINTES.add(f)
      if (!relogio) relogio = window.setInterval(mudou, 250)
      return () => {
        OUVINTES.delete(f)
        if (!OUVINTES.size) {
          clearInterval(relogio)
          relogio = 0
        }
      }
    },
    () => texto,
  )
}

if (import.meta.env.DEV) (window as unknown as { __tempo: unknown }).__tempo = { hora, horaTexto, saltarPara, dataJogo }
