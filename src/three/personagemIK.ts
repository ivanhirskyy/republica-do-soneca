// As ferramentas de pose do Personagem: rodar ossos, a IK de dois ossos, o braço com a mão num alvo (e o desvio
// para contornar a barriga), o limite e a torção do pulso, fechar os dedos e pontos presos ao peito.
import type { MutableRefObject } from 'react'
import * as THREE from 'three'
import { clamp, ID, PULSO_MAX, qa, qb, qc, qd, TORCAO_F, va, vb, vc, ve, vf } from './personagemComum'
import { DEDOS, FALANGE, quatBase, rodarLocal, type Lado } from './personagemMaos'
import type { Rig } from './personagemRig'
import type { EstadoPersonagem } from './personagemTipos'

/** os vetores e quaterniões de trabalho de um personagem (um conjunto por personagem) */
export function ferramentasT() {
  return {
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
  }
}

/** as funções de pose, presas aos ossos de um personagem (refeitas a cada render, como antes) */
export function ferramentasPose(rig: Rig, T: ReturnType<typeof ferramentasT>, K: number, estado: MutableRefObject<EstadoPersonagem> | undefined, tempo: MutableRefObject<number>) {
  const { ossos, maoBase, maoRest, torcao, eixos, peitoRestInv, peitoRestQInv } = rig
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
  return { torcer, rodarMundo, meioIK, ik2, maoPara, braco, fechar, noPeito, dirPeito, alvoMao, repartirTorcao }
}
