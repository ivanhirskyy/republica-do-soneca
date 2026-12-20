// O preto das transições (transicao.ts), por cima do 3D e por baixo dos letreiros: um div com vinheta cuja opacidade
// vai atrás da cortina a cada frame (sem passar pelo React).
import { useEffect, useRef } from 'react'
import { cortinaAgora } from './transicao'

export function Cortina() {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    let antes = -1
    const f = () => {
      const k = cortinaAgora()
      if (el.current && Math.abs(k - antes) > 0.002) {
        antes = k
        el.current.style.opacity = k.toFixed(3)
        el.current.style.visibility = k > 0.002 ? 'visible' : 'hidden'
      }
      id = requestAnimationFrame(f)
    }
    id = requestAnimationFrame(f)
    return () => cancelAnimationFrame(id)
  }, [])
  return <div ref={el} className="cortina" aria-hidden="true" />
}
