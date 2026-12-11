// Visita na primeira pessoa: WASD/setas e rato (com o cursor preso) no computador; no telemóvel, arrastar no lado
// esquerdo anda e no lado direito olha. Colisão com as paredes em 2D (círculo contra caixas).
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { chao } from './rua'

const OLHOS = 1.62
const RAIO = 0.22
const VEL = 1.9
const SENS = 0.0022

/** x0, z0, x1, z1 e, opcional, a altura de baixo e de cima (por omissão é coisa do rés-do-chão) */
type Caixa2 = readonly number[]

export interface Toque {
  /** joystick: -1..1 */
  mx: number
  mz: number
  /** olhar acumulado (px) desde o último frame */
  dx: number
  dy: number
}

function bate(x: number, z: number, pe: number, cs: readonly Caixa2[]) {
  for (const [x0, z0, x1, z1, y0 = -1, y1 = 2.6] of cs) {
    // passa-se por cima do que fica abaixo dos pés e por baixo do que fica acima da cabeça
    if (pe >= y1 - 0.35 || pe + 1.75 <= y0) continue
    const px = Math.max(x0, Math.min(x, x1))
    const pz = Math.max(z0, Math.min(z, z1))
    if ((x - px) ** 2 + (z - pz) ** 2 < RAIO * RAIO) return true
  }
  return false
}

export function Jogador({ caixas, inicio, toque, onPosicao }: { caixas: readonly Caixa2[]; inicio: [number, number, number, number?, number?]; toque: React.MutableRefObject<Toque>; onPosicao: (x: number, z: number, pe: number) => void }) {
  const { camera, gl } = useThree()
  const teclas = useRef(new Set<string>())
  const ang = useRef({ yaw: inicio[2], pitch: inicio[3] ?? 0 })
  const pos = useRef(new THREE.Vector2(inicio[0], inicio[1]))
  const ultimo = useRef('')
  const alt = useRef(chao(inicio[0], inicio[1], inicio[4] ?? 0))
  const pe = useRef(alt.current)

  useEffect(() => {
    const el = gl.domElement
    const baixo = (e: KeyboardEvent) => teclas.current.add(e.code)
    const cima = (e: KeyboardEvent) => teclas.current.delete(e.code)
    const mexe = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return
      ang.current.yaw -= e.movementX * SENS
      ang.current.pitch = THREE.MathUtils.clamp(ang.current.pitch - e.movementY * SENS, -1.35, 1.35)
    }
    const clica = () => {
      if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== el) el.requestPointerLock()
    }
    const perde = () => teclas.current.clear()
    window.addEventListener('keydown', baixo)
    window.addEventListener('keyup', cima)
    window.addEventListener('blur', perde)
    document.addEventListener('mousemove', mexe)
    el.addEventListener('click', clica)
    return () => {
      window.removeEventListener('keydown', baixo)
      window.removeEventListener('keyup', cima)
      window.removeEventListener('blur', perde)
      document.removeEventListener('mousemove', mexe)
      el.removeEventListener('click', clica)
    }
  }, [gl])

  const fr = useRef(new THREE.Vector3())
  const di = useRef(new THREE.Vector3())
  const eu = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))
  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 0.05)
    const t = toque.current
    ang.current.yaw -= t.dx * SENS * 1.6
    ang.current.pitch = THREE.MathUtils.clamp(ang.current.pitch - t.dy * SENS * 1.6, -1.35, 1.35)
    t.dx = t.dy = 0
    const k = teclas.current
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - t.mz
    let l = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + t.mx
    const n = Math.hypot(f, l)
    if (n > 1) {
      f /= n
      l /= n
    }
    const corre = k.has('ShiftLeft') || k.has('ShiftRight') ? 1.8 : 1
    const yaw = ang.current.yaw
    fr.current.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    di.current.set(Math.cos(yaw), 0, -Math.sin(yaw))
    const dx = (fr.current.x * f + di.current.x * l) * VEL * corre * dt
    const dz = (fr.current.z * f + di.current.z * l) * VEL * corre * dt
    const p = pos.current
    if (!bate(p.x + dx, p.y, pe.current, caixas)) p.x += dx
    if (!bate(p.x, p.y + dz, pe.current, caixas)) p.y += dz
    pe.current = chao(p.x, p.y, pe.current)
    // passo: um balanço leve ao andar
    const andar = Math.min(1, Math.hypot(dx, dz) / (VEL * dt + 1e-6))
    const bal = Math.sin(performance.now() / 160) * 0.018 * andar
    // degraus e rampa lá fora: os olhos acompanham o chão com um pouco de suavidade
    alt.current += (pe.current - alt.current) * Math.min(1, dt * 10)
    camera.position.set(p.x, OLHOS + alt.current + bal, p.y)
    eu.current.set(ang.current.pitch, yaw, 0)
    camera.quaternion.setFromEuler(eu.current)
    const chave = `${p.x.toFixed(1)},${p.y.toFixed(1)},${pe.current.toFixed(1)}`
    if (chave !== ultimo.current) {
      ultimo.current = chave
      onPosicao(p.x, p.y, pe.current)
    }
  })
  return null
}
