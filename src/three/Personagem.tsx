import { forwardRef, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react'
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DonerKebab } from './DonerKebab'
import { Oculos, type MetaOculos } from './LiderV2'
import MARCOS from './personaije-marcos.json'
import ANIM from './personaije-anim.json'

/*
 * O Personaije: um humano MakeHuman inteiro (mãos, cara, olhos e pálpebras do MakeHuman) com a forma do corpo e da
 * cabeça gerados com o Pixal3D a partir de vistas da personagem, pintado com essas imagens (a cara sem óculos vem de
 * uma folha de vistas sem eles; os óculos de sol são uma peça à parte, com `oculos`); esqueleto Mixamo com os ossos
 * de torção, maxilar, olhos e pálpebras. De pé em y = 0, 1,60 m, virado para +Z. Ver scripts/personagem/README.md.
 * O grupo do personagem pode andar e rodar (as contas são no mundo, presas ao peito), mas não pode ser escalado.
 *
 * Animação em camadas:
 *  1. base de captura de movimento (idle do Mixamo, reaproveitado por scripts/personagem/retarget.py);
 *  2. ajustes locais (dança, coluna, cabeça a seguir o rato, dedos);
 *  3. braços e pernas por IK no esqueleto já posado: calcula-se a pose completa (mão no alvo, palma virada
 *     para onde se pede) e mistura-se com a de base por rotações, com um desvio para fora a meio do caminho
 *     para os braços contornarem a barriga.
 */

const BASE = import.meta.env.BASE_URL

/**
 * de que modelo se trata: o GLB (esqueleto Mixamo com os ossos de torção, feito com scripts/personagem) e os clipes
 * reaproveitados para ele (o mesmo JSON de clipes serve a todos: mesmos ossos, mesma ordem)
 */
export interface Modelo {
  glb: string
  anim: string
  /** centro dos lábios, no espaço do modelo (y para cima, +z para a frente) */
  boca: [number, number, number]
  /** altura (as poses à volta do corpo foram afinadas para o Personaije, de 1,60 m, e escalam com isto) */
  altura: number
  /** velocidade a que anda com o clipe de andar a ritmo 1 */
  andarVel: number
  /** o que fuma */
  fuma: 'cigarro' | 'charro'
  rugosidade?: number
  /** óculos de sol (no espaço do alvo do ajuste; `cabeca`: a matriz, por linhas, que os leva à cabeça endireitada) */
  oculos?: { o: MetaOculos; cabeca: number[] }
}
export const PERSONAIJE: Modelo = {
  glb: BASE + 'models/personagem.glb',
  anim: BASE + 'models/personaije-anim.bin',
  boca: MARCOS.boca as [number, number, number],
  altura: 1.6,
  andarVel: 1.27,
  fuma: 'cigarro',
  oculos: { o: MARCOS.oculos, cabeca: MARCOS.cabeca },
}

export type Gesto = 'acenar' | 'dancar' | 'musculo' | 'fumar' | 'entregar' | 'reclamar' | 'apontar' | 'atirar'
export interface PersonagemHandle {
  gesto: (g: Gesto) => void
  /** onde está agora o que resta do cigarro (o centro do bocado que sobra e a rotação, no mundo) */
  cigarroNoMundo: (p: THREE.Vector3, q: THREE.Quaternion) => void
  /** segura o gesto no ponto de pausa (fumar: a puxar, com o cigarro na boca) até se largar */
  segurar: (g: Gesto, sim: boolean) => void
}
/** o que manda nele de fora, frame a frame (a Residência Oficial usa isto para o pôr a andar pela casa) */
export interface EstadoPersonagem {
  /** 0 = parado (idle), 1 = a andar */
  andar: number
  /** velocidade do ciclo de andar (1 = o clipe como é, ANDAR_VEL m/s) */
  ritmo: number
  /** 0 = mãos vazias, 1 = de cigarro na mão direita */
  cigarro: number
  /** quanto do cigarro já ardeu (0 = inteiro, 1 = só o filtro/cartão); por omissão 0 */
  consumido?: number
  /** a brasa: 0 = apagado, 1 = aceso (por omissão aceso) */
  acesa?: number
  /** a chama do isqueiro à ponta do cigarro (0 a 1) */
  isqueiro?: number
  /** a força do último bafo (0 a 1, por omissão 0.5): o peito enche mais e deita mais fumo */
  forcaBafo?: number
  /** a tossir (0 a 1): o tronco e a cabeça dão solavancos e o fumo sai aos bochechos */
  tosse?: number
  /** para onde vira a cabeça (como o rato: x e y entre -1 e 1); null segue o rato */
  olhar: THREE.Vector2 | null
  /** 0 = de pé, 1 = sentado (o grupo fica onde estão os pés; o assento é atrás) */
  sentar?: number
  /** altura da articulação da anca sentada e quanto recua em relação aos pés */
  assento?: { altura: number; recuo: number }
  /** mãos levadas a um sítio (teclado, rato, telemóvel): pulso em p, dedos e palma para onde se diz, com peso w.
   *  `peito`: p e as direções são no espaço de descanso do modelo, presos ao peito; senão são no mundo */
  maos?: Partial<Record<'Left' | 'Right', AlvoMao>>
  /** 0 = sem telemóvel, 1 = de telemóvel na mão esquerda */
  telemovel?: number
  /** tronco inclinado para a frente (rad; ao computador) */
  inclinar?: number
  /** cabeça baixa (rad; para o telemóvel, para o ecrã) */
  baixar?: number
  /** 0 = calado, 1 = a falar (o maxilar mexe; só nos modelos com o osso Maxilar) */
  falar?: number
  /** tronco rodado à volta da vertical (rad; + roda para a esquerda dele: o ombro direito vem à frente) */
  rodarTronco?: number
  /** tronco inclinado para o lado (rad; + para a esquerda dele) */
  inclinarLado?: number
  /** levou um soco: cabeça e peito atirados para trás (0 a 1), e para que lado (-1 direita, 1 esquerda) */
  levar?: number
  levarLado?: number
  /** olhos fechados (0 a 1; a dormir) */
  olhosFechados?: number
}
export interface AlvoMao {
  p: THREE.Vector3
  dedos: THREE.Vector3
  palma: THREE.Vector3
  /** para onde puxa o cotovelo */
  polo?: THREE.Vector3
  w: number
  peito?: boolean
  /** dedos a mexer (teclado, botões do rato): quanto dobram */
  teclar?: number
  /** punho fechado (0 a 1) */
  punho?: number
}

/** pose sentada, no espaço do personagem (metros; +z para a frente, +x para a esquerda dele) */
export const SENTADO = {
  /** pose por omissão para bancos sem medidas próprias */
  assento: { altura: 0.555, recuo: 0.43 },
  /** tornozelos: afastados e um nadinha para trás dos pés de pé */
  tornozeloX: 0.17,
  tornozeloZ: -0.02,
}
interface Props {
  /** chamado no momento em que um gesto chega ao ponto alto (o fumo sai, o kebab é entregue) */
  onMomento?: (g: Gesto) => void
  estado?: React.MutableRefObject<EstadoPersonagem>
  /** o fumo fica no mundo em vez de andar atrás dele */
  fumoNoMundo?: boolean
  /** faz sombra (lá fora com o sol); dentro de casa não vale a pena recalcular o mapa de sombras a cada frame */
  sombra?: boolean
  /** não faz a pose nem se desenha quando está fora do campo de visão da câmara */
  poupar?: boolean
  modelo?: Modelo
  /** o que vai preso à cabeça (óculos...), dado no espaço de descanso do modelo */
  naCabeca?: ReactNode
  /** põe-lhe os óculos de sol do modelo (a cara é sem óculos; estes vão por cima, presos à cabeça) */
  oculos?: boolean
}

