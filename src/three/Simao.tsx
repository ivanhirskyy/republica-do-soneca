import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Suspense, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Ambiente } from './Ambiente'
import { CAMADA_PELO, SimaoReal, type CaoHandle } from './SimaoReal'
import { DonerKebab } from './DonerKebab'

export interface SimaoHandle {
  kebab: () => void
  mijar: () => void
  festinhas: () => void
  cagar: () => void
}

interface Props {
  gordura: number // 1 = normal, >1 = Don Simão
  poca: number // 0..1 tamanho da poça
  onToque: () => void
  onComeu: () => void
  onMijou: () => void
  cocos: number // cocós já feitos (ficam no chão)
  onCagou: () => void
}

const ESCALA = 2.1
// menos cascas de pelo em telemóveis
const CAMADAS = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse), (max-width: 760px)').matches ? 5 : 8
// só em desenvolvimento: ?pose=mija congela a pose para screenshots
const POSE_TESTE = import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('pose=mija')
const POSE_COCO = import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('pose=coco')
// ?pose=come&e=2 congela a refeição nesse segundo
const POSE_COME = import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('pose=come')
const POSE_COME_E = POSE_COME ? Number(new URLSearchParams(location.search).get('e') ?? 2) : 0
// quanto o pescoço e a cabeça baixam para chegar à tigela
const PESCOCO_COME = 0.95
const CABECA_COME = 0.45
// ?pose=coco&e=2.6 congela a animação do cocó nesse segundo
const POSE_COCO_E = POSE_COCO ? Number(new URLSearchParams(location.search).get('e') ?? 2.6) : 0

function chaoGranito() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#262629'
  ctx.fillRect(0, 0, 1024, 1024)
  const n = 8
  const s = 1024 / n
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * s + 8
      const y = j * s + 8
      const w = s - 16
      ctx.fillStyle = '#3a3a3e'
      ctx.beginPath()
      ctx.roundRect(x, y, w, w, 16)
      ctx.fill()
      for (let k = 0; k < 450; k++) {
        const v = Math.random()
        ctx.fillStyle = v > 0.7 ? '#9c998f' : v > 0.3 ? '#202023' : '#5d5b56'
        const r = 1.5 + Math.random() * 3.5
        ctx.fillRect(x + Math.random() * w, y + Math.random() * w, r, r)
      }
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 2)
  t.anisotropy = 8
  return t
}

function mascaraRadial() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 30, 128, 128, 128)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.25, '#fff')
  g.addColorStop(1, '#000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

const POCA = new THREE.Vector3(-0.08, 0.004, 0.78)

function Chao({ poca }: { poca: number }) {
  const tex = useMemo(chaoGranito, [])
  const alfa = useMemo(mascaraRadial, [])
  const pocaRef = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!pocaRef.current) return
    const alvo = 0.001 + poca * 0.75
    const s = THREE.MathUtils.lerp(pocaRef.current.scale.x, alvo, 0.04)
    pocaRef.current.scale.set(s, s * 0.7, 1)
  })
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.5, 64]} />
        <meshStandardMaterial map={tex} alphaMap={alfa} transparent roughness={0.75} />
      </mesh>
      <mesh ref={pocaRef} rotation={[-Math.PI / 2, 0, 0]} position={POCA} scale={[0.001, 0.001, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshPhysicalMaterial color="#e3c22b" transparent opacity={0.7} roughness={0.02} clearcoat={1} />
      </mesh>
    </group>
  )
}

