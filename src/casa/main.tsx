// Visita à Residência Oficial do Soneca (página própria: casa.html)
import { OrbitControls, Sky } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { Casa, useCasa } from './Casa'
import { Jogador, type Toque } from './Jogador'
import { COLISOES_MOVEIS, Mobilia } from './Mobilia'
import { COLISOES_PATIO, Patio } from './Patio'
import { COLISAO_PORTA_ENTRADA, PortaEntrada, Rua } from './Entrada'
import { COLISOES_PORTA_COZINHA, PortaCozinha } from './PortaCozinha'
import { COLISOES_PORTAS_INTERIORES, PortasInteriores } from './PortasInteriores'
import { COLISOES_VIZINHO, Vizinho } from './Vizinho'
import { CarroSoneca } from './Carro'
import { COLISOES_PORTOES, Portoes } from './Portoes'
import { PASSEIO } from './rua'
import { colisoes } from './paredes'
import { Mira, usarAlvo } from './interacao'
import { Estatico, SombrasEstaticas } from './estatico'
import { useFala } from './fala'
import { COLISAO_PERSONAIJE, Personaije } from './Personaije'
import { COLISAO_SONECA, INICIO_SONECA, Soneca } from './Soneca'
import { BarraAcoes } from './BarraAcoes'
import { Hotbox } from './Hotbox'
import { PEDIDO, pedidoDa, type Pedido } from './pedido'
import { Enrolar, MINIJOGO } from './Enrolar'
import { Inventario } from './PainelInventario'
import { Stash } from './Stash'
import { Objetivos } from './PainelObjetivos'
import { CasotaSimao, COLISAO_CASOTA, COLISAO_SIMAO, PAREDES_SIMAO, Simao } from './Simao'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { LUTA } from './luta'
import { LutaHUD } from './LutaHUD'
import { Cortina } from './Cortina'
import { LutaMotor } from './LutaMotor'
import { Ambiente, BotaoSom } from './Ambiente'
import { CentroControlo } from './CentroControlo'
import { CameraGaragem } from './CameraGaragem'
import { DIVISOES, divisaoEm } from './planta'
import { Carregar } from './Carregar'
import { Desempenho, DPR_MAX, SOMBRA, TOQUE } from './desempenho'
import './casa.css'

const q = new URLSearchParams(location.search)
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d)
// a visita entra dentro da sala, junto à porta da rua, a olhar para dentro de casa; o Soneca (quem joga, por omissão)
// começa sentado ao PC do quarto, com a câmara atrás dele a ver o jogo
const I0 = SOU_SONECA && !q.has('x') ? INICIO_SONECA : [4.05, 9.2, 0, 0, 0]
const INICIO: [number, number, number, number, number] = [num('x', I0[0]), num('z', I0[1]), num('yaw', I0[2]), num('pitch', I0[3]), num('pe', I0[4])]
const CIMA = q.has('cima')
// o smart do Soneca estacionado em frente à janela do quarto da mãe, encostado ao lado da casa, virado para oeste
const CARRO: [number, number, number] = [7.4, PASSEIO, 11.9]
const CARRO_COLISAO = [CARRO[0] - 1.36, CARRO[2] - 0.84, CARRO[0] + 1.36, CARRO[2] + 0.84, -1, 2.0]