const DURACAO: Record<Gesto, number> = { acenar: 3.4, dancar: 7, musculo: 3.4, fumar: 5, entregar: 3.8, reclamar: 4.4, apontar: 3.8, atirar: 1.7 }
/** onde o gesto fica parado enquanto se segura (ver handle.segurar) */
const PAUSA: Partial<Record<Gesto, number>> = { fumar: 1.6 }
const MOMENTO: Record<Gesto, number> = { acenar: 1, dancar: 1, musculo: 1.2, fumar: 2.6, entregar: 1.6, reclamar: 1, apontar: 1, atirar: 0.74 }
/** ritmo da dança (batidas por segundo) */
const BATIDA = 1.8

interface Osso {
  bone: THREE.Bone
  /** rotação do pai no mundo, na pose de descanso (para converter eixos do mundo em eixos locais) */
  paiRestInv: THREE.Quaternion
  restPos: THREE.Vector3
  restQ: THREE.Quaternion
}

interface Clipe {
  frames: number
  q: number
  p: number
}
const CLIPES = ANIM.clipes as Record<'idle' | 'agree' | 'nao' | 'andar', Clipe>
const NB = ANIM.ossos.length

/** os ossos da cara dos modelos limpos (limpo_rig.py) */
const OSSOS_CARA = ['Maxilar', 'OlhoL', 'OlhoR', 'PalpCimaL', 'PalpCimaR', 'PalpBaixoL', 'PalpBaixoR']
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
const qd = new THREE.Quaternion()
const ve = new THREE.Vector3()
const vf = new THREE.Vector3()
/** dobra máxima do pulso (rad) */
const PULSO_MAX = 1.0
/** fração da torção do pulso que levam o antebraço e os ossos de torção 1 e 2 (o resto fica no pulso) */
const TORCAO_F = [0.2, 0.5, 0.8]

const ss = THREE.MathUtils.smoothstep
/** O Personaije firma primeiro os pés e só depois recua a anca. */
export const progressoSentar = (t: number) => ss(t, 0.12, 1)
/** outras câmaras que estão a desenhar a cena (a da garagem, quando alguém vê o monitor): com `poupar`, quem estiver
 *  à vista de uma delas também faz a pose e se desenha */
export const OUTRAS_VISTAS = new Set<THREE.Camera>()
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

