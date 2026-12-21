// Montar o personagem a partir do GLB: os materiais, os ossos e as poses de descanso, a boca, as palmas e os eixos
// dos dedos, o cigarro (ou o charro) com a brasa e a chama do isqueiro, o telemóvel com o jogo no ecrã e os ossos de
// torção do antebraço.
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import ANIM from './personaije-anim.json'
import { m4, prender, TORCAO_F, vb, Y, type Osso } from './personagemComum'
import { DEDOS, formarMao, quatBase, SEGURA, type EixosMao, type Lado } from './personagemMaos'
import type { Modelo } from './personagemTipos'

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

/** o esqueleto pronto a posar e as peças presas a ele (chamado uma vez por GLB, sombra e modelo) */
export function montarRig(gltf: GLTF, sombra: boolean, modelo: Modelo) {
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
}
export type Rig = ReturnType<typeof montarRig>
