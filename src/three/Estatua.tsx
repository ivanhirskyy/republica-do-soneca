import { Canvas, useFrame, useLoader, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import * as THREE from 'three'

const PELE = '#a5795f'
const FATO = '#2a262b'
const OURO = '#f0b323'

export interface EstatuaHandle {
  abanar: (forca?: number) => void
  venia: () => void
}

/** Mola em hélice entre o pescoço e a cabeça (é um boneco de cabeça abanadora). */
function Mola() {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const voltas = 5
    for (let i = 0; i <= 160; i++) {
      const t = i / 160
      const a = t * voltas * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * 0.13, t * 0.32, Math.sin(a) * 0.13))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.025, 8, false)
  }, [])
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color="#c9c9c9" metalness={0.9} roughness={0.25} />
    </mesh>
  )
}

function textoPedestal() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  const desenhar = () => {
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#5a3c05'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '150px "Dela Gothic One", Impact, sans-serif'
    ctx.fillText('SONECA', 512, 118)
    ctx.font = '600 40px Archivo, sans-serif'
    ctx.fillText('★  LÍDER SUPREMO DO DISCORD  ★', 512, 222)
  }
  desenhar()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  document.fonts?.ready.then(() => {
    desenhar()
    tex.needsUpdate = true
  })
  return tex
}

function Pedestal() {
  const tex = useMemo(textoPedestal, [])
  return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.7, 2.1]} />
        <meshStandardMaterial color={OURO} metalness={0.35} roughness={0.38} emissive="#5c3a00" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.16, 1.75]} />
        <meshStandardMaterial color={OURO} metalness={0.35} roughness={0.34} emissive="#5c3a00" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.36, 1.051]}>
        <planeGeometry args={[2.3, 0.575]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

function Cabeca() {
  const face = useLoader(THREE.TextureLoader, import.meta.env.BASE_URL + 'img/face.png')
  face.colorSpace = THREE.SRGBColorSpace
  face.anisotropy = 8
  const R = 0.62
  return (
    <group scale={[0.98, 1.12, 0.9]}>
      {/* crânio */}
      <mesh castShadow>
        <sphereGeometry args={[R, 64, 48]} />
        <meshStandardMaterial color={PELE} roughness={0.75} />
      </mesh>
      {/* cara: calota esférica com a fotografia do Líder */}
      <mesh>
        <sphereGeometry args={[R * 1.004, 64, 48, Math.PI / 2 - 1.0, 2.0, 0.3, 1.95]} />
        <meshStandardMaterial map={face} transparent roughness={0.7} depthWrite={false} />
      </mesh>
      {/* cabelo à Líder: capacete preto inclinado para trás */}
      <mesh rotation={[-0.46, 0, 0]} castShadow>
        <sphereGeometry args={[R * 1.05, 64, 32, 0, Math.PI * 2, 0, 1.06]} />
        <meshStandardMaterial color="#121011" roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      {/* orelhas */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * R * 0.97, -0.05, -0.02]} scale={[0.35, 0.75, 0.55]}>
          <sphereGeometry args={[0.2, 20, 16]} />
          <meshStandardMaterial color={PELE} roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

/** z da frente do tronco (cápsula r=0.6, meio-comprimento 0.3, centro 1.45, escala z 0.82) */
function frenteTronco(y: number) {
  const dy = Math.max(0, Math.abs(y - 1.45) - 0.3)
  return Math.sqrt(Math.max(0, 0.36 - dy * dy)) * 0.82 + 0.012
}

function Corpo() {
  return (
    <group>
      {/* pernas */}
      {[-0.26, 0.26].map((x) => (
        <mesh key={x} position={[x, 0.5, 0]} castShadow>
          <capsuleGeometry args={[0.21, 0.55, 8, 16]} />
          <meshStandardMaterial color={FATO} roughness={0.6} />
        </mesh>
      ))}
      {[-0.26, 0.26].map((x) => (
        <mesh key={'s' + x} position={[x, 0.08, 0.09]} scale={[1, 0.6, 1.5]} castShadow>
          <sphereGeometry args={[0.17, 16, 12]} />
          <meshStandardMaterial color="#0b0a0a" roughness={0.3} metalness={0.2} />
        </mesh>
      ))}
      {/* tronco gordinho em fato de Líder */}
      <mesh position={[0, 1.45, 0]} scale={[1.08, 1, 0.82]} castShadow>
        <capsuleGeometry args={[0.6, 0.6, 12, 32]} />
        <meshStandardMaterial color={FATO} roughness={0.62} />
      </mesh>
      {/* botões */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0, 2.0 - i * 0.24, frenteTronco(2.0 - i * 0.24)]}>
          <sphereGeometry args={[0.035, 12, 8]} />
          <meshStandardMaterial color="#3a3536" metalness={0.5} roughness={0.3} />
        </mesh>
      ))}
      {/* bolsos */}
      {[-0.33, 0.33].map((x) => (
        <mesh key={x} position={[x, 1.88, 0.41]} rotation={[-0.25, x > 0 ? 0.45 : -0.45, 0]}>
          <boxGeometry args={[0.28, 0.07, 0.03]} />
          <meshStandardMaterial color="#29252a" roughness={0.6} />
        </mesh>
      ))}
      {/* pin vermelho na lapela */}
      <mesh position={[0.3, 2.04, 0.36]} rotation={[-0.3, 0.45, 0]}>
        <boxGeometry args={[0.12, 0.07, 0.02]} />
        <meshStandardMaterial color="#c8141e" emissive="#5a0006" roughness={0.3} />
      </mesh>
      {/* gola */}
      <mesh position={[0, 2.3, 0]}>
        <cylinderGeometry args={[0.26, 0.34, 0.16, 32]} />
        <meshStandardMaterial color={FATO} roughness={0.6} />
      </mesh>
      {/* braços atrás das costas, como manda o protocolo */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.68, 1.6, -0.12]} rotation={[0.35, 0, s * 0.12]} castShadow>
          <capsuleGeometry args={[0.17, 0.75, 8, 16]} />
          <meshStandardMaterial color={FATO} roughness={0.62} />
        </mesh>
      ))}
    </group>
  )
}

