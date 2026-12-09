import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Döner kebab no pão: meia pita aberta em V, recheada de lascas de carne do espeto, alface, tomate,
 * cebola roxa, molho de alho e um fio de picante. Tudo procedimental (sem ficheiros).
 * Medidas em unidades do mundo: ~0.32 de largura, abertura virada para +y.
 */

const R = 0.16 // raio da meia pita
const ESP = 0.012 // espessura do pão
const ABRE = 0.24 // ângulo de abertura de cada metade (rad)

function aleatorio(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function texturaPao() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#d4994f'
  g.fillRect(0, 0, 256, 256)
  const r = aleatorio(7)
  // manchas tostadas (desenhadas também do outro lado das bordas: a textura repete sem costuras)
  for (let i = 0; i < 60; i++) {
    const x0 = r() * 256
    const y0 = r() * 256
    const s = 8 + r() * 30
    const a = 0.25 + r() * 0.35
    for (const dx of [-256, 0, 256])
      for (const dy of [-256, 0, 256]) {
        const x = x0 + dx
        const y = y0 + dy
        const gr = g.createRadialGradient(x, y, 0, x, y, s)
        gr.addColorStop(0, `rgba(135, 66, 20, ${a})`)
        gr.addColorStop(1, 'rgba(135, 66, 20, 0)')
        g.fillStyle = gr
        g.fillRect(x - s, y - s, s * 2, s * 2)
      }
  }
  // farinha e sésamo
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(250, 236, 205, ${r() * 0.25})`
    g.fillRect(r() * 256, r() * 256, 1.5, 1.5)
  }
  for (let i = 0; i < 90; i++) {
    g.save()
    g.translate(r() * 256, r() * 256)
    g.rotate(r() * Math.PI)
    g.fillStyle = r() < 0.2 ? '#3a2a1a' : '#f3e4c2'
    g.beginPath()
    g.ellipse(0, 0, 2.6, 1.4, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(4, 4)
  return t
}

function texturaTomate() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#c8261c'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#e2493b'
  g.beginPath()
  g.arc(64, 64, 54, 0, Math.PI * 2)
  g.fill()
  // gomos com sementes
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4
    g.fillStyle = '#f07a5f'
    g.beginPath()
    g.ellipse(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26, 19, 13, a, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#f3d27a'
    for (let s = 0; s < 5; s++) {
      g.beginPath()
      g.ellipse(64 + Math.cos(a) * (18 + s * 4), 64 + Math.sin(a) * (18 + s * 4) + (s % 2 ? 4 : -4), 2.4, 1.5, a, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.fillStyle = '#e9897a'
  g.beginPath()
  g.arc(64, 64, 9, 0, Math.PI * 2)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** metade da pita: placa em D com borda redonda e faces fofas */
function metadePao(lado: 1 | -1) {
  const s = new THREE.Shape()
  s.moveTo(-R, 0)
  s.absarc(0, 0, R, Math.PI, Math.PI * 2, false)
  s.lineTo(-R, 0)
  const g = new THREE.ExtrudeGeometry(s, {
    depth: ESP,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.008,
    bevelSegments: 4,
    curveSegments: 40,
    steps: 1,
  })
  g.translate(0, 0, -ESP / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    // incha a meio (pão fofo), mais por fora do que por dentro
    const r2 = (x * x + (y + R * 0.45) ** 2) / (R * R)
    const inchar = Math.max(0, 1 - r2) * 0.011
    p.setZ(i, z + Math.sign(z) * inchar * (Math.sign(z) === lado ? 1 : 0.3))
  }
  // abre em V à volta da borda de baixo
  g.translate(0, 0, lado * (ESP / 2 + 0.006))
  g.translate(0, R, 0)
  g.rotateX(-lado * ABRE)
  g.translate(0, -R, 0)
  g.computeVertexNormals()
  return g
}

/** meia-largura do V (por dentro do pão) à altura y */
function meioV(y: number) {
  return 0.006 + Math.max(0, y + R) * Math.tan(ABRE) - 0.002
}

function lascaCarne(r: () => number) {
  const comp = 0.035 + r() * 0.035
  const larg = 0.014 + r() * 0.014
  const g = new THREE.BoxGeometry(comp, 0.005, larg, 7, 1, 3)
  const p = g.attributes.position as THREE.BufferAttribute
  const cores: number[] = []
  const base = new THREE.Color().setHSL(0.06 + r() * 0.025, 0.58, 0.25 + r() * 0.08)
  const queimado = new THREE.Color('#3b1d0c')
  const curva = (r() - 0.5) * 60
  const onda = 30 + r() * 40
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    // enrola e ondula como as lascas cortadas do espeto
    p.setY(i, p.getY(i) + x * x * curva + Math.sin(x * onda * 4 + z * 90) * 0.0018)
    const borda = Math.max(Math.abs(x) / (comp / 2), Math.abs(z) / (larg / 2))
    const c = base.clone().lerp(queimado, Math.max(0, borda - 0.65) * 2.2 * (0.5 + r() * 0.5))
    cores.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3))
  g.computeVertexNormals()
  return g
}

function folhaAlface(r: () => number) {
  const w = 0.05 + r() * 0.03
  const h = 0.035 + r() * 0.02
  const g = new THREE.PlaneGeometry(w, h, 12, 8)
  const p = g.attributes.position as THREE.BufferAttribute
  const cores: number[] = []
  const verde = new THREE.Color().setHSL(0.27 + r() * 0.04, 0.6, 0.42)
  const claro = new THREE.Color('#dff0b0')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    // borda franzida; o talo (em baixo) mais claro
    const borda = Math.max(Math.abs(x) / (w / 2), (y + h / 2) / h)
    p.setZ(i, Math.sin(x * 260 + y * 90) * 0.004 * borda * borda + x * x * 3)
    const c = verde.clone().lerp(claro, Math.max(0, 0.6 - (y + h / 2) / h))
    cores.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3))
  g.computeVertexNormals()
  return g
}

function fioMolho(r: () => number, y0: number, voltas: number, raio: number) {
  const pts: THREE.Vector3[] = []
  const n = 60
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = (t - 0.5) * R * 1.7
    pts.push(new THREE.Vector3(x + (r() - 0.5) * 0.008, y0 + Math.sin(t * Math.PI) * 0.016 + r() * 0.005, Math.sin(t * Math.PI * voltas * 2 + r() * 0.6) * meioV(0) * (0.5 + r() * 0.35)))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, raio, 6, false)
}

export function DonerKebab() {
  const partes = useMemo(() => {
    const r = aleatorio(42)
    const pao = mergeGeometries([metadePao(1), metadePao(-1)])!

    // carne: muitas lascas dentro do V, amontoadas acima da borda
    const carne: THREE.BufferGeometry[] = []
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (let i = 0; i < 120; i++) {
      const g = lascaCarne(r)
      // só a parte de cima se vê: lascas amontoadas da borda do pão para cima, viradas mais ou menos para cima
      const y = -0.012 + r() * 0.05
      const larg = R * 0.88 * (1 - Math.max(0, y) / 0.06)
      const x = (r() * 2 - 1) * Math.max(0.01, larg)
      const z = (r() * 2 - 1) * meioV(-0.01) * 0.55
      e.set((r() - 0.5) * 0.7, r() * Math.PI, (r() - 0.5) * 0.6)
      m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(1, 1, 1))
      g.applyMatrix4(m)
      carne.push(g)
    }

    // alface a espreitar pelas bordas do pão
    const alface: THREE.BufferGeometry[] = []
    for (let i = 0; i < 12; i++) {
      const g = folhaAlface(r)
      const lado = i % 2 ? 1 : -1
      const x = (r() * 2 - 1) * R * 0.75
      e.set(lado * (0.35 + r() * 0.4), (r() - 0.5) * 0.6, (r() - 0.5) * 0.8)
      m.compose(new THREE.Vector3(x, 0.012 + r() * 0.02, lado * meioV(0) * 0.75), q.setFromEuler(e), new THREE.Vector3(1, 1, 1))
      g.applyMatrix4(m)
      alface.push(g)
    }

    // rodelas de tomate meio enterradas (vêem-se como meias-luas) e anéis de cebola roxa por cima
    const tomates: { p: [number, number, number]; r: [number, number, number] }[] = []
    for (let i = 0; i < 6; i++) {
      const lado = i % 2 ? 1 : -1
      tomates.push({
        p: [(i / 5 - 0.5) * R * 1.4 + (r() - 0.5) * 0.02, 0.006 + r() * 0.012, lado * meioV(0) * 0.55],
        r: [Math.PI / 2 + lado * (0.25 + r() * 0.2), 0, (r() - 0.5) * 0.4],
      })
    }
    const cebola: THREE.BufferGeometry[] = []
    for (let i = 0; i < 5; i++) {
      const g = new THREE.TorusGeometry(0.012 + r() * 0.006, 0.0022, 6, 22)
      e.set(Math.PI / 2 + (r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9)
      m.compose(new THREE.Vector3((r() * 2 - 1) * R * 0.7, 0.03 + r() * 0.015, (r() - 0.5) * 0.04), q.setFromEuler(e), new THREE.Vector3(1, 1, 1))
      g.applyMatrix4(m)
      cebola.push(g)
    }

    return {
      pao,
      carne: mergeGeometries(carne)!,
      alface: mergeGeometries(alface)!,
      cebola: mergeGeometries(cebola)!,
      tomates,
      alho: fioMolho(r, 0.042, 4.5, 0.0032),
      picante: fioMolho(r, 0.047, 3.2, 0.0021),
      geoTomate: new THREE.CylinderGeometry(0.03, 0.03, 0.007, 24),
      texPao: texturaPao(),
      texTomate: texturaTomate(),
      descartaveis: [carne, alface, cebola].flat(),
    }
  }, [])

  const mats = useMemo(
    () => ({
      pao: new THREE.MeshStandardMaterial({ map: partes.texPao, roughness: 0.85 }),
      carne: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 }),
      alface: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }),
      tomateCasca: new THREE.MeshPhysicalMaterial({ color: '#c8261c', roughness: 0.3, clearcoat: 0.6 }),
      tomateCorte: new THREE.MeshPhysicalMaterial({ map: partes.texTomate, roughness: 0.35, clearcoat: 0.4 }),
      cebola: new THREE.MeshPhysicalMaterial({ color: '#9c3f78', roughness: 0.35, clearcoat: 0.5 }),
      alho: new THREE.MeshPhysicalMaterial({ color: '#f6f1e4', roughness: 0.25, clearcoat: 0.8 }),
      picante: new THREE.MeshPhysicalMaterial({ color: '#b3261a', roughness: 0.3, clearcoat: 0.6 }),
    }),
    [partes],
  )

  useEffect(
    () => () => {
      partes.descartaveis.forEach((g) => g.dispose())
      ;[partes.pao, partes.carne, partes.alface, partes.cebola, partes.alho, partes.picante, partes.geoTomate].forEach((g) => g.dispose())
      partes.texPao.dispose()
      partes.texTomate.dispose()
      Object.values(mats).forEach((m) => m.dispose())
    },
    [partes, mats],
  )

  // cilindro: grupo 0 = casca, 1 = topo, 2 = base
  const tomateMats = useMemo(() => [mats.tomateCasca, mats.tomateCorte, mats.tomateCorte], [mats])
  return (
    <group>
      <mesh geometry={partes.pao} material={mats.pao} castShadow />
      <mesh geometry={partes.carne} material={mats.carne} castShadow />
      <mesh geometry={partes.alface} material={mats.alface} />
      {partes.tomates.map((t, i) => (
        <mesh key={i} geometry={partes.geoTomate} material={tomateMats} position={t.p} rotation={t.r} />
      ))}
      <mesh geometry={partes.cebola} material={mats.cebola} />
      <mesh geometry={partes.alho} material={mats.alho} />
      <mesh geometry={partes.picante} material={mats.picante} />
    </group>
  )
}