/** Jato de xixi: sai da abertura da bainha e faz um arco balístico até à poça. */
function Jato({ ativo, origem }: { ativo: React.MutableRefObject<number>; origem: React.MutableRefObject<THREE.Vector3> }) {
  const N = 110
  const VOO = 0.5 // segundos que cada gota demora a chegar ao chão
  const G = new THREE.Vector3(0, -4.2, 0)
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const fases = useMemo(() => Array.from({ length: N }, (_, i) => i / N), [])
  const v0 = useMemo(() => new THREE.Vector3(), [])
  const vel = useMemo(() => new THREE.Vector3(), [])
  useFrame((s, dt) => {
    const m = ref.current
    if (!m) return
    const antes = ativo.current
    ativo.current = Math.max(0, ativo.current - dt)
    const on = ativo.current > 0
    const o = origem.current
    // velocidade inicial para acertar na poça: v0 = (P - o - g T²/2) / T
    v0.copy(POCA).sub(o).addScaledVector(G, -0.5 * VOO * VOO).divideScalar(VOO)
    // no início e no fim o jato é mais fraco (não chega tão longe)
    const forca = on ? Math.min(1, (2.2 - ativo.current) / 0.25, ativo.current / 0.35) : 0
    for (let i = 0; i < N; i++) {
      fases[i] = (fases[i] + dt / VOO) % 1
      const t = fases[i] * VOO
      const k = 0.55 + 0.45 * forca
      dummy.position.copy(o).addScaledVector(v0, t * k).addScaledVector(G, 0.5 * t * t)
      if (dummy.position.y < 0.01) dummy.position.y = 0.01
      vel.copy(v0).multiplyScalar(k).addScaledVector(G, t)
      dummy.lookAt(dummy.position.x + vel.x, dummy.position.y + vel.y, dummy.position.z + vel.z)
      const r = on && antes > 0 ? 0.011 + Math.sin(s.clock.elapsedTime * 37 + i * 1.7) * 0.002 : 0
      dummy.scale.set(r, r, r * 3.2)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshPhysicalMaterial color="#f2d23a" roughness={0.05} clearcoat={1} transparent opacity={0.8} />
    </instancedMesh>
  )
}

// ---------- refeição ----------
// tigela do Simão num suporte de madeira à frente dele (no chão não lhe chegava a boca). Linha do tempo (segundos desde "Dar um kebab"):
//   0–0.75 o kebab cai na tigela   0.5–1.2 baixa a cabeça   1.2–3.7 quatro dentadas
//   3.7–4.3 levanta a cabeça (e conta como comido)   4.3–5.4 acaba de mastigar
const SUPORTE = 0.34 // altura do suporte
const TIG_ESC = 1.5 // escala da tigela
export const TIGELA = new THREE.Vector3(0.95, SUPORTE, 0)
const COMER_T = 5.4
const QUEDA_T = 0.75
const DENTADAS = 4
const D_INI = 1.2
const D_DUR = 0.625
const COMEU = 3.9
/** quantas dentadas já foram dadas (fecha a boca a meio de cada uma) */
const dentadasDadas = (e: number) => THREE.MathUtils.clamp(Math.floor((e - D_INI) / D_DUR + 0.5), 0, DENTADAS)
const FIM_DENTADAS = D_INI + DENTADAS * D_DUR
/** quantos kebabs cabem na tigela ao mesmo tempo (fazem um monte) */
const MAX_KEBABS = 5
/** entre um kebab e o seguinte não levanta a cabeça: engole, mastiga um bocadinho e ataca o próximo */
const ENTRE_KEBABS = 0.45

/** um kebab na tigela: tempo desde que o deram e onde está (o monte assenta quando o de baixo é comido) */
interface KebabNaTigela {
  queda: number
  pos: THREE.Vector3
  repouso: THREE.Quaternion
}
// lugares no monte: o primeiro ao meio (é o que ele come), dois aos lados e mais dois por cima, meio tortos
const MONTE: [number, number, number, number][] = [
  [0, 0.14, 0, 0],
  [0.03, 0.15, 0.115, 0.45],
  [0.03, 0.15, -0.115, -0.45],
  [0.06, 0.25, 0.05, 1.1],
  [0.06, 0.26, -0.06, -0.9],
]
function novoKebab(i: number): KebabNaTigela {
  const torto = MONTE[Math.min(i, MONTE.length - 1)][3] + (Math.random() - 0.5) * 0.5
  return {
    queda: 0,
    pos: new THREE.Vector3(),
    // deitado na tigela, meio de lado, com o recheio virado para o cão
    repouso: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, -0.5 + torto, 1.3)),
  }
}

function texturaNome() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 1024, 128)
  g.fillStyle = '#f3c74a'
  g.strokeStyle = '#7a1a12'
  g.lineWidth = 6
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 78px "Arial Black", "Helvetica Neue", Arial, sans-serif'
  for (const x of [256, 768]) {
    g.strokeText('SIMÃO', x, 68)
    g.fillText('SIMÃO', x, 68)
  }
  // ossinhos entre os nomes
  for (const x of [0, 512, 1024]) {
    g.save()
    g.translate(x, 64)
    g.fillStyle = '#f6ecd4'
    g.fillRect(-26, -7, 52, 14)
    for (const [dx, dy] of [[-26, -8], [-26, 8], [26, -8], [26, 8]]) {
      g.beginPath()
      g.arc(dx, dy, 10, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** tigela de cerâmica vermelha com o nome do Simão a dourado */
function Tigela() {
  const { corpo, nome, comida, mats } = useMemo(() => {
    const perfil = [
      [0, 0.026],
      [0.13, 0.026],
      [0.158, 0.06],
      [0.168, 0.106],
      [0.176, 0.116],
      [0.186, 0.112],
      [0.192, 0.1],
      [0.176, 0.016],
      [0.168, 0.003],
      [0.15, 0],
      [0, 0],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    const corpo = new THREE.LatheGeometry(perfil.reverse(), 64)
    corpo.computeVertexNormals()
    // faixa com o nome, colada à parede de fora (de y 0.016 a 0.1)
    const nome = new THREE.CylinderGeometry(0.1935, 0.1775, 0.084, 64, 1, true)
    nome.translate(0, 0.058, 0)
    // restos de ração no fundo
    const comida = new THREE.CircleGeometry(0.128, 32)
    comida.rotateX(-Math.PI / 2)
    comida.translate(0, 0.028, 0)
    const mats = {
      ceramica: new THREE.MeshPhysicalMaterial({ color: '#b8231b', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }),
      nome: new THREE.MeshStandardMaterial({ map: texturaNome(), transparent: true, alphaTest: 0.3, roughness: 0.35, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }),
      fundo: new THREE.MeshStandardMaterial({ color: '#e9ddc6', roughness: 0.6 }),
    }
    return { corpo, nome, comida, mats }
  }, [])
  const madeira = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.7 }), [])
  const L = 0.36
  return (
    <group>
      {/* suporte: tampo e quatro pernas */}
      <mesh material={madeira} position={[TIGELA.x, SUPORTE - 0.02, TIGELA.z]} castShadow receiveShadow>
        <boxGeometry args={[L * 2, 0.04, L * 2]} />
      </mesh>
      {[
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].map(([sx, sz], i) => (
        <mesh key={i} material={madeira} position={[TIGELA.x + sx * (L - 0.04), (SUPORTE - 0.04) / 2, TIGELA.z + sz * (L - 0.04)]} castShadow>
          <boxGeometry args={[0.05, SUPORTE - 0.04, 0.05]} />
        </mesh>
      ))}
      {/* rodada para o nome ficar virado para a câmara inicial */}
      <group position={TIGELA} scale={TIG_ESC} rotation={[0, -1.13, 0]}>
        <mesh geometry={corpo} material={mats.ceramica} castShadow receiveShadow />
        <mesh geometry={nome} material={mats.nome} />
        <mesh geometry={comida} material={mats.fundo} receiveShadow />
      </group>
    </group>
  )
}

function Kebab({ i, kebabs, fase }: { i: number; kebabs: React.MutableRefObject<KebabNaTigela[]>; fase: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const giro = useMemo(() => new THREE.Quaternion(), [])
  const eixo = useMemo(() => new THREE.Vector3(0.3, 0.2, 1).normalize(), [])
  const alvo = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const k = kebabs.current[i]
    if (!k) {
      g.visible = false
      return
    }
    g.visible = true
    const [mx, my, mz] = MONTE[i]
    alvo.set(TIGELA.x + mx, TIGELA.y + my, TIGELA.z + mz)
    // os de cima descem à medida que o de baixo vai sendo comido
    if (i > 0 && fase.current >= 0) alvo.y -= dentadasDadas(fase.current) * 0.02
    const t = Math.min(1, k.queda / QUEDA_T)
    if (t < 1) {
      // cai a rodar do céu para o seu lugar no monte
      k.pos.set(alvo.x, alvo.y + 2.4 * (1 - t) * (1 - t), alvo.z)
    } else {
      // assenta no lugar (quando o de baixo é comido, escorrega para o fundo)
      k.pos.lerp(alvo, 0.12)
    }
    // saltinho ao bater na tigela
    const salto = k.queda > QUEDA_T ? Math.abs(Math.sin((k.queda - QUEDA_T) * 14)) * 0.05 * Math.exp(-(k.queda - QUEDA_T) * 7) : 0
    g.position.copy(k.pos)
    g.position.y += salto
    giro.setFromAxisAngle(eixo, (1 - t) * 7)
    g.quaternion.copy(k.repouso).premultiply(giro)
    // só o de baixo está a ser comido: cada dentada leva um bocado, encolhe e dá um puxão para o lado do cão
    const e = fase.current
    if (i === 0 && e >= 0) {
      const n = dentadasDadas(e)
      const kk = e > D_INI ? ((e - D_INI) / D_DUR) % 1 : 0
      const puxa = e > D_INI && e < FIM_DENTADAS && kk > 0.35 && kk < 0.6 ? Math.sin(((kk - 0.35) / 0.25) * Math.PI) * 0.025 : 0
      g.position.x -= puxa * 1.5
      g.scale.setScalar(1.25 * (1 - n * 0.2))
    } else g.scale.setScalar(1.25)
  })
  return (
    <group ref={ref} visible={false}>
      <DonerKebab />
    </group>
  )
}

