// Porta da cozinha para o pátio (fotos cozinha_porta_dentro / _fora): caixilho de madeira cor de mogno com um painel
// fixo estreito à esquerda (visto de dentro) e a porta encaixada nesse caixilho, não na parede. Porta e painel são
// de vidro impresso (fosco, às manchas, desfoca o que está atrás) até à altura do puxador e de madeira almofadada
// por baixo. Abre para dentro da cozinha com a mira (tecla E); fechada não se passa.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useInterativo } from './interacao'
import { Estatico, MOVEL, sombrasSujas } from './estatico'
import { B, mat, rnd, textura } from './pecas'
import { OCUPANTES, registarPorta } from './portas'

/** o caixilho todo no vão da parede do pátio (parede em z 0.59–0.81, a cozinha para +z) */
const X0 = 2.0
const X1 = 3.25
/** montante entre o painel e a porta */
const XM = 2.36
const ALT = 2.05
const AR = 0.06
const MM = 0.035
/** caixilho de z 0.64 a 0.78; a porta fecha encostada ao batente, do lado de dentro */
const Z0 = 0.64
const Z1 = 0.78
const ZF = 0.74
const E = 0.045
/** folha da porta: da dobradiça (X1 - AR) para -x até ao montante */
const LF = X1 - AR - (XM + MM) - 0.004
const HF = ALT - AR - 0.012
/** a altura do puxador, onde acaba o vidro */
const PUX = 1.0

/** o mogno das portas (um só material para todas, para se juntarem na fusão) */
let _mogno: THREE.MeshPhysicalMaterial | null = null
export const mognoPortas = () => (_mogno ??= mogno())
let _vidro: THREE.MeshPhysicalMaterial | null = null
export const vidroPortas = () => (_vidro ??= vidroImpresso())

function mogno() {
  const t = textura(256, (c, n) => {
    c.fillStyle = '#7b3a27'
    c.fillRect(0, 0, n, n)
    for (let k = 0; k < 140; k++) {
      c.strokeStyle = `rgba(${Math.random() < 0.6 ? '58,22,12' : '150,78,52'},${rnd(0.1, 0.3)})`
      c.lineWidth = rnd(0.5, 1.8)
      const x = rnd(0, n)
      c.beginPath()
      c.moveTo(x, 0)
      c.bezierCurveTo(x + rnd(-5, 5), n / 3, x + rnd(-5, 5), (2 * n) / 3, x, n)
      c.stroke()
    }
  })
  return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.3 })
}

/** vidro impresso: branco leitoso às manchas, com zonas mais transparentes onde se adivinha o que está atrás */
function vidroImpresso() {
  const t = textura(256, (c, n) => {
    c.clearRect(0, 0, n, n)
    c.fillStyle = 'rgba(226,230,232,0.9)'
    c.fillRect(0, 0, n, n)
    // manchas mais claras e mais escuras, repetidas nas bordas para não se ver a costura
    for (let k = 0; k < 900; k++) {
      const x = rnd(0, n)
      const y = rnd(0, n)
      const r = rnd(2, 9)
      const claro = Math.random() < 0.55
      for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        g.addColorStop(0, claro ? 'rgba(252,253,254,0.6)' : 'rgba(110,118,124,0.3)')
        g.addColorStop(1, claro ? 'rgba(250,252,253,0)' : 'rgba(120,128,134,0)')
        c.fillStyle = g
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r)
      }
    }
  }, 4)
  return new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: 0.35, clearcoat: 0.6, depthWrite: false, side: THREE.DoubleSide })
}

/** almofada saliente dos dois lados de uma peça de espessura e (centrada em z = 0 local) */
export function Almofada({ x, y, w, h, e, m }: { x: number; y: number; w: number; h: number; e: number; m: THREE.Material }) {
  return (
    <>
      {[1, -1].map((s) => (
        <group key={s}>
          <B p={[x, y, s > 0 ? e / 2 : -e / 2 - 0.008]} s={[w, h, 0.008]} m={m} />
          <B p={[x + 0.03, y + 0.03, s > 0 ? e / 2 + 0.006 : -e / 2 - 0.014]} s={[w - 0.06, h - 0.06, 0.008]} m={m} />
        </group>
      ))}
    </>
  )
}

