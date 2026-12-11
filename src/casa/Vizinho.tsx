// Por fora, como nas fotos da fachada: o andar de cima (do vizinho) por cima da casa, com a faixa branca das duas
// janelas de estore, o corpo mais baixo ao lado com telhado de telha, a varanda por cima da marquise e as escadas
// de dois lanços que sobem por fora; o muro da rua com a grade branca, caixas do correio, tubos de queda e contadores.
import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { B, mat, rnd, textura, type V3 } from './pecas'
import { Begonia, Espada, Filodendro, Jiboia, Lirio, Miuda } from './Plantas'
import { ANDAR, ESC, ESPELHO, FACE, PASSEIO, PISADA } from './rua'
import { METROS, repetida, type texturas } from './texturas'

type Tx = ReturnType<typeof texturas>
const SEM_TETO = new URLSearchParams(location.search).has('semteto')

/** beiral do corpo principal e do corpo do lado */
const BEIRAL = 5.6
const BEIRAL_LADO = 5.15
/** face da frente do corpo do lado (com a porta do vizinho) */
const ZL = 6.51

/** caixa com o reboco da fachada em todas as faces, com a repetição certa */
function Bloco({ p, s, tx }: { p: V3; s: V3; tx: Tx }) {
  const m = useMemo(() => {
    const f = (w: number, h: number) => new THREE.MeshStandardMaterial({ map: repetida(tx.fachada, w, h, METROS.fachada), roughness: 0.95 })
    const [x, y, z] = s
    return [f(z, y), f(z, y), f(x, z), f(x, z), f(x, y), f(x, y)]
  }, [s, tx])
  return (
    <mesh position={[p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]} material={m} castShadow receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  )
}

/** barra entre dois pontos (para juntar numa geometria só) */
function barra(a: V3, b: V3, e: number) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const d = vb.clone().sub(va)
  const g = new THREE.BoxGeometry(e, d.length(), e)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  return g
}

/** grade de ferro branca como a da rua: varões ao alto, corrimão por cima e, a cada três varões, um trapézio
 *  (estreito em cima) enfiado no varão; a base vai de `a` a `b` e pode ser inclinada (nas escadas) */
function gradeGeo(a: V3, b: V3, h: number, motivo: 'baixo' | 'cima', passo = 0.14) {
  const gs: THREE.BufferGeometry[] = []
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.max(1, Math.round(L / passo))
  const ux = (b[0] - a[0]) / L
  const uz = (b[2] - a[2]) / L
  const em = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  for (let i = 0; i <= n; i++) {
    const p = em(i / n)
    gs.push(barra(p, [p[0], p[1] + h, p[2]], i === 0 || i === n ? 0.035 : 0.016))
    if (i % 3 === 1 && i < n) {
      const [y0, y1] = motivo === 'baixo' ? [p[1] + 0.12, p[1] + 0.36] : [p[1] + h - 0.34, p[1] + h - 0.1]
      const at = (d: number, y: number): V3 => [p[0] + ux * d, y, p[2] + uz * d]
      gs.push(barra(at(-0.035, y1), at(0.035, y1), 0.014))
      gs.push(barra(at(-0.06, y0), at(0.06, y0), 0.014))
      gs.push(barra(at(-0.035, y1), at(-0.06, y0), 0.014))
      gs.push(barra(at(0.035, y1), at(0.06, y0), 0.014))
    }
  }
  gs.push(barra([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.04))
  return mergeGeometries(gs)
}

function Grade({ a, b, h, motivo = 'baixo', passo }: { a: V3; b: V3; h: number; motivo?: 'baixo' | 'cima'; passo?: number }) {
  const geo = useMemo(() => gradeGeo(a, b, h, motivo, passo), [a, b, h, motivo, passo])
  return <mesh geometry={geo} material={mat('#f4f4f1', 0.45)} castShadow />
}

/** telha lusa: fiadas de telhas arredondadas, cor de barro a variar, sujidade e musgo (1 m de altura × 0,88 m) */
function telhaTextura() {
  const t = textura(512, (c, n) => {
    const cols = 4
    const rows = 3
    const w = n / cols
    const h = n / rows
    c.fillStyle = '#5a3426'
    c.fillRect(0, 0, n, n)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = i * w
        const y = j * h
        const l = rnd(24, 34)
        const g = c.createLinearGradient(x, 0, x + w, 0)
        g.addColorStop(0, `hsl(${rnd(10, 18)}, 45%, ${l - 14}%)`)
        g.addColorStop(0.45, `hsl(${rnd(12, 20)}, 38%, ${l + 6}%)`)
        g.addColorStop(1, `hsl(${rnd(10, 16)}, 45%, ${l - 16}%)`)
        c.fillStyle = g
        c.fillRect(x + 1, y, w - 2, h)
        // sombra da fiada de cima por cima desta
        const s = c.createLinearGradient(0, y, 0, y + h * 0.25)
        s.addColorStop(0, 'rgba(20,10,5,0.55)')
        s.addColorStop(1, 'rgba(20,10,5,0)')
        c.fillStyle = s
        c.fillRect(x, y, w, h * 0.25)
      }
    // sujidade escura e musgo
    for (let k = 0; k < 420; k++) {
      c.fillStyle = Math.random() < 0.6 ? `rgba(30,25,20,${rnd(0.05, 0.18)})` : `rgba(${rnd(70, 100)},${rnd(85, 110)},${rnd(40, 60)},${rnd(0.15, 0.4)})`
      c.beginPath()
      c.ellipse(rnd(0, n), rnd(0, n), rnd(3, 22), rnd(2, 10), 0, 0, 7)
      c.fill()
    }
  })
  t.repeat.set(1 / 0.88, 1)
  return t
}