// ---------- cocó ----------
// Linha do tempo (segundos desde o início, e = COCO_T - fase):
//   0.0–0.9 vira o rabo para a câmara (a farejar)   0.9–1.5 agacha   1.5–2.0 força (o ânus incha)
//   três pedaços: cada um sai esticando o ânus, o ânus aperta e corta, o pedaço cai e enrola-se na pilha
//   5.9–6.5 levanta-se   6.5–7.1 raspa o chão   6.9–7.6 volta a virar-se
export const COCO_T = 7.6
const COCO_CAGOU = 6.4
const PEDACOS = [
  { L: 0.32, r: 0.056, ini: 2.0, fim: 3.1 },
  { L: 0.25, r: 0.05, ini: 3.55, fim: 4.4 },
  { L: 0.15, r: 0.042, ini: 4.9, fim: 5.35 },
]
const APERTO = 0.25 // o ânus fecha e corta o pedaço
const QUEDA = 0.36
const ASSENTA = 0.2
const DENTRO = 0.04 // parte do pedaço ainda dentro do corpo
// como cada pedaço fica deitado na pilha: anel (raio rho) que sobe um pouco, uns por cima dos outros
const REPOUSO = [
  { rho: 0.085, a0: 0, y0: 0.049, dy: 0.03, cx: 0, cz: 0 },
  { rho: 0.06, a0: 2.2, y0: 0.112, dy: 0.04, cx: 0.012, cz: 0.008 },
  { rho: 0.035, a0: 4.2, y0: 0.185, dy: 0.05, cx: 0.004, cz: -0.004 },
]
const ACHATADO = 0.86
// furo do ânus em repouso, em unidades do modelo (ver SimaoReal)
export const FURO_BASE = 0.0043

// sítios dos cocós de visitas anteriores (atrás do cão); os novos ficam onde caírem
const SITIOS: [number, number][] = [
  [-1.05, 0.02],
  [-1.27, -0.24],
  [-1.0, -0.36],
  [-1.33, 0.22],
  [-1.12, 0.36],
  [-1.5, -0.04],
  [-1.22, -0.5],
]
interface PilhaInfo {
  k: [number, number]
  psi: number
}
const pilhaAntiga = (i: number): PilhaInfo => ({ k: SITIOS[i % SITIOS.length], psi: i * 2.3 })

