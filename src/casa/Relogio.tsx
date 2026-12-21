// O relógio da Residência no canto, ao lado do nome da divisão: a hora de jogo (tempo.ts), com um sol ou uma lua.
import { useHoraTexto } from './tempo'

export function Relogio() {
  const texto = useHoraTexto()
  const [h] = texto.split(':').map(Number)
  // (a lua das 20h às 7h; o sol nasce e põe-se no Ceu.tsx um bocadinho antes e depois)
  const noite = h < 7 || h >= 20
  return (
    <div className="relogio" role="timer" aria-label={`Hora da Residência: ${texto}`}>
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        {noite ? (
          <path d="M10.8 1.6a6.4 6.4 0 1 0 3.6 10.9A5.4 5.4 0 0 1 10.8 1.6z" fill="currentColor" />
        ) : (
          <g fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="8" cy="8" r="3.2" stroke="none" />
            <path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3" fill="none" />
          </g>
        )}
      </svg>
      {texto}
    </div>
  )
}
