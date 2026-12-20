// Só em desenvolvimento (npm run dev): window.__som para ver e medir o som sem o ouvir. __som.estado() dá o volume
// de cada camada agora, a divisão e o chão; __som.gravar(nome) faz o som num contexto fora de linha e devolve-o
// (PCM de 16 bits em base64, mono, 44,1 kHz) para se guardar em WAV e medir o nível.
import { abafamento, oclusao, OUVIDO, SOM } from './somMotor'
import * as X from './somSintese'

const TAXA = 44100
type Fazer = (c: OfflineAudioContext, out: AudioNode) => void | Promise<void>

/** os sons ao volume a que se ouvem no jogo (os passos no seu barramento, a TV a ~3 m, o rádio a ~1,5 m...) */
const DISTANCIA = (ref: number, d: number) => ref / (ref + 1.1 * (Math.max(d, ref) - ref))
function g(c: BaseAudioContext, out: AudioNode, v: number) {
  const n = c.createGain()
  n.gain.value = v
  n.connect(out)
  return n
}
const GRAVACOES: Record<string, { dur: number; fazer: Fazer }> = {}
for (const sup of ['madeira', 'ladrilho', 'barro', 'pedra', 'cimento', 'asfalto', 'tapete'] as const)
  GRAVACOES['passos-' + sup] = {
    dur: 4.6,
    fazer: (c, out) => {
      const b = g(c, out, 0.6)
      // seis a andar e seis a correr
      for (let i = 0; i < 6; i++) X.passo(c, b, 0.1 + i * 0.4, sup, 0.42)
      for (let i = 0; i < 6; i++) X.passo(c, b, 2.6 + i * 0.3, sup, 0.95)
    },
  }
const MAIS: Record<string, { dur: number; fazer: Fazer }> = {
  soco: { dur: 2.2, fazer: (c, out) => [0.2, 0.55, 1.0].forEach((t, i) => X.soco(c, out, t, [0.25, 0.55, 1][i])) },
  defesa: { dur: 1.2, fazer: (c, out) => [0.1, 0.6].forEach((t) => X.defesa(c, out, t)) },
  assobio: { dur: 1.2, fazer: (c, out) => [0.1, 0.6].forEach((t) => X.assobio(c, out, t, 1)) },
  ko: { dur: 2.8, fazer: (c, out) => (X.queda(c, out, 0.1), X.multidao(c, g(c, out, 0.6), 0.18, 'oh')) },
  sino: { dur: 2.6, fazer: (c, out) => X.sino(c, out, 0.05, 3) },
  'multidao-viva': { dur: 3.2, fazer: (c, out) => (X.sino(c, out, 0.05, 1), X.multidao(c, g(c, out, 0.7), 0.05, 'viva')) },
  isqueiro: {
    dur: 2.1,
    fazer: async (c, out) => {
      const s = c.createBufferSource()
      s.buffer = await X.gravarIsqueiro()
      s.connect(out)
      s.start(0.05)
    },
  },
  bafo: {
    dur: 3.3,
    fazer: async (c, out) => {
      // o bafo a segurar ~2,5 s (o laço a dar a volta várias vezes) e a largar
      const b = await X.gravarBafo()
      const s = c.createBufferSource()
      s.buffer = b
      s.loop = true
      s.loopStart = X.BAFO_LACO[0]
      s.loopEnd = X.BAFO_LACO[1]
      const n = g(c, out, 0.55)
      n.gain.setValueAtTime(0.55, 2.6)
      n.gain.setTargetAtTime(0, 2.6, 0.08)
      s.connect(n)
      s.start(0.05)
      s.stop(3.2)
    },
  },
  latidos: {
    dur: 4.5,
    fazer: (c, out) => {
      const n = g(c, out, 0.85 * DISTANCIA(1.5, 2.5))
      X.latir(c, n, 0.1, 2)
      X.ganir(c, n, 1.4, 0.8)
      X.ganir(c, n, 2.5, 0.6)
      X.arranhar(c, n, 3.3)
    },
  },
  rua: {
    dur: 14,
    fazer: (c, out) => {
      X.trafego(c, g(c, out, 0.5), 0)
      X.agendarCarros(c, g(c, out, 0.5), 0, 14, { t: -1 })
      X.agendarPassaros(c, g(c, out, 0.9 * 0.6), 0, 14, { t: -1 })
    },
  },
  patio: {
    dur: 12,
    fazer: (c, out) => {
      const lp = c.createBiquadFilter()
      lp.frequency.value = 2600
      lp.connect(g(c, out, 0.5 * 0.42))
      X.trafego(c, lp, 0)
      X.agendarCarros(c, lp, 0, 12, { t: -1 })
      X.agendarPassaros(c, g(c, out, 0.9), 0, 12, { t: -1 })
    },
  },
  'dentro-cozinha': {
    dur: 8,
    fazer: (c, out) => {
      X.somDeSala(c, g(c, out, 0.3), 0)
      X.frigorifico(c, g(c, out, 0.35 * DISTANCIA(0.8, 1.5)), 0)
      const lp = c.createBiquadFilter()
      lp.frequency.value = 550
      lp.connect(g(c, out, 0.5 * 0.16))
      X.trafego(c, lp, 0)
    },
  },
  'sala-tv': {
    dur: 12,
    fazer: (c, out) => {
      X.somDeSala(c, g(c, out, 0.3), 0)
      const tv = X.televisao(c, g(c, out, 0.85 * DISTANCIA(1.4, 3.2)), 0)
      tv.agendar(0, 6)
    },
  },
  'sala-tv-golo': {
    dur: 5,
    fazer: (c, out) => {
      const tv = X.televisao(c, g(c, out, 0.85 * DISTANCIA(1.4, 3.2)), 0)
      tv.golo()
    },
  },
  'radio-garagem': {
    dur: 26,
    fazer: async (c, out) => {
      X.somDeSala(c, g(c, out, 0.3 * 0.85), 0)
      const s = c.createBufferSource()
      s.buffer = await X.gravarLofi()
      s.loop = true
      const a = X.altifalanteRadio(c)
      s.connect(a.entrada)
      a.saida.connect(g(c, out, 0.45 * DISTANCIA(1.2, 1.6)))
      s.start(0)
    },
  },
  'radio-corredor-abafado': {
    dur: 8,
    fazer: async (c, out) => {
      // o rádio ouvido do quarto do Soneca, com as paredes pelo meio
      const ab = abafamento(oclusao(8.5, 2.5, 12.36, 7.45))
      const s = c.createBufferSource()
      s.buffer = await X.gravarLofi()
      s.loop = true
      const a = X.altifalanteRadio(c)
      const lp = c.createBiquadFilter()
      lp.frequency.value = ab.corte
      s.connect(a.entrada)
      a.saida.connect(lp).connect(g(c, out, 0.45 * ab.ganho * DISTANCIA(1.2, 6.2)))
      s.start(0)
    },
  },
}
Object.assign(GRAVACOES, MAIS)

