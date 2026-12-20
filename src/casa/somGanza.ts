// Os sons da ganza: o isqueiro a acender (duas faíscas que falham, a chama e a ganza a pegar) e o bafo (o ar a ser
// puxado pela boca). São feitos aqui, sem ficheiros (somSintese.ts: ruído e osciladores filtrados), uma vez, num
// contexto fora de linha (não precisa de tecla nem clique) e depois tocam-se como se fossem gravações.
//
// O isqueiro dura ~1,9 s e está acertado com o gesto de acender do Soneca (contado a partir de quando acende):
// faíscas aos 0,1 s e 0,4 s, a chama pega aos 0,72 s e a ganza arde entre 1,15 s e 1,85 s.
// O bafo é o puxar forte do início (~0,4 s) e depois um troço que dá a volta sem se notar enquanto se segura a
// tecla; ao largar, desvanece.
import { audio, saidaDe } from './somMotor'
import { BAFO_LACO, gravarBafo, gravarIsqueiro } from './somSintese'

/** quem faz estes sons (para chegarem abafados de outra divisão) */
const SONECA = 'Rei Soneca'

let isqueiro: AudioBuffer | null = null
let bafo: AudioBuffer | null = null
let aCarregar = false

/** faz os dois sons (pode chamar-se várias vezes: só os faz da primeira) */
export function precarregarGanza() {
  if (aCarregar || typeof OfflineAudioContext === 'undefined') return
  aCarregar = true
  gravarIsqueiro()
    .then((b) => (isqueiro = b))
    .catch(() => (isqueiro = null))
  gravarBafo()
    .then((b) => (bafo = b))
    .catch(() => (bafo = null))
}

/** o isqueiro a acender a ganza, com o volume dado (0..1); null se não deu (ainda não está feito, o browser não
 * deixa...). parar() corta-o (por exemplo, se o Soneca se levantar a meio) */
export function acenderAmostra(volume: number): { parar: () => void } | null {
  precarregarGanza()
  const v = Math.max(0, Math.min(1, volume))
  if (!isqueiro || v <= 0.01) return null
  const c = audio()
  if (!c) return null
  const s = c.createBufferSource()
  s.buffer = isqueiro
  const g = c.createGain()
  g.gain.value = v
  s.connect(g).connect(saidaDe(c, SONECA))
  s.start()
  let parado = false
  return {
    parar: () => {
      if (parado) return
      parado = true
      g.gain.setTargetAtTime(0, c.currentTime, 0.02)
      s.stop(c.currentTime + 0.15)
    },
  }
}

/** o bafo: o ar a ser puxado. Como o puxar() de sons.ts: nivel(0..1) sobe com a força (mais alto e um pouco mais
 * agudo), parar() desvanece e acaba. null se não deu (ainda não está feito, sem Web Audio, o browser não deixa...) */
export function puxarAmostra(volume: number): { nivel: (x: number) => void; parar: () => void } | null {
  precarregarGanza()
  const v = Math.max(0, Math.min(1, volume))
  if (!bafo || v <= 0.01) return null
  const c = audio()
  if (!c) return null
  const s = c.createBufferSource()
  s.buffer = bafo
  s.loop = true
  s.loopStart = BAFO_LACO[0]
  s.loopEnd = Math.min(BAFO_LACO[1], bafo.duration)
  const g = c.createGain()
  g.gain.value = 0.55 * v
  s.connect(g).connect(saidaDe(c, SONECA))
  s.start()
  let parado = false
  return {
    nivel: (x: number) => {
      if (parado) return
      const n = Math.max(0, Math.min(1, x))
      g.gain.setTargetAtTime((0.55 + 0.45 * n) * v, c.currentTime, 0.1)
      s.playbackRate.setTargetAtTime(0.97 + 0.06 * n, c.currentTime, 0.1)
    },
    parar: () => {
      if (parado) return
      parado = true
      g.gain.setTargetAtTime(0, c.currentTime, 0.08)
      s.stop(c.currentTime + 0.5)
    },
  }
}
