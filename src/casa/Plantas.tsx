// Plantas com folhas a sério: cada folha é uma malha com o contorno da espécie, nervura, dobra ao longo da nervura
// e curva para trás; hastes, vasos e suportes de ferro. Usado na sala (foto sala_tv).
import { useMemo } from 'react'
import * as THREE from 'three'
import { mat, rnd, textura, type V3 } from './pecas'

type Forma = 'coracao' | 'lanca' | 'espada' | 'oval'
type Pele = 'veias' | 'pothos' | 'espada'

/** meia largura da folha ao longo do comprimento (t de 0 na base a 1 na ponta) */
const LARGURA: Record<Forma, (t: number) => number> = {
  coracao: (t) => 0.5 * Math.sin(Math.PI * (0.16 + 0.84 * t)) ** 0.85,
  lanca: (t) => 0.2 * Math.sin(Math.PI * t) ** 0.8,
  espada: (t) => 0.075 * Math.sqrt(Math.max(0, 1 - t ** 3)),
  oval: (t) => 0.36 * Math.sin(Math.PI * t) ** 0.7,
}

const geos = new Map<string, THREE.BufferGeometry>()
function folhaGeo(f: Forma, dobra: number, curva: number) {
  const k = `${f}${dobra}${curva}`
  if (geos.has(k)) return geos.get(k)!
  const [N, M] = [12, 4]
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const hw = LARGURA[f](t)
    for (let j = -M; j <= M; j++) {
      const s = j / M
      const x = s * hw
      // os lóbulos do coração descem para trás da base
      const y = t - (f === 'coracao' ? 0.16 * s * s * (1 - t) ** 3 : 0)
      const z = -dobra * Math.abs(x) - curva * y * y + 0.012 * Math.sin(t * 9 + s * 2)
      pos.push(x, y, z)
      uv.push((s + 1) / 2, t)
    }
  }
  const W = 2 * M + 1
  for (let i = 0; i < N; i++)
    for (let j = 0; j < W - 1; j++) {
      const a = i * W + j
      idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  geos.set(k, g)
  return g
}

const peles = new Map<Pele, THREE.Texture>()
function pele(p: Pele) {
  if (peles.has(p)) return peles.get(p)!
  const t = textura(128, (c, n) => {
    c.fillStyle = '#d2d2d2'
    c.fillRect(0, 0, n, n)
    if (p === 'espada') {
      // faixas claras e escuras atravessadas e as bordas amarelas da espada-de-são-jorge
      for (let y = 0; y < n; y += rnd(4, 9)) {
        c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)'
        c.fillRect(0, y, n, rnd(2, 4))
      }
      c.fillStyle = '#f0e27a'
      c.fillRect(0, 0, n * 0.1, n)
      c.fillRect(n * 0.9, 0, n * 0.1, n)
      return
    }
    if (p === 'pothos')
      for (let k = 0; k < 14; k++) {
        c.strokeStyle = 'rgba(255,245,170,0.7)'
        c.lineWidth = rnd(1, 3)
        c.beginPath()
        const x = rnd(n * 0.2, n * 0.8)
        c.moveTo(n / 2, rnd(0, n))
        c.lineTo(x, rnd(0, n))
        c.stroke()
      }
    // nervura do meio e nervuras laterais
    c.strokeStyle = 'rgba(255,255,255,0.75)'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(n / 2, 0)
    c.lineTo(n / 2, n)
    c.stroke()
    c.lineWidth = 1.2
    for (let y = 8; y < n; y += 13)
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(n / 2, y)
        c.quadraticCurveTo(n / 2 + s * n * 0.25, y + 10, n / 2 + s * n * 0.48, y + 26)
        c.stroke()
      }
  })
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  peles.set(p, t)
  return t
}

