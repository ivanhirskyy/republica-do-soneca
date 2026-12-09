import { createRoot } from 'react-dom/client'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import { Ambiente } from './three/Ambiente'
import { CabecaReal } from './three/Cabeca'
import { Lider } from './three/Lider'
import { SimaoReal, type CaoHandle } from './three/SimaoReal'
import { DonerKebab } from './three/DonerKebab'
import { LiderCorpo, LiderCompleto } from './three/LiderCorpo'

const q = new URLSearchParams(location.search)
const az = (Number(q.get('az') ?? 0) * Math.PI) / 180
const el = (Number(q.get('el') ?? 0) * Math.PI) / 180
const dist = Number(q.get('d') ?? 3)
const ty = Number(q.get('ty') ?? 0)
const tz = Number(q.get('tz') ?? 0)
const tx = Number(q.get('tx') ?? 0)
const boca = Number(q.get('boca') ?? 0)

function SimaoLab() {
  const r = useRef<CaoHandle>(null)
  useEffect(() => {
    if (r.current?.ossos.maxilar) r.current.ossos.maxilar.rotation.z = -boca
  }, [])
  return <SimaoReal ref={r} />
}

function Cam() {
  const { camera } = useThree()
  useEffect(() => {
    camera.position.set(tx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, tz + Math.cos(az) * Math.cos(el) * dist)
    camera.lookAt(tx, ty, tz)
  }, [camera])
  return null
}

function Done() {
  useEffect(() => {
    setTimeout(() => ((window as any).__pronto = true), 600)
  }, [])
  return null
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows camera={{ fov: 30 }} gl={{ preserveDrawingBuffer: true }}>
    <Cam />
    <Ambiente intensidade={0.6} />
    <ambientLight intensity={0.4} />
    <directionalLight position={[2, 3, 4]} intensity={2} />
    <Suspense fallback={null}>
      {q.get('m') === 'cabeca' && <CabecaReal />}
      {q.get('m') === 'lider' && <Lider />}
      {q.get('m') === 'simao' && <SimaoLab />}
      {q.get('m') === 'kebab' && <DonerKebab />}
      {q.get('m') === 'corpo' && <LiderCorpo />}
      {q.get('m') === 'completo' && <LiderCompleto />}
      <Done />
    </Suspense>
  </Canvas>,
)
