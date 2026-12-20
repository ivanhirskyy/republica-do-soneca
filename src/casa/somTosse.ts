// A tosse gravada (já cortada e com o volume acertado), um pouco mais aguda ou mais grave de cada vez. Com mais de
// uma amostra na lista, calha uma ao calhas e nunca a mesma duas vezes seguidas. Cada tosse é uma cópia do <audio>
// carregado, para poderem tossir dois ao mesmo tempo sem se cortarem.

import { abafamentoDe, ganhoMestre } from './somMotor'

const FICHEIROS = ['sons/tosse-2.mp3']

let amostras: HTMLAudioElement[] = []
let ultima = -1
/** a última tentativa de tocar foi recusada (o browser ainda não deixa: falta uma tecla ou um clique) */
let recusada = false

/** carrega as duas tosses (pode chamar-se várias vezes: só carrega da primeira) */
export function precarregarTosse() {
  if (amostras.length || typeof Audio === 'undefined') return
  amostras = FICHEIROS.map((f) => {
    const a = new Audio(import.meta.env.BASE_URL + f)
    a.preload = 'auto'
    a.load()
    return a
  })
}

/** o browser deixa tocar? (sem uma tecla ou um clique antes, não deixa) */
function podeTocar() {
  if (typeof navigator !== 'undefined' && 'userActivation' in navigator) return navigator.userActivation.hasBeenActive
  return true
}

/** toca uma tosse ao calhas com o volume dado (0..1); false se não deu (ainda não carregou, o browser não deixa...) */
export function tossirAmostra(volume: number): boolean {
  precarregarTosse()
  const v = Math.max(0, Math.min(1, volume))
  if (v <= 0.01 || !podeTocar()) return false
  // as que já carregaram (e não deram erro)
  const prontas = amostras.map((_, i) => i).filter((i) => !amostras[i].error && amostras[i].readyState >= 2)
  if (!prontas.length) return false
  const escolhas = prontas.length > 1 ? prontas.filter((i) => i !== ultima) : prontas
  const i = escolhas[Math.floor(Math.random() * escolhas.length)]
  const a = amostras[i].cloneNode(true) as HTMLAudioElement
  // o volume geral (e o silêncio, M) e, se for de outra divisão, mais baixinho
  a.volume = Math.min(1, v * ganhoMestre() * abafamentoDe('Rei Soneca').ganho)
  // a variar o ritmo muda também o tom (como numa fita): cada tosse sai um bocadinho diferente
  a.preservesPitch = false
  a.playbackRate = 0.94 + Math.random() * 0.12
  try {
    a.play().then(
      () => (recusada = false),
      () => (recusada = true),
    )
  } catch {
    return false
  }
  ultima = i
  // o play() só diz mais tarde se o browser recusou: aqui conta a tentativa anterior (se essa foi recusada, esta
  // também deve ser, e quem chama toca a tosse feita na hora)
  return !recusada
}
