// Todos os sons feitos na hora, sem ficheiros (Web Audio): os passos em cada chão, a porrada, o isqueiro e o bafo,
// os latidos do Simão e o ambiente (trânsito ao longe, pássaros, a bola na TV, o rádio lo-fi da garagem, o zumbido da
// casa e do frigorífico). Nada disto vem de gravações: é ruído e osciladores filtrados, com números escolhidos à mão.
//
// Cada som toca num contexto qualquer (o de verdade ou um fora de linha, para gravar e medir) e liga-se a `out`, a
// partir do instante t (s, no relógio do contexto).
import { fonteRuido } from './somMotor'

type Ctx = BaseAudioContext
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const escolher = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]

// ---------- peças ----------
function filtro(c: Ctx, tipo: BiquadFilterType, f: number, q = 0.707) {
  const b = c.createBiquadFilter()
  b.type = tipo
  b.frequency.value = f
  b.Q.value = q
  return b
}
function ganho(c: Ctx, v = 0) {
  const g = c.createGain()
  g.gain.value = v
  return g
}
/** envelope rápido: sobe até `pico` em `ataque` s e cai (exponencial) até ao silêncio em `fim` s */
function env(p: AudioParam, t: number, pico: number, ataque: number, fim: number) {
  p.setValueAtTime(0.0001, t)
  p.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque)
  p.exponentialRampToValueAtTime(0.0001, t + fim)
}
/** um estouro de ruído filtrado: fonte → filtro → envelope → out */
function estouro(c: Ctx, out: AudioNode, t: number, tipo: BiquadFilterType, f: number, q: number, pico: number, ataque: number, fim: number) {
  const s = fonteRuido(c)
  const fl = filtro(c, tipo, f, q)
  const g = ganho(c)
  env(g.gain, t, pico, ataque, fim)
  s.connect(fl).connect(g).connect(out)
  s.start(t)
  s.stop(t + fim + 0.02)
  return fl
}
/** um baque: seno que cai de tom (o corpo do som) */
function baque(c: Ctx, out: AudioNode, t: number, f0: number, f1: number, queda: number, pico: number, fim: number, tipo: OscillatorType = 'sine') {
  const o = c.createOscillator()
  o.type = tipo
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(f1, t + queda)
  const g = ganho(c)
  env(g.gain, t, pico, 0.003, fim)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + fim + 0.02)
}
/** um trem de estalidos num só ruído: picos curtinhos nos instantes dados (grão, faíscas, estalos, palmas) */
function estalidos(c: Ctx, out: AudioNode, tempos: number[], picos: number | number[], dur: number, tipo: BiquadFilterType, f: number, q = 0.8) {
  if (!tempos.length) return
  const ts = [...tempos].sort((a, b) => a - b)
  const s = fonteRuido(c)
  const fl = filtro(c, tipo, f, q)
  const g = ganho(c)
  let ultimo = -1
  ts.forEach((t, i) => {
    if (t < ultimo + 0.0015) return
    const p = Array.isArray(picos) ? picos[i % picos.length] : picos
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(p, t + 0.0007)
    g.gain.linearRampToValueAtTime(0, t + dur)
    ultimo = t + dur
  })
  s.connect(fl).connect(g).connect(out)
  s.start(ts[0])
  s.stop(ultimo + 0.05)
}

// ---------- passos ----------
export type Superficie = 'madeira' | 'ladrilho' | 'barro' | 'pedra' | 'cimento' | 'asfalto' | 'tapete'
interface PerfilPasso {
  /** o estalo do sapato: banda (Hz), largura e quanto dura */
  f: number
  q: number
  decai: number
  /** o corpo (o chão a ressoar): quanto e em que tom */
  corpo: number
  fc: number
  /** areia e brita a ranger debaixo da sola (0..1) */
  grao: number
  /** estalido seco de chão duro (0..1) */
  brilho: number
  nivel: number
}
const PASSOS: Record<Superficie, PerfilPasso> = {
  madeira: { f: 620, q: 1.4, decai: 0.075, corpo: 0.7, fc: 92, grao: 0, brilho: 0.1, nivel: 0.95 },
  ladrilho: { f: 2500, q: 1.2, decai: 0.04, corpo: 0.35, fc: 140, grao: 0.05, brilho: 0.8, nivel: 0.8 },
  barro: { f: 1600, q: 1.0, decai: 0.045, corpo: 0.5, fc: 120, grao: 0.25, brilho: 0.4, nivel: 0.8 },
  pedra: { f: 1900, q: 0.8, decai: 0.05, corpo: 0.45, fc: 105, grao: 0.8, brilho: 0.5, nivel: 0.85 },
  cimento: { f: 1400, q: 0.8, decai: 0.055, corpo: 0.5, fc: 96, grao: 0.55, brilho: 0.3, nivel: 0.85 },
  asfalto: { f: 1050, q: 0.7, decai: 0.065, corpo: 0.4, fc: 82, grao: 1, brilho: 0.15, nivel: 0.8 },
  tapete: { f: 420, q: 0.7, decai: 0.05, corpo: 0.35, fc: 72, grao: 0, brilho: 0, nivel: 0.5 },
}
/** um passo (calcanhar e ponta do pé). forca 0..1: a andar devagar ~0,4, a correr ~0,9 */
export function passo(c: Ctx, out: AudioNode, t: number, sup: Superficie, forca: number) {
  const p = PASSOS[sup]
  const v = 3 * p.nivel * (0.45 + 0.55 * forca) * rnd(0.85, 1.12)
  const golpe = (t0: number, k: number) => {
    estouro(c, out, t0, 'bandpass', p.f * rnd(0.85, 1.18), p.q, 0.42 * v * k, 0.002, p.decai * (0.8 + 0.4 * k))
    baque(c, out, t0, p.fc * rnd(0.9, 1.1), p.fc * 0.6, 0.05, 0.22 * p.corpo * v * k, 0.07 + 0.03 * p.corpo)
    if (p.brilho > 0) estouro(c, out, t0, 'highpass', 4500, 0.7, 0.16 * p.brilho * v * k, 0.0008, 0.012)
    if (p.grao > 0) {
      const n = Math.round(3 + 7 * p.grao)
      const ts = Array.from({ length: n }, () => t0 + rnd(0, 0.07 + 0.03 * forca))
      estalidos(c, out, ts, Array.from({ length: n }, () => 0.09 * p.grao * v * k * rnd(0.3, 1)), 0.005, 'highpass', 2800)
    }
  }
  golpe(t, 1)
  // a ponta do pé, um bocadinho depois e mais fraca (a correr chega mais depressa)
  golpe(t + rnd(0.045, 0.075) - 0.025 * forca, 0.5)
  // a madeira às vezes range
  if (sup === 'madeira' && Math.random() < 0.08) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    const f = rnd(170, 240)
    o.frequency.setValueAtTime(f, t + 0.03)
    o.frequency.linearRampToValueAtTime(f * rnd(1.2, 1.5), t + 0.2)
    const bp = filtro(c, 'bandpass', rnd(900, 1300), 5)
    const g = ganho(c)
    g.gain.setValueAtTime(0, t + 0.03)
    g.gain.linearRampToValueAtTime(0.05 * v, t + 0.08)
    g.gain.linearRampToValueAtTime(0, t + 0.22)
    o.connect(bp).connect(g).connect(out)
    o.start(t + 0.03)
    o.stop(t + 0.25)
  }
}

