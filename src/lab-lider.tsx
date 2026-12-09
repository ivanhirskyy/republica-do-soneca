import { createRoot } from 'react-dom/client'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { LiderV2 } from './three/LiderV2'

// Laboratório do Líder V2: ?az=&el=&d=&ty=&tz= controlam a câmara; rx/rz rodam a cabeça (graus)
const q = new URLSearchParams(location.search)
const num = (k: string, d: number) => Number(q.get(k) ?? d)
const az = (num('az', 0) * Math.PI) / 180
const el = (num('el', 0) * Math.PI) / 180
const dist = num('d', 5)
const ty = num('ty', 0.95)
const tz = num('tz', 0)
const tx = num('tx', 0)

function Cam() {
  const { camera } = useThree()
  useEffect(() => {
    camera.position.set(tx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, tz + Math.cos(az) * Math.cos(el) * dist)
    camera.lookAt(tx, ty, tz)
  }, [camera])
  return null
}

function Estudio() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = num('env', 0.8)
    return () => {
      scene.environment = null
      env.dispose()
      pm.dispose()
    }
  }, [gl, scene])
  return null
}

function Done() {
  useEffect(() => {
    setTimeout(() => ((window as unknown as { __pronto: boolean }).__pronto = true), 800)
  }, [])
  return null
}

function Modelo() {
  const cab = useRef<THREE.Group>(null)
  useEffect(() => {
    if (cab.current) {
      cab.current.rotation.x = (num('rx', 0) * Math.PI) / 180
      cab.current.rotation.z = (num('rz', 0) * Math.PI) / 180
      cab.current.rotation.y = (num('ry', 0) * Math.PI) / 180
    }
  }, [])
  return <LiderV2 cabecaRef={cab} />
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows camera={{ fov: num('fov', 30), near: 0.05, far: 50 }} gl={{ preserveDrawingBuffer: true, antialias: true }}>
    <Cam />
    <Estudio />
    <directionalLight position={[2, 4, 3]} intensity={num('key', 2.2)} castShadow />
    <directionalLight position={[-3, 2, -2]} intensity={0.6} color="#ffe2c8" />
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <circleGeometry args={[0.7, 48]} />
      <meshStandardMaterial color="#c9a227" metalness={0.8} roughness={0.35} />
    </mesh>
    <Suspense fallback={null}>
      <Modelo />
      <Done />
    </Suspense>
  </Canvas>,
)