function Cena({ toque, onDivisao, onAlvo }: { toque: React.MutableRefObject<Toque>; onDivisao: (n: string) => void; onAlvo: (n: string | null) => void }) {
  const casa = useCasa()
  const cs = useRef([...colisoes(casa.caixas), ...COLISOES_MOVEIS, ...COLISOES_PATIO, ...COLISOES_VIZINHO, ...COLISOES_PORTOES, CARRO_COLISAO, COLISAO_PORTA_ENTRADA, ...COLISOES_PORTA_COZINHA, ...COLISOES_PORTAS_INTERIORES, COLISAO_PERSONAIJE, COLISAO_SONECA, COLISAO_SIMAO, COLISAO_CASOTA])
  PAREDES_SIMAO.caixas = cs.current
  const ultima = useRef('')
  const posicao = useCallback(
    (x: number, z: number, pe: number) => {
      const d = divisaoEm(x, z)
      const n = pe > 2.5 ? 'Varanda do vizinho' : pe > 0.1 && x < -0.11 ? 'Escadas do vizinho' : d ? d.nome : 'Lá fora'
      if (n !== ultima.current) {
        ultima.current = n
        onDivisao(n)
      }
    },
    [onDivisao],
  )
  return (
    <>
      <Sky sunPosition={[30, 40, 20]} turbidity={6} rayleigh={1.2} />
      <hemisphereLight args={['#eef2f6', '#a39276', 1.15]} />
      <directionalLight position={[20, 26, 14]} intensity={2.2} color="#fff3e0" castShadow shadow-mapSize={[SOMBRA, SOMBRA]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-14, 14, 12, -12, 1, 70]} />
      </directionalLight>
      {/* luz de teto em cada divisão (quente, sem sombras) */}
      {DIVISOES.filter((d) => !d.exterior).map((d) => {
        const [x, y, w, h] = d.rects[0]
        return <pointLight key={d.id} position={[x + w / 2, 1.9, y + h / 2]} intensity={1.1} distance={Math.max(w, h) * 1.8} decay={1.2} color="#ffe6c4" />
      })}
      <SombrasEstaticas />
      {/* o que não se mexe é fundido por material (ver estatico.tsx); cada bloco é fundido à parte */}
      <Estatico>
        <Casa casa={casa} />
      </Estatico>
      <Estatico>
        <Mobilia />
      </Estatico>
      <Estatico>
        <Patio />
        <Portoes />
      </Estatico>
      <Estatico>
        <Rua />
        <Vizinho tx={casa.tx} />
      </Estatico>
      <Estatico>
        <CarroSoneca p={CARRO} />
      </Estatico>
      <PortaEntrada />
      <PortaCozinha />
      <PortasInteriores />
      <Personaije />
      <Soneca />
      {/* a câmara da garagem e o centro de controlo do Personaije (a câmara desenha o que vê depois dos NPCs) */}
      <Estatico>
        <CentroControlo />
        <CameraGaragem />
      </Estatico>
      <CasotaSimao />
      <Hotbox />
      <Stash />
      <Simao />
      <LutaMotor />
      <Ambiente />
      {!CIMA && <Mira onAlvo={onAlvo} />}
      {CIMA ? <OrbitControls target={[8, 0, 5]} /> : <Jogador caixas={cs.current} inicio={INICIO} toque={toque} onPosicao={posicao} />}
    </>
  )
}

/** ao alto (telemóvel em pé) abre-se a imagem para os lados: com os 60° de sempre via-se só uma fatia estreita
 *  (o zoom e não o fov, que o Jogador mexe com a moca) */
function AoAlto() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useEffect(() => {
    const a = size.width / size.height
    const cam = camera as THREE.PerspectiveCamera
    cam.zoom = a >= 1 ? 1 : Math.max(0.68, Math.sqrt(a))
    cam.updateProjectionMatrix()
  }, [camera, size])
  return null
}

