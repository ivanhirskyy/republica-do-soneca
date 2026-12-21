import { forwardRef, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react'
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DonerKebab } from './DonerKebab'
import { Oculos } from './LiderV2'
import ANIM from './personaije-anim.json'
import { balanco, chave, clamp, CLIPES, ID, janela, lerPos, lerQuat, m4, NB, qa, qc, ss, va, vb, vc, vd, X, Y, Z } from './personagemComum'
import { formarMao, RELAXADA, SEGURA, TELEMOVEL } from './personagemMaos'
import { montarRig } from './personagemRig'
import { useFumo } from './personagemFumo'
import { ferramentasPose, ferramentasT } from './personagemIK'
import { PERSONAIJE, SENTADO, type EstadoPersonagem, type Gesto, type Modelo, type PersonagemHandle } from './personagemTipos'

export { PERSONAIJE, SENTADO } from './personagemTipos'
export type { AlvoMao, EstadoPersonagem, Gesto, Modelo, PersonagemHandle } from './personagemTipos'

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
 *
 * Repartido em: personagemTipos.ts (o Modelo, os gestos, o estado), personagemComum.ts (ossos, clipes, vetores de
 * rascunho), personagemMaos.ts (as formas das mãos), personagemRig.ts (montar o esqueleto, o cigarro e o telemóvel),
 * personagemFumo.ts (as baforadas) e personagemIK.ts (as ferramentas de pose); aqui fica o componente e a pose de
 * cada frame (as camadas acima, por esta ordem).
 */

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

/** os ossos da cara dos modelos limpos (limpo_rig.py) */
const OSSOS_CARA = ['Maxilar', 'OlhoL', 'OlhoR', 'PalpCimaL', 'PalpCimaR', 'PalpBaixoL', 'PalpBaixoR']
/** O Personaije firma primeiro os pés e só depois recua a anca. */
export const progressoSentar = (t: number) => ss(t, 0.12, 1)
/** outras câmaras que estão a desenhar a cena (a da garagem, quando alguém vê o monitor): com `poupar`, quem estiver
 *  à vista de uma delas também faz a pose e se desenha */
export const OUTRAS_VISTAS = new Set<THREE.Camera>()

export const Personagem = forwardRef<PersonagemHandle, JSX.IntrinsicElements['group'] & Props>(function Personagem({ onMomento, estado, fumoNoMundo, sombra = true, poupar, modelo = PERSONAIJE, naCabeca, oculos: comOculos = false, ...props }, ref) {
  const cenaMundo = useThree((s) => s.scene)
  const gltf = useLoader(GLTFLoader, modelo.glb)
  const bin = useLoader(THREE.FileLoader, modelo.anim, (l) => l.setResponseType('arraybuffer')) as unknown as ArrayBuffer
  /** escala das poses afinadas no Personaije */
  const K = modelo.altura / 1.6
  const dados = useMemo(() => new Int16Array(bin), [bin])

  const rig = useMemo(() => montarRig(gltf, sombra, modelo), [gltf, sombra, modelo])

  const { cena, ossos, porIndice, boca, ponta, bocalNaMao, brasaMat, eixos, ossosDedos, PES, cig, tlm, ancaY, cabecaRestInv, ardido } = rig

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
  const charro = modelo.fuma === 'charro'
  const { fumo, grupoFumo, soltar, mexerFumo } = useFumo(ponta, charro)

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
  const T = useMemo(() => ferramentasT(), [])
  const tempo = useRef(0)
  const { torcer, rodarMundo, meioIK, ik2, maoPara, braco, fechar, noPeito, dirPeito, alvoMao, repartirTorcao } = ferramentasPose(rig, T, K, estado, tempo)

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