const matsFolha = new Map<string, THREE.Material>()
function matFolha(cor: string, p: Pele, brilho = 0.55) {
  const k = cor + p + brilho
  if (!matsFolha.has(k)) matsFolha.set(k, new THREE.MeshStandardMaterial({ color: cor, map: pele(p), roughness: brilho, side: THREE.DoubleSide }))
  return matsFolha.get(k)!
}

interface F {
  p: V3
  yaw: number
  /** inclinação do eixo da folha: 0 deitada, π/2 em pé, negativa a cair */
  inc: number
  L: number
  cor: string
  forma: Forma
  pele?: Pele
  dobra?: number
  curva?: number
  /** estreitar (escala da largura) */
  e?: number
  rolo?: number
}

function Folha({ f }: { f: F }) {
  return (
    <group position={f.p} rotation-y={f.yaw}>
      <group rotation-x={Math.PI / 2 - f.inc}>
        <mesh rotation-y={f.rolo ?? 0} scale={[f.L * (f.e ?? 1), f.L, f.L]} geometry={folhaGeo(f.forma, f.dobra ?? 0.25, f.curva ?? 0.18)} material={matFolha(f.cor, f.pele ?? 'veias')} castShadow />
      </group>
    </group>
  )
}

const CIMA = new THREE.Vector3(0, 1, 0)
/** haste ou varão entre dois pontos */
export function Haste({ a, b, r, m }: { a: V3; b: V3; r: number; m: THREE.Material }) {
  const { pos, q, l } = useMemo(() => {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const d = vb.clone().sub(va)
    return { pos: va.add(vb).multiplyScalar(0.5), q: new THREE.Quaternion().setFromUnitVectors(CIMA, d.clone().normalize()), l: d.length() }
  }, [a, b])
  return (
    <mesh position={pos} quaternion={q} material={m}>
      <cylinderGeometry args={[r, r, l, 6]} />
    </mesh>
  )
}

/** ponto no fim de uma haste que sai de `o` com rumo `yaw` e elevação `el` */
const ponta = (o: V3, yaw: number, el: number, l: number): V3 => [o[0] + Math.cos(el) * Math.sin(yaw) * l, o[1] + Math.sin(el) * l, o[2] + Math.cos(el) * Math.cos(yaw) * l]

const listras = () =>
  textura(128, (c, n) => {
    c.fillStyle = '#f1f0ec'
    c.fillRect(0, 0, n, n)
    c.fillStyle = '#1d1d1f'
    for (let x = 0; x < n; x += n / 16) c.fillRect(x, 0, n / 32, n)
    c.fillRect(0, 0, n, n * 0.08)
  })
let texListras: THREE.Texture | null = null

/** vaso com aba: barro, branco ou cesto às riscas pretas e brancas */
export function Vaso({ r, h, tipo = 'barro' }: { r: number; h: number; tipo?: 'barro' | 'branco' | 'riscas' }) {
  const geo = useMemo(() => {
    const pts = [
      [0, 0],
      [r * 0.76, 0],
      [r * 0.86, h * 0.8],
      [r, h * 0.82],
      [r, h],
      [r * 0.93, h],
      [r * 0.82, h * 0.84],
      [0, h * 0.84],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 28)
  }, [r, h])
  const m = useMemo(() => {
    if (tipo === 'riscas') {
      texListras ??= listras()
      return new THREE.MeshStandardMaterial({ map: texListras, roughness: 0.6 })
    }
    return tipo === 'branco' ? mat('#f2f1ed', 0.35) : mat('#b5653d', 0.85)
  }, [tipo])
  return (
    <group>
      <mesh geometry={geo} material={m} castShadow receiveShadow />
      <mesh position-y={h * 0.86} rotation-x={-Math.PI / 2} material={mat('#3b2a1e', 1)}>
        <circleGeometry args={[r * 0.88, 20]} />
      </mesh>
    </group>
  )
}