/** joystick e olhar por toque */
function Toques({ toque, onToque }: { toque: React.MutableRefObject<Toque>; onToque: () => void }) {
  const [base, setBase] = useState<{ id: number; x: number; y: number; px: number; py: number } | null>(null)
  const olhar = useRef<{ id: number; x: number; y: number } | null>(null)
  const R = 55
  return (
    <div
      className="toques"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return
        onToque()
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        if (e.clientX < innerWidth / 2 && !base) setBase({ id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY })
        else if (!olhar.current) olhar.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (base && e.pointerId === base.id) {
          const dx = THREE.MathUtils.clamp((e.clientX - base.x) / R, -1, 1)
          const dy = THREE.MathUtils.clamp((e.clientY - base.y) / R, -1, 1)
          toque.current.mx = dx
          toque.current.mz = dy
          setBase({ ...base, px: base.x + dx * R, py: base.y + dy * R })
        } else if (olhar.current && e.pointerId === olhar.current.id) {
          toque.current.dx += e.clientX - olhar.current.x
          toque.current.dy += e.clientY - olhar.current.y
          olhar.current.x = e.clientX
          olhar.current.y = e.clientY
        }
      }}
      onPointerUp={(e) => {
        if (base && e.pointerId === base.id) {
          setBase(null)
          toque.current.mx = toque.current.mz = 0
        }
        if (olhar.current && e.pointerId === olhar.current.id) olhar.current = null
      }}
      onPointerCancel={() => {
        setBase(null)
        olhar.current = null
        toque.current.mx = toque.current.mz = 0
      }}
    >
      {base && (
        <>
          <div className="joy-base" style={{ left: base.x, top: base.y }} />
          <div className="joy-pega" style={{ left: base.px, top: base.py }} />
        </>
      )}
    </div>
  )
}

