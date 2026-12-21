// Razões para voltar à Residência: a instrução cívica da primeira visita (uns passos seguidos: levantar do PC, ir à
// garagem, enrolar, fumar, chamar o Simão), depois três tarefas do dia que mudam todos os dias (escolhidas pela data,
// iguais para quem jogar no mesmo dia) e os Feitos da Residência (conquistas.ts). Tudo sai dos eventos (eventos.ts):
// conta-se o que o Soneca faz (PROGRESSO.stats, para sempre; PROGRESSO.dia.contas, só hoje) e vê-se o que ficou
// cumprido. O painel e os avisos estão em PainelObjetivos.tsx; o que fica guardado no browser em progressoVivo.ts.
// Só conta quem joga como Soneca (na ?visita não há nada disto).
import { FEITOS_CASA } from './conquistas'
import { emitir, ouvir, type Eventos, type NomeEvento } from './eventos'
import { HOTBOX, naGaragem } from './Hotbox'
import { LUTA } from './luta'
import { VIDA } from './npc'
import { gravar, PROGRESSO } from './progressoVivo'
import { JOGADOR } from './quemJoga'
import { horaDeDormir } from './tempo'

// ---------- a instrução cívica ----------
export interface Passo {
  texto: string
  dica: string
  ev: NomeEvento
  /** o evento só conta se... */
  se?: (dados: never) => boolean
}
const passo = <K extends NomeEvento>(texto: string, dica: string, ev: K, se?: (d: Eventos[K]) => boolean): Passo => ({ texto, dica, ev, se: se as Passo['se'] })
export const TUTORIAL: Passo[] = [
  passo('Levanta-te da cadeira do PC', 'WASD para andar. O MMO aguenta-se sem ti.', 'levantou'),
  passo('Vai à garagem', 'Pela cozinha e pelo pátio das traseiras.', 'na-garagem'),
  passo('Enrola uma ganza', 'Aponta para o stash na mesinha da garagem e carrega em E.', 'ganza-enrolada', (d) => d.qual !== null),
  passo('Fuma-a até ao fim', 'No sofá: E acende, segurar E puxa mais. Não exageres.', 'ganza-acabada'),
  passo('Chama o Simão', 'F abre as ações. Se ele se fizer de surdo, insiste.', 'simao-chamado', (d) => d.veio),
]
export const tutorialFeito = () => PROGRESSO.tutorial >= TUTORIAL.length

// ---------- as tarefas do dia ----------
export interface Tarefa {
  id: string
  texto: string
  /** a conta de hoje que tem de chegar ao alvo */
  conta: string
  alvo: number
  /** para não calharem três da mesma coisa */
  grupo: 'ganza' | 'simao' | 'porrada' | 'casa'
  /** como se mostra a conta: vezes, segundos ou percentagem */
  como?: 's' | '%'
}
export const TAREFAS: Tarefa[] = [
  { id: 'bafos', texto: 'Dar 12 bafos', conta: 'bafos', alvo: 12, grupo: 'ganza' },
  { id: 'fortes', texto: 'Dar 3 bafos bem puxados', conta: 'bafosFortes', alvo: 3, grupo: 'ganza' },
  { id: 'enrolar2', texto: 'Enrolar 2 ganzas', conta: 'enroladas', alvo: 2, grupo: 'ganza' },
  { id: 'perfeita', texto: 'Enrolar uma ganza perfeita', conta: 'perfeitas', alvo: 1, grupo: 'ganza' },
  { id: 'fumar2', texto: 'Fumar 2 ganzas até ao fim', conta: 'fumadas', alvo: 2, grupo: 'ganza' },
  { id: 'tossir', texto: 'Tossir como um campeão (2 vezes)', conta: 'tosses', alvo: 2, grupo: 'ganza' },
  { id: 'hotbox', texto: 'Encher a garagem de fumo', conta: 'hotbox', alvo: 60, grupo: 'ganza', como: '%' },
  { id: 'madrugada', texto: 'Fumar uma ganza de madrugada sem acordar o Personaije', conta: 'madrugada', alvo: 1, grupo: 'ganza' },
  { id: 'festinhas', texto: 'Fazer 3 festinhas ao Simão', conta: 'festinhas', alvo: 3, grupo: 'simao' },
  { id: 'passeio', texto: 'Passear o Simão pela casa durante 1 minuto', conta: 'simaoSegue', alvo: 60, grupo: 'simao', como: 's' },
  { id: 'chamar', texto: 'Chamar o Simão 3 vezes', conta: 'chamadas', alvo: 3, grupo: 'simao' },
  { id: 'vitoria', texto: 'Ganhar uma porrada ao Personaije', conta: 'vitorias', alvo: 1, grupo: 'porrada' },
  { id: 'ko', texto: 'Deitar o Personaije por K.O.', conta: 'kos', alvo: 1, grupo: 'porrada' },
  { id: 'combo', texto: 'Acertar 3 socos seguidos', conta: 'maiorCombo', alvo: 3, grupo: 'porrada' },
  { id: 'sesta', texto: 'Dormir uma sesta oficial', conta: 'sonecas', alvo: 1, grupo: 'casa' },
  { id: 'bola', texto: 'Ver a bola no cadeirão da sala', conta: 'tv', alvo: 1, grupo: 'casa' },
  { id: 'farmar', texto: 'Voltar ao PC para farmar', conta: 'pc', alvo: 1, grupo: 'casa' },
]
/** contas em que vale a maior (não se somam) */
const MAXIMOS = new Set(['hotbox', 'maiorCombo'])