// tubo deformável: MT anéis × RT lados, preenchido a cada frame a partir de uma linha central e raios
const MT = 40
const RT = 12
function novoTubo() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MT * (RT + 1) * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MT * (RT + 1) * 3), 3))
  const idx: number[] = []
  for (let i = 1; i < MT; i++)
    for (let j = 1; j <= RT; j++) {
      const a = (RT + 1) * (i - 1) + (j - 1)
      const b = (RT + 1) * i + (j - 1)
      const c = (RT + 1) * i + j
      const d = (RT + 1) * (i - 1) + j
      idx.push(a, b, d, b, c, d)
    }
  g.setIndex(idx)
  return g
}
const _t = new THREE.Vector3()
const _n = new THREE.Vector3()
const _b = new THREE.Vector3()
const _d = new THREE.Vector3()
function encherTubo(g: THREE.BufferGeometry, pts: THREE.Vector3[], raios: Float32Array, achatar: number) {
  const pos = (g.attributes.position as THREE.BufferAttribute).array as Float32Array
  const nor = (g.attributes.normal as THREE.BufferAttribute).array as Float32Array
  for (let i = 0; i < MT; i++) {
    const p = pts[i]
    const tl = _d.subVectors(pts[Math.min(i + 1, MT - 1)], pts[Math.max(i - 1, 0)]).length()
    if (tl > 1e-7) _t.copy(_d).multiplyScalar(1 / tl)
    if (i === 0) {
      _n.set(0, 1, 0)
      if (Math.abs(_t.y) > 0.9) _n.set(1, 0, 0)
    }
    // transporte paralelo: o anel não roda à toa ao longo do tubo
    _n.addScaledVector(_t, -_n.dot(_t)).normalize()
    _b.crossVectors(_t, _n)
    for (let j = 0; j <= RT; j++) {
      const v = (j / RT) * Math.PI * 2
      _d.copy(_n).multiplyScalar(-Math.cos(v)).addScaledVector(_b, Math.sin(v))
      const o = (i * (RT + 1) + j) * 3
      pos[o] = p.x + _d.x * raios[i]
      pos[o + 1] = Math.max(0.002, p.y + _d.y * raios[i] * achatar)
      pos[o + 2] = p.z + _d.z * raios[i]
      _d.y /= achatar
      _d.normalize()
      nor[o] = _d.x
      nor[o + 1] = _d.y
      nor[o + 2] = _d.z
    }
  }
  g.attributes.position.needsUpdate = true
  g.attributes.normal.needsUpdate = true
}

/** grossura ao longo do pedaço (u = 0 na ponta que sai primeiro), com altos que saem com ele */
function grossura(i: number, u: number, l: number, aperto: number) {
  const r = PEDACOS[i].r
  const altos = 1 + 0.08 * Math.sin(u * 70 + i * 2) + 0.05 * Math.sin(u * 29 + i)
  const ponta = Math.sqrt(THREE.MathUtils.clamp(u / (0.9 * r), 0, 1))
  // ao apertar, a parte junto ao ânus afina até cortar
  const cauda = Math.sqrt(THREE.MathUtils.clamp((l - u + (1 - aperto) * 1.2 * r) / (1.2 * r), 0, 1))
  return r * altos * ponta * cauda
}

/** ponto da linha central de um pedaço pendurado: sai do ânus na direção d e verga com o peso */
const _h = new THREE.Vector3()
const _w = new THREE.Vector3()
function pendurado(out: THREE.Vector3, A: THREE.Vector3, d: THREE.Vector3, s: number, l: number, L: number, balanco: number) {
  if (s <= DENTRO) return out.copy(A).addScaledVector(d, s - DENTRO)
  _h.set(d.x, 0, d.z)
  const hl = _h.length()
  if (hl < 1e-4) _h.set(-1, 0, 0)
  else _h.multiplyScalar(1 / hl)
  _w.set(-_h.z, 0, _h.x)
  const f0 = Math.atan2(d.y, hl)
  const fMin = -1.4
  const k = 0.6 + 3.8 * (l / L)
  const s1 = s - DENTRO
  const sArco = f0 > fMin ? (f0 - fMin) / k : 0
  let x: number
  let y: number
  if (s1 <= sArco) {
    const f = f0 - k * s1
    x = (Math.sin(f0) - Math.sin(f)) / k
    y = (Math.cos(f) - Math.cos(f0)) / k
  } else if (f0 > fMin) {
    x = (Math.sin(f0) - Math.sin(fMin)) / k + Math.cos(fMin) * (s1 - sArco)
    y = (Math.cos(fMin) - Math.cos(f0)) / k + Math.sin(fMin) * (s1 - sArco)
  } else {
    x = Math.cos(f0) * s1
    y = Math.sin(f0) * s1
  }
  const q = s1 / L
  return out.copy(A).addScaledVector(_h, x).addScaledVector(_w, balanco * q * q).setY(A.y + y)
}

/** ponto da linha central de um pedaço já deitado na pilha */
function deitado(out: THREE.Vector3, i: number, u: number, p: PilhaInfo) {
  const R = REPOUSO[i]
  const a = R.a0 + u / R.rho
  const lx = R.cx + Math.cos(a) * R.rho
  const lz = R.cz + Math.sin(a) * R.rho
  const c = Math.cos(p.psi)
  const s = Math.sin(p.psi)
  return out.set(p.k[0] + lx * c + lz * s, R.y0 + (R.dy * u) / PEDACOS[i].L, p.k[1] - lx * s + lz * c)
}

function Pilha({ info, mat }: { info: PilhaInfo; mat: THREE.Material }) {
  const geos = useMemo(() => {
    const pts = Array.from({ length: MT }, () => new THREE.Vector3())
    const raios = new Float32Array(MT)
    return PEDACOS.map((pc, i) => {
      const g = novoTubo()
      for (let m = 0; m < MT; m++) {
        const u = (m / (MT - 1)) * pc.L
        deitado(pts[m], i, u, info)
        raios[m] = grossura(i, u, pc.L, 1)
      }
      encherTubo(g, pts, raios, ACHATADO)
      g.computeBoundingSphere()
      return g
    })
  }, [info])
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} castShadow />
      ))}
    </group>
  )
}

