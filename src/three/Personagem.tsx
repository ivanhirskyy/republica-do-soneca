import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DonerKebab } from './DonerKebab'
import OCULOS from './personaije-oculos.json'
import ANIM from './personaije-anim.json'

/*
 * O Personaije: malha MakeHuman ajustada às silhuetas da folha de referência, pintada com as fotografias,
 * com esqueleto de 52 ossos (nomes do Mixamo, dedos incluídos). De pé em y = 0, 1,60 m, virado para +Z.
 * Assume-se que o grupo do personagem não está rodado nem escalado (mundo = espaço do personagem).
 *
 * Animação em camadas:
 *  1. base de captura de movimento (idle do Mixamo, reaproveitado por scripts/personagem/retarget.py);
 *  2. ajustes locais (dança, coluna, cabeça a seguir o rato, dedos);
 *  3. braços e pernas por IK no esqueleto já posado: calcula-se a pose completa (mão no alvo, palma virada
 *     para onde se pede) e mistura-se com a de base por rotações, com um desvio para fora a meio do caminho
 *     para os braços contornarem a barriga.
 */

const BASE = import.meta.env.BASE_URL
const URL_MODELO = BASE + 'models/personagem.glb'
const URL_ANIM = BASE + 'models/personaije-anim.bin'

export type Gesto = 'acenar' | 'dancar' | 'musculo' | 'fumar' | 'entregar'
export interface PersonagemHandle {
  gesto: (g: Gesto) => void
}
interface Props {
  /** chamado no momento em que um gesto chega ao ponto alto (o fumo sai, o kebab é entregue) */
  onMomento?: (g: Gesto) => void
}

const DURACAO: Record<Gesto, number> = { acenar: 3.4, dancar: 7, musculo: 3.4, fumar: 5, entregar: 3.8 }
const MOMENTO: Record<Gesto, number> = { acenar: 1, dancar: 1, musculo: 1.2, fumar: 2.6, entregar: 1.6 }
/** ritmo da dança (batidas por segundo) */
const BATIDA = 1.8

interface Osso {
  bone: THREE.Bone
  /** rotação do pai no mundo, na pose de descanso (para converter eixos do mundo em eixos locais) */
  paiRestInv: THREE.Quaternion
  restPos: THREE.Vector3
}

interface Clipe {
  frames: number
  q: number
  p: number
}
const CLIPES = ANIM.clipes as Record<'idle' | 'agree' | 'nao', Clipe>
const NB = ANIM.ossos.length

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const ID = new THREE.Quaternion()
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const qc = new THREE.Quaternion()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vc = new THREE.Vector3()
const vd = new THREE.Vector3()
const m4 = new THREE.Matrix4()

const ss = THREE.MathUtils.smoothstep
const clamp = THREE.MathUtils.clamp
/** sobe de 0 a 1 entre a e b e volta a 0 entre c e d (suave) */
const janela = (e: number, a: number, b: number, c: number, d: number) => ss(e, a, b) * (1 - ss(e, c, d))
/** sai com um bocadinho de balanço para lá do alvo (easeOutBack) */
const balanco = (x: number) => {
  const k = 1.70158
  const u = clamp(x, 0, 1) - 1
  return 1 + (k + 1) * u * u * u + k * u * u
}
/** chaves [t, valor]: interpolação suave entre chaves seguidas */
function chave(e: number, ch: [number, number][]) {
  if (e <= ch[0][0]) return ch[0][1]
  for (let i = 1; i < ch.length; i++) {
    const [t1, v1] = ch[i]
    if (e <= t1) {
      const [t0, v0] = ch[i - 1]
      return v0 + (v1 - v0) * ss(e, t0, t1)
    }
  }
  return ch[ch.length - 1][1]
}

/** prende `obj` (com a geometria em coordenadas do mundo de descanso) a um osso, sem o mexer */
function prender(obj: THREE.Object3D, osso: THREE.Object3D) {
  obj.applyMatrix4(osso.matrixWorld.clone().invert())
  osso.add(obj)
}

/** forma de lente "wayfarer": retângulo de cantos pouco redondos, ligeiramente mais estreito em baixo */
function formaLente(w: number, h: number, folga = 0) {
  const s = new THREE.Shape()
  const a = w / 2 + folga
  const b = h / 2 + folga
  const r = Math.min(a, b) * 0.4
  const baixo = a * 0.93
  s.moveTo(-a + r, b)
  s.lineTo(a - r, b)
  s.quadraticCurveTo(a, b, a, b - r)
  s.lineTo(baixo, -b + r)
  s.quadraticCurveTo(baixo - r * 0.2, -b, baixo - r, -b)
  s.lineTo(-baixo + r, -b)
  s.quadraticCurveTo(-baixo + r * 0.2, -b, -baixo, -b + r)
  s.lineTo(-a, b - r)
  s.quadraticCurveTo(-a, b, -a + r, b)
  return s
}

