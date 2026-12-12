// Sala (foto sala_tv): móvel de cubos com a TV, mesinha de centro de mogno com naperons, e o canto das plantas
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { B, mat, rnd, textura, type V3 } from './pecas'
import { MOVEL } from './estatico'
import { Espada, Filodendro, Jiboia, Miuda, SuporteAlto, SuporteRedondo } from './Plantas'

/** móvel baixo de cubos (2 × 4) encostado à parede do quarto da mãe, com a TV em cima; frente virada para -x */
export function MovelTV() {
  const [x0, x1, z0, z1, H] = [5.95, 6.34, 6.36, 7.86, 0.76]
  const pinho = useMemo(() => {
    const t = textura(256, (c, n) => {
      c.fillStyle = '#c8ad84'
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 70; k++) {
        c.strokeStyle = `rgba(${Math.random() < 0.5 ? '120,85,50' : '235,215,180'},${rnd(0.15, 0.35)})`
        c.lineWidth = rnd(0.5, 1.5)
        const y = rnd(0, n)
        c.beginPath()
        c.moveTo(0, y)
        c.bezierCurveTo(n / 3, y + rnd(-5, 5), (2 * n) / 3, y + rnd(-5, 5), n, y)
        c.stroke()
      }
    })
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 })
  }, [])
  const branco = mat('#f4f3ef', 0.45)
  const E = 0.03
  const col = (z1 - z0 - 2 * E) / 4
  const meio = 0.37
  const preto = mat('#121214', 0.35)
  return (
    <group>
      {/* caixa: tampo, base e ilhargas de madeira clara; prateleira do meio e divisórias brancas */}
      <B p={[x0, H - E, z0]} s={[x1 - x0, E, z1 - z0]} m={pinho} />
      <B p={[x0, 0, z0]} s={[x1 - x0, E, z1 - z0]} m={pinho} />
      <B p={[x0, 0, z0]} s={[x1 - x0, H, E]} m={pinho} />
      <B p={[x0, 0, z1 - E]} s={[x1 - x0, H, E]} m={pinho} />
      <B p={[x0, meio, z0 + E]} s={[x1 - x0, 0.018, z1 - z0 - 2 * E]} m={branco} />
      {[1, 2, 3].map((k) => (
        <B key={k} p={[x0, E, z0 + E + k * col - 0.008]} s={[x1 - x0, H - 2 * E, 0.016]} m={branco} />
      ))}
      {/* nos cubos de cima: manjericão, espada-de-são-jorge, jiboia pequena e um cesto */}
      <Miuda p={[6.15, meio + 0.018, z0 + E + col * 0.5]} />
      <Espada p={[6.15, meio + 0.018, z0 + E + col * 1.5]} />
      <Jiboia p={[6.15, meio + 0.018, z0 + E + col * 2.5]} r={0.075} h={0.11} cair={0.12} ramos={4} />
      <B p={[6.02, meio + 0.018, z0 + E + col * 3 + 0.04]} s={[0.26, 0.18, col - 0.08]} m={mat('#a8865a', 0.9)} />
      {/* em baixo: livros deitados, uma caixa e revistas */}
      {['#7a2a22', '#24456b', '#c9b27a', '#3d5a3a'].map((c, i) => (
        <B key={c} p={[6.02, E + i * 0.035, z0 + E + 0.04]} s={[0.24, 0.033, 0.2 - i * 0.015]} m={mat(c, 0.7)} />
      ))}
      <B p={[6.0, E, z0 + E + col + 0.03]} s={[0.3, 0.22, col - 0.06]} m={mat('#e8e2d4', 0.8)} />
      <B p={[6.04, E, z0 + E + col * 3 + 0.05]} s={[0.22, 0.05, col - 0.1]} m={mat('#c7c2b8', 0.6)} />
      {/* TV de 40" com pé, ao centro do móvel, quase encostada à parede */}
      <B p={[6.1, H, 6.95]} s={[0.2, 0.014, 0.32]} m={preto} />
      <B p={[6.19, H + 0.014, 7.08]} s={[0.04, 0.07, 0.06]} m={preto} />
      <B p={[6.17, H + 0.07, 6.65]} s={[0.075, 0.56, 0.92]} m={mat('#17171a', 0.3, { clearcoat: 0.6 })} />
      <B p={[6.166, H + 0.1, 6.675]} s={[0.006, 0.5, 0.87]} m={mat('#060708', 0.08, { clearcoat: 1 })} />
      <B p={[6.165, H + 0.078, 7.085]} s={[0.004, 0.012, 0.05]} m={mat('#9a9ca0', 0.3, { metalness: 0.8 })} />
      {/* em cima: filodendro, caixa preta, frasco laranja e o ambientador branco */}
      <Filodendro p={[6.12, H, 6.5]} />
      <B p={[6.25, H, 6.52]} s={[0.08, 0.17, 0.1]} m={preto} />
      <B p={[6.26, H, 6.66]} s={[0.07, 0.03, 0.14]} m={preto} />
      <mesh position={[6.06, H + 0.06, 6.64]} material={mat('#e8692a', 0.3, { clearcoat: 0.5 })}>
        <cylinderGeometry args={[0.025, 0.025, 0.12, 12]} />
      </mesh>
      <mesh position={[6.06, H + 0.13, 6.64]} material={mat('#f4f4f2', 0.4)}>
        <cylinderGeometry args={[0.012, 0.016, 0.03, 10]} />
      </mesh>
      <group position={[6.26, H, 7.8]}>
        <B p={[-0.045, 0, -0.04]} s={[0.09, 0.2, 0.08]} m={mat('#f5f5f3', 0.3)} />
        <B p={[-0.047, 0.11, -0.025]} s={[0.004, 0.05, 0.05]} m={mat('#c9ccd0', 0.3)} />
      </group>
    </group>
  )
}

