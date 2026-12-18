// O ecrã da porrada: as barras de vida e de fôlego dos dois, o relógio e as rondas, os avisos (Ronda 1, K.O.!,
// Contra-ataque!), o ecrã a piscar a vermelho quando se leva, a pausa (sem o rato preso) e o fim com as contas.
// E as teclas: enquanto há porrada, o soco, a defesa, a esquiva e o provocar são daqui (as outras teclas da casa
// não fazem nada; andar e mudar a câmara continuam).
import { useEffect, useRef, useState } from 'react'
import { desistir, ENTRADA, FOLEGO_MAX, LUTA, SEGURAR_FORTE, VIDA_MAX, type Lutador } from './luta'

const CAPTURA = new URLSearchParams(location.search).has('captura')
const ss = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function largarTudo() {
  if (ENTRADA.soco && ENTRADA.socoT <= SEGURAR_FORTE) ENTRADA.socoRapido = true
  ENTRADA.soco = ENTRADA.forte = ENTRADA.defender = false
}

export function LutaHUD({ toque }: { toque: boolean }) {
  const [, setTique] = useState(0)
  const ativo = useRef(false)

  // a desenhar enquanto há porrada (~30 vezes por segundo chega)
  useEffect(() => {
    let id = 0
    let ultimo = 0
    const passo = (agora: number) => {
      const lutar = LUTA.fase !== 'nada'
      if (lutar || ativo.current) {
        if (agora - ultimo > 33) {
          ultimo = agora
          setTique((t) => t + 1)
        }
        ativo.current = lutar
      }
      // sem o rato preso (no computador) a porrada pára
      const preso = !!document.pointerLockElement
      LUTA.pausa = !CAPTURA && !toque && !preso && (LUTA.fase === 'apresentar' || LUTA.fase === 'luta' || LUTA.fase === 'ko')
      id = requestAnimationFrame(passo)
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [toque])

  // no fim solta-se o rato para se poder escolher
  useEffect(() => {
    if (LUTA.fase === 'fim' && document.pointerLockElement) document.exitPointerLock()
  })

  // as teclas (na fase de captura: antes da casa)
  useEffect(() => {
    const baixo = (e: KeyboardEvent) => {
      if (!LUTA.naArena) return
      const c = e.code
      if (LUTA.fase === 'fim') {
        if (c === 'Enter') LUTA.escolha = 'desforra'
        else if (c === 'Escape' || c === 'Backspace') LUTA.escolha = 'voltar'
        if (c === 'Enter' || c === 'Escape' || c === 'Backspace') e.stopImmediatePropagation()
        return
      }
      const livre = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyV', 'Escape']
      if (livre.includes(c)) return
      e.stopImmediatePropagation()
      if (c === 'Space') e.preventDefault()
      if (e.repeat) return
      if (c === 'KeyJ') {
        ENTRADA.soco = true
        ENTRADA.socoT = 0
      } else if (c === 'KeyK' || c === 'KeyL') ENTRADA.defender = true
      else if (c === 'KeyE') ENTRADA.forte = true
      else if (c === 'Space') ENTRADA.esquivar = true
      else if (c === 'KeyQ') ENTRADA.provocar = true
    }
    const cima = (e: KeyboardEvent) => {
      if (!LUTA.naArena) return
      const c = e.code
      if (c === 'KeyJ') {
        if (ENTRADA.soco && ENTRADA.socoT <= SEGURAR_FORTE) ENTRADA.socoRapido = true
        ENTRADA.soco = false
      } else if (c === 'KeyK' || c === 'KeyL') ENTRADA.defender = false
      else if (c === 'KeyE') ENTRADA.forte = false
    }
    const rato = (e: MouseEvent) => {
      if (!LUTA.naArena || LUTA.fase === 'fim') return
      if (!document.pointerLockElement && !CAPTURA) return
      e.stopImmediatePropagation()
      if (e.button === 0) {
        ENTRADA.soco = true
        ENTRADA.socoT = 0
      } else if (e.button === 2) ENTRADA.defender = true
    }
    const ratoCima = (e: MouseEvent) => {
      if (!LUTA.naArena) return
      if (e.button === 0) {
        if (ENTRADA.soco && ENTRADA.socoT <= SEGURAR_FORTE) ENTRADA.socoRapido = true
        ENTRADA.soco = false
      } else if (e.button === 2) ENTRADA.defender = false
    }
    const menu = (e: MouseEvent) => LUTA.naArena && e.preventDefault()
    addEventListener('keydown', baixo, true)
    addEventListener('keyup', cima, true)
    addEventListener('mousedown', rato, true)
    addEventListener('mouseup', ratoCima, true)
    addEventListener('contextmenu', menu)
    addEventListener('blur', largarTudo)
    return () => {
      removeEventListener('keydown', baixo, true)
      removeEventListener('keyup', cima, true)
      removeEventListener('mousedown', rato, true)
      removeEventListener('mouseup', ratoCima, true)
      removeEventListener('contextmenu', menu)
      removeEventListener('blur', largarTudo)
    }
  }, [])

  // a lutar, o resto do ecrã da casa (o nome da divisão, o inventário, as ações) sai do caminho
  const lutar = LUTA.fase !== 'nada'
  useEffect(() => {
    document.body.classList.toggle('a-lutar', lutar)
  }, [lutar])

  const f = LUTA.fase
  if (f === 'nada') return null
  const { eu, ele } = LUTA
  // o preto ao entrar e ao sair
  const preto = f === 'entrar' || f === 'sair' ? ss(LUTA.t, 0, 0.6) * (1 - ss(LUTA.t, 0.75, 1.3)) : 0
  const barras = LUTA.naArena && f !== 'sair'
  const grandes = LUTA.anuncios.filter((a) => a.grande)
  const pequenos = LUTA.anuncios.filter((a) => !a.grande)
  const mostrarTeclas = (f === 'apresentar' && LUTA.ronda === 1) || LUTA.pausa
  return (
    <div className="luta" aria-live="polite">
      {LUTA.dor > 0.01 && <div className="luta-dor" style={{ opacity: Math.min(0.75, LUTA.dor * 0.7) }} />}
      {barras && (
        <header className="luta-topo">
          <Barra L={eu} lado="esq" />
          <div className="luta-relogio" aria-label={`Ronda ${LUTA.ronda}, faltam ${Math.ceil(LUTA.tempo)} segundos`}>
            <span className={LUTA.tempo < 10 && f === 'luta' ? 'pouco' : ''}>{Math.ceil(LUTA.tempo)}</span>
            <small>Ronda {LUTA.ronda}</small>
          </div>
          <Barra L={ele} lado="dir" />
        </header>
      )}
      {grandes.map((a, i) => (
        <div key={i + a.texto} className="luta-anuncio" style={{ opacity: Math.min(1, a.t * 8, (a.dur - a.t) * 4), transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * ss(a.t, 0, 0.18)})` }}>
          <strong>{a.texto}</strong>
          {a.sub && <span>{a.sub}</span>}
        </div>
      ))}
      {pequenos.map((a, i) => (
        <div key={i + a.texto} className={`luta-aviso ${a.de === 'ele' ? 'dir' : 'esq'}`} style={{ opacity: Math.min(1, a.t * 10, (a.dur - a.t) * 4) }}>
          {a.texto}
        </div>
      ))}
      {barras && f === 'luta' && eu.acao === 'carregar' && (
        <div className="luta-carga" aria-label="Soco forte a carregar">
          <span style={{ width: `${Math.min(100, eu.t * 100)}%` }} className={eu.t >= 1 ? 'cheio' : ''} />
          <small>{eu.t >= 1 ? 'Larga!' : 'Soco forte'}</small>
        </div>
      )}
      {barras && eu.moral > 0 && f === 'luta' && <div className="luta-moral">O próximo soco bate mais</div>}
      {mostrarTeclas && !toque && (
        <ul className="luta-teclas">
          <li>
            <kbd>Clique</kbd> ou <kbd>J</kbd> soco (carrega outra vez para o combo)
          </li>
          <li>
            Segura o clique ou <kbd>E</kbd> soco forte (parte a guarda)
          </li>
          <li>
            <kbd>Botão direito</kbd> ou <kbd>K</kbd> defender
          </li>
          <li>
            <kbd>Espaço</kbd> esquivar (para onde andas)
          </li>
          <li>
            <kbd>Q</kbd> provocar
          </li>
        </ul>
      )}
      {toque && barras && f !== 'fim' && <BotoesToque />}
      {LUTA.pausa && f !== 'fim' && (
        <div className="luta-pausa" role="dialog" aria-label="Pausa">
          <strong>Pausa</strong>
          <p>A porrada espera por ti.</p>
          <div>
            <button onClick={() => document.querySelector('canvas')?.requestPointerLock()}>Continuar</button>
            <button className="secundario" onClick={desistir}>
              Desistir
            </button>
          </div>
        </div>
      )}
      {f === 'fim' && <Fim />}
      {preto > 0.001 && <div className="luta-preto" style={{ opacity: preto }} />}
    </div>
  )
}

function Barra({ L, lado }: { L: Lutador; lado: 'esq' | 'dir' }) {
  const v = (L.vida / VIDA_MAX) * 100
  const vv = (L.vidaVista / VIDA_MAX) * 100
  return (
    <div className={`luta-barra ${lado} ${L.eu ? 'eu' : 'ele'}`}>
      <div className="luta-nome">
        <span>{L.nome}</span>
        <span className="luta-rondas" aria-label={`${L.rondas} rondas ganhas`}>
          {[0, 1].map((i) => (
            <i key={i} className={i < L.rondas ? 'ganha' : ''} />
          ))}
        </span>
      </div>
      <div className={`luta-vida ${v < 25 ? 'pouca' : ''}`} role="meter" aria-label={`Vida de ${L.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
        <span className="rasto" style={{ width: `${vv}%` }} />
        <span className="cheia" style={{ width: `${v}%` }} />
      </div>
      <div className="luta-folego" aria-label={`Fôlego de ${L.nome}`}>
        <span style={{ width: `${(L.folego / FOLEGO_MAX) * 100}%` }} className={L.folego < 25 ? 'pouco' : ''} />
      </div>
    </div>
  )
}

function BotoesToque() {
  const segurar = (liga: () => void, desliga: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation()
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      liga()
    },
    onPointerUp: desliga,
    onPointerCancel: desliga,
  })
  return (
    <div className="luta-botoes">
      <button
        className="soco"
        {...segurar(
          () => {
            ENTRADA.soco = true
            ENTRADA.socoT = 0
          },
          () => {
            if (ENTRADA.soco && ENTRADA.socoT <= SEGURAR_FORTE) ENTRADA.socoRapido = true
            ENTRADA.soco = false
          },
        )}
      >
        Soco
        <small>segura: forte</small>
      </button>
      <button
        {...segurar(
          () => (ENTRADA.defender = true),
          () => (ENTRADA.defender = false),
        )}
      >
        Defender
      </button>
      <button {...segurar(() => (ENTRADA.esquivar = true), () => {})}>Esquivar</button>
      <button className="pequeno" {...segurar(() => (ENTRADA.provocar = true), () => {})}>
        Provocar
      </button>
    </div>
  )
}

function Fim() {
  const { eu, ele, vencedor, registo } = LUTA
  const ganhei = vencedor === eu
  const pc = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—')
  const linhas: [string, string | number, string | number][] = [
    ['Socos dados', eu.stats.socos, ele.stats.socos],
    ['Acertados', `${eu.stats.acertos} (${pc(eu.stats.acertos, eu.stats.socos)})`, `${ele.stats.acertos} (${pc(ele.stats.acertos, ele.stats.socos)})`],
    ['Defendidos', eu.stats.defendidos, ele.stats.defendidos],
    ['Esquivas', eu.stats.esquivas, ele.stats.esquivas],
    ['Maior combo', eu.stats.maiorCombo, ele.stats.maiorCombo],
    ['Dano feito', Math.round(eu.stats.dano), Math.round(ele.stats.dano)],
  ]
  return (
    <section className={`luta-fim ${ganhei ? 'ganhou' : 'perdeu'}`} role="dialog" aria-label="Fim da porrada">
      <h2>{ganhei ? 'Ganhaste a porrada' : 'Levaste uma tareia'}</h2>
      <p className="luta-fim-sub">{ganhei ? 'O Personaije vai fumar lá para fora durante uns tempos.' : 'Vais acordar na tua cama, todo partido.'}</p>
      <div className="luta-fim-placar">
        <span>Rei Soneca</span>
        <strong>
          {eu.rondas} – {ele.rondas}
        </strong>
        <span>Personaije</span>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr">O quê</span>
            </th>
            <th scope="col">Tu</th>
            <th scope="col">Ele</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(([n, a, b]) => (
            <tr key={n}>
              <th scope="row">{n}</th>
              <td>{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="luta-registo">
        Contra o Personaije: {registo.vitorias} {registo.vitorias === 1 ? 'vitória' : 'vitórias'}, {registo.derrotas} {registo.derrotas === 1 ? 'derrota' : 'derrotas'}
      </p>
      <div className="luta-fim-botoes">
        <button onClick={() => (LUTA.escolha = 'desforra')}>
          Desforra <kbd>Enter</kbd>
        </button>
        <button className="secundario" onClick={() => (LUTA.escolha = 'voltar')}>
          Voltar para casa <kbd>Esc</kbd>
        </button>
      </div>
    </section>
  )
}