const hojeData = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** o número do decreto de hoje (o dia do ano) */
export const decretoDeHoje = () => {
  const d = new Date()
  return Math.floor((+d - +new Date(d.getFullYear(), 0, 0)) / 86400000)
}
/** as três de um dia: baralhadas com a data como semente, uma de cada grupo se der */
export function tarefasDo(data: string): Tarefa[] {
  let h = 2166136261
  for (const c of data) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const aleatorio = () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const baralho = [...TAREFAS]
  for (let i = baralho.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[baralho[i], baralho[j]] = [baralho[j], baralho[i]]
  }
  const escolhidas: Tarefa[] = []
  for (const t of baralho) if (escolhidas.length < 3 && !escolhidas.some((e) => e.grupo === t.grupo)) escolhidas.push(t)
  return escolhidas
}
export const tarefasDeHoje = () => tarefasDo(PROGRESSO.dia.data || hojeData())

/** passou a meia-noite (ou é a primeira vez): tarefas novas */
function verDia() {
  const hoje = hojeData()
  if (PROGRESSO.dia.data === hoje) return
  PROGRESSO.dia = { data: hoje, contas: {}, feitas: [] }
  mudou()
}

// ---------- os avisos e quem os mostra ----------
export interface Aviso {
  n: number
  tipo: 'feito' | 'tarefa' | 'passo' | 'instrucao' | 'dia'
  /** o que se lê em grande (o feito, a tarefa, o passo) e o resto por baixo */
  titulo: string
  texto: string
}
/** o rótulo por cima de cada aviso */
export const ROTULO: Record<Aviso['tipo'], string> = {
  feito: 'Feito da Residência',
  tarefa: 'Tarefa do dia cumprida',
  passo: 'Instrução cívica',
  instrucao: 'Instrução cívica concluída',
  dia: 'Tarefas do dia cumpridas',
}
const OUVINTES = new Set<() => void>()
let versao = 0
let nAviso = 0
export const AVISOS: Aviso[] = []
function mudou() {
  versao++
  gravar()
  OUVINTES.forEach((f) => f())
}
export const ouvirObjetivos = (f: () => void) => (OUVINTES.add(f), () => void OUVINTES.delete(f))
export const versaoObjetivos = () => versao
function avisar(tipo: Aviso['tipo'], titulo: string, texto: string) {
  AVISOS.push({ n: ++nAviso, tipo, titulo, texto })
}
/** o aviso que se está a ver saiu */
export function tirarAviso(n: number) {
  const i = AVISOS.findIndex((a) => a.n === n)
  if (i >= 0) AVISOS.splice(i, 1)
  versao++
  OUVINTES.forEach((f) => f())
}
/** o último passo ou tarefa que ficou cumprido (o painel faz-lhe a animação) */
export const ULTIMO = { passo: -1, tarefa: '' }

// ---------- as contas e o que desbloqueiam ----------
const st = (k: string) => PROGRESSO.stats[k] ?? 0
const hoje = (k: string) => PROGRESSO.dia.contas[k] ?? 0

export function desbloquear(id: string) {
  if (PROGRESSO.feitos[id]) return
  const f = FEITOS_CASA.find((x) => x.id === id)
  if (!f) return
  PROGRESSO.feitos[id] = Date.now()
  avisar('feito', f.titulo, f.texto)
  mudou()
}