interface Anus {
  furo: number // raio do furo em unidades do modelo
  saida: number // quanto o anel sai para fora
}

function Cocos({
  n,
  fase,
  origem,
  direcao,
  anus,
  rodaAlvo,
}: {
  n: number
  fase: React.MutableRefObject<number>
  origem: React.MutableRefObject<THREE.Vector3>
  direcao: React.MutableRefObject<THREE.Vector3>
  anus: React.MutableRefObject<Anus>
  rodaAlvo: React.MutableRefObject<number>
}) {
  const mat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#4b2a12', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35 }),
    [],
  )
  const [pilhas, setPilhas] = useState<PilhaInfo[]>(() => Array.from({ length: Math.min(n, SITIOS.length) }, (_, i) => pilhaAntiga(i)))
  const nVisto = useRef(n)
  const nInicio = useRef(-1)
  const pendente = useRef<PilhaInfo | null>(null)
  useEffect(() => {
    if (n === 0) setPilhas([])
    else if (n > nVisto.current) {
      const p = pendente.current ?? pilhaAntiga(n - 1)
      pendente.current = null
      setPilhas((ps) => [...ps, p].slice(-10))
    }
    nVisto.current = n
  }, [n])

  const tubos = useMemo(() => PEDACOS.map(() => novoTubo()), [])
  const malhas = useRef<(THREE.Mesh | null)[]>([])
  const pts = useMemo(() => Array.from({ length: MT }, () => new THREE.Vector3()), [])
  const deit = useMemo(() => Array.from({ length: MT }, () => new THREE.Vector3()), [])
  const raios = useMemo(() => new Float32Array(MT), [])
  // forma de cada pedaço no instante em que se solta (para a queda)
  const soltos = useMemo(() => PEDACOS.map(() => Array.from({ length: MT }, () => new THREE.Vector3())), [])
  const soltou = useRef(PEDACOS.map(() => false))
  const moscas = useRef<THREE.Group>(null)

  useFrame((s) => {
    const f = fase.current
    const e = COCO_T - f
    const t = s.clock.elapsedTime
    if (f <= 0) {
      nInicio.current = -1
      pendente.current = null
      soltou.current.fill(false)
    } else if (nInicio.current < 0) nInicio.current = nVisto.current
    const ativo = f > 0 && nVisto.current === nInicio.current
    // onde a pilha nasce: no chão por baixo do ânus, um pouco para trás
    if (ativo && !pendente.current && e >= PEDACOS[0].ini) {
      const A = origem.current
      const d = direcao.current
      const hl = Math.hypot(d.x, d.z) || 1
      pendente.current = { k: [A.x + (d.x / hl) * 0.08, A.z + (d.z / hl) * 0.08], psi: rodaAlvo.current + 0.7 }
    }
    let furo = FURO_BASE
    let saida = 0
    PEDACOS.forEach((pc, i) => {
      const m = malhas.current[i]
      if (!m) return
      // incha antes de cada pedaço
      if (ativo && e > pc.ini - 0.35 && e < pc.ini) {
        const k = Math.sin((Math.PI * (e - (pc.ini - 0.35))) / 0.35)
        furo = Math.max(furo, FURO_BASE * (1 + 0.35 * k))
        saida = Math.max(saida, 0.006 * k)
      }
      if (!ativo || e < pc.ini || !pendente.current) {
        m.visible = false
        return
      }
      m.visible = true
      const g = tubos[i]
      const A = origem.current
      const d = direcao.current
      const balanco = Math.sin(t * 2.3 + i) * 0.018
      if (e < pc.fim + APERTO) {
        // a sair (ou a ser cortado): l = quanto já está cá fora
        const x = THREE.MathUtils.clamp((e - pc.ini) / (pc.fim - pc.ini), 0, 1)
        const l = pc.L * (x < 0.15 ? (x / 0.15) ** 2 * 0.075 : 0.075 + ((x - 0.15) / 0.85) * 0.925)
        const aperto = e > pc.fim ? THREE.MathUtils.smoothstep(e, pc.fim, pc.fim + APERTO) : 0
        const total = l + DENTRO
        for (let k = 0; k < MT; k++) {
          // k = 0 na ponta (como na pilha), para o tubo nunca virar do avesso
          const u = (k / (MT - 1)) * total
          const sk = total - u
          pendurado(pts[k], A, d, sk, l, pc.L, balanco)
          raios[k] = grossura(i, u, l, aperto)
        }
        encherTubo(g, pts, raios, 1)
        // o anel estica à volta do pedaço (raio no ponto que está a passar no ânus)
        const noAnus = grossura(i, l, l, aperto)
        furo = Math.max(furo, (noAnus * 1.04) / ESCALA)
        saida = Math.max(saida, 0.012 * (1 - aperto * 0.6) * THREE.MathUtils.smoothstep(x, 0, 0.2))
        soltou.current[i] = false
        return
      }
      // solto: cai e enrola-se no sítio da pilha
      const sol = soltos[i]
      if (!soltou.current[i]) {
        for (let k = 0; k < MT; k++) pendurado(sol[k], A, d, DENTRO + pc.L - (k / (MT - 1)) * pc.L, pc.L, pc.L, balanco)
        soltou.current[i] = true
      }
      const q = THREE.MathUtils.clamp((e - pc.fim - APERTO) / QUEDA, 0, 1)
      const w = q * q
      for (let k = 0; k < MT; k++) {
        const u = (k / (MT - 1)) * pc.L
        deitado(deit[k], i, u, pendente.current)
        // a ponta cai primeiro, o resto vai atrás
        const wk = THREE.MathUtils.clamp(w * (1.25 - 0.25 * (k / (MT - 1))), 0, 1)
        pts[k].lerpVectors(sol[k], deit[k], wk)
        raios[k] = grossura(i, u, pc.L, 1)
      }
      const ea = (e - pc.fim - APERTO - QUEDA) / ASSENTA
      const achatar = ea > 0 && ea < 1 ? ACHATADO - 0.14 * Math.sin(Math.PI * ea) : q < 1 ? 1 - (1 - ACHATADO) * w : ACHATADO
      encherTubo(g, pts, raios, achatar)
    })
    // no fim aperta (piscadela) e volta ao normal
    const ult = PEDACOS[PEDACOS.length - 1].fim + APERTO
    if (ativo && e > ult && e < ult + 0.35) {
      const k = Math.sin((Math.PI * (e - ult)) / 0.35)
      furo = FURO_BASE * (1 - 0.4 * k)
      saida = -0.001 * k
    }
    anus.current.furo = furo
    anus.current.saida = saida

    if (moscas.current) {
      const ultima = pilhas[pilhas.length - 1]
      moscas.current.visible = !!ultima
      if (ultima) moscas.current.position.set(ultima.k[0], 0, ultima.k[1])
      moscas.current.children.forEach((m, i) => {
        const tt = t * (2.2 + i * 0.7) + i * 2.1
        m.position.set(Math.cos(tt) * 0.22 + Math.sin(tt * 3.1) * 0.04, 0.36 + Math.sin(tt * 1.7) * 0.08, Math.sin(tt) * 0.22)
      })
    }
  })

  return (
    <group>
      {pilhas.map((p, i) => (
        <Pilha key={i + ':' + p.k.join(',')} info={p} mat={mat} />
      ))}
      {tubos.map((g, i) => (
        <mesh key={i} ref={(m) => (malhas.current[i] = m)} geometry={g} material={mat} visible={false} frustumCulled={false} castShadow />
      ))}
      <group ref={moscas}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.011, 8, 6]} />
            <meshStandardMaterial color="#111" roughness={0.3} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