/** folhas com hastes a sair do meio do vaso */
function Tufo({ fs, hastes, corHaste = '#4e6b2c' }: { fs: F[]; hastes: [V3, V3][]; corHaste?: string }) {
  const m = mat(corHaste, 0.7)
  return (
    <group>
      {hastes.map(([a, b], i) => (
        <Haste key={i} a={a} b={b} r={0.004} m={m} />
      ))}
      {fs.map((f, i) => (
        <Folha key={i} f={f} />
      ))}
    </group>
  )
}

function folhasComHaste(n: number, o: V3, f: (i: number) => { yaw: number; el: number; lh: number; inc: number; L: number; cor: string; forma: Forma; pele?: Pele; dobra?: number; curva?: number; e?: number }) {
  const fs: F[] = []
  const hs: [V3, V3][] = []
  for (let i = 0; i < n; i++) {
    const v = f(i)
    const b = ponta([o[0] + rnd(-0.02, 0.02), o[1], o[2] + rnd(-0.02, 0.02)], v.yaw, v.el, v.lh)
    hs.push([o, b])
    fs.push({ p: b, yaw: v.yaw, inc: v.inc, L: v.L, cor: v.cor, forma: v.forma, pele: v.pele, dobra: v.dobra, curva: v.curva, e: v.e })
  }
  return { fs, hs }
}

/** filodendro de folha em coração grande, com uma folha nova avermelhada */
export function Filodendro({ p }: { p: V3 }) {
  const t = useMemo(
    () =>
      folhasComHaste(11, [0, 0.17, 0], (i) =>
        i === 10
          ? { yaw: 0.6, el: 1.45, lh: 0.42, inc: 1.25, L: 0.12, cor: '#93402c', forma: 'coracao', dobra: 0.7 }
          : { yaw: i * 2.4 + rnd(-0.3, 0.3), el: rnd(0.95, 1.3), lh: rnd(0.2, 0.42), inc: rnd(-0.55, 0.25), L: rnd(0.2, 0.3), cor: `hsl(${rnd(98, 108)}, ${rnd(45, 55)}%, ${rnd(26, 33)}%)`, forma: 'coracao' },
      ),
    [],
  )
  return (
    <group position={p}>
      <Vaso r={0.105} h={0.19} />
      <Tufo fs={t.fs} hastes={t.hs} />
    </group>
  )
}

/** espada-de-são-jorge: folhas compridas quase a direito */
export function Espada({ p }: { p: V3 }) {
  const fs = useMemo<F[]>(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        p: [rnd(-0.03, 0.03), 0.12, rnd(-0.03, 0.03)],
        yaw: i * 0.8 + rnd(-0.2, 0.2),
        inc: rnd(1.2, 1.45),
        L: rnd(0.24, 0.36),
        cor: '#4f7a3c',
        forma: 'espada',
        pele: 'espada',
        dobra: 0.4,
        curva: 0.05,
      })),
    [],
  )
  return (
    <group position={p}>
      <Vaso r={0.085} h={0.14} />
      {fs.map((f, i) => (
        <Folha key={i} f={f} />
      ))}
    </group>
  )
}

/** planta pequena de folha miúda (tipo manjericão) */
export function Miuda({ p }: { p: V3 }) {
  const fs = useMemo<F[]>(
    () =>
      Array.from({ length: 30 }, () => {
        const a = rnd(0, Math.PI * 2)
        const r = rnd(0, 0.08)
        return { p: [Math.cos(a) * r, rnd(0.15, 0.27), Math.sin(a) * r], yaw: rnd(0, 7), inc: rnd(-0.1, 0.8), L: rnd(0.04, 0.06), cor: `hsl(${rnd(95, 105)}, 50%, ${rnd(34, 42)}%)`, forma: 'oval', dobra: 0.4 } as F
      }),
    [],
  )
  return (
    <group position={p}>
      <Vaso r={0.08} h={0.13} />
      {fs.map((f, i) => (
        <Folha key={i} f={f} />
      ))}
    </group>
  )
}