/** contorno da mesinha: retângulo de cantos redondos com os lados compridos abaulados (em x/z, comprido em z) */
function contornoMesa(a: number, b: number) {
  const s = new THREE.Shape()
  const n = 8
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * Math.PI * 2
    const [c, si] = [Math.cos(t), Math.sin(t)]
    let x = a * Math.sign(c) * Math.abs(c) ** (2 / n)
    let z = b * Math.sign(si) * Math.abs(si) ** (2 / n)
    x *= 1 + 0.05 * Math.cos((Math.PI * z) / b)
    z *= 1 + 0.03 * Math.cos((Math.PI * x) / a)
    if (i === 0) s.moveTo(x, z)
    else s.lineTo(x, z)
  }
  return s
}

/** naperon de linho com bordado de flores e renda nas bordas */
function naperon() {
  return textura(512, (c, n) => {
    c.fillStyle = '#e9e1cd'
    c.fillRect(0, 0, n, n)
    c.fillStyle = 'rgba(160,140,110,0.18)'
    for (let y = 0; y < n; y += 3) c.fillRect(0, y, n, 1)
    // renda: furinhos à volta
    c.fillStyle = '#b8ab92'
    for (let k = 10; k < n - 10; k += 12)
      for (const [x, y] of [
        [k, 16],
        [k, n - 16],
        [16, k],
        [n - 16, k],
      ]) {
        c.beginPath()
        c.arc(x, y, 3, 0, 7)
        c.fill()
      }
    c.strokeStyle = '#c9bea8'
    c.lineWidth = 2
    c.strokeRect(28, 28, n - 56, n - 56)
    // raminhos bordados
    for (const [x, y] of [
      [n * 0.18, n * 0.5],
      [n * 0.82, n * 0.5],
      [n * 0.5, n * 0.2],
      [n * 0.5, n * 0.8],
    ]) {
      c.strokeStyle = '#7d9a5a'
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(x - 22, y + 10)
      c.quadraticCurveTo(x, y - 14, x + 22, y + 10)
      c.stroke()
      for (const [dx, cor] of [
        [-16, '#d98aa0'],
        [0, '#8fb0d9'],
        [16, '#d98aa0'],
      ] as const) {
        c.fillStyle = cor
        for (let p = 0; p < 5; p++) {
          c.beginPath()
          c.arc(x + dx + Math.cos(p * 1.26) * 5, y - 4 + Math.sin(p * 1.26) * 5, 3.5, 0, 7)
          c.fill()
        }
        c.fillStyle = '#e8c25a'
        c.beginPath()
        c.arc(x + dx, y - 4, 2.5, 0, 7)
        c.fill()
      }
    }
  })
}

