// O carro do Soneca: smart fortwo branco de 2016 (geração 453), com as medidas a sério: 2,695 m de comprido,
// 1,663 m de largo, 1,555 m de alto, distância entre eixos 1,873 m, pneus 165/65 R15 à frente e 185/60 R15 atrás.
// Carroçaria branca com a célula de segurança preta (tejadilho, pilares, o recorte atrás da porta até à roda e a
// tampa de trás), faróis em gota com o pisca âmbar, grelha em favo, tampões prateados em espiral e, por dentro, o
// rádio com Bluetooth de botões (sem ecrã tátil). Eixo local: frente em x = 0, para trás +x, cima +y.
import { RoundedBox } from '@react-three/drei'
import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { B, mat, textura, type V3 } from './pecas'

const L = 2.695
const W = 1.663
/** centros das rodas: x, raio, largura do pneu, meia via */
const RODAS: [number, number, number, number][] = [
  [0.44, 0.298, 0.165, 0.7345],
  [2.313, 0.302, 0.185, 0.715],
]

/** perfil da carroçaria até à linha das janelas, com as cavas das rodas */
function perfilCorpo() {
  const s = new THREE.Shape()
  s.moveTo(0.06, 0.26)
  s.lineTo(0.015, 0.32)
  s.lineTo(0.0, 0.45)
  s.quadraticCurveTo(0.0, 0.66, 0.08, 0.74)
  s.quadraticCurveTo(0.18, 0.84, 0.4, 0.89)
  s.quadraticCurveTo(0.6, 0.93, 0.76, 0.97)
  s.lineTo(2.4, 1.03)
  s.quadraticCurveTo(2.64, 1.03, 2.68, 0.85)
  s.lineTo(2.695, 0.5)
  s.quadraticCurveTo(2.7, 0.36, 2.668, 0.318)
  s.absarc(RODAS[1][0], 0.3, 0.355, 0.05, Math.PI, false)
  s.lineTo(1.93, 0.22)
  s.lineTo(0.81, 0.22)
  s.absarc(RODAS[0][0], 0.3, 0.355, 0, Math.PI, false)
  s.lineTo(0.06, 0.26)
  return s
}

/** perfil dos vidros (para-brisas, janelas e vidro de trás) */
function perfilVidros() {
  const s = new THREE.Shape()
  s.moveTo(0.78, 0.92)
  s.lineTo(0.74, 0.95)
  s.lineTo(1.3, 1.47)
  s.quadraticCurveTo(1.38, 1.545, 1.55, 1.55)
  s.lineTo(2.3, 1.545)
  s.quadraticCurveTo(2.5, 1.54, 2.56, 1.42)
  s.lineTo(2.66, 1.02)
  s.lineTo(2.62, 0.98)
  s.lineTo(0.78, 0.92)
  return s
}

/** tejadilho preto por cima dos vidros */
function perfilTejadilho() {
  const s = new THREE.Shape()
  s.moveTo(1.28, 1.45)
  s.quadraticCurveTo(1.37, 1.565, 1.55, 1.568)
  s.lineTo(2.3, 1.563)
  s.quadraticCurveTo(2.53, 1.558, 2.59, 1.41)
  s.lineTo(2.53, 1.41)
  s.quadraticCurveTo(2.47, 1.512, 2.3, 1.515)
  s.lineTo(1.55, 1.52)
  s.quadraticCurveTo(1.42, 1.515, 1.34, 1.44)
  s.lineTo(1.28, 1.45)
  return s
}

/** recorte preto atrás da porta: desce da janela até à roda de trás, deixando o canto branco do para-choques */
function recorteTras(): [number, number][] {
  const pts: [number, number][] = [
    [2.03, 0.975],
    [2.6, 0.975],
    [2.64, 0.8],
    [2.635, 0.58],
  ]
  for (let a = 35; a <= 150; a += 8) {
    const r = (a * Math.PI) / 180
    pts.push([RODAS[1][0] + 0.4 * Math.cos(r), 0.3 + 0.4 * Math.sin(r)])
  }
  pts.push([1.94, 0.36], [1.99, 0.56], [2.03, 0.76])
  return pts
}

