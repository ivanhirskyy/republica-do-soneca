// O que os NPCs da casa (o Personaije e o Soneca) têm em comum: andar por uma rota de pontos marcados (abrem as portas
// fechadas e esperam se o jogador lhes tapar o caminho), a caixa de colisão que os acompanha, a sombra por baixo e o
// que cada um sabe do outro (VIDA).
import * as THREE from 'three'
import type { EstadoPersonagem } from '../three/Personagem'
import { abrirPorta, portaAberta } from './portas'

export interface Ponto {
  x: number
  z: number
  /** para chegar a este ponto passa-se por esta porta (a do ponto é o meio do vão) */
  porta?: string
  /** Distância em metros para começar a curva, menor nas passagens estreitas. */
  tolerancia?: number
}

/** o que cada um sabe do outro */
export const VIDA = {
  personaije: {
    modo: 'casa' as 'casa' | 'ir' | 'fumar' | 'voltar' | 'luta' | 'garagem' | 'cama',
    /** a dormir na cama do quarto da mãe (deitado e de olhos fechados) */
    dorme: false,
    /** sentado no sofá da sala, de cigarro */
    sentado: false,
    /** quantas vezes já se sentou a fumar (para o Soneca decidir uma vez por cigarro se vai reclamar) */
    cigarros: 0,
    fumadas: 0,
  },
  soneca: { anda: false, x: 0, z: 0, modo: '' },
  /** a discussão na sala: o Soneca vai lá reclamar do fumo e o Personaije manda-o para o cantinho dele */
  discussao: 'nada' as 'nada' | 'caminho' | 'reclamar' | 'resposta' | 'sair',
  /** o confronto na garagem (confronto.ts): o Personaije viu o Soneca a fumar na câmara e vai lá discutir */
  confronto: 'nada' as 'nada' | 'caminho' | 'discutir' | 'fim',
  /** quem joga (o Soneca) pediu para ir reclamar do fumo (a mira no Personaije sentado a fumar) */
  queixa: false,
}

// (para os testes: o estado da casa à vista na consola)
if (import.meta.env.DEV) (window as unknown as { __vida: typeof VIDA }).__vida = VIDA

export const angulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const roda = (de: number, para: number, max: number) => de + THREE.MathUtils.clamp(angulo(para - de), -max, max)

export interface Andante {
  rota: Ponto[]
  i: number
  pos: THREE.Vector2
  yaw: number
  v: number
  /** há quanto tempo está parado à frente de uma porta fechada */
  porta: number
  /** há quanto tempo o jogador lhe tapa o caminho */
  tapado: number
}
export interface Passada {
  vmax: number
  acel: number
  /** rad/s a virar o corpo */
  vira: number
  andarVel: number
}

const va = new THREE.Vector2()

/** começa uma rota (no ponto 1: o 0 é onde já está) */
export function partir(a: Andante, rota: Ponto[]) {
  a.rota = rota
  a.i = 1
  a.porta = 0
  a.tapado = 0
}

/**
 * para onde ir e a que velocidade, ao longo da rota: pára no ponto antes de uma porta fechada, vira-se para ela e
 * abre-a; trava antes de onde tem de parar; vira primeiro e anda depois nas curvas apertadas; espera se o jogador
 * (cam) estiver perto e à frente (`licenca` ao fim de 1,5 s). `chegou` quando pára no último ponto.
 */