/** chamas a dançar por cima do chouriço */
function Chamas({ p }: { p: V3 }) {
  const g = useRef<THREE.Group>(null)
  const luz = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    g.current?.children.forEach((c, i) => {
      const k = 0.75 + 0.35 * Math.sin(t * (9 + i * 3) + i * 2) + 0.15 * Math.sin(t * 23 + i)
      c.scale.set(1, k, 1)
      c.position.y = 0.05 * k
    })
    if (luz.current) luz.current.intensity = 0.5 + 0.2 * Math.sin(t * 17) + 0.1 * Math.sin(t * 31)
  })
  const fogo = mat('#ff9a2a', 0.9, { emissive: '#ff6a10', emissiveIntensity: 1.4, transparent: true, opacity: 0.85 })
  const miolo = mat('#ffd35a', 0.9, { emissive: '#ffc23a', emissiveIntensity: 1.6, transparent: true, opacity: 0.9 })
  return (
    <group position={p}>
      <group ref={g} userData={MOVEL}>
        {[-0.06, -0.02, 0.025, 0.065].map((z, i) => (
          <mesh key={z} position={[i % 2 ? 0.01 : -0.01, 0.05, z]} material={i % 2 ? miolo : fogo}>
            <coneGeometry args={[0.025 + (i % 2) * 0.008, 0.11 + (i % 3) * 0.03, 8]} />
          </mesh>
        ))}
      </group>
      <pointLight ref={luz} position={[0, 0.12, 0]} color="#ff8a3a" distance={1.6} decay={1.5} />
    </group>
  )
}