// ---------- à porrada ----------
/** soco que entra: o baque no corpo, o estalo da pele e o esmagar por baixo (forca 0..1) */
export function soco(c: Ctx, out: AudioNode, t: number, forca: number) {
  baque(c, out, t, 150 + 50 * forca, 46, 0.12, 0.42 + 0.26 * forca, 0.2 + 0.12 * forca)
  estouro(c, out, t, 'bandpass', 1500 + 800 * (1 - forca), 0.9, 0.45 + 0.25 * forca, 0.0015, 0.065)
  estouro(c, out, t + 0.004, 'lowpass', 520, 0.8, 0.3 + 0.25 * forca, 0.003, 0.12 + 0.06 * forca)
  estouro(c, out, t, 'highpass', 4200, 0.7, 0.28, 0.0006, 0.01)
}
/** soco na guarda: abafado, nos antebraços, com o roçar da roupa */
export function defesa(c: Ctx, out: AudioNode, t: number) {
  estouro(c, out, t, 'lowpass', 650, 0.7, 0.9, 0.003, 0.11)
  baque(c, out, t, 95, 58, 0.08, 0.5, 0.12)
  estouro(c, out, t + 0.008, 'bandpass', 3000, 0.7, 0.25, 0.004, 0.06)
}
/** o assobio do braço que corta o ar (soco falhado, esquiva) */
export function assobio(c: Ctx, out: AudioNode, t: number, forca = 1) {
  const d = 0.2 + 0.06 * forca
  for (const [f0, f1, f2, q, pico] of [
    [380, 1900, 700, 1.6, 0.75],
    [1500, 4200, 2200, 1.2, 0.18],
  ] as const) {
    const s = fonteRuido(c)
    const bp = filtro(c, 'bandpass', f0, q)
    bp.frequency.setValueAtTime(f0, t)
    bp.frequency.exponentialRampToValueAtTime(f1, t + d * 0.42)
    bp.frequency.exponentialRampToValueAtTime(f2, t + d)
    const g = ganho(c)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(pico * forca, t + d * 0.4)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    s.connect(bp).connect(g).connect(out)
    s.start(t)
    s.stop(t + d + 0.02)
  }
}
/** o corpo a cair no alcatrão (K.O.): o baque grande, um ressalto e a roupa a arrastar */
export function queda(c: Ctx, out: AudioNode, t: number) {
  baque(c, out, t, 78, 32, 0.3, 0.6, 0.45)
  estouro(c, out, t, 'lowpass', 280, 0.8, 0.5, 0.004, 0.28)
  estouro(c, out, t, 'bandpass', 1300, 0.8, 0.3, 0.002, 0.05)
  baque(c, out, t + 0.14, 62, 36, 0.15, 0.38, 0.2)
  estouro(c, out, t + 0.14, 'lowpass', 400, 0.8, 0.3, 0.003, 0.12)
  // o arrastar
  const s = fonteRuido(c)
  const bp = filtro(c, 'bandpass', 900, 0.6)
  bp.frequency.setValueAtTime(1200, t + 0.12)
  bp.frequency.exponentialRampToValueAtTime(500, t + 0.6)
  const g = ganho(c)
  g.gain.setValueAtTime(0, t + 0.1)
  g.gain.linearRampToValueAtTime(0.1, t + 0.18)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65)
  s.connect(bp).connect(g).connect(out)
  s.start(t + 0.1)
  s.stop(t + 0.7)
}
/** o sino do ringue: n badaladas (parciais de sino, desafinadas entre si, e a pancada do martelo) */
export function sino(c: Ctx, out: AudioNode, t0: number, n = 1) {
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 0.34
    const f = 880
    for (const [r, a, d] of [
      [1, 0.24, 1.7],
      [1.0035, 0.12, 1.5],
      [2.41, 0.12, 1.0],
      [3.95, 0.06, 0.65],
      [5.6, 0.035, 0.4],
      [0.5, 0.05, 1.2],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = f * r
      const g = ganho(c)
      env(g.gain, t, a, 0.002, d)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + d + 0.02)
    }
    estouro(c, out, t, 'highpass', 2500, 0.7, 0.18, 0.0005, 0.012)
  }
}
/** os vizinhos na rua: 'viva' (a ronda começa: vivas, palmas e um assobio) ou 'oh' (alguém caiu) */
export function multidao(c: Ctx, out: AudioNode, t: number, tipo: 'viva' | 'oh' = 'viva') {
  const dur = tipo === 'viva' ? 2.6 : 1.9
  const vogais = tipo === 'viva' ? [700, 1150, 520, 1800, 820, 2400] : [480, 820, 430, 760, 560, 1000]
  for (let i = 0; i < 6; i++) {
    const s = fonteRuido(c)
    const bp = filtro(c, 'bandpass', vogais[i] * rnd(0.9, 1.1), rnd(4, 7))
    if (tipo === 'oh') bp.frequency.exponentialRampToValueAtTime(vogais[i] * 0.8, t + dur)
    const g = ganho(c)
    // cada voz com o seu ondular (não gritam todos ao mesmo tempo)
    const curva = new Float32Array(24)
    for (let k = 0; k < curva.length; k++) {
      const x = k / (curva.length - 1)
      const forma = tipo === 'viva' ? Math.min(1, x / 0.12) * Math.pow(1 - x, 1.3) : Math.min(1, x / 0.08) * Math.pow(1 - x, 1.8)
      curva[k] = 0.55 * forma * rnd(0.55, 1)
    }
    const t1 = t + rnd(0, 0.15)
    g.gain.setValueAtTime(0, t1)
    g.gain.setValueCurveAtTime(curva, t1 + 0.001, dur)
    s.connect(bp).connect(g).connect(out)
    s.start(t1)
    s.stop(t1 + dur + 0.05)
  }
  if (tipo === 'viva') {
    // palmas
    const n = 34
    const ts = Array.from({ length: n }, () => t + 0.15 + Math.pow(Math.random(), 1.3) * 1.9)
    estalidos(c, out, ts, Array.from({ length: n }, () => rnd(0.12, 0.3)), 0.018, 'bandpass', 1700, 0.9)
    // um assobio
    const o = c.createOscillator()
    const tw = t + rnd(0.25, 0.5)
    o.frequency.setValueAtTime(2100, tw)
    o.frequency.exponentialRampToValueAtTime(2900, tw + 0.18)
    o.frequency.exponentialRampToValueAtTime(2300, tw + 0.55)
    const g = ganho(c)
    g.gain.setValueAtTime(0, tw)
    g.gain.linearRampToValueAtTime(0.05, tw + 0.05)
    g.gain.setValueAtTime(0.05, tw + 0.45)
    g.gain.linearRampToValueAtTime(0, tw + 0.6)
    o.connect(g).connect(out)
    o.start(tw)
    o.stop(tw + 0.65)
  }
}