/** carroçaria: espessura do chanfro e largura dos vidros */
const BT = 0.07
const BS = 0.045
const DC = W - 2 * BT
const GV = 1.56
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** largura relativa da carroçaria à altura y: barriga a meio, a fechar para cima e um pouco para baixo */
const fy = (y: number) => (y > 0.62 ? 1 - 0.07 * ((Math.min(y, 1.08) - 0.62) / 0.45) ** 2 : 1 - 0.03 * ((0.62 - y) / 0.42) ** 2)
/** os vidros e o tejadilho fecham para dentro a subir */
const gy = (y: number) => 1 - (0.1 * Math.max(0, y - 0.92)) / 0.63

/** a frente e a traseira arredondadas vistas de cima (sem mexer nas cavas das rodas) e os lados com barriga */
function deformar(x: number, y: number, z: number): V3 {
  const a = Math.min(1, Math.abs(z) / (W / 2))
  const k = ss(0.55, 0.75, y)
  const amp = 0.06 + 0.11 * k
  const xr = 0.3 + 0.32 * k
  x += amp * a ** 2.4 * Math.max(0, 1 - x / xr)
  x -= 0.05 * a ** 3 * Math.max(0, (x - 2.35) / 0.35) * ss(0.5, 0.7, y)
  return [x, y, z * fy(y)]
}

function extrusao(s: THREE.Shape, largura: number, bt: number, bs: number, def: (x: number, y: number, z: number) => V3, steps = 1) {
  const g = new THREE.ExtrudeGeometry(s, { depth: largura - 2 * bt, steps, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -bs, bevelSegments: 6, curveSegments: 28 })
  g.translate(0, 0, -(largura - 2 * bt) / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = def(p.getX(i), p.getY(i), p.getZ(i))
    p.setXYZ(i, x, y, z)
  }
  g.deleteAttribute('normal')
  return toCreasedNormals(g, 0.6)
}

/** x da frente e da traseira da carroçaria (ao meio) a uma altura y, tirados do perfil */
const PERFIL = perfilCorpo().getPoints(40)
const FRENTE = PERFIL.slice(0, PERFIL.findIndex((p) => p.x >= 0.76) + 1).sort((a, b) => a.y - b.y)
const TRAS = (() => {
  const i0 = PERFIL.findIndex((p) => p.x >= 2.4 && p.y > 1.0)
  const i1 = PERFIL.findIndex((p, i) => i > i0 && p.y <= 0.32)
  return PERFIL.slice(i0, i1 + 1).sort((a, b) => a.y - b.y)
})()
function xEm(pts: THREE.Vector2[], y: number) {
  if (y <= pts[0].y) return pts[0].x
  for (let i = 1; i < pts.length; i++)
    if (pts[i].y >= y) {
      const f = (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y || 1)
      return pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f
    }
  return pts[pts.length - 1].x
}

/** contorno da carroçaria visto de cima a uma altura y, do meio da frente (ou de trás) até ao lado */
function contorno(y: number, lado: 'f' | 't') {
  const d = lado === 'f' ? 1 : -1
  const x0 = lado === 'f' ? xEm(FRENTE, y) : xEm(TRAS, y)
  const cru: [number, number][] = []
  for (let i = 0; i <= 16; i++) cru.push([x0, ((DC / 2) * i) / 16])
  for (let i = 1; i <= 8; i++) {
    const t = 1 - i / 8
    cru.push([x0 + d * BS * (1 - Math.sin((t * Math.PI) / 2)), DC / 2 + BT * Math.cos((t * Math.PI) / 2)])
  }
  for (let i = 1; i <= 12; i++) cru.push([x0 + d * (BS + (0.6 * i) / 12), W / 2])
  const pts = cru.map(([x, z]) => {
    const q = deformar(x, y, z)
    return [q[0], q[2]] as [number, number]
  })
  const s = [0]
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, s, d }
}

/** ponto colado à carroçaria: u é o comprimento à volta, a partir do meio (negativo para o outro lado) */
function noCorpo(u: number, y: number, lado: 'f' | 't', off: number): V3 {
  const { pts, s, d } = contorno(y, lado)
  const au = Math.abs(u)
  let i = 1
  while (i < s.length - 1 && s[i] < au) i++
  const f = Math.min(1, Math.max(0, (au - s[i - 1]) / (s[i] - s[i - 1] || 1)))
  const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f
  const z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f
  const tx = pts[i][0] - pts[i - 1][0]
  const tz = pts[i][1] - pts[i - 1][1]
  const l = Math.hypot(tx, tz) || 1
  const [nx, nz] = d > 0 ? [-tz / l, tx / l] : [tz / l, -tx / l]
  const sg = u < 0 ? -1 : 1
  return [x + nx * off, y, sg * (z + nz * off)]
}

