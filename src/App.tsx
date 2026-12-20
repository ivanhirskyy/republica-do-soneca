import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import Senhas from './components/Senhas'
import { ARQUIVO, FEITOS, FEITOS_RESIDENCIA, FRASES, TICKER, type Foto } from './data'
import { FEITOS_CASA } from './casa/conquistas'
import { CHAVE_PROGRESSO, lerProgresso } from './casa/progresso'
import { usePersistente } from './store'
import type { EstatuaHandle } from './three/EstatuaReal'
import type { SimaoHandle } from './three/Simao'
import type { Gesto, PersonagemHandle } from './three/Personagem'

const Estatua = lazy(() => import('./three/EstatuaReal'))
const Simao = lazy(() => import('./three/Simao'))
const PersonaijeCena = lazy(() => import('./three/PersonaijeCena'))

function useVisivel<T extends Element>(margem = '200px') {
  const ref = useRef<T>(null)
  const [visivel, setVisivel] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisivel(e.isIntersecting), { rootMargin: margem })
    io.observe(el)
    return () => io.disconnect()
  }, [margem])
  return [ref, visivel] as const
}

function Estrela({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38" />
    </svg>
  )
}

function Topo() {
  return (
    <header className="topo">
      <a className="topo__marca" href="#inicio">
        <Estrela className="topo__estrela" />
        <span>República Popular do Soneca</span>
      </a>
      <nav className="topo__nav" aria-label="Secções">
        <a href="#senhas">Senhas</a>
        <a href="#arquivo">Arquivo</a>
        <a href="#simao">Don Simão</a>
        <a href="#personaije">Personaije</a>
        <a href="#feitos">Feitos</a>
        <a href={import.meta.env.BASE_URL + 'casa.html'}>Residência</a>
      </nav>
    </header>
  )
}

function Heroi() {
  const estatua = useRef<EstatuaHandle>(null)
  const [palco, visivel] = useVisivel<HTMLDivElement>('0px')
  const [frase, setFrase] = useState<string | null>(null)
  const [homenagens, setHomenagens] = usePersistente('soneca:homenagens', 0)
  const ultima = useRef(-1)
  const timer = useRef<number>()

  const falar = useCallback(() => {
    let i = Math.floor(Math.random() * FRASES.length)
    if (i === ultima.current) i = (i + 1) % FRASES.length
    ultima.current = i
    setFrase(FRASES[i])
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFrase(null), 3600)
  }, [])

  const homenagear = () => {
    setHomenagens((h) => h + 1)
    estatua.current?.venia()
  }

  return (
    <section id="inicio" className="heroi">
      <div className="heroi__texto">
        <h1 className="heroi__titulo">
          <span>Glória</span>
          <span>eterna ao</span>
          <span>Soneca</span>
        </h1>
        <p className="heroi__sub">
          Líder Supremo do servidor de Discord, amigo mais pobre da nação e único beneficiário das Senhas de Subsídio
          dos Rapazes.
        </p>
        <div className="heroi__acoes">
          <a className="btn btn--ouro btn--grande" href="#senhas">
            Ver as minhas senhas
          </a>
          <button className="btn btn--fantasma-claro btn--grande" onClick={homenagear}>
            Prestar homenagem
          </button>
          <a className="btn btn--fantasma-claro btn--grande" href={import.meta.env.BASE_URL + 'casa.html'}>
            Ser o Soneca na Residência
          </a>
        </div>
        <p className="heroi__contador" aria-live="polite">
          {homenagens === 0
            ? 'Ainda ninguém se curvou perante o Líder neste dispositivo.'
            : `${homenagens.toLocaleString('pt-PT')} ${homenagens === 1 ? 'vénia prestada' : 'vénias prestadas'} ao Líder neste dispositivo.`}
        </p>
      </div>
      <div className="heroi__palco" ref={palco}>
        <div className="heroi__raios" aria-hidden="true" />
        <Suspense fallback={<div className="palco-carregar">A erguer a estátua…</div>}>
          <Estatua ref={estatua} onToque={falar} ativo={visivel} />
        </Suspense>
        {frase && (
          <div className="balao" role="status" key={frase}>
            {frase}
          </div>
        )}
        <p className="heroi__dica">Arrasta para rodar a estátua. Toca-lhe para ele falar.</p>
      </div>
    </section>
  )
}