// ---------- a ganza: o isqueiro e o bafo (feitos fora de linha, uma vez, em AudioBuffer) ----------
const TAXA = 44100
function offline(seg: number, canais = 1) {
  return new OfflineAudioContext(canais, Math.ceil(seg * TAXA), TAXA)
}
/** uma faísca do isqueiro: o polegar na rodinha (a raspar aos solavancos) e as faíscas */
function faisca(c: Ctx, out: AudioNode, t: number, forte = 1) {
  const ts: number[] = []
  let x = t
  for (let i = 0; i < 8; i++) {
    ts.push(x)
    x += rnd(0.005, 0.009)
  }
  estalidos(c, out, ts, ts.map(() => rnd(0.25, 0.5) * forte), 0.004, 'bandpass', 3300, 1.4)
  estouro(c, out, t, 'bandpass', 3000, 1.2, 0.12 * forte, 0.004, 0.06)
  baque(c, out, t, 900, 480, 0.015, 0.1 * forte, 0.03)
  const fa = Array.from({ length: 6 }, () => x + rnd(0, 0.035))
  estalidos(c, out, fa, fa.map(() => rnd(0.15, 0.4) * forte), 0.0025, 'highpass', 6000)
}
/** o isqueiro a acender a ganza (1,95 s): faíscas que falham aos 0,1 s e 0,4 s, a chama pega aos 0,72 s e a ganza
 *  arde (e o Soneca puxa para a acender) de 1,15 s a 1,85 s */
