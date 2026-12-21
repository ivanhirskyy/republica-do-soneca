// O nicho com prateleiras embutido na parede do pátio do quarto do Soneca.
import { useMemo } from 'react'
import * as THREE from 'three'
import { PE_DIREITO } from './planta'
import { B, mat, textura } from './pecas'

/** nicho com prateleiras embutido na parede do pátio do quarto (a parede fica mais grossa à volta) */
export function Nicho() {
  const reboco = useMemo(() => {
    const t = textura(256, (c, n) => {
      c.fillStyle = '#efdec0'
      c.fillRect(0, 0, n, n)
      const img = c.getImageData(0, 0, n, n)
      for (let i = 0; i < img.data.length; i += 4) {
        const r = (Math.random() - 0.5) * 7
        img.data[i] += r
        img.data[i + 1] += r
        img.data[i + 2] += r
      }
      c.putImageData(img, 0, 0)
    })
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 })
  }, [])
  const X = 10.09
  const E = 10.39 - X
  // o nicho fica a meio da parede do lado da garagem (foto quarto_ultrawide); o recheio foi feito para z 1,55–2,85
  const DZ = 0.63
  const FUNDO = 4.84 // face da parede do quarto da mãe
  const [z0, z1, y1] = [1.55 + DZ, 2.85 + DZ, 2.05]
  const livros = ['#1f2a44', '#2f6f9e', '#3b8fc7', '#4aa0d8', '#d9532b', '#c23b22', '#e0662f']
  const preto = mat('#151517', 0.5)
  const rodape = mat('#6b4421', 0.55)
  const madeira = mat('#b9824a', 0.45, { clearcoat: 0.5 })
  const escura = mat('#3b2414', 0.5)
  const prato = mat('#f1efe8', 0.35)
  const ketchup = mat('#b3150f', 0.25, { clearcoat: 0.6 })
  const molho = mat('#8e0d08', 0.1, { clearcoat: 1 })
  const prancha = useMemo(() => {
    const meio = new THREE.Shape()
    meio.moveTo(-0.1, -0.28)
    meio.lineTo(0.1, -0.28)
    meio.lineTo(0.1, 0.28)
    meio.lineTo(-0.1, 0.28)
    meio.closePath()
    const ponta = new THREE.Shape()
    ponta.moveTo(-0.1, 0)
    ponta.lineTo(0.1, 0)
    ponta.lineTo(0.1, 0.01)
    ponta.absarc(0, 0.01, 0.1, 0, Math.PI, false)
    ponta.closePath()
    const o = { depth: 0.014, bevelEnabled: false }
    return [new THREE.ExtrudeGeometry(meio, o), new THREE.ExtrudeGeometry(ponta, o)]
  }, [])
  return (
    <group>
      {/* parede engrossada à volta do nicho, que vai do chão até 2,05 m */}
      <B p={[X, y1, 0.81]} s={[E, PE_DIREITO - y1, FUNDO - 0.81]} m={reboco} />
      <B p={[X, 0, 0.81]} s={[E, y1, z0 - 0.81]} m={reboco} />
      <B p={[X, 0, z1]} s={[E, y1, FUNDO - z1]} m={reboco} />
      {/* prateleiras: chão, 0,5, 1,0 e 1,5 m */}
      <B p={[X, 0, z0]} s={[E, 0.05, z1 - z0]} m={reboco} />
      {[0.47, 0.97, 1.47].map((y) => (
        <B key={y} p={[X, y, z0]} s={[E, 0.03, z1 - z0]} m={reboco} />
      ))}
      <B p={[X - 0.015, 0, 0.81]} s={[0.015, 0.08, z0 - 0.81]} m={rodape} />
      <B p={[X - 0.015, 0, z1]} s={[0.015, 0.08, FUNDO - z1]} m={rodape} />
      <group position-z={DZ}>
      {/* prateleira de cima: livros, consola e comando */}
      {livros.map((c, i) => (
        <B key={c} p={[10.15, 1.5, z0 + 0.06 + i * 0.035]} s={[0.2, 0.24 - (i % 3) * 0.02, 0.032]} m={mat(c, 0.7)} />
      ))}
      <B p={[10.14, 1.5, 2.55]} s={[0.22, 0.06, 0.25]} m={mat('#d8d8d4', 0.5)} />
      <B p={[10.12, 1.5, 2.25]} s={[0.16, 0.03, 0.3]} m={preto} />
      <B p={[10.2, 1.5, 2.12]} s={[0.1, 0.04, 0.08]} m={mat('#2a8a4a', 0.5)} />
      {/* a 1 m: garrafas, jarro com sumo e copo à frente do skate */}
      <mesh position={[10.15, 1.15, 1.65]} material={mat('#5a1a14', 0.2, { transparent: true, opacity: 0.85 })}>
        <cylinderGeometry args={[0.04, 0.045, 0.3, 12]} />
      </mesh>
      <mesh position={[10.16, 1.1, 1.79]} material={mat('#c8243a', 0.15, { transparent: true, opacity: 0.75 })}>
        <cylinderGeometry args={[0.065, 0.06, 0.2, 16]} />
      </mesh>
      <mesh position={[10.15, 1.06, 1.93]} material={mat('#e3b23c', 0.1, { transparent: true, opacity: 0.8 })}>
        <cylinderGeometry args={[0.03, 0.028, 0.12, 12]} />
      </mesh>
      {/* o skate de lado, encostado à parede do fundo, rodas para fora; a prancha tem as pontas redondas e levantadas */}
      <group position={[10.285, 1.1, 1.99]} rotation-z={-Math.PI / 2}>
        <mesh geometry={prancha[0]} position={[0, 0.082, 0]} rotation-x={Math.PI / 2} material={preto} castShadow />
        {[0, Math.PI].map((r) => (
          <group key={r} rotation-y={r}>
            <group position={[0, 0.082, 0.28]} rotation-x={-0.22}>
              <mesh geometry={prancha[1]} rotation-x={Math.PI / 2} material={preto} castShadow />
            </group>
          </group>
        ))}
        {[-0.2, 0.2].map((z) => (
          <group key={z}>
            <B p={[-0.07, 0.045, z - 0.015]} s={[0.14, 0.02, 0.03]} m={mat('#9a9ea2', 0.3, { metalness: 0.7 })} />
            <B p={[-0.015, 0.06, z - 0.02]} s={[0.03, 0.015, 0.04]} m={mat('#9a9ea2', 0.3, { metalness: 0.7 })} />
            {[-0.075, 0.075].map((x) => (
              <mesh key={x} position={[x, 0.027, z]} rotation-z={Math.PI / 2} material={mat('#e9e2c8', 0.6)}>
                <cylinderGeometry args={[0.027, 0.027, 0.03, 14]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {/* ao lado do skate: a pilha de pratos sujos com restos e um garfo */}
      <group position={[10.23, 1.0, 2.64]}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[(i % 2) * 0.01, 0.01 + i * 0.022, (i % 3) * 0.008]} material={prato} castShadow>
            <cylinderGeometry args={[0.12, 0.1, 0.018, 24]} />
          </mesh>
        ))}
        {[
          [0.03, 0.02, '#a0521d'],
          [-0.04, -0.03, '#d9a441'],
          [0.0, 0.05, '#7a3b16'],
          [-0.02, 0.04, '#c96a2a'],
        ].map(([x, z, c]) => (
          <mesh key={c as string} position={[x as number, 0.175, z as number]} scale={[1, 0.4, 1]} material={mat(c as string, 0.8)}>
            <sphereGeometry args={[0.03, 8, 6]} />
          </mesh>
        ))}
        <B p={[-0.08, 0.17, -0.01]} s={[0.17, 0.006, 0.015]} m={mat('#b8bcc0', 0.3, { metalness: 0.8 })} />
      </group>
      {/* garrafa de ketchup deitada à frente do skate, com a tampa aberta virada para a prateleira e uma poça a escorrer pela borda */}
      <group position={[10.15, 1.0, 2.35]} rotation-y={Math.PI / 2 - 0.08}>
        <group rotation-z={0.12}>
          <mesh position={[0, 0.036, 0]} rotation-z={Math.PI / 2} material={ketchup} castShadow>
            <cylinderGeometry args={[0.034, 0.03, 0.15, 16]} />
          </mesh>
          <mesh position={[0, 0.036, 0]} rotation-z={Math.PI / 2} material={mat('#f2ede0', 0.6)}>
            <cylinderGeometry args={[0.0345, 0.0345, 0.06, 16]} />
          </mesh>
          <mesh position={[-0.09, 0.036, 0]} rotation-z={Math.PI / 2} material={ketchup}>
            <cylinderGeometry args={[0.03, 0.02, 0.03, 16]} />
          </mesh>
          <mesh position={[-0.115, 0.036, 0]} rotation-z={Math.PI / 2} material={mat('#f4f2ec', 0.5)}>
            <cylinderGeometry args={[0.02, 0.02, 0.025, 14]} />
          </mesh>
        </group>
        <mesh position={[-0.12, 0.002, 0.01]} scale={[1.1, 0.06, 1.4]} material={molho}>
          <sphereGeometry args={[0.05, 16, 8]} />
        </mesh>
      </group>
      <mesh position={[10.1, 1.0, 2.49]} scale={[1, 0.08, 1.6]} material={molho}>
        <sphereGeometry args={[0.03, 12, 6]} />
      </mesh>
      <mesh position={[10.093, 0.975, 2.49]} material={molho}>
        <cylinderGeometry args={[0.009, 0.006, 0.05, 8]} />
      </mesh>
      <mesh position={[10.093, 0.948, 2.49]} material={molho}>
        <sphereGeometry args={[0.011, 8, 6]} />
      </mesh>
      {/* a 0,5 m: a viola deitada, braço para o lado da sala */}
      <group position={[10.21, 0.5, 0]}>
        <mesh position={[0, 0.05, 1.83]} material={madeira} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 0.09, 28]} />
        </mesh>
        <mesh position={[0, 0.05, 2.09]} material={madeira} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.09, 28]} />
        </mesh>
        <mesh position={[0, 0.096, 1.93]} material={escura}>
          <cylinderGeometry args={[0.045, 0.045, 0.004, 20]} />
        </mesh>
        <B p={[-0.07, 0.095, 1.74]} s={[0.14, 0.008, 0.03]} m={escura} />
        <B p={[-0.025, 0.07, 2.2]} s={[0.05, 0.03, 0.44]} m={escura} />
        <B p={[-0.035, 0.07, 2.64]} s={[0.07, 0.025, 0.16]} m={escura} />
      </group>
      {/* no chão do nicho: uma tigela esquecida */}
      <group position={[10.23, 0.05, 1.8]}>
        <mesh position={[0.02, 0.06, 0.27]} material={prato}>
          <cylinderGeometry args={[0.1, 0.085, 0.09, 20]} />
        </mesh>
      </group>
      </group>
    </group>
  )
}

