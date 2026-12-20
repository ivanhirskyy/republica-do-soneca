// O mini-jogo de enrolar uma ganza, em cima da mesinha da garagem (vista de cima):
//   1. moer: rodar o grinder (arrastar em círculos, ou ← → / A D);
//   2. carregar: espalhar a erva por igual na mortalha (carregar a deitar, mexer para os lados; espaço e ← →);
//   3. enrolar: três toques na altura certa (espaço, clique ou toque quando o marcador está na zona);
//   4. lamber: segurar para lamber a cola e largar na zona (nem seca, nem encharcada).
// A qualidade sai das três últimas: perfeita, boa, torta — ou desfaz-se. Esc desiste (não gasta nada).
import { useEffect, useRef, useState } from 'react'
import { BAFOS, type Qualidade } from './inventario'

type Fim = (q: Qualidade | null | 'desistiu') => void
let abrir: ((fim: Fim) => void) | null = null
/** o jogo está aberto (o resto do jogo não mexe enquanto se enrola) */
export const MINIJOGO = { aberto: false }
export function abrirEnrolar(fim: Fim) {
  abrir?.(fim)
}

const TOQUE = matchMedia('(pointer: coarse)').matches
const W = 560
const H = 270
const PASSOS = ['Moer', 'Carregar', 'Enrolar', 'Lamber'] as const
const COLUNAS = 6
/** papel: de onde a onde (o filtro fica à esquerda) */
const P0 = 120
const P1 = 500
const ERVA_TOTAL = 7
const VOLTAS = 3

interface Estado {
  passo: number
  // moer
  rodado: number
  angAnt: number | null
  tampa: number
  // carregar
  cx: number
  fill: number[]
  resto: number
  entornou: number
  // enrolar
  ronda: number
  fase: number
  zona: number
  acertos: number[]
  aviso: string
  avisoT: number
  // lamber
  cola: number
  lambe: boolean
  // teclas e rato
  baixo: boolean
  esq: boolean
  dir: boolean
  // notas
  nCarregar: number
  nEnrolar: number
  nLamber: number
  resultado: Qualidade | null | undefined
  espera: number
}
const novo = (): Estado => ({
  passo: 0,
  rodado: 0,
  angAnt: null,
  tampa: 0,
  cx: (P0 + P1) / 2,
  fill: Array(COLUNAS).fill(0),
  resto: ERVA_TOTAL,
  entornou: 0,
  ronda: 0,
  fase: 0,
  zona: 0.5,
  acertos: [],
  aviso: '',
  avisoT: 0,
  cola: 0,
  lambe: false,
  baixo: false,
  esq: false,
  dir: false,
  nCarregar: 0,
  nEnrolar: 0,
  nLamber: 0,
  resultado: undefined,
  espera: 0,
})
const LARG_ZONA = [0.24, 0.19, 0.14]
const VEL_ENROLAR = [1.05, 1.35, 1.7]
const MARGEM = 90

function avaliar(s: Estado): Qualidade | null {
  if (s.nEnrolar < 0.3) return null
  const total = 0.35 * s.nCarregar + 0.4 * s.nEnrolar + 0.25 * s.nLamber
  return total >= 0.78 ? 'perfeita' : total >= 0.52 ? 'boa' : 'torta'
}

