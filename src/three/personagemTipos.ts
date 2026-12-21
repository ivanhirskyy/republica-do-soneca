// Os tipos de fora do Personagem: o Modelo (e o do Personaije), os gestos, o que se lhe pede frame a frame
// (EstadoPersonagem, AlvoMao), o handle e a pose sentada por omissão.
import * as THREE from 'three'
import type { MetaOculos } from './LiderV2'
import MARCOS from './personaije-marcos.json'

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
