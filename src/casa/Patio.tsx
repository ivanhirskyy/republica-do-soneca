// Lá fora: muros do pátio, portão para a rua, portão de chapa da garagem com a portinha, estendal e cadeira
import { useMemo } from 'react'
import * as THREE from 'three'

type V3 = [number, number, number]

function B({ p, s, m }: { p: V3; s: V3; m: THREE.Material }) {
  return (
    <mesh position={[p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]} material={m} castShadow receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  )
}

/** chapa ondulada clara, com escorridos de ferrugem em baixo */
function useChapa() {
  return useMemo(() => {
    const el = document.createElement('canvas')
    el.width = el.height = 256
    const c = el.getContext('2d')!
    for (let x = 0; x < 256; x++) {
      const v = 0.8 + 0.2 * Math.sin((x / 16) * Math.PI * 2)
      c.fillStyle = `rgb(${232 * v},${227 * v},${212 * v})`
      c.fillRect(x, 0, 1, 256)
    }
    for (let k = 0; k < 30; k++) {
      const x = Math.random() * 256
      const g = c.createLinearGradient(0, 256, 0, 120 + Math.random() * 100)
      g.addColorStop(0, 'rgba(120,70,35,0.35)')
      g.addColorStop(1, 'rgba(120,70,35,0)')
      c.fillStyle = g
      c.fillRect(x, 0, 1 + Math.random() * 3, 256)
    }
    const t = new THREE.CanvasTexture(el)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }, [])
}

function Chapa({ x0, x1, alt }: { x0: number; x1: number; alt: number }) {
  const tex = useChapa()
  const m = useMemo(() => {
    const t = tex.clone()
    t.needsUpdate = true
    t.repeat.set((x1 - x0) / 1.0, 1)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })
  }, [tex, x0, x1])
  const aro = useMemo(() => new THREE.MeshStandardMaterial({ color: '#bdb9aa', roughness: 0.55 }), [])
  return (
    <group>
      <B p={[x0, 0.01, 9.87]} s={[x1 - x0, alt - 0.01, 0.04]} m={m} />
      <B p={[x0, alt - 0.05, 9.86]} s={[x1 - x0, 0.05, 0.06]} m={aro} />
      <B p={[x0, 0.01, 9.86]} s={[0.04, alt - 0.01, 0.06]} m={aro} />
      <B p={[x1 - 0.04, 0.01, 9.86]} s={[0.04, alt - 0.01, 0.06]} m={aro} />
    </group>
  )
}