/** vidro com bites dos dois lados, numa abertura (x, y, w, h) de uma peça de espessura e */
export function Vidro({ x, y, w, h, e, m, v }: { x: number; y: number; w: number; h: number; e: number; m: THREE.Material; v: THREE.Material }) {
  const b = 0.016
  return (
    <>
      <mesh position={[x + w / 2, y + h / 2, 0]} material={v}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {[e / 2 - 0.004, -e / 2 - 0.012].map((z) => (
        <group key={z}>
          <B p={[x, y, z]} s={[w, b, 0.016]} m={m} />
          <B p={[x, y + h - b, z]} s={[w, b, 0.016]} m={m} />
          <B p={[x, y, z]} s={[b, h, 0.016]} m={m} />
          <B p={[x + w - b, y, z]} s={[b, h, 0.016]} m={m} />
        </group>
      ))}
    </>
  )
}

/** a folha: origem na dobradiça, a estender-se para -x; travessa do puxador onde acaba o vidro */
function Folha({ m, v }: { m: THREE.Material; v: THREE.Material }) {
  const mont = 0.1
  const inox = mat('#b9bcbf', 0.3, { metalness: 0.85 })
  return (
    <group position-x={-LF}>
      <B p={[0, 0, -E / 2]} s={[mont, HF, E]} m={m} />
      <B p={[LF - mont, 0, -E / 2]} s={[mont, HF, E]} m={m} />
      <B p={[mont, 0, -E / 2]} s={[LF - 2 * mont, 0.2, E]} m={m} />
      <B p={[mont, PUX - 0.06, -E / 2]} s={[LF - 2 * mont, 0.13, E]} m={m} />
      <B p={[mont, HF - 0.11, -E / 2]} s={[LF - 2 * mont, 0.11, E]} m={m} />
      {/* almofada em baixo (madeira cheia entre a travessa de baixo e a do puxador) */}
      <B p={[mont, 0.2, -E / 4]} s={[LF - 2 * mont, PUX - 0.26, E / 2]} m={m} />
      <Almofada x={mont + 0.03} y={0.23} w={LF - 2 * mont - 0.06} h={PUX - 0.32} e={E / 2} m={m} />
      {/* vidro impresso da travessa do puxador até cima */}
      <Vidro x={mont} y={PUX + 0.07} w={LF - 2 * mont} h={HF - 0.11 - (PUX + 0.07)} e={E} m={m} v={v} />
      {/* puxador de manípulo dos dois lados, do lado da fechadura (junto ao montante) */}
      {[1, -1].map((s) => (
        <group key={s} position={[0.055, PUX, s * (E / 2 + 0.005)]}>
          <B p={[-0.017, -0.1, -0.004]} s={[0.034, 0.2, 0.008]} m={inox} />
          <B p={[-0.01, 0.025, s > 0 ? 0 : -0.02]} s={[0.12, 0.016, 0.02]} m={inox} />
        </group>
      ))}
    </group>
  )
}

/** caixa do vão: o painel fica sempre; a da porta sai do alcance quando abre (y0 lá em cima) */
export const COLISOES_PORTA_COZINHA: number[][] = [
  [X0, 0.58, XM + MM, 0.82, -1, 2.6],
  [XM, 0.58, X1, 0.82, -1, 2.6],
]

