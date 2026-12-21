// As mãos: a base da palma, os dedos e as falanges, as formas (a segurar o cigarro, relaxada, com o telemóvel) e
// como se põem.
import * as THREE from 'three'
import { m4, qa, va, vc, vd, type Osso } from './personagemComum'

/** matriz de rotação com colunas (dedos, polegar, dedos×polegar), depois de ortogonalizar */
export function quatBase(dedos: THREE.Vector3, polegar: THREE.Vector3, out: THREE.Quaternion) {
  const f = vc.copy(dedos).normalize()
  const c = vd.copy(polegar).addScaledVector(f, -polegar.dot(f)).normalize()
  const n = va.copy(f).cross(c)
  m4.makeBasis(f, c, n)
  return out.setFromRotationMatrix(m4)
}

export type Lado = 'Left' | 'Right'
export const DEDOS = ['Index', 'Middle', 'Ring', 'Pinky']
/** quanto dobra cada falange (da base para a ponta) */
export const FALANGE = [0.8, 1, 0.7]

/**
 * eixos de cada mão, no mundo de descanso: normal da palma, eixo de flexão de cada falange (perpendicular ao osso e
 * à palma: dobrar à volta dele fecha o dedo para dentro da mão) e quanto cada dedo está afastado do médio
 */
export interface EixosMao {
  n: THREE.Vector3
  flex: Record<string, THREE.Vector3>
  abre: Record<string, number>
}
/** forma da mão: dobra de cada dedo (indicador → mindinho; base, meio, ponta, rad), quanto se chegam ao médio (0–1) e polegar [chega-se, dobra] */
export interface FormaMao {
  dedos: number[][]
  junta: number
  polegar: [number, number]
}
/** a mão que segura o cigarro: indicador e médio juntos e quase direitos a apertá-lo, anelar e mindinho recolhidos */
export const SEGURA: FormaMao = {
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
export const RELAXADA: FormaMao = {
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
export const TELEMOVEL: FormaMao = {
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
export function rodarLocal(o: Osso | undefined, eixo: THREE.Vector3, ang: number) {
  if (!o || !ang) return
  qa.setFromAxisAngle(va.copy(eixo).applyQuaternion(o.paiRestInv), ang)
  o.bone.quaternion.premultiply(qa)
}
/** põe a mão na forma pedida (por cima da pose atual dos dedos, com peso w) */
export function formarMao(ossos: Record<string, Osso>, E: EixosMao, lado: Lado, forma: FormaMao, w = 1) {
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