const Cao = forwardRef<SimaoHandle, Props>(function Cao({ gordura, poca, onToque, onComeu, onMijou, cocos, onCagou }, ref) {
  const cao = useRef<CaoHandle>(null)
  const festas = useRef(0)
  const jato = useRef(0)
  const mijaFase = useRef(0)
  const comer = useRef(-1)
  const kebabs = useRef<KebabNaTigela[]>([])
  const seguido = useRef(false)
  const cocoFase = useRef(0)
  const origemCoco = useRef(new THREE.Vector3())
  const direcaoCoco = useRef(new THREE.Vector3(-1, 0, 0))
  const anus = useRef({ furo: FURO_BASE, saida: 0 })
  const rodaAlvo = useRef(1.86)
  const q = useMemo(() => new THREE.Quaternion(), [])
  const { camera } = useThree()
  const mastigar = useRef(0)
  const abertura = useRef(0)
  const escala = useRef(gordura)
  const caudaVel = useRef(4)
  const origemJato = useRef(new THREE.Vector3())
  const orelha = useRef({ a: 0, v: 0, prevYaw: 0 })

  useImperativeHandle(ref, () => ({
    kebab: () => {
      if (kebabs.current.length >= MAX_KEBABS) return
      kebabs.current.push(novoKebab(kebabs.current.length))
      if (comer.current < 0) {
        comer.current = 0
        seguido.current = false
      }
    },
    mijar: () => {
      if (mijaFase.current <= 0 && cocoFase.current <= 0) mijaFase.current = 3.4
    },
    cagar: () => {
      if (cocoFase.current > 0 || mijaFase.current > 0) return
      // vira-se de rabo para a câmara (a 3/4), escolhendo o lado com menos volta
      const beta = Math.atan2(camera.position.z, camera.position.x + 0.1)
      const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
      const a1 = norm(Math.PI - beta - 0.35)
      const a2 = norm(Math.PI - beta + 0.35)
      rodaAlvo.current = Math.abs(a1) < Math.abs(a2) ? a1 : a2
      cocoFase.current = COCO_T
    },
    festinhas: () => {
      festas.current = 2.5
    },
  }))

  useFrame((s, dt) => {
    const o = cao.current?.ossos
    if (!o) return
    const t = s.clock.elapsedTime
    const d = Math.min(dt, 1 / 30)
    festas.current = Math.max(0, festas.current - d)
    caudaVel.current = THREE.MathUtils.lerp(caudaVel.current, festas.current > 0 ? 20 : 4, 0.08)
    const amp = festas.current > 0 ? 0.7 : 0.35
    o.cauda1.rotation.y = Math.sin(t * caudaVel.current) * amp
    o.cauda2.rotation.y = Math.sin(t * caudaVel.current - 0.7) * amp * 0.6
    o.cauda3.rotation.z = 0.15 + Math.sin(t * caudaVel.current - 1.2) * 0.15

    // refeição: ver a linha do tempo junto de TIGELA
    let baixa = 0
    let dentada = -1
    for (const k of kebabs.current) k.queda += d
    if (POSE_COME) {
      comer.current = POSE_COME_E
      // ?pose=come&e=..&n=.. mostra n kebabs no monte
      const n = Number(new URLSearchParams(location.search).get('n') ?? 1)
      while (kebabs.current.length < n) kebabs.current.push(novoKebab(kebabs.current.length))
      for (const k of kebabs.current) k.queda = Math.max(k.queda, POSE_COME_E)
    }
    if (comer.current >= 0) {
      const antes = comer.current
      const proximo = kebabs.current[0]
      // o kebab seguinte ainda vem a cair: espera de boca aberta
      const espera = seguido.current && antes < D_INI && proximo && proximo.queda < QUEDA_T + 0.1
      if (!POSE_COME && !espera) comer.current += d
      let e = comer.current
      if (antes < FIM_DENTADAS && e >= FIM_DENTADAS && !POSE_COME) {
        kebabs.current.shift()
        if (kebabs.current.length) {
          // há mais no monte: engole este e ataca o próximo sem levantar a cabeça
          onComeu()
          mastigar.current = ENTRE_KEBABS
          seguido.current = true
          e = comer.current = D_INI - ENTRE_KEBABS
        }
      }
      if (antes < COMEU && e >= COMEU) {
        mastigar.current = COMER_T - COMEU
        onComeu()
      }
      const desce = seguido.current ? 1 : THREE.MathUtils.smootherstep(e, 0.5, 1.2)
      baixa = desce * (1 - THREE.MathUtils.smootherstep(e, 3.7, 4.3))
      if (e > D_INI && e < FIM_DENTADAS) dentada = ((e - D_INI) / D_DUR) % 1
      if (e >= COMER_T) {
        // deram-lhe outro enquanto levantava a cabeça: volta à tigela
        comer.current = kebabs.current.length ? 0 : -1
        seguido.current = false
      }
    }
    mastigar.current = Math.max(0, mastigar.current - d)
    if (comer.current >= 0) caudaVel.current = THREE.MathUtils.lerp(caudaVel.current, 18, 0.1)

    // engordar: só o tronco cresce (compensado nos filhos)
    escala.current = THREE.MathUtils.lerp(escala.current, gordura, 0.05)
    const f = escala.current * (1 + Math.sin(t * 2.4) * 0.012)
    o.corpo.scale.set(1, f, f)
    for (const filho of o.corpo.children) filho.scale.set(1, 1 / f, 1 / f)

    // cabeça viva: olha à volta, mastiga, abana nas festas
    const yaw = Math.sin(t * 0.55) * 0.28 + (festas.current > 0 ? Math.sin(t * 7) * 0.12 : 0)
    o.cabeca.rotation.y = yaw
    // a comer: pescoço e cabeça descem até à tigela; em cada dentada a cabeça mergulha e puxa
    const mergulho = dentada >= 0 ? Math.sin(dentada * Math.PI) * 0.1 : 0
    o.cabeca.rotation.y = yaw * (1 - baixa)
    o.cabeca.rotation.z =
      Math.sin(t * 0.8) * 0.06 * (1 - baixa) + (mastigar.current > 0 ? Math.abs(Math.sin(t * 9)) * 0.07 : 0) - baixa * (CABECA_COME + mergulho)
    o.pescoco.rotation.z = (mastigar.current > 0 ? -0.12 : 0) + Math.sin(t * 0.4) * 0.04 * (1 - baixa) - baixa * PESCOCO_COME
    // boca: abre à espera do kebab, mastiga (abre e fecha, com os dentes à mostra), e arfa contente com as festas
    let abrir = 0
    if (dentada >= 0) abrir = dentada < 0.5 ? Math.sin((dentada / 0.5) * Math.PI) * 0.45 : 0
    else if (mastigar.current > 0) abrir = mastigar.current > 0.25 ? 0.04 + Math.abs(Math.sin(t * 9)) * 0.3 : 0
    else if (comer.current >= 0 && comer.current < D_INI) abrir = 0.3 * baixa
    else if (festas.current > 0) abrir = 0.16 + Math.sin(t * 13) * 0.04
    abertura.current = THREE.MathUtils.lerp(abertura.current, abrir, mastigar.current > 0 || dentada >= 0 ? 0.5 : 0.18)
    if (o.maxilar) o.maxilar.rotation.z = -abertura.current
    // orelhas com mola
    const ore = orelha.current
    const vel = (yaw - ore.prevYaw) / Math.max(d, 1e-3)
    ore.prevYaw = yaw
    ore.v += (-60 * ore.a - 6 * ore.v - vel * 0.9) * d
    ore.a += ore.v * d
    o.orelhaE.rotation.x = ore.a * 0.6 + (mastigar.current > 0 ? Math.sin(t * 18) * 0.05 : 0)
    o.orelhaD.rotation.x = -ore.a * 0.6 - (mastigar.current > 0 ? Math.sin(t * 18) * 0.05 : 0)

    // mijar: levanta a pata traseira direita, jato, baixa
    let levantada = 0
    if (mijaFase.current > 0) {
      const antes = mijaFase.current
      mijaFase.current = Math.max(0, mijaFase.current - d)
      const p = mijaFase.current
      levantada = p > 3.0 ? (3.4 - p) / 0.4 : p > 0.45 ? 1 : p / 0.45
      if (antes > 2.8 && p <= 2.8) jato.current = 2.2
      if (antes > 0.45 && p <= 0.45) onMijou()
    }
    if (POSE_TESTE) {
      levantada = 1
      jato.current = 1
    }
    // cocó: ver a linha do tempo junto de COCO_T
    let agacha = 0
    let raspa = 0
    let roda = 0
    let trote = 0
    let fareja = 0
    let esforco = 0
    if (POSE_COCO) cocoFase.current = COCO_T - POSE_COCO_E
    if (cocoFase.current > 0) {
      const antes = COCO_T - cocoFase.current
      if (!POSE_COCO) cocoFase.current = Math.max(0, cocoFase.current - d)
      const e = COCO_T - cocoFase.current
      const ss = THREE.MathUtils.smootherstep
      roda = e < 0.9 ? ss(e, 0, 0.9) : e < 6.9 ? 1 : 1 - ss(e, 6.9, 7.6)
      trote = (e < 0.9 ? Math.sin((Math.PI * e) / 0.9) : 0) + (e > 6.9 ? Math.sin((Math.PI * Math.min(e - 6.9, 0.7)) / 0.7) : 0)
      fareja = e < 1.3 ? Math.sin((Math.PI * e) / 1.3) : 0
      agacha = e < 1.5 ? ss(e, 0.9, 1.5) : e < 5.9 ? 1 : 1 - ss(e, 5.9, 6.5)
      esforco = e > 1.5 && e < 5.7 ? 1 : 0
      raspa = e > 6.5 && e < 7.1 ? Math.sin((Math.PI * (e - 6.5)) / 0.6) : 0
      if (antes < COCO_CAGOU && e >= COCO_CAGOU) onCagou()
    }
    // agacha a rodar à volta das patas da frente (ficam no chão); as de trás dobram para a frente e o rabo desce
    const tremer = esforco * (Math.sin(t * 38) * 0.006 + Math.sin(t * 23) * 0.003)
    const th = agacha * 0.14 + tremer
    const giro = roda * rodaAlvo.current
    const PF = 0.24
    const dx = PF * (1 - Math.cos(th))
    o.root.rotation.order = 'YZX'
    o.root.rotation.set(levantada * 0.06, giro, th)
    o.root.position.set(dx * Math.cos(giro), -PF * Math.sin(th) - agacha * 0.004, -dx * Math.sin(giro))
    const passo = Math.sin(t * 16) * 0.35 * trote
    o.pataFE.rotation.z = passo
    o.pataFD.rotation.z = -passo
    o.pataTE.rotation.x = -levantada * 1.05
    o.pataTE.rotation.z = levantada * 0.25 + agacha * 0.56 - passo - raspa * Math.max(0, Math.sin(t * 22)) * 0.6
    o.pataTD.rotation.z = agacha * 0.56 + passo - raspa * Math.max(0, Math.sin(t * 22 + Math.PI)) * 0.6
    o.pescoco.rotation.z += -0.45 * fareja - 0.12 * esforco * agacha
    o.cauda1.rotation.z = -agacha * 0.6
    // ânus: estica à volta do que está a sair (calculado em Cocos)
    o.anel.userData.formar?.(anus.current.furo, anus.current.saida)
    o.traseiro.getWorldPosition(origemCoco.current)
    o.traseiro.getWorldQuaternion(q)
    direcaoCoco.current.set(-0.98, -0.2, 0).normalize().applyQuaternion(q)
    o.pila.getWorldPosition(origemJato.current)
  })

  const toque = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    festas.current = 2.5
    onToque()
  }

  return (
    <group>
      <group
        scale={ESCALA}
        position={[-0.1, 0, 0]}
        onClick={toque}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <SimaoReal ref={cao} camadas={CAMADAS} />
      </group>
      <Jato ativo={jato} origem={origemJato} />
      <Tigela />
      {Array.from({ length: MAX_KEBABS }, (_, i) => (
        <Kebab key={i} i={i} kebabs={kebabs} fase={comer} />
      ))}
      <Cocos n={cocos} fase={cocoFase} origem={origemCoco} direcao={direcaoCoco} anus={anus} rodaAlvo={rodaAlvo} />
      <Chao poca={poca} />
    </group>
  )
})