/** ecrã do telemóvel: um jogo de cartas e torres qualquer (relva, rio com duas pontes, torres, cartas em baixo) */
function texturaJogo() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const x = c.getContext('2d')!
  x.fillStyle = '#4f9a3a'
  x.fillRect(0, 0, 128, 220)
  for (let i = 0; i < 220; i += 16) {
    x.fillStyle = i % 32 ? '#58a442' : '#4f9a3a'
    x.fillRect(0, i, 128, 16)
  }
  x.fillStyle = '#3d8fd6'
  x.fillRect(0, 100, 128, 16)
  x.fillStyle = '#a07a4a'
  x.fillRect(22, 98, 16, 20)
  x.fillRect(90, 98, 16, 20)
  const torre = (tx: number, ty: number, cor: string, r: number) => {
    x.fillStyle = '#c8c2b4'
    x.fillRect(tx - r, ty - r, 2 * r, 2 * r)
    x.fillStyle = cor
    x.fillRect(tx - r + 3, ty - r + 3, 2 * r - 6, 2 * r - 6)
  }
  torre(30, 40, '#d23a3a', 10)
  torre(98, 40, '#d23a3a', 10)
  torre(64, 18, '#d23a3a', 13)
  torre(30, 176, '#3a63d2', 10)
  torre(98, 176, '#3a63d2', 10)
  torre(64, 200, '#3a63d2', 13)
  for (const [ux, uy, cor] of [
    [50, 130, '#f2d24a'],
    [78, 80, '#e05050'],
    [60, 150, '#9b59d0'],
  ] as const) {
    x.fillStyle = cor
    x.beginPath()
    x.arc(ux, uy, 5, 0, 7)
    x.fill()
  }
  x.fillStyle = '#2a1d3d'
  x.fillRect(0, 220, 128, 36)
  ;['#f2a23a', '#5ec0f0', '#d04a8a', '#7ad04a'].forEach((cor, i) => {
    x.fillStyle = cor
    x.fillRect(8 + i * 30, 225, 24, 27)
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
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
/** quanto dobra cada falange (da base para a ponta) */
const FALANGE = [0.8, 1, 0.7]

/**
 * eixos de cada mão, no mundo de descanso: normal da palma, eixo de flexão de cada falange (perpendicular ao osso e
 * à palma: dobrar à volta dele fecha o dedo para dentro da mão) e quanto cada dedo está afastado do médio
 */
interface EixosMao {
  n: THREE.Vector3
  flex: Record<string, THREE.Vector3>
  abre: Record<string, number>
}
/** forma da mão: dobra de cada dedo (indicador → mindinho; base, meio, ponta, rad), quanto se chegam ao médio (0–1) e polegar [chega-se, dobra] */
interface FormaMao {
  dedos: number[][]
  junta: number
  polegar: [number, number]
}
/** a mão que segura o cigarro: indicador e médio juntos e quase direitos a apertá-lo, anelar e mindinho recolhidos */
const SEGURA: FormaMao = {
  dedos: [
    [0.12, 0.22, 0.12],
    [0.15, 0.26, 0.14],
    [0.8, 1.05, 0.6],
    [0.9, 1.1, 0.6],
  ],
  junta: 0.75,
  polegar: [0.35, 0.3],
}
/** a mão livre, relaxada: cada dedo um pouco mais dobrado que o anterior */
const RELAXADA: FormaMao = {
  dedos: [
    [0.15, 0.25, 0.15],
    [0.2, 0.32, 0.2],
    [0.27, 0.4, 0.25],
    [0.34, 0.48, 0.3],
  ],
  junta: 0.65,
  polegar: [0.2, 0.15],
}
/** a mão do telemóvel: dedos esticados por trás dele (descontam a curva que já têm em descanso) e juntos, polegar
 *  encostado ao lado; se dobrassem, as pontas atravessavam o telemóvel */
const TELEMOVEL: FormaMao = {
  dedos: [
    [-0.3, -0.18, -0.1],
    [-0.24, -0.12, -0.1],
    [-0.22, -0.14, -0.1],
    [-0.3, -0.14, -0.06],
  ],
  junta: 0.9,
  polegar: [0.05, -0.1],
}
/** roda um osso à volta de um eixo dado no mundo de descanso, relativo ao pai */
function rodarLocal(o: Osso | undefined, eixo: THREE.Vector3, ang: number) {
  if (!o || !ang) return
  qa.setFromAxisAngle(va.copy(eixo).applyQuaternion(o.paiRestInv), ang)
  o.bone.quaternion.premultiply(qa)
}
/** põe a mão na forma pedida (por cima da pose atual dos dedos, com peso w) */
function formarMao(ossos: Record<string, Osso>, E: EixosMao, lado: Lado, forma: FormaMao, w = 1) {
  DEDOS.forEach((d, i) => {
    for (let k = 1; k <= 3; k++) {
      const nome = `${lado}Hand${d}${k}`
      rodarLocal(ossos[nome], E.flex[nome], forma.dedos[i][k - 1] * w)
      if (k === 1 && E.abre[d]) rodarLocal(ossos[nome], E.n, -E.abre[d] * forma.junta * w)
    }
  })
  for (let k = 1; k <= 3; k++) {
    const nome = `${lado}HandThumb${k}`
    rodarLocal(ossos[nome], E.flex[nome], forma.polegar[k === 1 ? 0 : 1] * w)
  }
}

export const Personagem = forwardRef<PersonagemHandle, JSX.IntrinsicElements['group'] & Props>(function Personagem({ onMomento, estado, fumoNoMundo, sombra = true, poupar, modelo = PERSONAIJE, naCabeca, oculos: comOculos = false, ...props }, ref) {
  const cenaMundo = useThree((s) => s.scene)
  const gltf = useLoader(GLTFLoader, modelo.glb)
  const bin = useLoader(THREE.FileLoader, modelo.anim, (l) => l.setResponseType('arraybuffer')) as unknown as ArrayBuffer
  /** escala das poses afinadas no Personaije */
  const K = modelo.altura / 1.6
  const dados = useMemo(() => new Int16Array(bin), [bin])

  const rig = useMemo(() => {
    const cena = gltf.scene
    cena.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) {
        m.castShadow = sombra
        m.receiveShadow = true
        m.frustumCulled = false
        const mat = m.material as THREE.MeshStandardMaterial
        mat.roughness = modelo.rugosidade ?? 0.62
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
      ossos[b.name.replace(/^mixamorig:?/, '')] = { bone: b, paiRestInv: pai.invert(), restPos: b.position.clone(), restQ: b.quaternion.clone() }
    })

    const porIndice = ANIM.ossos.map((n) => ossos[n])
    const pos = (n: string) => new THREE.Vector3().setFromMatrixPosition(ossos[n].bone.matrixWorld)
    const peitoRestInv = ossos.Spine2.bone.matrixWorld.clone().invert()
    const peitoRestQInv = ossos.Spine2.bone.getWorldQuaternion(new THREE.Quaternion()).invert()
    const PES = (['Left', 'Right'] as Lado[]).map((l) => ({
      lado: l,
      tornozelo: pos(l + 'Foot'),
      rest: ossos[l + 'Foot'].bone.getWorldQuaternion(new THREE.Quaternion()),
    }))

    // boca (centro dos lábios, dos marcos da imagem de frente), um pouco à frente
    const boca = new THREE.Object3D()
    boca.position.set(modelo.boca[0], modelo.boca[1], modelo.boca[2] + 0.004)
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

    // eixos dos dedos (o eixo de cada osso é o seu y)
    const dirOsso = (n: string) => new THREE.Vector3().setFromMatrixColumn(ossos[n].bone.matrixWorld, 1).normalize()
    const eixos = {} as Record<Lado, EixosMao>
    for (const l of ['Left', 'Right'] as Lado[]) {
      const { n } = palma(l)
      const plano = (v: THREE.Vector3) => v.addScaledVector(n, -v.dot(n)).normalize()
      const meio = plano(dirOsso(l + 'HandMiddle1'))
      const E: EixosMao = { n, flex: {}, abre: {} }
      for (const d of DEDOS)
        for (let k = 1; k <= 3; k++) {
          const nome = `${l}Hand${d}${k}`
          if (!ossos[nome]) continue
          const dir = dirOsso(nome)
          E.flex[nome] = dir.clone().cross(n).normalize()
          if (k === 1 && d !== 'Middle') {
            const p = plano(dir.clone())
            E.abre[d] = Math.atan2(n.dot(vb.copy(meio).cross(p)), meio.dot(p))
          }
        }
      // o polegar fecha para um ponto à frente da palma, junto ao nó do médio
      const alvoP = pos(l + 'HandMiddle1').addScaledVector(n, 0.025)
      for (let k = 1; k <= 3; k++) {
        const nome = `${l}HandThumb${k}`
        if (!ossos[nome]) continue
        const dir = dirOsso(nome)
        E.flex[nome] = dir.clone().cross(vb.copy(alvoP).sub(pos(nome))).normalize()
      }
      eixos[l] = E

    }

    // cigarro entre o indicador e o médio da mão direita (com a mão já a segurá-lo), a meio da segunda falange:
    // filtro do lado da palma, brasa do lado de fora
    formarMao(ossos, eixos.Right, 'Right', SEGURA)
    cena.updateMatrixWorld(true)
    const base = pos('RightHandIndex2').lerp(pos('RightHandIndex3'), 0.45).lerp(pos('RightHandMiddle2').lerp(pos('RightHandMiddle3'), 0.45), 0.5)
    // atravessado na palma: a normal da palma, tirada a parte que vai de um dedo ao outro
    const lat = pos('RightHandIndex2').sub(pos('RightHandMiddle2')).normalize()
    const nR = eixos.Right.n.clone().addScaledVector(lat, -eixos.Right.n.dot(lat)).normalize()
    const cig = new THREE.Group()
    const charro = modelo.fuma === 'charro'
    // cigarro: papel branco e filtro cor de cortiça; charro: cone de mortalha fina (meio transparente: cinzenta, a
    // deixar ver o recheio) mais grosso na ponta, com o filtro de cartão branco enrolado
    const papel = new THREE.Mesh(
      charro ? new THREE.CylinderGeometry(0.0058, 0.0034, 0.08, 12) : new THREE.CylinderGeometry(0.0042, 0.0042, 0.07, 10),
      charro
        ? new THREE.MeshStandardMaterial({ color: '#a9a69d', roughness: 0.55, transparent: true, opacity: 0.9 })
        : new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.85 }),
    )
    const filtro = new THREE.Mesh(
      charro ? new THREE.CylinderGeometry(0.0034, 0.0034, 0.014, 10) : new THREE.CylinderGeometry(0.0043, 0.0043, 0.022, 10),
      new THREE.MeshStandardMaterial({ color: charro ? '#f7f5ef' : '#c98a3c', roughness: 0.7 }),
    )
    const brasaMat = new THREE.MeshStandardMaterial({ color: '#ff5a1a', emissive: '#ff3a00', emissiveIntensity: 2.5 })
    const brasa = new THREE.Mesh(new THREE.SphereGeometry(charro ? 0.006 : 0.0045, 10, 8), brasaMat)
    filtro.position.y = charro ? -0.02 : -0.017
    papel.position.y = charro ? 0.027 : 0.029
    brasa.position.y = charro ? 0.0675 : 0.0645
    brasa.scale.y = 0.5
    const ponta = new THREE.Object3D()
    ponta.position.y = charro ? 0.071 : 0.068
    const bocal = new THREE.Object3D()
    bocal.position.y = charro ? -0.026 : -0.028
    // a chama do isqueiro, por cima da ponta (só ao acender)
    const chama = new THREE.Group()
    const chamaFora = new THREE.Mesh(
      new THREE.ConeGeometry(0.0085, 0.04, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    const chamaDentro = new THREE.Mesh(
      new THREE.ConeGeometry(0.0038, 0.02, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fff1b0', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    chamaFora.position.y = 0.012
    chamaDentro.position.y = 0.004
    chama.add(chamaFora, chamaDentro)
    chama.visible = false
    const papelMeio = papel.position.y
    const papelComp = charro ? 0.08 : 0.07
    cig.add(papel, filtro, brasa, ponta, bocal, chama)
    cig.position.copy(base)
    cig.quaternion.setFromUnitVectors(Y, nR.clone().negate()) // +y do cigarro = para fora das costas da mão
    cig.updateMatrixWorld(true)
    const bocalNaMao = new THREE.Vector3().setFromMatrixPosition(bocal.matrixWorld).applyMatrix4(ossos.RightHand.bone.matrixWorld.clone().invert())
    prender(cig, ossos.RightHandIndex1.bone)
    cig.userData.escala = cig.scale.clone() // (o esqueleto pode ter escala; o cigarro cresce a partir desta)
    for (const o of Object.values(ossos)) o.bone.quaternion.copy(o.restQ)
    cena.updateMatrixWorld(true)

    // telemóvel deitado na palma esquerda: o comprido ao longo dos dedos, o ecrã virado para fora da palma
    const tlm = new THREE.Group()
    {
      const { f, n } = palma('Left')
      const corpoT = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.152, 0.009), new THREE.MeshStandardMaterial({ color: '#1b1b20', roughness: 0.35, metalness: 0.4 }))
      const ecraT = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.144), new THREE.MeshBasicMaterial({ map: texturaJogo(), toneMapped: false }))
      ecraT.position.z = 0.0047
      tlm.add(corpoT, ecraT)
      const xx = f.clone().cross(n).normalize()
      tlm.quaternion.setFromRotationMatrix(m4.makeBasis(xx, f, n))
      tlm.position.copy(pos('LeftHand').lerp(pos('LeftHandMiddle1'), 0.5)).addScaledVector(n, 0.019).addScaledVector(f, 0.035)
      tlm.updateMatrixWorld(true)
      prender(tlm, ossos.LeftHand.bone)
      tlm.visible = false
    }
    // a anca (junta da coxa) em descanso, para a pose sentada; e a cabeça em descanso, para prender coisas a ela
    const ancaY = pos('LeftUpLeg').y
    const cabecaRestInv = ossos.Head.bone.matrixWorld.clone().invert()

    // rotação local de descanso das mãos (para repartir a torção do pulso com o antebraço)
    const maoRest = { Left: ossos.LeftHand.bone.quaternion.clone(), Right: ossos.RightHand.bone.quaternion.clone() } as Record<Lado, THREE.Quaternion>
    // ossos de torção do antebraço (filhos do antebraço, só mexem na pele): com a fração da torção que cada um leva
    const torcao = {} as Record<Lado, { bone: THREE.Bone; rest: THREE.Quaternion; f: number }[]>
    for (const l of ['Left', 'Right'] as Lado[])
      torcao[l] = (
        [
          ['Torcao1', TORCAO_F[1]],
          ['Torcao2', TORCAO_F[2]],
        ] as const
      )
        .filter(([n]) => ossos[l + 'ForeArm' + n])
        .map(([n, f]) => ({ bone: ossos[l + 'ForeArm' + n].bone, rest: ossos[l + 'ForeArm' + n].bone.quaternion.clone(), f }))

    const ossosDedos = Object.keys(ossos)
      .filter((n) => /Hand(Thumb|Index|Middle|Ring|Pinky)\d$/.test(n))
      .map((n) => ossos[n])
    const ardido = { papel, brasa, chama, papelMeio, papelComp, brasaY: brasa.position.y, pontaY: ponta.position.y, filtroBase: filtro.position.y }
    return { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, maoRest, torcao, eixos, ossosDedos, peitoRestInv, peitoRestQInv, PES, cig, tlm, ancaY, cabecaRestInv, ardido }
  }, [gltf, sombra, modelo])

  const { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, maoBase, maoRest, torcao, eixos, ossosDedos, peitoRestInv, peitoRestQInv, PES, cig, tlm, ancaY, cabecaRestInv, ardido } = rig

  // o clipe de andar é no sítio mas com a anca uns centímetros atrás da do idle: tira-se a média para os pés ficarem
  // por baixo do grupo
  const ancaAndar = useMemo(() => {
    const c = CLIPES.andar
    const m = new THREE.Vector3()
    for (let f = 0; f < c.frames - 1; f++) m.add(lerPos(dados, c, f, vc))
    return m.divideScalar(c.frames - 1).setY(0)
  }, [dados])
  const faseAndar = useRef(0)

  // ---------- fumo ----------
  const fumo = useMemo(() => {
    const tex = texturaFumo()
    const lista: Baforada[] = []
    for (let i = 0; i < 200; i++) {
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
  const gestos = useRef<{ g: Gesto; t: number; fim: number; feito: boolean; segura?: boolean }[]>([])
  const kebab = useRef<THREE.Group>(null)
  const oculos = useMemo(() => {
    if (!modelo.oculos || !comOculos) return null
    const m = new THREE.Matrix4().set(...(modelo.oculos.cabeca as Parameters<THREE.Matrix4['set']>))
    return (
      <group matrix={m} matrixAutoUpdate={false}>
        <Oculos o={modelo.oculos.o} escuras />
      </group>
    )
  }, [modelo, comOculos])
  const olhar = useRef(new THREE.Vector2())
  /** pestanejar: quando começou o último e quando vem o próximo (s) */
  const piscar = useRef({ inicio: -1, proximo: 2 })
  const falaW = useRef(0)
  useImperativeHandle(ref, () => ({
    gesto: (g) => {
      // o gesto novo manda: os outros acabam depressa (sem saltos)
      for (const x of gestos.current) x.fim = Math.min(x.fim, x.t + 0.5)
      gestos.current = gestos.current.filter((x) => x.g !== g)
      gestos.current.push({ g, t: 0, fim: DURACAO[g], feito: false })
    },
    cigarroNoMundo: (p, q) => {
      cig.updateWorldMatrix(true, false)
      // o meio do bocado que sobra (entre o fim do filtro e a brasa)
      ardido.papel.getWorldPosition(p)
      cig.getWorldQuaternion(q)
    },
    segurar: (g, sim) => {
      for (const x of gestos.current) if (x.g === g) x.segura = sim
    },
  }))
  /** a tosse: o relógio dos solavancos e quantos ainda deitam fumo */
  const tosse = useRef({ fase: 0, ultimo: -1, fumo: 0 })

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
      fS: new THREE.Vector3(),
      fE: new THREE.Vector3(),
      fW: new THREE.Vector3(),
      ded: new THREE.Vector3(),
      palmaC: new THREE.Vector3(),
      cot: new THREE.Vector3(),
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
  /** onde fica a articulação do meio de uma IK de dois ossos (a mesma conta de ik2, sem mexer nos ossos) */
  const meioIK = (pS: THREE.Vector3, a: number, b: number, alvo: THREE.Vector3, polo: THREE.Vector3, out: THREE.Vector3) => {
    const u = T.u.copy(alvo).sub(pS)
    const d = clamp(u.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995)
    u.normalize()
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    const v = T.v.copy(polo).normalize()
    v.addScaledVector(u, -v.dot(u)).normalize()
    return out.copy(pS).addScaledVector(u, a * cosA).addScaledVector(v, a * Math.sqrt(1 - cosA * cosA))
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
      limitarPulso(lado)
    }
    if (w < 0.999) {
      ossosB.forEach((b, i) => b.quaternion.copy(T.q0[i].slerp(T.q1[i].copy(b.quaternion), w)))
      ossosB[0].updateMatrixWorld(true)
      const ang = Math.sin(Math.PI * w) * desvio
      if (ang) rodarMundo(ossosB[0], qc.setFromAxisAngle(dirPeito(0, 0, 1, vc), lado === 'Left' ? ang : -ang))
    }
  }
  /** o pulso não dobra mais que PULSO_MAX em relação ao antebraço (a mão endireita-se o que for preciso) */
  const limitarPulso = (lado: Lado) => {
    const F = ossos[lado + 'ForeArm'].bone
    const H = ossos[lado + 'Hand'].bone
    const ant = ve.setFromMatrixPosition(H.matrixWorld).sub(va.setFromMatrixPosition(F.matrixWorld)).normalize()
    const ded = vf.setFromMatrixPosition(ossos[lado + 'HandMiddle1'].bone.matrixWorld).sub(va.setFromMatrixPosition(H.matrixWorld)).normalize()
    const ang = Math.acos(clamp(ant.dot(ded), -1, 1))
    if (ang <= PULSO_MAX) return
    qc.setFromUnitVectors(ded, ant)
    rodarMundo(H, qd.copy(ID).slerp(qc, (ang - PULSO_MAX) / ang))
  }
  /**
   * a torção do pulso (rodar a mão à volta do antebraço) não fica toda no osso da mão: reparte-se pelo antebraço e
   * pelos ossos de torção dele, como o rádio faz (sem isto a pele do pulso torce-se como um rebuçado). Sem ossos de
   * torção (modelo antigo), metade vai para o antebraço.
   */
  const repartirTorcao = (lado: Lado) => {
    const tor = torcao[lado]
    for (const x of tor) x.bone.quaternion.copy(x.rest)
    const f = tor.length ? TORCAO_F[0] : 0.5
    const F = ossos[lado + 'ForeArm'].bone
    const H = ossos[lado + 'Hand'].bone
    const eixo = va.copy(H.position).normalize()
    const D = qb.copy(H.quaternion).multiply(qc.copy(maoRest[lado]).invert())
    const p = D.x * eixo.x + D.y * eixo.y + D.z * eixo.z
    const tw = qd.set(eixo.x * p, eixo.y * p, eixo.z * p, D.w)
    if (tw.lengthSq() < 1e-8) return
    tw.normalize()
    const meia = qc.copy(ID).slerp(tw, f)
    F.quaternion.multiply(meia)
    H.quaternion.premultiply(meia.invert())
    // os ossos de torção rodam à volta do mesmo eixo (no espaço do antebraço), pelo que falta até à sua fração
    for (const x of tor) x.bone.quaternion.premultiply(qa.copy(ID).slerp(tw, x.f - f))
    F.updateMatrixWorld(true)
  }
  /** dobra os dedos (0 = abertos como em descanso, 1,5 = punho) */
  const fechar = (lado: Lado, ang: number, dedos = DEDOS, falanges = [1, 2, 3]) => {
    for (const d of dedos)
      for (const k of falanges) {
        const nome = `${lado}Hand${d}${k}`
        rodarLocal(ossos[nome], eixos[lado].flex[nome], ang * FALANGE[k - 1])
      }
  }
  /** ponto/direção dados no espaço de descanso, presos ao peito tal como está agora */
  const noPeito = (x: number, y: number, z: number, out: THREE.Vector3) =>
    out.set(x * K, y * K, z * K).applyMatrix4(peitoRestInv).applyMatrix4(ossos.Spine2.bone.matrixWorld)
  const dirPeito = (x: number, y: number, z: number, out: THREE.Vector3) =>
    out.set(x, y, z).applyQuaternion(qa.copy(ossos.Spine2.bone.getWorldQuaternion(qb)).multiply(peitoRestQInv))

  const tempo = useRef(0)
  /** mão levada a um alvo pedido de fora (estado.maos) */
  const alvoMao = (lado: Lado) => {
    const a = estado?.current.maos?.[lado]
    if (!a || a.w <= 0.001) return
    const { alvo, polo, f1, f2 } = T
    const sg = lado === 'Left' ? 1 : -1
    if (a.peito) {
      noPeito(a.p.x, a.p.y, a.p.z, alvo)
      dirPeito(a.dedos.x, a.dedos.y, a.dedos.z, f1)
      dirPeito(a.palma.x, a.palma.y, a.palma.z, f2)
      if (a.polo) dirPeito(a.polo.x, a.polo.y, a.polo.z, polo)
      else dirPeito(sg * 0.6, -1, -0.3, polo)
    } else {
      alvo.copy(a.p)
      f1.copy(a.dedos)
      f2.copy(a.palma)
      if (a.polo) polo.copy(a.polo)
      else dirPeito(sg * 0.6, -1, -0.3, polo)
    }
    braco(lado, alvo, polo, maoPara(lado, f1, f2, T.qMao), a.w, 0.12)
    if (a.punho) fechar(lado, 1.45 * a.punho * a.w)
    if (a.teclar) {
      // cada dedo bate à sua vez (na mão direita, no rato, só o indicador e o médio)
      const t = tempo.current
      const dedos = lado === 'Left' ? DEDOS : DEDOS.slice(0, 2)
      dedos.forEach((d, i) => fechar(lado, a.teclar! * a.w * Math.max(0, Math.sin(t * (9 + i * 1.3) + i * 2.1)) ** 4, [d]))
    }
  }
  /** fumo: o fio fino da brasa (se `fio`) e as baforadas a subir e a desfazer-se */
  // o charro fuma mais: fio mais grosso e baforadas maiores e mais densas
  const charro = modelo.fuma === 'charro'
  const forcaFumo = charro ? 1.3 : 1
  const mexerFumo = (dt: number, t: number, fio: boolean) => {
    if (grupoFumo.current && fio && Math.random() < dt * (charro ? 15 : 9)) {
      ponta.getWorldPosition(va)
      soltar(va, vb.set((Math.random() - 0.5) * 0.02, 0.16 + Math.random() * 0.05, (Math.random() - 0.5) * 0.02), charro ? 2.8 : 2.2, charro ? 0.026 : 0.02, charro ? 0.12 : 0.09)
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
      ;(f.s.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.6 * forcaFumo * (1 - k * 0.5))
    }
  }
  /** fora do campo de visão não se faz a pose (é o que custa: IK, dedos, matrizes dos ossos) nem se desenha */
  const vista = useMemo(() => ({ fr: new THREE.Frustum(), m: new THREE.Matrix4(), esfera: new THREE.Sphere(new THREE.Vector3(), 1.2), n: 0 }), [])

  useFrame((s, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    tempo.current += dt
    const t = tempo.current
    const { alvo, polo, f1, f2, hp, tq, tq2 } = T

    // ---- que gestos estão a correr e com que peso ----
    gestos.current = gestos.current.filter((x) => {
      x.t += dt
      const pausa = PAUSA[x.g]
      if (x.segura && pausa !== undefined && x.t > pausa) x.t = pausa
      return x.t < x.fim
    })
    const peso: Partial<Record<Gesto, { e: number; w: number }>> = {}
    for (const gx of gestos.current) {
      const w = ss(gx.t, 0, 0.35) * (1 - ss(gx.t, gx.fim - 0.5, gx.fim))
      peso[gx.g] = { e: gx.t, w }
      if (!gx.feito && gx.t >= MOMENTO[gx.g]) {
        gx.feito = true
        onMomento?.(gx.g)
      }
    }
    if (poupar) {
      const c = s.camera
      vista.fr.setFromProjectionMatrix(vista.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse))
      cena.getWorldPosition(vista.esfera.center).y += 0.9
      cena.visible = vista.fr.intersectsSphere(vista.esfera)
      for (const o of OUTRAS_VISTAS) {
        if (cena.visible) break
        vista.fr.setFromProjectionMatrix(vista.m.multiplyMatrices(o.projectionMatrix, o.matrixWorldInverse))
        cena.visible = vista.fr.intersectsSphere(vista.esfera)
      }
      // ao longe (muitas vezes atrás de paredes) a pose só se refaz de 3 em 3 frames: não se nota e poupa a IK
      const longe = vista.esfera.center.distanceTo(c.position) > 7 && vista.n++ % 3 !== 0
      if (!cena.visible || longe) {
        mexerFumo(dt, t, false)
        return
      }
    }
    const da = peso.dancar
    const dw = da ? ss(da.e, 0, 0.6) * (1 - ss(da.e, DURACAO.dancar - 0.7, DURACAO.dancar)) : 0
    const ac = peso.acenar
    const mu = peso.musculo
    const fu = peso.fumar
    const en = peso.entregar
    const rc = peso.reclamar
    const ap = peso.apontar

    // ---- 1. base: idle em ciclo ----
    const cI = CLIPES.idle
    const fI = ((t * ANIM.fps) % (cI.frames - 1) + (cI.frames - 1)) % (cI.frames - 1)
    for (let k = 0; k < NB; k++) {
      const o = porIndice[k]
      if (o) lerQuat(dados, cI, fI, k, o.bone.quaternion)
    }
    const anca = ossos.Hips
    anca.bone.position.copy(anca.restPos).add(lerPos(dados, cI, fI, hp))
    // a andar: o clipe de andar por cima do idle, com o peso que vem de fora
    const E = estado?.current
    const aw = E ? clamp(E.andar, 0, 1) : 0
    if (aw > 0.001) {
      const cA = CLIPES.andar
      faseAndar.current += dt * (E?.ritmo ?? 1) * ANIM.fps
      const fA = ((faseAndar.current % (cA.frames - 1)) + (cA.frames - 1)) % (cA.frames - 1)
      for (let k = 0; k < NB; k++) {
        const o = porIndice[k]
        if (o) o.bone.quaternion.slerp(lerQuat(dados, cA, fA, k, tq), aw)
      }
      anca.bone.position.lerp(vd.copy(anca.restPos).add(lerPos(dados, cA, fA, hp)).sub(ancaAndar), aw)
    }
    const cg = E ? clamp(E.cigarro, 0, 1) : 1
    const sentar = E?.sentar ?? 0
    const personaije = modelo === PERSONAIJE
    const sw = personaije ? progressoSentar(sentar) : ss(sentar, 0, 1)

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
    olhar.current.lerp(E?.olhar ?? s.pointer, 1 - Math.exp(-dt * 2.5))
    const lx = clamp(olhar.current.x, -1, 1) * 0.32 * (1 - ocupado)
    const ly = clamp(olhar.current.y, -1, 1) * 0.14 * (1 - ocupado)
    torcer('Neck', Y, lx * 0.4)
    torcer('Head', Y, lx * 0.6)
    torcer('Neck', X, -ly * 0.4)
    torcer('Head', X, -ly * 0.6)
    // cara (modelos limpos: Maxilar, OlhoL/R, PalpCima/PalpBaixo L/R; nos outros os ossos não existem e nada mexe).
    // Os olhos vão à frente da cabeça para onde ela olha; pestaneja de vez em quando; a falar, o maxilar abre e fecha
    // às sílabas.
    for (const n of OSSOS_CARA) ossos[n]?.bone.quaternion.copy(ossos[n].restQ)   // não vêm nas animações
    for (const o of ['OlhoL', 'OlhoR']) {
      torcer(o, Y, lx * 1.1)
      torcer(o, X, -ly * 0.7)   // pouco: os olhos dele são estreitos e a íris sumia debaixo da pálpebra
    }
    if (t > piscar.current.proximo) piscar.current = { inicio: t, proximo: t + 1.8 + Math.random() * 3.6 }
    const pp = (t - piscar.current.inicio) / 0.16
    const fecho = Math.max(pp < 1 ? Math.sin(pp * Math.PI) : 0, E?.olhosFechados ?? 0)
    torcer('PalpCimaL', X, 0.5 * fecho)
    torcer('PalpCimaR', X, 0.5 * fecho)
    torcer('PalpBaixoL', X, -0.12 * fecho)
    torcer('PalpBaixoR', X, -0.12 * fecho)
    falaW.current += ((E?.falar ?? 0) - falaW.current) * (1 - Math.exp(-dt * 10))
    if (falaW.current > 0.01) {
      const silaba = Math.abs(Math.sin(t * 10.5)) * (0.55 + 0.45 * Math.sin(t * 3.3 + 1))
      torcer('Maxilar', X, 0.16 * silaba * falaW.current)
    }
    // dedos: a mão direita segura o cigarro, a esquerda fica relaxada (o idle não mexe nos dedos)
    for (const o of ossosDedos) o.bone.quaternion.copy(o.restQ)
    formarMao(ossos, eixos.Right, 'Right', SEGURA, cg)
    if (cg < 1) formarMao(ossos, eixos.Right, 'Right', RELAXADA, 1 - cg)
    const tw_ = E?.telemovel ?? 0
    const pousada = personaije ? sw : 0
    if (tw_ < 1) formarMao(ossos, eixos.Left, 'Left', RELAXADA, (1 - tw_) * (1 - 0.68 * pousada))
    if (tw_ > 0) formarMao(ossos, eixos.Left, 'Left', TELEMOVEL, tw_)
    // o cigarro cresce a partir dos dedos quando o tira e encolhe quando o guarda
    cig.visible = cg > 0.02
    tlm.visible = tw_ > 0.02
    tlm.scale.setScalar(Math.max(0.001, ss(tw_, 0.2, 1)))
    cig.scale.copy(cig.userData.escala).multiplyScalar(Math.max(0.001, ss(cg, 0.2, 1)))
    // a arder: o papel encurta do lado da brasa, e a brasa e a ponta descem com ele (até sobrar o cartão)
    const ardeu = (ardido.papelComp * 0.8 * clamp(E?.consumido ?? 0, 0, 1))
    ardido.papel.scale.y = 1 - ardeu / ardido.papelComp
    ardido.papel.position.y = ardido.papelMeio - ardeu / 2
    ardido.brasa.position.y = ardido.brasaY - ardeu
    ponta.position.y = ardido.pontaY - ardeu
    const acesa = clamp(E?.acesa ?? 1, 0, 1)
    ardido.brasa.visible = acesa > 0.03
    ardido.brasa.scale.set(acesa, 0.5 * acesa, acesa)
    // a chama do isqueiro: na ponta, sempre para cima (no mundo), a tremer
    const isq = clamp(E?.isqueiro ?? 0, 0, 1)
    ardido.chama.visible = cig.visible && isq > 0.02
    if (ardido.chama.visible) {
      // de pé no mundo e um nada abaixo da ponta (a chama lambe-a por baixo)
      ardido.chama.quaternion.copy(cig.getWorldQuaternion(tq)).invert()
      const esc = cig.getWorldScale(vd).x || 1
      ardido.chama.position.set(0, ponta.position.y, 0).addScaledVector(vc.set(0, 1, 0).applyQuaternion(ardido.chama.quaternion), -0.012 / esc)
      ardido.chama.scale.set(isq * (0.9 + 0.15 * Math.sin(t * 41)), isq * (0.8 + 0.3 * Math.sin(t * 23 + 1)), isq * (0.9 + 0.15 * Math.sin(t * 37 + 2)))
    }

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
    // a tossir: deita o fumo aos bochechos em vez da baforada calma
    const tw = clamp(E?.tosse ?? 0, 0, 1)
    if (fu) {
      const e = fu.e
      const forca = clamp(E?.forcaBafo ?? 0.5, 0, 1)
      const puxa = janela(e, 1.15, 1.35, 1.95, 2.2) // a puxar
      const deita = janela(e, 2.4, 2.7, 3.6, 4.3) // a deitar o fumo
      // segurado a puxar, o peito vai enchendo (a força cresce enquanto se segura) e a brasa arde mais
      torcer('Spine2', X, -0.05 * (0.6 + 1.6 * forca) * puxa * fu.w) // o peito enche
      torcer('Head', X, (0.04 * puxa - (0.12 + 0.14 * forca) * deita * (1 - tw)) * fu.w) // inclina-se para o cigarro, depois cabeça para trás
      torcer('Neck', X, -0.08 * deita * (1 - tw) * fu.w)
      brasaMat.emissiveIntensity = (2.5 + (5 + 5 * forca) * puxa) * acesa
      if (deita > 0.3 && tw < 0.3 && grupoFumo.current) {
        boca.getWorldPosition(va)
        const dir = vb.set(0, 0.55, 1).applyQuaternion(ossos.Head.bone.getWorldQuaternion(qc)).multiplyScalar(0.3 + 0.25 * forca)
        const n = Math.random() < dt * (12 + 36 * forca) ? (charro ? 3 : 2) : 0
        const tam = 0.65 + 0.7 * forca
        for (let k = 0; k < n; k++)
          soltar(va, vc.copy(dir).add(vd.set((Math.random() - 0.5) * 0.12, Math.random() * 0.06, (Math.random() - 0.5) * 0.12)), (charro ? 3.4 : 2.6) * (0.8 + 0.4 * forca), (charro ? 0.034 : 0.025) * tam, (charro ? 0.24 : 0.17) * tam)
      }
    } else brasaMat.emissiveIntensity = 2.5 * acesa
    if (tw > 0.001) {
      // cada tosse: um solavanco rápido para a frente (tronco, pescoço e cabeça) que volta devagar
      const T0 = tosse.current
      if (T0.ultimo < 0) {
        T0.fase = 0
        T0.fumo = 5
      }
      T0.fase += dt / (0.3 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.3)))
      const k = T0.fase % 1
      const sacao = (1 - Math.exp(-k * 40)) * Math.exp(-k * 7)
      torcer('Spine1', X, 0.07 * sacao * tw)
      torcer('Spine2', X, 0.09 * sacao * tw)
      torcer('Neck', X, 0.07 * sacao * tw)
      torcer('Head', X, 0.12 * sacao * tw)
      const n = Math.floor(T0.fase)
      if (n !== T0.ultimo) {
        T0.ultimo = n
        if (T0.fumo > 0 && grupoFumo.current) {
          // o fumo que ficou nos pulmões sai aos bochechos, para a frente e para baixo
          T0.fumo--
          boca.getWorldPosition(va)
          const dir = vb.set(0, -0.1, 1).applyQuaternion(ossos.Head.bone.getWorldQuaternion(qc)).multiplyScalar(0.75)
          for (let j = 0; j < 4; j++) soltar(va, vc.copy(dir).add(vd.set((Math.random() - 0.5) * 0.25, Math.random() * 0.12, (Math.random() - 0.5) * 0.25)), 2.6, 0.03, 0.3)
        }
      }
    } else tosse.current.ultimo = -1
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
    if (rc) {
      // a reclamar: inclina-se para a frente, de queixo levantado, e abana a cabeça (clipe "nao") a meio
      torcer('Spine1', X, 0.07 * rc.w)
      torcer('Neck', X, -0.06 * rc.w)
      fechar('Left', -0.12 * rc.w)
      fechar('Right', -0.12 * rc.w)
      const fN = clamp((rc.e - 1.2) * ANIM.fps, 0, CLIPES.nao.frames - 1.001)
      for (const n of ['Neck', 'Head']) {
        const k = ANIM.ossos.indexOf(n)
        lerQuat(dados, CLIPES.nao, 0, k, tq2).invert()
        tq2.multiply(lerQuat(dados, CLIPES.nao, fN, k, tq))
        ossos[n].bone.quaternion.multiply(tq.copy(ID).slerp(tq2, rc.w))
      }
    }
    if (ap) {
      // a apontar: indicador esticado, os outros fechados; queixo para cima
      fechar('Left', -0.2 * ap.w, ['Index'])
      fechar('Left', 1.35 * ap.w, ['Middle', 'Ring', 'Pinky'])
      torcer('Head', X, -0.08 * ap.w)
    }
    // sentado: a anca desce e recua, a bacia roda para trás e as costas encostam-se; a cabeça endireita-se
    if (sw > 0.001) {
      const banco = E?.assento ?? SENTADO.assento
      anca.bone.position.add(vd.set(0, (banco.altura - ancaY) * sw, -banco.recuo * sw))
      // Trazer o peso para os pés até a bacia encontrar a almofada.
      const peso = personaije ? janela(sentar, 0.12, 0.52, 0.62, 1) : 0
      torcer('Hips', X, 0.51 * peso - 0.3 * sw)
      torcer('Spine1', X, -0.1 * sw)
      torcer('Neck', X, 0.2 * sw - 0.24 * peso)
      torcer('Head', X, 0.12 * sw)
    }
    // tronco para a frente (ao computador) e cabeça baixa (para o telemóvel)
    const inc = E?.inclinar ?? 0
    if (inc) {
      torcer('Spine', X, inc * 0.45)
      torcer('Spine1', X, inc * 0.55)
    }
    const bx = (E?.baixar ?? 0) * (1 - ocupado)
    if (bx) {
      torcer('Neck', X, bx * 0.45)
      torcer('Head', X, bx * 0.55)
    }
    // à porrada: o tronco roda com o soco (a cabeça fica a olhar para a frente), inclina-se para os lados ao esquivar e
    // vai para trás quando leva
    const rt = E?.rodarTronco ?? 0
    if (rt) {
      torcer('Spine', Y, rt * 0.3)
      torcer('Spine1', Y, rt * 0.35)
      torcer('Spine2', Y, rt * 0.35)
      torcer('Neck', Y, -rt * 0.5)
      torcer('Head', Y, -rt * 0.4)
    }
    const il = E?.inclinarLado ?? 0
    if (il) {
      torcer('Spine', Z, il * 0.45)
      torcer('Spine1', Z, il * 0.55)
    }
    const lv = E?.levar ?? 0
    if (lv > 0.001) {
      const ld = E?.levarLado ?? 0
      torcer('Spine1', X, -0.1 * lv)
      torcer('Spine2', X, -0.14 * lv)
      torcer('Spine1', Z, 0.1 * ld * lv)
      torcer('Neck', X, -0.18 * lv)
      torcer('Head', X, -0.28 * lv)
      torcer('Head', Z, 0.3 * ld * lv)
      torcer('Head', Y, 0.35 * ld * lv)
    }
    cena.updateMatrixWorld(true)

    // ---- 3. IK ----
    // sentado: pés no chão à frente do assento, joelhos para a frente e um pouco para fora
    const apoio = personaije ? ss(sentar, 0, 0.18) : sw
    if (apoio > 0.001) {
      cena.getWorldQuaternion(tq2)
      for (const p of PES) {
        const A = ossos[p.lado + 'UpLeg'].bone
        const F = ossos[p.lado + 'Leg'].bone
        const H = ossos[p.lado + 'Foot'].bone
        const sx = p.lado === 'Left' ? 1 : -1
        T.q0[0].copy(A.quaternion)
        T.q0[1].copy(F.quaternion)
        cena.localToWorld(alvo.set(sx * SENTADO.tornozeloX, p.tornozelo.y, p.tornozelo.z + SENTADO.tornozeloZ))
        ik2(A, F, H, alvo, polo.set(sx * 0.3, 0, 1).applyQuaternion(tq2))
        A.quaternion.copy(T.q0[0].slerp(A.quaternion, apoio))
        F.quaternion.copy(T.q0[1].slerp(F.quaternion, apoio))
        A.updateMatrixWorld(true)
        // planta do pé paralela ao chão (a pose de descanso dele, rodada com o grupo)
        H.getWorldQuaternion(T.qCur)
        rodarMundo(H, qc.copy(tq2).multiply(p.rest).multiply(T.qCur.invert()).slerp(ID, 1 - apoio))
      }
    }
    // pernas: na dança os pés ficam onde estão em descanso e os joelhos dobram (sempre para a frente)
    if (dw > 0) {
      // (os tornozelos de descanso são no espaço do modelo: passam para o mundo, onde quer que ele esteja e para
      // onde quer que esteja virado)
      cena.getWorldQuaternion(tq2)
      for (const p of PES) {
        const A = ossos[p.lado + 'UpLeg'].bone
        const F = ossos[p.lado + 'Leg'].bone
        const H = ossos[p.lado + 'Foot'].bone
        const q0 = [A.quaternion.clone(), F.quaternion.clone()]
        ik2(A, F, H, cena.localToWorld(alvo.copy(p.tornozelo)), polo.set(p.lado === 'Left' ? 0.15 : -0.15, 0, 1).applyQuaternion(tq2))
        A.quaternion.copy(q0[0].slerp(A.quaternion, dw))
        F.quaternion.copy(q0[1].slerp(F.quaternion, dw))
        A.updateMatrixWorld(true)
        // planta do pé paralela ao chão
        H.getWorldQuaternion(T.qCur)
        rodarMundo(H, qc.copy(tq2).multiply(p.rest).multiply(T.qCur.invert()).slerp(ID, 1 - dw))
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
    braco('Right', alvo, dirPeito(-0.3, -1, -0.5 + 0.3 * teto, polo), maoPara('Right', dirPeito(f1.x, f1.y, f1.z, f1), dirPeito(f2.x, f2.y, f2.z, f2), T.qMao), Math.max(cg, dw))

    alvoMao('Right')

    if (fu) {
      // leva o bocal do cigarro aos lábios: palma virada para a cara, dedos para cima, o pulso onde o bocal bate na boca
      const e = fu.e
      const sobe = chave(e, [
        [0.15, 0],
        [0.95, 1],
        [2.05, 1],
        [2.75, 0],
      ])
      // o antebraço sobe do cotovelo (em baixo, à frente e um pouco para fora) até à boca e a mão segue-o, com o pulso
      // só um pouco para trás: a direção dos dedos sai do cotovelo previsto, e o alvo do pulso do bocal na boca
      const qm = T.qMao
      const { fS, fE, fW, ded, palmaC, cot } = T
      ossos.RightArm.bone.getWorldPosition(fS)
      ossos.RightForeArm.bone.getWorldPosition(fE)
      ossos.RightHand.bone.getWorldPosition(fW)
      const la = fE.distanceTo(fS)
      const lb = fW.distanceTo(fE)
      dirPeito(-0.55, -1, 0.45, polo)
      dirPeito(0.45, 1, 0.2, ded)
      dirPeito(0.15, 0, -1, palmaC)
      for (let it = 0; it < 4; it++) {
        maoPara('Right', f1.copy(ded), f2.copy(palmaC), qm)
        boca.getWorldPosition(alvo)
        alvo.sub(va.copy(bocalNaMao).applyQuaternion(qm))
        meioIK(fS, la, lb, alvo, polo, cot)
        ded.copy(alvo).sub(cot).normalize().addScaledVector(palmaC, -0.3).normalize()
      }
      braco('Right', alvo, polo, qm, sobe * fu.w, 0.12)
    }
    const at = peso.atirar
    if (at) {
      // atirar a beata: o antebraço vem à frente e o pulso sacode para baixo (a beata sai no MOMENTO)
      const e = at.e
      const ergue = chave(e, [
        [0, 0],
        [0.45, 1],
        [0.85, 1],
        [1.6, 0],
      ])
      const sacode = chave(e, [
        [0.5, 0],
        [0.72, 1],
        [0.95, 0.35],
        [1.3, 0],
      ])
      noPeito(-0.33, 1.13 + 0.05 * ergue, 0.3 + 0.1 * ergue + 0.07 * sacode, alvo)
      dirPeito(0.15, 0.5 - 1.3 * sacode, 1, f1)
      dirPeito(0.7, -0.7, 0.1 - 0.4 * sacode, f2)
      braco('Right', alvo, dirPeito(-0.4, -1, -0.4, polo), maoPara('Right', f1, f2, T.qMao), ergue * at.w, 0.1)
    }

    // sentado: a mão livre pousa na coxa, palma para baixo e dedos para o joelho
    if (sw > 0.001 && dw <= 0) {
      ossos.LeftUpLeg.bone.getWorldPosition(va)
      ossos.LeftLeg.bone.getWorldPosition(vb)
      cena.getWorldQuaternion(tq2)
      const ded = T.ded.copy(vb).sub(va)
      if (personaije) {
        // Pousar por fora da coxa, com o polegar livre e o cotovelo afastado da barriga.
        const levantar = janela(sentar, 0.42, 0.69, 0.77, 1)
        const pulso = vc.set(0.054 + 0.05 * levantar, 0.138 + 0.1 * levantar, 0)
        alvo.copy(va).lerp(vb, 0.32).add(pulso.applyQuaternion(tq2))
        polo.set(1, 0, 0)
        ded.y = -0.021
        vd.set(-0.45, -1, 0)
      } else {
        alvo.copy(va).lerp(vb, 0.42)
        alvo.y += 0.075
        polo.set(0.6, 0, -1)
        vd.set(0, -1, 0)
      }
      const palma = maoPara('Left', ded.normalize(), vd.applyQuaternion(tq2), T.qMao)
      braco('Left', alvo, polo.applyQuaternion(tq2), palma, personaije ? ss(sentar, 0.45, 1) : sw, personaije ? 0.18 : 0.1)
    }

    alvoMao('Left')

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
    if (rc) {
      // "então?!": antebraços para a frente, palmas para cima, a bater no ar a cada frase
      const e = rc.e
      const sobe = Math.min(1, balanco(ss(e, 0.05, 0.5))) * (1 - ss(e, DURACAO.reclamar - 0.8, DURACAO.reclamar))
      const bate = Math.abs(Math.sin(Math.max(0, e - 0.5) * 5.2)) * janela(e, 0.5, 0.8, 3.2, 3.6)
      for (const [l, sg] of [
        ['Left', 1],
        ['Right', -1],
      ] as const) {
        braco(
          l,
          noPeito(sg * (0.27 + 0.03 * bate), 1.06 + 0.05 * bate, 0.3 + 0.02 * bate, alvo),
          dirPeito(sg * 0.9, -1, -0.35, polo),
          maoPara(l, dirPeito(sg * 0.45, 0.15, 1, f1), dirPeito(-sg * 0.3, 1, 0, f2), T.qMao),
          sobe * rc.w,
          0.25,
        )
      }
    }
    if (ap) {
      // aponta com a mão livre para a frente e para a esquerda (manda-o para o quarto), com duas estocadas
      const e = ap.e
      const sobe = Math.min(1, balanco(ss(e, 0.1, 0.6))) * (1 - ss(e, DURACAO.apontar - 0.8, DURACAO.apontar))
      const marca = Math.sin(Math.max(0, e - 0.7) * 9) * 0.015 * janela(e, 0.7, 0.9, 1.7, 2.0)
      braco(
        'Left',
        noPeito(0.46 + marca, 1.36, 0.38 + marca, alvo),
        dirPeito(1, -0.7, -0.4, polo),
        maoPara('Left', dirPeito(0.7, 0.08, 0.7, f1), dirPeito(0.15, -1, 0.1, f2), T.qMao),
        sobe * ap.w,
        0.2,
      )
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
        // (as contas acima são no mundo; o kebab é filho do grupo do personagem)
        K.parent!.worldToLocal(K.position)
        K.quaternion.premultiply(K.parent!.getWorldQuaternion(qa).invert())
      }
    } else if (kebab.current) kebab.current.visible = false

    repartirTorcao('Left')
    repartirTorcao('Right')
    // O osso auxiliar é irmão do antebraço, com o mesmo eixo de descanso.
    // A meia rotação mantém o volume da pele quando a mão vai à cara.
    for (const lado of ['Left', 'Right']) {
      const meio = ossos['Cotovelo' + lado[0]]
      if (!meio) continue
      meio.bone.quaternion.copy(meio.restQ).slerp(ossos[lado + 'ForeArm'].bone.quaternion, 0.5)
      meio.bone.updateMatrixWorld(true)
    }

    mexerFumo(dt, t, cg > 0.6 && acesa > 0.5)
  })

  const fumoJSX = (
    <group ref={grupoFumo}>
      {fumo.map((f, i) => (
        <primitive key={i} object={f.s} />
      ))}
    </group>
  )
  return (
    <group {...props}>
      <primitive object={cena} />
      {fumoNoMundo ? createPortal(fumoJSX, cenaMundo) : fumoJSX}
      {(naCabeca || oculos) &&
        createPortal(
          <group matrixAutoUpdate={false} matrix={cabecaRestInv}>
            {oculos}
            {naCabeca}
          </group>,
          ossos.Head.bone,
        )}
      <group ref={kebab} visible={false}>
        <DonerKebab />
      </group>
    </group>
  )
})