interface Mola {
  ax: number
  az: number
  vx: number
  vz: number
}

const Lider = forwardRef<EstatuaHandle, { onToque: () => void }>(function Lider({ onToque }, ref) {
  const cabeca = useRef<THREE.Group>(null)
  const corpo = useRef<THREE.Group>(null)
  const mola = useRef<Mola>({ ax: 0, az: 0, vx: 0, vz: 0 })
  const venia = useRef(0)
  const reduzido = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  const abanar = (forca = 1) => {
    const m = mola.current
    m.vx += (Math.random() * 0.6 + 0.6) * forca * (Math.random() > 0.5 ? 1 : -1) * 6
    m.vz += (Math.random() * 0.6 + 0.4) * forca * (Math.random() > 0.5 ? 1 : -1) * 6
  }

  useImperativeHandle(ref, () => ({
    abanar,
    venia: () => {
      venia.current = 1
      abanar(0.6)
    },
  }))

  useFrame((state, dt) => {
    const d = Math.min(dt, 1 / 30)
    const m = mola.current
    const k = 38
    const c = 2.6
    m.vx += (-k * m.ax - c * m.vx) * d
    m.vz += (-k * m.az - c * m.vz) * d
    m.ax += m.vx * d
    m.az += m.vz * d
    m.ax = THREE.MathUtils.clamp(m.ax, -0.7, 0.7)
    m.az = THREE.MathUtils.clamp(m.az, -0.7, 0.7)
    const t = state.clock.elapsedTime
    const idle = reduzido ? 0 : 0.04
    if (cabeca.current) {
      cabeca.current.rotation.x = m.ax + Math.sin(t * 1.3) * idle
      cabeca.current.rotation.z = m.az + Math.sin(t * 0.9) * idle * 0.7
    }
    if (corpo.current) {
      venia.current = Math.max(0, venia.current - d * 0.9)
      const v = Math.sin(venia.current * Math.PI)
      corpo.current.rotation.x = v * 0.32
    }
  })

  const toque = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    abanar(1)
    onToque()
  }

  return (
    <group onClick={toque} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
      <Pedestal />
      <group position={[0, 0.86, 0]}>
        <group ref={corpo} position={[0, 0.9, 0]}>
          <group position={[0, -0.9, 0]}>
            <Corpo />
            <group position={[0, 2.34, 0]}>
              <Mola />
              <group ref={cabeca} position={[0, 0.3, 0]}>
                <group position={[0, 0.6, 0]}>
                  <Cabeca />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
})

function Estrelas() {
  const ref = useRef<THREE.Points>(null)
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = 90
    const p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 2.4 + Math.random() * 2.2
      p[i * 3] = Math.cos(a) * r
      p[i * 3 + 1] = Math.random() * 5.5
      p[i * 3 + 2] = Math.sin(a) * r - 1
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.05
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#ffd54a" size={0.05} transparent opacity={0.9} />
    </points>
  )
}

export default forwardRef<EstatuaHandle, { onToque: () => void }>(function Estatua({ onToque }, ref) {
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 3.0, 7.9], fov: 38 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffe9c4', '#5a0b10', 0.8]} />
      <directionalLight position={[3, 7, 5]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-4, 3, -2]} intensity={1.1} color="#ff8a5c" />
      <group position={[0, -0.2, 0]}>
        <Lider ref={ref} onToque={onToque} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.5} scale={8} blur={2.4} far={3} color="#3b0006" />
      </group>
      <Estrelas />
      <OrbitControls
        target={[0, 2.25, 0]}
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI * 0.28}
        maxPolarAngle={Math.PI * 0.55}
        rotateSpeed={0.7}
      />
    </Canvas>
  )
})
