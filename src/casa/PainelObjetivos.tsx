// Os objetivos no ecrã: no canto de cima à esquerda, por baixo da divisão, o que há para fazer agora (o passo da
// instrução cívica, ou as tarefas do dia); a tecla O (ou tocar-lhe) abre o painel com a lista toda e os Feitos da
// Residência. Quando se cumpre alguma coisa, um aviso no meio de cima do ecrã (os feitos com estrela) e um visto
// animado no painel. A lógica está em objetivos.ts.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useAcoes } from './acoes'
import { FEITOS_CASA } from './conquistas'
import { MINIJOGO } from './Enrolar'
import { LUTA } from './luta'
import {
  AVISOS,
  decretoDeHoje,
  iniciarObjetivos,
  ouvirObjetivos,
  ROTULO,
  saltarTutorial,
  tarefasDeHoje,
  tirarAviso,
  TUTORIAL,
  tutorialFeito,
  ULTIMO,
  versaoObjetivos,
  type Aviso,
  type Tarefa,
} from './objetivos'
import { PROGRESSO } from './progressoVivo'

const DURACAO: Record<Aviso['tipo'], number> = { passo: 2400, tarefa: 3200, feito: 4600, instrucao: 5200, dia: 4600 }

function Estrela({ cheia = true }: { cheia?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={cheia ? 'obj-estrela' : 'obj-estrela vazia'}>
      <path d="M12 1.8l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.6l-6.3 3.6 1.5-7.1L1.8 9.2 9 8.4z" />
    </svg>
  )
}
/** o círculo do visto: vazio, ou com o visto desenhado (animado quando acabou de ficar feito) */
function Visto({ feito }: { feito: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" className="obj-visto">
      <circle cx="10" cy="10" r="8.5" />
      {feito && <path d="M5.6 10.4l3 3 5.8-6.6" />}
    </svg>
  )
}

const tempo = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function contaTarefa(t: Tarefa, n: number) {
  const v = Math.min(n, t.alvo)
  if (t.como === 's') return `${tempo(v)} / ${tempo(t.alvo)}`
  if (t.como === '%') return `${Math.round((100 * v) / t.alvo)}%`
  return `${Math.floor(v)}/${t.alvo}`
}

