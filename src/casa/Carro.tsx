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

/** perfil da carroçaria até à linha das janelas, com as cavas das rodas (medido de uma foto de lado à escala) */
function perfilCorpo() {
  const s = new THREE.Shape()
  s.moveTo(0.05, 0.25)
  s.lineTo(0.015, 0.32)
  s.lineTo(0.0, 0.45)
  // frente alta e romba até ao capô curto, que sobe até à base do para-brisas
  s.quadraticCurveTo(-0.005, 0.72, 0.05, 0.84)
  s.quadraticCurveTo(0.1, 0.975, 0.22, 1.025)
  s.quadraticCurveTo(0.4, 1.085, 0.62, 1.12)
  s.lineTo(0.68, 1.115)
  // pé do pilar da frente a descer até à linha de cintura, que vai direita até trás
  s.lineTo(0.9, 1.005)
  s.lineTo(2.45, 1.02)
  s.quadraticCurveTo(2.565, 1.02, 2.585, 0.96)
  s.lineTo(2.63, 0.72)
  s.quadraticCurveTo(2.7, 0.56, 2.692, 0.42)
  s.quadraticCurveTo(2.69, 0.34, 2.668, 0.318)
  s.absarc(RODAS[1][0], 0.3, 0.355, 0.05, Math.PI, false)
  s.lineTo(1.93, 0.22)
  s.lineTo(0.81, 0.22)
  s.absarc(RODAS[0][0], 0.3, 0.355, 0, Math.PI, false)
  s.lineTo(0.05, 0.25)
  return s
}

/** perfil dos vidros (para-brisas muito deitado, janelas e vidro de trás quase a direito) */
const VIDROS: [number, number][] = [
  [0.7, 1.08],
  [0.615, 1.125],
  [1.2, 1.49],
  [1.3, 1.532],
  [1.45, 1.54],
  [2.2, 1.53],
  [2.35, 1.51],
  [2.43, 1.44],
  [2.535, 1.03],
  [2.5, 0.99],
  [0.92, 0.99],
]
function perfilVidros() {
  const s = new THREE.Shape()
  s.moveTo(0.7, 1.08)
  s.lineTo(0.615, 1.125)
  s.lineTo(1.2, 1.49)
  s.quadraticCurveTo(1.28, 1.535, 1.45, 1.54)
  s.lineTo(2.2, 1.53)
  s.quadraticCurveTo(2.38, 1.525, 2.43, 1.44)
  s.lineTo(2.535, 1.03)
  s.lineTo(2.5, 0.99)
  s.lineTo(0.92, 0.99)
  s.lineTo(0.7, 1.08)
  return s
}
/** as duas janelas de lado (a da porta e a pequena de trás); o resto do vidro de lado é a célula preta */
const JANELA: [number, number][] = [
  [0.94, 1.02],
  [1.8, 1.02],
  [1.8, 1.36],
  [1.77, 1.392],
  [1.27, 1.4],
  [1.235, 1.385],
]
const JANELA_TRAS: [number, number][] = [
  [1.86, 1.03],
  [2.16, 1.03],
  [2.16, 1.22],
  [2.12, 1.33],
  [2.03, 1.385],
  [1.86, 1.39],
]

/** tejadilho preto por cima dos vidros, a acabar num lábio sobre o vidro de trás */
function perfilTejadilho() {
  const s = new THREE.Shape()
  s.moveTo(1.19, 1.475)
  s.quadraticCurveTo(1.28, 1.56, 1.47, 1.56)
  s.lineTo(2.2, 1.55)
  s.quadraticCurveTo(2.44, 1.545, 2.5, 1.43)
  s.lineTo(2.45, 1.415)
  s.quadraticCurveTo(2.38, 1.51, 2.2, 1.515)
  s.lineTo(1.47, 1.52)
  s.quadraticCurveTo(1.32, 1.52, 1.25, 1.455)
  s.lineTo(1.19, 1.475)
  return s
}

