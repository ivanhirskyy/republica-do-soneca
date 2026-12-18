// Os sons gravados da ganza: o isqueiro a acender (duas faíscas que falham, a chama e a ganza a pegar) e o bafo
// (o ar a ser puxado pela boca). Já vêm cortados, limpos e com o mesmo volume (~-18 LUFS, abaixo da tosse).
//
// O isqueiro dura ~1,9 s e está acertado com o gesto de acender do Soneca (contado a partir de quando acende):
// faíscas aos 0,1 s e 0,4 s, a chama pega aos 0,72 s e a ganza arde entre 1,15 s e 1,85 s.
// O bafo é o puxar forte do início (~0,4 s) e depois um troço que dá a volta sem se notar enquanto se segura a
// tecla; ao largar, desvanece. Faz-se com Web Audio (o <audio> não sabe repetir só um bocado).

const ISQUEIRO = 'sons/isqueiro.mp3'
const BAFO = 'sons/bafo.mp3'
/** o troço do bafo que se repete enquanto se segura (s): a emenda está preparada no próprio ficheiro */
const LACO_INICIO = 0.38
const LACO_FIM = 0.74

let isqueiro: HTMLAudioElement | null = null
let bafo: AudioBuffer | null = null
let aCarregar = false
let ctx: AudioContext | null = null

/** carrega os dois sons (pode chamar-se várias vezes: só carrega da primeira) */
export function precarregarGanza() {
  if (aCarregar) return
  aCarregar = true
  if (typeof Audio !== 'undefined') {
    isqueiro = new Audio(import.meta.env.BASE_URL + ISQUEIRO)
    isqueiro.preload = 'auto'
    isqueiro.load()
  }
  // o bafo descodifica-se já (num contexto fora de linha, que não precisa de tecla nem clique)
  if (typeof OfflineAudioContext === 'undefined' || typeof fetch === 'undefined') return
  fetch(import.meta.env.BASE_URL + BAFO)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((dados) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(dados))
    .then((b) => (bafo = b))
    .catch(() => (bafo = null))
}

/** o browser deixa tocar? (sem uma tecla ou um clique antes, não deixa) */
function podeTocar() {
  if (typeof navigator !== 'undefined' && 'userActivation' in navigator) return navigator.userActivation.hasBeenActive
  return true
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** o isqueiro a acender a ganza, com o volume dado (0..1); null se não deu (ainda não carregou, o browser não
 * deixa...). parar() corta-o (por exemplo, se o Soneca se levantar a meio) */
export function acenderAmostra(volume: number): { parar: () => void } | null {
  precarregarGanza()
  const v = Math.max(0, Math.min(1, volume))
  if (!isqueiro || isqueiro.error || isqueiro.readyState < 2 || v <= 0.01 || !podeTocar()) return null
  const a = isqueiro.cloneNode(true) as HTMLAudioElement
  a.volume = v
  try {
    a.play().catch(() => {})
  } catch {
    return null
  }
  return {
    parar: () => {
      a.pause()
      a.currentTime = 0
    },
  }
}

/** o bafo: o ar a ser puxado. Como o puxar() de sons.ts: nivel(0..1) sobe com a força (mais alto e um pouco mais
 * agudo), parar() desvanece e acaba. null se não deu (ainda não carregou, sem Web Audio, o browser não deixa...) */
export function puxarAmostra(volume: number): { nivel: (x: number) => void; parar: () => void } | null {
  precarregarGanza()
  const v = Math.max(0, Math.min(1, volume))
  if (!bafo || v <= 0.01 || !podeTocar()) return null
  const c = audio()
  if (!c) return null
  const s = c.createBufferSource()
  s.buffer = bafo
  s.loop = true
  s.loopStart = LACO_INICIO
  s.loopEnd = Math.min(LACO_FIM, bafo.duration)
  const g = c.createGain()
  g.gain.value = 0.55 * v
  s.connect(g).connect(c.destination)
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
