// Dentro do Canvas: faz andar a porrada (luta.ts) a cada frame e desenha o que é dela no mundo: o ringue de giz na
// rua (só durante a porrada), o estoiro de cada soco que entra (um clarão branco e estrelinhas brancas e amarelas; na
// guarda, um anel azulado que se abre e umas lascas frias, para se ver logo a diferença) e os passarinhos...
// estrelinhas à volta da cabeça de quem está atordoado. Na câmara lenta do K.O. as faíscas também vão devagar.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { atualizar, LUTA, RINGUE, tempoLuta } from './luta'

function texturaGiz() {
  const n = 512
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')!
  // um círculo feito à mão: traço irregular, com falhas, e duas cruzes onde cada um começa
  x.strokeStyle = 'rgba(245,243,236,0.85)'
  x.lineCap = 'round'
  for (let volta = 0; volta < 2; volta++) {
    x.lineWidth = volta ? 4 : 7
    x.beginPath()
    for (let i = 0; i <= 200; i++) {
      const a = (i / 200) * Math.PI * 2
      const r = n * 0.46 + Math.sin(a * 3 + volta) * 3 + (Math.random() - 0.5) * 3
      const px = n / 2 + Math.cos(a) * r
      const py = n / 2 + Math.sin(a) * r
      if (i === 0) x.moveTo(px, py)
      else x.lineTo(px, py)
    }
    x.stroke()
  }
  for (const s of [-1, 1]) {
    const py = n / 2 + s * n * 0.2
    x.lineWidth = 5
    x.beginPath()
    x.moveTo(n / 2 - 14, py - 14)
    x.lineTo(n / 2 + 14, py + 14)
    x.moveTo(n / 2 + 14, py - 14)
    x.lineTo(n / 2 - 14, py + 14)
    x.stroke()
  }
  // o pó do giz
  for (let i = 0; i < 2500; i++) {
    const a = Math.random() * Math.PI * 2
    const r = n * 0.46 + (Math.random() - 0.5) * 18
    x.fillStyle = `rgba(245,243,236,${Math.random() * 0.25})`
    x.fillRect(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, 2, 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function texturaEstrela() {
  const n = 64
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')!
  x.translate(n / 2, n / 2)
  x.fillStyle = '#fff'
  x.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? n * 0.17 : n * 0.47
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  x.fill()
  return new THREE.CanvasTexture(c)
}

/** um disco suave (o clarão do soco) ou um anel (a guarda), brancos, para tingir */
function texturaRedonda(anel: boolean) {
  const n = 64
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
  if (anel) {
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.62, 'rgba(255,255,255,0)')
    g.addColorStop(0.8, 'rgba(255,255,255,1)')
    g.addColorStop(0.9, 'rgba(255,255,255,0.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
  } else {
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.3, 'rgba(255,255,255,0.7)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
  }
  x.fillStyle = g
  x.fillRect(0, 0, n, n)
  return new THREE.CanvasTexture(c)
}

const N_FAISCAS = 40
const N_CLAROES = 6
/** as cores: o soco que entra é quente, a guarda é fria */
const COR_SOCO = ['#fff6d8', '#ffc93a', '#ff9a2a']
const COR_GUARDA = '#7cc6ff'
export function LutaMotor() {
  const ringue = useRef<THREE.Mesh>(null)
  const giz = useMemo(() => texturaGiz(), [])
  const estrela = useMemo(() => texturaEstrela(), [])
  const faiscas = useMemo(
    () =>
      Array.from({ length: N_FAISCAS }, () => {
        const m = new THREE.SpriteMaterial({ map: estrela, color: '#fff3c4', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        const s = new THREE.Sprite(m)
        s.visible = false
        return { s, m, v: new THREE.Vector3(), vida: 0, max: 1, tam: 0.05 }
      }),
    [estrela],
  )
  const tontas = useMemo(
    () =>
      [0, 1].map(() =>
        Array.from({ length: 4 }, () => {
          const m = new THREE.SpriteMaterial({ map: estrela, color: '#ffd23a', transparent: true, depthWrite: false })
          const s = new THREE.Sprite(m)
          s.visible = false
          s.scale.setScalar(0.07)
          return s
        }),
      ),
    [estrela],
  )
  const redondas = useMemo(() => ({ disco: texturaRedonda(false), anel: texturaRedonda(true) }), [])
  /** os clarões (soco) e os anéis (guarda): crescem e apagam-se depressa */
  const claroes = useMemo(
    () =>
      Array.from({ length: N_CLAROES }, () => {
        const m = new THREE.SpriteMaterial({ map: redondas.disco, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })
        const s = new THREE.Sprite(m)
        s.visible = false
        s.renderOrder = 5
        return { s, m, vida: 0, max: 1, de: 0.1, ate: 0.3 }
      }),
    [redondas],
  )
  const prox = useRef(0)
  const proxC = useRef(0)

  useFrame((_, dtCru) => {
    const dtReal = Math.min(dtCru, 1 / 20)
    atualizar(dtReal)
    // (as faíscas vão devagar na câmara lenta, mas não param no instante do soco: é aí que rebentam)
    const dt = dtReal * (LUTA.lento > 0 ? tempoLuta() : 1)
    if (ringue.current) ringue.current.visible = LUTA.naArena
    // os socos que entraram desde o último frame
    for (const ef of LUTA.efeitos) {
      const n = ef.defendido ? 5 : 6 + Math.round(ef.forca * 8)
      for (let i = 0; i < n; i++) {
        const f = faiscas[prox.current++ % N_FAISCAS]
        f.s.position.copy(ef.p)
        f.v.set(Math.random() - 0.5, Math.random() * 0.8 - 0.2, Math.random() - 0.5)
          .normalize()
          .multiplyScalar((ef.defendido ? 0.7 : 1.2 + ef.forca * 1.6) * (0.5 + Math.random() * 0.6))
        f.max = f.vida = ef.defendido ? 0.22 : 0.3 + ef.forca * 0.2
        f.tam = (ef.defendido ? 0.025 : 0.04 + ef.forca * 0.05) * (0.6 + Math.random() * 0.7)
        f.m.color.set(ef.defendido ? COR_GUARDA : COR_SOCO[Math.floor(Math.random() * (ef.forca > 0.6 ? 3 : 2))])
        f.s.visible = true
      }
      // o soco que entra: um clarão branco que rebenta; a guarda: um anel frio que se abre (como um escudo)
      const c = claroes[proxC.current++ % N_CLAROES]
      c.s.position.copy(ef.p)
      c.m.map = ef.defendido ? redondas.anel : redondas.disco
      c.m.color.set(ef.defendido ? COR_GUARDA : '#ffffff')
      c.max = c.vida = ef.defendido ? 0.22 : 0.09 + ef.forca * 0.05
      c.de = ef.defendido ? 0.07 : 0.16 + ef.forca * 0.22
      c.ate = ef.defendido ? 0.42 : c.de * 1.5
      c.s.visible = true
    }
    LUTA.efeitos.length = 0
    for (const c of claroes) {
      if (c.vida <= 0) continue
      c.vida -= dt
      if (c.vida <= 0) {
        c.s.visible = false
        continue
      }
      const k = 1 - c.vida / c.max
      c.s.scale.setScalar(c.de + (c.ate - c.de) * (1 - (1 - k) * (1 - k)))
      c.m.opacity = 1 - k * k
    }
    for (const f of faiscas) {
      if (f.vida <= 0) continue
      f.vida -= dt
      if (f.vida <= 0) {
        f.s.visible = false
        continue
      }
      const k = f.vida / f.max
      f.s.position.addScaledVector(f.v, dt)
      f.v.multiplyScalar(Math.exp(-dt * 6))
      f.s.scale.setScalar(f.tam * (0.4 + 0.6 * k))
      f.m.opacity = k
      f.m.rotation += dt * 6
    }
    // atordoado: estrelinhas à roda da cabeça
    const t = performance.now() / 1000
    ;[LUTA.eu, LUTA.ele].forEach((L, j) => {
      const tonto = LUTA.naArena && L.acao === 'atordoado'
      tontas[j].forEach((s, i) => {
        s.visible = tonto
        if (!tonto) return
        const a = t * 3.2 + (i / 4) * Math.PI * 2
        s.position.set(L.pos.x + Math.cos(a) * 0.17, RINGUE.y + 1.82 * L.altura + Math.sin(a * 2) * 0.02, L.pos.y + Math.sin(a) * 0.17)
      })
    })
  })

  return (
    <>
      <mesh ref={ringue} rotation-x={-Math.PI / 2} position={[RINGUE.x, RINGUE.y + 0.004, RINGUE.z]} visible={false} renderOrder={1}>
        <planeGeometry args={[RINGUE.r * 2.18, RINGUE.r * 2.18]} />
        <meshBasicMaterial map={giz} transparent depthWrite={false} />
      </mesh>
      {faiscas.map((f, i) => (
        <primitive key={i} object={f.s} />
      ))}
      {claroes.map((c, i) => (
        <primitive key={'c' + i} object={c.s} />
      ))}
      {tontas.flat().map((s, i) => (
        <primitive key={'t' + i} object={s} />
      ))}
    </>
  )
}