function contar(k: string, n = 1) {
  verDia()
  const c = PROGRESSO.dia.contas
  if (MAXIMOS.has(k)) {
    PROGRESSO.stats[k] = Math.max(st(k), n)
    if (tutorialFeito()) c[k] = Math.max(c[k] ?? 0, n)
  } else {
    PROGRESSO.stats[k] = st(k) + n
    // (as tarefas do dia só contam depois da instrução, para não aparecerem já feitas)
    if (tutorialFeito()) c[k] = (c[k] ?? 0) + n
  }
  verTarefas()
  mudou()
}

function verTarefas() {
  if (!tutorialFeito()) return
  const d = PROGRESSO.dia
  const lista = tarefasDeHoje()
  let nova = false
  for (const t of lista) {
    if (d.feitas.includes(t.id) || hoje(t.conta) < t.alvo) continue
    d.feitas.push(t.id)
    ULTIMO.tarefa = t.id
    nova = true
    avisar('tarefa', t.texto, '')
  }
  if (nova && lista.every((t) => d.feitas.includes(t.id))) {
    PROGRESSO.stats.dias = st('dias') + 1
    avisar('dia', 'Glória ao trabalhador exemplar', 'O Comité Central reconhece o esforço. Amanhã há mais.')
    desbloquear('trabalhador')
  }
}

function avancarTutorial(ev: NomeEvento, dados: unknown) {
  if (tutorialFeito()) return
  const p = TUTORIAL[PROGRESSO.tutorial]
  if (p.ev !== ev || (p.se && !p.se(dados as never))) return
  ULTIMO.passo = PROGRESSO.tutorial
  PROGRESSO.tutorial++
  if (tutorialFeito()) {
    avisar('instrucao', 'O Líder está pronto para governar', 'A partir de agora há tarefas novas todos os dias.')
    verDia()
    desbloquear('instrucao')
  } else avisar('passo', p.texto, '')
  mudou()
}
/** saltar a instrução (quem já cá veio antes) */
export function saltarTutorial() {
  PROGRESSO.tutorial = TUTORIAL.length
  verDia()
  mudou()
}

let tossesNestaGanza = 0
/** a ganza de agora foi acesa de madrugada e o Personaije ainda não acordou */
let ganzaDaMadrugada = false
let koSeguidos = 0
let segueResto = 0

/** liga os eventos às contas (uma vez) */
function ligar() {
  // a instrução vê todos os eventos (cada passo diz qual quer)
  for (const ev of new Set(TUTORIAL.map((p) => p.ev))) ouvir(ev, (d) => avancarTutorial(ev, d))
  ouvir('sentou', ({ onde }) => {
    if (onde === 'garagem') avancarTutorial('na-garagem', undefined)
    if (onde === 'pc' || onde === 'tv') contar(onde)
  })
  ouvir('adormeceu', () => {
    contar('sonecas')
    desbloquear('sesta')
  })
  ouvir('ganza-acesa', () => {
    tossesNestaGanza = 0
    ganzaDaMadrugada = horaDeDormir()
    contar('acesas')
  })
  ouvir('bafo', ({ forca }) => {
    contar('bafos')
    if (forca >= 0.75) contar('bafosFortes')
    if (st('bafos') >= 100) desbloquear('pulmao')
  })
  ouvir('tosse', () => {
    contar('tosses')
    if (++tossesNestaGanza >= 3) desbloquear('tosse')
  })
  ouvir('ganza-acabada', () => {
    contar('fumadas')
    desbloquear('primeira')
    // acesa e acabada de madrugada, com ele a dormir na cama o tempo todo
    if (ganzaDaMadrugada && horaDeDormir() && VIDA.personaije.modo === 'cama') {
      contar('madrugada')
      if (st('madrugada') >= 3) desbloquear('turno')
    }
    ganzaDaMadrugada = false
  })
  ouvir('personaije-acordou', () => {
    ganzaDaMadrugada = false
    contar('acordou')
  })
  ouvir('ganza-enrolada', ({ qual }) => {
    if (!qual) return
    contar('enroladas')
    if (qual === 'perfeita') {
      contar('perfeitas')
      desbloquear('perfeita')
    }
    if (st('enroladas') >= 10) desbloquear('enrolador')
  })
  ouvir('simao-chamado', ({ veio }) => {
    contar('chamadas')
    if (!veio) desbloquear('surdo')
  })
  ouvir('simao-festinha', () => {
    contar('festinhas')
    if (st('festinhas') >= 25) desbloquear('festinhas')
  })
  ouvir('simao-segue', ({ dt }) => {
    // (conta-se ao segundo, para não gravar a cada frame)
    segueResto += dt
    if (segueResto < 1) return
    const s = Math.floor(segueResto)
    segueResto -= s
    contar('simaoSegue', s)
    if (st('simaoSegue') >= 300) desbloquear('amigo')
  })
  ouvir('porrada-desafio', () => {
    contar('porradas')
    if (VIDA.confronto === 'discutir') desbloquear('resposta')
  })
  ouvir('porrada-ronda', ({ ganhou, ko }) => {
    if (ganhou) contar('rondas')
    if (ganhou && ko) {
      contar('kos')
      if (++koSeguidos >= 3) desbloquear('tri-ko')
    } else koSeguidos = 0
  })
  ouvir('porrada-fim', ({ ganhou, limpa, maiorCombo }) => {
    if (maiorCombo > 0) contar('maiorCombo', maiorCombo)
    if (maiorCombo >= 5) desbloquear('combo')
    if (ganhou) {
      contar('vitorias')
      desbloquear('campeao')
      if (limpa) desbloquear('limpa')
    } else {
      contar('derrotas')
      desbloquear('derrota')
    }
  })
  ouvir('confronto-visto', () => contar('vistos'))
  ouvir('confronto-apanhado', () => {
    contar('apanhado')
    if (st('apanhado') >= 3) desbloquear('cam01')
  })
  ouvir('confronto-fugiu', () => {
    contar('fugas')
    desbloquear('fuga')
  })
  ouvir('hotbox', ({ nivel }) => {
    const pc = Math.round(nivel * 100)
    if (pc > hoje('hotbox') || pc > st('hotbox')) contar('hotbox', pc)
    if (nivel >= 1.2) desbloquear('nevoeiro')
  })
}