function Ticker() {
  const itens = [...TICKER, ...TICKER]
  return (
    <div className="ticker" role="marquee" aria-label="Notícias da Agência Central do Soneca">
      <div className="ticker__fita">
        {itens.map((t, i) => (
          <span key={i} className="ticker__item">
            <Estrela className="ticker__estrela" />
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}

function Arquivo() {
  const [aberta, setAberta] = useState<Foto | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberta && !d.open) d.showModal()
    if (!aberta && d.open) d.close()
  }, [aberta])
  return (
    <section id="arquivo" className="arquivo" aria-labelledby="arquivo-titulo">
      <div className="arquivo__cab">
        <h2 id="arquivo-titulo" className="titulo-seccao">
          Arquivo do Regime
        </h2>
        <p>Fotografias oficiais aprovadas pelo Ministério da Verdade dos Rapazes. Algumas foram restauradas, outras melhoradas.</p>
      </div>
      <div className="arquivo__parede">
        {ARQUIVO.map((f, i) => (
          <figure key={f.src} className="quadro" style={{ ['--r' as string]: `${((i * 37) % 7) - 3}deg` }}>
            <button className="quadro__btn" onClick={() => setAberta(f)} aria-label={`Ampliar: ${f.titulo}`}>
              <img src={f.src} alt={f.alt} loading="lazy" />
            </button>
            <figcaption className="placa">
              <strong>{f.titulo}</strong>
              <span>{f.legenda}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <dialog ref={ref} className="lightbox" onClose={() => setAberta(null)} onClick={() => setAberta(null)}>
        {aberta && (
          <figure>
            <img src={aberta.src} alt={aberta.alt} />
            <figcaption>
              <strong>{aberta.titulo}</strong> {aberta.legenda}
            </figcaption>
          </figure>
        )}
      </dialog>
    </section>
  )
}

const PESO_BASE = 14

function DonSimao({ onToast }: { onToast: (m: string) => void }) {
  const [ref, visivel] = useVisivel<HTMLDivElement>()
  const simao = useRef<SimaoHandle>(null)
  const [estado, setEstado] = usePersistente('soneca:simao', { peso: PESO_BASE, mijas: 0, kebabs: 0, cocos: 0 })
  const [coracoes, setCoracoes] = useState<number[]>([])

  const gordura = 1 + Math.min(0.55, (estado.peso - PESO_BASE) * 0.045)
  const poca = Math.min(1, estado.mijas * 0.22)
  const cocos = estado.cocos ?? 0
  const diagnostico =
    estado.peso < 15 ? 'ossos largos' : estado.peso < 17 ? 'fofinho' : estado.peso < 20 ? 'obeso com orgulho' : 'esfera'

  const festinhas = () => {
    simao.current?.festinhas()
    const id = Date.now()
    setCoracoes((c) => [...c, id])
    setTimeout(() => setCoracoes((c) => c.filter((x) => x !== id)), 1400)
  }

  return (
    <section id="simao" className="simao" aria-labelledby="simao-titulo">
      <div className="simao__texto">
        <h2 id="simao-titulo" className="titulo-seccao">
          Don Simão, Primeiro Cão da Nação
        </h2>
        <p>
          Salsicha de raça, rebaixado de nascença e acima do peso por convicção. Sobreviveu a uma operação misteriosa feita
          pelo Personaije, cujos detalhes continuam classificados.
        </p>
        <dl className="ficha">
          <div>
            <dt>Peso oficial</dt>
            <dd>{estado.peso.toFixed(1).replace('.', ',')} kg</dd>
          </div>
          <div>
            <dt>Diagnóstico</dt>
            <dd>{diagnostico}</dd>
          </div>
          <div>
            <dt>Kebabs comidos</dt>
            <dd>{estado.kebabs}</dd>
          </div>
          <div>
            <dt>Mijadelas no chão</dt>
            <dd>{estado.mijas}</dd>
          </div>
          <div>
            <dt>Cocós na sala</dt>
            <dd>{cocos}</dd>
          </div>
        </dl>
        <div className="simao__acoes">
          <button className="btn btn--ouro" onClick={() => simao.current?.kebab()}>
            Dar um kebab
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => simao.current?.mijar()}>
            Levar à rua
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => simao.current?.cagar()}>
            Fazer cocó
          </button>
          <button className="btn btn--fantasma-claro" onClick={festinhas}>
            Fazer festinhas
          </button>
          {(estado.mijas > 0 || cocos > 0 || estado.peso > PESO_BASE) && (
            <button
              className="btn btn--link"
              onClick={() => {
                setEstado({ peso: PESO_BASE, mijas: 0, kebabs: 0, cocos: 0 })
                onToast('O Don Simão foi ao veterinário. Voltou igual mas o chão está limpo.')
              }}
            >
              Ir ao veterinário
            </button>
          )}
        </div>
      </div>
      <div className="simao__palco" ref={ref}>
        <img className="simao__polaroid" src={import.meta.env.BASE_URL + 'img/simao.jpg'} alt="O verdadeiro Don Simão, um cão castanho e gordinho" loading="lazy" />
        <Suspense fallback={<div className="palco-carregar">A chamar o Simão…</div>}>
          <Simao
            ref={simao}
            ativo={visivel}
            gordura={gordura}
            poca={poca}
            cocos={cocos}
            onCagou={() => {
              setEstado((e) => ({ ...e, cocos: (e.cocos ?? 0) + 1 }))
              onToast(cocos === 0 ? 'Cocó fresquinho no meio da sala. O Líder decreta que a culpa é do Personaije.' : 'Mais um. A sala já tem mais cocós do que a conta do Soneca tem euros.')
            }}
            onToque={festinhas}
            onComeu={() => setEstado((e) => ({ ...e, peso: Math.round((e.peso + 0.4) * 10) / 10, kebabs: e.kebabs + 1 }))}
            onMijou={() => {
              setEstado((e) => ({ ...e, mijas: e.mijas + 1 }))
              onToast('Levaste-o à rua. Mijou na sala na mesma.')
            }}
          />
        </Suspense>
        {coracoes.map((id) => (
          <span key={id} className="coracao" aria-hidden="true">
            ♥
          </span>
        ))}
      </div>
    </section>
  )
}

function Personaije({ onToast }: { onToast: (m: string) => void }) {
  const [ref, visivel] = useVisivel<HTMLDivElement>()
  const p = useRef<PersonagemHandle>(null)
  const [estado, setEstado] = usePersistente('soneca:personaije', { cigarros: 0, kebabs: 0 })
  const momento = (g: Gesto) => {
    if (g === 'fumar') {
      setEstado((e) => ({ ...e, cigarros: e.cigarros + 1 }))
      onToast(estado.cigarros === 0 ? 'Fumou dentro de casa. O Soneca viu e não disse nada.' : 'Mais um na sala. As cortinas já são cor de tabaco.')
    } else if (g === 'entregar') {
      setEstado((e) => ({ ...e, kebabs: e.kebabs + 1 }))
      onToast('Kebab entregue à boquinha do Soneca. Gorjeta: zero euros.')
    }
  }
  const gesto = (g: Gesto) => p.current?.gesto(g)
  return (
    <section id="personaije" className="personaije" aria-labelledby="personaije-titulo">
      <div className="personaije__palco" ref={ref}>
        <Suspense fallback={<div className="palco-carregar">O Personaije está a estacionar a mota…</div>}>
          <PersonaijeCena ref={p} ativo={visivel} onMomento={momento} />
        </Suspense>
      </div>
      <div className="personaije__texto">
        <h2 id="personaije-titulo" className="titulo-seccao">
          O Personaije, Estafeta do Povo
        </h2>
        <p>
          Padrasto do Soneca e entregador oficial dos Melhores Kebabs. Traz os kebabs à boquinha do Soneca para ele não ter de
          sair de casa, fuma na sala sem pedir licença e é o cirurgião por trás da operação classificada do Don Simão.
        </p>
        <dl className="ficha">
          <div>
            <dt>Profissão</dt>
            <dd>Estafeta</dd>
          </div>
          <div>
            <dt>Kebabs entregues ao Soneca</dt>
            <dd>{estado.kebabs + 1312}</dd>
          </div>
          <div>
            <dt>Cigarros fumados na sala</dt>
            <dd>{estado.cigarros + 9047}</dd>
          </div>
          <div>
            <dt>Vezes que o Soneca reclamou</dt>
            <dd>0</dd>
          </div>
        </dl>
        <div className="simao__acoes">
          <button className="btn btn--ouro" onClick={() => gesto('entregar')}>
            Entregar um kebab
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => gesto('fumar')}>
            Acender um cigarro
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => gesto('acenar')}>
            Acenar
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => gesto('dancar')}>
            Dançar
          </button>
          <button className="btn btn--fantasma-claro" onClick={() => gesto('musculo')}>
            Mostrar o músculo
          </button>
        </div>
      </div>
    </section>
  )
}

