import { forwardRef, useMemo } from 'react'
import { suspend } from 'suspend-react'
import * as THREE from 'three'
import { CabecaReal } from './Cabeca'
import { carregarMalha } from './malha'

interface PontoSup {
  p: [number, number, number]
  n: [number, number, number]
}
interface Meta {
  busto: { Y0: number; base: number; botoes: PontoSup[]; bolsos: PontoSup[]; pin: PontoSup }
  neck: { x: number; z: number; r: number; yBot: number }
}

const Z = new THREE.Vector3(0, 0, 1)
function orientar(n: [number, number, number]) {
  return new THREE.Quaternion().setFromUnitVectors(Z, new THREE.Vector3(...n).normalize())
}

export function useMetaLider() {
  return suspend(() => fetch(import.meta.env.BASE_URL + 'models/lider-meta.json').then((r) => r.json() as Promise<Meta>), ['lider-meta']) as Meta
}

/** Busto do Líder: cabeça reconstruída da fotografia + fato Mao esculpido. */
export const Lider = forwardRef<THREE.Group, { cabecaRef?: React.Ref<THREE.Group> }>(function Lider({ cabecaRef }, ref) {
  const meta = useMetaLider()
  const busto = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/lider-busto'), ['lider-busto']) as THREE.BufferGeometry
  const gola = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/lider-gola'), ['lider-gola']) as THREE.BufferGeometry
  const tecido = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#1d1b1f',
        roughness: 0.8,
        sheen: 1,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#5d5862'),
      }),
    [],
  )
  const botao = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b282c', roughness: 0.18, metalness: 0.3 }), [])
  const { busto: b, neck } = meta
  // pivô do pescoço para a cabeça poder rodar/abanar
  const pivo: [number, number, number] = [neck.x, b.Y0 + 0.1, neck.z]
  return (
    <group ref={ref}>
      <mesh geometry={busto} material={tecido} castShadow receiveShadow />
      <mesh geometry={gola} material={tecido} castShadow receiveShadow />
      {b.botoes.map((bt, i) => (
        <group key={i} position={bt.p} quaternion={orientar(bt.n)}>
          <mesh position={[0, 0, 0.008]} rotation-x={Math.PI / 2} material={botao} castShadow>
            <cylinderGeometry args={[0.042, 0.044, 0.02, 28]} />
          </mesh>
          <mesh position={[0, 0, 0.019]}>
            <torusGeometry args={[0.03, 0.006, 8, 28]} />
            <meshStandardMaterial color="#3a363b" roughness={0.2} metalness={0.3} />
          </mesh>
        </group>
      ))}
      {b.bolsos.map((bo, i) => (
        <group key={'b' + i} position={bo.p} quaternion={orientar(bo.n)}>
          <mesh position={[0, 0, 0.012]} castShadow>
            <boxGeometry args={[0.36, 0.11, 0.022]} />
            <meshPhysicalMaterial color="#1f1d21" roughness={0.8} sheen={1} sheenRoughness={0.45} sheenColor="#5d5862" />
          </mesh>
          <mesh position={[0, -0.01, 0.026]} rotation-x={Math.PI / 2} material={botao}>
            <cylinderGeometry args={[0.022, 0.022, 0.012, 20]} />
          </mesh>
        </group>
      ))}
      <group position={b.pin.p} quaternion={orientar(b.pin.n)}>
        <mesh position={[0, 0, 0.01]}>
          <boxGeometry args={[0.1, 0.064, 0.014]} />
          <meshStandardMaterial color="#c8a034" metalness={1} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.018]}>
          <boxGeometry args={[0.088, 0.052, 0.006]} />
          <meshStandardMaterial color="#c8141e" roughness={0.35} />
        </mesh>
      </group>
      <group position={pivo}>
        <group ref={cabecaRef}>
          <group position={[-pivo[0], -pivo[1], -pivo[2]]}>
            <CabecaReal />
          </group>
        </group>
      </group>
    </group>
  )
})