export function Patio() {
  const muro = useMemo(() => new THREE.MeshStandardMaterial({ color: '#80858b', roughness: 0.95 }), [])
  const branco = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f1f1ec', roughness: 0.5 }), [])
  const verde = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f8a5a', roughness: 0.45 }), [])
  const viga = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d1e20', roughness: 0.6 }), [])
  const pilar = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eeeeea', roughness: 0.9 }), [])
  const vermelho = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b3262b', roughness: 0.5 }), [])
  const corda = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.8 }), [])
  const molas = ['#3fae6a', '#e0884a', '#4a90d9', '#e05a8a', '#f2c94c']
  return (
    <group>
      {/* muros cinzentos à volta do pátio */}
      <B p={[-0.15, 0, -1.05]} s={[12.2, 2.0, 0.15]} m={muro} />
      <B p={[-0.15, 0, -0.9]} s={[0.15, 2.0, 1.6]} m={muro} />
      {/* muro baixo com a cerca de madeira branca por cima, ao pé dos arrumos */}
      <B p={[11.88, 0, -1.05]} s={[0.14, 1.2, 2.75]} m={muro} />
      {[1.32, 1.72].map((y) => (
        <B key={y} p={[11.9, y, -1.05]} s={[0.04, 0.06, 2.75]} m={branco} />
      ))}
      {Array.from({ length: 18 }, (_, i) => (
        <group key={i}>
          <B p={[11.94, 1.2, -1.0 + i * 0.15]} s={[0.025, 0.72, 0.09]} m={branco} />
          <mesh position={[11.9525, 1.95, -0.955 + i * 0.15]} rotation-y={Math.PI / 4} material={branco}>
            <coneGeometry args={[0.064, 0.1, 4]} />
          </mesh>
        </group>
      ))}
      {/* portão branco para a rua, entre pilares */}
      <B p={[10.61, 0, 9.8]} s={[0.2, 2.0, 0.2]} m={muro} />
      <B p={[11.59, 0, 9.8]} s={[0.2, 2.0, 0.2]} m={muro} />
      {/* capas brancas dos pilares e losango na almofada de baixo do portão */}
      {[10.58, 11.56].map((x) => (
        <B key={x} p={[x, 2.0, 9.77]} s={[0.26, 0.06, 0.26]} m={branco} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[11.2 + [0.11, 0.11, -0.11, -0.11][i], 0.42 + [0.11, -0.11, -0.11, 0.11][i], 9.91]} rotation-z={(i % 2 ? 1 : -1) * Math.PI / 4} material={muro}>
          <boxGeometry args={[0.31, 0.012, 0.005]} />
        </mesh>
      ))}
      <group>
        <B p={[10.83, 0.04, 9.88]} s={[0.74, 0.05, 0.04]} m={branco} />
        <B p={[10.83, 1.75, 9.88]} s={[0.74, 0.05, 0.04]} m={branco} />
        <B p={[10.83, 0.75, 9.88]} s={[0.74, 0.04, 0.04]} m={branco} />
        <B p={[10.83, 0.04, 9.88]} s={[0.04, 1.76, 0.04]} m={branco} />
        <B p={[11.53, 0.04, 9.88]} s={[0.04, 1.76, 0.04]} m={branco} />
        <B p={[10.87, 0.09, 9.895]} s={[0.66, 0.66, 0.01]} m={branco} />
        {Array.from({ length: 6 }, (_, i) => (
          <B key={i} p={[10.93 + i * 0.1, 0.79, 9.89]} s={[0.02, 0.96, 0.02]} m={branco} />
        ))}
        <mesh position={[11.2, 1.27, 9.9]} material={branco}>
          <torusGeometry args={[0.14, 0.015, 6, 20]} />
        </mesh>
      </group>
      {/* portão de chapa da garagem e a portinha ao lado */}
      {/* vista de dentro: portinha à esquerda, portão de duas folhas, viga preta por cima; pilar branco à direita */}
      <Chapa x0={12.95} x1={15.05} alt={2.0} />
      <Chapa x0={15.05} x1={15.95} alt={2.0} />
      <B p={[13.99, 0.02, 9.84]} s={[0.012, 1.96, 0.01]} m={muro} />
      <B p={[12.95, 2.0, 9.7]} s={[3.0, 0.1, 0.1]} m={viga} />
      <B p={[12.6, 0, 9.56]} s={[0.35, 2.25, 0.24]} m={pilar} />
      {/* estendal de roupa dobrável encostado ao pilar */}
      <group position={[13.25, 0, 9.2]}>
        {[0, 0.55].map((x) => (
          <B key={x} p={[x, 0, 0]} s={[0.02, 1.3, 0.02]} m={vermelho} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <B key={i} p={[0, 0.7 + i * 0.07, 0]} s={[0.57, 0.008, 0.008]} m={pilar} />
        ))}
      </group>
      {/* estendal ao longo das traseiras, com molas */}
      <mesh position={[5.5, 1.95, -0.15]} rotation-z={Math.PI / 2} material={corda}>
        <cylinderGeometry args={[0.005, 0.005, 8, 4]} />
      </mesh>
      {[1.5, 9.5].map((x) => (
        <B key={x} p={[x - 0.02, 1.9, -0.9]} s={[0.04, 0.06, 0.78]} m={muro} />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} position={[2.2 + i * 0.5 + (i % 3) * 0.07, 1.93, -0.15]} material={new THREE.MeshStandardMaterial({ color: molas[i % molas.length], roughness: 0.5 })}>
          <boxGeometry args={[0.015, 0.07, 0.012]} />
        </mesh>
      ))}
      {/* cadeira de plástico verde ao fundo */}
      <group position={[1.1, 0, -0.2]} rotation-y={0.5}>
        <B p={[-0.22, 0.42, -0.22]} s={[0.44, 0.04, 0.44]} m={verde} />
        <mesh position={[0, 0.66, 0.2]} rotation-x={-0.18} material={verde} castShadow>
          <boxGeometry args={[0.44, 0.42, 0.03]} />
        </mesh>
        {[
          [-0.2, -0.2],
          [0.18, -0.2],
          [-0.2, 0.18],
          [0.18, 0.18],
        ].map(([x, z]) => (
          <B key={`${x}${z}`} p={[x, 0, z]} s={[0.03, 0.42, 0.03]} m={verde} />
        ))}
        <B p={[-0.23, 0.55, -0.2]} s={[0.03, 0.03, 0.4]} m={verde} />
        <B p={[0.2, 0.55, -0.2]} s={[0.03, 0.03, 0.4]} m={verde} />
      </group>
    </group>
  )
}

/** muros, portões e cadeira (x0, z0, x1, z1) */
export const COLISOES_PATIO: (readonly [number, number, number, number])[] = [
  [-0.15, -1.05, 12.05, -0.9],
  [-0.15, -0.9, 0, 0.7],
  [11.88, -1.05, 12.02, 1.8],
  [10.5, 9.8, 11.9, 10.0],
  [12.95, 9.8, 15.95, 10.0],
  [12.6, 9.56, 12.95, 9.8],
  [0.85, -0.45, 1.35, 0.05],
]
