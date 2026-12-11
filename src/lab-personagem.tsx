import { createRoot } from 'react-dom/client'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Personagem, type Gesto, type PersonagemHandle } from './three/Personagem'

// Laboratório do personagem: ?g=acenar|dancar|musculo dispara um gesto ao fim de 1 s; ?az= roda a câmara
const q = new URLSearchParams(location.search)
const az = (Number(q.get('az') ?? 0) * Math.PI) / 180
const d = Number(q.get('d') ?? 3.6)

function Estudio() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.7
    return () => env.dispose()
  }, [gl, scene])
  // ?branco: tira a textura para ver só o sombreamento; ?semluz: só a textura
  useEffect(() => {
    if (!q.has('branco') && !q.has('semluz')) return
    const id = setInterval(() => {
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
        if (!(o as THREE.SkinnedMesh).isSkinnedMesh || !m) return
        if (q.has('branco')) {
          m.map = null
          m.color.set('#d8b8a0')
        } else {
          ;(o as THREE.Mesh).material = new THREE.MeshBasicMaterial({ map: m.map })
        }
        m.needsUpdate = true
      })
    }, 500)
    return () => clearInterval(id)
  }, [scene])
  return null
}

function App() {
  const p = useRef<PersonagemHandle>(null)
  useEffect(() => {
    const g = q.get('g') as Gesto | null
    if (g) setTimeout(() => p.current?.gesto(g), 1000)
  }, [])
  return (
    <>
      <Canvas shadows camera={{ position: [Number(q.get('tx') ?? 0) + Math.sin(az) * d, Number(q.get('cy') ?? 1.1), Number(q.get('tz') ?? 0) + Math.cos(az) * d], fov: Number(q.get('fov') ?? 35) }} gl={{ toneMapping: THREE.ACESFilmicToneMapping }}>
        <Estudio />
        <directionalLight position={[2, 4, 3]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} />
        <Suspense fallback={null}>
          <Personagem ref={p} />
        </Suspense>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[1.6, 48]} />
          <meshStandardMaterial color="#6f6a64" />
        </mesh>
        <OrbitControls target={[Number(q.get('tx') ?? 0), Number(q.get('ty') ?? 0.85), Number(q.get('tz') ?? 0)]} />
      </Canvas>
      <div className="bt">
        {(['acenar', 'dancar', 'musculo', 'fumar', 'entregar'] as Gesto[]).map((g) => (
          <button key={g} onClick={() => p.current?.gesto(g)}>
            {g}
          </button>
        ))}
      </div>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