export async function gravarIsqueiro() {
  const c = offline(1.95)
  const out = c.destination
  faisca(c, out, 0.1, 1.2)
  faisca(c, out, 0.4, 1.35)
  faisca(c, out, 0.66, 1.35)
  // a chama: o "fuuu" de pegar e depois o gás a arder, a tremer
  const pega = 0.72
  const fim = 1.86
  const s = fonteRuido(c)
  const lp = filtro(c, 'lowpass', 900, 0.6)
  const g = ganho(c)
  g.gain.setValueAtTime(0, pega)
  g.gain.linearRampToValueAtTime(0.8, pega + 0.025)
  g.gain.exponentialRampToValueAtTime(0.22, pega + 0.2)
  g.gain.setValueAtTime(0.22, fim - 0.04)
  g.gain.linearRampToValueAtTime(0, fim)
  s.connect(lp).connect(g).connect(out)
  s.start(pega)
  s.stop(fim + 0.02)
  const s2 = fonteRuido(c)
  const bp = filtro(c, 'bandpass', 1500, 0.45)
  const g2 = ganho(c)
  g2.gain.setValueAtTime(0, pega)
  g2.gain.linearRampToValueAtTime(0.17, pega + 0.04)
  g2.gain.setValueAtTime(0.17, fim - 0.05)
  g2.gain.linearRampToValueAtTime(0, fim)
  const tremer = c.createOscillator()
  tremer.frequency.value = 7.5
  const tg = ganho(c, 0.05)
  tremer.connect(tg).connect(g2.gain)
  tremer.start(pega)
  tremer.stop(fim)
  s2.connect(bp).connect(g2).connect(out)
  s2.start(pega)
  s2.stop(fim + 0.02)
  // a ganza a pegar: o papel a estalar e a chiar, e o ar a ser puxado
  const arde0 = 1.15
  const ts: number[] = []
  for (let x = arde0; x < fim; x += rnd(0.012, 0.05)) ts.push(x)
  estalidos(c, out, ts, ts.map(() => rnd(0.1, 0.38)), 0.003, 'highpass', 2600)
  const s3 = fonteRuido(c)
  const bp3 = filtro(c, 'bandpass', 4800, 0.8)
  const g3 = ganho(c)
  g3.gain.setValueAtTime(0, arde0)
  g3.gain.linearRampToValueAtTime(0.11, arde0 + 0.15)
  g3.gain.setValueAtTime(0.11, fim - 0.08)
  g3.gain.linearRampToValueAtTime(0, fim + 0.05)
  s3.connect(bp3).connect(g3).connect(out)
  s3.start(arde0)
  s3.stop(fim + 0.08)
  const s4 = fonteRuido(c)
  const bp4 = filtro(c, 'bandpass', 1150, 0.9)
  const g4 = ganho(c)
  g4.gain.setValueAtTime(0, arde0)
  g4.gain.linearRampToValueAtTime(0.15, arde0 + 0.2)
  g4.gain.linearRampToValueAtTime(0.08, fim)
  g4.gain.linearRampToValueAtTime(0, fim + 0.06)
  s4.connect(bp4).connect(g4).connect(out)
  s4.start(arde0)
  s4.stop(fim + 0.08)
  return c.startRendering()
}

/** o troço do bafo que dá a volta enquanto se segura (s) */
export const BAFO_LACO: [number, number] = [0.38, 0.74]
/** o bafo (1 s): o puxar forte do início (até ~0,36 s) e depois o ar a passar, sempre igual, com a emenda do laço
 *  (0,38 s a 0,74 s) feita para não se notar */
export async function gravarBafo() {
  const DUR = 1.0
  // canal 0: o ar a passar (estacionário); canal 1: o golpe do início
  const c = offline(DUR + 0.1, 2)
  const junta = c.createChannelMerger(2)
  junta.connect(c.destination)
  const ar = ganho(c, 1)
  ar.connect(junta, 0, 0)
  for (const [tipo, f, q, v] of [
    ['bandpass', 1100, 0.9, 0.55],
    ['bandpass', 2500, 1.3, 0.32],
    ['highpass', 4800, 0.7, 0.12],
    ['lowpass', 320, 0.7, 0.25],
  ] as const) {
    const s = fonteRuido(c)
    const fl = filtro(c, tipo, f, q)
    s.connect(fl).connect(ganho(c, v)).connect(ar)
    s.start(0)
    s.stop(DUR + 0.1)
  }
  const golpe = ganho(c, 0)
  golpe.connect(junta, 0, 1)
  const s = fonteRuido(c)
  const fl = filtro(c, 'bandpass', 1600, 0.7)
  golpe.gain.setValueAtTime(0, 0)
  golpe.gain.linearRampToValueAtTime(1, 0.06)
  golpe.gain.setValueAtTime(1, 0.2)
  golpe.gain.linearRampToValueAtTime(0, 0.35)
  s.connect(fl).connect(golpe)
  s.start(0)
  s.stop(0.4)
  const r = await c.startRendering()
  const a = r.getChannelData(0)
  const b = r.getChannelData(1)
  const n = Math.ceil(DUR * TAXA)
  const A = Math.round(BAFO_LACO[0] * TAXA)
  const B = Math.round(BAFO_LACO[1] * TAXA)
  const F = Math.round(0.08 * TAXA)
  // a emenda: no fim do laço, o ar vai passando para o que estava antes do começo (as duas pontas ficam iguais)
  const e = Float32Array.from(a.subarray(0, n))
  for (let i = 0; i < F; i++) {
    const w = i / F
    e[B - F + i] = a[B - F + i] * Math.sqrt(1 - w) + a[A - F + i] * Math.sqrt(w)
  }
  const outB = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: TAXA })
  const o = outB.getChannelData(0)
  for (let i = 0; i < n; i++) {
    const t = i / TAXA
    const entra = Math.min(1, t / 0.03)
    const sai = t > BAFO_LACO[1] + 0.02 ? Math.max(0, 1 - (t - BAFO_LACO[1] - 0.02) / 0.2) : 1
    o[i] = (0.75 * e[i] * entra + 0.45 * b[i]) * sai
  }
  // o mesmo nível de sempre (~-18 LUFS no troço que se repete)
  let soma = 0
  for (let i = A; i < B; i++) soma += o[i] * o[i]
  const k = 0.13 / Math.sqrt(soma / (B - A))
  for (let i = 0; i < n; i++) o[i] *= k
  return outB
}