// ---------- o vigia: o que se vê de fora (onde está o Soneca, o fumo, o Personaije) passa a eventos ----------
const LUGARES = new Set(['pc', 'garagem', 'tv', 'cama'])
let antes = { modo: '', garagem: false, confronto: 'nada' as string, cama: 0, dormiu: false, hotbox: 0, t: 0 }
function vigiar(dt: number) {
  const a = antes
  a.t += dt
  const modo = VIDA.soneca.modo
  // (a primeira vez que se vê onde está, ao abrir, não conta como sentar-se)
  if (modo !== a.modo && a.modo === '') a.modo = modo
  if (modo !== a.modo) {
    if (LUGARES.has(a.modo) && modo === 'livre') emitir('levantou', { de: a.modo })
    if (LUGARES.has(modo)) emitir('sentou', { onde: modo })
    a.cama = 0
    a.dormiu = false
    a.modo = modo
  }
  // na cama: deita-se e adormece (Soneca.tsx fala a dormir aos 6 s de deitado)
  if (modo === 'cama' && !a.dormiu && (a.cama += dt) > 8) {
    a.dormiu = true
    emitir('adormeceu')
  }
  const g = naGaragem(JOGADOR.corpo.x, JOGADOR.corpo.y)
  if (g && !a.garagem) emitir('na-garagem')
  // (se o passo chegar quando já lá está, também conta)
  else if (g) avancarTutorial('na-garagem', undefined)
  a.garagem = g
  const c = VIDA.confronto
  if (c !== a.confronto) {
    if (c === 'caminho') emitir('confronto-visto')
    else if (c === 'discutir') emitir('confronto-apanhado')
    else if (a.confronto === 'discutir' && c === 'fim' && modo !== 'garagem' && LUTA.fase === 'nada') emitir('confronto-fugiu')
    a.confronto = c
  }
  if (a.t > 1) {
    a.t = 0
    if (Math.abs(HOTBOX.nivel - a.hotbox) > 0.01) {
      a.hotbox = HOTBOX.nivel
      emitir('hotbox', { nivel: HOTBOX.nivel })
    }
    verDia()
  }
}

let ligado = false
/** começa a contar (o painel chama ao montar); devolve como se pára o vigia */
export function iniciarObjetivos() {
  if (!ligado) {
    ligado = true
    ligar()
    antes = { ...antes, modo: VIDA.soneca.modo, confronto: VIDA.confronto, hotbox: HOTBOX.nivel }
    verDia()
  }
  const DT = 0.25
  const i = setInterval(() => vigiar(DT), DT * 1000)
  return () => clearInterval(i)
}

if (import.meta.env.DEV) (window as unknown as { __progresso: unknown }).__progresso = { P: PROGRESSO, desbloquear, saltarTutorial, emitir, tarefasDo }
