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