// ---------- o Simão ----------
/** n latidos de salsicha (graves para o tamanho dele) */
export function latir(c: Ctx, out: AudioNode, t0: number, n = 1, forca = 1) {
  let t = t0
  for (let i = 0; i < n; i++) {
    const f = rnd(430, 520)
    const d = rnd(0.12, 0.17)
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f, t)
    o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.03)
    o.frequency.exponentialRampToValueAtTime(f * 0.78, t + d)
    const g = ganho(c)
    env(g.gain, t, 0.7 * forca, 0.006, d)
    const corpo = ganho(c, 1)
    o.connect(g)
    for (const [ff, q, v] of [
      [1000, 3, 1],
      [2300, 4, 0.45],
      [600, 2, 0.5],
    ] as const)
      g.connect(filtro(c, 'bandpass', ff * rnd(0.95, 1.05), q)).connect(ganho(c, v)).connect(corpo)
    corpo.connect(out)
    o.start(t)
    o.stop(t + d + 0.02)
    estouro(c, out, t, 'bandpass', 1500, 1, 0.16 * forca, 0.004, d * 0.8)
    t += d + rnd(0.13, 0.28)
  }
}
/** o choramingar (Hmmm...): agudo, a ondular */
export function ganir(c: Ctx, out: AudioNode, t: number, dur = 0.7) {
  const o = c.createOscillator()
  const f = rnd(720, 820)
  o.frequency.setValueAtTime(f, t)
  o.frequency.linearRampToValueAtTime(f * 1.25, t + dur * 0.4)
  o.frequency.linearRampToValueAtTime(f * 0.92, t + dur)
  const vib = c.createOscillator()
  vib.frequency.value = 6
  const vg = ganho(c, 18)
  vib.connect(vg).connect(o.frequency)
  const g = ganho(c)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.12, t + 0.08)
  g.gain.setValueAtTime(0.12, t + dur * 0.7)
  g.gain.linearRampToValueAtTime(0, t + dur)
  o.connect(filtro(c, 'bandpass', 950, 2)).connect(g).connect(out)
  o.start(t)
  vib.start(t)
  o.stop(t + dur + 0.02)
  vib.stop(t + dur + 0.02)
}
/** as unhas na porta */
export function arranhar(c: Ctx, out: AudioNode, t: number) {
  let x = t
  for (let i = 0; i < 5; i++) {
    const s = fonteRuido(c)
    const bp = filtro(c, 'bandpass', rnd(2000, 3200), 1.1)
    const g = ganho(c)
    const d = rnd(0.07, 0.12)
    g.gain.setValueAtTime(0, x)
    g.gain.linearRampToValueAtTime(0.14, x + d * 0.3)
    g.gain.linearRampToValueAtTime(0, x + d)
    s.connect(bp).connect(g).connect(out)
    s.start(x)
    s.stop(x + d + 0.02)
    x += d + rnd(0.04, 0.1)
  }
}

