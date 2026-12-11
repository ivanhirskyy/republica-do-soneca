// Cama do Soneca (foto quarto_cama_comoda): colcha de damasco castanho-escuro com flores creme, a cair pelos lados e
// pelos pés com franja castanha; manta creme por baixo à cabeceira e a almofada fofa com a fronha às letras.
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, rnd } from './pecas'

function canvasTex(n: number, f: (c: CanvasRenderingContext2D, n: number) => void, srgb = true) {
  const el = document.createElement('canvas')
  el.width = el.height = n
  f(el.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(el)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** damasco: rosáceas com miolo pontilhado, flores de leque, folhas de acanto e caules em S, sobre castanho-escuro */
function damasco() {
  return canvasTex(1024, (c, n) => {
    const fundo = '#3d2b2d'
    const creme = '#e6d9bb'
    c.fillStyle = fundo
    c.fillRect(0, 0, n, n)
    const u = n / 2 // um motivo em cada quarto, em xadrez
    const rosacea = (x: number, y: number, r: number) => {
      c.fillStyle = creme
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2
        c.save()
        c.translate(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62)
        c.rotate(a)
        c.beginPath()
        c.ellipse(0, 0, r * 0.42, r * 0.22, 0, 0, 7)
        c.fill()
        c.restore()
      }
      c.strokeStyle = fundo
      c.lineWidth = r * 0.05
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2
        c.beginPath()
        c.moveTo(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42)
        c.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82)
        c.stroke()
      }
      c.fillStyle = fundo
      c.beginPath()
      c.arc(x, y, r * 0.36, 0, 7)
      c.fill()
      c.fillStyle = creme
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) if (i * i + j * j <= 9) {
          c.beginPath()
          c.arc(x + i * r * 0.09, y + j * r * 0.09, r * 0.032, 0, 7)
          c.fill()
        }
    }
    const leque = (x: number, y: number, r: number, rot: number) => {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      c.fillStyle = creme
      for (let k = -2; k <= 2; k++) {
        c.save()
        c.rotate(k * 0.42)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(-r * 0.3, -r * 0.4, -r * 0.18, -r * 1.0, 0, -r * 1.05)
        c.bezierCurveTo(r * 0.18, -r * 1.0, r * 0.3, -r * 0.4, 0, 0)
        c.fill()
        c.restore()
      }
      c.fillStyle = fundo
      c.beginPath()
      c.ellipse(0, -r * 0.2, r * 0.32, r * 0.2, 0, 0, 7)
      c.fill()
      c.fillStyle = creme
      c.beginPath()
      c.ellipse(0, -r * 0.08, r * 0.42, r * 0.16, 0, 0, Math.PI)
      c.fill()
      c.restore()
    }
    const acanto = (x: number, y: number, r: number, rot: number, s: number) => {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      c.scale(s, 1)
      c.fillStyle = creme
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(r * 0.8, -r * 0.1, r * 1.1, -r * 0.8, r * 0.55, -r * 1.05)
      c.bezierCurveTo(r * 0.75, -r * 0.7, r * 0.5, -r * 0.35, r * 0.1, -r * 0.35)
      c.bezierCurveTo(r * 0.35, -r * 0.6, r * 0.2, -r * 0.9, -r * 0.05, -r * 0.95)
      c.bezierCurveTo(r * 0.05, -r * 0.6, -r * 0.2, -r * 0.2, 0, 0)
      c.fill()
      c.fillStyle = fundo
      c.beginPath()
      c.arc(r * 0.55, -r * 0.82, r * 0.07, 0, 7)
      c.fill()
      c.restore()
    }
    const caule = (pts: [number, number][], w: number) => {
      c.strokeStyle = creme
      c.lineWidth = w
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(...pts[0])
      c.bezierCurveTo(...pts[1], ...pts[2], ...pts[3])
      c.stroke()
      // voluta na ponta
      const [x, y] = pts[3]
      c.beginPath()
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * Math.PI * 1.8
        const rr = w * 3 * (1 - i / 26)
        c.lineTo(x + Math.cos(a) * rr - w * 3, y + Math.sin(a) * rr)
      }
      c.stroke()
    }
    const anel = (x: number, y: number, r: number) => {
      c.strokeStyle = creme
      c.lineWidth = r * 0.45
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.stroke()
    }
    const motivo = (x: number, y: number, k: number) => {
      const R = u * 0.3
      if (k === 0) {
        caule(
          [
            [x - u * 0.45, y + u * 0.3],
            [x - u * 0.2, y - u * 0.05],
            [x + u * 0.2, y + u * 0.35],
            [x + u * 0.42, y - u * 0.05],
          ],
          u * 0.04,
        )
        rosacea(x, y, R)
        acanto(x - R * 0.95, y + R * 0.6, R * 1.1, -0.5, -1)
        acanto(x + R * 1.0, y - R * 0.5, R * 1.1, 2.6, -1)
        acanto(x + R * 0.7, y + R * 1.05, R * 0.8, 1.2, 1)
        acanto(x - R * 0.8, y - R * 1.0, R * 0.8, -1.9, 1)
        anel(x - R * 1.4, y - R * 0.9, R * 0.12)
        anel(x + R * 1.3, y + R * 1.0, R * 0.12)
      } else {
        caule(
          [
            [x + u * 0.1, y + u * 0.48],
            [x - u * 0.25, y + u * 0.2],
            [x + u * 0.25, y - u * 0.15],
            [x - u * 0.05, y - u * 0.45],
          ],
          u * 0.04,
        )
        leque(x, y + R * 0.4, R * 1.05, 0.3)
        acanto(x + R * 0.85, y + R * 0.9, R * 1.15, 0.4, 1)
        acanto(x - R * 1.0, y - R * 0.5, R * 1.0, -2.4, 1)
        acanto(x + R * 1.1, y - R * 0.7, R * 0.75, 1.9, -1)
        rosacea(x - R * 1.25, y + R * 1.25, R * 0.45)
        anel(x + R * 1.2, y - R * 1.1, R * 0.12)
      }
    }
    for (const [ox, oy] of [
      [-n, -n],
      [0, -n],
      [n, -n],
      [-n, 0],
      [0, 0],
      [n, 0],
      [-n, n],
      [0, n],
      [n, n],
    ])
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          motivo(ox + (i + 0.5) * u, oy + (j + 0.5) * u, (i + j) % 2)
          // nos cantos entre motivos: folhinhas e uma rosácea pequena, para encher como no tecido
          const [cx, cy] = [ox + i * u, oy + j * u]
          acanto(cx - u * 0.05, cy + u * 0.02, u * 0.16, 0.9 + i, 1)
          acanto(cx + u * 0.06, cy - u * 0.03, u * 0.15, -2.2 + j, -1)
          rosacea(cx, cy, u * 0.075)
        }
    // trama do tecido
    const img = c.getImageData(0, 0, n, n)
    for (let i = 0; i < img.data.length; i += 4) {
      const p = i / 4
      const r = (Math.random() - 0.5) * 18 + ((p % n) % 3 === 0 ? -8 : 0) + (Math.floor(p / n) % 3 === 0 ? -6 : 0)
      img.data[i] += r
      img.data[i + 1] += r
      img.data[i + 2] += r
    }
    c.putImageData(img, 0, 0)
  })
}

