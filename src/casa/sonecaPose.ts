// O corpo do Soneca em cada frame, depois dos modos (sonecaModos.ts): para onde olha, as mãos (no teclado e no rato,
// no isqueiro, a enrolar, no telemóvel, nos braços do cadeirão, à porrada), deitado na cama, os Z do sono, as beatas e
// os pés e a cabeça para o Jogador (ou, como NPC, a caixa de colisão).
import * as THREE from 'three'
import { LUTA, poseLuta, quedaKO } from './luta'
import { angulo, caixaNPC, olharPara, VIDA } from './npc'
import { JOGADOR } from './quemJoga'
import { OLHOS_SALA } from './sofaSala'
import { FRENTE_SOFA } from './confronto'
import { mostrarCorpo } from './corpoSoneca'
import type { Npc, Quadro } from './sonecaEstado'
import { cairBeatas, ss } from './sonecaGanza'
import { CAMA, COLISAO_SONECA, DEITADO, DEITADO_POS, EU, GARAGEM, noCadeirao, RAIO, TV, TV_ECRA } from './sonecaLugares'

const EIXO_Y = new THREE.Vector3(0, 1, 0)
const QY = new THREE.Quaternion()
const CAB = new THREE.Vector3()
/** a ganza a meio de enrolar, entre as mãos */
export const MEIO = new THREE.Vector3()
const PONTA = new THREE.Vector3()
const QP = new THREE.Quaternion()
const EIXO_CIG = new THREE.Vector3()

/** o tronco (inclinar, baixar), a altura dos olhos e para onde olha */
export function olhar(sn: Npc, qd: Quadro) {
  const { s, a, e, deitar } = sn
  const { cam } = qd
  qd.wTV = s.modo === 'sentado' && s.lugar === TV ? e.sentar! : 0
  e.inclinar = qd.inclinar
  e.baixar = qd.baixar
  qd.olhos = 1.62 - 0.42 * e.sentar!
  if (deitar.current > 0.01) e.olhar!.set(0, 0)
  else if (s.modo === 'livre') {
    // a cabeça vai para onde quem joga olha (até onde o pescoço deixa)
    const off = angulo(JOGADOR.yaw + Math.PI - a.yaw)
    e.olhar!.set(Math.abs(off) < 1.7 ? THREE.MathUtils.clamp(off / 0.32, -1, 1) : 0, THREE.MathUtils.clamp(JOGADOR.pitch / 0.14 / 3, -1, 1))
  } else if (VIDA.confronto === 'discutir' && s.modo === 'sentado' && s.lugar === GARAGEM) olharPara(e, a, qd.olhos, FRENTE_SOFA.x, 1.5, FRENTE_SOFA.z)
  else if (s.conversa > 0) olharPara(e, a, qd.olhos, cam.x, cam.y, cam.z)
  else if (qd.wPC > 0.5) olharPara(e, a, qd.olhos, 7.53, 0.99, 3.6)
  else if (s.modo === 'sala') olharPara(e, a, qd.olhos, OLHOS_SALA.x, OLHOS_SALA.y, OLHOS_SALA.z)
  else if (qd.wTV > 0.5) olharPara(e, a, qd.olhos, TV_ECRA.x, TV_ECRA.y, TV_ECRA.z)
  else e.olhar!.set(0, 0)
}