/** mesinha de centro de mogno: tampo abaulado com bordo redondo, saia, pés em coluna e prateleira em baixo */
export function MesinhaSala({ p }: { p: V3 }) {
  const [a, b] = [0.31, 0.57]
  const geo = useMemo(() => {
    const topo = new THREE.ExtrudeGeometry(contornoMesa(a, b), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.016, bevelSegments: 4, curveSegments: 4 })
    const saia = new THREE.ExtrudeGeometry(contornoMesa(a * 0.93, b * 0.95), { depth: 0.075, bevelEnabled: false })
    const friso = new THREE.ExtrudeGeometry(contornoMesa(a * 0.95, b * 0.965), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 2 })
    const prat = new THREE.ExtrudeGeometry(contornoMesa(a * 0.9, b * 0.92), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2 })
    const base = new THREE.ExtrudeGeometry(contornoMesa(a * 0.88, b * 0.9), { depth: 0.07, bevelEnabled: false })
    return { topo, saia, friso, prat, base }
  }, [])
  const mogno = useMemo(() => {
    const t = textura(256, (c, n) => {
      c.fillStyle = '#4a2214'
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 80; k++) {
        c.strokeStyle = `rgba(${Math.random() < 0.6 ? '30,10,5' : '120,55,30'},${rnd(0.15, 0.35)})`
        c.lineWidth = rnd(0.5, 2)
        const x = rnd(0, n)
        c.beginPath()
        c.moveTo(x, 0)
        c.bezierCurveTo(x + rnd(-10, 10), n / 3, x + rnd(-10, 10), (2 * n) / 3, x, n)
        c.stroke()
      }
    })
    t.repeat.set(3, 3)
    return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.25 })
  }, [])
  const escuro = mat('#2a120a', 0.35, { clearcoat: 0.6 })
  const pano = useMemo(() => new THREE.MeshStandardMaterial({ map: naperon(), roughness: 1 }), [])
  // camada horizontal: o ExtrudeGeometry sai em z e passa a y com a rotação
  const Camada = ({ g, y, m }: { g: THREE.BufferGeometry; y: number; m: THREE.Material }) => <mesh geometry={g} position-y={y} rotation-x={-Math.PI / 2} material={m} castShadow receiveShadow />
  const pes: [number, number][] = [
    [a * 0.78, b * 0.84],
    [-a * 0.78, b * 0.84],
    [a * 0.78, -b * 0.84],
    [-a * 0.78, -b * 0.84],
  ]
  const prato = useMemo(() => {
    const pts = [
      [0, 0],
      [0.06, 0],
      [0.1, 0.02],
      [0.115, 0.035],
      [0.11, 0.037],
      [0.095, 0.024],
      [0.055, 0.01],
      [0, 0.01],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(pts, 72)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const k = 1 + 0.07 * Math.cos(12 * Math.atan2(z, x)) * (y / 0.037)
      pos.setX(i, x * k)
      pos.setZ(i, z * k)
    }
    g.computeVertexNormals()
    const tx = textura(256, (c, n) => {
      c.fillStyle = '#f6f3ea'
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#2f5fa8'
      c.fillRect(0, n * 0.62, n, n * 0.1)
      for (let k = 0; k < 12; k++) {
        c.fillStyle = k % 2 ? '#e0b43a' : '#c94a5a'
        c.beginPath()
        c.arc((k + 0.5) * (n / 12), n * 0.3, 6, 0, 7)
        c.fill()
      }
    })
    return { g, m: new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide }) }
  }, [])
  const chourico = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, -0.09), new THREE.Vector3(0.025, 0.012, -0.03), new THREE.Vector3(0.02, 0.014, 0.04), new THREE.Vector3(-0.01, 0, 0.09)]), 20, 0.018, 8), [])
  const assador = useMemo(() => {
    const pts = [
      [0, 0],
      [0.07, 0],
      [0.1, 0.035],
      [0.105, 0.045],
      [0.095, 0.045],
      [0.085, 0.03],
      [0, 0.03],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 32)
  }, [])
  const barro = mat('#a4512e', 0.8)
  return (
    <group position={p}>
      <Camada g={geo.topo} y={0.412} m={mogno} />
      <Camada g={geo.friso} y={0.392} m={escuro} />
      <Camada g={geo.saia} y={0.32} m={mogno} />
      <Camada g={geo.prat} y={0.1} m={mogno} />
      <Camada g={geo.base} y={0.02} m={escuro} />
      {pes.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <B p={[-0.028, 0.1, -0.028]} s={[0.056, 0.23, 0.056]} m={mogno} />
          <B p={[-0.034, 0.27, -0.034]} s={[0.068, 0.03, 0.068]} m={escuro} />
          <B p={[-0.034, 0.12, -0.034]} s={[0.068, 0.025, 0.068]} m={escuro} />
          <B p={[-0.036, 0, -0.036]} s={[0.072, 0.03, 0.072]} m={escuro} />
        </group>
      ))}
      {/* naperon em cima ao comprido e outro na prateleira de baixo */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.457, 0.05]} material={pano} receiveShadow>
        <planeGeometry args={[0.38, 0.95]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.132, 0]} material={pano} receiveShadow>
        <planeGeometry args={[0.36, 0.72]} />
      </mesh>
      {/* em baixo: prato recortado de faiança e um bonequinho de loiça */}
      <mesh geometry={prato.g} material={prato.m} position={[0.02, 0.134, -0.14]} rotation-z={0.5} castShadow />
      <group position={[0.02, 0.134, 0.12]} rotation-y={-1.2}>
        <mesh position-y={0.04} scale={[0.8, 1, 0.65]} material={mat('#f6f4ee', 0.2, { clearcoat: 1 })}>
          <sphereGeometry args={[0.04, 16, 12]} />
        </mesh>
        <mesh position={[0, 0.092, 0.012]} material={mat('#f6f4ee', 0.2, { clearcoat: 1 })}>
          <sphereGeometry args={[0.026, 14, 10]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.014, 0.118, 0.01]} material={mat('#f6f4ee', 0.2, { clearcoat: 1 })}>
            <coneGeometry args={[0.008, 0.02, 6]} />
          </mesh>
        ))}
        {[
          [0.025, 0.05, 0.018, '#c94a6a'],
          [-0.02, 0.035, 0.022, '#5a8f4a'],
          [0.0, 0.06, 0.028, '#c94a6a'],
          [0.008, 0.095, 0.035, '#222'],
          [-0.008, 0.095, 0.035, '#222'],
        ].map(([x, y, z, c], i) => (
          <mesh key={i} position={[x as number, y as number, z as number]} material={mat(c as string, 0.4)}>
            <sphereGeometry args={[0.005, 6, 4]} />
          </mesh>
        ))}
      </group>
      {/* em cima: o assador de barro com o chouriço a arder, um copo de cerveja e um prato */}
      <group position={[-0.03, 0.459, -0.18]}>
        <mesh geometry={assador} scale={[0.7, 1, 1.3]} material={barro} castShadow />
        {[-0.06, -0.02, 0.02, 0.06].map((z) => (
          <B key={z} p={[-0.06, 0.03, z]} s={[0.12, 0.004, 0.006]} m={mat('#5a2a18', 0.8)} />
        ))}
        <mesh geometry={chourico} position-y={0.05} material={mat('#6e1d12', 0.45, { clearcoat: 0.4 })} castShadow />
        <Chamas p={[0, 0.06, 0]} />
      </group>
      <group position={[0.1, 0.459, 0.26]}>
        <mesh position-y={0.055} material={mat('#e9f0f2', 0.05, { transparent: true, opacity: 0.35 })}>
          <cylinderGeometry args={[0.032, 0.028, 0.11, 16, 1, true]} />
        </mesh>
        <mesh position-y={0.04} material={mat('#e3a72a', 0.15, { transparent: true, opacity: 0.85 })}>
          <cylinderGeometry args={[0.029, 0.027, 0.075, 16]} />
        </mesh>
        <mesh position-y={0.083} material={mat('#fbf6e8', 0.9)}>
          <cylinderGeometry args={[0.03, 0.029, 0.012, 16]} />
        </mesh>
      </group>
      <mesh position={[-0.05, 0.47, 0.12]} material={mat('#f4f6fa', 0.3)}>
        <cylinderGeometry args={[0.11, 0.09, 0.02, 24]} />
      </mesh>
      <mesh position={[-0.05, 0.471, 0.12]} material={mat('#3f72c4', 0.3)}>
        <cylinderGeometry args={[0.112, 0.112, 0.004, 24, 1, true]} />
      </mesh>
    </group>
  )
}

/** canto das plantas ao lado do móvel da TV: suporte alto no canto, bambu no suporte redondo, tomada na parede */
export function PlantasCanto() {
  return (
    <group>
      <SuporteAlto position={[6.1, 0, 5.2]} rotation-y={-Math.PI / 4} />
      <SuporteRedondo position={[6.15, 0, 5.98]} />
      <B p={[6.326, 0.27, 5.6]} s={[0.012, 0.08, 0.08]} m={mat('#f4f3ef', 0.4)} />
      <B p={[6.31, 0.29, 5.62]} s={[0.018, 0.04, 0.04]} m={mat('#e8e8e6', 0.4)} />
      <mesh position={[6.32, 0.14, 5.64]} material={mat('#f0f0ee', 0.5)}>
        <cylinderGeometry args={[0.003, 0.003, 0.28, 5]} />
      </mesh>
    </group>
  )
}