// ---------- ambiente: camadas contínuas (montam-se uma vez e ficam a tocar) ----------
export interface Camada {
  parar: () => void
}
function continuo(c: Ctx, out: AudioNode, tipo: BiquadFilterType, f: number, q: number, v: number, t: number) {
  const s = fonteRuido(c)
  const fl = filtro(c, tipo, f, q)
  const g = ganho(c, v)
  s.connect(fl).connect(g).connect(out)
  s.start(t)
  return { s, fl, g }
}
/** o trânsito ao longe: o ronco grave da cidade, a ondular devagar, e o chiar dos pneus muito ao longe */
export function trafego(c: Ctx, out: AudioNode, t = c.currentTime): Camada {
  const a = continuo(c, out, 'lowpass', 260, 0.6, 0.55, t)
  const lp2 = filtro(c, 'lowpass', 260, 0.6)
  a.fl.disconnect()
  a.fl.connect(lp2).connect(a.g)
  const b = continuo(c, out, 'bandpass', 850, 0.5, 0.05, t)
  const lfo = c.createOscillator()
  lfo.frequency.value = 0.07
  const lg = ganho(c, 0.2)
  lfo.connect(lg).connect(a.g.gain)
  lfo.start(t)
  return {
    parar: () => {
      for (const x of [a.s, b.s, lfo]) x.stop()
    },
  }
}
/** um carro a passar na rua ao longe (da esquerda para a direita ou ao contrário) */
export function carro(c: Ctx, out: AudioNode, t: number) {
  const d = rnd(4, 7)
  const m = t + d * rnd(0.4, 0.6)
  const lado = Math.random() < 0.5 ? -1 : 1
  const pan = c.createStereoPanner()
  pan.pan.setValueAtTime(-0.8 * lado, t)
  pan.pan.linearRampToValueAtTime(0.8 * lado, t + d)
  const g = ganho(c)
  const pico = rnd(0.12, 0.3)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(pico * 0.3, m - d * 0.25)
  g.gain.linearRampToValueAtTime(pico, m)
  g.gain.linearRampToValueAtTime(pico * 0.3, m + d * 0.25)
  g.gain.linearRampToValueAtTime(0, t + d)
  g.connect(filtro(c, 'lowpass', 2200, 0.6)).connect(pan).connect(out)
  const s = fonteRuido(c)
  const bp = filtro(c, 'bandpass', 500, 0.8)
  bp.frequency.setValueAtTime(450, t)
  bp.frequency.linearRampToValueAtTime(900, m)
  bp.frequency.linearRampToValueAtTime(420, t + d)
  s.connect(bp).connect(g)
  s.start(t)
  s.stop(t + d + 0.05)
  // o motor (com o tom a descer quando passa: efeito Doppler)
  const o = c.createOscillator()
  o.type = 'sawtooth'
  const f = rnd(48, 75)
  o.frequency.setValueAtTime(f * 1.05, t)
  o.frequency.setValueAtTime(f * 1.05, m - 0.4)
  o.frequency.linearRampToValueAtTime(f * 0.94, m + 0.4)
  const og = ganho(c, 0.35)
  o.connect(filtro(c, 'lowpass', 280, 0.7)).connect(og).connect(g)
  o.start(t)
  o.stop(t + d + 0.05)
}
/** marca carros a passar entre t0 e t1 (um a cada 5 a 16 s); devolve até quando ficou marcado */
export function agendarCarros(c: Ctx, out: AudioNode, t0: number, t1: number, prox: { t: number }) {
  if (prox.t < t0) prox.t = t0 + rnd(1, 6)
  while (prox.t < t1) {
    carro(c, out, prox.t)
    prox.t += rnd(5, 16)
  }
}
/** um pássaro a cantar: piu-piu, um trinado ou um assobio de melro */
export function passaro(c: Ctx, out: AudioNode, t: number) {
  const pan = c.createStereoPanner()
  pan.pan.value = rnd(-0.85, 0.85)
  const g = ganho(c, 0)
  const o = c.createOscillator()
  g.connect(pan).connect(out)
  o.connect(g)
  const v = rnd(0.05, 0.11)
  const tipo = escolher(['piu', 'piu', 'trinado', 'melro'] as const)
  let x = t
  if (tipo === 'piu') {
    const f = rnd(3000, 4400)
    const n = 2 + Math.floor(Math.random() * 3)
    for (let i = 0; i < n; i++) {
      o.frequency.setValueAtTime(f, x)
      o.frequency.exponentialRampToValueAtTime(f * 1.18, x + 0.05)
      g.gain.setValueAtTime(0, x)
      g.gain.linearRampToValueAtTime(v, x + 0.012)
      g.gain.linearRampToValueAtTime(0, x + 0.065)
      x += rnd(0.1, 0.16)
    }
  } else if (tipo === 'trinado') {
    const f = rnd(3800, 5200)
    const n = 8 + Math.floor(Math.random() * 7)
    for (let i = 0; i < n; i++) {
      o.frequency.setValueAtTime(f * (1 - i * 0.012), x)
      o.frequency.linearRampToValueAtTime(f * (1 - i * 0.012) * 0.88, x + 0.03)
      g.gain.setValueAtTime(0, x)
      g.gain.linearRampToValueAtTime(v * 0.8, x + 0.006)
      g.gain.linearRampToValueAtTime(0, x + 0.035)
      x += 0.05
    }
  } else {
    const n = 3 + Math.floor(Math.random() * 3)
    let f = rnd(1800, 2600)
    for (let i = 0; i < n; i++) {
      const d = rnd(0.1, 0.2)
      const f2 = f * rnd(0.8, 1.3)
      o.frequency.setValueAtTime(f, x)
      o.frequency.exponentialRampToValueAtTime(f2, x + d)
      g.gain.setValueAtTime(0, x)
      g.gain.linearRampToValueAtTime(v, x + 0.02)
      g.gain.linearRampToValueAtTime(0, x + d)
      x += d + rnd(0.03, 0.08)
      f = f2 * rnd(0.85, 1.15)
    }
  }
  o.start(t)
  o.stop(x + 0.05)
}
export function agendarPassaros(c: Ctx, out: AudioNode, t0: number, t1: number, prox: { t: number }) {
  if (prox.t < t0) prox.t = t0 + rnd(0.3, 2.5)
  while (prox.t < t1) {
    passaro(c, out, prox.t)
    prox.t += Math.random() < 0.3 ? rnd(0.4, 1) : rnd(1.8, 6)
  }
}
/** o zumbido baixinho de uma casa por dentro (o ar parado, a cidade lá fora a atravessar as paredes) */
export function somDeSala(c: Ctx, out: AudioNode, t = c.currentTime): Camada {
  const a = continuo(c, out, 'lowpass', 150, 0.6, 0.32, t)
  const b = continuo(c, out, 'bandpass', 2500, 0.4, 0.006, t)
  return { parar: () => [a.s, b.s].forEach((s) => s.stop()) }
}
/** o frigorífico a trabalhar: o motor a 100 Hz e o ventilador */
export function frigorifico(c: Ctx, out: AudioNode, t = c.currentTime): Camada {
  const os = [100, 200, 300].map((f, i) => {
    const o = c.createOscillator()
    o.frequency.value = f
    o.connect(ganho(c, [0.05, 0.018, 0.008][i])).connect(out)
    o.start(t)
    return o
  })
  const r = continuo(c, out, 'lowpass', 120, 0.7, 0.12, t)
  return { parar: () => [...os, r.s].forEach((s) => s.stop()) }
}