/** no telemóvel: a tecla V (a câmara nos olhos ou atrás do ombro) */
function BotaoCamara() {
  const [primeira, setPrimeira] = useState(JOGADOR.primeira)
  return (
    <button
      className="botao-camara"
      aria-pressed={primeira}
      onClick={() => {
        JOGADOR.primeira = !JOGADOR.primeira
        setPrimeira(JOGADOR.primeira)
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span>
        Câmara
        <small>{primeira ? 'nos olhos' : 'atrás'}</small>
      </span>
    </button>
  )
}

/** uma tecla no ecrã (o que a personagem pôs em PEDIDO), como se vê */
type Visto = { tecla: Pedido['tecla']; texto: string; resta?: number; carga?: number; dica?: string; segura: boolean }

/** uma tecla da ajuda */
const K = ({ children }: { children: React.ReactNode }) => <kbd>{children}</kbd>

function App() {
  const toque = useRef<Toque>({ mx: 0, mz: 0, dx: 0, dy: 0 })
  const [divisao, setDivisao] = useState('Sala')
  const [preso, setPreso] = useState(false)
  const [alvo, setAlvo] = useState<string | null>(null)
  const fala = useFala()
  const toqueEcra = TOQUE
  // no telemóvel, a dica de onde arrastar sai ao primeiro toque
  const [dicaToque, setDicaToque] = useState(true)
  const tirarDica = useCallback(() => setDicaToque(false), [])
  useEffect(() => {
    const f = () => setPreso(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', f)
    return () => document.removeEventListener('pointerlockchange', f)
  }, [])
  useEffect(() => {
    // E ou clique (com o rato preso) faz a tecla E que está no ecrã (o bafo, acender) ou usa o que está debaixo da
    // mira; R faz a segunda (enrolar). A enrolar, as teclas são do mini-jogo.
    // (o que se segura, o bafo, larga-se quando se larga a tecla ou o botão do rato)
    let seguro: Pedido | undefined
    const largar = () => {
      seguro?.largar?.()
      seguro = undefined
    }
    const usar = () => {
      if (MINIJOGO.aberto || LUTA.naArena) return
      const p = pedidoDa('E')
      if (p) {
        p.fazer()
        seguro = p
      } else usarAlvo()
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.repeat || MINIJOGO.aberto || LUTA.naArena) return
      if (e.code === 'KeyE') usar()
      else if (e.code === 'KeyR') pedidoDa('R')?.fazer()
    }
    const solta = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') largar()
    }
    const clique = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) usar()
    }
    const soltaRato = (e: MouseEvent) => {
      if (e.button === 0) largar()
    }
    addEventListener('keydown', tecla)
    addEventListener('keyup', solta)
    addEventListener('mousedown', clique)
    addEventListener('mouseup', soltaRato)
    addEventListener('blur', largar)
    return () => {
      removeEventListener('keydown', tecla)
      removeEventListener('keyup', solta)
      removeEventListener('mousedown', clique)
      removeEventListener('mouseup', soltaRato)
      removeEventListener('blur', largar)
    }
  }, [])
  // as teclas no ecrã (dar um bafo, acender, enrolar...): vê-se o que a personagem pôs em PEDIDO
  const [pedidos, setPedidos] = useState<Visto[]>([])
  useEffect(() => {
    // (a segurar, o medidor anda mais depressa)
    const i = setInterval(() => {
      const r = (x: number | undefined, n: number) => (x === undefined ? undefined : Math.round(x * n) / n)
      const agora: Visto[] = MINIJOGO.aberto ? [] : PEDIDO.lista.map((p) => ({ tecla: p.tecla, texto: p.texto, resta: r(p.resta, 50), carga: r(p.carga, 40), dica: p.dica, segura: !!p.largar }))
      setPedidos((v) => (v.length === agora.length && v.every((x, k) => x.tecla === agora[k].tecla && x.texto === agora[k].texto && x.resta === agora[k].resta && x.carga === agora[k].carga && x.dica === agora[k].dica) ? v : agora))
    }, 50)
    return () => clearInterval(i)
  }, [])
  const mira = !CIMA && (preso || toqueEcra || q.has('captura'))
  const listaPedidos = <Pedidos pedidos={pedidos} toqueEcra={toqueEcra} />
  return (
    <>
      <Canvas shadows dpr={DPR_MAX} camera={{ fov: 60, near: 0.05, far: 200, position: CIMA ? [8, 18, 18] : [INICIO[0], 1.6, INICIO[1]] }} gl={{ toneMapping: THREE.ACESFilmicToneMapping, preserveDrawingBuffer: q.has('captura'), powerPreference: 'high-performance' }}>
        <Desempenho />
        <AoAlto />
        <Cena toque={toque} onDivisao={setDivisao} onAlvo={setAlvo} />
      </Canvas>
      <Cortina />
      <Carregar />
      {toqueEcra && <Toques toque={toque} onToque={tirarDica} />}
      {mira && (
        <div className={alvo ? 'mira ativa' : 'mira'} aria-hidden="true">
          {alvo && !toqueEcra && (
            <span className="mira-acao">
              {alvo} <kbd>E</kbd>
            </span>
          )}
        </div>
      )}
      <div className="hud">
        <a className="voltar" href={import.meta.env.BASE_URL}>
          ← República
        </a>
        <div className="divisao">{divisao}</div>
      </div>
      <BotaoSom />
      {!preso && !toqueEcra && !CIMA && !q.has('captura') && LUTA.fase === 'nada' && (
        <div className="ajuda">
          <strong>{SOU_SONECA ? 'Hoje és o Rei Soneca' : 'Residência Oficial do Soneca'}</strong>
          {/* as teclas em três grupos: mexer, fazer e o resto */}
          <div className="ajuda-grupos">
            <dl>
              <div>
                <dt>{SOU_SONECA ? 'Levantar e andar' : 'Andar'}</dt>
                <dd>
                  <K>W</K>
                  <K>A</K>
                  <K>S</K>
                  <K>D</K>
                </dd>
              </div>
              <div>
                <dt>Correr</dt>
                <dd>
                  <K>Shift</K>
                </dd>
              </div>
              <div>
                <dt>Olhar</dt>
                <dd>
                  <K>Rato</K>
                </dd>
              </div>
            </dl>
            <dl>
              <div>
                <dt>{SOU_SONECA ? 'Usar' : 'Abrir'}</dt>
                <dd>
                  <K>E</K>
                </dd>
              </div>
              <div>
                <dt>Ações</dt>
                <dd>
                  <K>F</K>
                </dd>
              </div>
              <div>
                {SOU_SONECA ? <dt>Inventário</dt> : <dt>Sair</dt>}
                <dd>{SOU_SONECA ? <K>I</K> : <K>Esc</K>}</dd>
              </div>
            </dl>
            {/* (a visita não tem inventário, gestos nem câmara: o Esc fica na coluna do meio) */}
            {SOU_SONECA && (
              <dl>
                <div>
                  <dt>Gestos</dt>
                  <dd>
                    <K>1</K>–<K>4</K>
                  </dd>
                </div>
                <div>
                  <dt>Câmara</dt>
                  <dd>
                    <K>V</K>
                  </dd>
                </div>
                <div>
                  <dt>Sair</dt>
                  <dd>
                    <K>Esc</K>
                  </dd>
                </div>
              </dl>
            )}
          </div>
          <span className="ajuda-cta">{SOU_SONECA ? 'Clica para jogar' : 'Clica para entrar'}</span>
        </div>
      )}
      {!CIMA && <BarraAcoes visivel={mira} toque={toqueEcra} />}
      {toqueEcra ? (
        !CIMA && (
          // no telemóvel o que se faz com o dedo fica numa coluna à direita, por cima das Ações (longe do joystick)
          <div className="dedos">
            {SOU_SONECA && <BotaoCamara />}
            {listaPedidos}
            {mira && alvo && (
              <button className="mira-botao" onPointerDown={(e) => e.stopPropagation()} onClick={usarAlvo}>
                {alvo}
              </button>
            )}
          </div>
        )
      ) : (
        listaPedidos
      )}
      {SOU_SONECA && !CIMA && <Inventario visivel={mira} toque={toqueEcra} />}
      {SOU_SONECA && !CIMA && <Objetivos visivel={mira} toque={toqueEcra} />}
      <Enrolar />
      {!CIMA && <LutaHUD toque={toqueEcra} />}
      {fala && (
        <div className="fala" role="status">
          <strong>{fala.quem}</strong> {fala.texto}
        </div>
      )}
      {toqueEcra && dicaToque && !CIMA && (
        <div className="dica-toque" aria-hidden="true">
          <span className="dica-andar">Arrasta aqui para andar</span>
          <span className="dica-olhar">Arrasta aqui para olhar</span>
        </div>
      )}
    </>
  )
}