/** franja de bolinhas castanhas: fita em cima e pingentes, com transparência entre eles */
function franja() {
  const t = canvasTex(128, (c, n) => {
    c.clearRect(0, 0, n, n)
    c.fillStyle = '#5e3f2c'
    c.fillRect(0, 0, n, n * 0.28)
    c.fillStyle = 'rgba(0,0,0,0.25)'
    for (let x = 0; x < n; x += 4) c.fillRect(x, 0, 1, n * 0.28)
    for (let k = 0; k < 8; k++) {
      const x = (k + 0.5) * (n / 8)
      c.fillStyle = '#6b4832'
      c.fillRect(x - 2, n * 0.28, 4, n * 0.45)
      c.beginPath()
      c.ellipse(x, n * 0.8, n * 0.05, n * 0.12, 0, 0, 7)
      c.fill()
    }
  })
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, alphaTest: 0.5, side: THREE.DoubleSide })
}

/** colcha a cobrir o colchão (comprimento L em x a partir da cabeceira, largura W em z), a cair D pelos lados e pelos
 *  pés, dobrando à volta do bordo do colchão; devolve também o rebordo de baixo para a franja */
function colchaGeo(L: number, W: number, D: number, T: number) {
  const [NV, NS] = [70, 70]
  const r = 0.07
  const dobra = (e: number): [number, number] => {
    if (e <= 0) return [0, 0]
    const a = e / r
    if (a < Math.PI / 2) return [r * Math.sin(a), r * (1 - Math.cos(a))]
    return [r, r + (e - (r * Math.PI) / 2)]
  }
  const pos: number[] = []
  const uv: number[] = []
  const pt = (i: number, j: number) => {
    const v = (i / NV) * (L + D)
    const s = -W / 2 - D + (j / NS) * (W + 2 * D)
    const [h2, d2] = dobra(v - L)
    const [h1, d1] = dobra(Math.abs(s) - W / 2)
    let x = Math.min(v, L) + h2
    let z = Math.sign(s) * (Math.min(Math.abs(s), W / 2) + h1)
    // pregas na parte que cai e um pouco de relevo em cima
    x += 0.018 * Math.sin(z * 17 + 1) * Math.min(1, d2 / 0.15)
    z += Math.sign(s) * 0.018 * Math.sin(x * 15) * Math.min(1, d1 / 0.15)
    const y = -Math.min(d1 + d2 * (1 + 0.15 * Math.min(1, d1 / 0.1)), D + 0.08) + (d1 + d2 < 0.01 ? 0.006 * Math.sin(x * 9) * Math.sin(z * 7) + 0.004 * Math.sin(x * 23 + z * 5) : 0)
    return { p: [x, y, z] as const, t: [s / T, v / T] as const }
  }
  for (let i = 0; i <= NV; i++)
    for (let j = 0; j <= NS; j++) {
      const q = pt(i, j)
      pos.push(...q.p)
      uv.push(...q.t)
    }
  const idx: number[] = []
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j
      idx.push(a, a + NS + 1, a + 1, a + 1, a + NS + 1, a + NS + 2)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // rebordo: lado esquerdo (j = 0) da cabeceira aos pés, pés, lado direito de volta; e a ponta da cabeceira por cima
  const borda: THREE.Vector3[] = []
  for (let i = 0; i <= NV; i++) borda.push(new THREE.Vector3(...pt(i, 0).p))
  for (let j = 1; j <= NS; j++) borda.push(new THREE.Vector3(...pt(NV, j).p))
  for (let i = NV - 1; i >= 0; i--) borda.push(new THREE.Vector3(...pt(i, NS).p))
  const cab: THREE.Vector3[] = []
  for (let j = 0; j <= NS; j++) cab.push(new THREE.Vector3(...pt(0, j).p))
  return { g, borda, cab }
}