/** telhado de quatro águas sobre o retângulo do beiral, com UV em metros ao longo de cada água */
function telhadoGeo(x0: number, x1: number, z0: number, z1: number, h: number, t: number) {
  const pos: number[] = []
  const uv: number[] = []
  const k = Math.sqrt(1 + t * t)
  const w = x1 - x0
  const d = z1 - z0
  const xm = (x0 + x1) / 2
  const zm = (z0 + z1) / 2
  const r = Math.min(w, d) / 2
  const H = h + r * t
  // cumeeira
  const [ra, rb]: [V3, V3] = w >= d ? [[x0 + r, H, zm], [x1 - r, H, zm]] : [[xm, H, z0 + r], [xm, H, z1 - r]]
  const face = (pts: V3[], lado: 'x0' | 'x1' | 'z0' | 'z1') => {
    const uvDe = ([x, , z]: V3) =>
      lado === 'z0' ? [x, (z - z0) * k] : lado === 'z1' ? [-x, (z1 - z) * k] : lado === 'x0' ? [-z, (x - x0) * k] : [z, (x1 - x) * k]
    // virar para fora (normal para cima)
    const [a, b, c] = pts
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
    if (n.y < 0) pts = [...pts].reverse()
    for (let i = 1; i + 1 < pts.length; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(...p)
        uv.push(...uvDe(p))
      }
  }
  const A: V3 = [x0, h, z0]
  const Bq: V3 = [x1, h, z0]
  const C: V3 = [x1, h, z1]
  const D: V3 = [x0, h, z1]
  if (w >= d) {
    face([A, Bq, rb, ra], 'z0')
    face([C, D, ra, rb], 'z1')
    face([D, A, ra], 'x0')
    face([Bq, C, rb], 'x1')
  } else {
    face([D, A, ra, rb], 'x0')
    face([Bq, C, rb, ra], 'x1')
    face([A, Bq, ra], 'z0')
    face([C, D, rb], 'z1')
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** telhado com beiral: águas de telha, forro claro por baixo e testeira cinzenta à volta */
function Telhado({ x0, x1, z0, z1, h, t, semTesta }: { x0: number; x1: number; z0: number; z1: number; h: number; t: number; semTesta?: 'x1' }) {
  const { geo, telha } = useMemo(() => ({ geo: telhadoGeo(x0, x1, z0, z1, h, t), telha: new THREE.MeshStandardMaterial({ map: telhaTextura(), roughness: 0.85 }) }), [x0, x1, z0, z1, h, t])
  const testa = mat('#878e96', 0.9)
  const forro = mat('#d9dbdc', 0.95)
  const [e, a] = [0.04, 0.2]
  return (
    <group>
      <mesh geometry={geo} material={telha} castShadow receiveShadow />
      <B p={[x0, h - 0.04, z0]} s={[x1 - x0, 0.02, z1 - z0]} m={forro} />
      <B p={[x0, h - a + 0.05, z1 - e]} s={[x1 - x0, a, e]} m={testa} />
      <B p={[x0, h - a + 0.05, z0]} s={[x1 - x0, a, e]} m={testa} />
      <B p={[x0, h - a + 0.05, z0]} s={[e, a, z1 - z0]} m={testa} />
      {semTesta !== 'x1' && <B p={[x1 - e, h - a + 0.05, z0]} s={[e, a, z1 - z0]} m={testa} />}
    </group>
  )
}

/** estore de réguas creme */
let texEstore: THREE.Texture | null = null
function estore() {
  if (!texEstore)
    texEstore = textura(128, (c, n) => {
      c.fillStyle = '#e9e1c9'
      c.fillRect(0, 0, n, n)
      for (let y = 0; y < n; y += 8) {
        c.fillStyle = 'rgba(90,80,60,0.45)'
        c.fillRect(0, y, n, 1.5)
        c.fillStyle = 'rgba(255,255,250,0.5)'
        c.fillRect(0, y + 2, n, 1)
      }
    })
  return texEstore
}

/** janela de estore na fachada (eixo local: u ao longo da parede, +z para fora): aro branco saliente, vidro escuro,
 *  estore corrido até `fecha` (0 aberto, 1 fechado) e peitoril de pedra */
function JanelaEstore({ p, r = 0, larg, alt, fecha }: { p: V3; r?: number; larg: number; alt: number; fecha: number }) {
  const m = useMemo(() => {
    const t = estore().clone()
    t.needsUpdate = true
    t.repeat.set(larg / 0.5, (alt * fecha) / 0.5)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })
  }, [larg, alt, fecha])
  const branco = mat('#f3f3f0', 0.6)
  const vidro = mat('#20262c', 0.1, { clearcoat: 1 })
  const a = 0.06
  const hE = alt * fecha
  return (
    <group position={p} rotation-y={r}>
      <B p={[-larg / 2, 0, 0.004]} s={[larg, alt, 0.01]} m={vidro} />
      <B p={[-a / 4, 0, 0.004]} s={[a / 2, alt - hE, 0.03]} m={branco} />
      <B p={[-larg / 2, alt - hE, 0.012]} s={[larg, hE, 0.012]} m={m} />
      <B p={[-larg / 2 - a, alt, 0]} s={[larg + 2 * a, a, 0.05]} m={branco} />
      <B p={[-larg / 2 - a, 0, 0]} s={[a, alt, 0.05]} m={branco} />
      <B p={[larg / 2, 0, 0]} s={[a, alt, 0.05]} m={branco} />
      <B p={[-larg / 2 - 0.08, -0.05, 0]} s={[larg + 0.16, 0.05, 0.08]} m={mat('#e4e2dc', 0.7)} />
    </group>
  )
}