/** as teclas no ecrã (dar um bafo, acender, enrolar...) */
function Pedidos({ pedidos, toqueEcra }: { pedidos: Visto[]; toqueEcra: boolean }) {
  return (
    <>
      {pedidos.length > 0 && (
        <div className="pedidos">
          {pedidos.map((pedido) => (
            <button
              key={pedido.tecla}
              className={pedido.carga !== undefined ? 'pedido a-segurar' : 'pedido'}
              // as que se seguram fazem-se ao carregar e largam-se ao levantar o dedo; as outras ao clicar
              onPointerDown={(e) => {
                e.stopPropagation()
                if (!pedido.segura) return
                ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
                pedidoDa(pedido.tecla)?.fazer()
              }}
              onPointerUp={() => pedido.segura && pedidoDa(pedido.tecla)?.largar?.()}
              onPointerCancel={() => pedido.segura && pedidoDa(pedido.tecla)?.largar?.()}
              onClick={() => !pedido.segura && pedidoDa(pedido.tecla)?.fazer()}
            >
              {!toqueEcra && <kbd>{pedido.tecla}</kbd>}
              <span className="pedido-texto">
                {pedido.texto}
                {pedido.dica && <small>{pedido.dica}</small>}
              </span>
              {pedido.carga !== undefined ? (
                <span className="pedido-carga" role="meter" aria-label="Força do bafo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pedido.carga * 100)}>
                  <span style={{ width: `${Math.min(100, pedido.carga * 100)}%` }} className={pedido.carga > 0.8 ? 'perigo' : pedido.carga > 0.55 ? 'forte' : ''} />
                </span>
              ) : (
                pedido.resta !== undefined && (
                  <span className="pedido-ganza" aria-label={`Resta ${Math.round(pedido.resta * 100)}% da ganza`}>
                    <span className="pedido-papel" style={{ width: `${12 + 88 * pedido.resta}%` }} />
                  </span>
                )
              )}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
