// Portões da frente, como na foto da rua: o portão de ferro branco do pátio (almofada lisa com losango em
// relevo em baixo, três colunas de losangos e cruzes em cima, remate em arco com volutas e flor ao meio) e o
// portão de chapa branca da garagem por fora (duas folhas e a portinha: almofadas lisas em cima, travessa dupla
// e chapa canelada em baixo); o recanto de muro mais baixo entre o portão do pátio e a garagem e a soleira de
// cimento à frente da garagem.
import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { B, mat, textura, type V3 } from './pecas'
import { FACE, PASSEIO, RAMPA } from './rua'

/** barra quadrada entre dois pontos (no plano do portão: x, y; z fixo) */
function barra(a: [number, number], b: [number, number], e: number, z = 0) {
  const d = new THREE.Vector2(b[0] - a[0], b[1] - a[1])
  const g = new THREE.BoxGeometry(e, d.length() + e * 0.6, e)
  g.rotateZ(-Math.atan2(d.x, d.y))
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z)
  return g
}

/** linha poligonal fechada de barras */
function poligono(pts: [number, number][], e: number) {
  return pts.map((p, i) => barra(p, pts[(i + 1) % pts.length], e))
}

/** ferro redondo ao longo de uma curva */
function tubo(pts: V3[], r: number) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.max(8, pts.length * 3), r, 6, false)
}

/** voluta: espiral que abre a partir do centro (cx, cy), `voltas` voltas, raio até r, a começar no ângulo a0 */
function voluta(cx: number, cy: number, r: number, a0: number, voltas: number, sentido: 1 | -1): V3[] {
  const pts: V3[] = []
  const n = Math.round(voltas * 24)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = a0 + sentido * t * voltas * Math.PI * 2
    const rr = r * (0.2 + 0.8 * t)
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 0])
  }
  return pts
}

/** o portão do pátio (origem no canto de baixo à esquerda, virado para +z) */
function portaoPatioGeo(W: number, H: number) {
  const gs: THREE.BufferGeometry[] = []
  const e = 0.035
  // aro e travessa do meio
  gs.push(barra([0, 0], [0, H], e), barra([W, 0], [W, H], e), barra([0, 0], [W, 0], e), barra([0, H], [W, H], e), barra([0, 0.86], [W, 0.86], e))
  // três colunas: varão ao alto, losango comprido em cima, cruz ao meio, losango em baixo
  for (const u of [W * 0.23, W / 2, W * 0.77]) {
    gs.push(barra([u, 0.86], [u, H], 0.016))
    gs.push(
      ...poligono(
        [
          [u, 1.4],
          [u + 0.055, 1.47],
          [u + 0.055, 1.65],
          [u, 1.72],
          [u - 0.055, 1.65],
          [u - 0.055, 1.47],
        ],
        0.014,
      ),
    )
    gs.push(barra([u - 0.05, 1.3], [u + 0.05, 1.4], 0.014), barra([u + 0.05, 1.3], [u - 0.05, 1.4], 0.014))
    gs.push(
      ...poligono(
        [
          [u, 0.99],
          [u + 0.05, 1.06],
          [u + 0.05, 1.23],
          [u, 1.3],
          [u - 0.05, 1.23],
          [u - 0.05, 1.06],
        ],
        0.014,
      ),
    )
  }
  // remate em arco por cima, com uma voluta em cada ponta e a flor ao meio
  const arco: V3[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    arco.push([W * t, H + 0.2 * Math.sin(Math.PI * t), 0])
  }
  gs.push(tubo(arco, 0.009))
  gs.push(tubo(voluta(0.16, H + 0.075, 0.06, Math.PI, 1.2, -1), 0.007))
  gs.push(tubo(voluta(W - 0.16, H + 0.075, 0.06, 0, 1.2, 1), 0.007))
  gs.push(tubo([[0.04, H, 0], [0.1, H + 0.02, 0], [0.16, H + 0.015, 0]], 0.007), tubo([[W - 0.04, H, 0], [W - 0.1, H + 0.02, 0], [W - 0.16, H + 0.015, 0]], 0.007))
  gs.push(barra([W / 2, H], [W / 2, H + 0.3], 0.014))
  gs.push(tubo(voluta(W / 2 - 0.045, H + 0.26, 0.035, 0, 1, 1), 0.006), tubo(voluta(W / 2 + 0.045, H + 0.26, 0.035, Math.PI, 1, -1), 0.006))
  const flor = new THREE.SphereGeometry(0.022, 10, 8)
  flor.scale(1, 1.5, 1)
  flor.translate(W / 2, H + 0.32, 0)
  gs.push(flor)
  return mergeGeometries(gs.map((g) => g.toNonIndexed()))
}