/** portadas de rede em losango (as da janela do quarto da mãe) */
function rede() {
  const el = document.createElement('canvas')
  el.width = el.height = 128
  const c = el.getContext('2d')!
  c.strokeStyle = '#f4f4f1'
  c.lineWidth = 9
  for (let k = -128; k <= 256; k += 32) {
    c.beginPath()
    c.moveTo(k, 0)
    c.lineTo(k + 128, 128)
    c.moveTo(k + 128, 0)
    c.lineTo(k, 128)
    c.stroke()
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function Portadas({ x0, x1, y0, y1, z }: { x0: number; x1: number; y0: number; y1: number; z: number }) {
  const m = useMemo(() => {
    const t = rede()
    t.repeat.set((x1 - x0) / 2 / 0.12, (y1 - y0) / 0.12)
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 })
  }, [x0, x1, y0, y1])
  const branco = mat('#f3f3f0', 0.6)
  const w = (x1 - x0) / 2
  return (
    <group>
      {[x0, x0 + w].map((x) => (
        <group key={x}>
          <mesh position={[x + w / 2, (y0 + y1) / 2, z + 0.02]} material={m}>
            <planeGeometry args={[w - 0.08, y1 - y0 - 0.08]} />
          </mesh>
          <B p={[x, y0, z]} s={[0.04, y1 - y0, 0.04]} m={branco} />
          <B p={[x + w - 0.04, y0, z]} s={[0.04, y1 - y0, 0.04]} m={branco} />
          <B p={[x, y0, z]} s={[w, 0.04, 0.04]} m={branco} />
          <B p={[x, y1 - 0.04, z]} s={[w, 0.04, 0.04]} m={branco} />
        </group>
      ))}
    </group>
  )
}

