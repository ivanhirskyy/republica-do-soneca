// O estado do Soneca NPC/jogador, partilhado pelos módulos do Soneca: o S (o que está a fazer, a ganza, os bafos, a
// discussão), o que vai no componente (refs, pedidos, beatas: Npc) e o que se decide em cada frame (Quadro), que antes
// eram as variáveis locais do useFrame.
import type { RefObject, MutableRefObject } from 'react'
import * as THREE from 'three'
import type { AlvoMao, EstadoPersonagem, PersonagemHandle } from '../three/Personagem'
import type { Qualidade } from './inventario'
import type { Andante, Passada, VIDA } from './npc'
import type { Pedido } from './pedido'
import type { Beata } from './sonecaGanza'
import { EU_LIVRE, INICIO, PASSADA, type Destino, type Lugar } from './sonecaLugares'

/** a ganza: guardada, a acender, a fumar, a atirar a beata, acabada; ou a enrolar uma (quem joga, no mini-jogo) */
export type Ganza = 'nada' | 'acender' | 'fumar' | 'atirar' | 'fim' | 'enrolar'

/** o S do Soneca (no NPC: useRef(novoEstado(inicio))) */
export const novoEstado = (inicio: Lugar) => ({
  /** livre: quem joga anda com ele (só como jogador) */
  modo: (EU_LIVRE ? 'livre' : 'sentado') as 'sentado' | 'andar' | 'sala' | 'livre',
  lugar: inicio,
  /** para onde vai quando se levantar (null: fica; livre: quem joga pega nele) */
  levantar: null as null | 'sala' | 'garagem' | 'pc' | 'livre',
  /** onde acaba a rota em que vai */
  destino: 'pc' as 'sala' | Destino,
  /** há quanto tempo dorme */
  sono: 0,
  /** contas para as falas da moca e da bola */
  mocaFala: 18,
  bolaFala: 0,
  t: 0,
  /** quanto fica sentado ao PC até ir à garagem */
  espera: INICIO === 'ir' ? 0.5 : 30 + Math.random() * 20,
  conversa: 0,
  falas: 0,
  fumadas: 0,
  proxima: Infinity,
  ganza: 'nada' as Ganza,
  /** quando acendeu (-1: ainda não) e quando começou o último bafo */
  acendeu: -1,
  bafo: -10,
  /** quem joga carregou na tecla do bafo, na de acender, ou escolheu enrolar no stash (vai sentar-se e enrola) */
  querBafo: false,
  /** quem joga tem a tecla do bafo carregada */
  tecla: false,
  /** o bafo de agora: a segurar, o relógio do gesto (parado na pausa), quanto já puxou e segurou, se já contou */
  segura: false,
  eBafo: 10,
  puxou: 0,
  seguro: 0,
  contado: true,
  /** o Soneca sozinho: quanto quer segurar este bafo */
  alvoSegura: 0,
  /** a tossir (s que faltam) */
  tosse: 0,
  querAcender: false,
  querEnrolar: false,
  /** a ganza do stash que está a fumar */
  qual: 'boa' as Qualidade,
  /** como estava antes de pôr-se a enrolar (sem ganza, ou com a beata já atirada) */
  antesEnrolar: 'nada' as Ganza,
  acabou: 0,
  /** o último cigarro do Personaije em que já decidiu se ia reclamar */
  visto: 0,
  /** fala da discussão já dita, por fase */
  fase: 0,
  fodido: false,
})
export type EstadoSoneca = ReturnType<typeof novoEstado>

export interface Maos {
  Left: AlvoMao
  Right: AlvoMao
}

/** o Soneca: o estado e o que o componente guarda (refs, pedidos, beatas), para os módulos que tratam de cada parte */
export interface Npc {
  s: EstadoSoneca
  a: Andante
  e: EstadoPersonagem
  p: RefObject<PersonagemHandle>
  maos: Maos
  /** 0 = de pé, 1 = deitado na cama */
  deitar: MutableRefObject<number>
  enrolarW: MutableRefObject<number>
  naLuta: MutableRefObject<boolean>
  /** o chiar da ganza enquanto puxa */
  somPuxar: MutableRefObject<{ nivel: (x: number) => void; parar: () => void } | null>
  beatas: Beata[]
  proxBeata: MutableRefObject<number>
  pedidoBafo: Pedido
  pedidoAcender: Pedido
  pedidoPorrada: Pedido
  pedidoEnrolar: Pedido
  grupo: RefObject<THREE.Group>
  sombraRef: RefObject<THREE.Mesh>
  zzz: RefObject<THREE.Group>
  zMats: THREE.SpriteMaterial[]
  ocupante: { x: number; z: number }
}

/** o que se decide em cada frame (o useFrame do NPC põe isto a zeros no começo de cada um) */
export interface Quadro {
  dt: number
  /** quem o Soneca vê e por quem espera nas portas */
  cam: THREE.Vector3
  vp: typeof VIDA.personaije
  /** a mão esquerda com o isqueiro à ponta da ganza (a acender) */
  maoIsqueiro: number
  /** a puxar a ganza neste frame (senão cala-se o chiar) */
  puxando: boolean
  vAlvo: number
  yawAlvo: number
  cigarro: number
  telemovel: number
  sentar: number
  passada: Passada
  baixar: number
  inclinar: number
  wPC: number
  deitarAlvo: number
  wTV: number
  olhos: number
}
export const novoQuadro = (): Quadro => ({
  dt: 0,
  cam: new THREE.Vector3(),
  vp: null as unknown as typeof VIDA.personaije,
  maoIsqueiro: 0,
  puxando: false,
  vAlvo: 0,
  yawAlvo: 0,
  cigarro: 0,
  telemovel: 0,
  sentar: 0,
  passada: PASSADA,
  baixar: 0,
  inclinar: 0,
  wPC: 0,
  deitarAlvo: 0,
  wTV: 0,
  olhos: 0,
})
