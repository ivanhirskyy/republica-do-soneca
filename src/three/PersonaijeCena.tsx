import { Suspense, forwardRef, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Ambiente } from './Ambiente'
import { Personagem, type Gesto, type PersonagemHandle } from './Personagem'

export type { Gesto, PersonagemHandle }

/** Em ecrãs estreitos afasta a câmara para caber o corpo todo. */
function Enquadrar() {
  const { camera, size } = useThree()
  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera
    const k = size.width / size.height < 0.9 ? 1.25 : 1
    c.position.set(0.8 * k, 1.12, 2.95 * k)
    c.updateProjectionMatrix()
  }, [camera, size])
  return null
}

export default forwardRef<PersonagemHandle, { ativo: boolean; onMomento?: (g: Gesto) => void }>(function PersonaijeCena({ ativo, onMomento }, ref) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      frameloop={ativo ? 'always' : 'never'}
      camera={{ position: [0.8, 1.12, 2.95], fov: 34 }}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
    >
      <Ambiente intensidade={0.6} />
      <hemisphereLight args={['#ffe6c4', '#2a2420', 0.45]} />
      <directionalLight position={[2.5, 4.5, 3]} intensity={2.2} color="#fff1dc" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-1.5, 1.5, 2, -0.5, 0.1, 12]} />
      </directionalLight>
      {/* candeeiro da sala: luz quente de lado */}
      <pointLight position={[-1.6, 1.9, 0.8]} intensity={4} distance={6} color="#ffb35a" />
      <Suspense fallback={null}>
        <Personagem ref={ref} onMomento={onMomento} />
      </Suspense>
      <ContactShadows position={[0, 0.003, 0]} opacity={0.55} scale={4} blur={2.4} far={1.6} resolution={256} />
      <Enquadrar />
      <OrbitControls target={[0, 0.8, 0]} enablePan={false} enableZoom={false} minPolarAngle={Math.PI * 0.25} maxPolarAngle={Math.PI * 0.52} />
    </Canvas>
  )
})