/** tubo de queda: desce do beiral junto à parede e acaba numa curva para a rua */
function TuboQueda({ x, z, topo, fundo, beiral }: { x: number; z: number; topo: number; fundo: number; beiral: number }) {
  const m = mat('#8c939b', 0.5)
  const g = useMemo(() => {
    const t = (a: V3, b: V3) => {
      const va = new THREE.Vector3(...a)
      const vb = new THREE.Vector3(...b)
      const d = vb.clone().sub(va)
      const c = new THREE.CylinderGeometry(0.04, 0.04, d.length(), 12)
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
      c.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      return c
    }
    return mergeGeometries([t([x, fundo + 0.12, z], [x, topo, z]), t([x, topo, z], [x, topo + 0.22, beiral]), t([x, fundo + 0.14, z], [x, fundo, z + 0.12])])
  }, [x, z, topo, fundo, beiral])
  return <mesh geometry={g} material={m} castShadow />
}

/** caixa do correio de chapa cinzenta com ranhura e etiqueta */
function Correio({ p, r = 0 }: { p: V3; r?: number }) {
  return (
    <group position={p} rotation-y={r}>
      <B p={[-0.15, 0, 0]} s={[0.3, 0.34, 0.03]} m={mat('#a3a8ad', 0.45, { metalness: 0.4 })} />
      <B p={[-0.1, 0.25, 0.03]} s={[0.2, 0.02, 0.004]} m={mat('#2a2c2e', 0.5)} />
      <B p={[-0.06, 0.15, 0.03]} s={[0.12, 0.05, 0.004]} m={mat('#c9a24a', 0.35, { metalness: 0.7 })} />
    </group>
  )
}