/** a carroçaria (feita uma vez) e a árvore para lhe atirar raios: as peças coladas assentam mesmo na superfície */
let corpoG: THREE.BufferGeometry | null = null
let corpoBvh: MeshBVH | null = null
function corpo() {
  if (!corpoG) corpoG = extrusao(perfilCorpo(), W, BT, BS, deformar, 14)
  return corpoG
}
const raio = new THREE.Ray()
/** atira um raio de fora para a carroçaria e devolve o ponto afastado off pela normal da face (ou null se falhar) */
function bater(origem: THREE.Vector3, dir: THREE.Vector3, off: number): V3 | null {
  if (!corpoBvh) corpoBvh = new MeshBVH(corpo())
  raio.set(origem, dir)
  const hit = corpoBvh.raycastFirst(raio, THREE.DoubleSide)
  if (!hit?.face) return null
  const n = hit.face.normal.clone()
  if (n.dot(dir) > 0) n.negate()
  const p = hit.point.addScaledVector(n, off)
  return [p.x, p.y, p.z]
}
function assentar(u: number, y: number, lado: 'f' | 't', off: number): V3 {
  const fora = new THREE.Vector3(...noCorpo(u, y, lado, 0.1))
  const dir = new THREE.Vector3(...noCorpo(u, y, lado, 0)).sub(fora).normalize()
  return bater(fora, dir, off) ?? noCorpo(u, y, lado, off)
}

/** peça fina colada à frente ou à traseira, numa grelha (s, v) -> (u, y) */
function decal(lado: 'f' | 't', fn: (s: number, v: number) => [number, number], off: number, ns = 28, nv = 10) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= ns; i++) {
      const [u, y] = fn(i / ns, j / nv)
      pos.push(...assentar(u, y, lado, off))
      uv.push(i / ns, j / nv)
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < ns; i++) {
      const a = j * (ns + 1) + i
      idx.push(a, a + 1, a + ns + 1, a + 1, a + ns + 2, a + ns + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** contornos em (u, y) para as peças da frente e de trás */
const elipse = (uc: number, yc: number, ru: number, ry: number, e = 2) => (s: number, v: number): [number, number] => {
  const t = s * Math.PI * 2
  const c = Math.cos(t)
  const n = Math.sin(t)
  return [uc + ru * v * Math.sign(c) * Math.abs(c) ** (2 / e), yc + ry * v * Math.sign(n) * Math.abs(n) ** (2 / e)]
}
const ret = (u0: number, u1: number, y0: number, y1: number) => (s: number, v: number): [number, number] => [u0 + (u1 - u0) * s, y0 + (y1 - y0) * v]
/** farol em gota: redondo do lado de dentro, a afinar e a subir para fora, à volta do canto */
const gota = (m: number) => (s: number, v: number): [number, number] => {
  const t = s * Math.PI * 2
  const c = Math.cos(t)
  const n = Math.sin(t)
  const fora = Math.max(0, c)
  return [0.6 + (0.225 + m) * v * c, 0.708 + v * ((0.085 + m) * n * (1 - 0.45 * fora) + 0.05 * fora * fora)]
}

/** recorte plano colado ao lado da carroçaria (ou aos vidros), subdividido para seguir a curva */
function colado(pts: [number, number][], lado: 1 | -1, sup: 'corpo' | 'vidro', off = 0.003) {
  const s = new THREE.Shape()
  s.moveTo(...pts[0])
  for (const p of pts.slice(1)) s.lineTo(...p)
  const g = new TessellateModifier(0.025, 8).modify(new THREE.ShapeGeometry(s, 16))
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    if (sup === 'corpo') {
      const q = deformar(x, y, W / 2 + off)
      const b = bater(new THREE.Vector3(q[0], y, lado * (W / 2 + 0.2)), new THREE.Vector3(0, 0, -lado), off)
      if (b) p.setXYZ(i, b[0], b[1], b[2])
      else p.setXYZ(i, q[0], y, lado * q[2])
    } else p.setXYZ(i, x, y, lado * (GV / 2 + off) * gy(y))
  }
  g.computeVertexNormals()
  return g
}

/** barra entre dois pontos */
function vara(a: V3, b: V3, e: number) {
  const va = new THREE.Vector3(...a)
  const d = new THREE.Vector3(...b).sub(va)
  const g = new THREE.BoxGeometry(e, d.length(), e)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
  g.translate(a[0] + d.x / 2, a[1] + d.y / 2, a[2] + d.z / 2)
  return g
}

/** grelha em favo preta */
let texFavo: THREE.Texture | null = null
function favo() {
  if (!texFavo)
    texFavo = textura(64, (c, n) => {
      c.fillStyle = '#060607'
      c.fillRect(0, 0, n, n)
      c.strokeStyle = '#2c2e31'
      c.lineWidth = 3
      const r = n / 4
      for (const [cx, cy] of [
        [0, 0],
        [n / 2, 0],
        [n, 0],
        [n / 4, n / 2],
        [(3 * n) / 4, n / 2],
        [0, n],
        [n / 2, n],
        [n, n],
      ]) {
        c.beginPath()
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6
          const x = cx + Math.cos(a) * r * 0.95
          const y = cy + Math.sin(a) * r * 0.95
          k ? c.lineTo(x, y) : c.moveTo(x, y)
        }
        c.stroke()
      }
    })
  return texFavo
}