/** jiboia (pothos): ramos com folhas em coração variegadas; `cair` é o comprimento dos ramos pendurados */
export function Jiboia({ p, r = 0.09, h = 0.14, cair = 0.2, ramos = 5, tipo = 'barro' }: { p: V3; r?: number; h?: number; cair?: number; ramos?: number; tipo?: 'barro' | 'branco' | 'riscas' }) {
  const { tubos, fs } = useMemo(() => {
    const tubos: THREE.TubeGeometry[] = []
    const fs: F[] = []
    for (let k = 0; k < ramos; k++) {
      const a = (k / ramos) * Math.PI * 2 + rnd(-0.4, 0.4)
      const [cx, cz] = [Math.sin(a), Math.cos(a)]
      const l = cair * rnd(0.5, 1.2)
      const pts = [
        new THREE.Vector3(cx * r * 0.3, h * 0.9, cz * r * 0.3),
        new THREE.Vector3(cx * r * 1.05, h + 0.04, cz * r * 1.05),
        new THREE.Vector3(cx * (r + 0.05), h - l * 0.4, cz * (r + 0.05)),
        new THREE.Vector3(cx * (r + 0.07) + rnd(-0.04, 0.04), h - l, cz * (r + 0.07) + rnd(-0.04, 0.04)),
      ]
      const curva = new THREE.CatmullRomCurve3(pts)
      tubos.push(new THREE.TubeGeometry(curva, 16, 0.0035, 4))
      const n = Math.max(3, Math.round(l / 0.06) + 2)
      for (let i = 1; i <= n; i++) {
        const u = i / (n + 0.5)
        const q = curva.getPoint(u)
        const lado = i % 2 ? 1 : -1
        fs.push({ p: [q.x, q.y, q.z], yaw: a + lado * 0.9 + rnd(-0.3, 0.3), inc: rnd(-0.6, 0.2), L: rnd(0.06, 0.09) * (1.1 - u * 0.3), cor: `hsl(${rnd(88, 100)}, ${rnd(48, 58)}%, ${rnd(32, 38)}%)`, forma: 'coracao', pele: 'pothos', dobra: 0.2 })
      }
    }
    // umas folhas por cima do vaso
    for (let i = 0; i < 6; i++) fs.push({ p: [rnd(-0.04, 0.04), h + 0.03, rnd(-0.04, 0.04)], yaw: rnd(0, 7), inc: rnd(0.1, 0.7), L: rnd(0.07, 0.1), cor: 'hsl(95, 52%, 34%)', forma: 'coracao', pele: 'pothos' })
    return { tubos, fs }
  }, [r, h, cair, ramos])
  const m = mat('#5d7a2e', 0.7)
  return (
    <group position={p}>
      <Vaso r={r} h={h} tipo={tipo} />
      {tubos.map((g, i) => (
        <mesh key={i} geometry={g} material={m} />
      ))}
      {fs.map((f, i) => (
        <Folha key={i} f={f} />
      ))}
    </group>
  )
}

/** lírio-da-paz: folhas em lança escuras e brilhantes em hastes compridas */
export function Lirio({ p, tipo = 'riscas' }: { p: V3; tipo?: 'barro' | 'branco' | 'riscas' }) {
  const t = useMemo(
    () => folhasComHaste(13, [0, 0.13, 0], (i) => ({ yaw: i * 2.4 + rnd(-0.3, 0.3), el: rnd(1.05, 1.4), lh: rnd(0.14, 0.3), inc: rnd(0.15, 0.9), L: rnd(0.2, 0.28), cor: `hsl(${rnd(108, 118)}, ${rnd(38, 46)}%, ${rnd(25, 30)}%)`, forma: 'lanca', e: 1.35, dobra: 0.3, curva: 0.35 })),
    [],
  )
  return (
    <group position={p}>
      <Vaso r={0.1} h={0.15} tipo={tipo} />
      <Tufo fs={t.fs} hastes={t.hs} corHaste="#2f5a2a" />
    </group>
  )
}

