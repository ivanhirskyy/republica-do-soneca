// Para os telemóveis fracos: no ecrã de toque a resolução máxima e o mapa de sombras são mais pequenos, e a
// resolução (DPR) vai-se ajustando ao que o aparelho aguenta (o PerformanceMonitor do drei vê os fotogramas por
// segundo: se caem, baixa; se sobram, volta a subir). Na fase de captura fica fixa, para as imagens saírem iguais.
import { PerformanceMonitor } from '@react-three/drei'
import { useThree } from '@react-three/fiber'

const q = new URLSearchParams(location.search)
export const TOQUE = matchMedia('(pointer: coarse)').matches
const nativo = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1
/** a resolução mais alta e a mais baixa a que se pode ir */
export const DPR_MAX = Math.min(nativo, TOQUE ? 1.5 : 2)
const DPR_MIN = Math.min(DPR_MAX, TOQUE ? 0.75 : 1)
/** o lado do mapa de sombras do sol */
export const SOMBRA = TOQUE ? 1024 : 2048
const FIXO = q.has('captura')

export function Desempenho() {
  const setDpr = useThree((s) => s.setDpr)
  if (FIXO) return null
  const dpr = (f: number) => setDpr(Math.round((DPR_MIN + (DPR_MAX - DPR_MIN) * f) * 20) / 20)
  return (
    // começa no máximo e desce aos bocados (abaixo de ~42 fps num ecrã de 60 Hz), volta a subir quando sobra (acima de
    // ~56); se andar sempre a saltar de um lado para o outro, fica no mínimo
    <PerformanceMonitor factor={1} step={0.2} flipflops={4} bounds={(r) => (r > 90 ? [55, 85] : [42, 56])} onChange={({ factor }) => dpr(factor)} onFallback={() => dpr(0)} />
  )
}