/** emblema da marca: o C prateado com a seta amarela */
function emblema() {
  return textura(128, (c, n) => {
    c.clearRect(0, 0, n, n)
    const m = n / 2
    c.lineWidth = n * 0.13
    c.strokeStyle = '#d7dbe0'
    c.beginPath()
    c.arc(m, m, n * 0.36, Math.PI * 0.2, Math.PI * 1.8)
    c.stroke()
    c.fillStyle = '#f2c230'
    c.beginPath()
    c.moveTo(m + n * 0.06, m - n * 0.2)
    c.lineTo(m + n * 0.44, m)
    c.lineTo(m + n * 0.06, m + n * 0.2)
    c.lineTo(m + n * 0.16, m)
    c.closePath()
    c.fill()
  })
}

function SmartFortwo() {
  const g = useMemo(() => {
    const dupla = THREE.DoubleSide
    const favoM = (rx: number, ry: number) => {
      const t = favo().clone()
      t.needsUpdate = true
      t.repeat.set(rx, ry)
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: dupla })
    }
    const lados = ([1, -1] as const).map((k) => ({
      k,
      recorte: colado(recorteTras(), k, 'corpo', 0.008),
      pilarB: colado([[1.98, 1.0], [2.06, 1.0], [2.08, 1.47], [2.0, 1.475]], k, 'vidro'),
      pilarC: colado([[2.36, 1.0], [2.6, 1.0], [2.56, 1.3], [2.47, 1.45], [2.37, 1.47]], k, 'vidro'),
      soleira: colado([[2.06, 1.0], [2.36, 1.0], [2.36, 1.12], [2.06, 1.1]], k, 'vidro'),
      juntaFrente: colado([[0.855, 0.35], [0.862, 0.35], [0.865, 0.985], [0.858, 0.985]], k, 'corpo', 0.004),
      juntaBaixo: colado([[0.86, 0.338], [1.96, 0.338], [1.96, 0.345], [0.86, 0.345]], k, 'corpo', 0.004),
      pisca: colado([[0.52, 0.766], [0.575, 0.77], [0.575, 0.782], [0.52, 0.78]], k, 'corpo', 0.004),
      ar: colado(Array.from({ length: 20 }, (_, i) => [2.44 + 0.075 * Math.cos((i / 20) * Math.PI * 2), 0.79 + 0.032 * Math.sin((i / 20) * Math.PI * 2)] as [number, number]), k, 'corpo', 0.006),
      pilarA: vara([0.76, 0.975, k * 0.775], [1.3, 1.47, k * 0.712], 0.065),
    }))
    return {
      corpo: corpo(),
      vidros: extrusao(perfilVidros(), GV, 0.08, 0.06, (x, y, z) => [x, y, z * gy(y)], 4),
      tejadilho: extrusao(perfilTejadilho(), 1.6, 0.05, 0.02, (x, y, z) => [x, y, z * gy(y)], 4),
      lados,
      // frente: farol (vedante, refletor, projetor, pisca, vidro), grelha de cima, entrada de baixo, nevoeiro, matrícula
      faroes: ([1, -1] as const).map((k) => {
        const m = (fn: (s: number, v: number) => [number, number]) => (s: number, v: number): [number, number] => {
          const [u, y] = fn(s, v)
          return [k * u, y]
        }
        return {
          vedante: decal('f', m(gota(0.014)), 0.004, 36, 6),
          refletor: decal('f', m(gota(0)), 0.007, 36, 6),
          projetor: decal('f', m(elipse(0.53, 0.712, 0.046, 0.046)), 0.009, 24, 3),
          lente: decal('f', m(elipse(0.53, 0.712, 0.03, 0.03)), 0.01, 24, 3),
          pisca: decal('f', m(elipse(0.755, 0.74, 0.06, 0.028)), 0.0095, 24, 3),
          vidro: decal('f', m(gota(0.004)), 0.014, 36, 6),
          nevoeiro: decal('f', m(elipse(0.5, 0.36, 0.036, 0.036)), 0.005, 20, 2),
          nevoeiroLuz: decal('f', m(elipse(0.5, 0.36, 0.022, 0.022)), 0.006, 20, 2),
          farolim: decal('t', m(elipse(0.66, 0.875, 0.12, 0.095, 4)), 0.013, 40, 6),
          farolimDentro: decal('t', m(elipse(0.66, 0.875, 0.07, 0.055, 4)), 0.015, 40, 6),
          farolimVidro: decal('t', m(elipse(0.66, 0.875, 0.125, 0.1, 4)), 0.019, 40, 6),
          campoPreto: decal('t', m(elipse(0.72, 0.79, 0.32, 0.235, 5)), 0.009, 72, 12),
          refletorTras: decal('t', m(ret(0.46, 0.56, 0.37, 0.395)), 0.006, 4, 1),
        }
      }),
      grelha: decal('f', ret(-0.36, 0.36, 0.585, 0.7), 0.005, 28, 4),
      emblema: decal('f', ret(-0.05, 0.05, 0.594, 0.694), 0.009, 6, 6),
      entrada: decal('f', ret(-0.34, 0.34, 0.3, 0.41), 0.005, 28, 4),
      placaFrente: decal('f', ret(-0.26, 0.26, 0.445, 0.555), 0.008, 20, 2),
      placaTras: decal('t', ret(0.26, -0.26, 0.6, 0.71), 0.008, 20, 2),
      puxadorTras: decal('t', ret(-0.14, 0.14, 0.745, 0.77), 0.006, 12, 1),
      difusor: decal('t', ret(-0.62, 0.62, 0.34, 0.43), 0.004, 36, 2),
      capota: vara([0.765, 0.968, -0.72], [0.765, 0.968, 0.72], 0.03),
      mGrelha: favoM(16, 3),
      mEntrada: favoM(15, 2.5),
      placa: new THREE.MeshStandardMaterial({ map: matricula(), roughness: 0.5, side: dupla }),
      mEmblema: new THREE.MeshStandardMaterial({ map: emblema(), roughness: 0.25, metalness: 0.5, transparent: true, alphaTest: 0.4, side: dupla }),
      radio: new THREE.MeshStandardMaterial({ map: radio(), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    }
  }, [])
  const dupla = { side: THREE.DoubleSide }
  const branco = mat('#f1f0ea', 0.28, { clearcoat: 1, clearcoatRoughness: 0.08 })
  const preto = mat('#0d0e10', 0.25, { clearcoat: 1, clearcoatRoughness: 0.1, ...dupla })
  const plastico = mat('#18191b', 0.75, dupla)
  const vidro = mat('#33404a', 0.03, { transparent: true, opacity: 0.5, clearcoat: 1, metalness: 0.35, depthWrite: false })
  const lenteM = mat('#ffffff', 0.02, { transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false, ...dupla })
  const tecido = mat('#4d5056', 0.95)
  const zs = (W / 2) * fy(0.93)
  return (
    <group>
      <mesh geometry={g.corpo} material={branco} castShadow receiveShadow />
      <mesh geometry={g.vidros} material={vidro} />
      <mesh geometry={g.tejadilho} material={preto} castShadow />
      <mesh geometry={g.capota} material={plastico} />
      {g.lados.map((l) => (
        <group key={l.k}>
          {/* célula preta: recorte atrás da porta até à roda, pilares, soleira */}
          <mesh geometry={l.recorte} material={preto} />
          <mesh geometry={l.pilarB} material={preto} />
          <mesh geometry={l.pilarC} material={preto} />
          <mesh geometry={l.soleira} material={preto} />
          <mesh geometry={l.pilarA} material={preto} />
          <B p={[0.8, 0.2, l.k > 0 ? 0.765 : -0.822]} s={[1.16, 0.13, 0.057]} m={preto} />
          <mesh geometry={l.juntaFrente} material={plastico} />
          <mesh geometry={l.juntaBaixo} material={plastico} />
          <mesh geometry={l.pisca} material={mat('#efe9dc', 0.3, dupla)} />
          <mesh geometry={l.ar} material={mat('#050506', 0.7, dupla)} />
          {/* espelho em gota e puxador da porta */}
          <group position={[0.86, 1.05, l.k * 0.785]}>
            <B p={[-0.02, -0.02, l.k > 0 ? 0 : -0.05]} s={[0.06, 0.04, 0.05]} m={preto} />
            <mesh position={[0.035, 0.035, l.k * 0.11]} rotation-y={l.k * 0.15} scale={[0.065, 0.06, 0.1]} material={preto}>
              <sphereGeometry args={[1, 18, 12]} />
            </mesh>
          </group>
          <B p={[1.72, 0.925, l.k > 0 ? zs - 0.004 : -zs - 0.018]} s={[0.13, 0.025, 0.022]} m={plastico} />
        </group>
      ))}
      {g.faroes.map((f, i) => (
        <group key={i}>
          <mesh geometry={f.vedante} material={mat('#1d1f22', 0.5, dupla)} />
          <mesh geometry={f.refletor} material={mat('#c5cbd0', 0.22, { metalness: 0.35, ...dupla })} />
          <mesh geometry={f.projetor} material={mat('#3a3f44', 0.3, dupla)} />
          <mesh geometry={f.lente} material={mat('#e9eef2', 0.1, { emissive: '#3a3f44', ...dupla })} />
          <mesh geometry={f.pisca} material={mat('#e8891c', 0.2, { emissive: '#3a1c00', ...dupla })} />
          <mesh geometry={f.vidro} material={lenteM} />
          <mesh geometry={f.nevoeiro} material={mat('#121315', 0.6, dupla)} />
          <mesh geometry={f.nevoeiroLuz} material={mat('#d5dade', 0.2, dupla)} />
          <mesh geometry={f.campoPreto} material={preto} />
          <mesh geometry={f.farolim} material={mat('#9e0e17', 0.15, { emissive: '#2a0003', ...dupla })} />
          <mesh geometry={f.farolimDentro} material={mat('#d8303a', 0.2, { emissive: '#3a0508', ...dupla })} />
          <mesh geometry={f.farolimVidro} material={lenteM} />
          <mesh geometry={f.refletorTras} material={mat('#8a0c12', 0.3, dupla)} />
        </group>
      ))}
      <mesh geometry={g.grelha} material={g.mGrelha} />
      <mesh geometry={g.emblema} material={g.mEmblema} />
      <mesh geometry={g.entrada} material={g.mEntrada} />
      <mesh geometry={g.placaFrente} material={g.placa} />
      <mesh geometry={g.placaTras} material={g.placa} />
      <mesh geometry={g.puxadorTras} material={plastico} />
      <mesh geometry={g.difusor} material={plastico} />
      {/* terceira luz de travão no cimo do vidro de trás */}
      <B p={[2.545, 1.405, -0.13]} s={[0.025, 0.02, 0.26]} m={mat('#9e0e17', 0.2, { emissive: '#2a0003' })} />
      {/* escovas do para-brisas */}
      {[-0.3, 0.32].map((z) => (
        <mesh key={z} position={[0.8, 0.985, z]} rotation-y={0.12} material={plastico}>
          <boxGeometry args={[0.014, 0.014, 0.5]} />
        </mesh>
      ))}
      {/* por dentro: fundo escuro, tablier com o rádio Bluetooth de botões, quadrante, volante e os dois bancos */}
      <B p={[0.82, 1.0, -0.68]} s={[1.8, 0.04, 1.36]} m={tecido} />
      <B p={[0.86, 1.0, -0.66]} s={[0.36, 0.14, 1.32]} m={mat('#2b2d31', 0.9)} />
      <mesh position={[1.222, 1.075, 0]} rotation-y={Math.PI / 2} material={g.radio}>
        <planeGeometry args={[0.26, 0.098]} />
      </mesh>
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[1.222, 1.08, z]} rotation-z={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 16]} />
        </mesh>
      ))}
      <mesh position={[1.17, 1.2, -0.33]} rotation-z={Math.PI / 2 + 0.4} material={plastico}>
        <cylinderGeometry args={[0.085, 0.09, 0.08, 20]} />
      </mesh>
      <mesh position={[1.21, 1.215, -0.33]} rotation={[0, Math.PI / 2, 0]} material={mat('#d9dde2', 0.4, { emissive: '#203040', emissiveIntensity: 0.3 })}>
        <circleGeometry args={[0.07, 24]} />
      </mesh>
      <group position={[1.36, 1.17, -0.33]} rotation-z={0.5}>
        <mesh rotation-y={Math.PI / 2} material={plastico}>
          <torusGeometry args={[0.18, 0.018, 10, 32]} />
        </mesh>
        <B p={[-0.02, -0.035, -0.06]} s={[0.04, 0.07, 0.12]} m={plastico} />
        <mesh rotation-x={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.012, 0.012, 0.34, 6]} />
        </mesh>
      </group>
      {[-0.33, 0.33].map((z) => (
        <group key={z} position={[1.9, 1.0, z]} rotation-z={-0.16}>
          <RoundedBox args={[0.12, 0.4, 0.48]} radius={0.05} smoothness={3} position={[0, 0.19, 0]} material={mat('#4a4d52', 0.95)} />
          <RoundedBox args={[0.13, 0.14, 0.4]} radius={0.06} smoothness={3} position={[0, 0.4, 0]} material={mat('#4a4d52', 0.95)} />
          <RoundedBox args={[0.125, 0.3, 0.24]} radius={0.03} smoothness={2} position={[-0.004, 0.19, 0]} material={mat('#7c8087', 0.95)} />
        </group>
      ))}
    </group>
  )
}