/** begónia pequena de folha em coração, umas verdes e outras avermelhadas */
export function Begonia({ p, tipo = 'branco' }: { p: V3; tipo?: 'barro' | 'branco' | 'riscas' }) {
  const t = useMemo(
    () => folhasComHaste(8, [0, 0.12, 0], (i) => ({ yaw: i * 2.3 + rnd(-0.3, 0.3), el: rnd(0.8, 1.3), lh: rnd(0.07, 0.16), inc: rnd(-0.4, 0.5), L: rnd(0.08, 0.12), cor: i % 3 === 0 ? '#7a3030' : `hsl(${rnd(95, 110)}, 42%, 30%)`, forma: 'coracao' })),
    [],
  )
  return (
    <group position={p}>
      <Vaso r={0.085} h={0.13} tipo={tipo} />
      <Tufo fs={t.fs} hastes={t.hs} corHaste="#6b3a2a" />
    </group>
  )
}

/** bambu-da-sorte numa garrafa de vidro verde: duas canas direitas e uma em espiral */
export function Bambu({ p }: { p: V3 }) {
  const { garrafa, espiral, fs } = useMemo(() => {
    const pts = [
      [0, 0],
      [0.07, 0],
      [0.092, 0.04],
      [0.1, 0.11],
      [0.088, 0.18],
      [0.045, 0.235],
      [0.03, 0.29],
      [0.034, 0.305],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const garrafa = new THREE.LatheGeometry(pts, 28)
    const hel: THREE.Vector3[] = []
    for (let i = 0; i <= 30; i++) {
      const t = i / 30
      const a = t * Math.PI * 3.2
      hel.push(new THREE.Vector3(Math.cos(a) * 0.032 * Math.sin(t * Math.PI) - 0.01, 0.3 + t * 0.32, Math.sin(a) * 0.032 * Math.sin(t * Math.PI)))
    }
    hel.unshift(new THREE.Vector3(-0.012, 0.04, 0))
    const espiral = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hel), 60, 0.0075, 6)
    const fs: F[] = []
    for (const [x, y, z] of [
      [0.015, 0.7, 0.01],
      [-0.012, 0.64, -0.015],
      [-0.01, 0.63, 0],
    ] as V3[])
      for (let i = 0; i < 5; i++) fs.push({ p: [x, y - i * 0.02, z], yaw: rnd(0, 7), inc: rnd(0.2, 1.1), L: rnd(0.1, 0.15), cor: `hsl(${rnd(96, 104)}, 52%, ${rnd(36, 42)}%)`, forma: 'lanca', e: 0.55, dobra: 0.35 })
    return { garrafa, espiral, fs }
  }, [])
  const cana = mat('#86a63d', 0.5)
  return (
    <group position={p}>
      <mesh geometry={garrafa} material={mat('#8fae58', 0.08, { transparent: true, opacity: 0.5, side: THREE.DoubleSide })} castShadow />
      <mesh position-y={0.075} material={mat('#b6c98c', 0.1, { transparent: true, opacity: 0.3 })}>
        <cylinderGeometry args={[0.088, 0.085, 0.14, 20]} />
      </mesh>
      <Haste a={[0.015, 0.02, 0.01]} b={[0.015, 0.7, 0.01]} r={0.008} m={cana} />
      <Haste a={[-0.012, 0.02, -0.015]} b={[-0.012, 0.64, -0.015]} r={0.008} m={cana} />
      {[0.36, 0.5, 0.62].map((y) => (
        <mesh key={y} position={[0.015, y, 0.01]} rotation-x={Math.PI / 2} material={mat('#6f8b30', 0.6)}>
          <torusGeometry args={[0.0085, 0.002, 4, 10]} />
        </mesh>
      ))}
      <mesh geometry={espiral} material={cana} castShadow />
      {fs.map((f, i) => (
        <Folha key={i} f={f} />
      ))}
    </group>
  )
}

