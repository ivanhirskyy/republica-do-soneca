// A pose de luta de cada um (a guarda, os socos, a defesa, a esquiva, o provocar) posta no estado do personagem, e a
// queda no K.O.
import * as THREE from 'three'
import type { AlvoMao, EstadoPersonagem } from '../three/Personagem'
import { ATAQUES, CARGA_MAX, clamp, LUTA, ss, tempoLuta, type Lutador } from './lutaEstado'

// ---------- a pose de cada um (a guarda, os socos, a defesa...) ----------
const vL = new THREE.Vector3()
/** ponto no espaço do lutador (x para a esquerda dele, y para cima, z para a frente; à escala do Soneca) no mundo */
function noLutador(L: Lutador, x: number, y: number, z: number, chao: number, out: THREE.Vector3) {
  const h = L.altura
  const lx = Math.cos(L.yaw)
  const lz = -Math.sin(L.yaw)
  const fx = Math.sin(L.yaw)
  const fz = Math.cos(L.yaw)
  return out.set(L.pos.x + (lx * x + fx * z) * h, chao + y * h, L.pos.y + (lz * x + fz * z) * h)
}
function dirLutador(L: Lutador, x: number, y: number, z: number, out: THREE.Vector3) {
  const lx = Math.cos(L.yaw)
  const lz = -Math.sin(L.yaw)
  const fx = Math.sin(L.yaw)
  const fz = Math.cos(L.yaw)
  return out.set(lx * x + fx * z, y, lz * x + fz * z).normalize()
}
type Mao = { p: [number, number, number]; dedos: [number, number, number]; palma: [number, number, number]; polo: [number, number, number]; punho: number }
const mistura = (a: Mao, b: Mao, k: number): Mao => ({
  p: a.p.map((v, i) => v + (b.p[i] - v) * k) as Mao['p'],
  dedos: a.dedos.map((v, i) => v + (b.dedos[i] - v) * k) as Mao['p'],
  palma: a.palma.map((v, i) => v + (b.palma[i] - v) * k) as Mao['p'],
  polo: a.polo.map((v, i) => v + (b.polo[i] - v) * k) as Mao['p'],
  punho: a.punho + (b.punho - a.punho) * k,
})
const GUARDA_E: Mao = { p: [0.13, 1.42, 0.3], dedos: [-0.2, 0.6, 1], palma: [-1, -0.25, 0.1], polo: [0.5, -1, -0.3], punho: 1 }
const GUARDA_D: Mao = { p: [-0.1, 1.4, 0.22], dedos: [0.2, 0.6, 1], palma: [1, -0.25, 0.1], polo: [-0.5, -1, -0.3], punho: 1 }
const JAB_E: Mao = { p: [0.05, 1.47, 0.66], dedos: [0, 0, 1], palma: [-0.2, -1, 0], polo: [0.7, -0.5, -0.2], punho: 1 }
const DIRETO_D: Mao = { p: [-0.02, 1.47, 0.7], dedos: [0, 0, 1], palma: [0.2, -1, 0], polo: [-0.7, -0.5, -0.2], punho: 1 }
const ATRAS_D: Mao = { p: [-0.24, 1.3, 0.04], dedos: [0.3, 0.3, 1], palma: [0.8, -0.6, 0], polo: [-0.8, -0.8, -0.5], punho: 1 }
const GANCHO_MEIO: Mao = { p: [-0.28, 1.46, 0.42], dedos: [0.6, 0.1, 0.8], palma: [0.6, -0.8, 0], polo: [-1, 0.1, -0.2], punho: 1 }
const GANCHO_D: Mao = { p: [0.03, 1.5, 0.62], dedos: [1, 0.15, 0.4], palma: [0, -1, 0.1], polo: [-1, 0.2, 0.3], punho: 1 }
const DEFESA_E: Mao = { p: [0.07, 1.57, 0.2], dedos: [-0.1, 1, 0.2], palma: [0, 0, -1], polo: [0.25, -1, 0.3], punho: 1 }
const DEFESA_D: Mao = { p: [-0.07, 1.57, 0.2], dedos: [0.1, 1, 0.2], palma: [0, 0, -1], polo: [-0.25, -1, 0.3], punho: 1 }
const BAIXA_E: Mao = { p: [0.2, 1.1, 0.18], dedos: [0, -0.3, 1], palma: [-1, 0, 0], polo: [0.5, -1, -0.4], punho: 0.6 }
const BAIXA_D: Mao = { p: [-0.2, 1.1, 0.18], dedos: [0, -0.3, 1], palma: [1, 0, 0], polo: [-0.5, -1, -0.4], punho: 0.6 }
/** "anda cá": a mão da frente estendida de palma para cima, os dedos a chamar */
const CHAMAR_E: Mao = { p: [0.16, 1.25, 0.42], dedos: [0, 0.2, 1], palma: [0, 1, 0], polo: [0.6, -1, -0.3], punho: 0 }

/**
 * Põe a pose de luta no estado de um personagem (mãos, tronco, cabeça); `chao` é a altura do chão debaixo dele.
 * O peso das mãos sobe ao entrar no ringue e desce no K.O., no festejo e ao sair.
 */
