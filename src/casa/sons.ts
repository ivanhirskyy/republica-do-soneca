// Sons feitos na hora (Web Audio, sem ficheiros): o chiar da ganza a ser puxada (com a brasa a estalar) e a tosse.
// O contexto só arranca depois de uma tecla ou clique (os browsers não deixam antes).

let ctx: AudioContext | null = null
let ruido: AudioBuffer | null = null
function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  if (!ruido) {
    ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = ruido.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return ctx
}
function fonteRuido(c: AudioContext) {
  const s = c.createBufferSource()
  s.buffer = ruido
  s.loop = true
  s.loopStart = Math.random()
  return s
}

/** o puxar: ar a passar pelo filtro (chiado) e a brasa a estalar; nivel(0..1) sobe com a força, parar() acaba */
export function puxar(volume = 1) {
  const c = audio()
  if (!c) return { nivel: () => {}, parar: () => {} }
  const s = fonteRuido(c)
  const banda = c.createBiquadFilter()
  banda.type = 'bandpass'
  banda.frequency.value = 1800
  banda.Q.value = 0.9
  const g = c.createGain()
  g.gain.value = 0
  s.connect(banda).connect(g).connect(c.destination)
  s.start()
  // os estalidos da brasa: pedacinhos de ruído agudo, ao acaso
  const estalos = c.createGain()
  estalos.gain.value = 0
  const alto = c.createBiquadFilter()
  alto.type = 'highpass'
  alto.frequency.value = 3500
  alto.connect(estalos).connect(c.destination)
  let n = 0
  let parado = false
  const t0 = c.currentTime
  g.gain.linearRampToValueAtTime(0.05 * volume, t0 + 0.25)
  const tique = setInterval(() => {
    if (parado) return
    if (Math.random() < 0.25 + 0.5 * n) {
      const e = fonteRuido(c)
      const eg = c.createGain()
      const t = c.currentTime + Math.random() * 0.05
      eg.gain.setValueAtTime(0, t)
      eg.gain.linearRampToValueAtTime((0.15 + 0.3 * Math.random()) * volume, t + 0.002)
      eg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03)
      e.connect(eg).connect(alto)
      estalos.gain.value = 0.5 + n
      e.start(t)
      e.stop(t + 0.05)
    }
  }, 60)
  return {
    nivel: (x: number) => {
      n = Math.max(0, Math.min(1, x))
      g.gain.setTargetAtTime((0.04 + 0.1 * n) * volume, c.currentTime, 0.1)
      banda.frequency.setTargetAtTime(1500 + 1500 * n, c.currentTime, 0.1)
    },
    parar: () => {
      if (parado) return
      parado = true
      clearInterval(tique)
      g.gain.setTargetAtTime(0, c.currentTime, 0.05)
      s.stop(c.currentTime + 0.4)
    },
  }
}

/** uma tosse: o estouro de ar (ruído com corpo) e a voz rouca por baixo, com o tom a cair */
function cof(c: AudioContext, t: number, v: number) {
  const s = fonteRuido(c)
  const banda = c.createBiquadFilter()
  banda.type = 'bandpass'
  banda.frequency.setValueAtTime(900 + Math.random() * 400, t)
  banda.frequency.exponentialRampToValueAtTime(420, t + 0.22)
  banda.Q.value = 1.4
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.12 * v, t + 0.08)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
  s.connect(banda).connect(g).connect(c.destination)
  s.start(t)
  s.stop(t + 0.35)
  const o = c.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(150 + Math.random() * 40, t)
  o.frequency.exponentialRampToValueAtTime(95, t + 0.18)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 800
  const og = c.createGain()
  og.gain.setValueAtTime(0.0001, t)
  og.gain.exponentialRampToValueAtTime(0.09 * v, t + 0.015)
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  o.connect(lp).connect(og).connect(c.destination)
  o.start(t)
  o.stop(t + 0.25)
}

/** um ataque de tosse: n tosses seguidas, com uma pausa a meio para recuperar o ar */
export function tossir(n = 7, volume = 1) {
  const c = audio()
  if (!c || volume <= 0.01) return
  let t = c.currentTime + 0.03
  for (let i = 0; i < n; i++) {
    cof(c, t, volume * (1 - i * 0.07))
    t += 0.24 + Math.random() * 0.16 + (i === 3 ? 0.45 : 0)
  }
}

// ---- à porrada (luta.ts) ----
/** um envelope rápido: sobe em `ataque`, cai até `fim` */
function env(c: AudioContext, g: GainNode, t: number, pico: number, ataque: number, fim: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, t + fim)
}
/** soco que entra: o baque grave no corpo e o estalo da pele (forca 0..1) */
export function somSoco(forca = 0.5, volume = 1) {
  const c = audio()
  if (!c || volume <= 0.01) return
  const t = c.currentTime + 0.005
  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(150 + 40 * forca, t)
  o.frequency.exponentialRampToValueAtTime(45, t + 0.14)
  const og = c.createGain()
  env(c, og, t, (0.5 + 0.5 * forca) * volume, 0.004, 0.18 + 0.1 * forca)
  o.connect(og).connect(c.destination)
  o.start(t)
  o.stop(t + 0.35)
  const s = fonteRuido(c)
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 1400 + 900 * (1 - forca)
  f.Q.value = 0.8
  const sg = c.createGain()
  env(c, sg, t, (0.45 + 0.25 * forca) * volume, 0.002, 0.07)
  s.connect(f).connect(sg).connect(c.destination)
  s.start(t)
  s.stop(t + 0.1)
}
/** soco na guarda: abafado, nos antebraços */
export function somDefesa(volume = 1) {
  const c = audio()
  if (!c || volume <= 0.01) return
  const t = c.currentTime + 0.005
  const s = fonteRuido(c)
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 650
  const g = c.createGain()
  env(c, g, t, 0.6 * volume, 0.003, 0.11)
  s.connect(f).connect(g).connect(c.destination)
  s.start(t)
  s.stop(t + 0.15)
  const o = c.createOscillator()
  o.frequency.setValueAtTime(95, t)
  o.frequency.exponentialRampToValueAtTime(60, t + 0.08)
  const og = c.createGain()
  env(c, og, t, 0.3 * volume, 0.003, 0.1)
  o.connect(og).connect(c.destination)
  o.start(t)
  o.stop(t + 0.15)
}
/** soco ao ar (ou esquiva): o assobio do braço */
export function somAr(volume = 1) {
  const c = audio()
  if (!c || volume <= 0.01) return
  const t = c.currentTime + 0.005
  const s = fonteRuido(c)
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 2.2
  f.frequency.setValueAtTime(500, t)
  f.frequency.exponentialRampToValueAtTime(2600, t + 0.16)
  const g = c.createGain()
  env(c, g, t, 0.16 * volume, 0.05, 0.2)
  s.connect(f).connect(g).connect(c.destination)
  s.start(t)
  s.stop(t + 0.25)
}
/** o sino do ringue: n badaladas */
export function somSino(n = 1, volume = 1) {
  const c = audio()
  if (!c || volume <= 0.01) return
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + 0.02 + i * 0.32
    for (const [fr, a] of [
      [1046, 0.28],
      [2093, 0.12],
      [2637, 0.06],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = fr
      const g = c.createGain()
      env(c, g, t, a * volume, 0.003, 1.3)
      o.connect(g).connect(c.destination)
      o.start(t)
      o.stop(t + 1.4)
    }
  }
}