function criarOculos() {
  const g = new THREE.Group()
  const armacao = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.25, metalness: 0.1 })
  // lente espelhada azul: degradê claro em cima, escuro em baixo, com um reflexo de céu
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g2 = c.getContext('2d')!
  const gr = g2.createLinearGradient(0, 0, 0, 64)
  gr.addColorStop(0, '#9fd8ff')
  gr.addColorStop(0.35, '#2f8cff')
  gr.addColorStop(1, '#06215c')
  g2.fillStyle = gr
  g2.fillRect(0, 0, 64, 64)
  // reflexo: uma faixa diagonal suave, só na metade de cima
  const rf = g2.createLinearGradient(0, 0, 0, 36)
  rf.addColorStop(0, 'rgba(255,255,255,0.4)')
  rf.addColorStop(1, 'rgba(255,255,255,0)')
  g2.fillStyle = rf
  g2.beginPath()
  g2.moveTo(14, 0)
  g2.lineTo(30, 0)
  g2.lineTo(20, 36)
  g2.lineTo(8, 36)
  g2.fill()
  const texLente = new THREE.CanvasTexture(c)
  texLente.colorSpace = THREE.SRGBColorSpace
  const esp = 0.006
  const fora: THREE.Vector3[] = []
  for (const L of OCULOS.lentes) {
    const lado = L.c[0] < 0 ? -1 : 1
    const aro = formaLente(L.w, L.h, 0.0075)
    aro.holes.push(formaLente(L.w, L.h))
    const gAro = new THREE.ExtrudeGeometry(aro, { depth: esp, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.001, bevelSegments: 2, curveSegments: 10 })
    const gLente = new THREE.ExtrudeGeometry(formaLente(L.w, L.h, 0.003), { depth: 0.0015, bevelEnabled: false, curveSegments: 10 })
    // UV da lente = coordenadas da forma: centra-se o degradê em cada lente
    const t = texLente.clone()
    t.repeat.set(1 / L.w, 1 / L.h)
    t.offset.set(0.5, 0.5)
    t.needsUpdate = true
    const lente = new THREE.MeshPhysicalMaterial({ map: t, metalness: 0.55, roughness: 0.06, clearcoat: 1, emissive: '#0a3a8a', emissiveIntensity: 0.25, envMapIntensity: 2 })
    for (const [geo, mat, dz] of [
      [gAro, armacao, 0.0012],
      [gLente, lente, 0.0025],
    ] as const) {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(L.c[0], L.c[1], L.c[2] + dz)
      m.rotation.y = lado * 0.12 // a armação abraça a cara
      m.castShadow = true
      g.add(m)
    }
    fora.push(new THREE.Vector3(L.c[0] + lado * (L.w / 2 + 0.006), L.c[1] + L.h * 0.3, L.c[2] + 0.002))
  }
  // ponte por cima do nariz
  const [a, b] = OCULOS.lentes
  const ponte = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.c[0] + a.w / 2, a.c[1] + a.h * 0.3, a.c[2] + 0.004),
        new THREE.Vector3((a.c[0] + b.c[0]) / 2, a.c[1] + a.h * 0.42, a.c[2] + 0.006),
        new THREE.Vector3(b.c[0] - b.w / 2, b.c[1] + b.h * 0.3, b.c[2] + 0.004),
      ),
      8,
      0.0028,
      6,
    ),
    armacao,
  )
  g.add(ponte)
  // hastes até às orelhas
  for (const p of fora) {
    const o = OCULOS.orelhas[p.x < 0 ? 0 : 1]
    const lado = p.x < 0 ? -1 : 1
    const fim = new THREE.Vector3(lado * (Math.abs(o[0]) - 0.012), p.y - 0.006, o[2])
    const meio = new THREE.Vector3(lado * (Math.abs(o[0]) - 0.006), p.y, (p.z + o[2]) / 2)
    const curva = new THREE.CatmullRomCurve3([p, meio, fim, fim.clone().add(new THREE.Vector3(-lado * 0.004, -0.02, -0.012))])
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 24, 0.0032, 6), armacao))
  }
  return g
}

/** gerador pseudo-aleatório com semente (a crista sai sempre igual) */
function aleatorio(semente: number) {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * a crista (moicano de gel): um volume de cabelo que sobe do couro cabeludo ao meio da cabeça,
 * da testa até à coroa, com madeixas em bico por cima, inclinadas para trás e para o centro.
 * Tudo em coordenadas do mundo de descanso.
 */
function criarCrista(geo: THREE.BufferGeometry) {
  const P = geo.attributes.position
  const N = geo.attributes.normal
  const LARG = 0.056
  const nv = P.count
  // peso de cada vértice na crista: faixa do meio, só onde a cabeça olha para cima
  const peso = new Float32Array(nv)
  let zMin = Infinity
  let zMax = -Infinity
  for (let v = 0; v < nv; v++) {
    const u = P.getX(v) / LARG
    if (Math.abs(u) >= 1 || P.getY(v) < OCULOS.crista.topo - 0.058) continue // acima da arcada das sobrancelhas
    const w = (1 - u * u) * ss(N.getY(v), 0.42, 0.78)
    if (w <= 0) continue
    peso[v] = w
    zMin = Math.min(zMin, P.getZ(v))
    zMax = Math.max(zMax, P.getZ(v))
  }
  const perfil = (z: number) => {
    const t = (z - zMin) / (zMax - zMin) // 0 coroa .. 1 testa
    return (0.45 + 0.55 * ss(t, 0.1, 0.7)) * ss(t, -0.02, 0.22) // remata na coroa sem degrau
  }
  const cabelo = new THREE.MeshStandardMaterial({ color: '#120e0b', roughness: 0.72, metalness: 0 })
  const g = new THREE.Group()

  // volume: os triângulos da faixa, empurrados para fora pela normal
  const tri: number[] = []
  const idx = geo.index
  const nt = idx ? idx.count : nv
  for (let k = 0; k < nt; k += 3) {
    const a = idx ? idx.getX(k) : k
    const b = idx ? idx.getX(k + 1) : k + 1
    const c = idx ? idx.getX(k + 2) : k + 2
    if (peso[a] > 0 || peso[b] > 0 || peso[c] > 0) tri.push(a, b, c)
  }
  const usados = [...new Set(tri)]
  const novo = new Map(usados.map((v, i) => [v, i]))
  const pos = new Float32Array(usados.length * 3)
  const pv = new THREE.Vector3()
  const nn = new THREE.Vector3()
  const topoVol: THREE.Vector3[] = []
  usados.forEach((v, i) => {
    pv.fromBufferAttribute(P, v)
    nn.fromBufferAttribute(N, v).normalize()
    const alto = peso[v] > 0 ? 0.019 * Math.pow(peso[v], 0.6) * perfil(pv.z) : 0
    pv.addScaledVector(nn, alto - 0.0015) // as bordas ficam rentes à pele
    pos.set([pv.x, pv.y, pv.z], i * 3)
    topoVol.push(pv.clone())
  })
  const gv = new THREE.BufferGeometry()
  gv.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  gv.setIndex(tri.map((v) => novo.get(v)!))
  gv.computeVertexNormals()
  const vol = new THREE.Mesh(gv, cabelo)
  vol.castShadow = true
  g.add(vol)

  // madeixas em bico, plantadas no volume
  const rnd = aleatorio(1917)
  const cone = new THREE.ConeGeometry(1, 1, 5, 1, true)
  cone.translate(0, 0.5, 0)
  const N_MAD = 1200
  const im = new THREE.InstancedMesh(cone, cabelo, N_MAD)
  im.castShadow = true
  const dir = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const esc = new THREE.Vector3()
  const m = new THREE.Matrix4()
  let n = 0
  for (let tent = 0; n < N_MAD && tent < N_MAD * 30; tent++) {
    const i = Math.floor(rnd() * usados.length)
    const v = usados[i]
    const w = peso[v]
    if (w < 0.05 || rnd() > 0.25 + w) continue
    pv.copy(topoVol[i])
    nn.fromBufferAttribute(N, v).normalize()
    const u = P.getX(v) / LARG
    const f = perfil(P.getZ(v))
    const h = (0.006 + 0.02 * rnd()) * (0.35 + 0.65 * w) * (0.3 + 0.7 * f)
    // para cima, para trás, e os das bordas a fecharem para o meio
    const t = (P.getZ(v) - zMin) / (zMax - zMin)
    dir.set(-u * 0.6 + (rnd() - 0.5) * 0.35, 0.8, -0.6 + 0.55 * ss(t, 0.75, 1) + (rnd() - 0.5) * 0.4)
    dir.addScaledVector(nn, 0.7).normalize()
    q.setFromUnitVectors(Y, dir)
    const r = 0.003 + 0.003 * rnd()
    esc.set(r, h, r * 0.7)
    pv.addScaledVector(nn, -0.004) // raiz dentro do volume
    m.compose(pv, q, esc)
    im.setMatrixAt(n++, m)
  }
  im.count = n
  im.instanceMatrix.needsUpdate = true
  im.frustumCulled = false
  g.add(im)
  return g
}

function texturaFumo() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31)
  gr.addColorStop(0, 'rgba(235,235,240,0.55)')
  gr.addColorStop(0.5, 'rgba(220,220,228,0.22)')
  gr.addColorStop(1, 'rgba(210,210,220,0)')
  x.fillStyle = gr
  x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