/** porta do vizinho (madeira castanha com vidro e grade), alpendre e candeeiro pendurado */
function PortaVizinho({ x0 }: { x0: number }) {
  const madeira = mat('#5b3523', 0.5, { clearcoat: 0.3 })
  const branco = mat('#f1f1ee', 0.7)
  const [w, h] = [0.86, 2.05]
  return (
    <group>
      <B p={[x0, ANDAR, ZL]} s={[w, h, 0.03]} m={madeira} />
      <B p={[x0 + 0.12, ANDAR + 1.0, ZL + 0.03]} s={[w - 0.24, 0.85, 0.006]} m={mat('#1c2228', 0.1, { clearcoat: 1 })} />
      {[0.25, 0.43, 0.61].map((u) => (
        <B key={u} p={[x0 + u, ANDAR + 1.0, ZL + 0.037]} s={[0.014, 0.85, 0.01]} m={branco} />
      ))}
      {[1.28, 1.56].map((v) => (
        <B key={v} p={[x0 + 0.12, ANDAR + v, ZL + 0.037]} s={[w - 0.24, 0.014, 0.01]} m={branco} />
      ))}
      <B p={[x0 + 0.12, ANDAR + 0.15, ZL + 0.03]} s={[w - 0.24, 0.7, 0.012]} m={madeira} />
      <B p={[x0 + 0.72, ANDAR + 1.0, ZL + 0.03]} s={[0.025, 0.12, 0.05]} m={mat('#c9a24a', 0.3, { metalness: 0.8 })} />
      <B p={[x0 - 0.1, ANDAR, ZL]} s={[0.1, h + 0.1, 0.04]} m={branco} />
      <B p={[x0 + w, ANDAR, ZL]} s={[0.1, h + 0.1, 0.04]} m={branco} />
      <B p={[x0 - 0.1, ANDAR + h, ZL]} s={[w + 0.2, 0.1, 0.04]} m={branco} />
      {/* alpendre de betão e candeeiro de lanterna */}
      <B p={[x0 - 0.35, ANDAR + 2.17, ZL]} s={[1.79 - x0 + 0.35, 0.1, 0.48]} m={branco} />
      <B p={[x0 + w / 2 - 0.004, ANDAR + 1.95, ZL + 0.38]} s={[0.008, 0.22, 0.008]} m={mat('#222', 0.5)} />
      <B p={[x0 + w / 2 - 0.06, ANDAR + 1.78, ZL + 0.32]} s={[0.12, 0.17, 0.12]} m={mat('#e8dcb5', 0.3, { transmission: 0.3, emissive: '#5a4a20' })} />
    </group>
  )
}