export function seguirRota(a: Andante, dt: number, k: Passada, cam: THREE.Vector3, licenca: () => void) {
  const alvo = a.rota[a.i]
  const ultimo = a.i === a.rota.length - 1
  const fechada = !!alvo.porta && !portaAberta(alvo.porta)
  va.set(alvo.x - a.pos.x, alvo.z - a.pos.y)
  const d = va.length()
  let vAlvo = 0
  let yawAlvo = a.yaw
  let chegou = false
  if (fechada) {
    yawAlvo = Math.atan2(va.x, va.y)
    a.porta += dt
    if (a.porta > 0.6) abrirPorta(alvo.porta!)
  } else {
    a.porta = 0
    yawAlvo = d > 0.05 ? Math.atan2(va.x, va.y) : a.yaw
    const seguinte = a.rota[a.i + 1]
    const para = ultimo || (!!seguinte?.porta && !portaAberta(seguinte.porta))
    vAlvo = para ? Math.min(k.vmax, Math.sqrt(2 * k.acel * 0.8 * Math.max(0, d - 0.02))) : k.vmax
    vAlvo *= Math.max(0.1, Math.cos(Math.min(Math.PI / 2, Math.abs(angulo(yawAlvo - a.yaw)))))
    if (d < (para ? 0.06 : (alvo.tolerancia ?? 0.3))) {
      if (ultimo) {
        chegou = true
        vAlvo = 0
      } else a.i++
    }
  }
  const frente = Math.cos(angulo(Math.atan2(cam.x - a.pos.x, cam.z - a.pos.y) - a.yaw))
  if (Math.hypot(cam.x - a.pos.x, cam.z - a.pos.y) < 0.85 && frente > 0.35) {
    vAlvo = 0
    a.tapado += dt
    if (a.tapado > 1.5 && a.tapado - dt <= 1.5) licenca()
  } else a.tapado = 0
  return { vAlvo, yawAlvo, chegou }
}

/** anda (se `naRota`) e vira, e põe as pernas a acompanhar: o clipe de andar ao ritmo da velocidade, para os pés não
 *  patinarem (e um bocadinho ao virar no sítio, para não rodar como um pião) */
export function mover(a: Andante, e: EstadoPersonagem, vAlvo: number, yawAlvo: number, dt: number, k: Passada, naRota: boolean) {
  a.v += THREE.MathUtils.clamp(vAlvo - a.v, -k.acel * dt * 1.5, k.acel * dt)
  if (a.v > 0.001 && naRota) {
    const alvo = a.rota[a.i]
    va.set(alvo.x - a.pos.x, alvo.z - a.pos.y)
    const d = va.length()
    if (d > 1e-4) a.pos.addScaledVector(va.divideScalar(d), Math.min(d, a.v * dt))
  }
  const erro = Math.abs(angulo(yawAlvo - a.yaw))
  a.yaw = roda(a.yaw, yawAlvo, k.vira * dt * (0.4 + 0.6 * Math.min(1, erro / 0.6)))
  const andar = Math.max(a.v / k.vmax, a.v < 0.05 && erro > 0.15 ? 0.35 : 0)
  e.andar += (andar - e.andar) * Math.min(1, dt * 8)
  e.ritmo = k.vmax / k.andarVel
  return erro
}

/** vira a cabeça para um ponto (no mundo) se estiver perto e à frente; senão olha em frente */
export function olharPara(e: EstadoPersonagem, a: Andante, olhos: number, x: number, y: number, z: number, max = 4.5) {
  const d = Math.hypot(x - a.pos.x, z - a.pos.y)
  const off = angulo(Math.atan2(x - a.pos.x, z - a.pos.y) - a.yaw)
  if (d < max && Math.abs(off) < 1.7) {
    e.olhar!.set(THREE.MathUtils.clamp(off / 0.32, -1, 1), THREE.MathUtils.clamp(Math.atan2(y - olhos, d) / 0.14, -1, 1))
    return true
  }
  e.olhar!.set(0, 0)
  return false
}

/** a caixa de colisão de um NPC para o jogador, à volta dele; desliga-se se o jogador já estiver lá dentro (senão
 *  ficava preso) */
export function caixaNPC(c: number[], x: number, z: number, raio: number, cam: THREE.Vector3) {
  c[0] = x - raio
  c[1] = z - raio
  c[2] = x + raio
  c[3] = z + raio
  const px = Math.max(c[0], Math.min(cam.x, c[2]))
  const pz = Math.max(c[1], Math.min(cam.z, c[3]))
  c[4] = (cam.x - px) ** 2 + (cam.z - pz) ** 2 < 0.22 ** 2 ? 100 : -1
  c[5] = 1.85
}

/** sombra de contacto: uma mancha escura e suave por baixo dos pés (as luzes de dentro não fazem sombra) */
let _sombra: THREE.Texture | undefined
export function texturaSombra() {
  if (_sombra) return _sombra
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 31)
  g.addColorStop(0, 'rgba(0,0,0,0.5)')
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return (_sombra = new THREE.CanvasTexture(c))
}