function base64(d: Float32Array) {
  const pcm = new Int16Array(d.length)
  for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767)))
  const bytes = new Uint8Array(pcm.buffer)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function expor(grafo: () => unknown, estado: () => Record<string, unknown>) {
  const w = window as unknown as { __som: unknown }
  w.__som = {
    nomes: () => Object.keys(GRAVACOES),
    estado: () => {
      const G = grafo() as {
        c: AudioContext
        fora: { g: GainNode; lp: BiquadFilterNode }
        aves: { g: GainNode; lp: BiquadFilterNode }
        dentro: { g: GainNode }
        frigo: { g: GainNode; lp: BiquadFilterNode }
        tv: { g: GainNode; lp: BiquadFilterNode }
        radio: { g: GainNode; lp: BiquadFilterNode; fonte: unknown }
      } | null
      const e = estado()
      const r = (x: number) => Math.round(x * 1000) / 1000
      return {
        ctx: G?.c.state ?? 'sem contexto',
        volume: SOM.volume,
        mudo: SOM.mudo,
        ouvido: [r(OUVIDO.x), r(OUVIDO.z)],
        lugar: e.lugar,
        piso: e.piso,
        passos: e.nPassos,
        vel: r(e.vel as number),
        tvLigada: e.tvLigada,
        ecraTV: !!e.ecra,
        camadas: G && {
          transito: r(G.fora.g.gain.value),
          transitoCorte: Math.round(G.fora.lp.frequency.value),
          passaros: r(G.aves.g.gain.value),
          casa: r(G.dentro.g.gain.value),
          frigorifico: r(G.frigo.g.gain.value),
          frigorificoCorte: Math.round(G.frigo.lp.frequency.value),
          tv: r(G.tv.g.gain.value),
          tvCorte: Math.round(G.tv.lp.frequency.value),
          radio: r(G.radio.g.gain.value),
          radioCorte: Math.round(G.radio.lp.frequency.value),
          radioATocar: !!G.radio.fonte,
        },
      }
    },
    /** faz um som fora de linha e devolve-o em base64 (PCM 16 bits, mono, 44,1 kHz) */
    gravar: async (nome: string) => {
      const x = GRAVACOES[nome]
      if (!x) throw new Error('não há: ' + nome)
      const c = new OfflineAudioContext(1, Math.ceil(x.dur * TAXA), TAXA)
      await x.fazer(c, c.destination)
      const b = await c.startRendering()
      return base64(b.getChannelData(0))
    },
    /** a tosse gravada (para comparar níveis) */
    tosse: async () => {
      const r = await fetch(import.meta.env.BASE_URL + 'sons/tosse-2.mp3')
      const b = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(await r.arrayBuffer())
      return base64(b.getChannelData(0))
    },
  }
}