export const Vizinho = memo(function Vizinho({ tx }: { tx: Tx }) {
  const branco = mat('#f1f1ee', 0.75)
  const pedra = mat('#d8d1c1', 0.8)
  const espelho = mat('#c9c2b2', 0.85)
  const cinza = mat('#80878f', 0.95)
  // degraus: o lanço 1 (maciço) sobe da frente para trás; o lanço 2 (laje com o vão por baixo) volta para a frente
  const degraus1 = Array.from({ length: 7 }, (_, i) => ESC.pe - PISADA * (i + 1))
  const degraus2 = Array.from({ length: 7 }, (_, j) => ESC.patamar[1] + PISADA * j)
  const [l1a, l1b] = ESC.l1
  const [l2a, l2b] = ESC.l2
  const inclinacao = Math.atan2(7 * ESPELHO, 7 * PISADA)
  const alto = !SEM_TETO
  return (
    <group>
      {/* corpo do lado, rés-do-chão fechado (atrás das escadas) */}
      <Bloco p={[-2.41, -0.01, 0.59]} s={[2.3, ANDAR + 0.01, ZL - 0.59]} tx={tx} />
      {/* muro da rua à frente das escadas, com rodapé, e o pilar do fim */}
      <Bloco p={[-2.55, PASSEIO, 9.79]} s={[2.44, 1.2 - PASSEIO, 0.22]} tx={tx} />
      <B p={[-2.55, PASSEIO, FACE]} s={[2.44, 0.2 - PASSEIO, 0.025]} m={mat('#6c737b', 0.92)} />
      <B p={[-2.7, PASSEIO, 9.77]} s={[0.26, 2.15 - PASSEIO, 0.26]} m={cinza} />
      <B p={[-2.73, 2.15, 9.74]} s={[0.32, 0.06, 0.32]} m={branco} />
      {/* grade branca por cima do muro da rua e do muro da marquise */}
      <Grade a={[-2.55, 1.2, 9.9]} b={[1.8, 1.2, 9.9]} h={0.85} />
      {/* caixas do correio: duas à frente das escadas, duas na marquise */}
      <Correio p={[-1.55, 0.05, FACE]} />
      <Correio p={[-1.55, 0.45, FACE]} />
      <Correio p={[0.95, 0.5, FACE]} />
      <Correio p={[1.28, 0.5, FACE]} />
      {/* pilar branco no canto da marquise, debaixo da varanda */}
      <B p={[-0.12, 1.2, 9.75]} s={[0.25, 1.4, 0.285]} m={mat('#e6e6e2', 0.85)} />

      {/* lanço 1: degraus maciços de pedra clara */}
      {degraus1.map((z, i) => (
        <group key={z}>
          <B p={[l1a, 0, z]} s={[l1b - l1a, ESPELHO * (i + 1), PISADA]} m={pedra} />
          <B p={[l1a, ESPELHO * i, z + PISADA - 0.004]} s={[l1b - l1a, ESPELHO, 0.01]} m={espelho} />
        </group>
      ))}
      {/* patamar de trás, contra o corpo do lado */}
      <B p={[l1a, 0, ESC.patamar[0]]} s={[l2b - l1a, 8 * ESPELHO, ESC.patamar[1] - ESC.patamar[0]]} m={pedra} />
      {/* lanço 2: degraus sobre uma laje inclinada, com o vão por baixo (vê-se da marquise) */}
      {degraus2.map((z, j) => (
        <group key={z}>
          <B p={[l2a, 8 * ESPELHO + ESPELHO * j, z]} s={[l2b - l2a, ESPELHO, PISADA]} m={pedra} />
          <B p={[l2a, 8 * ESPELHO + ESPELHO * j, z - 0.004]} s={[l2b - l2a, ESPELHO, 0.01]} m={espelho} />
        </group>
      ))}
      <mesh
        position={[(l2a + l2b) / 2, 8 * ESPELHO + 3.5 * ESPELHO - 0.12, ESC.patamar[1] + 3.5 * PISADA]}
        rotation-x={-inclinacao}
        material={cinza}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[l2b - l2a, 0.16, Math.hypot(7 * PISADA, 7 * ESPELHO) + 0.1]} />
      </mesh>
      {/* topo do lanço 2, ao nível da varanda */}
      <B p={[l2a, 2.6, ESC.pe]} s={[l2b - l2a, ANDAR - 2.6, 9.85 - ESC.pe]} m={pedra} />
      <B p={[l2a, 2.45, ESC.pe]} s={[l2b - l2a, 0.15, 9.85 - ESC.pe]} m={cinza} />
      {/* grades das escadas: do lado do quintal (lanço 1 e patamar) e entre os dois lanços (lanço 2) */}
      <Grade a={[l1a - 0.03, 0.17, ESC.pe]} b={[l1a - 0.03, 8 * ESPELHO, ESC.patamar[1]]} h={0.95} motivo="cima" />
      <Grade a={[l1a - 0.03, 8 * ESPELHO, ESC.patamar[1]]} b={[l1a - 0.03, 8 * ESPELHO, ESC.patamar[0]]} h={0.95} motivo="cima" />
      <Grade a={[l2a + 0.02, 8 * ESPELHO + 2 * ESPELHO, ESC.patamar[1] + 1.5 * PISADA]} b={[l2a + 0.02, ANDAR, ESC.pe]} h={0.95} motivo="cima" />
      <Grade a={[l2a + 0.02, ANDAR, ESC.pe]} b={[l2a + 0.02, ANDAR, 9.86]} h={0.95} motivo="cima" />
      {/* vasos nas escadas e no patamar */}
      <Begonia p={[l1a + 0.15, ESPELHO * 2, ESC.pe - PISADA * 1.5]} tipo="barro" />
      <Miuda p={[l1a + 0.15, ESPELHO * 4, ESC.pe - PISADA * 3.5]} />
      <Jiboia p={[l1a + 0.2, 8 * ESPELHO, ESC.patamar[0] + 0.2]} cair={0.35} />
      <Lirio p={[l1a + 0.55, 8 * ESPELHO, ESC.patamar[0] + 0.2]} tipo="barro" />

      {alto && (
        <group>
          {/* andar de cima: corpo principal por cima da casa e corpo do lado, mais baixo */}
          <Bloco p={[1.79, 2.62, 0.59]} s={[8.82, BEIRAL - 2.62, 9.43]} tx={tx} />
          <Bloco p={[-2.41, 2.62, 0.59]} s={[4.2, BEIRAL_LADO - 2.62, ZL - 0.59]} tx={tx} />
          <Telhado x0={1.24} x1={11.16} z0={0.04} z1={10.57} h={BEIRAL} t={0.32} />
          <Telhado x0={-2.96} x1={1.79} z0={0.04} z1={7.06} h={BEIRAL_LADO} t={0.36} semTesta="x1" />
          {/* antena no cume do corpo do lado */}
          <group position={[-0.6, 6.0, 3.6]}>
            <B p={[-0.02, 0, -0.02]} s={[0.04, 1.3, 0.04]} m={mat('#9aa0a6', 0.4, { metalness: 0.7 })} />
            <B p={[-0.01, 1.15, -0.6]} s={[0.02, 0.02, 1.2]} m={mat('#9aa0a6', 0.4, { metalness: 0.7 })} />
            {Array.from({ length: 9 }, (_, i) => (
              <B key={i} p={[-0.18 + i * 0.012, 1.155, -0.55 + i * 0.13]} s={[0.36 - i * 0.024, 0.012, 0.012]} m={mat('#9aa0a6', 0.4, { metalness: 0.7 })} />
            ))}
          </group>

          {/* fachada de cima: faixa branca com as duas janelas de estore e o quadrado claro ao meio */}
          {[
            [4.0, 3.5, 5.35, 0.07],
            [4.0, 4.83, 5.35, 0.07],
            [4.0, 3.5, 0.07, 1.4],
            [9.28, 3.5, 0.07, 1.4],
          ].map(([x, y, w, h], i) => (
            <B key={i} p={[x, y, 10.02]} s={[w, h, 0.025]} m={branco} />
          ))}
          <JanelaEstore p={[4.8, 3.65, 10.02]} larg={1.2} alt={1.1} fecha={0.82} />
          <JanelaEstore p={[8.6, 3.65, 10.02]} larg={1.2} alt={1.1} fecha={0.88} />
          <B p={[6.5, 4.0, 10.02]} s={[0.34, 0.4, 0.015]} m={mat('#ddd6c4', 0.9)} />
          {/* janela de lado, para a varanda; atrás e no lado do pátio */}
          <JanelaEstore p={[1.79, 3.65, 8.8]} r={-Math.PI / 2} larg={1.0} alt={1.1} fecha={0.6} />
          <JanelaEstore p={[3.8, 3.65, 0.59]} r={Math.PI} larg={1.2} alt={1.1} fecha={0.5} />
          <JanelaEstore p={[8.2, 3.65, 0.59]} r={Math.PI} larg={1.2} alt={1.1} fecha={0.7} />
          <JanelaEstore p={[10.61, 3.65, 3.2]} r={Math.PI / 2} larg={1.0} alt={1.1} fecha={0.9} />
          <JanelaEstore p={[-1.2, 3.65, 0.59]} r={Math.PI} larg={1.0} alt={1.1} fecha={0.4} />
          <JanelaEstore p={[-2.41, 3.65, 3.5]} r={-Math.PI / 2} larg={1.0} alt={1.1} fecha={0.75} />

          {/* varanda por cima da marquise: chão de mosaico, floreira à frente com a grade e a porta do vizinho */}
          <B p={[-0.11, ANDAR, ZL]} s={[1.9, 0.006, 9.85 - ZL]} m={mat('#b9a58c', 0.6)} />
          <Bloco p={[l2a, 2.45, 9.85]} s={[1.79 - l2a, 0.85, 0.17]} tx={tx} />
          <Bloco p={[0.5, ANDAR, 9.55]} s={[1.29, 0.45, 0.06]} tx={tx} />
          <Bloco p={[0.5, ANDAR, 9.61]} s={[0.06, 0.45, 0.24]} tx={tx} />
          <B p={[0.56, ANDAR + 0.38, 9.61]} s={[1.23, 0.02, 0.24]} m={mat('#3b2a1e', 1)} />
          <Grade a={[l2a, 3.3, 9.94]} b={[1.79, 3.3, 9.94]} h={0.7} motivo="cima" />
          <Grade a={[-0.08, ANDAR, ZL]} b={[-0.08, ANDAR, ESC.pe]} h={0.95} motivo="cima" />
          {[0.72, 1.0, 1.28, 1.58].map((x, i) => (i % 2 ? <Espada key={x} p={[x, ANDAR + 0.26, 9.72]} /> : <Lirio key={x} p={[x, ANDAR + 0.26, 9.72]} tipo="barro" />))}
          <Filodendro p={[1.5, ANDAR, ZL + 0.25]} />
          <PortaVizinho x0={0.55} />
        </group>
      )}

      {/* rés-do-chão da fachada: faixa branca do aro da porta até à janela do quarto da mãe, portadas de rede */}
      <B p={[4.66, 2.1, FACE]} s={[4.62, 0.11, 0.03]} m={branco} />
      <B p={[4.66, 0.92, FACE]} s={[4.62, 0.08, 0.03]} m={branco} />
      <B p={[7.92, 1.0, FACE]} s={[0.08, 1.1, 0.03]} m={branco} />
      <B p={[9.2, 0.92, FACE]} s={[0.08, 1.29, 0.03]} m={branco} />
      <Portadas x0={8.0} x1={9.2} y0={1.0} y1={2.1} z={FACE + 0.005} />
      {/* contadores ao pé do canto, tubos de queda nos dois cantos da fachada */}
      <B p={[2.15, 2.75, FACE]} s={[0.36, 0.42, 0.12]} m={mat('#9aa0a6', 0.6)} />
      <B p={[2.56, 2.75, FACE]} s={[0.36, 0.42, 0.12]} m={mat('#9aa0a6', 0.6)} />
      <B p={[2.31, 2.0, FACE]} s={[0.02, 0.75, 0.02]} m={mat('#2a2c2e', 0.6)} />
      {alto && (
        <>
          <TuboQueda x={1.98} z={FACE + 0.07} topo={5.3} fundo={PASSEIO} beiral={10.5} />
          <TuboQueda x={10.5} z={FACE + 0.07} topo={5.3} fundo={PASSEIO} beiral={10.5} />
        </>
      )}
    </group>
  )
})