interface Baforada {
  s: THREE.Sprite
  vida: number
  max: number
  vel: THREE.Vector3
  cresce: number
}

/** matriz de rotação com colunas (dedos, polegar, dedos×polegar), depois de ortogonalizar */
function quatBase(dedos: THREE.Vector3, polegar: THREE.Vector3, out: THREE.Quaternion) {
  const f = vc.copy(dedos).normalize()
  const c = vd.copy(polegar).addScaledVector(f, -polegar.dot(f)).normalize()
  const n = va.copy(f).cross(c)
  m4.makeBasis(f, c, n)
  return out.setFromRotationMatrix(m4)
}

/** lê um quaternião de um clipe (frame fracionário, interpolação linear normalizada) */
function lerQuat(d: Int16Array, c: Clipe, f: number, k: number, out: THREE.Quaternion) {
  const i0 = Math.min(Math.floor(f), c.frames - 1)
  const u = f - i0
  const a = c.q + (i0 * NB + k) * 4
  const b = i0 + 1 < c.frames ? a + NB * 4 : a
  const s = d[a] * d[b] + d[a + 1] * d[b + 1] + d[a + 2] * d[b + 2] + d[a + 3] * d[b + 3] < 0 ? -u : u
  return out.set(d[a] * (1 - u) + d[b] * s, d[a + 1] * (1 - u) + d[b + 1] * s, d[a + 2] * (1 - u) + d[b + 2] * s, d[a + 3] * (1 - u) + d[b + 3] * s).normalize()
}
function lerPos(d: Int16Array, c: Clipe, f: number, out: THREE.Vector3) {
  const i0 = Math.min(Math.floor(f), c.frames - 1)
  const u = f - i0
  const a = c.p + i0 * 3
  const b = i0 + 1 < c.frames ? a + 3 : a
  return out.set(d[a] + (d[b] - d[a]) * u, d[a + 1] + (d[b + 1] - d[a + 1]) * u, d[a + 2] + (d[b + 2] - d[a + 2]) * u).multiplyScalar(1e-4)
}

type Lado = 'Left' | 'Right'
const DEDOS = ['Index', 'Middle', 'Ring', 'Pinky']