/** os feitos desbloqueados na Residência (casa.html) neste aparelho: lê a mesma chave do localStorage que o jogo */
function FeitosResidencia() {
  const [feitos, setFeitos] = useState<Record<string, number>>({})
  useEffect(() => {
    const ler = () => setFeitos(lerProgresso().feitos)
    ler()
    // (jogou noutro separador: atualiza)
    const mudou = (e: StorageEvent) => (e.key === null || e.key === CHAVE_PROGRESSO) && ler()
    addEventListener('storage', mudou)
    return () => removeEventListener('storage', mudou)
  }, [])
  const tem = FEITOS_CASA.filter((f) => feitos[f.id]).sort((a, b) => feitos[b.id] - feitos[a.id])
  const casa = import.meta.env.BASE_URL + 'casa.html'
  const T = FEITOS_RESIDENCIA
  return (
    <div className={tem.length ? 'residencia-feitos' : 'residencia-feitos residencia-feitos--vazio'}>
      <div className="residencia-feitos__cab">
        <h3>{T.titulo}</h3>
        <p className="residencia-feitos__conta" aria-label={`${tem.length} de ${FEITOS_CASA.length} feitos`}>
          <span>{tem.length}</span>/{FEITOS_CASA.length}
        </p>
      </div>
      {tem.length ? (
        <>
          <p className="residencia-feitos__texto">{T.texto}</p>
          <ul className="residencia-feitos__lista">
            {tem.map((f) => (
              <li key={f.id}>
                <Estrela className="residencia-feitos__estrela" />
                <div>
                  <strong>{f.titulo}</strong>
                  <span>{f.texto}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="residencia-feitos__texto">{T.vazio}</p>
      )}
      <a className="btn btn--ouro" href={casa}>
        {tem.length ? T.ir : T.comecar}
      </a>
    </div>
  )
}

function Feitos() {
  const [promessas, setPromessas] = usePersistente('soneca:promessas', 0)
  return (
    <section id="feitos" className="feitos" aria-labelledby="feitos-titulo">
      <div className="feitos__cab">
        <h2 id="feitos-titulo" className="titulo-seccao">
          Feitos gloriosos do Camarada
        </h2>
        <p>Conquistas que os manuais escolares da República vão ensinar às próximas gerações.</p>
      </div>
      <ul className="feitos__lista">
        {FEITOS.map((f) => (
          <li key={f.titulo} className="feito">
            <Estrela className="feito__estrela" />
            <h3>{f.titulo}</h3>
            <p>{f.texto}</p>
          </li>
        ))}
      </ul>
      <FeitosResidencia />
      <div className="promessa">
        <p className="promessa__num" aria-live="polite">
          {promessas + 412}
        </p>
        <div>
          <p className="promessa__txt">vezes que o Líder prometeu deixar a ganza “para a semana”.</p>
          <button className="btn btn--fantasma-claro" onClick={() => setPromessas((p) => p + 1)}>
            Ele prometeu outra vez
          </button>
        </div>
      </div>
    </section>
  )
}

function Rodape() {
  return (
    <footer className="rodape">
      <img className="rodape__retrato" src={import.meta.env.BASE_URL + 'img/retrato-oficial.jpg'} alt="Retrato oficial do Soneca a preto e branco" loading="lazy" />
      <div>
        <p className="rodape__lema">O Líder vela por ti. Os rapazes pagam metade.</p>
        <p className="rodape__comite">
          Comité Central dos Rapazes: Bacardi, Snape, Meitolz e Absinto. Sede no Discord, delegações na Ruinha e no Raza.
        </p>
        <p className="rodape__nota">Site de gozo entre amigos. Nenhum Smart foi magoado na construção desta página.</p>
      </div>
    </footer>
  )
}

export default function App() {
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number>()
  const mostrar = useCallback((m: string) => {
    setToast(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 4200)
  }, [])
  return (
    <>
      <Topo />
      <main>
        <Heroi />
        <Ticker />
        <Senhas onToast={mostrar} />
        <Arquivo />
        <DonSimao onToast={mostrar} />
        <Personaije onToast={mostrar} />
        <Feitos />
      </main>
      <Rodape />
      <div className="toast" role="status" aria-live="polite" data-aberto={!!toast}>
        {toast}
      </div>
    </>
  )
}