/** colisões das escadas, muros, varanda e paredes de cima: [x0, z0, x1, z1, y0, y1] */
export const COLISOES_VIZINHO: (readonly number[])[] = [
  [-2.7, 9.77, -0.11, 10.03, -1, 2.1], // muro da rua e pilar
  [-2.41, 0.59, -0.11, ZL, -1, ANDAR], // rés-do-chão fechado do corpo do lado
  [ESC.l1[0] - 0.06, ESC.patamar[0], ESC.l1[0], ESC.pe, -1, 4.6], // grade do lado do quintal
  [ESC.l2[0] - 0.02, ESC.patamar[1] + 0.35, ESC.l2[0] + 0.04, ESC.frente, -1, 4.6], // grade entre os lanços
  [ESC.l2[0], ESC.patamar[1], ESC.l2[1], 8.75, -1, 1.4], // vão baixo debaixo do lanço 2
  [-0.13, 4.79, 0.11, ESC.pe, 1.0, 4.6], // parede de trás da marquise e grade da varanda
  [-1.2, 9.85, 0.5, 10.05, 2.0, 4.6], // frente da varanda
  [0.5, 9.55, 1.79, 10.05, 2.0, 4.6], // floreira
  [1.79, 0.59, 2.01, 10.02, 2.5, BEIRAL], // parede do corpo principal na varanda
  [-2.41, 6.3, 1.79, ZL, 2.5, BEIRAL_LADO], // frente do corpo do lado (porta do vizinho)
]
