import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Suspense, forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Ambiente } from './Ambiente'
import { ModeloLider } from './modeloLider'

export interface EstatuaHandle {
  abanar: (forca?: number) => void
  venia: () => void
}

function textoPedestal() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 512
  const ctx = c.getContext('2d')!
  const desenhar = () => {
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '250px "Dela Gothic One", Impact, sans-serif'
    // gravado: sombra clara por baixo, letra escura por cima
    ctx.fillStyle = 'rgba(255,236,170,0.55)'
    ctx.fillText('SONECA', 1024, 236)
    ctx.fillStyle = '#4a3203'
    ctx.fillText('SONECA', 1024, 228)
    ctx.font = '700 70px Archivo, sans-serif'
    ctx.fillStyle = '#4a3203'
    ctx.fillText('★  LÍDER SUPREMO DO DISCORD  ★', 1024, 430)
  }
  desenhar()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  document.fonts?.ready.then(() => {
    desenhar()
    tex.needsUpdate = true
  })
  return tex
}

function Pedestal() {
  const tex = useMemo(textoPedestal, [])
  const ouro = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#e9b437', metalness: 1, roughness: 0.22, clearcoat: 0.4 }), [])
  return (
    <group>
      <mesh position={[0, 0.04, 0]} material={ouro} castShadow receiveShadow>
        <boxGeometry args={[1.2, 0.08, 1.0]} />
      </mesh>
      <mesh position={[0, 0.25, 0]} material={ouro} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.34, 0.82]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} material={ouro} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.06, 0.9]} />
      </mesh>
      <mesh position={[0, 0.25, 0.4105]}>
        <planeGeometry args={[0.94, 0.235]} />
        <meshStandardMaterial map={tex} transparent metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  )
}

interface Mola {
  ax: number
  ay: number
  vx: number
  vy: number
}

const Figura = forwardRef<EstatuaHandle, { onToque: () => void }>(function Figura({ onToque }, ref) {
  const cabeca = useRef<THREE.Group>(null)
  const corpo = useRef<THREE.Group>(null)
  const mola = useRef<Mola>({ ax: 0, ay: 0, vx: 0, vy: 0 })
  const venia = useRef(0)
  const olhar = useRef(new THREE.Vector2())
  const reduzido = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const { pointer } = useThree()

  const abanar = (forca = 1) => {
    const m = mola.current
    m.vx += (Math.random() * 0.5 + 0.7) * forca * 5
    m.vy += (Math.random() - 0.5) * forca * 7
  }
  useImperativeHandle(ref, () => ({
    abanar,
    venia: () => {
      venia.current = 1
    },
  }))

  useFrame((s, dt) => {
    const d = Math.min(dt, 1 / 30)
    const m = mola.current
    m.vx += (-55 * m.ax - 4.5 * m.vx) * d
    m.vy += (-55 * m.ay - 4.5 * m.vy) * d
    m.ax = THREE.MathUtils.clamp(m.ax + m.vx * d, -0.45, 0.45)
    m.ay = THREE.MathUtils.clamp(m.ay + m.vy * d, -0.6, 0.6)
    // o Líder segue o rato com o olhar (com calma, é um Líder)
    olhar.current.lerp(new THREE.Vector2(reduzido ? 0 : pointer.x, reduzido ? 0 : pointer.y), 0.05)
    if (cabeca.current) {
      cabeca.current.rotation.x = m.ax - olhar.current.y * 0.18
      cabeca.current.rotation.y = m.ay + olhar.current.x * 0.45
      cabeca.current.rotation.z = Math.sin(s.clock.elapsedTime * 0.7) * (reduzido ? 0 : 0.02)
    }
    if (corpo.current) {
      venia.current = Math.max(0, venia.current - d * 0.8)
      corpo.current.rotation.x = Math.sin(venia.current * Math.PI) * 0.28
    }
  })

  const toque = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    abanar(1)
    onToque()
  }

  // só o proxy invisível responde ao rato: testar o modelo triângulo a triângulo em cada movimento é caro
  const raiz = useRef<THREE.Group>(null)
  useEffect(() => {
    raiz.current?.traverse((o) => {
      if (o.name !== 'alvo') o.raycast = () => {}
    })
  })

  return (
    <group ref={raiz}>
      <mesh
        name="alvo"
        position={[0, 1.2, 0]}
        onClick={toque}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <boxGeometry args={[1.1, 2.4, 0.9]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <Pedestal />
      <group position={[0, 0.48, 0]}>
        <group ref={corpo}>
          <ModeloLider cabecaRef={cabeca} />
        </group>
      </group>
    </group>
  )
})

/** Em ecrãs estreitos afasta a câmara para a estátua caber. */
function Enquadrar() {
  const { camera, size } = useThree()
  useEffect(() => {
    const k = size.width / size.height < 0.8 ? 1.25 : 1
    camera.position.set(0, 1.8 * k, 5.4 * k)
  }, [camera, size.width, size.height])
  return null
}

export default forwardRef<EstatuaHandle, { onToque: () => void; ativo?: boolean }>(function EstatuaReal({ onToque, ativo = true }, ref) {
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      frameloop={ativo ? 'always' : 'never'}
      camera={{ position: [0, 1.8, 5.4], fov: 30 }}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
    >
      <Ambiente intensidade={0.7} />
      <directionalLight position={[2.5, 6, 4]} intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003}>
        <orthographicCamera attach="shadow-camera" args={[-2, 2, 3, -1, 0.1, 20]} />
      </directionalLight>
      <directionalLight position={[-4, 3, -2]} intensity={1.4} color="#ff9a6a" />
      <directionalLight position={[0, 3, -5]} intensity={1.2} color="#ffd9a0" />
      <Suspense fallback={null}>
        <Figura ref={ref} onToque={onToque} />
      </Suspense>
      <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={6} blur={2.6} far={2} color="#3b0006" />
      <Enquadrar />
      <OrbitControls target={[0, 1.3, 0]} enablePan={false} enableZoom={false} minPolarAngle={Math.PI * 0.3} maxPolarAngle={Math.PI * 0.55} rotateSpeed={0.6} />
    </Canvas>
  )
})
