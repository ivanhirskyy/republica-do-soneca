// A barra de ações: F abre (e fecha) a lista do que se pode fazer agora; escolhe-se com os números, com a roda do
// rato e clique, com as setas e Enter, ou a tocar. No telemóvel abre-se com o botão "Ações".
import { useEffect, useRef, useState } from 'react'
import { listarAcoes, type AcaoMenu } from './acoes'
import { MINIJOGO } from './Enrolar'
import { LUTA } from './luta'

export function BarraAcoes({ visivel, toque }: { visivel: boolean; toque: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [itens, setItens] = useState<AcaoMenu[]>([])
  const [sel, setSel] = useState(0)
  const agora = useRef({ aberto, itens, sel })
  agora.current = { aberto, itens, sel }

  const abrir = (sim: boolean) => {
    // já, sem esperar pelo React (a tecla seguinte pode chegar antes de voltar a desenhar)
    agora.current = sim ? { aberto: true, itens: listarAcoes(), sel: 0 } : { ...agora.current, aberto: false }
    setAberto(sim)
    if (sim) {
      setItens(agora.current.itens)
      setSel(0)
    }
  }
  const usar = (a?: AcaoMenu) => {
    if (!a) return
    abrir(false)
    a.fazer()
  }

  // aberta, a lista acompanha o que muda (o Simão adormece, o Soneca senta-se...)
  useEffect(() => {
    if (!aberto) return
    const i = setInterval(() => setItens(listarAcoes()), 300)
    return () => clearInterval(i)
  }, [aberto])

  useEffect(() => {
    // na fase de captura: com a barra aberta os números e o clique são dela (não fazem gestos nem usam a mira)
    const tecla = (e: KeyboardEvent) => {
      const { aberto, itens, sel } = agora.current
      // (a enrolar, as teclas são do mini-jogo)
      if (MINIJOGO.aberto || LUTA.naArena) return
      if (e.code === 'KeyF') {
        if (!e.repeat) abrir(!aberto)
        e.stopImmediatePropagation()
        return
      }
      if (!aberto) return
      const n = /^Digit([1-9])$/.exec(e.code)
      if (n) {
        e.stopImmediatePropagation()
        usar(itens[Number(n[1]) - 1])
      } else if (e.code === 'Escape') abrir(false)
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        e.preventDefault()
        if (itens.length) setSel((sel + (e.code === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length)
      } else if (e.code === 'Enter') usar(itens[sel])
    }
    const roda = (e: WheelEvent) => {
      const { aberto, itens, sel } = agora.current
      if (!aberto || !itens.length || !e.deltaY) return
      setSel((sel + Math.sign(e.deltaY) + itens.length) % itens.length)
    }
    const clique = (e: MouseEvent) => {
      const { aberto, itens, sel } = agora.current
      if (!aberto || e.button !== 0 || !document.pointerLockElement) return
      e.stopImmediatePropagation()
      usar(itens[sel])
    }
    addEventListener('keydown', tecla, true)
    addEventListener('wheel', roda, { passive: true })
    addEventListener('mousedown', clique, true)
    return () => {
      removeEventListener('keydown', tecla, true)
      removeEventListener('wheel', roda)
      removeEventListener('mousedown', clique, true)
    }
  }, [])

  if (!visivel && !aberto) return null
  return (
    <div className="acoes" onPointerDown={(e) => e.stopPropagation()}>
      {aberto && (
        <div className="acoes-lista" role="menu" aria-label="Ações">
          {itens.length ? (
            itens.map((a, i) => (
              <button key={a.nome} role="menuitem" className={i === sel ? 'acao sel' : 'acao'} onMouseEnter={() => setSel(i)} onClick={() => usar(a)}>
                {i < 9 && !toque && <kbd>{i + 1}</kbd>}
                {a.nome}
              </button>
            ))
          ) : (
            <p className="acoes-vazio">Agora não há nada para fazer.</p>
          )}
        </div>
      )}
      {toque ? (
        <button className="acoes-botao" aria-expanded={aberto} onClick={() => abrir(!aberto)}>
          Ações
        </button>
      ) : (
        <div className="acoes-dica">
          <kbd>F</kbd> {aberto ? 'Fechar' : 'Ações'}
        </div>
      )}
    </div>
  )
}
