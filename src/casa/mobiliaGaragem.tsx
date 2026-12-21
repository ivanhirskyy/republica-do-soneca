// A garagem: a zona de convívio (sofá, mesinha, bancos), o armário e a arca frigorífica.
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat } from './pecas'
import { Sofa, useTexturas } from './mobiliaComum'

/** garagem: zona de convívio com sofá, mesinha e bancos; armário e arca frigorífica do lado do pátio */
export function Garagem() {
  const tx = useTexturas()
  const madeira = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.madeira, roughness: 0.55 }), [tx])
  const arca = mat('#f2f2ee', 0.35)
  const metal = mat('#8d8a84', 0.4, { metalness: 0.6 })
  const armario = mat('#7c6a55', 0.7)
  return (
    <group>
      {/* armário */}
      <B p={[12.02, 0, 5.5]} s={[0.6, 1.9, 1.15]} m={armario} />
      <B p={[12.615, 0.05, 6.07]} s={[0.01, 1.8, 0.012]} m={mat('#3d3227', 0.8)} />
      {[5.98, 6.16].map((z) => (
        <B key={z} p={[12.62, 0.95, z]} s={[0.025, 0.15, 0.02]} m={metal} />
      ))}
      {/* arca frigorífica */}
      <B p={[12.02, 0.05, 6.75]} s={[0.68, 0.8, 1.1]} m={arca} />
      <B p={[12.02, 0.85, 6.75]} s={[0.68, 0.05, 1.1]} m={mat('#e9e9e4', 0.3)} />
      <B p={[12.02, 0, 6.77]} s={[0.66, 0.05, 1.06]} m={mat('#55575a', 0.6)} />
      <B p={[12.7, 0.7, 7.15]} s={[0.03, 0.04, 0.3]} m={mat('#9a9a96', 0.4)} />
      {/* mesinha oval com pé central */}
      <mesh position={[14.4, 0.45, 6.3]} scale={[0.4, 1, 0.8]} material={madeira} castShadow receiveShadow>
        <cylinderGeometry args={[1, 1, 0.045, 40]} />
      </mesh>
      <mesh position={[14.4, 0.22, 6.3]} material={madeira} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 0.44, 12]} />
      </mesh>
      <mesh position={[14.4, 0.015, 6.3]} scale={[0.25, 1, 0.45]} material={madeira}>
        <cylinderGeometry args={[1, 1, 0.03, 24]} />
      </mesh>
      <mesh position={[14.3, 0.58, 6.0]} material={mat('#3a6b2a', 0.15, { transparent: true, opacity: 0.8 })}>
        <cylinderGeometry args={[0.035, 0.035, 0.22, 12]} />
      </mesh>
      <mesh position={[14.5, 0.53, 6.6]} material={mat('#c9a227', 0.3, { metalness: 0.5 })}>
        <cylinderGeometry args={[0.033, 0.033, 0.12, 12]} />
      </mesh>
      {/* bancos redondos */}
      {[
        [14.15, 5.28],
        [13.7, 6.2],
      ].map(([x, z]) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.44, 0]} material={mat('#3b3b3e', 0.6)} castShadow>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 20]} />
          </mesh>
          {[0, 2.1, 4.2].map((a) => (
            <mesh key={a} position={[Math.cos(a) * 0.11, 0.21, Math.sin(a) * 0.11]} material={metal}>
              <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* sofá velho encostado à parede do fundo, virado para a mesinha */}
      <Sofa comp={2.3} m={mat('#5a4032', 0.85)} m2={mat('#4a3328', 0.85)} position={[15.99, 0, 7.15]} rotation-y={Math.PI} />
    </group>
  )
}
