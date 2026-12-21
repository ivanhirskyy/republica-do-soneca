// O Soneca (Soneca.tsx): o modelo, os lugares onde se senta (PC, sofá da garagem, cadeirão da sala, cama), as rotas
// pela casa, as passadas e o que vem no endereço (?soneca=..., quem joga).
import * as THREE from 'three'
import type { Modelo } from '../three/Personagem'
import { SOU_SONECA } from './quemJoga'
import type { Passada, Ponto } from './npc'

const BASE = import.meta.env.BASE_URL
export const SONECA: Modelo = {
  glb: BASE + 'models/soneca.glb',
  anim: BASE + 'models/soneca-anim.bin',
  boca: [0.005, 1.543, 0.161],
  altura: 1.771,
  andarVel: 1.43,
  fuma: 'charro',
  rugosidade: 0.85,
}
export const NOME = 'Rei Soneca'
/** o modelo limpo endireitou a cabeça na pose de descanso (a do Líder olhava para cima): os óculos, dados no espaço
 *  do Líder, vão com ela (a matriz "cabeca" do soneca_marcos.json do limpo_rig.py, por linhas) */
// prettier-ignore
export const CABECA = new THREE.Matrix4().set(
  1, 0, 0, 0,
  0, 0.991938, -0.126723, 0.013217,
  0, 0.126723, 0.991938, -0.193017,
  0, 0, 0, 1,
)

export interface Lugar {
  x: number
  z: number
  yaw: number
  assento: { altura: number; recuo: number }
}
/** na cadeira gaming (virada um nadinha para a janela), de frente para o monitor */
export const PC: Lugar = { x: 7.84, z: 3.38, yaw: -Math.PI / 2 - 0.12, assento: { altura: 0.47, recuo: 0.44 } }
/** no lugar do sofá da garagem mais perto da porta, virado para a mesinha: o sofá é fundo e a base vai até ao chão,
 *  por isso senta-se à frente, com os pés fora do sofá, e recosta-se */
export const GARAGEM: Lugar = { x: 14.95, z: 5.35, yaw: -Math.PI / 2, assento: { altura: 0.5, recuo: 0.5 } }

/** no cadeirão da sala, virado na diagonal para a TV: os pés à frente do assento */
export const TV: Lugar = { x: 3.15, z: 6.03, yaw: Math.PI / 4, assento: { altura: 0.62, recuo: 0.36 } }
/** o cadeirão da sala (Mobilia: origem no meio das costas, virado para -z local) e um ponto nele, no mundo */
const CADEIRAO = { x: 2.33, z: 5.33, rot: (-3 * Math.PI) / 4 }
export const noCadeirao = (lx: number, ly: number, lz: number, out: THREE.Vector3) => {
  const c = Math.cos(CADEIRAO.rot)
  const s = Math.sin(CADEIRAO.rot)
  return out.set(CADEIRAO.x + lx * c + lz * s, ly, CADEIRAO.z - lx * s + lz * c)
}
/** ao lado da cama, virado para ela: daqui atira-se para cima dela */
export const CAMA: Lugar = { x: 8.7, z: 3.15, yaw: Math.PI, assento: { altura: 0.5, recuo: 0 } }
/** deitado de costas: os pés (a origem do modelo) aos pés da cama, por cima do colchão; a cabeça (+y do modelo) para a
 *  cabeceira (-x) e a cara (+z) para o teto */
export const DEITADO_POS = new THREE.Vector3(9.08, 0.66, 2.2)
export const DEITADO = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)))
/** o meio do ecrã da TV da sala */
export const TV_ECRA = new THREE.Vector3(6.162, 1.11, 7.11)
export const LUGARES = { pc: PC, garagem: GARAGEM, tv: TV, cama: CAMA }
export type Destino = keyof typeof LUGARES

export const P = (x: number, z: number, porta?: string): Ponto => ({ x, z, porta })
/** do PC ao corredor: porta do quarto (abre para dentro do quarto), hall e porta de separação (abre para o hall) */
export const QUARTO = [P(PC.x, PC.z), P(7.95, 4.3), P(7.15, 4.37, 'quarto do Soneca'), P(6.3, 4.3), P(5.3, 4.3, 'separação'), P(4.75, 4.3)]
/** à sala, a ficar à frente do Personaije, entre o cadeirão e a mesinha */
export const PARA_SALA = [...QUARTO, P(4.45, 4.9, 'sala'), P(4.3, 5.6), P(3.3, 6.5)]
/** à garagem: corredor, cozinha (por fora do raio da porta do pátio), pátio pelas traseiras e porta da garagem */
export const PARA_GARAGEM = [
  ...QUARTO,
  P(4.45, 1.85),
  P(3.6, 1.55, 'cozinha'),
  P(2.55, 1.6),
  P(2.75, 0.7, 'pátio'),
  P(2.95, 0.15),
  P(10.9, 0.15),
  P(11.2, 1.0),
  P(11.2, 4.8),
  P(11.9, 4.8),
  P(12.6, 4.7),
  P(14.75, 4.65),
  P(GARAGEM.x, GARAGEM.z),
]
export const DA_SALA = [...PARA_SALA].reverse()
export const DA_GARAGEM = [...PARA_GARAGEM].reverse()

export const PASSADA: Passada = { vmax: 1.0, acel: 1.7, vira: 3.4, andarVel: SONECA.andarVel }
/** de volta da sala, fodido: mais depressa */
export const PASSADA_FODIDO: Passada = { ...PASSADA, vmax: 1.2 }
export const RAIO = 0.25

export const q = new URLSearchParams(location.search)
export const INICIO = q.get('soneca')
/** chance de ir reclamar de cada vez que o Personaije se senta a fumar */
export const P_RECLAMAR = INICIO === 'sala' ? 1 : 0.5

/** quem joga é o Soneca: onde começa (sentado ao PC, a câmara atrás dele a ver o monitor; com ?x=.. começa de pé lá) */
export const EU = SOU_SONECA
export const EU_LIVRE = EU && q.has('x')
export const INICIO_SONECA: [number, number, number, number, number] = [PC.x, PC.z, PC.yaw + Math.PI, -0.22, 0]
/** a passo como jogador (o Jogador manda nos pés; isto é só para as pernas e para virar o corpo) */
export const PASSADA_EU: Passada = { vmax: 1.45, acel: 8, vira: 7, andarVel: SONECA.andarVel }
/** o Soneca a andar sozinho não espera por si próprio */
export const LONGE = new THREE.Vector3(1e4, 0, 1e4)
export const P_ = (v: THREE.Vector2): Ponto => ({ x: v.x, z: v.y })

/** caixa de colisão dele para o jogador */
export const COLISAO_SONECA: number[] = [0, 0, 0, 0, 100, 101]