// ---------- a bola na TV: o relato (uma voz que não diz nada mas soa a relato) e o estádio ----------
const VOGAIS: [number, number, number][] = [
  [750, 1250, 2600],
  [500, 1800, 2500],
  [320, 2200, 2900],
  [480, 850, 2500],
  [360, 760, 2400],
]
export interface TV extends Camada {
  /** marca o relato entre t0 e t1 */
  agendar: (t0: number, t1: number) => void
  /** golo! o estádio levanta-se e o relator grita */
  golo: () => void
}
export function televisao(c: Ctx, out: AudioNode, t = c.currentTime): TV {
  // o altifalante da TV: sem graves nem agudos
  const tv = filtro(c, 'highpass', 190, 0.7)
  const tv2 = filtro(c, 'lowpass', 5200, 0.7)
  tv.connect(tv2).connect(out)
  // a voz: dente de serra (as cordas vocais) por três formantes que mudam a cada sílaba
  const voz = c.createOscillator()
  voz.type = 'sawtooth'
  voz.frequency.value = 125
  const silaba = ganho(c, 0)
  const fs = [0, 1, 2].map((i) => {
    const bp = filtro(c, 'bandpass', VOGAIS[0][i], [7, 9, 12][i])
    voz.connect(bp).connect(ganho(c, [1, 0.55, 0.25][i] * 0.45)).connect(silaba)
    return bp
  })
  silaba.connect(tv)
  voz.start(t)
  // o estádio
  const est = continuo(c, tv, 'bandpass', 700, 0.6, 0.2, t)
  const est2 = continuo(c, tv, 'bandpass', 1800, 0.8, 0.06, t)
  const ondular = c.createOscillator()
  ondular.frequency.value = 0.11
  const og = ganho(c, 0.07)
  ondular.connect(og).connect(est.g.gain)
  ondular.start(t)
  let ate = t
  let excitado = 0
  const agendar = (t0: number, t1: number) => {
    let x = Math.max(ate, t0)
    while (x < t1) {
      // uma frase: palavras de 1 a 4 sílabas, o tom a descer ao longo da frase
      const palavras = 3 + Math.floor(Math.random() * 6)
      const ex = excitado > 0 ? 1 : Math.random() < 0.15 ? 0.5 : 0
      let f0 = (130 + 40 * ex) * rnd(0.95, 1.08)
      for (let p = 0; p < palavras; p++) {
        const n = 1 + Math.floor(Math.random() * 4)
        for (let s = 0; s < n; s++) {
          const d = rnd(0.09, 0.17) * (1 - 0.2 * ex)
          const v = VOGAIS[Math.floor(Math.random() * VOGAIS.length)]
          fs.forEach((bp, i) => bp.frequency.setTargetAtTime(v[i] * rnd(0.93, 1.07), x, 0.015))
          voz.frequency.setTargetAtTime(f0 * (s === 0 ? 1.08 : 1) * rnd(0.97, 1.03), x, 0.03)
          silaba.gain.setTargetAtTime(rnd(0.7, 1), x, 0.012)
          silaba.gain.setTargetAtTime(0.08, x + d * 0.75, 0.015)
          x += d
          f0 *= 0.985
        }
        x += rnd(0.04, 0.16)
      }
      silaba.gain.setTargetAtTime(0, x, 0.02)
      x += rnd(0.35, 1.3)
      excitado = Math.max(0, excitado - 1)
    }
    ate = x
  }
  return {
    agendar,
    golo: () => {
      const t0 = c.currentTime + 0.05
      est.g.gain.cancelScheduledValues(t0)
      est.g.gain.setTargetAtTime(0.75, t0, 0.15)
      est.g.gain.setTargetAtTime(0.2, t0 + 2.2, 0.9)
      est2.g.gain.setTargetAtTime(0.25, t0, 0.15)
      est2.g.gain.setTargetAtTime(0.06, t0 + 2.2, 0.9)
      // "GOOOOOLO!": um ó comprido e agudo
      voz.frequency.cancelScheduledValues(t0)
      silaba.gain.cancelScheduledValues(t0)
      fs.forEach((bp, i) => {
        bp.frequency.cancelScheduledValues(t0)
        bp.frequency.setTargetAtTime(VOGAIS[3][i], t0, 0.02)
      })
      voz.frequency.setTargetAtTime(230, t0, 0.05)
      voz.frequency.setTargetAtTime(200, t0 + 1.2, 0.2)
      silaba.gain.setTargetAtTime(1, t0, 0.02)
      silaba.gain.setTargetAtTime(0, t0 + 1.8, 0.08)
      ate = t0 + 2.3
      excitado = 2
    },
    parar: () => [voz, est.s, est2.s, ondular].forEach((s) => s.stop()),
  }
}