const ferro = () => mat('#1c1c1e', 0.45, { metalness: 0.6 })

/** suporte alto de ferro preto (coluna em treliça) com três argolas: lírio em cima, jiboia e begónia dos lados */
export function SuporteAlto(g: JSX.IntrinsicElements['group']) {
  const f = ferro()
  const zz: [V3, V3][] = []
  for (let y = 0.04; y < 1.36; y += 0.07) zz.push([[-0.022, y, 0], [0.022, y + 0.035, 0]], [[0.022, y + 0.035, 0], [-0.022, y + 0.07, 0]])
  const argolas: [number, number, number, number][] = [
    // x, y, z, raio
    [0.04, 1.2, 0.06, 0.1],
    [-0.16, 0.95, 0.05, 0.1],
    [0.19, 0.7, 0.07, 0.085],
  ]
  return (
    <group {...g}>
      <Haste a={[-0.022, 0, 0]} b={[-0.022, 1.4, 0]} r={0.005} m={f} />
      <Haste a={[0.022, 0, 0]} b={[0.022, 1.4, 0]} r={0.005} m={f} />
      {zz.map(([a, b], i) => (
        <Haste key={i} a={a} b={b} r={0.003} m={f} />
      ))}
      {[0, 2.1, 4.2].map((a) => (
        <Haste key={a} a={[0, 0.06, 0]} b={[Math.cos(a) * 0.17, 0.005, Math.sin(a) * 0.17]} r={0.006} m={f} />
      ))}
      {argolas.map(([x, y, z, r]) => (
        <group key={y}>
          <mesh position={[x, y, z]} rotation-x={Math.PI / 2} material={f}>
            <torusGeometry args={[r + 0.004, 0.005, 6, 28]} />
          </mesh>
          <Haste a={[0, y - 0.03, 0]} b={[x - Math.sign(x) * r * 0.7, y, z * 0.3]} r={0.005} m={f} />
        </group>
      ))}
      <Lirio p={[0.04, 1.2 - 0.09, 0.06]} />
      <Jiboia p={[-0.16, 0.95 - 0.085, 0.05]} r={0.1} h={0.14} cair={0.55} ramos={6} tipo="riscas" />
      <Begonia p={[0.19, 0.7 - 0.08, 0.07]} />
    </group>
  )
}

/** suporte redondo pequeno de ferro com tampo claro, com o bambu em cima */
export function SuporteRedondo(g: JSX.IntrinsicElements['group']) {
  const f = ferro()
  const pernas = useMemo(
    () =>
      [0, 2.1, 4.2].map((a) => {
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const curva = new THREE.CubicBezierCurve3(new THREE.Vector3(c * 0.12, 0.6, s * 0.12), new THREE.Vector3(c * 0.2, 0.45, s * 0.2), new THREE.Vector3(c * 0.08, 0.2, s * 0.08), new THREE.Vector3(c * 0.19, 0, s * 0.19))
        return new THREE.TubeGeometry(curva, 20, 0.006, 5)
      }),
    [],
  )
  return (
    <group {...g}>
      <mesh position-y={0.61} material={mat('#e9e7e1', 0.35)} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.016, 28]} />
      </mesh>
      <mesh position-y={0.598} rotation-x={Math.PI / 2} material={f}>
        <torusGeometry args={[0.13, 0.006, 6, 28]} />
      </mesh>
      <mesh position-y={0.25} rotation-x={Math.PI / 2} material={f}>
        <torusGeometry args={[0.1, 0.004, 6, 24]} />
      </mesh>
      {pernas.map((p, i) => (
        <mesh key={i} geometry={p} material={f} />
      ))}
      <Bambu p={[0, 0.618, 0]} />
    </group>
  )
}
