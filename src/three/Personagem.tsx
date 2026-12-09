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
 *  1. base de captura de movimento (idle e samba do Mixamo, reaproveitados por scripts/personagem/retarget.py);
 *  2. ajustes locais (coluna, cabeça a seguir o rato, dedos);
 *  3. gestos por IK no esqueleto já posado: a mão vai a alvos presos ao peito ou à boca e roda para uma
 *     orientação pedida, por isso tudo acompanha o corpo quando ele se mexe.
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

const DURACAO: Record<Gesto, number> = { acenar: 3.4, dancar: 8, musculo: 3.4, fumar: 5, entregar: 3.8 }
const MOMENTO: Record<Gesto, number> = { acenar: 1, dancar: 1, musculo: 1.2, fumar: 2.6, entregar: 1.5 }
/** troço da samba que se dança (segundos do clipe original) */
const SAMBA_INI = 1.2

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
const CLIPES = ANIM.clipes as Record<'idle' | 'agree' | 'nao' | 'samba', Clipe>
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

/** forma de lente "wayfarer": trapézio de cantos redondos, mais largo em cima */
function formaLente(w: number, h: number, folga = 0) {
  const s = new THREE.Shape()
  const a = w / 2 + folga
  const b = h / 2 + folga
  const r = Math.min(a, b) * 0.75
  const baixo = a * 0.8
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
      [gAro, armacao, -esp / 2 + 0.029],
      [gLente, lente, 0.027],
    ] as const) {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(L.c[0], L.c[1], L.c[2] + dz)
      m.rotation.y = lado * 0.2 // a armação abraça a cara (o lado do nariz fica mais à frente)
      m.castShadow = true
      g.add(m)
    }
    fora.push(new THREE.Vector3(L.c[0] + lado * (L.w / 2 + 0.006), L.c[1] + L.h * 0.3, L.c[2] + 0.016))
  }
  // ponte por cima do nariz
  const [a, b] = OCULOS.lentes
  const ponte = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.c[0] + a.w / 2, a.c[1] + a.h * 0.3, a.c[2] + 0.031),
        new THREE.Vector3((a.c[0] + b.c[0]) / 2, a.c[1] + a.h * 0.42, a.c[2] + 0.033),
        new THREE.Vector3(b.c[0] - b.w / 2, b.c[1] + b.h * 0.3, b.c[2] + 0.031),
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
    cena.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) {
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
    const porIndice = ANIM.ossos.map((n) => ossos[n])
    const pos = (n: string) => new THREE.Vector3().setFromMatrixPosition(ossos[n].bone.matrixWorld)
    const peitoRestInv = ossos.Spine2.bone.matrixWorld.clone().invert()
    const peitoRestQInv = ossos.Spine2.bone.getWorldQuaternion(new THREE.Quaternion()).invert()
    const ancaRestInv = ossos.Hips.bone.quaternion.clone().invert()
    const PES = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => ({ o: ossos[n], y: pos(n).y }))

    // óculos presos à cabeça
    prender(criarOculos(), ossos.Head.bone)
    // boca (para o fumo e o cigarro): um pouco abaixo do nariz, à frente da cara
    const boca = new THREE.Object3D()
    boca.position.set((OCULOS.lentes[0].c[0] + OCULOS.lentes[1].c[0]) / 2, OCULOS.lentes[0].c[1] - 0.085, OCULOS.plano - 0.012)
    boca.updateMatrixWorld(true)
    prender(boca, ossos.Head.bone)

    // cigarro entre o indicador e o médio da mão direita (na pose de descanso aponta para a frente)
    const base = pos('RightHandIndex2').lerp(pos('RightHandMiddle2'), 0.5)
    const cig = new THREE.Group()
    const papel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 }))
    const filtro = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.022, 10), new THREE.MeshStandardMaterial({ color: '#c98a3c', roughness: 0.7 }))
    const brasaMat = new THREE.MeshStandardMaterial({ color: '#ff5a1a', emissive: '#ff3a00', emissiveIntensity: 2.5 })
    const brasa = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), brasaMat)
    filtro.position.y = -0.035
    papel.position.y = 0.011
    brasa.position.y = 0.046
    brasa.scale.y = 0.5
    cig.add(papel, filtro, brasa)
    cig.position.copy(base)
    cig.rotation.x = Math.PI / 2 // ao longo de +Z
    cig.position.z += 0.025
    const ponta = new THREE.Object3D()
    ponta.position.y = 0.05
    const bocal = new THREE.Object3D()
    bocal.position.y = -0.046
    cig.add(ponta, bocal)
    cig.updateMatrixWorld(true)
    // posição do bocal no espaço da mão (fica constante)
    const bocalNaMao = new THREE.Vector3().setFromMatrixPosition(bocal.matrixWorld).applyMatrix4(ossos.RightHand.bone.matrixWorld.clone().invert())
    prender(cig, ossos.RightHandIndex2.bone)

    // bases de orientação das mãos em descanso: dedos (pulso → médio) e "polegar" (+Z ortogonalizado)
    const maoBase: Record<Lado, { inv: THREE.Quaternion; rest: THREE.Quaternion }> = {} as never
    for (const lado of ['Left', 'Right'] as Lado[]) {
      const q = quatBase(pos(lado + 'HandMiddle1').sub(pos(lado + 'Hand')), Z.clone(), new THREE.Quaternion()).invert()
      maoBase[lado] = { inv: q, rest: ossos[lado + 'Hand'].bone.getWorldQuaternion(new THREE.Quaternion()) }
    }
    return { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, peitoRestInv, peitoRestQInv, ancaRestInv, PES }
  }, [gltf])

  const { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, peitoRestInv, peitoRestQInv, ancaRestInv, PES } = rig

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
      for (const x of gestos.current) x.fim = Math.min(x.fim, x.t + 0.45)
      gestos.current = gestos.current.filter((x) => x.g !== g)
      gestos.current.push({ g, t: 0, fim: DURACAO[g], feito: false })
    },
  }))

  // ---------- ferramentas de pose ----------
  /** roda um osso à volta de um eixo dado no mundo de descanso, relativo ao pai (ajuste local) */
  const torcer = (nome: string, eixo: THREE.Vector3, ang: number) => {
    const o = ossos[nome]
    if (!o || !ang) return
    qa.setFromAxisAngle(va.copy(eixo).applyQuaternion(o.paiRestInv), ang)
    o.bone.quaternion.premultiply(qa)
  }
  /** roda um osso por `q` no mundo (precisa das matrizes do pai em dia) */
  const pq = new THREE.Quaternion()
  const rodarMundo = (b: THREE.Bone, q: THREE.Quaternion) => {
    b.parent!.getWorldQuaternion(pq)
    qb.copy(pq).invert().multiply(q).multiply(pq)
    b.quaternion.premultiply(qb)
    b.updateMatrixWorld(true)
  }
  const pS = new THREE.Vector3()
  const pE = new THREE.Vector3()
  const pW = new THREE.Vector3()
  const pE2 = new THREE.Vector3()
  const pT2 = new THREE.Vector3()
  const u = new THREE.Vector3()
  const v = new THREE.Vector3()
  /** IK de dois ossos no esqueleto já posado: o pulso vai a `alvo`, o cotovelo puxa para `polo` */
  const ik = (lado: Lado, alvo: THREE.Vector3, polo: THREE.Vector3, w: number) => {
    if (w <= 0.001) return
    const A = ossos[lado + 'Arm'].bone
    const F = ossos[lado + 'ForeArm'].bone
    const H = ossos[lado + 'Hand'].bone
    A.getWorldPosition(pS)
    F.getWorldPosition(pE)
    H.getWorldPosition(pW)
    const a = pE.distanceTo(pS)
    const b = pW.distanceTo(pE)
    // mistura-se o alvo e o plano do cotovelo (não as rotações): a mão faz um caminho direito e nada atravessa a barriga
    u.copy(pW).sub(pS).normalize()
    v.copy(pE).sub(pS)
    v.addScaledVector(u, -v.dot(u)).normalize() // polo atual
    vb.copy(polo).normalize()
    v.lerp(vb, w)
    u.copy(pW).lerp(alvo, w).sub(pS)
    const d = clamp(u.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995)
    u.normalize()
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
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
  const qDes = new THREE.Quaternion()
  const qCur = new THREE.Quaternion()
  /** orientação da mão pedida no mundo: para onde apontam os dedos e o lado do polegar */
  const maoPara = (lado: Lado, dedos: THREE.Vector3, polegar: THREE.Vector3, out: THREE.Quaternion) =>
    quatBase(dedos, polegar, out).multiply(maoBase[lado].inv).multiply(maoBase[lado].rest)
  const orientar = (lado: Lado, q: THREE.Quaternion, w: number) => {
    if (w <= 0.001) return
    const H = ossos[lado + 'Hand'].bone
    H.getWorldQuaternion(qCur)
    qc.copy(q).multiply(qCur.invert())
    rodarMundo(H, qc.slerp(ID, 1 - w))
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

  const tq = new THREE.Quaternion()
  const tq2 = new THREE.Quaternion()
  const hp = new THREE.Vector3()
  const hp2 = new THREE.Vector3()
  const alvo = new THREE.Vector3()
  const polo = new THREE.Vector3()
  const f1 = new THREE.Vector3()
  const f2 = new THREE.Vector3()
  const tempo = useRef(0)

  useFrame((s, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    tempo.current += dt
    const t = tempo.current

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
    const danca = peso.dancar ? ss(peso.dancar.e, 0, 0.6) * (1 - ss(peso.dancar.e, DURACAO.dancar - 0.8, DURACAO.dancar)) : 0

    // ---- 1. base: idle em ciclo, misturado com a samba ----
    const cI = CLIPES.idle
    const fI = ((t * ANIM.fps) % (cI.frames - 1) + (cI.frames - 1)) % (cI.frames - 1)
    const cS = CLIPES.samba
    const fS = Math.min((SAMBA_INI + (peso.dancar?.e ?? 0)) * ANIM.fps, cS.frames - 1.001)
    for (let k = 0; k < NB; k++) {
      const o = porIndice[k]
      if (!o) continue
      lerQuat(dados, cI, fI, k, o.bone.quaternion)
      if (danca > 0) o.bone.quaternion.slerp(lerQuat(dados, cS, fS, k, tq), danca)
    }
    const anca = ossos.Hips
    lerPos(dados, cI, fI, hp)
    if (danca > 0) {
      // a samba anda pela sala: fica só o balanço, centrado onde ele começou
      lerPos(dados, cS, fS, hp2).sub(lerPos(dados, cS, SAMBA_INI * ANIM.fps, vd))
      hp2.x *= 0.5
      hp2.z *= 0.35
      hp.lerp(hp2, danca)
    }
    anca.bone.position.copy(anca.restPos).add(hp)
    if (danca > 0) {
      // a samba dá voltas inteiras: fica só uma parte do rodopio, para ele não virar as costas à câmara
      vb.copy(Z).applyQuaternion(qa.copy(anca.bone.quaternion).multiply(ancaRestInv))
      anca.bone.quaternion.premultiply(qa.setFromAxisAngle(Y, -Math.atan2(vb.x, vb.z) * 0.8 * danca))
    }

    // ---- 2. ajustes locais ----
    // a cabeça segue o rato (devagar), menos quando está ocupado
    const ocupado = Math.max(danca, peso.fumar?.w ?? 0, peso.musculo?.w ?? 0)
    olhar.current.lerp(s.pointer, 1 - Math.exp(-dt * 3))
    const lx = clamp(olhar.current.x, -1, 1) * 0.5 * (1 - ocupado)
    const ly = clamp(olhar.current.y, -1, 1) * 0.25 * (1 - ocupado)
    torcer('Neck', Y, lx * 0.4)
    torcer('Head', Y, lx * 0.6)
    torcer('Neck', X, -ly * 0.4)
    torcer('Head', X, -ly * 0.6)
    // dedos que seguram o cigarro: anelar e mindinho fechados, indicador e médio a apertar
    const segura = 1 - danca * 0.5
    fechar('Right', 0.95 * segura, ['Ring', 'Pinky'])
    fechar('Right', 0.3 * segura, ['Index', 'Middle'], [1, 2])

    const ac = peso.acenar
    const mu = peso.musculo
    const fu = peso.fumar
    const en = peso.entregar
    if (ac) {
      torcer('Spine1', Z, -0.05 * ac.w)
      torcer('Head', Z, -0.1 * ac.w)
      torcer('Head', Y, 0.12 * ac.w)
      fechar('Left', -0.12 * ac.w)
    }
    if (mu) {
      const forca = chave(mu.e, [
        [0.4, 0],
        [0.7, 1],
        [1.0, 0.55],
        [1.3, 1],
        [1.6, 0.55],
        [2.0, 1],
        [2.6, 0.6],
      ])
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
      fechar('Right', (1.45 - 0.95 * segura) * mu.w, ['Ring', 'Pinky'])
      fechar('Right', (1.45 - 0.3 * segura) * mu.w, ['Index', 'Middle'], [1, 2])
      fechar('Right', 1.45 * mu.w, ['Index', 'Middle'], [3])
    }
    if (fu) {
      const e = fu.e
      const puxa = janela(e, 1.15, 1.35, 1.95, 2.2) // a chupar
      const deita = janela(e, 2.4, 2.7, 3.6, 4.3) // a deitar o fumo
      torcer('Spine2', X, -0.05 * puxa * fu.w) // o peito enche
      torcer('Head', X, (-0.05 * puxa - 0.2 * deita) * fu.w) // cabeça para trás a deitar o fumo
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
        [0.8, 0.14],
        [2.4, 0.12],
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
    if (danca > 0) {
      // os pés não saem do chão (nem entram por ele): o pé mais baixo fica à altura de descanso
      let desce = Infinity
      for (const p of PES) desce = Math.min(desce, p.o.bone.getWorldPosition(va).y - p.y)
      anca.bone.position.y -= desce * danca
      cena.updateMatrixWorld(true)
    }

    // ---- 3. IK ----
    // em descanso: o cigarro na mão direita, ao lado da barriga, com o antebraço dobrado
    const cigW = 1 - danca * 0.85
    ik('Right', noPeito(-0.33, 1.06, 0.2, alvo), dirPeito(-0.3, -1, -0.5, polo), cigW)
    orientar('Right', maoPara('Right', dirPeito(0.05, -0.25, 1, f1), dirPeito(0.15, 1, 0.25, f2), tq), cigW * 0.85)

    if (fu) {
      // leva o bocal do cigarro aos lábios: o pulso fica onde o bocal (fixo na mão) bate na boca
      const e = fu.e
      const sobe = chave(e, [
        [0.15, 0],
        [0.95, 1],
        [2.05, 1],
        [2.75, 0],
      ])
      const w = sobe * fu.w
      const qm = maoPara('Right', dirPeito(0.45, 1, 0.05, f1), dirPeito(-0.3, 0.1, 1, f2), tq)
      boca.getWorldPosition(alvo)
      alvo.sub(va.copy(bocalNaMao).applyQuaternion(qm))
      ik('Right', alvo, dirPeito(-1, -0.9, -0.1, polo), w)
      orientar('Right', qm, w)
    }

    if (ac) {
      // acenar com a mão livre: sobe com balanço, abana o antebraço à volta do cotovelo, desce
      const e = ac.e
      const sobe = balanco(ss(e, 0.05, 0.55) * 1.0) * (1 - ss(e, 2.6, 3.3))
      const fase = Math.max(0, e - 0.5) * 2.4 * Math.PI * 2
      const lado = Math.sin(fase) * ss(e, 0.45, 0.7) * (1 - ss(e, 2.4, 2.7))
      const atras = Math.sin(fase - 0.9) * ss(e, 0.45, 0.7) * (1 - ss(e, 2.4, 2.7))
      ik('Left', noPeito(0.42 + 0.09 * lado, 1.5 - 0.02 * lado * lado, 0.12, alvo), dirPeito(1, -0.75, -0.15, polo), sobe * ac.w)
      orientar('Left', maoPara('Left', dirPeito(-0.45 * atras, 1, 0.05, f1), dirPeito(-1, 0, 0.35, f2), tq), sobe * ac.w)
    }
    if (mu) {
      // bíceps duplo: cotovelos para fora à altura dos ombros, punhos à altura da cabeça
      const e = mu.e
      const sobe = balanco(ss(e, 0.05, 0.55)) * (1 - ss(e, 2.7, 3.3))
      const forca = chave(e, [
        [0.4, 0],
        [0.7, 1],
        [1.0, 0.55],
        [1.3, 1],
        [1.6, 0.55],
        [2.0, 1],
        [2.6, 0.6],
      ])
      const tremer = Math.sin(e * 47) * 0.004 * forca
      for (const [l, sg] of [
        ['Left', 1],
        ['Right', -1],
      ] as const) {
        ik(l, noPeito(sg * (0.37 - 0.03 * forca), 1.43 - 0.025 * forca + tremer, 0.02, alvo), dirPeito(sg, -0.2, -0.45, polo), sobe * mu.w)
        orientar(l, maoPara(l, dirPeito(-sg * 0.55, 0.8, -0.1, f1), dirPeito(0, 0.2, 1, f2), tq), sobe * mu.w * 0.8)
      }
    }
    if (en) {
      // estende o kebab com a mão esquerda, palma para cima
      const e = en.e
      const estica = balanco(ss(e, 0.1, 0.85)) * (1 - ss(e, 2.6, 3.5))
      const pulo = Math.sin(Math.max(0, e - 1.1) * 7) * 0.012 * janela(e, 1.1, 1.3, 2.1, 2.4)
      ik('Left', noPeito(0.16, 1.1 + pulo, 0.42, alvo), dirPeito(1, -1, -0.35, polo), estica * en.w)
      orientar('Left', maoPara('Left', dirPeito(-0.15, 0.05, 1, f1), dirPeito(1, 0.25, 0, f2), tq), estica * en.w)
      if (kebab.current) {
        // aparece com um "pop" na palma, de pé, com a abertura para cima, e desaparece quando é entregue
        const k = balanco(ss(e, 0.25, 0.6)) * (1 - ss(e, 2.3, 2.6))
        const K = kebab.current
        K.visible = k > 0.01
        K.scale.setScalar(0.55 * Math.max(k, 0))
        ossos.LeftHand.bone.getWorldPosition(va)
        ossos.LeftHandMiddle1.bone.getWorldPosition(vb)
        const frente = vb.sub(va).setY(0).normalize()
        K.position.copy(va).addScaledVector(frente, 0.075).add(vc.set(0, 0.085 * Math.max(k, 0) + 0.01, 0))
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
