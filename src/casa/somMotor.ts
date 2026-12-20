// O motor do som da Residência: um só AudioContext para tudo (passos, ambiente, porrada, ganza, vozes), com o volume
// geral e o silêncio (tecla M ou o altifalante no canto) guardados no browser. O contexto só nasce depois de uma
// tecla, clique ou toque (os browsers não deixam tocar nada antes); até lá, tudo o que pede som fica calado.
//
// Também sabe quantas paredes há entre quem ouve e quem faz o som (oclusao): o que vem de outra divisão chega
// abafado (filtro passa-baixo e mais baixo), o que está na mesma divisão ou à vista chega limpo.
import { useSyncExternalStore } from 'react'
import { divisaoEm } from './planta'

// ---------- volume e silêncio (guardados no browser) ----------
const CHAVE = 'residencia-som'
export const SOM = { volume: 0.8, mudo: false }
try {
  const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Partial<typeof SOM> | null
  if (g && typeof g.volume === 'number' && g.volume >= 0 && g.volume <= 1) SOM.volume = g.volume
  if (g && typeof g.mudo === 'boolean') SOM.mudo = g.mudo
} catch {
  // sem localStorage (janela privada, bloqueado...): fica o que está por omissão
}

const OUVINTES = new Set<() => void>()
let versao = 0
function mudou() {
  versao++
  try {
    localStorage.setItem(CHAVE, JSON.stringify(SOM))
  } catch {
    // não deu para guardar: vale só para esta visita
  }
  aplicarMestre()
  OUVINTES.forEach((f) => f())
}
export function porVolume(v: number) {
  SOM.volume = Math.max(0, Math.min(1, v))
  if (SOM.volume > 0.01) SOM.mudo = false
  mudou()
}
export function alternarMudo() {
  SOM.mudo = !SOM.mudo
  if (!SOM.mudo && SOM.volume < 0.05) SOM.volume = 0.5
  mudou()
}
/** o volume geral e o silêncio, para o React (o botão do altifalante) */
export function useSom() {
  useSyncExternalStore(
    (f) => {
      OUVINTES.add(f)
      return () => {
        OUVINTES.delete(f)
      }
    },
    () => versao,
  )
  return SOM
}
/** o ganho geral: o volume a subir em curva (o ouvido sente-o assim mais certinho) e 0 em silêncio */
export const ganhoMestre = () => (SOM.mudo ? 0 : SOM.volume * SOM.volume)

// ---------- o contexto ----------
let ctx: AudioContext | null = null
let mestre: GainNode | null = null
const AO_ARRANCAR = new Set<(c: AudioContext) => void>()

/** o browser já deixa tocar? (sem uma tecla ou um clique antes, não deixa) */
export function podeTocar() {
  if (typeof navigator !== 'undefined' && 'userActivation' in navigator) return navigator.userActivation.hasBeenActive
  return true
}

function criar() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  const c = new AC({ latencyHint: 'interactive' })
  mestre = c.createGain()
  // um limitador no fim: com muitos sons ao mesmo tempo (porrada, ganza, rádio) nada estoura
  const lim = c.createDynamicsCompressor()
  lim.threshold.value = -4
  lim.knee.value = 2
  lim.ratio.value = 16
  lim.attack.value = 0.002
  lim.release.value = 0.18
  mestre.connect(lim).connect(c.destination)
  mestre.gain.value = ganhoMestre()
  ctx = c
  AO_ARRANCAR.forEach((f) => f(c))
  return c
}

/** o contexto (nasce e acorda aqui, se o browser já deixar); null antes da primeira tecla, clique ou toque */
export function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    if (!podeTocar()) return null
    if (!criar()) return null
  }
  if (ctx!.state === 'suspended') void ctx!.resume().catch(() => {})
  return ctx
}
/** a entrada geral (o volume e o limitador): todos os sons ligam-se aqui e não ao destination */
export function saida(c: BaseAudioContext): AudioNode {
  return c === ctx && mestre ? mestre : c.destination
}
/** quem precisa de montar coisas assim que houver som (o ambiente) */
export function aoArrancar(f: (c: AudioContext) => void) {
  AO_ARRANCAR.add(f)
  if (ctx) f(ctx)
  return () => void AO_ARRANCAR.delete(f)
}
function aplicarMestre() {
  if (ctx && mestre) mestre.gain.setTargetAtTime(ganhoMestre(), ctx.currentTime, 0.04)
}

if (typeof window !== 'undefined') {
  // o primeiro gesto acorda o som (e cada gesto volta a acordá-lo, se o sistema o tiver suspendido)
  const acordar = () => void audio()
  for (const ev of ['pointerdown', 'keydown', 'touchend', 'click'] as const) addEventListener(ev, acordar, { capture: true, passive: true })
  // M: silêncio / som (não conta quando se escreve numa caixa de texto)
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    const alvo = e.target as HTMLElement | null
    if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable)) return
    alternarMudo()
  })
}

// ---------- ruído (um bocado de ruído branco por contexto, para tudo o que sopra, raspa ou chia) ----------
const RUIDOS = new WeakMap<BaseAudioContext, AudioBuffer>()
export function ruido(c: BaseAudioContext) {
  let b = RUIDOS.get(c)
  if (!b) {
    b = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    RUIDOS.set(c, b)
  }
  return b
}
/** uma fonte de ruído branco a começar num ponto ao calhas */
export function fonteRuido(c: BaseAudioContext) {
  const s = c.createBufferSource()
  s.buffer = ruido(c)
  s.loop = true
  // cada um começa num sítio diferente do ruído (senão os estalos saíam todos iguais, como uma metralhadora)
  const comecar = s.start.bind(s)
  s.start = (quando = 0, desde?: number, dur?: number) => (dur === undefined ? comecar(quando, desde ?? Math.random() * 1.9) : comecar(quando, desde ?? Math.random() * 1.9, dur))
  return s
}

