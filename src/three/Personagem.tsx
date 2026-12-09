import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { createPortal, useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DonerKebab } from './DonerKebab'
import OCULOS from './personaije-oculos.json'

/*
 * O Personaije: malha MakeHuman ajustada às silhuetas da folha de referência, pintada com as fotografias,
 * com esqueleto de 52 ossos (nomes do Mixamo, dedos incluídos). De pé em y = 0, 1,60 m, virado para +Z.
 * Óculos de sol, cigarro e fumo são acrescentados aqui e presos aos ossos.
 * Os gestos são procedimentais: cada osso roda à volta de eixos do mundo, medidos na pose de descanso.
 */

const URL = import.meta.env.BASE_URL + 'models/personagem.glb'

export type Gesto = 'acenar' | 'dancar' | 'musculo' | 'fumar' | 'entregar'
export interface PersonagemHandle {
  gesto: (g: Gesto) => void
}
interface Props {
  /** chamado no momento em que um gesto chega ao ponto alto (o fumo sai, o kebab é entregue) */
  onMomento?: (g: Gesto) => void
}

const DURACAO: Record<Gesto, number> = { acenar: 3.2, dancar: 6.5, musculo: 3.0, fumar: 4.6, entregar: 3.6 }
const MOMENTO: Record<Gesto, number> = { acenar: 1, dancar: 1, musculo: 1, fumar: 2.3, entregar: 1.6 }

interface Osso {
  bone: THREE.Bone
  /** posição no mundo na pose de descanso */
  mundo: THREE.Vector3
  rest: THREE.Quaternion
  paiRest: THREE.Quaternion
  paiRestInv: THREE.Quaternion
  restPos: THREE.Vector3
}

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const qa = new THREE.Quaternion()
const qt = new THREE.Quaternion()
const va = new THREE.Vector3()

const envelope = (t: number, d: number, f = 0.45) => THREE.MathUtils.smoothstep(t, 0, f) * (1 - THREE.MathUtils.smoothstep(t, d - f, d))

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
  const lente = new THREE.MeshPhysicalMaterial({
    color: '#2f8cff',
    emissive: '#0a3a8a',
    emissiveIntensity: 0.35,
    metalness: 1,
    roughness: 0.08,
    clearcoat: 1,
    iridescence: 0.6,
    iridescenceIOR: 1.6,
    envMapIntensity: 2.2,
  })
  const esp = 0.006
  const fora: THREE.Vector3[] = []
  OCULOS.lentes.forEach((L, i) => {
    const lado = L.c[0] < 0 ? -1 : 1
    const aro = formaLente(L.w, L.h, 0.0045)
    aro.holes.push(formaLente(L.w, L.h))
    const gAro = new THREE.ExtrudeGeometry(aro, { depth: esp, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.001, bevelSegments: 2, curveSegments: 10 })
    const gLente = new THREE.ExtrudeGeometry(formaLente(L.w, L.h), { depth: 0.0015, bevelEnabled: false, curveSegments: 10 })
    for (const [geo, mat, dz] of [
      [gAro, armacao, -esp / 2],
      [gLente, lente, -0.002],
    ] as const) {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(L.c[0], L.c[1], L.c[2] + dz)
      m.rotation.y = lado * 0.13 // a armação abraça a cara
      m.castShadow = true
      g.add(m)
    }
    fora.push(new THREE.Vector3(L.c[0] + lado * (L.w / 2 + 0.006), L.c[1] + L.h * 0.3, L.c[2] - lado * lado * 0.006))
    void i
  })
  // ponte por cima do nariz
  const [a, b] = OCULOS.lentes
  const ponte = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.c[0] + a.w / 2, a.c[1] + a.h * 0.3, a.c[2]),
        new THREE.Vector3((a.c[0] + b.c[0]) / 2, a.c[1] + a.h * 0.42, a.c[2] + 0.002),
        new THREE.Vector3(b.c[0] - b.w / 2, b.c[1] + b.h * 0.3, b.c[2]),
      ),
      8,
      0.0028,
      6,
    ),
    armacao,
  )
  g.add(ponte)
  // hastes até às orelhas
  fora.forEach((p, i) => {
    const o = OCULOS.orelhas[p.x < 0 ? 0 : 1]
    const lado = p.x < 0 ? -1 : 1
    const fim = new THREE.Vector3(lado * (Math.abs(o[0]) - 0.012), p.y - 0.006, o[2])
    const meio = new THREE.Vector3(lado * (Math.abs(o[0]) - 0.006), p.y, (p.z + o[2]) / 2)
    const curva = new THREE.CatmullRomCurve3([p, meio, fim, fim.clone().add(new THREE.Vector3(-lado * 0.004, -0.02, -0.012))])
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 24, 0.0032, 6), armacao))
    void i
  })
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

