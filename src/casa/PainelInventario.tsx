// O inventário do Soneca: tecla I (ou o botão no canto) abre a lista do que há no stash — as ganzas enroladas (e de
// que qualidade), a erva, as mortalhas e os filtros. Quando muda (enrolou, acendeu) aparece um aviso ao lado.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useAcoes } from './acoes'
import { MINIJOGO } from './Enrolar'
import { LUTA } from './luta'
import { GRAMAS, INV, NOME_QUALIDADE, ouvirInventario, versaoInventario, type Qualidade } from './inventario'

const ORDEM: Qualidade[] = ['perfeita', 'boa', 'torta']
const gramas = (g: number) => `${g.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} g`
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function useInventario() {
  useSyncExternalStore(ouvirInventario, versaoInventario)
  return INV
}

function Icone({ de }: { de: 'ganza' | 'erva' | 'mortalha' | 'filtro' }) {
  return (
    <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true">
      {de === 'ganza' && (
        <>
          <path d="M8 8 L29 6.5 L29 13.5 L8 12 Z" fill="#aaa79e" />
          <rect x="2" y="7.6" width="7" height="4.8" rx="1" fill="#f7f5ef" />
          <path d="M29 6.5 Q31.5 10 29 13.5" fill="#8f8b82" />
        </>
      )}
      {de === 'erva' && (
        <>
          <rect x="6" y="3" width="20" height="15" rx="2" fill="rgba(239,228,204,0.25)" stroke="#efe4cc" strokeOpacity="0.6" />
          <rect x="6" y="3" width="20" height="3" fill="#efe4cc" opacity="0.5" />
          <circle cx="12" cy="13" r="3.2" fill="#6f8f35" />
          <circle cx="18" cy="12" r="3.6" fill="#5d7a2c" />
          <circle cx="21" cy="15" r="2.4" fill="#86a845" />
        </>
      )}
      {de === 'mortalha' && (
        <>
          <rect x="5" y="4" width="22" height="13" rx="1.5" fill="#c7402d" />
          <rect x="8" y="2.5" width="16" height="3" fill="#e6e3da" />
          <rect x="9" y="8.5" width="14" height="2" fill="#f2b705" opacity="0.8" />
        </>
      )}
      {de === 'filtro' && (
        <>
          <rect x="4" y="5" width="24" height="10" rx="2" fill="#f7f5ef" />
          <path d="M8 6.5 q2.5 3.5 0 7 M13 6.5 q2.5 3.5 0 7 M18 6.5 q2.5 3.5 0 7 M23 6.5 q2.5 3.5 0 7" stroke="#cfcabd" fill="none" strokeWidth="1.2" />
        </>
      )}
    </svg>
  )
}

export function Inventario({ visivel, toque }: { visivel: boolean; toque: boolean }) {
  const inv = useInventario()
  const [aberto, setAberto] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const antes = useRef(inv.ganzas.length)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (MINIJOGO.aberto || LUTA.naArena || e.repeat) return
      if (e.code === 'KeyI') setAberto((a) => !a)
      else if (e.code === 'Escape') setAberto(false)
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [])
  useAcoes(30, () => [{ nome: 'Ver o inventário', fazer: () => setAberto(true) }])

  // o aviso quando o número de ganzas muda
  const n = inv.ganzas.length
  useEffect(() => {
    const d = n - antes.current
    antes.current = n
    if (!d) return
    setAviso(d > 0 ? `+1 ganza ${inv.ganzas[inv.ganzas.length - 1]}` : '−1 ganza')
    const t = setTimeout(() => setAviso(null), 2600)
    return () => clearTimeout(t)
  }, [n, inv.ganzas])

  if (!visivel && !aberto) return null
  const contas = ORDEM.map((q) => [q, inv.ganzas.filter((g) => g === q).length] as const).filter(([, c]) => c > 0)
  const daPara = Math.floor(inv.erva / GRAMAS + 1e-6)
  return (
    <div className="inv" onPointerDown={(e) => e.stopPropagation()}>
      <button className="inv-botao" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        {!toque && <kbd>I</kbd>}
        <Icone de="ganza" />
        <span>{n}</span>
        <span className="inv-rotulo">Inventário</span>
      </button>
      {aviso && !aberto && (
        <div className="inv-aviso" role="status">
          {aviso}
        </div>
      )}
      {aberto && (
        <section className="inv-painel" aria-label="Inventário">
          <h2>O stash do Soneca</h2>
          <ul>
            <li>
              <Icone de="ganza" />
              <div>
                <strong>{plural(n, 'ganza enrolada', 'ganzas enroladas')}</strong>
                <small>{contas.length ? contas.map(([q, c]) => `${c} ${NOME_QUALIDADE[q][c === 1 ? 0 : 1]}`).join(', ') : 'Nenhuma. Enrola uma no stash da garagem.'}</small>
              </div>
            </li>
            <li>
              <Icone de="erva" />
              <div>
                <strong>{gramas(inv.erva)} de erva</strong>
                <small>{daPara ? `Dá para ${plural(daPara, 'ganza', 'ganzas')}` : 'Acabou-se'}</small>
              </div>
            </li>
            <li>
              <Icone de="mortalha" />
              <div>
                <strong>{plural(inv.mortalhas, 'mortalha', 'mortalhas')}</strong>
                <small>Das finas, meio transparentes</small>
              </div>
            </li>
            <li>
              <Icone de="filtro" />
              <div>
                <strong>{plural(inv.filtros, 'filtro', 'filtros')}</strong>
                <small>De cartão</small>
              </div>
            </li>
          </ul>
          <p>As ganzas enrolam-se na mesinha da garagem e fumam-se no sofá. Uma perfeita dá mais bafos do que uma torta.</p>
          <button className="inv-fechar" onClick={() => setAberto(false)}>
            Fechar {!toque && <kbd>I</kbd>}
          </button>
        </section>
      )}
    </div>
  )
}