/** célula preta atrás da porta: desce da cintura à volta da roda de trás até à soleira; o canto do para-choques fica branco */
function recorteTras(): [number, number][] {
  const pts: [number, number][] = [
    [2.17, 0.995],
    [2.56, 0.995],
    [2.6, 0.93],
    [2.59, 0.78],
    [2.6, 0.6],
  ]
  for (let a = 40; a <= 178; a += 7) {
    const r = (a * Math.PI) / 180
    pts.push([RODAS[1][0] + 0.385 * Math.cos(r), 0.3 + 0.385 * Math.sin(r)])
  }
  pts.push([1.85, 0.31], [1.93, 0.45], [2.02, 0.6], [2.1, 0.76], [2.15, 0.9])
  return pts
}

/** carroçaria: espessura do chanfro e largura dos vidros */
const BT = 0.1
const BS = 0.05
const DC = W - 2 * BT
const GV = 1.5
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** largura relativa da carroçaria à altura y: barriga a meio, a fechar para cima e um pouco para baixo */
const fy = (y: number) => (y > 0.62 ? 1 - 0.15 * ((Math.min(y, 1.12) - 0.62) / 0.5) ** 2 : 1 - 0.03 * ((0.62 - y) / 0.42) ** 2)
/** os vidros e o tejadilho fecham para dentro a subir */
const gy = (y: number) => 1 - (0.2 * Math.max(0, y - 0.95)) / 0.6