/** losango em relevo (para a almofada de baixo) */
function losangoGeo(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(0, h / 2)
  s.lineTo(w / 2, 0)
  s.lineTo(0, -h / 2)
  s.closePath()
  const furo = new THREE.Path()
  const k = 0.82
  furo.moveTo(-(w / 2) * k, 0)
  furo.lineTo(0, -(h / 2) * k)
  furo.lineTo((w / 2) * k, 0)
  furo.lineTo(0, (h / 2) * k)
  furo.closePath()
  s.holes.push(furo)
  return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 })
}

function PortaoPatio({ x0, x1, z }: { x0: number; x1: number; z: number }) {
  const W = x1 - x0
  const H = 1.78
  const { ferro, losango } = useMemo(() => ({ ferro: portaoPatioGeo(W, H), losango: losangoGeo(0.48, 0.34) }), [W])
  const branco = mat('#f3f3f0', 0.45, { clearcoat: 0.4 })
  return (
    <group position={[x0, 0.04, z]}>
      <mesh geometry={ferro} material={branco} castShadow />
      {/* almofada de chapa lisa em baixo, com o losango dos dois lados */}
      <B p={[0.02, 0.02, -0.006]} s={[W - 0.04, 0.83, 0.012]} m={branco} />
      <mesh geometry={losango} position={[W / 2, 0.43, 0.006]} material={branco} castShadow />
      <mesh geometry={losango} position={[W / 2, 0.43, -0.006]} rotation-y={Math.PI} material={branco} />
      {/* fechadura e puxador */}
      <B p={[W - 0.08, 0.92, 0.015]} s={[0.05, 0.12, 0.012]} m={mat('#d9dad6', 0.4)} />
      <mesh position={[W - 0.06, 0.98, 0.04]} rotation-x={Math.PI / 2} material={mat('#c9cbce', 0.3, { metalness: 0.8 })}>
        <cylinderGeometry args={[0.009, 0.009, 0.05, 8]} />
      </mesh>
    </group>
  )
}

/** chapa canelada branca (caneluras ao alto) */
let texCanelada: THREE.Texture | null = null
function canelada() {
  if (!texCanelada)
    texCanelada = textura(64, (c, n) => {
      const g = c.createLinearGradient(0, 0, n, 0)
      g.addColorStop(0, '#c9c9c3')
      g.addColorStop(0.3, '#f6f6f2')
      g.addColorStop(0.55, '#ffffff')
      g.addColorStop(0.8, '#dcdcd6')
      g.addColorStop(1, '#c4c4be')
      c.fillStyle = g
      c.fillRect(0, 0, n, n)
    })
  return texCanelada
}

/** uma folha do portão da garagem por fora: aro, almofadas lisas em cima com junta ao meio, travessa dupla e
 *  chapa canelada em baixo */