// ---------- paredes entre quem ouve e o som ----------
/** o que tapa o som: caixas no chão [x0, z0, x1, z1, de baixo, ...] e quanto tapa cada uma (parede 1; portas e
 *  vidros menos). As portas mexem-se: se a de baixo for muito alta (100), a porta está aberta e não tapa. O Ambiente
 *  enche isto com as paredes, as portas e as janelas. */
export const TAPA_SOM: { caixas: { c: readonly number[]; peso: number }[] } = { caixas: [] }

/** quanto tapa o som entre dois pontos no chão: 0 à vista, 1 por cada parede (portas fechadas e vidros contam menos) */
export function oclusao(ax: number, az: number, bx: number, bz: number) {
  // na mesma divisão ouve-se direto (os móveis não contam)
  const da = divisaoEm(ax, az)
  if (da && da === divisaoEm(bx, bz)) return 0
  const dx = bx - ax
  const dz = bz - az
  let total = 0
  for (const { c, peso } of TAPA_SOM.caixas) {
    if ((c[4] ?? -1) > 0.3) continue
    // o segmento corta a caixa? (método das lajes)
    let t0 = 0
    let t1 = 1
    let falha = false
    for (const [p, d, lo, hi] of [
      [ax, dx, c[0], c[2]],
      [az, dz, c[1], c[3]],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) falha = true
      } else {
        let a = (lo - p) / d
        let b = (hi - p) / d
        if (a > b) [a, b] = [b, a]
        t0 = Math.max(t0, a)
        t1 = Math.min(t1, b)
      }
      if (falha || t0 > t1) {
        falha = true
        break
      }
    }
    if (!falha) total += peso
  }
  return total
}
/** de oclusão para o filtro: frequência de corte (Hz) e ganho */
export function abafamento(o: number) {
  return { corte: Math.min(18000, 16000 / (1 + 14 * o)), ganho: 1 / (1 + 1.2 * o) }
}

// ---------- quem está onde (para abafar as vozes e os sons das personagens) ----------
type Onde = () => { x: number; z: number } | null
/** onde está cada personagem (pelo nome com que fala); null = é quem joga (ouve-se sempre limpo) */
export const ONDE = new Map<string, Onde>()
/** onde está quem ouve (a cabeça de quem joga): o Ambiente mantém isto em dia */
export const OUVIDO = { x: 0, z: 0 }

/** o abafamento do som de uma personagem agora (1 e sem filtro, se não se sabe onde está) */
export function abafamentoDe(quem: string | undefined) {
  const p = quem ? ONDE.get(quem)?.() : null
  if (!p) return { corte: 18000, ganho: 1, o: 0 }
  const o = oclusao(OUVIDO.x, OUVIDO.z, p.x, p.z)
  return { ...abafamento(o), o }
}
/** uma entrada para os sons de uma personagem: passa por um filtro que abafa conforme as paredes pelo meio
 *  (fica fixo enquanto o som dura, que são sons curtos) */
export function saidaDe(c: AudioContext, quem?: string): AudioNode {
  const a = abafamentoDe(quem)
  if (a.o === 0) return saida(c)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = a.corte
  lp.Q.value = 0.5
  const g = c.createGain()
  g.gain.value = a.ganho
  lp.connect(g).connect(saida(c))
  return lp
}

// ---------- vozes gravadas (<audio>) que passam pelo motor ----------
interface Voz {
  quem: string
  vol: number
  lp: BiquadFilterNode
  g: GainNode
}
const VOZES = new Map<HTMLAudioElement, Voz>()
/** liga um <audio> ao motor (filtro e volume de quem fala). Sem contexto ainda, acerta só o volume do <audio> */
export function prepararVoz(a: HTMLAudioElement, quem: string, vol: number) {
  const c = audio()
  if (!c) {
    a.volume = Math.max(0, Math.min(1, vol * ganhoMestre()))
    return
  }
  let v = VOZES.get(a)
  if (!v) {
    let fonte: MediaElementAudioSourceNode
    try {
      fonte = c.createMediaElementSource(a)
    } catch {
      a.volume = Math.max(0, Math.min(1, vol * ganhoMestre()))
      return
    }
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 0.5
    const g = c.createGain()
    fonte.connect(lp).connect(g).connect(saida(c))
    v = { quem, vol, lp, g }
    VOZES.set(a, v)
  }
  v.quem = quem
  v.vol = vol
  a.volume = 1
  const ab = abafamentoDe(quem)
  v.lp.frequency.value = ab.corte
  v.g.gain.value = vol * ab.ganho
}
/** a cada frame (Ambiente): as vozes a tocar acompanham quem fala e quem ouve (passar uma porta, fechá-la...) */
export function atualizarVozes() {
  if (!ctx) return
  for (const [a, v] of VOZES) {
    if (a.paused) continue
    const ab = abafamentoDe(v.quem)
    v.lp.frequency.setTargetAtTime(ab.corte, ctx.currentTime, 0.08)
    v.g.gain.setTargetAtTime(v.vol * ab.ganho, ctx.currentTime, 0.08)
  }
}