/** tampão de 15" prateado com as lâminas em espiral */
function tampao() {
  return textura(256, (c, n) => {
    const m = n / 2
    const g = c.createRadialGradient(m, m, 10, m, m, m)
    g.addColorStop(0, '#e4e6e9')
    g.addColorStop(0.8, '#bfc3c8')
    g.addColorStop(1, '#8f949a')
    c.fillStyle = '#1a1b1d'
    c.fillRect(0, 0, n, n)
    c.fillStyle = g
    c.beginPath()
    c.arc(m, m, m - 2, 0, 7)
    c.fill()
    c.fillStyle = '#2a2c30'
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI * 2
      c.beginPath()
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        const r = m * (0.36 + 0.46 * t)
        const a = a0 + t * 0.55
        const x = m + Math.cos(a) * r
        const y = m + Math.sin(a) * r
        i ? c.lineTo(x, y) : c.moveTo(x, y)
      }
      for (let i = 12; i >= 0; i--) {
        const t = i / 12
        const r = m * (0.36 + 0.46 * t)
        const a = a0 + t * 0.55 + 0.13 + 0.12 * t
        c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r)
      }
      c.fill()
    }
    c.strokeStyle = 'rgba(80,84,90,0.8)'
    c.lineWidth = 3
    c.beginPath()
    c.arc(m, m, m * 0.3, 0, 7)
    c.stroke()
    c.beginPath()
    c.arc(m, m, m * 0.88, 0, 7)
    c.stroke()
  })
}