// ---------- o rádio da garagem: um lo-fi feito aqui (acordes, baixo, bateria, melodia e o chiar do vinil) ----------
/** gerador de números ao calhas com semente (o lo-fi sai sempre igual) */
function semente(s: number) {
  return () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
/** o laço do rádio (8 compassos a 76 bpm, ~25 s, mono a 22 kHz): Ré m9 · Sol 13 · Dó maj9 · Lá m7, duas vezes */
export async function gravarLofi() {
  const SR = 22050
  const bpm = 76
  const tempo = 60 / bpm
  const compasso = tempo * 4
  const L = compasso * 8
  const CAUDA = 2.5
  const c = new OfflineAudioContext(1, Math.ceil((L + CAUDA) * SR), SR)
  const r = semente(1977)
  const mix = ganho(c, 1)
  mix.connect(filtro(c, 'lowpass', 7000, 0.6)).connect(c.destination)
  const ACORDES = [
    [50, 53, 57, 60, 64],
    [43, 53, 59, 64, 69],
    [48, 52, 55, 59, 62],
    [45, 55, 60, 64, 67],
  ]
  const piano = (m: number, t: number, v: number, d = 1.9) => {
    for (const [mult, a] of [
      [1, 1],
      [2.001, 0.18],
      [3.002, 0.05],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = hz(m) * mult * (1 + (r() - 0.5) * 0.002)
      const g = ganho(c)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(v * a, t + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d / mult)
      o.connect(g).connect(mix)
      o.start(t)
      o.stop(t + d + 0.05)
    }
  }
  const baixo = (m: number, t: number, d: number) => {
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.value = hz(m)
    const g = ganho(c)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.32, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(filtro(c, 'lowpass', 500, 0.7)).connect(g).connect(mix)
    o.start(t)
    o.stop(t + d + 0.05)
  }
  const bombo = (t: number) => baque(c, mix, t, 115, 42, 0.09, 0.55, 0.32)
  const tarola = (t: number, v = 1) => {
    estouro(c, mix, t, 'bandpass', 1800, 0.7, 0.32 * v, 0.002, 0.14)
    baque(c, mix, t, 190, 160, 0.05, 0.14 * v, 0.08)
  }
  const prato = (t: number, v: number) => estouro(c, mix, t, 'highpass', 6500, 0.7, v, 0.001, 0.035)
  const ESCALA = [62, 65, 67, 69, 72, 74, 77]
  // a melodia: uma frase de dois compassos, e outra parecida na segunda volta
  const frase = Array.from({ length: 6 }, () => ({ b: Math.floor(r() * 16) / 2, n: Math.floor(r() * ESCALA.length) })).sort((a, b) => a.b - b.b)
  for (let k = 0; k < 8; k++) {
    const t0 = k * compasso
    const ac = ACORDES[k % 4]
    ac.forEach((m, i) => piano(m, t0 + i * 0.012, 0.05))
    ac.slice(1).forEach((m) => piano(m, t0 + tempo * 2.5, 0.03, 1.2))
    const raiz = ac[0] >= 48 ? ac[0] - 12 : ac[0]
    baixo(raiz, t0, tempo * 1.6)
    baixo(raiz, t0 + tempo * 2, tempo * 0.7)
    baixo(raiz + 7, t0 + tempo * 2.75, tempo * 1.1)
    // bateria (as colcheias ímpares atrasadas: o balanço)
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * (tempo / 2) + (i % 2 ? tempo * 0.12 : 0)
      if (i === 0 || i === 5 || (i === 3 && k % 2 === 1)) bombo(t)
      if (i === 2 || i === 6) tarola(t)
      prato(t, i % 2 ? 0.05 : 0.08)
    }
    if (k % 2 === 0) {
      for (const nota of frase) {
        const t = t0 + nota.b * tempo
        const m = ESCALA[(nota.n + (k >= 4 ? (nota.b > 4 ? 2 : 0) : 0)) % ESCALA.length]
        const o = c.createOscillator()
        o.type = 'triangle'
        o.frequency.value = hz(m)
        const vib = c.createOscillator()
        vib.frequency.value = 5
        const vg = ganho(c, hz(m) * 0.004)
        vib.connect(vg).connect(o.frequency)
        const g = ganho(c)
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.07, t + 0.03)
        g.gain.exponentialRampToValueAtTime(0.0001, t + tempo * 1.3)
        o.connect(filtro(c, 'lowpass', 2200, 0.7)).connect(g).connect(mix)
        o.start(t)
        vib.start(t)
        o.stop(t + tempo * 1.4)
        vib.stop(t + tempo * 1.4)
      }
    }
  }
  // o vinil: estalidos e um chiar baixinho
  const ts: number[] = []
  for (let x = r() * 0.2; x < L + CAUDA; x += 0.02 + r() * 0.25) ts.push(x)
  estalidos(c, mix, ts, ts.map(() => 0.04 + r() * 0.12), 0.002, 'highpass', 1800)
  const ch = continuo(c, mix, 'bandpass', 3000, 0.5, 0.018, 0)
  ch.s.stop(L + CAUDA)
  const b = await c.startRendering()
  // a cauda (as notas que ainda soam depois do fim) volta a entrar no princípio: o laço não tem emenda
  const d = b.getChannelData(0)
  const n = Math.round(L * SR)
  const laco = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR })
  const o = laco.getChannelData(0)
  o.set(d.subarray(0, n))
  for (let i = n; i < d.length; i++) o[i - n] += d[i]
  let pico = 0
  for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(o[i]))
  for (let i = 0; i < n; i++) o[i] *= 0.8 / pico
  return laco
}
/** o altifalante pequeno do rádio: corta graves e agudos e satura um bocadinho */
export function altifalanteRadio(c: Ctx) {
  const sat = c.createWaveShaper()
  const curva = new Float32Array(1024)
  for (let i = 0; i < curva.length; i++) {
    const x = (i / (curva.length - 1)) * 2 - 1
    curva[i] = Math.tanh(1.8 * x) / Math.tanh(1.8)
  }
  sat.curve = curva
  const hp = filtro(c, 'highpass', 230, 0.8)
  const lp = filtro(c, 'lowpass', 3400, 0.8)
  const pk = c.createBiquadFilter()
  pk.type = 'peaking'
  pk.frequency.value = 1300
  pk.gain.value = 4
  pk.Q.value = 0.9
  sat.connect(hp).connect(pk).connect(lp)
  return { entrada: sat as AudioNode, saida: lp as AudioNode }
}