function Folha({ x0, x1, z, alt, colunas, puxador }: { x0: number; x1: number; z: number; alt: number; colunas: number; puxador?: 'esq' | 'dir' }) {
  const w = x1 - x0
  const can = useMemo(() => {
    const t = canelada().clone()
    t.needsUpdate = true
    t.repeat.set(w / 0.055, 1)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.15 })
  }, [w])
  const liso = mat('#f4f4f0', 0.4, { clearcoat: 0.3 })
  const aro = mat('#ecece7', 0.45)
  const junta = mat('#b9bab5', 0.6)
  const [yb, yt] = [0.9, 1.0]
  const a = 0.05
  return (
    <group>
      <B p={[x0, 0.03, z]} s={[w, yb - 0.03, 0.006]} m={can} />
      <B p={[x0, yt, z]} s={[w, alt - yt, 0.006]} m={liso} />
      {/* aro e travessa dupla */}
      <B p={[x0, 0.02, z]} s={[a, alt - 0.02, 0.025]} m={aro} />
      <B p={[x1 - a, 0.02, z]} s={[a, alt - 0.02, 0.025]} m={aro} />
      <B p={[x0, alt - a, z]} s={[w, a, 0.025]} m={aro} />
      <B p={[x0, 0.02, z]} s={[w, 0.04, 0.025]} m={aro} />
      <B p={[x0, yb - 0.02, z]} s={[w, 0.04, 0.022]} m={aro} />
      <B p={[x0, yt - 0.02, z]} s={[w, 0.04, 0.022]} m={aro} />
      <B p={[x0, yb + 0.02, z]} s={[w, yt - yb - 0.04, 0.008]} m={junta} />
      {/* juntas ao alto das almofadas de cima */}
      {Array.from({ length: colunas - 1 }, (_, i) => (
        <B key={i} p={[x0 + (w * (i + 1)) / colunas - 0.004, yt + 0.02, z + 0.006]} s={[0.008, alt - yt - a - 0.02, 0.006]} m={junta} />
      ))}
      {puxador && (
        <group position={[puxador === 'dir' ? x1 - 0.1 : x0 + 0.1, 1.0, z + 0.025]}>
          <B p={[-0.02, -0.08, 0]} s={[0.04, 0.16, 0.008]} m={mat('#c6c8cb', 0.35, { metalness: 0.7 })} />
          <B p={[-0.06, 0.02, 0.008]} s={[0.08, 0.016, 0.022]} m={mat('#c6c8cb', 0.35, { metalness: 0.7 })} />
          <mesh position={[0, -0.04, 0.009]} rotation-x={Math.PI / 2} material={mat('#2a2b2d', 0.5)}>
            <cylinderGeometry args={[0.007, 0.007, 0.004, 10]} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/** soleira de cimento à frente do portão da garagem, a descer até à rua, com a grelha do escoamento */
function Soleira() {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(RAMPA.comp, PASSEIO)
    s.lineTo(0, PASSEIO)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: RAMPA.x1 - RAMPA.x0, bevelEnabled: false })
    g.rotateY(-Math.PI / 2)
    return g
  }, [])
  const inclin = Math.atan2(-PASSEIO, RAMPA.comp)
  return (
    <group>
      <mesh geometry={geo} position={[RAMPA.x1, 0, FACE]} material={mat('#a6a7a2', 0.95)} receiveShadow castShadow />
      <mesh position={[14.9, PASSEIO * 0.45 + 0.004, FACE + RAMPA.comp * 0.45]} rotation-x={-Math.PI / 2 + inclin} material={mat('#3a3a38', 0.7, { metalness: 0.4 })}>
        <planeGeometry args={[0.45, 0.2]} />
      </mesh>
    </group>
  )
}

export const Portoes = memo(function Portoes() {
  const fachada = mat('#8d959e', 0.95)
  const rodape = mat('#6a7179', 0.92)
  const z = 9.925
  return (
    <group>
      <PortaoPatio x0={10.82} x1={11.58} z={9.9} />
      {/* portão da garagem por fora: duas folhas e a portinha à direita */}
      <Folha x0={12.95} x1={14.0} z={z} alt={2.0} colunas={2} />
      <Folha x0={14.0} x1={15.05} z={z} alt={2.0} colunas={2} puxador="esq" />
      <Folha x0={15.05} x1={15.95} z={z} alt={2.0} colunas={2} puxador="esq" />
      {/* recanto entre o portão do pátio e a garagem: muro mais baixo à frente, a parede da garagem recuada */}
      <B p={[11.79, PASSEIO, 9.79]} s={[0.56, 1.25 - PASSEIO, 0.22]} m={fachada} />
      {/* soco mais grosso por baixo, com os dois tubos de escoamento */}
      <B p={[11.79, PASSEIO, FACE]} s={[1.16, 0.55, 0.07]} m={rodape} />
      {[12.25, 12.5].map((x) => (
        <mesh key={x} position={[x, PASSEIO + 0.1, FACE + 0.1]} rotation-x={Math.PI / 2 + 0.5} material={mat('#8c939b', 0.5)}>
          <cylinderGeometry args={[0.022, 0.022, 0.14, 10]} />
        </mesh>
      ))}
      <Soleira />
    </group>
  )
})

/** muro baixo do recanto */
export const COLISOES_PORTOES: (readonly number[])[] = [[11.79, 9.79, 12.35, 10.08, -1, 1.25]]