export const Personagem = forwardRef<PersonagemHandle, JSX.IntrinsicElements['group'] & Props>(function Personagem({ onMomento, ...props }, ref) {
  const gltf = useLoader(GLTFLoader, URL)
  const { cena, ossos, ponta, boca, bocaRest, maoEsq } = useMemo(() => {
    const cena = gltf.scene
    cena.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) {
        m.castShadow = true
        m.receiveShadow = true
        m.frustumCulled = false
        const mat = m.material as THREE.MeshStandardMaterial
        mat.roughness = 0.6
        mat.metalness = 0
      }
    })
    cena.updateMatrixWorld(true)
    const ossos: Record<string, Osso> = {}
    cena.traverse((o) => {
      const b = o as THREE.Bone
      if (!b.isBone) return
      const nome = b.name.replace(/^mixamorig:?/, '')
      const paiRest = new THREE.Quaternion()
      b.parent?.getWorldQuaternion(paiRest)
      ossos[nome] = { bone: b, mundo: new THREE.Vector3().setFromMatrixPosition(b.matrixWorld), rest: b.quaternion.clone(), paiRest, paiRestInv: paiRest.clone().invert(), restPos: b.position.clone() }
    })
    // óculos presos à cabeça
    prender(criarOculos(), ossos.Head.bone)
    // boca (para o fumo): um pouco abaixo do nariz, à frente da cara
    const boca = new THREE.Object3D()
    boca.position.set((OCULOS.lentes[0].c[0] + OCULOS.lentes[1].c[0]) / 2, OCULOS.lentes[0].c[1] - 0.085, OCULOS.plano - 0.012)
    boca.updateMatrixWorld(true)
    const bocaRest = new THREE.Vector3().setFromMatrixPosition(boca.matrixWorld)
    prender(boca, ossos.Head.bone)
    // cigarro entre o indicador e o médio da mão direita, a apontar para a frente
    const i2 = new THREE.Vector3().setFromMatrixPosition(ossos.RightHandIndex2.bone.matrixWorld)
    const m2 = new THREE.Vector3().setFromMatrixPosition(ossos.RightHandMiddle2.bone.matrixWorld)
    const base = i2.clone().lerp(m2, 0.5)
    const cig = new THREE.Group()
    const papel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.07, 10), new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 }))
    const filtro = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.022, 10), new THREE.MeshStandardMaterial({ color: '#c98a3c', roughness: 0.7 }))
    const brasa = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff5a1a', emissive: '#ff3a00', emissiveIntensity: 2.5 }))
    filtro.position.y = -0.035
    papel.position.y = 0.011
    brasa.position.y = 0.046
    brasa.scale.y = 0.5
    cig.add(papel, filtro, brasa)
    cig.position.copy(base)
    cig.rotation.x = Math.PI / 2 // ao longo de +Z (para a frente)
    cig.position.z += 0.025
    const ponta = new THREE.Object3D()
    ponta.position.y = 0.05
    cig.add(ponta)
    cig.updateMatrixWorld(true)
    prender(cig, ossos.RightHandIndex2.bone)
    return { cena, ossos, ponta, boca, bocaRest, maoEsq: ossos.LeftHand.bone }
  }, [gltf])

  // ---------- fumo ----------
  const fumo = useMemo(() => {
    const tex = texturaFumo()
    const lista: Baforada[] = []
    for (let i = 0; i < 110; i++) {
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

  const gestos = useRef<{ g: Gesto; t: number; feito: boolean }[]>([])
  const kebab = useRef<THREE.Group>(null)
  const pausaCig = useRef(0)
  useImperativeHandle(ref, () => ({
    gesto: (g) => {
      gestos.current = gestos.current.filter((x) => x.g !== g)
      gestos.current.push({ g, t: 0, feito: false })
    },
  }))

  const acc = useMemo(() => new Map<string, THREE.Quaternion>(), [])
  const rodar = (nome: string, eixo: THREE.Vector3, ang: number) => {
    if (!ossos[nome] || ang === 0) return
    const q = acc.get(nome) ?? acc.set(nome, new THREE.Quaternion()).get(nome)!
    qa.setFromAxisAngle(eixo, ang)
    q.premultiply(qa)
  }

  /** mistura a rotação acumulada de um osso com q (peso w) */
  const misturar = (nome: string, q: THREE.Quaternion, w: number) => {
    const a = acc.get(nome) ?? acc.set(nome, new THREE.Quaternion()).get(nome)!
    a.slerp(q, w)
  }
  /** IK de dois ossos no mundo de descanso: a mão (pulso) vai a `alvo`, o cotovelo puxa para `polo` */
  const ik = (lado: 'Left' | 'Right', alvo: THREE.Vector3, polo: THREE.Vector3, w: number) => {
    if (w <= 0) return
    const S = ossos[lado + 'Arm'].mundo, E = ossos[lado + 'ForeArm'].mundo, W = ossos[lado + 'Hand'].mundo
    const a = E.distanceTo(S), b = W.distanceTo(E)
    const u = alvo.clone().sub(S)
    const d = Math.min(u.length(), (a + b) * 0.995)
    u.normalize()
    const cosA = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    const v = polo.clone().normalize().addScaledVector(u, -polo.clone().normalize().dot(u)).normalize()
    const E2 = S.clone().addScaledVector(u, a * cosA).addScaledVector(v, a * Math.sqrt(1 - cosA * cosA))
    const T2 = S.clone().addScaledVector(u, d)
    const qA = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), E2.clone().sub(S).normalize())
    const fr = W.clone().sub(E).applyQuaternion(qA).normalize()
    const qF = new THREE.Quaternion().setFromUnitVectors(fr, T2.clone().sub(E2).normalize())
    const qFl = qA.clone().invert().multiply(qF).multiply(qA)
    misturar(lado + 'Arm', qA, w)
    misturar(lado + 'ForeArm', qFl, w)
  }

  useFrame((s, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const t = s.clock.elapsedTime
    for (const q of acc.values()) q.identity()
    let desceAnca = 0
    let kebabVis = 0

    // ---- sempre: respira, olha à volta, muda o peso de perna ----
    const resp = Math.sin(t * 1.6)
    rodar('Spine1', X, -0.018 * resp)
    rodar('Spine2', X, -0.012 * resp)
    rodar('LeftShoulder', Z, 0.015 * resp)
    rodar('RightShoulder', Z, -0.015 * resp)
    rodar('Head', Y, Math.sin(t * 0.45) * 0.28 + Math.sin(t * 1.3) * 0.04)
    rodar('Head', X, Math.sin(t * 0.37) * 0.05)
    rodar('Hips', Z, Math.sin(t * 0.5) * 0.025)
    rodar('Spine', Z, -Math.sin(t * 0.5) * 0.02)
    rodar('LeftArm', Z, -0.03 + Math.sin(t * 1.6 + 0.4) * 0.012)
    rodar('RightArm', Z, 0.03 - Math.sin(t * 1.6 + 0.4) * 0.012)
    // o cigarro descansa com a mão um pouco à frente, dedos meio fechados a segurá-lo
    rodar('RightForeArm', X, -0.35)
    rodar('RightHand', X, -0.15)
    for (const dedo of ['Index', 'Middle']) for (const k of [1, 2]) rodar(`RightHand${dedo}${k}`, Z, 0.25)
    for (const dedo of ['Ring', 'Pinky']) for (const k of [1, 2, 3]) rodar(`RightHand${dedo}${k}`, Z, 0.9)

    // ---- gestos ----
    gestos.current = gestos.current.filter((x) => (x.t += dt) < DURACAO[x.g])
    for (const gx of gestos.current) {
      const { g, t: e } = gx
      const w = envelope(e, DURACAO[g])
      if (!gx.feito && e >= MOMENTO[g]) {
        gx.feito = true
        onMomento?.(g)
      }
      if (g === 'acenar') {
        rodar('RightArm', Z, -1.9 * w)
        rodar('RightArm', X, -0.25 * w)
        rodar('RightForeArm', Z, (-0.5 + Math.sin(e * 9) * 0.45) * w)
        rodar('RightForeArm', X, 0.35 * w)
        rodar('RightHand', Z, Math.sin(e * 9 - 0.6) * 0.25 * w)
        rodar('Head', Z, 0.12 * w)
        rodar('Spine1', Z, 0.06 * w)
      } else if (g === 'dancar') {
        const b = e * 2 * Math.PI * 1.1
        rodar('Hips', Y, Math.sin(b / 2) * 0.35 * w)
        rodar('Hips', Z, Math.sin(b) * 0.07 * w)
        rodar('Spine1', Z, -Math.sin(b) * 0.1 * w)
        rodar('Head', Z, Math.sin(b + 0.5) * 0.12 * w)
        desceAnca = Math.abs(Math.sin(b)) * 0.045 * w
        const joelho = Math.abs(Math.sin(b)) * w
        for (const [lado, sg] of [
          ['Left', 1],
          ['Right', -1],
        ] as const) {
          rodar(lado + 'UpLeg', X, -0.28 * joelho)
          rodar(lado + 'Leg', X, 0.55 * joelho)
          rodar(lado + 'Foot', X, -0.27 * joelho)
          rodar(lado + 'Arm', Z, sg * 0.35 * w)
          rodar(lado + 'Arm', X, (-0.35 + Math.sin(b + (sg > 0 ? 0 : Math.PI)) * 0.5) * w)
          rodar(lado + 'ForeArm', X, -1.3 * w)
        }
      } else if (g === 'musculo') {
        const tremer = Math.sin(e * 40) * 0.015 * w
        for (const [lado, sg] of [
          ['Left', 1],
          ['Right', -1],
        ] as const) {
          rodar(lado + 'Arm', Z, sg * (1.4 + tremer) * w)
          rodar(lado + 'ForeArm', Z, sg * 1.6 * w)
          for (const dedo of ['Index', 'Middle', 'Ring', 'Pinky']) for (const k of [1, 2, 3]) rodar(`${lado}Hand${dedo}${k}`, Z, -sg * 1.2 * w)
        }
        rodar('Spine1', X, 0.08 * w)
        rodar('Head', X, -0.1 * w)
      } else if (g === 'fumar') {
        // leva o cigarro à boca, chupa, baixa a mão e deita o fumo pela boca
        const sobe = THREE.MathUtils.smoothstep(e, 0.2, 1.0) * (1 - THREE.MathUtils.smoothstep(e, 1.9, 2.5))
        // o pulso fica à frente e abaixo da boca: o cigarro entre os dedos chega aos lábios
        ik('Right', bocaRest.clone().add(new THREE.Vector3(-0.035, -0.11, 0.07)), new THREE.Vector3(-1, -1.1, -0.2), sobe)
        rodar('RightHand', X, -0.5 * sobe)
        rodar('Head', X, (0.12 * THREE.MathUtils.smoothstep(e, 2.4, 2.8) * (1 - THREE.MathUtils.smoothstep(e, 3.6, 4.4)) + 0.04 * sobe))
        rodar('Spine2', X, 0.04 * sobe)
        if (e > 1.2 && e < 1.9) pausaCig.current = 1
        // deitar o fumo
        if (e > 2.5 && e < 3.6 && grupoFumo.current) {
          boca.getWorldPosition(va)
          const dir = new THREE.Vector3(0, 0.25, 1).applyQuaternion(ossos.Head.bone.getWorldQuaternion(qt)).multiplyScalar(0.45)
          for (let k = 0; k < 3; k++) soltar(va, dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, Math.random() * 0.08, (Math.random() - 0.5) * 0.14)), 2.6, 0.025, 0.16)
        }
      } else if (g === 'entregar') {
        // estende o kebab com a mão esquerda, todo orgulhoso
        ik('Left', new THREE.Vector3(0.12, 1.02, 0.42), new THREE.Vector3(1, -1, -0.3), w)
        rodar('LeftHand', Z, -0.5 * w)
        rodar('Spine1', Y, 0.12 * w)
        rodar('Head', X, 0.1 * w)
        kebabVis = Math.max(kebabVis, w)
      }
    }

    // ---- aplicar: local = paiRest⁻¹ · Δmundo · paiRest · rest ----
    for (const [nome, o] of Object.entries(ossos)) {
      const d = acc.get(nome)
      if (!d) {
        o.bone.quaternion.copy(o.rest)
        continue
      }
      qt.copy(o.paiRestInv).multiply(d).multiply(o.paiRest).multiply(o.rest)
      o.bone.quaternion.copy(qt)
    }
    const anca = ossos.Hips
    if (anca) anca.bone.position.copy(anca.restPos).addScaledVector(Y, -desceAnca)
    if (kebab.current) {
      kebab.current.visible = kebabVis > 0.02
      kebab.current.scale.setScalar(0.62 * THREE.MathUtils.smoothstep(kebabVis, 0, 0.6))
    }

    // ---- fumo: fio fino da brasa e as baforadas ----
    pausaCig.current = Math.max(0, pausaCig.current - dt)
    if (grupoFumo.current && Math.random() < dt * 9) {
      ponta.getWorldPosition(va)
      soltar(va, new THREE.Vector3((Math.random() - 0.5) * 0.02, 0.16 + Math.random() * 0.05, (Math.random() - 0.5) * 0.02), 2.2, 0.02, 0.09)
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
      {createPortal(
        <group ref={kebab} visible={false} position={[0.02, 0.09, 0.03]} rotation={[0.3, 0, -1.4]}>
          <DonerKebab />
        </group>,
        maoEsq,
      )}
    </group>
  )
})
