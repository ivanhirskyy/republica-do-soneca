// O stash do Soneca, na mesinha oval da garagem (ao lado do sofá velho): a lata de metal aberta com as ganzas já
// enroladas lá dentro (vê-se quantas há), o grinder, o saco de plástico com a erva (esvazia-se), o livrinho das
// mortalhas e a caixinha dos filtros. Acompanha o inventário.
import { useMemo } from 'react'
import * as THREE from 'three'
import { useInventario } from './PainelInventario'

/** em cima do tampo da mesinha */
const Y = 0.4725
const LUGARES_GANZAS = 5

export function Stash() {
  const inv = useInventario()
  const m = useMemo(
    () => ({
      lata: new THREE.MeshStandardMaterial({ color: '#2d4f6e', roughness: 0.38, metalness: 0.65 }),
      lataDentro: new THREE.MeshStandardMaterial({ color: '#b9b6ad', roughness: 0.3, metalness: 0.8 }),
      rebordo: new THREE.MeshStandardMaterial({ color: '#d0b25a', roughness: 0.3, metalness: 0.8 }),
      papel: new THREE.MeshStandardMaterial({ color: '#a9a69d', roughness: 0.55, transparent: true, opacity: 0.92 }),
      filtro: new THREE.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.75 }),
      ponta: new THREE.MeshStandardMaterial({ color: '#8f8b82', roughness: 0.7 }),
      grinder: new THREE.MeshStandardMaterial({ color: '#a7adb3', roughness: 0.28, metalness: 0.85 }),
      grinderTopo: new THREE.MeshStandardMaterial({ color: '#7c838a', roughness: 0.35, metalness: 0.85 }),
      saco: new THREE.MeshStandardMaterial({ color: '#e8eee8', roughness: 0.15, transparent: true, opacity: 0.35, depthWrite: false }),
      fecho: new THREE.MeshStandardMaterial({ color: '#4d79b8', roughness: 0.4 }),
      erva: new THREE.MeshStandardMaterial({ color: '#5d7a2c', roughness: 0.9 }),
      ervaClara: new THREE.MeshStandardMaterial({ color: '#7f9e3c', roughness: 0.9 }),
      mortalhas: new THREE.MeshStandardMaterial({ color: '#c7402d', roughness: 0.65 }),
      folhas: new THREE.MeshStandardMaterial({ color: '#e6e3da', roughness: 0.8 }),
      caixaFiltros: new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.7 }),
      riscaFiltros: new THREE.MeshStandardMaterial({ color: '#2f8a7a', roughness: 0.6 }),
    }),
    [],
  )
  const g = useMemo(
    () => ({
      papel: new THREE.CylinderGeometry(0.0062, 0.0052, 0.074, 10),
      filtro: new THREE.CylinderGeometry(0.0049, 0.0049, 0.018, 10),
      ponta: new THREE.ConeGeometry(0.0064, 0.01, 10),
      bolinha: new THREE.IcosahedronGeometry(1, 0),
    }),
    [],
  )
  const n = Math.min(LUGARES_GANZAS, inv.ganzas.length)
  // os montinhos de erva no saco: vão desaparecendo com a erva (10 g = cheio)
  const cheio = THREE.MathUtils.clamp(inv.erva / 10, 0, 1)
  const montes = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        x: ((i * 37) % 7) / 7 - 0.5,
        z: ((i * 53) % 9) / 9 - 0.5,
        r: 0.009 + ((i * 29) % 5) * 0.0018,
        claro: i % 3 === 0,
      })),
    [],
  )
  const visiveis = Math.round(cheio * montes.length)

  return (
    <group position={[14.55, Y, 5.86]}>
      {/* a lata (comprida ao longo da mesa), aberta, com a tampa para trás encostada */}
      <group>
        <mesh position={[0, 0.0005, 0]} material={m.lataDentro} receiveShadow>
          <boxGeometry args={[0.104, 0.001, 0.164]} />
        </mesh>
        {/* as paredes */}
        {(
          [
            [0.0525, 0, 0.005, 0.17],
            [-0.0525, 0, 0.005, 0.17],
            [0, 0.0825, 0.11, 0.005],
            [0, -0.0825, 0.11, 0.005],
          ] as const
        ).map(([x, z, sx, sz], i) => (
          <mesh key={i} position={[x, 0.0165, z]} material={m.lata} castShadow>
            <boxGeometry args={[sx, 0.033, sz]} />
          </mesh>
        ))}
        {/* o rebordo dourado à volta da boca */}
        {(
          [
            [0.0535, 0, 0.007, 0.174],
            [-0.0535, 0, 0.007, 0.174],
            [0, 0.0835, 0.114, 0.007],
            [0, -0.0835, 0.114, 0.007],
          ] as const
        ).map(([x, z, sx, sz], i) => (
          <mesh key={i} position={[x, 0.0335, z]} material={m.rebordo}>
            <boxGeometry args={[sx, 0.002, sz]} />
          </mesh>
        ))}
        {/* a tampa: dobradiça do lado de lá (longe do sofá), aberta para trás e um nada inclinada */}
        <group position={[-0.056, 0.034, 0]} rotation-z={1.95}>
          <mesh position={[0.057, 0.004, 0]} material={m.lata} castShadow>
            <boxGeometry args={[0.114, 0.008, 0.174]} />
          </mesh>
          <mesh position={[0.057, 0.0085, 0]} material={m.lataDentro}>
            <boxGeometry args={[0.07, 0.001, 0.11]} />
          </mesh>
        </group>
        {/* as ganzas lá dentro, deitadas lado a lado (filtro todos para o mesmo lado) */}
        {Array.from({ length: n }, (_, i) => {
          const x = 0.034 - i * 0.017
          const torta = inv.ganzas[i] === 'torta'
          return (
            <group key={i} position={[x, 0.0075, -0.002 + (i % 2) * 0.004]} rotation={[Math.PI / 2, 0, torta ? 0.09 : (i - 2) * 0.015]}>
              <mesh position-y={0.006} geometry={g.papel} material={m.papel} castShadow />
              <mesh position-y={-0.04} geometry={g.filtro} material={m.filtro} />
              <mesh position-y={0.048} geometry={g.ponta} material={m.ponta} />
            </group>
          )
        })}
      </group>

      {/* o grinder de metal, fechado, ao lado da lata */}
      <group position={[0.07, 0, 0.215]}>
        <mesh position-y={0.012} material={m.grinder} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.024, 24]} />
        </mesh>
        <mesh position-y={0.0285} material={m.grinderTopo} castShadow>
          <cylinderGeometry args={[0.031, 0.031, 0.009, 24]} />
        </mesh>
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 0.031, 0.0285, Math.sin(a) * 0.031]} rotation-y={-a} material={m.grinderTopo}>
              <boxGeometry args={[0.003, 0.009, 0.004]} />
            </mesh>
          )
        })}
      </group>

      {/* o saco de plástico com a erva (fecho azul); deitado, meio amarrotado */}
      <group position={[-0.1, 0, 0.27]} rotation-y={0.35}>
        <mesh position-y={0.011} material={m.saco}>
          <boxGeometry args={[0.085, 0.022, 0.1]} />
        </mesh>
        <mesh position={[0, 0.012, -0.046]} material={m.fecho}>
          <boxGeometry args={[0.087, 0.004, 0.005]} />
        </mesh>
        {montes.slice(0, visiveis).map((b, i) => (
          <mesh key={i} position={[b.x * 0.06, b.r * 0.8, b.z * 0.07 + 0.005]} scale={[b.r, b.r * 0.75, b.r]} geometry={g.bolinha} material={b.claro ? m.ervaClara : m.erva} />
        ))}
      </group>

      {/* o livrinho das mortalhas (com a folha de cima a espreitar) e a caixinha dos filtros */}
      {inv.mortalhas > 0 && (
        <group position={[-0.115, 0, -0.13]} rotation-y={-0.25}>
          <mesh position-y={0.003} material={m.mortalhas} castShadow>
            <boxGeometry args={[0.035, 0.006, 0.07]} />
          </mesh>
          <mesh position={[0.012, 0.0062, 0]} material={m.folhas}>
            <boxGeometry args={[0.012, 0.0006, 0.066]} />
          </mesh>
        </group>
      )}
      {inv.filtros > 0 && (
        <group position={[-0.12, 0, 0.02]} rotation-y={0.5}>
          <mesh position-y={0.007} material={m.caixaFiltros} castShadow>
            <boxGeometry args={[0.03, 0.014, 0.052]} />
          </mesh>
          <mesh position={[0, 0.0142, 0]} material={m.riscaFiltros}>
            <boxGeometry args={[0.031, 0.0006, 0.018]} />
          </mesh>
        </group>
      )}
    </group>
  )
}