/** a frente e a traseira arredondadas vistas de cima (sem mexer nas cavas das rodas) e os lados com barriga */
function deformar(x: number, y: number, z: number): V3 {
  const a = Math.min(1, Math.abs(z) / (W / 2))
  const k = ss(0.55, 0.75, y)
  const amp = 0.08 + 0.1 * k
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
const FRENTE = PERFIL.slice(0, PERFIL.findIndex((p) => p.x >= 0.6) + 1).sort((a, b) => a.y - b.y)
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
function decal(lado: 'f' | 't', fn: (s: number, v: number) => [number, number], off: number, ns = 28, nv = 10, plano = false) {
  const pos: number[] = []
  const uv: number[] = []
  const uy: [number, number][] = []
  const idx: number[] = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= ns; i++) {
      const [u, y] = fn(i / ns, j / nv)
      pos.push(...assentar(u, y, lado, off))
      uv.push(i / ns, j / nv)
      uy.push([u, y])
    }
  if (plano) {
    // texturas em quadrícula (favo): uv tirado de (u, y) e não do contorno polar
    const us = uy.map((q) => q[0])
    const ys = uy.map((q) => q[1])
    const [u0, u1, y0, y1] = [Math.min(...us), Math.max(...us), Math.min(...ys), Math.max(...ys)]
    uy.forEach(([u, y], k) => {
      uv[2 * k] = (u - u0) / (u1 - u0)
      uv[2 * k + 1] = (y - y0) / (y1 - y0)
    })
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
/** grelha em sorriso: em cima quase direita, em baixo redonda */
const sorriso = (yc: number, ru: number, ry: number) => (s: number, v: number): [number, number] => {
  const t = s * Math.PI * 2
  const c = Math.cos(t)
  const n = Math.sin(t)
  const e = n > 0 ? 7 : 2.4
  return [ru * v * Math.sign(c) * Math.abs(c) ** (2 / e), yc + ry * v * Math.sign(n) * Math.abs(n) ** (2 / e)]
}
const ret = (u0: number, u1: number, y0: number, y1: number) => (s: number, v: number): [number, number] => [u0 + (u1 - u0) * s, y0 + (y1 - y0) * v]
/** farol em gota: redondo do lado de dentro, a afinar e a subir para fora, à volta do canto */
const gota = (m: number) => (s: number, v: number): [number, number] => {
  const t = s * Math.PI * 2
  const c = Math.cos(t)
  const n = Math.sin(t)
  const fora = Math.max(0, c)
  return [0.62 + (0.2 + m) * v * c, 0.8 + v * ((0.125 + m) * n * (1 - 0.25 * fora) + 0.03 * fora * fora)]
}
/** a tira de luz de dia ao longo da borda de baixo do farol */
const drl = (s: number, v: number): [number, number] => {
  const t = Math.PI * (1.12 + 0.76 * s)
  const c = Math.cos(t)
  const fora = Math.max(0, c)
  const n = Math.sin(t)
  return [0.62 + 0.175 * c, 0.8 + 0.106 * n * (1 - 0.25 * fora) + 0.027 * fora * fora + 0.014 * v]
}

/** recorte plano colado ao lado da carroçaria (ou aos vidros), subdividido para seguir a curva */
function colado(pts: [number, number][], lado: 1 | -1, sup: 'corpo' | 'vidro', off = 0.003, furos: [number, number][][] = []) {
  const s = new THREE.Shape()
  s.moveTo(...pts[0])
  for (const p of pts.slice(1)) s.lineTo(...p)
  for (const f of furos) {
    const h = new THREE.Path()
    h.moveTo(...f[0])
    for (const p of f.slice(1)) h.lineTo(...p)
    s.holes.push(h)
  }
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
const texFavo: Record<string, THREE.Texture> = {}
function favo(claro = false) {
  const chave = claro ? 'claro' : 'escuro'
  if (!texFavo[chave])
    texFavo[chave] = textura(64, (c, n) => {
      c.fillStyle = claro ? '#111214' : '#060607'
      c.fillRect(0, 0, n, n)
      c.strokeStyle = claro ? '#a7acb2' : '#575b61'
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
  return texFavo[chave]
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

/** as letras da marca na tampa de trás */
function letras() {
  const el = document.createElement('canvas')
  el.width = 256
  el.height = 64
  const c = el.getContext('2d')!
  c.clearRect(0, 0, 256, 64)
  c.fillStyle = '#d9dde2'
  c.font = '600 46px Arial, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('smart', 128, 34)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function SmartFortwo() {
  const g = useMemo(() => {
    const dupla = THREE.DoubleSide
    const favoM = (rx: number, ry: number, claro = false) => {
      const t = favo(claro).clone()
      t.needsUpdate = true
      t.repeat.set(rx, ry)
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: dupla })
    }
    const lados = ([1, -1] as const).map((k) => ({
      k,
      recorte: colado(recorteTras(), k, 'corpo', 0.008),
      // a célula preta à volta das janelas: pilar da frente, moldura de cima, pilar do meio e o de trás
      moldura: colado(VIDROS, k, 'vidro', 0.004, [JANELA, JANELA_TRAS]),
      juntaFrente: colado([[0.868, 0.32], [0.876, 0.32], [0.876, 0.995], [0.868, 0.995]], k, 'corpo', 0.004),
      juntaBaixo: colado([[0.87, 0.315], [1.84, 0.315], [1.84, 0.322], [0.87, 0.322]], k, 'corpo', 0.004),
      pisca: colado([[0.7, 0.64], [0.77, 0.645], [0.77, 0.66], [0.7, 0.655]], k, 'corpo', 0.004),
      ar: colado(Array.from({ length: 20 }, (_, i) => [2.37 + 0.04 * Math.cos((i / 20) * Math.PI * 2), 0.85 + 0.06 * Math.sin((i / 20) * Math.PI * 2)] as [number, number]), k, 'corpo', 0.012),
      pilarA: vara([0.625, 1.12, k * 0.69], [1.2, 1.488, k * 0.6], 0.06),
    }))
    const m = (k: number, fn: (s: number, v: number) => [number, number]) => (s: number, v: number): [number, number] => {
      const [u, y] = fn(s, v)
      return [k * u, y]
    }
    return {
      corpo: corpo(),
      vidros: extrusao(perfilVidros(), GV, 0.08, 0.06, (x, y, z) => [x, y, z * gy(y)], 4),
      tejadilho: extrusao(perfilTejadilho(), 1.6, 0.05, 0.02, (x, y, z) => [x, y, z * gy(y)], 4),
      lados,
      pares: ([1, -1] as const).map((k) => ({
        // frente: farol em gota (vedante, refletor, projetor, tira de luz de dia, vidro), pisca por baixo, nevoeiro
        vedante: decal('f', m(k, gota(0.014)), 0.004, 36, 6),
        refletor: decal('f', m(k, gota(0)), 0.007, 36, 6),
        projetor: decal('f', m(k, elipse(0.53, 0.815, 0.055, 0.055)), 0.009, 24, 3),
        lente: decal('f', m(k, elipse(0.53, 0.815, 0.036, 0.036)), 0.01, 24, 3),
        drl: decal('f', m(k, drl), 0.0095, 24, 1),
        vidro: decal('f', m(k, gota(0.004)), 0.014, 36, 6),
        pisca: decal('f', m(k, elipse(0.64, 0.61, 0.045, 0.017)), 0.006, 20, 2),
        nevoeiro: decal('f', m(k, elipse(0.43, 0.365, 0.034, 0.034)), 0.008, 20, 2),
        nevoeiroLuz: decal('f', m(k, elipse(0.43, 0.365, 0.022, 0.022)), 0.009, 20, 2),
        // trás: canto preto da célula com o farolim vertical e o círculo claro ao meio
        campoPreto: decal('t', m(k, elipse(0.8, 0.87, 0.28, 0.175, 5)), 0.009, 72, 12),
        farolim: decal('t', m(k, elipse(0.68, 0.86, 0.12, 0.125, 4)), 0.013, 40, 6),
        farolimDentro: decal('t', m(k, elipse(0.66, 0.84, 0.05, 0.05)), 0.015, 28, 3),
        farolimVidro: decal('t', m(k, elipse(0.68, 0.86, 0.125, 0.13, 4)), 0.019, 40, 6),
        refletorTras: decal('t', m(k, ret(0.46, 0.56, 0.385, 0.4)), 0.007, 4, 1),
      })),
      molduraGrelha: decal('f', sorriso(0.69, 0.385, 0.12), 0.005, 64, 6),
      grelha: decal('f', sorriso(0.69, 0.355, 0.095), 0.007, 64, 6, true),
      emblema: decal('f', ret(-0.055, 0.055, 0.635, 0.745), 0.011, 6, 6),
      placaFrente: decal('f', ret(-0.26, 0.26, 0.46, 0.57), 0.008, 20, 2),
      entrada: decal('f', elipse(0, 0.365, 0.5, 0.075, 5), 0.005, 48, 6, true),
      labio: decal('f', ret(-0.62, 0.62, 0.255, 0.29), 0.004, 36, 1),
      placaTras: decal('t', ret(0.26, -0.26, 0.64, 0.75), 0.008, 20, 2),
      letras: decal('t', ret(0.09, -0.09, 0.855, 0.9), 0.008, 8, 1),
      juntaTampa: decal('t', ret(-0.45, 0.45, 0.585, 0.597), 0.006, 24, 1),
      difusor: decal('t', ret(-0.62, 0.62, 0.32, 0.42), 0.004, 36, 2),
      capota: vara([0.64, 1.112, -0.72], [0.64, 1.112, 0.72], 0.03),
      mGrelha: favoM(20, 5, true),
      mEntrada: favoM(22, 4),
      placa: new THREE.MeshStandardMaterial({ map: matricula(), roughness: 0.5, side: dupla }),
      mEmblema: new THREE.MeshStandardMaterial({ map: emblema(), roughness: 0.25, metalness: 0.5, transparent: true, alphaTest: 0.4, side: dupla }),
      mLetras: new THREE.MeshStandardMaterial({ map: letras(), roughness: 0.3, metalness: 0.6, transparent: true, alphaTest: 0.4, side: dupla }),
      radio: new THREE.MeshStandardMaterial({ map: radio(), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    }
  }, [])
  const dupla = { side: THREE.DoubleSide }
  const branco = mat('#f1f0ea', 0.28, { clearcoat: 1, clearcoatRoughness: 0.08 })
  const preto = mat('#0d0e10', 0.25, { clearcoat: 1, clearcoatRoughness: 0.1, ...dupla })
  const plastico = mat('#18191b', 0.75, dupla)
  const vidro = mat('#1d252b', 0.03, { transparent: true, opacity: 0.72, clearcoat: 1, metalness: 0.4, depthWrite: false })
  const lenteM = mat('#ffffff', 0.02, { transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false, ...dupla })
  const tecido = mat('#4d5056', 0.95)
  const zs = (W / 2) * fy(0.96)
  return (
    <group>
      <mesh geometry={g.corpo} material={branco} castShadow receiveShadow />
      <mesh geometry={g.vidros} material={vidro} />
      <mesh geometry={g.tejadilho} material={preto} castShadow />
      <mesh geometry={g.capota} material={plastico} />
      {/* forro preto das cavas das rodas */}
      {RODAS.map(([x]) => (
        <mesh key={x} position={[x, 0.3, 0]} rotation-x={Math.PI / 2} material={mat('#111213', 0.9, dupla)}>
          <cylinderGeometry args={[0.35, 0.35, W - 0.2, 28, 1, true, Math.PI / 2 - 0.25, Math.PI + 0.5]} />
        </mesh>
      ))}
      {RODAS.map(([x]) => (
        <mesh key={`d${x}`} position={[x, 0.3, 0]} material={mat('#111213', 0.9, dupla)}>
          <circleGeometry args={[0.36, 28, -0.22, Math.PI + 0.44]} />
        </mesh>
      ))}
      {g.lados.map((l) => (
        <group key={l.k}>
          <mesh geometry={l.recorte} material={preto} />
          <mesh geometry={l.moldura} material={preto} />
          <mesh geometry={l.pilarA} material={preto} />
          <B p={[0.8, 0.2, l.k > 0 ? 0.765 : -0.822]} s={[1.13, 0.11, 0.057]} m={preto} />
          <mesh geometry={l.juntaFrente} material={plastico} />
          <mesh geometry={l.juntaBaixo} material={plastico} />
          <mesh geometry={l.pisca} material={mat('#efe9dc', 0.3, dupla)} />
          <mesh geometry={l.ar} material={mat('#2a2c30', 0.7, dupla)} />
          {/* espelho preto em gota no canto da janela e puxador da porta debaixo do vidro pequeno */}
          <group position={[0.98, 1.0, l.k * 0.76]}>
            <B p={[-0.02, -0.02, l.k > 0 ? 0 : -0.05]} s={[0.06, 0.04, 0.05]} m={preto} />
            <mesh position={[0.05, 0.06, l.k * 0.11]} rotation-y={l.k * 0.15} scale={[0.085, 0.065, 0.105]} material={preto}>
              <sphereGeometry args={[1, 18, 12]} />
            </mesh>
          </group>
          <B p={[1.95, 0.945, l.k > 0 ? zs - 0.004 : -zs - 0.018]} s={[0.15, 0.03, 0.022]} m={mat('#2a2c30', 0.4)} />
        </group>
      ))}
      {g.pares.map((f, i) => (
        <group key={i}>
          <mesh geometry={f.vedante} material={mat('#1d1f22', 0.5, dupla)} />
          <mesh geometry={f.refletor} material={mat('#c5cbd0', 0.22, { metalness: 0.35, ...dupla })} />
          <mesh geometry={f.projetor} material={mat('#3a3f44', 0.3, dupla)} />
          <mesh geometry={f.lente} material={mat('#e9eef2', 0.1, { emissive: '#3a3f44', ...dupla })} />
          <mesh geometry={f.drl} material={mat('#ffffff', 0.2, { emissive: '#dfe8f0', emissiveIntensity: 0.6, ...dupla })} />
          <mesh geometry={f.vidro} material={lenteM} />
          <mesh geometry={f.pisca} material={mat('#e8891c', 0.2, { emissive: '#3a1c00', ...dupla })} />
          <mesh geometry={f.nevoeiro} material={mat('#121315', 0.6, dupla)} />
          <mesh geometry={f.nevoeiroLuz} material={mat('#d5dade', 0.2, dupla)} />
          <mesh geometry={f.campoPreto} material={preto} />
          <mesh geometry={f.farolim} material={mat('#9e0e17', 0.15, { emissive: '#2a0003', ...dupla })} />
          <mesh geometry={f.farolimDentro} material={mat('#ece6e2', 0.2, dupla)} />
          <mesh geometry={f.farolimVidro} material={lenteM} />
          <mesh geometry={f.refletorTras} material={mat('#8a0c12', 0.3, dupla)} />
        </group>
      ))}
      <mesh geometry={g.molduraGrelha} material={mat('#c9ccd0', 0.3, { metalness: 0.4, ...dupla })} />
      <mesh geometry={g.grelha} material={g.mGrelha} />
      <mesh geometry={g.emblema} material={g.mEmblema} />
      <mesh geometry={g.placaFrente} material={g.placa} />
      <mesh geometry={g.entrada} material={g.mEntrada} />
      <mesh geometry={g.labio} material={plastico} />
      <mesh geometry={g.placaTras} material={g.placa} />
      <mesh geometry={g.letras} material={g.mLetras} />
      <mesh geometry={g.juntaTampa} material={plastico} />
      <mesh geometry={g.difusor} material={plastico} />
      {/* terceira luz de travão debaixo do lábio do tejadilho */}
      <B p={[2.452, 1.385, -0.13]} s={[0.02, 0.02, 0.26]} m={mat('#9e0e17', 0.2, { emissive: '#2a0003' })} />
      {/* escovas do para-brisas */}
      {[-0.3, 0.32].map((z) => (
        <mesh key={z} position={[0.68, 1.13, z]} rotation-y={0.12} material={plastico}>
          <boxGeometry args={[0.014, 0.014, 0.5]} />
        </mesh>
      ))}
      {/* por dentro: fundo escuro, tablier com o rádio Bluetooth de botões, quadrante, volante e os dois bancos */}
      <B p={[0.9, 1.026, -0.7]} s={[1.62, 0.012, 1.4]} m={mat('#1c1d20', 0.95)} />
      <B p={[0.68, 1.0, -0.66]} s={[0.5, 0.17, 1.32]} m={mat('#2b2d31', 0.9)} />
      <mesh position={[1.182, 1.09, 0]} rotation-y={Math.PI / 2} material={g.radio}>
        <planeGeometry args={[0.26, 0.098]} />
      </mesh>
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[1.182, 1.1, z]} rotation-z={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 16]} />
        </mesh>
      ))}
      <mesh position={[1.14, 1.23, -0.33]} rotation-z={Math.PI / 2 + 0.4} material={plastico}>
        <cylinderGeometry args={[0.085, 0.09, 0.08, 20]} />
      </mesh>
      <mesh position={[1.18, 1.245, -0.33]} rotation={[0, Math.PI / 2, 0]} material={mat('#d9dde2', 0.4, { emissive: '#203040', emissiveIntensity: 0.3 })}>
        <circleGeometry args={[0.07, 24]} />
      </mesh>
      <group position={[1.36, 1.19, -0.33]} rotation-z={0.5}>
        <mesh rotation-y={Math.PI / 2} material={plastico}>
          <torusGeometry args={[0.18, 0.018, 10, 32]} />
        </mesh>
        <B p={[-0.02, -0.035, -0.06]} s={[0.04, 0.07, 0.12]} m={plastico} />
        <mesh rotation-x={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.012, 0.012, 0.34, 6]} />
        </mesh>
      </group>
      {[-0.33, 0.33].map((z) => (
        <group key={z} position={[1.9, 0.98, z]} rotation-z={-0.16}>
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
