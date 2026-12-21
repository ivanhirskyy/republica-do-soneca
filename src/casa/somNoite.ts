// Os sons da noite, feitos aqui (Web Audio, sem gravações): o Personaije a ressonar na cama do quarto da mãe e os
// grilos lá fora. O Ambiente.tsx põe-nos no sítio (o ressonar sai da cabeça dele, com as paredes pelo meio) e decide
// quando tocam (tempo.ts).
import { fonteRuido } from './somMotor'

type Ctx = BaseAudioContext
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** um ronco: a inspirar, o palato a vibrar (ruído grave a abrir e fechar ~30 vezes por segundo, com um rosnar por
 *  baixo); uma pausa; e a expirar, um sopro baixinho pelos lábios. Dura uns 3 s. */
export function ressonar(c: Ctx, out: AudioNode, t: number, forca = 1) {
  const fim = t + 3.1
  const g = c.createGain()
  g.gain.value = 0
  g.connect(out)
  // o ruído, filtrado no grave, a passar por um ganho que vibra
  const n = fonteRuido(c)
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = rnd(260, 360)
  bp.Q.value = 0.9
  const vib = c.createGain()
  vib.gain.value = 0.5
  const lfo = c.createOscillator()
  lfo.frequency.value = rnd(26, 34)
  const lfoG = c.createGain()
  lfoG.gain.value = 0.5
  lfo.connect(lfoG).connect(vib.gain)
  n.connect(bp).connect(vib).connect(g)
  // o rosnar: uma onda em dente de serra muito grave, abafada
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(rnd(58, 70), t)
  o.frequency.linearRampToValueAtTime(rnd(48, 56), t + 1.4)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 340
  const oG = c.createGain()
  oG.gain.value = 0.35
  o.connect(lp).connect(oG).connect(vib)
  const v = 0.55 * forca
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(v * 0.6, t + 0.35)
  g.gain.linearRampToValueAtTime(v, t + 0.95)
  g.gain.linearRampToValueAtTime(0, t + 1.45)
  // a expirar: um sopro (pfff) que desce
  const n2 = fonteRuido(c)
  const bp2 = c.createBiquadFilter()
  bp2.type = 'bandpass'
  bp2.Q.value = 1.4
  bp2.frequency.setValueAtTime(1300, t + 1.75)
  bp2.frequency.exponentialRampToValueAtTime(650, t + 2.9)
  const g2 = c.createGain()
  g2.gain.setValueAtTime(0, t)
  g2.gain.setValueAtTime(0, t + 1.75)
  g2.gain.linearRampToValueAtTime(0.16 * forca, t + 1.95)
  g2.gain.linearRampToValueAtTime(0, t + 2.95)
  n2.connect(bp2).connect(g2).connect(out)
  n.start(t)
  n2.start(t)
  lfo.start(t)
  o.start(t)
  for (const s of [n, n2, lfo, o]) s.stop(fim)
}

/** um grilo: dois a quatro cri-cri (cada um com quatro pulsos muito rápidos, a ~4,5 kHz), de um lado qualquer */
export function grilo(c: Ctx, out: AudioNode, t: number) {
  const pan = c.createStereoPanner()
  pan.pan.value = rnd(-0.9, 0.9)
  const g = c.createGain()
  g.gain.value = 0
  const o = c.createOscillator()
  o.frequency.value = rnd(4200, 4900)
  o.connect(g).connect(pan).connect(out)
  const v = rnd(0.012, 0.03)
  const pulsos = 3 + Math.floor(Math.random() * 2)
  let x = t
  const n = 2 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) {
    for (let p = 0; p < pulsos; p++) {
      g.gain.setValueAtTime(0, x)
      g.gain.linearRampToValueAtTime(v, x + 0.004)
      g.gain.linearRampToValueAtTime(0, x + 0.017)
      x += 0.022
    }
    x += rnd(0.14, 0.22)
  }
  o.start(t)
  o.stop(x + 0.05)
}
/** os grilos entre t0 e t1 (há sempre vários, uns por cima dos outros) */
export function agendarGrilos(c: Ctx, out: AudioNode, t0: number, t1: number, prox: { t: number }) {
  if (prox.t < t0) prox.t = t0 + rnd(0.1, 0.8)
  while (prox.t < t1) {
    grilo(c, out, prox.t)
    prox.t += rnd(0.25, 1.1)
  }
}