/** as mãos, conforme o que está a fazer */
export function pousarMaos(sn: Npc, qd: Quadro) {
  const { s, a, e, p, maos, enrolarW } = sn
  const { dt } = qd
  // mãos: ao PC, no teclado (WASD) e no rato, a mexer; na garagem, o telemóvel à frente do peito
  const tt = s.t
  const L = maos.Left
  const R = maos.Right
  if (EU && (LUTA.naArena || LUTA.eu.wMaos > 0.001)) {
    // na porrada: a guarda, os socos, a defesa (luta.ts)
    poseLuta(LUTA.eu, e, maos, JOGADOR.pe, dt)
    if (LUTA.eu.acao === 'festejar' && !LUTA.eu.festejou) {
      LUTA.eu.festejou = true
      // (a dança é comprida: só na vitória; a meio, o músculo)
      p.current?.gesto(LUTA.eu.rondas >= 2 ? 'dancar' : 'musculo')
    }
  } else if (qd.wPC > 0.001) {
    L.peito = R.peito = false
    L.p.set(7.81 + 0.006 * Math.sin(tt * 1.3), 0.815, 3.68 + 0.01 * Math.sin(tt * 0.7))
    L.dedos.set(-1, -0.25, 0.05)
    L.palma.set(-0.2, -1, 0)
    L.polo!.set(0.6, -1, 0.6)
    L.teclar = 0.35
    R.p.set(7.8 + 0.012 * Math.sin(tt * 0.9 + 1), 0.805, 3.12 + 0.018 * Math.sin(tt * 1.7))
    R.dedos.set(-1, -0.2, -0.05)
    R.palma.set(-0.2, -1, 0)
    R.polo!.set(0.6, -1, -0.6)
    R.teclar = 0.25
    L.w = R.w = qd.wPC
  } else if (qd.maoIsqueiro > 0.001 && p.current) {
    // a acender: a mão esquerda em concha por baixo da ponta da ganza, com o isqueiro
    p.current.cigarroNoMundo(PONTA, QP)
    PONTA.addScaledVector(EIXO_CIG.set(0, 1, 0).applyQuaternion(QP), 0.035)
    const ex = Math.cos(a.yaw)
    const ez = -Math.sin(a.yaw)
    L.peito = false
    L.p.copy(PONTA).add(EIXO_CIG.set(ex * 0.03 + Math.sin(a.yaw) * 0.02, -0.08, ez * 0.03 + Math.cos(a.yaw) * 0.02))
    L.dedos.copy(PONTA).sub(L.p).normalize()
    L.palma.set(-ex, 0.2, -ez)
    L.polo!.set(ex * 0.7, -1, ez * 0.7)
    L.teclar = 0
    L.w = qd.maoIsqueiro
    R.w = 0
  } else if (enrolarW.current > 0.001) {
    // a enrolar: as duas mãos juntas à frente da barriga, com a ganza entre os dedos, a rolá-la para a frente e para trás
    const fx = Math.sin(a.yaw)
    const fz = Math.cos(a.yaw)
    const ex = Math.cos(a.yaw)
    const ez = -Math.sin(a.yaw)
    const rola = 0.012 * Math.sin(tt * 6.5)
    MEIO.set(a.pos.x + fx * (0.02 + rola), 0.72, a.pos.y + fz * (0.02 + rola))
    for (const [m, sg] of [[L, 1], [R, -1]] as const) {
      m.peito = false
      m.p.set(MEIO.x + ex * sg * 0.065, MEIO.y, MEIO.z + ez * sg * 0.065)
      m.dedos.set(fx - ex * sg * 0.6, -0.35, fz - ez * sg * 0.6)
      m.palma.set(-ex * sg, -0.45, -ez * sg)
      m.polo!.set(sg * ex * 0.7 - fx * 0.6, -1, sg * ez * 0.7 - fz * 0.6)
      m.teclar = 0
      m.w = ss(enrolarW.current, 0, 0.8)
    }
  } else if (e.telemovel! > 0.001) {
    L.peito = true
    L.p.set(0.06, 1.06, 0.36)
    L.dedos.set(-0.35, 0.45, 1)
    L.palma.set(0.1, 1, -0.45)
    L.polo!.set(0.6, -1, -0.3)
    L.teclar = 0
    L.w = THREE.MathUtils.smoothstep(e.telemovel!, 0, 0.6)
    R.w = 0
  } else if (qd.wTV > 0.001) {
    // a ver a bola: as mãos pousadas na ponta dos braços enrolados do cadeirão (senão os antebraços enterravam-se na
    // barriga); os dedos para a frente, a palma para baixo e os cotovelos para fora e para trás
    const fx = Math.sin(TV.yaw)
    const fz = Math.cos(TV.yaw)
    for (const [m, lx, sg] of [[L, -0.4, 1], [R, 0.4, -1]] as const) {
      m.peito = false
      noCadeirao(lx, 0.765, -0.7, m.p)
      m.dedos.set(fx, -0.15, fz)
      m.palma.set(0, -1, 0)
      // o lado de fora do Soneca: a esquerda dele é (cos yaw, -sin yaw)
      m.polo!.set(sg * fz * 0.7 - fx * 0.6, -1, -sg * fx * 0.7 - fz * 0.6)
      m.teclar = 0
      m.w = THREE.MathUtils.smoothstep(qd.wTV, 0.6, 1)
    }
  } else L.w = R.w = 0
}