export const Personagem = forwardRef<PersonagemHandle, JSX.IntrinsicElements['group'] & Props>(function Personagem({ onMomento, ...props }, ref) {
  const gltf = useLoader(GLTFLoader, URL_MODELO)
  const bin = useLoader(THREE.FileLoader, URL_ANIM, (l) => l.setResponseType('arraybuffer')) as unknown as ArrayBuffer
  const dados = useMemo(() => new Int16Array(bin), [bin])

  const rig = useMemo(() => {
    const cena = gltf.scene
    let malha: THREE.SkinnedMesh | null = null
    cena.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) {
        malha = m
        m.castShadow = true
        m.receiveShadow = true
        m.frustumCulled = false
        const mat = m.material as THREE.MeshStandardMaterial
        mat.roughness = 0.62
        mat.metalness = 0
      }
    })
    cena.updateMatrixWorld(true)
    const ossos: Record<string, Osso> = {}
    cena.traverse((o) => {
      const b = o as THREE.Bone
      if (!b.isBone) return
      const pai = new THREE.Quaternion()
      b.parent?.getWorldQuaternion(pai)
      ossos[b.name.replace(/^mixamorig:?/, '')] = { bone: b, paiRestInv: pai.invert(), restPos: b.position.clone() }
    })

    // a cara (do queixo para cima) passa a seguir só o osso da cabeça: assim os óculos, presos a esse osso,
    // não descolam da cara quando ele vira ou inclina a cabeça
    if (malha) {
      const m = malha as THREE.SkinnedMesh
      const iCab = m.skeleton.bones.indexOf(ossos.Head.bone)
      const P = m.geometry.attributes.position
      const SI = m.geometry.attributes.skinIndex
      const SW = m.geometry.attributes.skinWeight
      for (let v = 0; v < P.count; v++) {
        const k = ss(P.getY(v), 1.37, 1.41)
        if (k <= 0) continue
        const w = [SW.getX(v), SW.getY(v), SW.getZ(v), SW.getW(v)].map((x) => x * (1 - k))
        const j = [SI.getX(v), SI.getY(v), SI.getZ(v), SI.getW(v)]
        let slot = j.indexOf(iCab)
        if (slot < 0) {
          slot = w.indexOf(Math.min(...w))
          w[slot] = 0
          j[slot] = iCab
        }
        w[slot] += k
        const soma = w[0] + w[1] + w[2] + w[3]
        SW.setXYZW(v, w[0] / soma, w[1] / soma, w[2] / soma, w[3] / soma)
        SI.setXYZW(v, j[0], j[1], j[2], j[3])
      }
      SW.needsUpdate = true
      SI.needsUpdate = true
    }

    const porIndice = ANIM.ossos.map((n) => ossos[n])
    const pos = (n: string) => new THREE.Vector3().setFromMatrixPosition(ossos[n].bone.matrixWorld)
    const peitoRestInv = ossos.Spine2.bone.matrixWorld.clone().invert()
    const peitoRestQInv = ossos.Spine2.bone.getWorldQuaternion(new THREE.Quaternion()).invert()
    const PES = (['Left', 'Right'] as Lado[]).map((l) => ({
      lado: l,
      tornozelo: pos(l + 'Foot'),
      rest: ossos[l + 'Foot'].bone.getWorldQuaternion(new THREE.Quaternion()),
    }))

    // óculos presos à cabeça
    prender(criarOculos(), ossos.Head.bone)
    // a crista, também presa à cabeça
    if (malha) prender(criarCrista((malha as THREE.SkinnedMesh).geometry), ossos.Head.bone)
    // boca (centro dos lábios, dos marcos da fotografia), um pouco à frente
    const boca = new THREE.Object3D()
    boca.position.set(OCULOS.boca[0], OCULOS.boca[1], OCULOS.boca[2] + 0.004)
    boca.updateMatrixWorld(true)
    prender(boca, ossos.Head.bone)

    // palma de cada mão em descanso: dedos (pulso → médio) e normal da palma (do lado de dentro da mão)
    const palma = (l: Lado) => {
      const f = pos(l + 'HandMiddle1').sub(pos(l + 'Hand')).normalize()
      const n = f.clone().cross(pos(l + 'HandIndex1').sub(pos(l + 'HandPinky1'))).normalize()
      if (n.x * (l === 'Right' ? 1 : -1) < 0) n.negate() // em descanso as palmas viram-se para o corpo
      return { f, n }
    }
    const maoBase = {} as Record<Lado, { inv: THREE.Quaternion; rest: THREE.Quaternion }>
    for (const l of ['Left', 'Right'] as Lado[]) {
      const { f, n } = palma(l)
      maoBase[l] = { inv: quatBase(f, n, new THREE.Quaternion()).invert(), rest: ossos[l + 'Hand'].bone.getWorldQuaternion(new THREE.Quaternion()) }
    }

    // cigarro entre o indicador e o médio da mão direita, atravessado na mão: filtro do lado da palma, brasa do lado de fora
    const { n: nR } = palma('Right')
    const base = pos('RightHandIndex1').lerp(pos('RightHandIndex2'), 0.55).lerp(pos('RightHandMiddle1').lerp(pos('RightHandMiddle2'), 0.55), 0.5)
    const cig = new THREE.Group()
    const papel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 }))
    const filtro = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.022, 10), new THREE.MeshStandardMaterial({ color: '#c98a3c', roughness: 0.7 }))
    const brasaMat = new THREE.MeshStandardMaterial({ color: '#ff5a1a', emissive: '#ff3a00', emissiveIntensity: 2.5 })
    const brasa = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), brasaMat)
    filtro.position.y = -0.017
    papel.position.y = 0.029
    brasa.position.y = 0.0645
    brasa.scale.y = 0.5
    const ponta = new THREE.Object3D()
    ponta.position.y = 0.068
    const bocal = new THREE.Object3D()
    bocal.position.y = -0.028
    cig.add(papel, filtro, brasa, ponta, bocal)
    cig.position.copy(base)
    cig.quaternion.setFromUnitVectors(Y, nR.clone().negate()) // +y do cigarro = para fora das costas da mão
    cig.updateMatrixWorld(true)
    const bocalNaMao = new THREE.Vector3().setFromMatrixPosition(bocal.matrixWorld).applyMatrix4(ossos.RightHand.bone.matrixWorld.clone().invert())
    prender(cig, ossos.RightHandIndex1.bone)

    return { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, peitoRestInv, peitoRestQInv, PES }
  }, [gltf])

  const { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, peitoRestInv, peitoRestQInv, PES } = rig

  // ---------- fumo ----------
  const fumo = useMemo(() => {
    const tex = texturaFumo()
    const lista: Baforada[] = []
    for (let i = 0; i < 120; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }))
      s.visible = false
      lista.push({ s, vida: 0, max: 1, vel: new THREE.Vector3(), cresce: 1 })
    }
    return lista
  }, [])
  const grupoFumo = useRef<THREE.Group>(null)
  const soltar = (de: THREE.Vector3, vel: THREE.Vector3, max: number, tam: number, cresce: number) => {
    const b = fumo.find((f) => f.vida <= 0)
    if (!b || !grupoFumo.current) return
    grupoFumo.current.worldToLocal(b.s.position.copy(de))
    b.vel.copy(vel)
    b.vida = b.max = max
    b.cresce = cresce
    b.s.scale.setScalar(tam)
    b.s.visible = true
  }

  // ---------- gestos ----------
  const gestos = useRef<{ g: Gesto; t: number; fim: number; feito: boolean }[]>([])
  const kebab = useRef<THREE.Group>(null)
  const olhar = useRef(new THREE.Vector2())
  useImperativeHandle(ref, () => ({
    gesto: (g) => {
      // o gesto novo manda: os outros acabam depressa (sem saltos)
      for (const x of gestos.current) x.fim = Math.min(x.fim, x.t + 0.5)
      gestos.current = gestos.current.filter((x) => x.g !== g)
      gestos.current.push({ g, t: 0, fim: DURACAO[g], feito: false })
    },
  }))

  // ---------- ferramentas de pose ----------
  const T = useMemo(
    () => ({
      pq: new THREE.Quaternion(),
      pS: new THREE.Vector3(),
      pE: new THREE.Vector3(),
      pW: new THREE.Vector3(),
      pE2: new THREE.Vector3(),
      pT2: new THREE.Vector3(),
      u: new THREE.Vector3(),
      v: new THREE.Vector3(),
      q0: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
      q1: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()],
      qCur: new THREE.Quaternion(),
      qMao: new THREE.Quaternion(),
      alvo: new THREE.Vector3(),
      polo: new THREE.Vector3(),
      f1: new THREE.Vector3(),
      f2: new THREE.Vector3(),
      hp: new THREE.Vector3(),
      tq: new THREE.Quaternion(),
      tq2: new THREE.Quaternion(),
    }),
    [],
  )
  /** roda um osso à volta de um eixo dado no mundo de descanso, relativo ao pai (ajuste local) */
  const torcer = (nome: string, eixo: THREE.Vector3, ang: number) => {
    const o = ossos[nome]
    if (!o || !ang) return
    qa.setFromAxisAngle(va.copy(eixo).applyQuaternion(o.paiRestInv), ang)
    o.bone.quaternion.premultiply(qa)
  }
  /** roda um osso por `q` no mundo (precisa das matrizes do pai em dia) */
  const rodarMundo = (b: THREE.Bone, q: THREE.Quaternion) => {
    b.parent!.getWorldQuaternion(T.pq)
    qb.copy(T.pq).invert().multiply(q).multiply(T.pq)
    b.quaternion.premultiply(qb)
    b.updateMatrixWorld(true)
  }
  /** IK de dois ossos (pose completa): a ponta vai a `alvo`, a articulação do meio puxa para `polo` */
  const ik2 = (A: THREE.Bone, F: THREE.Bone, H: THREE.Bone, alvo: THREE.Vector3, polo: THREE.Vector3) => {
    const { pS, pE, pW, pE2, pT2, u, v } = T
    A.getWorldPosition(pS)
    F.getWorldPosition(pE)
    H.getWorldPosition(pW)
    const a = pE.distanceTo(pS)
    const b = pW.distanceTo(pE)
    u.copy(alvo).sub(pS)
    const d = clamp(u.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995)
    u.normalize()
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    v.copy(polo).normalize()
    v.addScaledVector(u, -v.dot(u)).normalize()
    pE2.copy(pS).addScaledVector(u, a * cosA).addScaledVector(v, a * Math.sqrt(1 - cosA * cosA))
    pT2.copy(pS).addScaledVector(u, d)
    qc.setFromUnitVectors(va.copy(pE).sub(pS).normalize(), vb.copy(pE2).sub(pS).normalize())
    rodarMundo(A, qc)
    F.getWorldPosition(pE)
    H.getWorldPosition(pW)
    qc.setFromUnitVectors(va.copy(pW).sub(pE).normalize(), vb.copy(pT2).sub(pE).normalize())
    rodarMundo(F, qc)
  }
  /** orientação pedida para a mão: para onde apontam os dedos e para onde vira a palma */
  const maoPara = (lado: Lado, dedos: THREE.Vector3, palma: THREE.Vector3, out: THREE.Quaternion) =>
    quatBase(dedos, palma, out).multiply(maoBase[lado].inv).multiply(maoBase[lado].rest)
  /**
   * braço completo: calcula a pose com a mão em `alvo` e a palma em `qMao`, e mistura-a com a pose atual
   * (peso w) por rotações. A meio da mistura o braço afasta-se do corpo (`desvio`, rad) para contornar a barriga.
   */
  const braco = (lado: Lado, alvo: THREE.Vector3, polo: THREE.Vector3, qMao: THREE.Quaternion | null, w: number, desvio = 0.25) => {
    if (w <= 0.001) return
    const ossosB = [ossos[lado + 'Arm'].bone, ossos[lado + 'ForeArm'].bone, ossos[lado + 'Hand'].bone]
    ossosB.forEach((b, i) => T.q0[i].copy(b.quaternion))
    ik2(ossosB[0], ossosB[1], ossosB[2], alvo, polo)
    if (qMao) {
      ossosB[2].getWorldQuaternion(T.qCur)
      rodarMundo(ossosB[2], qc.copy(qMao).multiply(T.qCur.invert()))
    }
    if (w < 0.999) {
      ossosB.forEach((b, i) => b.quaternion.copy(T.q0[i].slerp(T.q1[i].copy(b.quaternion), w)))
      ossosB[0].updateMatrixWorld(true)
      const ang = Math.sin(Math.PI * w) * desvio
      if (ang) rodarMundo(ossosB[0], qc.setFromAxisAngle(dirPeito(0, 0, 1, vc), lado === 'Left' ? ang : -ang))
    }
  }
  /** dobra os dedos (0 = abertos como em descanso, 1,5 = punho) */
  const fechar = (lado: Lado, ang: number, dedos = DEDOS, falanges = [1, 2, 3]) => {
    const sg = lado === 'Left' ? -1 : 1
    for (const d of dedos) for (const k of falanges) torcer(`${lado}Hand${d}${k}`, Z, sg * ang * (k === 1 ? 0.8 : 1))
  }
  /** ponto/direção dados no espaço de descanso, presos ao peito tal como está agora */
  const noPeito = (x: number, y: number, z: number, out: THREE.Vector3) =>
    out.set(x, y, z).applyMatrix4(peitoRestInv).applyMatrix4(ossos.Spine2.bone.matrixWorld)
  const dirPeito = (x: number, y: number, z: number, out: THREE.Vector3) =>
    out.set(x, y, z).applyQuaternion(qa.copy(ossos.Spine2.bone.getWorldQuaternion(qb)).multiply(peitoRestQInv))

  const tempo = useRef(0)

  useFrame((s, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    tempo.current += dt
    const t = tempo.current
    const { alvo, polo, f1, f2, hp, tq, tq2 } = T

    // ---- que gestos estão a correr e com que peso ----
    gestos.current = gestos.current.filter((x) => (x.t += dt) < x.fim)
    const peso: Partial<Record<Gesto, { e: number; w: number }>> = {}
    for (const gx of gestos.current) {
      const w = ss(gx.t, 0, 0.35) * (1 - ss(gx.t, gx.fim - 0.5, gx.fim))
      peso[gx.g] = { e: gx.t, w }
      if (!gx.feito && gx.t >= MOMENTO[gx.g]) {
        gx.feito = true
        onMomento?.(gx.g)
      }
    }
    const da = peso.dancar
    const dw = da ? ss(da.e, 0, 0.6) * (1 - ss(da.e, DURACAO.dancar - 0.7, DURACAO.dancar)) : 0
    const ac = peso.acenar
    const mu = peso.musculo
    const fu = peso.fumar
    const en = peso.entregar

    // ---- 1. base: idle em ciclo ----
    const cI = CLIPES.idle
    const fI = ((t * ANIM.fps) % (cI.frames - 1) + (cI.frames - 1)) % (cI.frames - 1)
    for (let k = 0; k < NB; k++) {
      const o = porIndice[k]
      if (o) lerQuat(dados, cI, fI, k, o.bone.quaternion)
    }
    const anca = ossos.Hips
    anca.bone.position.copy(anca.restPos).add(lerPos(dados, cI, fI, hp))

    // ---- 2. ajustes locais ----
    // dança: anca a balançar de lado a lado, a descer em cada batida (os joelhos dobram, os pés ficam no chão)
    const fase = da ? Math.PI * BATIDA * da.e : 0
    const lado = Math.sin(fase)
    const desce = lado * lado
    const pulso = Math.sin(2 * fase)
    // a meio da dança: "raise the roof", as mãos empurram o teto em cada batida
    const teto = da ? janela(da.e, 2.6, 3.1, 5.2, 5.7) : 0
    if (dw > 0) {
      anca.bone.position.x += 0.065 * lado * dw
      anca.bone.position.y -= 0.065 * desce * dw
      torcer('Hips', Z, -0.1 * lado * dw)
      torcer('Hips', Y, 0.16 * Math.sin(fase + 0.6) * dw)
      torcer('Spine1', Z, 0.09 * lado * dw)
      torcer('Spine2', Z, 0.05 * lado * dw)
      torcer('Spine2', Y, -0.2 * Math.sin(fase + 0.6) * dw)
      torcer('Spine1', X, 0.06 * dw)
      torcer('Neck', X, 0.12 * desce * dw)
      torcer('Head', Z, 0.1 * lado * dw)
      torcer('Head', Y, 0.15 * Math.sin(fase * 0.5) * dw)
      torcer('LeftShoulder', Z, 0.1 * pulso * dw)
      torcer('RightShoulder', Z, 0.1 * pulso * dw)
      fechar('Left', 1.1 * dw * (1 - teto))
    }
    // a cabeça segue o rato (devagar e pouco), menos quando está ocupado
    const ocupado = Math.max(dw, fu?.w ?? 0, mu?.w ?? 0)
    olhar.current.lerp(s.pointer, 1 - Math.exp(-dt * 2.5))
    const lx = clamp(olhar.current.x, -1, 1) * 0.32 * (1 - ocupado)
    const ly = clamp(olhar.current.y, -1, 1) * 0.14 * (1 - ocupado)
    torcer('Neck', Y, lx * 0.4)
    torcer('Head', Y, lx * 0.6)
    torcer('Neck', X, -ly * 0.4)
    torcer('Head', X, -ly * 0.6)
    // dedos que seguram o cigarro: anelar e mindinho fechados, indicador e médio a apertar
    fechar('Right', 0.95, ['Ring', 'Pinky'])
    fechar('Right', 0.35, ['Index', 'Middle'], [1, 2])

    if (ac) {
      torcer('Spine1', Z, -0.05 * ac.w)
      torcer('Head', Z, -0.1 * ac.w)
      torcer('Head', Y, 0.12 * ac.w)
      fechar('Left', -0.12 * ac.w)
    }
    const forca = mu
      ? chave(mu.e, [
          [0.4, 0],
          [0.7, 1],
          [1.0, 0.55],
          [1.3, 1],
          [1.6, 0.55],
          [2.0, 1],
          [2.6, 0.6],
        ])
      : 0
    if (mu) {
      torcer('Spine1', X, -0.07 * mu.w) // peito para fora
      torcer('Spine2', X, -0.05 * mu.w)
      torcer('LeftShoulder', Z, 0.12 * forca * mu.w)
      torcer('RightShoulder', Z, -0.12 * forca * mu.w)
      // olha para um bíceps, depois para o outro
      const vira = chave(mu.e, [
        [0.5, 0],
        [0.9, 0.55],
        [1.5, 0.55],
        [1.9, -0.55],
        [2.5, -0.55],
        [2.9, 0],
      ])
      torcer('Head', Y, vira * mu.w)
      torcer('Head', X, 0.08 * Math.abs(vira) * mu.w)
      fechar('Left', 1.45 * mu.w)
      fechar('Right', 0.5 * mu.w, ['Ring', 'Pinky'])
      fechar('Right', 1.1 * mu.w, ['Index', 'Middle'], [1, 2])
      fechar('Right', 1.45 * mu.w, ['Index', 'Middle'], [3])
    }
    if (fu) {
      const e = fu.e
      const puxa = janela(e, 1.15, 1.35, 1.95, 2.2) // a puxar
      const deita = janela(e, 2.4, 2.7, 3.6, 4.3) // a deitar o fumo
      torcer('Spine2', X, -0.05 * puxa * fu.w) // o peito enche
      torcer('Head', X, (0.04 * puxa - 0.2 * deita) * fu.w) // inclina-se para o cigarro, depois cabeça para trás
      torcer('Neck', X, -0.08 * deita * fu.w)
      brasaMat.emissiveIntensity = 2.5 + 7 * puxa
      if (deita > 0.3 && grupoFumo.current) {
        boca.getWorldPosition(va)
        const dir = vb.set(0, 0.55, 1).applyQuaternion(ossos.Head.bone.getWorldQuaternion(qc)).multiplyScalar(0.42)
        const n = Math.random() < dt * 30 ? 2 : 0
        for (let k = 0; k < n; k++)
          soltar(va, vc.copy(dir).add(vd.set((Math.random() - 0.5) * 0.12, Math.random() * 0.06, (Math.random() - 0.5) * 0.12)), 2.6, 0.025, 0.17)
      }
    } else brasaMat.emissiveIntensity = 2.5
    if (en) {
      const e = en.e
      const inclina = chave(e, [
        [0, 0],
        [0.25, -0.04],
        [0.8, 0.12],
        [2.4, 0.1],
        [3.2, 0],
      ])
      torcer('Spine1', X, inclina * en.w)
      torcer('Spine', Y, 0.1 * en.w)
      fechar('Left', -0.1 * en.w)
      // acena que sim enquanto entrega (clipe "agree", só no pescoço e cabeça)
      const fA = clamp((e - 1.0) * ANIM.fps, 0, CLIPES.agree.frames - 1.001)
      for (const n of ['Neck', 'Head']) {
        const k = ANIM.ossos.indexOf(n)
        lerQuat(dados, CLIPES.agree, 0, k, tq2).invert()
        tq2.multiply(lerQuat(dados, CLIPES.agree, fA, k, tq))
        ossos[n].bone.quaternion.multiply(tq.copy(ID).slerp(tq2, en.w))
      }
    }
    cena.updateMatrixWorld(true)

    // ---- 3. IK ----
    // pernas: na dança os pés ficam onde estão em descanso e os joelhos dobram (sempre para a frente)
    if (dw > 0) {
      for (const p of PES) {
        const A = ossos[p.lado + 'UpLeg'].bone
        const F = ossos[p.lado + 'Leg'].bone
        const H = ossos[p.lado + 'Foot'].bone
        const q0 = [A.quaternion.clone(), F.quaternion.clone()]
        ik2(A, F, H, p.tornozelo, polo.set(p.lado === 'Left' ? 0.15 : -0.15, 0, 1))
        A.quaternion.copy(q0[0].slerp(A.quaternion, dw))
        F.quaternion.copy(q0[1].slerp(F.quaternion, dw))
        A.updateMatrixWorld(true)
        // planta do pé paralela ao chão
        H.getWorldQuaternion(T.qCur)
        rodarMundo(H, qc.copy(p.rest).multiply(T.qCur.invert()).slerp(ID, 1 - dw))
      }
    }

    // braço direito em descanso: cigarro ao lado da barriga, palma para baixo, brasa para cima;
    // na dança bomba ao ritmo
    noPeito(-0.34, 1.05, 0.19, alvo)
    f1.set(0.1, -0.1, 1)
    f2.set(0.75, -0.6, 0.1)
    if (dw > 0) {
      alvo.lerp(noPeito(-0.37, 1.07 - 0.09 * pulso, 0.22 + 0.03 * pulso, vd), dw)
      alvo.lerp(noPeito(-0.33, 1.5 - 0.07 * Math.abs(pulso), 0.1, vd), teto * dw)
      f1.lerp(vd.set(0.5, 0.1, -0.5), teto * dw)
      f2.lerp(vd.set(0, 1, 0.15), teto * dw)
    }
    braco('Right', alvo, dirPeito(-0.3, -1, -0.5 + 0.3 * teto, polo), maoPara('Right', dirPeito(f1.x, f1.y, f1.z, f1), dirPeito(f2.x, f2.y, f2.z, f2), T.qMao), 1)

    if (fu) {
      // leva o bocal do cigarro aos lábios: palma virada para a cara, dedos para cima, o pulso onde o bocal bate na boca
      const e = fu.e
      const sobe = chave(e, [
        [0.15, 0],
        [0.95, 1],
        [2.05, 1],
        [2.75, 0],
      ])
      const qm = maoPara('Right', dirPeito(0.35, 1, 0.1, f1), dirPeito(0.2, 0, -1, f2), T.qMao)
      boca.getWorldPosition(alvo)
      alvo.sub(va.copy(bocalNaMao).applyQuaternion(qm))
      braco('Right', alvo, dirPeito(-1, -0.9, -0.2, polo), qm, sobe * fu.w, 0.12)
    }

    // braço esquerdo: na dança bomba também, com o punho fechado
    if (dw > 0) {
      noPeito(0.37, 1.07 + 0.09 * pulso, 0.22 - 0.03 * pulso, alvo).lerp(noPeito(0.33, 1.5 - 0.07 * Math.abs(pulso), 0.1, vd), teto)
      f1.set(-0.05, -0.3, 1).lerp(vd.set(-0.5, 0.1, -0.5), teto)
      f2.set(-0.45, -0.85, 0.1).lerp(vd.set(0, 1, 0.15), teto)
      braco('Left', alvo, dirPeito(0.3, -1, -0.5 + 0.3 * teto, polo), maoPara('Left', dirPeito(f1.x, f1.y, f1.z, f1), dirPeito(f2.x, f2.y, f2.z, f2), T.qMao), dw, 0.3)
    }
    if (ac) {
      // acenar com a mão livre: sobe com balanço, abana o antebraço à volta do cotovelo, desce
      const e = ac.e
      const sobe = balanco(ss(e, 0.05, 0.55)) * (1 - ss(e, 2.6, 3.3))
      const fa = Math.max(0, e - 0.5) * 2.4 * Math.PI * 2
      const amp = ss(e, 0.45, 0.7) * (1 - ss(e, 2.4, 2.7))
      const l = Math.sin(fa) * amp
      const atras = Math.sin(fa - 0.9) * amp
      braco(
        'Left',
        noPeito(0.42 + 0.09 * l, 1.5 - 0.02 * l * l, 0.12, alvo),
        dirPeito(1, -0.75, -0.15, polo),
        maoPara('Left', dirPeito(-0.45 * atras, 1, 0.05, f1), dirPeito(0, 0, 1, f2), T.qMao),
        Math.min(1, sobe) * ac.w,
        0.2,
      )
    }
    if (mu) {
      // bíceps duplo: cotovelos para fora à altura dos ombros, punhos à altura da cabeça, palmas para a cabeça
      const e = mu.e
      const sobe = Math.min(1, balanco(ss(e, 0.05, 0.55))) * (1 - ss(e, 2.7, 3.3))
      const tremer = Math.sin(e * 47) * 0.004 * forca
      for (const [l, sg] of [
        ['Left', 1],
        ['Right', -1],
      ] as const) {
        braco(
          l,
          noPeito(sg * (0.37 - 0.03 * forca), 1.43 - 0.025 * forca + tremer, 0.02, alvo),
          dirPeito(sg, -0.2, -0.45, polo),
          maoPara(l, dirPeito(0, 1, -0.15, f1), dirPeito(-sg, 0, 0.2, f2), T.qMao),
          sobe * mu.w,
          0.15,
        )
      }
    }
    if (en) {
      // estende o kebab com a mão esquerda, palma para cima
      const e = en.e
      const estica = Math.min(1, balanco(ss(e, 0.1, 0.85))) * (1 - ss(e, 2.6, 3.5))
      const pulo = Math.sin(Math.max(0, e - 1.1) * 7) * 0.012 * janela(e, 1.1, 1.3, 2.1, 2.4)
      braco('Left', noPeito(0.16, 1.1 + pulo, 0.42, alvo), dirPeito(1, -1, -0.35, polo), maoPara('Left', dirPeito(-0.15, 0.05, 1, f1), dirPeito(0, 1, 0, f2), T.qMao), estica * en.w, 0.4)
      if (kebab.current) {
        // aparece com um "pop" na palma, de pé, com a abertura para cima, e desaparece quando é entregue
        const k = balanco(ss(e, 0.25, 0.6)) * (1 - ss(e, 2.3, 2.6))
        const K = kebab.current
        K.visible = k > 0.01
        K.scale.setScalar(0.5 * Math.max(k, 0))
        ossos.LeftHand.bone.getWorldPosition(va)
        ossos.LeftHandMiddle1.bone.getWorldPosition(vb)
        const frente = vb.sub(va).setY(0).normalize()
        K.position.copy(va).addScaledVector(frente, 0.07).add(vc.set(0, 0.075 * Math.max(k, 0) + 0.015, 0))
        m4.makeBasis(frente, Y, vd.copy(frente).cross(Y))
        K.quaternion.setFromRotationMatrix(m4)
      }
    } else if (kebab.current) kebab.current.visible = false

    // ---- fumo: fio fino da brasa e as baforadas ----
    if (grupoFumo.current && Math.random() < dt * 9) {
      ponta.getWorldPosition(va)
      soltar(va, vb.set((Math.random() - 0.5) * 0.02, 0.16 + Math.random() * 0.05, (Math.random() - 0.5) * 0.02), 2.2, 0.02, 0.09)
    }
    for (const f of fumo) {
      if (f.vida <= 0) continue
      f.vida -= dt
      if (f.vida <= 0) {
        f.s.visible = false
        continue
      }
      const k = 1 - f.vida / f.max
      f.vel.y += dt * 0.05
      f.vel.multiplyScalar(1 - dt * 0.9)
      f.s.position.addScaledVector(f.vel, dt)
      f.s.position.x += Math.sin(t * 1.7 + f.max * 10 + k * 4) * dt * 0.03
      f.s.scale.addScalar(f.cresce * dt)
      ;(f.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.6 * (1 - k * 0.5)
    }
  })

  return (
    <group {...props}>
      <primitive object={cena} />
      <group ref={grupoFumo}>
        {fumo.map((f, i) => (
          <primitive key={i} object={f.s} />
        ))}
      </group>
      <group ref={kebab} visible={false}>
        <DonerKebab />
      </group>
    </group>
  )
})