export function PortaCozinha() {
  const tudo = useRef<THREE.Group>(null)
  const pivo = useRef<THREE.Group>(null)
  const ang = useRef(0)
  const aberta = useRef(false)
  const { camera } = useThree()
  const m = mognoPortas()
  const v = vidroPortas()
  useInterativo(tudo, () => ({
    nome: aberta.current ? 'Fechar' : 'Abrir',
    fazer: () => {
      const noVao = (p: { x: number; z: number }) => p.x > XM - 0.2 && p.x < X1 + 0.2 && Math.abs(p.z - 0.7) < 0.4
      if (aberta.current && (noVao(camera.position) || [...OCUPANTES].some(noVao))) return
      aberta.current = !aberta.current
      COLISOES_PORTA_COZINHA[1][4] = aberta.current ? 100 : -1
    },
  }))
  // (o Soneca abre-a quando vai à garagem)
  useEffect(() => registarPorta('pátio', { aberta, ang, col: COLISOES_PORTA_COZINHA[1] }), [])
  useFrame((_, dt) => {
    // abre para dentro da cozinha (+z), a rodar na dobradiça do lado de x maior
    const alvo = aberta.current ? 1.62 : 0
    if (Math.abs(alvo - ang.current) > 1e-4) sombrasSujas()
    ang.current += (alvo - ang.current) * Math.min(1, dt * 4)
    if (pivo.current) pivo.current.rotation.y = ang.current
  })
  const d = Z1 - Z0
  // painel fixo: madeira almofadada em baixo e vidro impresso da altura do puxador para cima, como a porta
  const p0 = X0 + AR
  const pw = XM - MM - p0
  return (
    <group ref={tudo}>
      {/* a moldura funde-se; a folha funde-se à parte, dentro da dobradiça que roda */}
      <Estatico>
        {/* volume invisível no vão da porta, para a mira apanhar a porta mesmo aberta */}
        <mesh visible={false} position={[(XM + X1) / 2, ALT / 2, 0.7]}>
          <boxGeometry args={[X1 - XM, ALT, 0.24]} />
        </mesh>
        {/* caixilho: ombreiras, padieira e o montante entre o painel e a porta, com batente do lado da porta */}
        <B p={[X0, 0, Z0]} s={[AR, ALT, d]} m={m} />
        <B p={[X1 - AR, 0, Z0]} s={[AR, ALT, d]} m={m} />
        <B p={[X0, ALT - AR, Z0]} s={[X1 - X0, AR, d]} m={m} />
        <B p={[XM - MM, 0, Z0]} s={[2 * MM, ALT - AR, d]} m={m} />
        <B p={[XM + MM, ALT - AR - 0.015, Z0]} s={[X1 - AR - XM - MM, 0.015, ZF - E / 2 - Z0]} m={m} />
        <B p={[XM + MM, 0, Z0]} s={[0.012, ALT - AR, ZF - E / 2 - Z0]} m={m} />
        {/* soleira de pedra */}
        <B p={[X0, -0.02, 0.58]} s={[X1 - X0, 0.025, 0.24]} m={mat('#bcb8af', 0.85)} />
        {/* painel fixo */}
        <group position={[0, 0, (Z0 + Z1) / 2]}>
          <B p={[p0, 0, -0.02]} s={[pw, 0.2, 0.04]} m={m} />
          <B p={[p0, 0.2, -0.01]} s={[pw, PUX - 0.26, 0.02]} m={m} />
          <Almofada x={p0 + 0.03} y={0.23} w={pw - 0.06} h={PUX - 0.32} e={0.02} m={m} />
          <B p={[p0, PUX - 0.06, -0.02]} s={[pw, 0.13, 0.04]} m={m} />
          <Vidro x={p0} y={PUX + 0.07} w={pw} h={ALT - AR - (PUX + 0.07)} e={0.04} m={m} v={v} />
        </group>
        {/* a porta, na dobradiça junto à ombreira de x maior */}
        <group ref={pivo} position={[X1 - AR - 0.002, 0.006, ZF]} userData={MOVEL}>
          <Estatico>
            <Folha m={m} v={v} />
          </Estatico>
        </group>
      </Estatico>
    </group>
  )
}