export function Objetivos({ visivel, toque }: { visivel: boolean; toque: boolean }) {
  useSyncExternalStore(ouvirObjetivos, versaoObjetivos)
  const [aberto, setAberto] = useState(false)
  const [aba, setAba] = useState<'tarefas' | 'feitos'>('tarefas')
  const [naLuta, setNaLuta] = useState(false)
  /** o passo ou tarefa que acabou de ficar feito (anima o visto) */
  const [brilho, setBrilho] = useState<string | null>(null)
  const visto = useRef({ passo: ULTIMO.passo, tarefa: ULTIMO.tarefa })

  useEffect(() => iniciarObjetivos(), [])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (MINIJOGO.aberto || LUTA.naArena || e.repeat) return
      if (e.code === 'KeyO') setAberto((a) => !a)
      else if (e.code === 'Escape') setAberto(false)
    }
    addEventListener('keydown', tecla)
    // (na porrada o ecrã é da luta)
    const i = setInterval(() => setNaLuta(LUTA.naArena || MINIJOGO.aberto), 300)
    return () => {
      removeEventListener('keydown', tecla)
      clearInterval(i)
    }
  }, [])
  useAcoes(31, () => [{ nome: 'Ver os objetivos', fazer: () => setAberto(true) }])

  // o visto anima quando um passo ou uma tarefa fica feito
  useEffect(() => {
    const v = visto.current
    let k: string | null = null
    if (ULTIMO.passo !== v.passo) k = `p${ULTIMO.passo}`
    else if (ULTIMO.tarefa !== v.tarefa) k = `t${ULTIMO.tarefa}`
    visto.current = { passo: ULTIMO.passo, tarefa: ULTIMO.tarefa }
    if (!k) return
    setBrilho(k)
    const t = setTimeout(() => setBrilho(null), 1600)
    return () => clearTimeout(t)
  })

  // os avisos: um de cada vez
  const aviso = AVISOS[0]
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => tirarAviso(aviso.n), DURACAO[aviso.tipo])
    return () => clearTimeout(t)
  }, [aviso])

  const instrucao = !tutorialFeito()
  const tarefas = tarefasDeHoje()
  const d = PROGRESSO.dia
  const nFeitos = FEITOS_CASA.filter((f) => PROGRESSO.feitos[f.id]).length
  const feitasHoje = tarefas.filter((t) => d.feitas.includes(t.id)).length
  const proxima = tarefas.find((t) => !d.feitas.includes(t.id))
  const passo = TUTORIAL[PROGRESSO.tutorial]

  const avisoEl = aviso && (
    <div key={aviso.n} className={`obj-aviso obj-aviso-${aviso.tipo}`} role="status" style={{ animationDuration: `${DURACAO[aviso.tipo]}ms` }}>
      {aviso.tipo === 'feito' ? (
        <span className="obj-aviso-selo" aria-hidden="true">
          <Estrela />
        </span>
      ) : (
        <Visto feito />
      )}
      <div>
        <small>{ROTULO[aviso.tipo]}</small>
        <strong>{aviso.titulo}</strong>
        {aviso.texto && <span>{aviso.texto}</span>}
      </div>
    </div>
  )

  // (na porrada os avisos descem, para não taparem as barras de vida e o relógio)
  const avisos = avisoEl && <div className={naLuta ? 'obj-avisos na-luta' : 'obj-avisos'}>{avisoEl}</div>
  if (naLuta || (!visivel && !aberto)) return avisos || null
  return (
    <>
      {avisos}
      <div className="obj" onPointerDown={(e) => e.stopPropagation()}>
        <button className={brilho ? 'obj-botao obj-pisca' : 'obj-botao'} onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
          {!toque && <kbd>O</kbd>}
          <span className="obj-botao-texto">
            <small>{instrucao ? `Instrução cívica ${PROGRESSO.tutorial + 1}/${TUTORIAL.length}` : `Tarefas do dia ${feitasHoje}/${tarefas.length}`}</small>
            <strong>{instrucao ? passo.texto : proxima ? proxima.texto : 'Tudo cumprido. Glória ao Líder!'}</strong>
          </span>
        </button>
        {aberto && (
          <section className="obj-painel" aria-label="Objetivos">
            <div className="obj-abas" role="tablist">
              <button role="tab" aria-selected={aba === 'tarefas'} onClick={() => setAba('tarefas')}>
                {instrucao ? 'Instrução' : 'Tarefas'}
              </button>
              <button role="tab" aria-selected={aba === 'feitos'} onClick={() => setAba('feitos')}>
                Feitos <span>{nFeitos}/{FEITOS_CASA.length}</span>
              </button>
            </div>
            {aba === 'tarefas' && instrucao && (
              <>
                <h2>Instrução cívica</h2>
                <p className="obj-sub">Manual do Líder Supremo, capítulo 1: a Residência.</p>
                <ol className="obj-lista">
                  {TUTORIAL.map((p, i) => {
                    const feito = i < PROGRESSO.tutorial
                    const agora = i === PROGRESSO.tutorial
                    return (
                      <li key={i} className={`${feito ? 'feito' : agora ? 'agora' : 'depois'}${brilho === `p${i}` ? ' acabou' : ''}`}>
                        <Visto feito={feito} />
                        <div>
                          <strong>{p.texto}</strong>
                          {agora && <small>{p.dica}</small>}
                        </div>
                      </li>
                    )
                  })}
                </ol>
                <button className="obj-saltar" onClick={saltarTutorial}>
                  Já conheço a casa: saltar a instrução
                </button>
              </>
            )}
            {aba === 'tarefas' && !instrucao && (
              <>
                <h2>Tarefas do dia</h2>
                <p className="obj-sub">Decreto n.º {decretoDeHoje()} do Comité Central. Mudam à meia-noite.</p>
                <ul className="obj-lista">
                  {tarefas.map((t) => {
                    const feito = d.feitas.includes(t.id)
                    const n = d.contas[t.conta] ?? 0
                    return (
                      <li key={t.id} className={`${feito ? 'feito' : 'agora'}${brilho === `t${t.id}` ? ' acabou' : ''}`}>
                        <Visto feito={feito} />
                        <div>
                          <span className="obj-linha">
                            <strong>{t.texto}</strong>
                            <small>{feito ? 'Cumprida' : contaTarefa(t, n)}</small>
                          </span>
                          <span className="obj-progresso" aria-hidden="true">
                            <span style={{ width: `${Math.min(100, (100 * n) / t.alvo)}%` }} />
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {feitasHoje === tarefas.length && <p className="obj-sub obj-gloria">O povo agradece. Amanhã há mais decretos.</p>}
              </>
            )}
            {aba === 'feitos' && (
              <>
                <h2>Feitos da Residência</h2>
                <p className="obj-sub">{nFeitos ? `${nFeitos} de ${FEITOS_CASA.length} para os manuais escolares.` : 'Ainda nenhum. A história espera por ti.'}</p>
                <ul className="obj-feitos">
                  {FEITOS_CASA.map((f) => {
                    const tem = !!PROGRESSO.feitos[f.id]
                    return (
                      <li key={f.id} className={tem ? 'tem' : ''}>
                        <Estrela cheia={tem} />
                        <div>
                          <strong>{f.titulo}</strong>
                          <small>{f.texto}</small>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
            <button className="obj-fechar" onClick={() => setAberto(false)}>
              Fechar {!toque && <kbd>O</kbd>}
            </button>
          </section>
        )}
      </div>
    </>
  )
}