export function poseLuta(L: Lutador, e: EstadoPersonagem, maos: { Left: AlvoMao; Right: AlvoMao }, chao: number, dt: number) {
  const a = L.acao
  const t = L.t
  const naLuta = LUTA.naArena && a !== 'ko' && a !== 'festejar' && LUTA.fase !== 'sair'
  // (parada no instante de um soco, devagar na câmara lenta)
  dt *= tempoLuta()
  L.wMaos = clamp(L.wMaos + (naLuta ? dt * 4 : -dt * 3), 0, 1)
  let me = GUARDA_E
  let md = GUARDA_D
  let rodar = 0
  let inclinar = 0.12
  let lado = 0
  let baixar = 0.1
  // a guarda baloiça (saltitar de pugilista)
  const tt = performance.now() / 1000
  const bob = Math.sin(tt * 5.5 + (L.eu ? 0 : 1.3)) * 0.012
  if (a === 'jab') {
    const k = t < ATAQUES.jab.hit ? ss(t, 0, ATAQUES.jab.hit) : 1 - ss(t, ATAQUES.jab.hit + 0.03, L.dur)
    me = mistura(GUARDA_E, JAB_E, k)
    rodar = -0.24 * k
    inclinar += 0.08 * k
  } else if (a === 'direto') {
    const k = t < ATAQUES.direto.hit ? ss(t, 0, ATAQUES.direto.hit) : 1 - ss(t, ATAQUES.direto.hit + 0.04, L.dur)
    md = mistura(GUARDA_D, DIRETO_D, k)
    rodar = 0.38 * k
    inclinar += 0.12 * k
  } else if (a === 'carregar') {
    const k = ss(t, 0, 0.25)
    const c = clamp(t / CARGA_MAX, 0, 1)
    md = mistura(GUARDA_D, ATRAS_D, k)
    rodar = -(0.25 + 0.2 * c) * k
    inclinar += 0.12 * k
    lado = -0.08 * k
    // cheio: treme
    if (c >= 1) rodar += Math.sin(tt * 60) * 0.015
  } else if (a === 'gancho') {
    const h = ATAQUES.gancho.hit
    if (t < h) {
      const k = t / h
      md = k < 0.5 ? mistura(ATRAS_D, GANCHO_MEIO, ss(k, 0, 0.5)) : mistura(GANCHO_MEIO, GANCHO_D, ss(k, 0.5, 1))
      rodar = -0.45 + 0.95 * ss(k, 0, 1)
    } else {
      const k = 1 - ss(t, h + 0.08, L.dur)
      md = mistura(GUARDA_D, GANCHO_D, k)
      rodar = 0.5 * k
    }
    inclinar += 0.15
  } else if (a === 'defender') {
    const k = ss(t, 0, 0.1)
    me = mistura(GUARDA_E, DEFESA_E, k)
    md = mistura(GUARDA_D, DEFESA_D, k)
    inclinar += 0.08 * k
    baixar += 0.2 * k
  } else if (a === 'esquiva') {
    const k = Math.sin(Math.PI * clamp(t / L.dur, 0, 1))
    lado = 0.32 * L.lado * k
    inclinar -= 0.1 * k
  } else if (a === 'levou') {
    const k = 1 - ss(t, 0, L.dur)
    me = mistura(GUARDA_E, BAIXA_E, 0.5 * k)
    md = mistura(GUARDA_D, BAIXA_D, 0.5 * k)
  } else if (a === 'atordoado') {
    me = BAIXA_E
    md = BAIXA_D
    lado = Math.sin(tt * 3.1) * 0.1
    inclinar = 0.05 + Math.sin(tt * 2.3) * 0.05
    baixar = 0.2
  } else if (a === 'provocar') {
    const k = ss(t, 0, 0.25) * (1 - ss(t, L.dur - 0.3, L.dur))
    me = mistura(GUARDA_E, { ...CHAMAR_E, punho: 0.55 + 0.45 * Math.sin(tt * 11) }, k)
    md = mistura(GUARDA_D, BAIXA_D, k)
    inclinar = 0.12 - 0.2 * k
    baixar = 0.1 - 0.15 * k
  }
  e.rodarTronco = rodar * L.wMaos
  e.inclinarLado = lado * L.wMaos
  e.inclinar = inclinar * L.wMaos
  e.baixar = baixar * L.wMaos
  e.levar = L.levar
  e.levarLado = L.levarLado
  if (a === 'atordoado') e.olhar?.set(Math.sin(tt * 2.7) * 0.5, -0.3 + Math.sin(tt * 1.9) * 0.2)
  else e.olhar?.set(0, -0.05)
  for (const [m, M] of [
    [maos.Left, me],
    [maos.Right, md],
  ] as const) {
    m.peito = false
    // as mãos vão um nada para trás com a cabeça quando leva
    noLutador(L, M.p[0], M.p[1] + bob, M.p[2] - 0.08 * L.levar, chao, m.p)
    dirLutador(L, M.dedos[0], M.dedos[1], M.dedos[2], m.dedos)
    dirLutador(L, M.palma[0], M.palma[1], M.palma[2], m.palma)
    dirLutador(L, M.polo[0], M.polo[1], M.polo[2], m.polo ?? (m.polo = new THREE.Vector3()))
    m.punho = M.punho
    m.teclar = 0
    m.w = ss(L.wMaos, 0, 1)
  }
  return vL
}

/** a queda no K.O.: de costas, com um ressalto no fim (0 de pé, 1 deitado) */
export const quedaKO = (ko: number) => {
  const k = clamp(ko, 0, 1)
  const cai = k * k
  return cai < 1 ? cai : 1
}