/** fita de franja ao longo de uma linha: para baixo (a cair) ou deitada para fora (na cabeceira, em cima da manta) */
function franjaGeo(pts: THREE.Vector3[], alt: number, deitada: boolean) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let acc = 0
  pts.forEach((p, k) => {
    if (k) acc += p.distanceTo(pts[k - 1])
    pos.push(p.x, p.y + 0.002, p.z)
    pos.push(deitada ? p.x - alt : p.x, deitada ? p.y + 0.002 : p.y - alt, p.z)
    uv.push(acc / 0.035, 1, acc / 0.035, 0)
    if (k) {
      const a = (k - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** almofada fofa: as duas faces incham a partir da costura e cedem um pouco no meio */
function almofadaGeo(a: number, b: number, h: number) {
  const N = 28
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (const lado of [1, -1]) {
    const base = pos.length / 3
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const u = (i / N) * 2 - 1
        const v = (j / N) * 2 - 1
        const f = h * Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4)))
        const cede = lado > 0 ? 1 - 0.28 * Math.exp(-((u + 0.1) ** 2 + v * v) / 0.3) : 0.75
        pos.push(a * u * (1 + 0.05 * (1 - v * v)), lado * f * cede, b * v * (1 + 0.04 * (1 - u * u)))
        uv.push((v + 1) / 2, (u + 1) / 2)
      }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const q = base + i * (N + 1) + j
        if (lado > 0) idx.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1)
        else idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** fronha creme com filas de letras azuis e cor de laranja (a dizer SONECA) */
function fronha() {
  return canvasTex(512, (c, n) => {
    c.fillStyle = '#f0e4c4'
    c.fillRect(0, 0, n, n)
    c.save()
    c.scale(1, 1.8)
    c.font = `bold italic ${n * 0.045}px "Arial Narrow", Arial, sans-serif`
    const rows = 13
    for (let r = 0; r < rows; r++) {
      const y = ((r + 0.8) * n) / 1.8 / rows
      c.fillStyle = r < rows / 2 ? '#e58a34' : '#3b7cc4'
      let x = (r % 2) * -40
      while (x < n) {
        c.fillText('SONECA SONECA', x, y)
        x += c.measureText('SONECA SONECA  ').width
      }
    }
    c.restore()
    c.fillStyle = 'rgba(120,100,70,0.08)'
    for (let y = 0; y < n; y += 3) c.fillRect(0, y, n, 1)
  })
}

/** manta creme acolchoada aos losangos, por baixo da colcha (vê-se à cabeceira) */
function manta() {
  return canvasTex(256, (c, n) => {
    c.fillStyle = '#ece0c2'
    c.fillRect(0, 0, n, n)
    c.strokeStyle = 'rgba(150,120,80,0.35)'
    c.lineWidth = 2
    for (let k = -n; k < 2 * n; k += n / 8) {
      c.beginPath()
      c.moveTo(k, 0)
      c.lineTo(k + n, n)
      c.moveTo(k, n)
      c.lineTo(k + n, 0)
      c.stroke()
    }
    for (let k = 0; k < 600; k++) {
      c.fillStyle = `rgba(${rnd(150, 200)},${rnd(120, 160)},90,0.25)`
      c.fillRect(rnd(0, n), rnd(0, n), 2, 1)
    }
  })
}

/** a cama: cabeceira encostada à parede do corredor (x0), largura em z de z0 a z0 + W */
export function CamaSoneca({ x0, z0, L = 2.0, W = 1.35 }: { x0: number; z0: number; L?: number; W?: number }) {
  const H = 0.5 // altura do colchão
  const inicio = 0.4 // a colcha começa a 40 cm da cabeceira (lá fica a manta com a almofada)
  const g = useMemo(() => {
    const c = colchaGeo(L - inicio, W + 0.02, 0.33, 0.62)
    return { ...c, f1: franjaGeo(c.borda, 0.055, false), f2: franjaGeo(c.cab, 0.045, true), alm: almofadaGeo(0.22, 0.37, 0.09) }
  }, [L, W])
  const m = useMemo(() => {
    const d = damasco()
    const mt = manta()
    mt.repeat.set(3, 3)
    return {
      colcha: new THREE.MeshStandardMaterial({ map: d, roughness: 0.92, side: THREE.DoubleSide }),
      franja: franja(),
      manta: new THREE.MeshStandardMaterial({ map: mt, roughness: 1 }),
      fronha: new THREE.MeshStandardMaterial({ map: fronha(), roughness: 0.85 }),
    }
  }, [])
  return (
    <group>
      {/* estrado e colchão (escondidos pela colcha) com a manta creme por cima */}
      <B p={[x0 + 0.02, 0, z0 + 0.02]} s={[L - 0.04, 0.3, W - 0.04]} m={mat('#3b2a1f', 0.8)} />
      <B p={[x0, 0.3, z0]} s={[L, H - 0.31, W]} m={m.manta} />
      <mesh position={[x0 + inicio / 2 + 0.01, H - 0.008, z0 + W / 2]} rotation-x={-Math.PI / 2} material={m.manta} receiveShadow>
        <planeGeometry args={[inicio + 0.02, W + 0.04]} />
      </mesh>
      {/* colcha de damasco com franja */}
      <group position={[x0 + inicio, H + 0.004, z0 + W / 2]}>
        <mesh geometry={g.g} material={m.colcha} castShadow receiveShadow />
        <mesh geometry={g.f1} material={m.franja} castShadow />
        <mesh geometry={g.f2} material={m.franja} />
      </group>
      {/* almofada encostada à parede, um pouco inclinada */}
      <mesh geometry={g.alm} material={m.fronha} position={[x0 + 0.23, H + 0.11, z0 + W / 2 - 0.05]} rotation={[0, 0.06, -0.38]} castShadow receiveShadow />
    </group>
  )
}