export function Enrolar() {
  const [fim, setFim] = useState<Fim | null>(null)
  const [, setTique] = useState(0)
  const S = useRef<Estado>(novo())
  const svg = useRef<SVGSVGElement>(null)
  const fimRef = useRef<Fim | null>(null)
  fimRef.current = fim

  useEffect(() => {
    abrir = (f) => {
      S.current = novo()
      if (import.meta.env.DEV) (window as unknown as { __enrolar: unknown }).__enrolar = S.current
      MINIJOGO.aberto = true
      if (document.pointerLockElement) document.exitPointerLock()
      setFim(() => f)
    }
    return () => {
      abrir = null
    }
  }, [])

  const fechar = (q: Qualidade | null | 'desistiu') => {
    MINIJOGO.aberto = false
    const f = fimRef.current
    setFim(null)
    f?.(q)
  }

  // um toque (espaço, clique): no passo de enrolar é o momento; no fim, guarda
  const toque = () => {
    const s = S.current
    if (s.passo === 2 && s.espera <= 0) {
      const x = 0.5 + 0.5 * Math.sin(s.fase)
      const d = Math.abs(x - s.zona)
      const meia = LARG_ZONA[s.ronda] / 2
      const nota = d <= meia ? 1 - (d / meia) * 0.45 : d <= meia * 1.6 ? 0.25 : 0
      s.acertos.push(nota)
      s.aviso = nota > 0.8 ? 'Certinho!' : nota > 0.5 ? 'Boa' : nota > 0 ? 'Quase...' : 'Falhou'
      s.avisoT = 0.9
      s.ronda++
      s.espera = 0.55
      s.zona = 0.2 + Math.random() * 0.6
      if (s.ronda >= 3) {
        s.nEnrolar = s.acertos.reduce((a, b) => a + b, 0) / 3
        s.passo = 3
        s.espera = 0.6
      }
    } else if (s.passo === 4) fechar(s.resultado ?? null)
  }
  const largarCola = () => {
    const s = S.current
    if (s.passo !== 3 || !s.lambe) return
    s.lambe = false
    const c = s.cola
    s.nLamber = c >= 0.6 && c <= 0.85 ? 1 : (c >= 0.45 && c < 0.6) || (c > 0.85 && c <= 0.95) ? 0.6 : 0.2
    s.aviso = s.nLamber === 1 ? 'Colou bem' : c < 0.6 ? 'Ficou meio seca' : 'Encharcaste-a'
    s.avisoT = 1.2
    s.resultado = avaliar(s)
    s.passo = 4
  }
  const carregarPronto = () => {
    const s = S.current
    if (s.passo !== 1) return
    const usado = s.fill.reduce((a, b) => a + b, 0)
    if (usado < 2) return
    s.nCarregar = Math.max(0, 1 - s.fill.reduce((a, f) => a + Math.abs(Math.min(f, 1.6) - 1), 0) / COLUNAS) - s.entornou * 0.08
    s.nCarregar = Math.max(0, Math.min(1, s.nCarregar))
    s.passo = 2
    s.espera = 0.6
  }

  // teclado: enquanto está aberto, as teclas são todas do jogo (não levantam o Soneca nem abrem menus)
  useEffect(() => {
    if (!fim) return
    const baixo = (e: KeyboardEvent) => {
      e.stopImmediatePropagation()
      const s = S.current
      if (e.code === 'Escape') return void (s.passo < 4 ? fechar('desistiu') : fechar(s.resultado ?? null))
      if (e.repeat && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
      if (e.code === 'Space' || e.code === 'Enter') e.preventDefault()
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        s.esq = true
        if (s.passo === 0 && !e.repeat) s.rodado += 38
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        s.dir = true
        if (s.passo === 0 && !e.repeat) s.rodado += 38
      }
      if (e.code === 'Space') {
        if (s.passo === 1) s.baixo = true
        else if (s.passo === 3) s.lambe = true
        else toque()
      }
      if (e.code === 'Enter') {
        if (s.passo === 1) carregarPronto()
        else if (s.passo === 4) toque()
      }
    }
    // (o largar das teclas passa: quem anda tem de saber que se largou)
    const cima = (e: KeyboardEvent) => {
      const s = S.current
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') s.esq = false
      if (e.code === 'ArrowRight' || e.code === 'KeyD') s.dir = false
      if (e.code === 'Space') {
        s.baixo = false
        largarCola()
      }
    }
    addEventListener('keydown', baixo, true)
    addEventListener('keyup', cima, true)
    return () => {
      removeEventListener('keydown', baixo, true)
      removeEventListener('keyup', cima, true)
    }
  }, [fim])

  // o relógio do jogo
  useEffect(() => {
    if (!fim) return
    let ultimo = performance.now()
    let id = 0
    const passo = (agora: number) => {
      const dt = Math.min(0.05, (agora - ultimo) / 1000)
      ultimo = agora
      const s = S.current
      s.avisoT = Math.max(0, s.avisoT - dt)
      s.espera = Math.max(0, s.espera - dt)
      if (s.passo === 0) {
        s.tampa = s.rodado
        if (s.rodado >= VOLTAS * 360) {
          s.passo = 1
          s.espera = 0.4
        }
      } else if (s.passo === 1) {
        s.cx = Math.max(P0 + 8, Math.min(P1 - 8, s.cx + ((s.dir ? 1 : 0) - (s.esq ? 1 : 0)) * 260 * dt))
        if (s.baixo && s.resto > 0 && s.espera <= 0) {
          const i = Math.max(0, Math.min(COLUNAS - 1, Math.floor(((s.cx - P0) / (P1 - P0)) * COLUNAS)))
          const q = Math.min(s.resto, dt * 1.1)
          s.resto -= q
          s.fill[i] += q
          if (s.fill[i] > 1.5) {
            // entorna para fora da mortalha
            s.entornou += s.fill[i] - 1.5
            s.fill[i] = 1.5
            if (s.avisoT <= 0) {
              s.aviso = 'Está a entornar!'
              s.avisoT = 0.8
            }
          }
        }
      } else if (s.passo === 2 && s.espera <= 0) s.fase += dt * VEL_ENROLAR[Math.min(2, s.ronda)] * Math.PI
      else if (s.passo === 3 && s.lambe && s.espera <= 0) {
        s.cola += dt * 0.55
        if (s.cola >= 1) largarCola()
      }
      setTique((t) => t + 1)
      id = requestAnimationFrame(passo)
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [fim])

  if (!fim) return null
  const s = S.current

  const noSvg = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const premir = (e: React.PointerEvent) => {
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    const p = noSvg(e)
    if (s.passo === 0) s.angAnt = Math.atan2(p.y - 130, p.x - W / 2)
    else if (s.passo === 1) {
      s.cx = Math.max(P0 + 8, Math.min(P1 - 8, p.x))
      s.baixo = true
    } else if (s.passo === 3) s.lambe = true
    else toque()
  }
  const mexer = (e: React.PointerEvent) => {
    const p = noSvg(e)
    if (s.passo === 0 && s.angAnt !== null) {
      const a = Math.atan2(p.y - 130, p.x - W / 2)
      let d = a - s.angAnt
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      s.rodado += Math.abs(d) * (180 / Math.PI)
      s.angAnt = a
    } else if (s.passo === 1) s.cx = Math.max(P0 + 8, Math.min(P1 - 8, p.x))
  }
  const largar = () => {
    s.angAnt = null
    s.baixo = false
    largarCola()
  }

  // (no telemóvel sem as teclas)
  const instr = (
    TOQUE
      ? [
          'Roda o grinder: arrasta o dedo em círculos à volta dele.',
          'Espalha a erva por igual: segura para deitar e arrasta para os lados. Carrega em Pronto quando estiver.',
          'Enrola: toca quando o marcador estiver na zona amarela. Três vezes.',
          'Lambe a cola: segura e larga quando estiver na zona (nem seca, nem encharcada).',
          '',
        ]
      : [
          'Roda o grinder: arrasta em círculos à volta dele (ou carrega em ← e →).',
          'Espalha a erva por igual: segura para deitar e mexe para os lados (ou espaço e ← →). Enter quando estiver pronta.',
          'Enrola: carrega (espaço, clique ou toque) quando o marcador estiver na zona amarela. Três vezes.',
          'Lambe a cola: segura e larga quando estiver na zona (nem seca, nem encharcada).',
          '',
        ]
  )[s.passo]

  return (
    <div className="enrolar" role="dialog" aria-modal="true" aria-label="Enrolar uma ganza">
      <div className="enrolar-caixa">
        <header className="enrolar-topo">
          <h2>Enrolar uma ganza</h2>
          <ol className="enrolar-passos">
            {PASSOS.map((p, i) => (
              <li key={p} className={i === s.passo ? 'agora' : i < s.passo ? 'feito' : ''}>
                <span>{i + 1}</span>
                {p}
              </li>
            ))}
          </ol>
        </header>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="enrolar-mesa" onPointerDown={premir} onPointerMove={mexer} onPointerUp={largar} onPointerCancel={largar}>
          <defs>
            <linearGradient id="madeira" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7a5232" />
              <stop offset="1" stopColor="#5d3c22" />
            </linearGradient>
            <pattern id="veios" width="140" height="22" patternUnits="userSpaceOnUse">
              <path d="M0 6 C35 2 70 10 140 5 M0 16 C40 19 90 12 140 17" stroke="#4b2f1a" strokeOpacity="0.35" fill="none" strokeWidth="1.4" />
            </pattern>
            <radialGradient id="erva" cx="0.4" cy="0.35" r="0.7">
              <stop offset="0" stopColor="#8fae4a" />
              <stop offset="1" stopColor="#4f6b26" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill="url(#madeira)" />
          <rect width={W} height={H} fill="url(#veios)" />
          {s.passo === 0 && <Grinder s={s} />}
          {s.passo === 1 && <Mortalha s={s} />}
          {s.passo === 2 && <Rolo s={s} />}
          {s.passo === 3 && <Cola s={s} />}
          {s.passo === 4 && <Resultado q={s.resultado ?? null} />}
          {s.avisoT > 0 && (
            <text x={W / 2} y={38} textAnchor="middle" className="enrolar-aviso" opacity={Math.min(1, s.avisoT * 2.5)}>
              {s.aviso}
            </text>
          )}
        </svg>
        <footer className="enrolar-baixo">
          {s.passo < 4 ? (
            <>
              <p>{instr}</p>
              <div className="enrolar-botoes">
                {s.passo === 1 && (
                  <button onClick={carregarPronto} disabled={s.fill.reduce((a, b) => a + b, 0) < 2}>
                    Pronto <kbd>Enter</kbd>
                  </button>
                )}
                <button className="secundario" onClick={() => fechar('desistiu')}>
                  Desistir <kbd>Esc</kbd>
                </button>
              </div>
            </>
          ) : (
            <>
              <p>{s.resultado ? `Dá ${BAFOS[s.resultado]} bafos.` : 'Lá se foi uma mortalha. A erva e o filtro ainda se aproveitam.'}</p>
              <div className="enrolar-botoes">
                <button onClick={() => fechar(s.resultado ?? null)}>
                  {s.resultado ? 'Guardar no stash' : 'Paciência'} <kbd>Enter</kbd>
                </button>
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}

/** 1. o grinder visto de cima: a tampa serrilhada roda com o que se arrasta; à volta, quanto já se moeu */
function Grinder({ s }: { s: Estado }) {
  const cx = W / 2
  const cy = 130
  const prog = Math.min(1, s.rodado / (VOLTAS * 360))
  const r = 92
  const arco = 2 * Math.PI * r
  const dentes = Array.from({ length: 36 }, (_, i) => i * 10)
  return (
    <g>
      <circle cx={cx} cy={cy + 6} r={78} fill="#000" opacity={0.25} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(28,19,16,0.5)" strokeWidth={8} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f2b705" strokeWidth={8} strokeDasharray={`${arco * prog} ${arco}`} transform={`rotate(-90 ${cx} ${cy})`} strokeLinecap="round" />
      <g transform={`rotate(${s.tampa} ${cx} ${cy})`}>
        <circle cx={cx} cy={cy} r={74} fill="#9aa0a6" />
        {dentes.map((a) => (
          <rect key={a} x={cx - 3} y={cy - 78} width={6} height={9} rx={1.5} fill="#7d838a" transform={`rotate(${a} ${cx} ${cy})`} />
        ))}
        <circle cx={cx} cy={cy} r={60} fill="#b8bdc2" />
        <circle cx={cx} cy={cy} r={60} fill="none" stroke="#8c9297" strokeWidth={2} />
        <path d={`M${cx} ${cy - 44} L${cx + 7} ${cy - 30} L${cx - 7} ${cy - 30} Z`} fill="#5f6469" />
        <circle cx={cx} cy={cy} r={6} fill="#8c9297" />
      </g>
      {/* a erva já moída a cair para o lado */}
      {Array.from({ length: Math.floor(prog * 26) }, (_, i) => (
        <circle key={i} cx={cx + 120 + ((i * 37) % 50) - 10} cy={cy + 40 + ((i * 23) % 36)} r={3 + (i % 3)} fill="url(#erva)" />
      ))}
    </g>
  )
}

/** 2. a mortalha (cinzenta, meio transparente) com o filtro branco à esquerda; a erva em montinhos por coluna */
function Mortalha({ s }: { s: Estado }) {
  const y0 = 120
  const y1 = 196
  const lc = (P1 - P0) / COLUNAS
  return (
    <g>
      <rect x={P0 - 50} y={y0 - 8} width={P1 - P0 + 66} height={y1 - y0 + 16} rx={3} fill="#c9c6bd" opacity={0.55} />
      <rect x={P0 - 50} y={y0 - 8} width={P1 - P0 + 66} height={y1 - y0 + 16} rx={3} fill="none" stroke="#e6e3da" strokeOpacity={0.5} />
      {/* filtro de cartão enrolado */}
      <rect x={P0 - 44} y={y0 + 18} width={38} height={y1 - y0 - 36} rx={4} fill="#f7f5ef" />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${P0 - 40 + i * 11} ${y0 + 22} q 6 ${(y1 - y0 - 44) / 2} 0 ${y1 - y0 - 44}`} stroke="#d8d4c8" fill="none" strokeWidth={1.4} />
      ))}
      {/* a linha do "cheio por igual" */}
      <line x1={P0} x2={P1} y1={y1 - 40} y2={y1 - 40} stroke="#f2b705" strokeDasharray="6 6" strokeOpacity={0.7} />
      {s.fill.map((f, i) => {
        const h = Math.min(f, 1.5) * 40
        const x = P0 + i * lc
        const cor = f > 1.32 ? '#c9752a' : '#4f6b26'
        return (
          <g key={i}>
            <path d={`M${x + 4} ${y1 - 4} Q ${x + lc / 2} ${y1 - 4 - h * 2} ${x + lc - 4} ${y1 - 4} Z`} fill="url(#erva)" stroke={cor} strokeOpacity={0.6} />
          </g>
        )
      })}
      {/* os dedos com a erva por cima do papel */}
      <g transform={`translate(${s.cx} ${y0 - 34})`}>
        <ellipse cx={0} cy={0} rx={22} ry={14} fill="#d9a57d" />
        <ellipse cx={-10} cy={4} rx={9} ry={7} fill="#c99068" />
        {s.baixo && s.resto > 0 && [0, 1, 2, 3].map((i) => <circle key={i} cx={-6 + ((i * 7) % 14)} cy={22 + ((s.cx + i * 13) % 26)} r={2.4} fill="#5d7a2c" />)}
      </g>
      {/* quanta erva ainda há no grinder */}
      <g transform={`translate(${W - 30} 40)`}>
        <rect x={0} y={0} width={10} height={150} rx={5} fill="rgba(28,19,16,0.55)" />
        <rect x={0} y={150 * (1 - s.resto / ERVA_TOTAL)} width={10} height={150 * (s.resto / ERVA_TOTAL)} rx={5} fill="#6f8f35" />
      </g>
    </g>
  )
}

/** 3. enrolar: a mortalha vai-se fechando à volta da erva a cada toque certo; em baixo, o marcador e a zona */
function Rolo({ s }: { s: Estado }) {
  const ronda = Math.min(2, s.ronda)
  const x = MARGEM + (W - 2 * MARGEM) * (0.5 + 0.5 * Math.sin(s.fase))
  const zx = MARGEM + (W - 2 * MARGEM) * s.zona
  const zl = (W - 2 * MARGEM) * LARG_ZONA[ronda]
  const aberto = 1 - s.ronda / 3
  return (
    <g>
      {/* a ganza a formar-se: cone cinzento, filtro branco, a aba da mortalha ainda por enrolar */}
      <path d={`M110 ${118 - 8} L470 ${118 - 16} L470 ${118 + 16} L110 ${118 + 8} Z`} fill="#4f6b26" />
      <path d={`M110 ${118 - 9} L470 ${118 - 17} L470 ${118 + 17} L110 ${118 + 9} Z`} fill="#a9a69d" opacity={0.55 + 0.35 * (1 - aberto)} />
      <rect x={80} y={110} width={32} height={17} rx={3} fill="#f7f5ef" />
      {aberto > 0 && <path d={`M110 ${118 + 9} L470 ${118 + 17} L470 ${118 + 17 + 46 * aberto} L110 ${118 + 9 + 30 * aberto} Z`} fill="#c9c6bd" opacity={0.6} />}
      {/* a barra */}
      <rect x={MARGEM} y={222} width={W - 2 * MARGEM} height={14} rx={7} fill="rgba(28,19,16,0.6)" />
      {s.ronda < 3 && <rect x={zx - zl / 2} y={222} width={zl} height={14} rx={7} fill="#f2b705" opacity={0.85} />}
      <rect x={x - 3} y={214} width={6} height={30} rx={3} fill="#fff" />
      <text x={W - MARGEM} y={210} textAnchor="end" className="enrolar-conta">
        {Math.min(3, s.ronda + 1)} de 3
      </text>
    </g>
  )
}

/** 4. a cola: a tira de cima brilha com a saliva; à direita, o medidor com a zona boa */
function Cola({ s }: { s: Estado }) {
  const c = Math.min(1, s.cola)
  return (
    <g>
      <path d="M110 108 L470 100 L470 136 L110 128 Z" fill="#a9a69d" opacity={0.9} />
      <rect x={80} y={110} width={32} height={17} rx={3} fill="#f7f5ef" />
      <path d="M112 109 L470 101" stroke="#e8f4ff" strokeWidth={4} strokeOpacity={c * 0.9} strokeLinecap="round" />
      <g transform={`translate(${W - 50} 40)`}>
        <rect x={0} y={0} width={16} height={190} rx={8} fill="rgba(28,19,16,0.6)" />
        <rect x={0} y={190 * (1 - 0.85)} width={16} height={190 * 0.25} fill="#f2b705" opacity={0.8} />
        <rect x={2} y={190 * (1 - c)} width={12} height={190 * c} rx={6} fill="#9fd3ff" opacity={0.85} />
      </g>
    </g>
  )
}

/** fim: a ganza como ficou */
function Resultado({ q }: { q: Qualidade | null }) {
  const titulo = q === 'perfeita' ? 'Ficou perfeita' : q === 'boa' ? 'Ficou boa' : q === 'torta' ? 'Ficou um bocado torta' : 'Desfez-se toda'
  return (
    <g>
      {q ? (
        <g transform={q === 'torta' ? 'rotate(-4 280 130) translate(0 6)' : undefined}>
          <path d={q === 'torta' ? 'M140 128 Q 300 100 440 118 L440 146 Q 300 126 140 140 Z' : 'M140 124 L440 114 L440 146 L140 138 Z'} fill="#a9a69d" />
          <rect x={112} y={123} width={30} height={16} rx={3} fill="#f7f5ef" />
          <path d="M440 114 Q 452 130 440 146" fill="#8f8b82" />
        </g>
      ) : (
        <g>
          <path d="M150 140 L270 132 L268 150 L152 156 Z" fill="#a9a69d" transform="rotate(8 210 145)" />
          <path d="M300 128 L430 122 L428 140 L302 146 Z" fill="#a9a69d" transform="rotate(-11 360 135)" />
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={200 + ((i * 41) % 200)} cy={170 + ((i * 17) % 40)} r={2.5} fill="#4f6b26" />
          ))}
        </g>
      )}
      <text x={W / 2} y={215} textAnchor="middle" className="enrolar-titulo">
        {titulo}
      </text>
    </g>
  )
}