/** Em ecrãs estreitos afasta a câmara para o salsicha caber inteiro. */
function Enquadrar() {
  const { camera, size } = useThree()
  useEffect(() => {
    const aspeto = size.width / size.height
    const k = aspeto < 1.25 ? Math.min(1.7, 1.25 / aspeto + 0.2) : 1
    camera.position.set(2.6 * k, 1.85 * k, 3.6 * k)
  }, [camera, size.width, size.height])
  return null
}

export default forwardRef<SimaoHandle, Props & { ativo: boolean }>(function Simao({ ativo, ...props }, ref) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      frameloop={ativo ? 'always' : 'never'}
      onCreated={({ camera }) => camera.layers.enable(CAMADA_PELO)}
      camera={{ position: [2.6, 1.85, 3.6], fov: 34 }}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
    >
      <Ambiente intensidade={0.55} />
      <hemisphereLight args={['#fff2dc', '#2a2a30', 0.5]} />
      <directionalLight position={[3, 5, 3]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-2, 2, 2, -2, 0.1, 15]} />
      </directionalLight>
      <directionalLight position={[-3, 2, -3]} intensity={0.9} color="#9bb8ff" />
      <Suspense fallback={null}>
        <Cao ref={ref} {...props} />
      </Suspense>
      <ContactShadows position={[0, 0.003, 0]} opacity={0.55} scale={5} blur={2.2} far={1.5} resolution={256} />
      <Enquadrar />
      <OrbitControls target={[0.1, 0.66, 0]} enablePan={false} enableZoom={false} minPolarAngle={Math.PI * 0.2} maxPolarAngle={Math.PI * 0.47} />
    </Canvas>
  )
})
