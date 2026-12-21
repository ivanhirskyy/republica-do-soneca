// O fumo do cigarro: as baforadas (sprites reaproveitados), o fio fino da brasa e o subir e desfazer de cada uma.
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { va, vb } from './personagemComum'

function texturaFumo() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31)
  gr.addColorStop(0, 'rgba(235,235,240,0.55)')
  gr.addColorStop(0.5, 'rgba(220,220,228,0.22)')
  gr.addColorStop(1, 'rgba(210,210,220,0)')
  x.fillStyle = gr
  x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

interface Baforada {
  s: THREE.Sprite
  vida: number
  max: number
  vel: THREE.Vector3
  cresce: number
}

/** as baforadas de um personagem; `soltar` deita uma, `mexerFumo` mexe-as a cada frame */
export function useFumo(ponta: THREE.Object3D, charro: boolean) {
  const fumo = useMemo(() => {
    const tex = texturaFumo()
    const lista: Baforada[] = []
    for (let i = 0; i < 200; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }))
      s.visible = false
      lista.push({ s, vida: 0, max: 1, vel: new THREE.Vector3(), cresce: 1 })
    }
    return lista
  }, [])
  const grupoFumo = useRef<THREE.Group>(null)
  const soltar = (de: THREE.Vector3, vel: THREE.Vector3, max: number, tam: number, cresce: number) => {
    const b = fumo.find((f) => f.vida <= 0)
    if (!b || !grupoFumo.current) return
    grupoFumo.current.worldToLocal(b.s.position.copy(de))
    b.vel.copy(vel)
    b.vida = b.max = max
    b.cresce = cresce
    b.s.scale.setScalar(tam)
    b.s.visible = true
  }
  /** fumo: o fio fino da brasa (se `fio`) e as baforadas a subir e a desfazer-se */
  // o charro fuma mais: fio mais grosso e baforadas maiores e mais densas
  const forcaFumo = charro ? 1.3 : 1
  const mexerFumo = (dt: number, t: number, fio: boolean) => {
    if (grupoFumo.current && fio && Math.random() < dt * (charro ? 15 : 9)) {
      ponta.getWorldPosition(va)
      soltar(va, vb.set((Math.random() - 0.5) * 0.02, 0.16 + Math.random() * 0.05, (Math.random() - 0.5) * 0.02), charro ? 2.8 : 2.2, charro ? 0.026 : 0.02, charro ? 0.12 : 0.09)
    }
    for (const f of fumo) {
      if (f.vida <= 0) continue
      f.vida -= dt
      if (f.vida <= 0) {
        f.s.visible = false
        continue
      }
      const k = 1 - f.vida / f.max
      f.vel.y += dt * 0.05
      f.vel.multiplyScalar(1 - dt * 0.9)
      f.s.position.addScaledVector(f.vel, dt)
      f.s.position.x += Math.sin(t * 1.7 + f.max * 10 + k * 4) * dt * 0.03
      f.s.scale.addScalar(f.cresce * dt)
      ;(f.s.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.6 * forcaFumo * (1 - k * 0.5))
    }
  }
  return { fumo, grupoFumo, soltar, mexerFumo }
}