/** matrícula portuguesa de brincadeira */
function matricula() {
  const el = document.createElement('canvas')
  el.width = 520
  el.height = 112
  const c = el.getContext('2d')!
  c.fillStyle = '#f6f6f2'
  c.fillRect(0, 0, 520, 112)
  c.fillStyle = '#1d3f9a'
  c.fillRect(0, 0, 52, 112)
  c.fillStyle = '#f2c94c'
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    c.beginPath()
    c.arc(26 + Math.cos(a) * 15, 36 + Math.sin(a) * 15, 2.6, 0, 7)
    c.fill()
  }
  c.fillStyle = '#fff'
  c.font = 'bold 34px Arial'
  c.textAlign = 'center'
  c.fillText('P', 26, 96)
  c.fillStyle = '#111'
  c.font = 'bold 76px Arial'
  c.fillText('SO-NE-CA', 290, 84)
  c.strokeStyle = '#111'
  c.lineWidth = 4
  c.strokeRect(2, 2, 516, 108)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** rádio de série com Bluetooth: visor pequeno e botões, sem ecrã tátil */
function radio() {
  const el = document.createElement('canvas')
  el.width = 256
  el.height = 96
  const c = el.getContext('2d')!
  c.fillStyle = '#121315'
  c.fillRect(0, 0, 256, 96)
  c.fillStyle = '#0c1a22'
  c.fillRect(70, 14, 116, 34)
  c.fillStyle = '#e9f3ff'
  c.font = 'bold 15px monospace'
  c.fillText('BT  Soneca', 78, 31)
  c.font = '12px monospace'
  c.fillText('FM 97.4  12:07', 78, 44)
  c.fillStyle = '#3a3c40'
  for (let i = 0; i < 6; i++) c.fillRect(70 + i * 20, 58, 16, 10)
  c.fillStyle = '#9aa0a6'
  c.font = '9px sans-serif'
  for (let i = 0; i < 6; i++) c.fillText(String(i + 1), 75 + i * 20, 66)
  c.fillStyle = '#3a3c40'
  for (const x of [36, 220]) {
    c.beginPath()
    c.arc(x, 48, 22, 0, 7)
    c.fill()
  }
  c.fillStyle = '#5aa0ff'
  c.font = 'bold 11px sans-serif'
  c.fillText('ᛒ', 196, 86)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Roda({ x, r, w, z, lado }: { x: number; r: number; w: number; z: number; lado: 1 | -1 }) {
  const { pneu, aro } = useMemo(() => {
    const ri = 0.19
    const pts = [
      [ri, -w / 2 + 0.012],
      [ri + 0.02, -w / 2],
      [r - 0.035, -w / 2],
      [r - 0.008, -w / 2 + 0.02],
      [r, -w / 2 + 0.04],
      [r, w / 2 - 0.04],
      [r - 0.008, w / 2 - 0.02],
      [r - 0.035, w / 2],
      [ri + 0.02, w / 2],
      [ri, w / 2 - 0.012],
    ].map(([a, b]) => new THREE.Vector2(a, b))
    const g = new THREE.LatheGeometry(pts, 40)
    g.rotateX(Math.PI / 2)
    const aro = new THREE.MeshStandardMaterial({ map: tampao(), roughness: 0.35, metalness: 0.6 })
    return { pneu: g, aro }
  }, [r, w])
  return (
    <group position={[x, r, z]}>
      <mesh geometry={pneu} material={mat('#141414', 0.92, { side: THREE.DoubleSide })} castShadow />
      {/* tampão por fora, ligeiramente abaulado, e fundo escuro por dentro */}
      <mesh position-z={lado * (w / 2 - 0.01)} rotation-y={lado > 0 ? 0 : Math.PI} material={aro}>
        <circleGeometry args={[0.2, 40]} />
      </mesh>
      <mesh position-z={-lado * (w / 2 - 0.02)} material={mat('#1c1c1e', 0.8, { side: THREE.DoubleSide })}>
        <circleGeometry args={[0.2, 24]} />
      </mesh>
    </group>
  )
}

/** estacionado na rua em frente à casa, encostado ao passeio, virado para oeste */
export const CarroSoneca = memo(function CarroSoneca({ p, r = 0 }: { p: V3; r?: number }) {
  return (
    <group position={p} rotation-y={r}>
      <group position-x={-L / 2}>
        <SmartFortwo />
        {RODAS.flatMap(([x, rr, w, z]) =>
          [1, -1].map((k) => <Roda key={`${x}${k}`} x={x} r={rr} w={w} z={k * z} lado={k as 1 | -1} />),
        )}
      </group>
    </group>
  )
})

export const L_CARRO = L
export const W_CARRO = W