/** o grupo do corpo (de pé, deitado na cama, caído na rua), os Z, as beatas e o que vai para o Jogador */
export function pose(sn: Npc, qd: Quadro) {
  const { s, a, e, deitar, grupo, sombraRef, zzz, zMats, beatas, ocupante } = sn
  const { dt, cam } = qd
  // deitar: do pé ao lado da cama, num arco, para de costas em cima dela
  const k = THREE.MathUtils.smoothstep(deitar.current, 0, 1)
  if (grupo.current) {
    const g = grupo.current
    if (k > 0.001) {
      QY.setFromAxisAngle(EIXO_Y, a.yaw)
      g.quaternion.slerpQuaternions(QY, DEITADO, k)
      g.position.set(a.pos.x, 0, a.pos.y).lerp(DEITADO_POS, k)
      g.position.y += Math.sin(k * Math.PI) * 0.25
    } else if (EU && LUTA.eu.ko > 0.001) {
      // K.O.: cai de costas no chão da rua
      const q = quedaKO(LUTA.eu.ko)
      g.position.set(a.pos.x, JOGADOR.pe + 0.12 * q, a.pos.y)
      g.rotation.set((-Math.PI / 2) * q, a.yaw, 0, 'YXZ')
    } else {
      // (lá fora o chão não está a 0: o passeio, a rua)
      g.position.set(a.pos.x, EU && s.modo === 'livre' ? JOGADOR.pe : 0, a.pos.y)
      g.rotation.set(0, a.yaw, 0)
    }
    if (sombraRef.current) sombraRef.current.visible = k < 0.01
    CAB.set(0, 1.6, 0.05).applyQuaternion(g.quaternion).add(g.position)
  }
  // os Z por cima da cabeça, a subir
  if (zzz.current) {
    zzz.current.visible = s.modo === 'sentado' && s.lugar === CAMA && !s.levantar && s.sono > 1.5 && !(EU && JOGADOR.primeira)
    if (zzz.current.visible) {
      zzz.current.position.set(CAB.x, CAB.y + 0.15, CAB.z)
      zzz.current.children.forEach((c, i) => {
        const f = (s.sono * 0.4 + i / 3) % 1
        c.position.set(0.12 * f + 0.04 * Math.sin(f * 9), 0.55 * f, 0.08 * f)
        c.scale.setScalar(0.07 + 0.09 * f)
        zMats[i].opacity = Math.sin(f * Math.PI)
      })
    }
  }
  // as beatas: caem, ressaltam um nada no chão e ficam deitadas, com a brasa a apagar-se
  cairBeatas(beatas, dt)

  ocupante.x = a.pos.x
  ocupante.z = a.pos.y
  // sentado, o corpo fica entre os pés e o assento
  const rec = (e.assento?.recuo ?? 0) * 0.5 * e.sentar!
  if (EU) {
    // os pés e a cabeça para o Jogador (câmara) e para os outros (que olham para ele e esperam por ele)
    JOGADOR.auto = s.modo !== 'livre'
    if (JOGADOR.auto) JOGADOR.corpo.copy(a.pos)
    JOGADOR.yawCorpo = a.yaw
    if (k > 0.001) {
      // deitado, a cabeça está na almofada
      JOGADOR.olhos = CAB.y
      JOGADOR.desvio.set(CAB.x - a.pos.x, CAB.z - a.pos.y)
    } else if (LUTA.eu.ko > 0.001) {
      // caído na rua: a câmara vai com a cabeça
      JOGADOR.olhos = CAB.y - JOGADOR.pe
      JOGADOR.desvio.set(CAB.x - a.pos.x, CAB.z - a.pos.y)
    } else {
      JOGADOR.olhos = qd.olhos
      JOGADOR.desvio.set(-Math.sin(a.yaw) * rec * 2, -Math.cos(a.yaw) * rec * 2)
    }
    if (grupo.current) mostrarCorpo(grupo.current)
  } else caixaNPC(COLISAO_SONECA, a.pos.x - Math.sin(a.yaw) * rec, a.pos.y - Math.cos(a.yaw) * rec, RAIO, cam)
}
