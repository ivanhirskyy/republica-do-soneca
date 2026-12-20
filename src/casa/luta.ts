// À porrada com o Personaije (só quem joga como Soneca). Resolve-se lá fora, na rua em frente à casa, num ringue de
// giz: à melhor de três rondas de 60 s, ganha quem deitar o outro (K.O.) ou tiver mais vida no fim do tempo.
//
// Golpes: soco rápido (jab, e se se carregar outra vez a tempo, o direto, e assim seguido em combo), soco forte
// (segurar: carrega até 1 s e larga-se; parte a guarda), defender (segurar; gasta fôlego a cada soco que apanha),
// esquivar (para onde se anda, ou para trás; no momento certo o outro falha e fica desequilibrado) e provocar
// (a guarda desce, mas o soco seguinte bate mais). Bater a quem está a preparar um soco é um contra-ataque.
// Tudo gasta fôlego; sem fôlego não se bate. O Personaije tem cabeça: reage aos socos (com atraso), defende,
// esquiva o soco forte, castiga os socos falhados, recua para recuperar e pica quem se esconde atrás da guarda.
//
// Aqui só há regras e números (sem React): o LutaMotor (dentro do Canvas) chama atualizar() a cada frame e o
// LutaHUD mostra tudo e passa as teclas (ENTRADA). O Soneca e o Personaije leem a pose de cada um (poseLuta).
// O sumo: cada soco que entra para tudo um instante (LUTA.paragem) e abana a câmara conforme o dano; o K.O. que acaba
// o jogo passa a câmara lenta (LUTA.lento) e a câmara aproxima-se (LUTA.zoomKO). Entre rondas a volta ao meio do
// ringue faz-se com um piscar de preto (transicao.ts).
import * as THREE from 'three'
import type { AlvoMao, EstadoPersonagem } from '../three/Personagem'
import { emitir } from './eventos'
import { dizer } from './fala'
import { JOGADOR } from './quemJoga'
import { PASSEIO } from './rua'
import { somAr, somDefesa, somKO, somMultidao, somSino, somSoco } from './sons'
import { escurecer } from './transicao'

export type Acao = 'guarda' | 'jab' | 'direto' | 'carregar' | 'gancho' | 'defender' | 'esquiva' | 'levou' | 'atordoado' | 'ko' | 'provocar' | 'festejar'
export type Fase = 'nada' | 'entrar' | 'apresentar' | 'luta' | 'ko' | 'fim' | 'sair'
type Ataque = 'jab' | 'direto' | 'gancho'

/** o ringue: no meio da rua, à frente da porta de casa (longe do carro) */
export const RINGUE = { x: 3.4, z: 14.6, r: 3.0, y: PASSEIO }
export const VIDA_MAX = 100
export const FOLEGO_MAX = 100
const TEMPO_RONDA = 60
const RONDAS_GANHAR = 2

/** hit: quando o soco chega (s); dur: quando acaba; alcance: de centro a centro (m) */
const ATAQUES: Record<Ataque, { hit: number; dur: number; dano: number; custo: number; alcance: number; atordoa: number; empurra: number; avanco: number }> = {
  jab: { hit: 0.12, dur: 0.32, dano: 5, custo: 7, alcance: 0.98, atordoa: 0.22, empurra: 0.9, avanco: 0.7 },
  direto: { hit: 0.16, dur: 0.42, dano: 8, custo: 10, alcance: 1.02, atordoa: 0.3, empurra: 1.4, avanco: 0.9 },
  gancho: { hit: 0.15, dur: 0.56, dano: 10, custo: 14, alcance: 1.08, atordoa: 0.45, empurra: 2.2, avanco: 1.3 },
}
const CUSTO_ESQUIVA = 16
const CARGA_MAX = 1.0
/** segurar o soco mais do que isto passa a carregar o soco forte (s) */
export const SEGURAR_FORTE = 0.2

export interface Lutador {
  nome: string
  eu: boolean
  /** 1 no Soneca; o Personaije é mais baixo */
  altura: number
  vida: number
  /** a vida que a barra mostra (desce atrás da verdadeira) */
  vidaVista: number
  folego: number
  /** quanto falta para o fôlego voltar a subir */
  descanso: number
  pos: THREE.Vector2
  yaw: number
  vel: THREE.Vector2
  empurrao: THREE.Vector2
  acao: Acao
  t: number
  dur: number
  carga: number
  /** os socos rápidos seguidos (jab, direto, jab...) e até quando se pode continuar */
  cadeia: number
  janela: number
  ultimo: Ataque
  bateu: boolean
  /** -1/1: para que lado esquiva ou para que lado levou */
  lado: number
  levar: number
  levarLado: number
  /** 0 de pé, 1 deitado no chão */
  ko: number
  /** provocou: o soco seguinte bate mais (s que faltam) */
  moral: number
  /** soco seguinte guardado (carregou um nadinha antes de poder) */
  fila: Ataque | 'esquiva' | null
  filaT: number
  combo: number
  rondas: number
  /** o peso das mãos (a guarda) e o festejo já pedido */
  wMaos: number
  festejou: boolean
  /** quando acertou o último (os seguidos contam-se só com menos de 1,1 s entre eles) */
  tAcerto: number
  stats: { socos: number; acertos: number; defendidos: number; esquivas: number; maiorCombo: number; dano: number }
}
function lutador(nome: string, eu: boolean, altura: number): Lutador {
  return {
    nome,
    eu,
    altura,
    vida: VIDA_MAX,
    vidaVista: VIDA_MAX,
    folego: FOLEGO_MAX,
    descanso: 0,
    pos: new THREE.Vector2(),
    yaw: 0,
    vel: new THREE.Vector2(),
    empurrao: new THREE.Vector2(),
    acao: 'guarda',
    t: 0,
    dur: 0,
    carga: 0,
    cadeia: 0,
    janela: 0,
    ultimo: 'direto',
    bateu: false,
    lado: 1,
    levar: 0,
    levarLado: 0,
    ko: 0,
    moral: 0,
    fila: null,
    filaT: 0,
    combo: 0,
    rondas: 0,
    wMaos: 0,
    festejou: false,
    tAcerto: -9,
    stats: { socos: 0, acertos: 0, defendidos: 0, esquivas: 0, maiorCombo: 0, dano: 0 },
  }
}

/** o que quem joga está a carregar (o LutaHUD escreve aqui) */
export const ENTRADA = {
  soco: false,
  socoT: 0,
  /** largou o soco antes de carregar: um soco rápido */
  socoRapido: false,
  forte: false,
  defender: false,
  esquivar: false,
  provocar: false,
}

/** um aviso no meio do ecrã (Ronda 1, K.O.!) ou ao lado (Contra-ataque!) */
export interface Anuncio {
  texto: string
  sub?: string
  t: number
  dur: number
  grande: boolean
  de?: 'eu' | 'ele'
}
export interface Efeito {
  p: THREE.Vector3
  forca: number
  defendido: boolean
}

const CHAVE = 'casa-porrada-v1'
function lerRegisto() {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as { vitorias: number; derrotas: number } | null
    if (r && typeof r.vitorias === 'number') return r
  } catch {
    /* recomeça */
  }
  return { vitorias: 0, derrotas: 0 }
}
const CAPTURA = new URLSearchParams(location.search).has('captura')

export const LUTA = {
  fase: 'nada' as Fase,
  /** tempo na fase */
  t: 0,
  /** os dois estão no ringue (o Soneca e o Personaije deixam a vida deles e lutam) */
  naArena: false,
  ronda: 1,
  tempo: TEMPO_RONDA,
  pausa: false,
  /** um nadinha parado quando um soco entra (para se sentir) */
  paragem: 0,
  /** câmara lenta (s de tempo verdadeiro que faltam, a LENTO do ritmo) no K.O. que acaba o jogo */
  lento: 0,
  /** a câmara aproxima-se no K.O. final (0 a 1; o Jogador fecha a lente e chega-se) e há quanto tempo foi */
  zoomKO: 0,
  zoomT: -1,
  eu: lutador('Rei Soneca', true, 1),
  ele: lutador('Personaije', false, 1.6 / 1.771),
  anuncios: [] as Anuncio[],
  efeitos: [] as Efeito[],
  /** ganhou a ronda (para o anúncio) e o jogo (no fim) */
  vencedorRonda: null as Lutador | null,
  vencedor: null as Lutador | null,
  /** levou um soco: o ecrã pisca a vermelho */
  dor: 0,
  /** quem joga escolheu no fim: desforra ou voltar */
  escolha: null as null | 'desforra' | 'voltar',
  registo: lerRegisto(),
  /** quantas vezes se lutou nesta visita (os de fora sabem quando recomeça) */
  geracao: 0,
  ia: {
    pensar: 0,
    plano: 'aproximar' as 'aproximar' | 'rodear' | 'recuar' | 'esperar',
    lado: 1,
    reacao: null as null | { tipo: 'defender' | 'esquiva'; em: number },
    defenderAte: 0,
    fila: [] as Ataque[],
    cargaAlvo: 0,
    vistos: 0,
    acaoVista: 'guarda' as Acao,
    falou: 0,
  },
}

const FALAS_ELE_INICIO = ['Anda lá, miúdo. Vou-te ensinar respeito.', 'Na minha casa mando eu. Anda cá.', 'Vais levar uma lambada que nem sabes de onde veio.']
const FALAS_ELE_PROVOCAR = ['Isso é tudo?', 'Bates como a tua mãe.', 'Anda cá, Soneca!', 'Já estou a ficar com sono.']
const FALAS_ELE_LEVOU = ['Ai a minha costela!', 'Oh pá! Calma!', 'Ui...']
const FALAS_ELE_GANHOU = ['Cantinho. Já.', 'Quem paga os kebabs sou eu. E quem bate também.', 'Para a próxima pensa duas vezes.']
const FALAS_ELE_PERDEU = ['Pronto, pronto... hoje fumo lá fora.', 'Isto foi sorte, ouviste?', 'Vou-me deitar um bocado...']
const FALAS_EU_PROVOCAR = ['Anda cá, velhote!', 'Fds, abre a porta, caralho!', 'Isso é que é um soco?', 'Vai fumar lá para fora!']
const FALAS_EU_GANHOU = ['Quem manda nesta casa agora?', 'Rei Soneca, invicto!', 'Vai fumar lá para fora, vai.']

const escolher = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]
const clamp = THREE.MathUtils.clamp
const ss = THREE.MathUtils.smoothstep
const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function anunciar(texto: string, sub?: string, grande = true, dur = 1.4, de?: 'eu' | 'ele') {
  if (!grande) LUTA.anuncios = LUTA.anuncios.filter((a) => a.grande)
  LUTA.anuncios.push({ texto, sub, t: 0, dur, grande, de })
}
function fazer(L: Lutador, a: Acao, dur = 0) {
  L.acao = a
  L.t = 0
  L.dur = dur
  L.bateu = false
}
const livre = (L: Lutador) => L.acao === 'guarda'
/** pode cortar o fim de um soco rápido para o seguinte da cadeia */
const podeEncadear = (L: Lutador) => (L.acao === 'jab' || L.acao === 'direto') && L.t > ATAQUES[L.acao].hit + 0.04
const outro = (L: Lutador) => (L === LUTA.eu ? LUTA.ele : LUTA.eu)
const dist = () => LUTA.eu.pos.distanceTo(LUTA.ele.pos)
/** a dificuldade sobe com as vitórias (até 1.5) */
const dificuldade = () => 1 + 0.12 * clamp(LUTA.registo.vitorias - LUTA.registo.derrotas, 0, 4)

/** começar (o Soneca desafia o Personaije); devolve false se já há porrada */
export function desafiar() {
  if (LUTA.fase !== 'nada') return false
  LUTA.fase = 'entrar'
  LUTA.t = 0
  LUTA.geracao++
  LUTA.escolha = null
  dizer('Rei Soneca', 'Vamos resolver isto lá fora!', 2.4)
  emitir('porrada-desafio')
  return true
}
/** desistir (no meio da porrada): perde */
export function desistir() {
  if (LUTA.fase === 'nada' || LUTA.fase === 'sair') return
  LUTA.vencedor = LUTA.ele
  LUTA.registo.derrotas++
  guardarRegisto()
  emitir('porrada-fim', { ganhou: false, limpa: false, maiorCombo: LUTA.eu.stats.maiorCombo, desistiu: true })
  LUTA.fase = 'sair'
  LUTA.t = 0
  LUTA.pausa = false
}
function guardarRegisto() {
  if (CAPTURA) return
  try {
    localStorage.setItem(CHAVE, JSON.stringify(LUTA.registo))
  } catch {
    /* fica só nesta visita */
  }
}

function porNoRingue() {
  const { eu, ele } = LUTA
  // o Soneca do lado de fora (a câmara atrás dele vê a casa ao fundo), o Personaije do lado da casa
  eu.pos.set(RINGUE.x, RINGUE.z + 1.3)
  ele.pos.set(RINGUE.x, RINGUE.z - 1.3)
  eu.yaw = Math.PI
  ele.yaw = 0
  for (const L of [eu, ele]) {
    L.vida = L.vidaVista = VIDA_MAX
    L.folego = FOLEGO_MAX
    L.vel.set(0, 0)
    L.empurrao.set(0, 0)
    L.levar = 0
    L.moral = 0
    L.fila = null
    L.combo = 0
    L.cadeia = 0
    L.carga = 0
    L.festejou = false
    fazer(L, 'guarda')
  }
  JOGADOR.teleporte = eu.pos.clone()
  JOGADOR.yawCam = 0
  JOGADOR.empurrao.set(0, 0)
}
function novoJogo() {
  LUTA.ronda = 1
  for (const L of [LUTA.eu, LUTA.ele]) {
    L.rondas = 0
    L.stats = { socos: 0, acertos: 0, defendidos: 0, esquivas: 0, maiorCombo: 0, dano: 0 }
  }
  LUTA.vencedor = null
}

// ---------- golpes ----------
function atacar(L: Lutador, tipo: Ataque, carga = 0) {
  const a = ATAQUES[tipo]
  const custo = a.custo + (tipo === 'gancho' ? 8 * carga : 0)
  if (L.folego < custo * 0.6) {
    if (L.eu) anunciar('Sem fôlego', undefined, false, 0.9, 'eu')
    fazer(L, 'guarda')
    return false
  }
  L.folego = Math.max(0, L.folego - custo)
  L.descanso = 0.6
  L.cadeia = tipo === 'gancho' ? 0 : L.janela > 0 ? L.cadeia + 1 : 0
  L.carga = carga
  L.ultimo = tipo
  fazer(L, tipo, a.dur + (tipo === 'gancho' ? 0.1 * carga : 0))
  L.stats.socos++
  // avança com o soco
  const fx = Math.sin(L.yaw)
  const fz = Math.cos(L.yaw)
  const v = a.avanco * (1 + 0.4 * carga)
  if (L.eu) JOGADOR.empurrao.set(JOGADOR.empurrao.x + fx * v, JOGADOR.empurrao.y + fz * v)
  else L.empurrao.set(L.empurrao.x + fx * v, L.empurrao.y + fz * v)
  return true
}
function esquivar(L: Lutador, dir: THREE.Vector2) {
  if (L.folego < CUSTO_ESQUIVA * 0.6) {
    if (L.eu) anunciar('Sem fôlego', undefined, false, 0.9, 'eu')
    return
  }
  L.folego = Math.max(0, L.folego - CUSTO_ESQUIVA)
  L.descanso = 0.6
  fazer(L, 'esquiva', 0.38)
  // de que lado fica (para a pose): direita/esquerda dele
  const lx = Math.cos(L.yaw)
  const lz = -Math.sin(L.yaw)
  L.lado = Math.sign(dir.x * lx + dir.y * lz) || (Math.random() < 0.5 ? 1 : -1)
  const v = 5.2
  if (L.eu) JOGADOR.empurrao.set(dir.x * v, dir.y * v)
  else L.empurrao.set(dir.x * v, dir.y * v)
  somAr(L.eu ? 0.7 : 0.5)
}

/** o soco chega: falha, é esquivado, apanha a guarda ou entra */
function resolver(at: Lutador) {
  const tipo = at.acao as Ataque
  const a = ATAQUES[tipo]
  const alvo = outro(at)
  at.bateu = true
  if (alvo.acao === 'ko') return
  const d = dist()
  // (o alvo tem de estar à frente)
  const para = Math.atan2(alvo.pos.x - at.pos.x, alvo.pos.y - at.pos.y)
  const frente = Math.abs(ang(para - at.yaw)) < 0.9
  if (d > a.alcance || !frente) {
    somAr(0.6)
    at.combo = 0
    // o soco forte falhado deixa-o à mercê
    if (tipo === 'gancho') at.dur += 0.25
    return
  }
  if (alvo.acao === 'esquiva' && alvo.t > 0.02 && alvo.t < 0.3) {
    somAr(0.7)
    alvo.stats.esquivas++
    at.combo = 0
    at.dur += 0.3
    anunciar('Esquivou!', undefined, false, 0.9, alvo.eu ? 'eu' : 'ele')
    return
  }
  let dano = a.dano + (tipo === 'gancho' ? 14 * at.carga : 0)
  dano *= 1 + 0.12 * Math.min(at.cadeia, 3)
  if (at.moral > 0) {
    dano *= 1.3
    at.moral = 0
  }
  // contra-ataque: apanhou-o a preparar um soco
  const preparar = alvo.acao === 'carregar' || ((alvo.acao === 'jab' || alvo.acao === 'direto' || alvo.acao === 'gancho') && alvo.t < ATAQUES[alvo.acao].hit)
  if (preparar) {
    dano *= 1.35
    anunciar('Contra-ataque!', undefined, false, 1, at.eu ? 'eu' : 'ele')
  }
  // pedrado bate igual mas sente menos
  if (alvo.eu) dano *= 1 - 0.2 * JOGADOR.moca
  const fx = Math.sin(at.yaw)
  const fz = Math.cos(at.yaw)
  const cabeca = new THREE.Vector3(alvo.pos.x - fx * 0.05, RINGUE.y + 1.5 * alvo.altura, alvo.pos.y - fz * 0.05)
  const empurrar = (v: number) => {
    if (alvo.eu) JOGADOR.empurrao.set(JOGADOR.empurrao.x + fx * v, JOGADOR.empurrao.y + fz * v)
    else alvo.empurrao.set(alvo.empurrao.x + fx * v, alvo.empurrao.y + fz * v)
  }
  const volume = 1
  if (alvo.acao === 'defender') {
    if (tipo === 'gancho' && at.carga >= 0.6) {
      // parte a guarda
      dano *= 0.5
      fazer(alvo, 'atordoado', 1.1)
      anunciar('Partiu a guarda!', undefined, false, 1.1, at.eu ? 'eu' : 'ele')
      somSoco(0.8, volume)
    } else {
      dano *= 0.15
      alvo.folego -= a.dano * 1.3
      alvo.descanso = 0.6
      alvo.stats.defendidos++
      at.combo = 0
      somDefesa(volume)
      empurrar(a.empurra * 0.4)
      LUTA.efeitos.push({ p: cabeca.setY(cabeca.y - 0.12), forca: 0.3, defendido: true })
      if (alvo.folego <= 0) {
        alvo.folego = 0
        fazer(alvo, 'atordoado', 0.9)
        anunciar('Sem fôlego!', undefined, false, 1, alvo.eu ? 'eu' : 'ele')
      }
      ferir(alvo, at, dano)
      return
    }
  } else {
    const atord = a.atordoa + (tipo === 'gancho' ? 0.3 * at.carga : 0)
    fazer(alvo, tipo === 'gancho' && at.carga > 0.85 ? 'atordoado' : 'levou', tipo === 'gancho' && at.carga > 0.85 ? 1.0 : atord)
    somSoco(clamp(dano / 24, 0.15, 1), volume)
  }
  alvo.levar = Math.min(1, alvo.levar + 0.35 + dano / 22)
  alvo.levarLado = tipo === 'jab' ? -0.4 : tipo === 'direto' ? 0.5 : 1
  alvo.carga = 0
  alvo.fila = null
  empurrar(a.empurra * (1 + 0.6 * at.carga))
  if (LUTA.t - at.tAcerto > 1.1 || LUTA.t < at.tAcerto) at.combo = 0
  at.tAcerto = LUTA.t
  at.combo++
  // três seguidos: o que leva é atirado para fora do alcance (não há tareias sem fim), e o Personaije respira
  if (at.combo >= 3) {
    empurrar(3.2)
    if (!at.eu) {
      LUTA.ia.fila = []
      LUTA.ia.plano = 'recuar'
      LUTA.ia.pensar = 0.7 + Math.random() * 0.5
    }
  }
  at.stats.acertos++
  at.stats.maiorCombo = Math.max(at.stats.maiorCombo, at.combo)
  if (at.combo >= 3) anunciar(`${at.combo} seguidos!`, undefined, false, 0.9, at.eu ? 'eu' : 'ele')
  LUTA.efeitos.push({ p: cabeca, forca: clamp(dano / 22, 0.25, 1), defendido: false })
  LUTA.paragem = 0.04 + 0.04 * clamp(dano / 22, 0, 1)
  if (alvo.eu || at.eu) JOGADOR.tremor = Math.min(1, JOGADOR.tremor + (alvo.eu ? 0.5 : 0.25) * clamp(dano / 14, 0.4, 1.4))
  if (alvo.eu) LUTA.dor = Math.min(1, LUTA.dor + 0.35 + dano / 30)
  if (!alvo.eu && dano > 16 && Math.random() < 0.5) dizer('Personaije', escolher(FALAS_ELE_LEVOU), 1.6)
  ferir(alvo, at, dano)
}
function ferir(alvo: Lutador, at: Lutador, dano: number) {
  alvo.vida = Math.max(0, alvo.vida - dano)
  at.stats.dano += dano
  if (alvo.vida <= 0 && LUTA.fase === 'luta') acabarRonda(at, 'ko')
}

function acabarRonda(vencedor: Lutador | null, como: 'ko' | 'tempo') {
  LUTA.fase = 'ko'
  LUTA.t = 0
  LUTA.vencedorRonda = vencedor
  ENTRADA.soco = ENTRADA.forte = ENTRADA.defender = false
  if (vencedor) {
    vencedor.rondas++
    const perdedor = outro(vencedor)
    if (como === 'ko') fazer(perdedor, 'ko')
    if (como === 'ko') somKO()
    fazer(vencedor, 'guarda')
    // o K.O. que acaba o jogo: câmara lenta e a câmara chega-se
    if (como === 'ko' && vencedor.rondas >= RONDAS_GANHAR) {
      LUTA.lento = DURA_LENTO
      LUTA.zoomT = 0
    }
  }
  somSino(3)
  const quem = vencedor ? (vencedor.eu ? 'Ronda para o Rei Soneca' : 'Ronda para o Personaije') : 'Ninguém ganha a ronda'
  anunciar(como === 'ko' ? 'K.O.!' : 'Tempo!', quem, true, 2.6)
  emitir('porrada-ronda', { ganhou: vencedor ? vencedor.eu : null, ko: como === 'ko' })
}

// ---------- quem joga ----------
function controlarEu(dt: number) {
  const L = LUTA.eu
  const E = ENTRADA
  if (E.soco) E.socoT += dt
  const dir = JOGADOR.direcao
  // pedidos guardados um nadinha (carregou um pouco antes de acabar o soco anterior)
  if (E.socoRapido) {
    E.socoRapido = false
    // em cadeia alterna: jab, direto, jab, direto...
    const seguido = L.acao === 'jab' || L.acao === 'direto' || L.janela > 0
    L.fila = seguido && L.ultimo === 'jab' ? 'direto' : 'jab'
    L.filaT = 0.3
  }
  if (E.esquivar) {
    E.esquivar = false
    L.fila = 'esquiva'
    L.filaT = 0.25
  }
  const pode = livre(L) || L.acao === 'defender' || podeEncadear(L)
  if (L.fila && pode) {
    if (L.fila === 'esquiva') {
      const d = dir.lengthSq() > 0.04 ? dir.clone().normalize() : new THREE.Vector2(-Math.sin(L.yaw), -Math.cos(L.yaw))
      esquivar(L, d)
    } else if (livre(L) || podeEncadear(L) || L.acao === 'defender') atacar(L, L.fila)
    L.fila = null
  }
  // segurar o soco (ou E): carrega o forte; largar solta-o
  const quer = (E.soco && E.socoT > SEGURAR_FORTE) || E.forte
  if (quer && (livre(L) || L.acao === 'defender')) {
    if (L.folego >= ATAQUES.gancho.custo * 0.6) fazer(L, 'carregar')
    else if (L.t > 0.5 || L.acao !== 'guarda') {
      anunciar('Sem fôlego', undefined, false, 0.9, 'eu')
      E.forte = false
      E.soco = false
    }
  }
  if (L.acao === 'carregar' && !quer) atacar(L, 'gancho', clamp(L.t / CARGA_MAX, 0, 1))
  // defender enquanto se segura
  if (E.defender && livre(L)) fazer(L, 'defender')
  if (L.acao === 'defender' && !E.defender) fazer(L, 'guarda')
  if (E.provocar) {
    E.provocar = false
    if (livre(L)) {
      fazer(L, 'provocar', 1.5)
      dizer('Rei Soneca', escolher(FALAS_EU_PROVOCAR), 1.6)
    }
  }
  // a andar: mais devagar a defender, a carregar e a bater
  JOGADOR.passo =
    L.acao === 'guarda' ? 0.85 : L.acao === 'defender' ? 0.35 : L.acao === 'carregar' ? 0.4 : L.acao === 'provocar' ? 0.3 : L.acao === 'esquiva' ? 0.2 : L.acao === 'levou' || L.acao === 'atordoado' || L.acao === 'ko' ? 0 : 0.3
}

// ---------- o Personaije ----------
function pensarEle(dt: number) {
  const L = LUTA.ele
  const eu = LUTA.eu
  const ia = LUTA.ia
  const dif = dificuldade()
  const d = dist()
  ia.pensar -= dt
  ia.falou -= dt
  // vê o que o Soneca começa a fazer e às vezes reage (com o atraso de quem é humano)
  if (eu.acao !== ia.acaoVista) {
    ia.acaoVista = eu.acao
    const ataque = eu.acao === 'jab' || eu.acao === 'direto' || eu.acao === 'carregar'
    if (ataque) ia.vistos = Math.min(6, ia.vistos + 1)
    if (ataque && !ia.reacao && d < 1.6) {
      const p = eu.acao === 'carregar' ? 0.7 : (0.22 + 0.07 * ia.vistos + (L.vida < 40 ? 0.12 : 0)) * dif
      if (Math.random() < p)
        ia.reacao = {
          tipo: eu.acao === 'carregar' ? (Math.random() < 0.6 ? 'esquiva' : 'defender') : Math.random() < 0.78 ? 'defender' : 'esquiva',
          em: (0.16 + Math.random() * 0.2) / dif,
        }
    }
  }
  ia.vistos = Math.max(0, ia.vistos - dt * 0.6)
  if (ia.reacao) {
    ia.reacao.em -= dt
    if (ia.reacao.em <= 0) {
      if (livre(L) || L.acao === 'defender') {
        if (ia.reacao.tipo === 'defender') {
          fazer(L, 'defender')
          ia.defenderAte = 0.45 + Math.random() * 0.6
        } else {
          // para trás e um pouco para o lado
          const fx = Math.sin(L.yaw)
          const fz = Math.cos(L.yaw)
          const lado = Math.random() < 0.5 ? 1 : -1
          esquivar(L, new THREE.Vector2(-fx * 0.8 + Math.cos(L.yaw) * lado * 0.6, -fz * 0.8 - Math.sin(L.yaw) * lado * 0.6).normalize())
        }
      }
      ia.reacao = null
    }
  }
  if (L.acao === 'defender') {
    ia.defenderAte -= dt
    // o Soneca vem com o soco forte cheio: a guarda não aguenta, sai da frente
    if (eu.acao === 'carregar' && eu.t > 0.55 && Math.random() < dt * 3 * dif) {
      fazer(L, 'guarda')
      ia.reacao = { tipo: 'esquiva', em: 0.05 }
    } else if (ia.defenderAte <= 0 && eu.acao !== 'jab' && eu.acao !== 'direto') {
      fazer(L, 'guarda')
      // baixou a guarda: castiga logo
      if (d < 1.05 && Math.random() < 0.55 * dif) ia.fila = ['direto']
    }
  }
  // o soco forte: larga quando chega à carga que queria (ou se o Soneca se põe ao alcance)
  if (L.acao === 'carregar' && (L.t >= ia.cargaAlvo || (L.t > 0.35 && d < 0.95 && Math.random() < dt * 4))) atacar(L, 'gancho', clamp(L.t / CARGA_MAX, 0, 1))
  // a cadeia de socos que tinha planeado
  if (ia.fila.length && (livre(L) || podeEncadear(L))) {
    L.janela = 0.4
    atacar(L, ia.fila.shift()!)
    // acabou a cadeia: dá um tempo ao Soneca antes da próxima
    if (!ia.fila.length) ia.pensar = Math.max(ia.pensar, (0.45 + Math.random() * 0.45) / dif)
  }
  // decidir
  if (livre(L) && ia.pensar <= 0 && !ia.reacao) {
    ia.pensar = (0.16 + Math.random() * 0.26) / dif
    const falhou = (eu.acao === 'jab' || eu.acao === 'direto' || eu.acao === 'gancho') && eu.bateu && eu.t < eu.dur
    if (L.folego < 24) ia.plano = 'recuar'
    else if (falhou && d < 1.05 && Math.random() < 0.6 * dif) ia.fila = ['direto']
    else if (d < 1.02 && Math.random() < 0.34 * dif) {
      // pica quem se esconde atrás da guarda com o soco forte
      const r = Math.random()
      if (eu.acao === 'defender' && r < 0.5) {
        fazer(L, 'carregar')
        ia.cargaAlvo = 0.65 + Math.random() * 0.35
      } else if (r < 0.38) ia.fila = ['jab']
      else if (r < 0.68) ia.fila = ['jab', 'direto']
      else if (r < 0.82) ia.fila = ['jab', 'jab', 'direto']
      else {
        fazer(L, 'carregar')
        ia.cargaAlvo = 0.3 + Math.random() * 0.7
      }
    } else if (d > 1.1) ia.plano = 'aproximar'
    else {
      ia.plano = Math.random() < 0.6 ? 'rodear' : 'esperar'
      if (Math.random() < 0.25) ia.lado = -ia.lado
    }
    if (ia.plano === 'recuar' && L.folego > 70) ia.plano = 'aproximar'
    // de longe às vezes provoca
    if (d > 1.7 && ia.falou <= 0 && Math.random() < 0.12) {
      fazer(L, 'provocar', 1.4)
      dizer('Personaije', escolher(FALAS_ELE_PROVOCAR), 1.6)
      ia.falou = 9
    }
  }
  // para onde anda
  const para = new THREE.Vector2(eu.pos.x - L.pos.x, eu.pos.y - L.pos.y)
  const dn = Math.max(0.001, para.length())
  para.divideScalar(dn)
  const tang = new THREE.Vector2(-para.y, para.x).multiplyScalar(ia.lado)
  const quer = new THREE.Vector2()
  if (ia.plano === 'aproximar') quer.copy(para).multiplyScalar(d > 1.0 ? 1.35 : 0.2)
  else if (ia.plano === 'recuar') quer.copy(para).multiplyScalar(d < 2.1 ? -1.0 : 0).addScaledVector(tang, 0.6)
  else if (ia.plano === 'rodear') quer.copy(tang).multiplyScalar(0.75).addScaledVector(para, (d - 0.9) * 1.5)
  else quer.copy(para).multiplyScalar((d - 0.92) * 1.2)
  const vel =
    L.acao === 'guarda' ? 1 : L.acao === 'defender' ? 0.35 : L.acao === 'carregar' ? 0.35 : L.acao === 'provocar' ? 0.1 : L.acao === 'levou' || L.acao === 'atordoado' || L.acao === 'ko' || L.acao === 'esquiva' ? 0 : 0.3
  quer.multiplyScalar(vel)
  L.vel.lerp(quer, Math.min(1, dt * 6))
}

// ---------- cada frame ----------
function mexer(L: Lutador, dt: number) {
  L.t += dt
  L.janela = Math.max(0, L.janela - dt)
  L.moral = Math.max(0, L.moral - dt)
  L.levar *= Math.exp(-dt * 5)
  if (L.fila) {
    L.filaT -= dt
    if (L.filaT <= 0) L.fila = null
  }
  const a = L.acao
  if (a === 'jab' || a === 'direto' || a === 'gancho') {
    if (!L.bateu && L.t >= ATAQUES[a].hit) resolver(L)
    if (L.t >= L.dur) {
      if (a !== 'gancho') L.janela = 0.35
      else L.cadeia = 0
      fazer(L, 'guarda')
    }
  } else if (a === 'esquiva' || a === 'levou' || a === 'atordoado' || a === 'provocar') {
    if (L.t >= L.dur) {
      if (a === 'provocar') L.moral = 4
      fazer(L, 'guarda')
    }
  } else if (a === 'carregar' && L.t > CARGA_MAX + 1.2) atacar(L, 'gancho', 1)
  // fôlego: volta sozinho (a defender, devagar; pedrado, mais devagar)
  L.descanso -= dt
  if (L.descanso <= 0 && a !== 'carregar' && a !== 'ko') {
    const r = (a === 'defender' ? 9 : 24) * (L.eu ? 1 - 0.35 * JOGADOR.moca : 1)
    L.folego = Math.min(FOLEGO_MAX, L.folego + r * dt)
  }
  // a barra de vida vai atrás da vida verdadeira
  L.vidaVista = Math.max(L.vida, L.vidaVista - dt * (L.vidaVista - L.vida > 15 ? 40 : 18))
}

/** quanto vale o tempo agora para a luta: 0 no instante parado de um soco, LENTO na câmara lenta do K.O. */
export const tempoLuta = () => (LUTA.paragem > 0 && LUTA.fase === 'luta' ? 0 : LUTA.lento > 0 ? LENTO : 1)
const LENTO = 0.3
const DURA_LENTO = 0.4

/** chamado pelo LutaMotor a cada frame */
export function atualizar(dtCru: number) {
  if (LUTA.fase === 'nada') return
  // (a câmara lenta conta em tempo verdadeiro)
  const lento = LUTA.lento > 0
  LUTA.lento = Math.max(0, LUTA.lento - dtCru)
  if (LUTA.zoomT >= 0) {
    LUTA.zoomT += dtCru
    LUTA.zoomKO = ss(LUTA.zoomT, 0, 0.35) * (1 - ss(LUTA.zoomT, 2.4, 3.2))
    if (LUTA.zoomT > 3.2) LUTA.zoomT = -1
  } else LUTA.zoomKO = 0
  const dt = LUTA.pausa ? 0 : lento ? dtCru * LENTO : dtCru
  LUTA.t += dt
  for (const a of LUTA.anuncios) a.t += dt
  LUTA.anuncios = LUTA.anuncios.filter((a) => a.t < a.dur)
  LUTA.dor = Math.max(0, LUTA.dor - dt * 1.6)
  const { eu, ele } = LUTA
  // o Soneca é quem joga: os pés vêm do Jogador
  eu.pos.copy(JOGADOR.corpo)

  if (LUTA.fase === 'entrar') {
    JOGADOR.passo = 0
    if (LUTA.t >= 0.7 && !LUTA.naArena) {
      novoJogo()
      porNoRingue()
      LUTA.naArena = true
      JOGADOR.arena = { x: RINGUE.x, z: RINGUE.z, r: RINGUE.r }
      dizer('Personaije', escolher(FALAS_ELE_INICIO), 2.8)
    }
    if (LUTA.t >= 1.3) {
      LUTA.fase = 'apresentar'
      LUTA.t = 0
      anunciar(`Ronda ${LUTA.ronda}`, undefined, true, 1.3)
    }
  } else if (LUTA.fase === 'apresentar') {
    JOGADOR.passo = 0
    for (const L of [eu, ele]) {
      L.ko = Math.max(0, L.ko - dt * 1.6)
      L.t += dt
    }
    if (LUTA.t >= 1.35 && LUTA.t - dt < 1.35) {
      anunciar('Porrada!', undefined, true, 1)
      somSino(1)
      somMultidao()
    }
    if (LUTA.t >= 2.2) {
      LUTA.fase = 'luta'
      LUTA.t = 0
      LUTA.tempo = TEMPO_RONDA
    }
  } else if (LUTA.fase === 'luta') {
    if (LUTA.paragem > 0) {
      LUTA.paragem -= dt
      JOGADOR.passo = 0
    } else {
      LUTA.tempo = Math.max(0, LUTA.tempo - dt)
      controlarEu(dt)
      pensarEle(dt)
      mexer(eu, dt)
      mexer(ele, dt)
      if (LUTA.fase === 'luta' && LUTA.tempo <= 0) acabarRonda(eu.vida > ele.vida + 0.5 ? eu : ele.vida > eu.vida + 0.5 ? ele : null, 'tempo')
    }
  } else if (LUTA.fase === 'ko') {
    JOGADOR.passo = 0
    for (const L of [eu, ele]) {
      L.t += dt
      L.levar *= Math.exp(-dt * 5)
      if (L.acao === 'ko') L.ko = Math.min(1, L.ko + dt * 1.7)
      L.vidaVista = Math.max(L.vida, L.vidaVista - dt * 30)
    }
    const v = LUTA.vencedorRonda
    if (v && LUTA.t > 0.9 && v.acao !== 'festejar') fazer(v, 'festejar', 3)
    // vem aí outra ronda: um piscar de preto esconde a volta de cada um ao seu lado do ringue
    if (LUTA.t >= 3.15 && LUTA.t - dt < 3.15 && ![eu, ele].some((L) => L.rondas >= RONDAS_GANHAR)) escurecer(0.22, 0.1, 0.32)
    if (LUTA.t >= 3.4) {
      const venceu = [eu, ele].find((L) => L.rondas >= RONDAS_GANHAR)
      if (venceu) {
        LUTA.vencedor = venceu
        LUTA.fase = 'fim'
        LUTA.t = 0
        if (venceu.eu) LUTA.registo.vitorias++
        else LUTA.registo.derrotas++
        guardarRegisto()
        emitir('porrada-fim', { ganhou: venceu.eu, limpa: outro(venceu).rondas === 0, maiorCombo: eu.stats.maiorCombo })
        dizer(venceu.nome, escolher(venceu.eu ? FALAS_EU_GANHOU : FALAS_ELE_GANHOU), 3)
      } else {
        LUTA.ronda++
        // quem caiu levanta-se (a vida volta toda)
        const kos = [eu, ele].map((L) => L.ko)
        porNoRingue()
        eu.ko = kos[0]
        ele.ko = kos[1]
        LUTA.fase = 'apresentar'
        LUTA.t = 0
        anunciar(LUTA.ronda === 3 ? 'Ronda final' : `Ronda ${LUTA.ronda}`, undefined, true, 1.3)
      }
    }
  } else if (LUTA.fase === 'fim') {
    JOGADOR.passo = 0
    for (const L of [eu, ele]) {
      L.t += dt
      if (L.acao === 'ko') L.ko = Math.min(1, L.ko + dt * 1.7)
    }
    if (LUTA.escolha === 'desforra') {
      LUTA.escolha = null
      novoJogo()
      const kos = [eu.ko, ele.ko]
      porNoRingue()
      eu.ko = kos[0]
      ele.ko = kos[1]
      LUTA.fase = 'apresentar'
      LUTA.t = 0
      anunciar('Desforra! Ronda 1', undefined, true, 1.3)
    } else if (LUTA.escolha === 'voltar') {
      LUTA.escolha = null
      LUTA.fase = 'sair'
      LUTA.t = 0
    }
  } else if (LUTA.fase === 'sair') {
    JOGADOR.passo = 0
    if (LUTA.t >= 0.7 && LUTA.naArena) {
      // os de fora (Soneca, Personaije) veem naArena a false e voltam à vida deles
      LUTA.naArena = false
      JOGADOR.arena = null
      JOGADOR.alvoCam = null
      if (LUTA.vencedor && !LUTA.vencedor.eu) dizer('Personaije', escolher(FALAS_ELE_GANHOU), 2.6)
      else if (LUTA.vencedor) dizer('Personaije', escolher(FALAS_ELE_PERDEU), 2.6)
    }
    if (LUTA.t >= 1.3) {
      LUTA.fase = 'nada'
      JOGADOR.passo = 1
      for (const L of [eu, ele]) L.ko = 0
    }
  }

  // o Personaije: anda (com empurrões), não sai do ringue e não se mete dentro do Soneca
  if (LUTA.naArena) {
    const fdt = LUTA.paragem > 0 ? 0 : dt
    ele.pos.addScaledVector(ele.vel, fdt).addScaledVector(ele.empurrao, fdt)
    ele.empurrao.multiplyScalar(Math.exp(-fdt * 7))
    const ox = ele.pos.x - RINGUE.x
    const oz = ele.pos.y - RINGUE.z
    const dr = Math.hypot(ox, oz)
    if (dr > RINGUE.r) ele.pos.set(RINGUE.x + (ox / dr) * RINGUE.r, RINGUE.z + (oz / dr) * RINGUE.r)
    const sep = ele.pos.clone().sub(eu.pos)
    const ds = sep.length()
    if (ds < 0.55 && ds > 1e-4) ele.pos.addScaledVector(sep.divideScalar(ds), 0.55 - ds)
    // viram-se um para o outro (o Personaije aqui; o Soneca no Soneca.tsx)
    if (ele.acao !== 'ko' && ele.acao !== 'festejar') {
      const quer = Math.atan2(eu.pos.x - ele.pos.x, eu.pos.y - ele.pos.y)
      ele.yaw += clamp(ang(quer - ele.yaw), -8 * dt, 8 * dt)
    }
    JOGADOR.alvoCam = ALVO_CAM.set(ele.pos.x, RINGUE.y + 1.3 * ele.altura, ele.pos.y)
  }
}
const ALVO_CAM = new THREE.Vector3()

// ---------- a pose de cada um (a guarda, os socos, a defesa...) ----------
const vL = new THREE.Vector3()
/** ponto no espaço do lutador (x para a esquerda dele, y para cima, z para a frente; à escala do Soneca) no mundo */
function noLutador(L: Lutador, x: number, y: number, z: number, chao: number, out: THREE.Vector3) {
  const h = L.altura
  const lx = Math.cos(L.yaw)
  const lz = -Math.sin(L.yaw)
  const fx = Math.sin(L.yaw)
  const fz = Math.cos(L.yaw)
  return out.set(L.pos.x + (lx * x + fx * z) * h, chao + y * h, L.pos.y + (lz * x + fz * z) * h)
}
function dirLutador(L: Lutador, x: number, y: number, z: number, out: THREE.Vector3) {
  const lx = Math.cos(L.yaw)
  const lz = -Math.sin(L.yaw)
  const fx = Math.sin(L.yaw)
  const fz = Math.cos(L.yaw)
  return out.set(lx * x + fx * z, y, lz * x + fz * z).normalize()
}
type Mao = { p: [number, number, number]; dedos: [number, number, number]; palma: [number, number, number]; polo: [number, number, number]; punho: number }
const mistura = (a: Mao, b: Mao, k: number): Mao => ({
  p: a.p.map((v, i) => v + (b.p[i] - v) * k) as Mao['p'],
  dedos: a.dedos.map((v, i) => v + (b.dedos[i] - v) * k) as Mao['p'],
  palma: a.palma.map((v, i) => v + (b.palma[i] - v) * k) as Mao['p'],
  polo: a.polo.map((v, i) => v + (b.polo[i] - v) * k) as Mao['p'],
  punho: a.punho + (b.punho - a.punho) * k,
})
const GUARDA_E: Mao = { p: [0.13, 1.42, 0.3], dedos: [-0.2, 0.6, 1], palma: [-1, -0.25, 0.1], polo: [0.5, -1, -0.3], punho: 1 }
const GUARDA_D: Mao = { p: [-0.1, 1.4, 0.22], dedos: [0.2, 0.6, 1], palma: [1, -0.25, 0.1], polo: [-0.5, -1, -0.3], punho: 1 }
const JAB_E: Mao = { p: [0.05, 1.47, 0.66], dedos: [0, 0, 1], palma: [-0.2, -1, 0], polo: [0.7, -0.5, -0.2], punho: 1 }
const DIRETO_D: Mao = { p: [-0.02, 1.47, 0.7], dedos: [0, 0, 1], palma: [0.2, -1, 0], polo: [-0.7, -0.5, -0.2], punho: 1 }
const ATRAS_D: Mao = { p: [-0.24, 1.3, 0.04], dedos: [0.3, 0.3, 1], palma: [0.8, -0.6, 0], polo: [-0.8, -0.8, -0.5], punho: 1 }
const GANCHO_MEIO: Mao = { p: [-0.28, 1.46, 0.42], dedos: [0.6, 0.1, 0.8], palma: [0.6, -0.8, 0], polo: [-1, 0.1, -0.2], punho: 1 }
const GANCHO_D: Mao = { p: [0.03, 1.5, 0.62], dedos: [1, 0.15, 0.4], palma: [0, -1, 0.1], polo: [-1, 0.2, 0.3], punho: 1 }
const DEFESA_E: Mao = { p: [0.07, 1.57, 0.2], dedos: [-0.1, 1, 0.2], palma: [0, 0, -1], polo: [0.25, -1, 0.3], punho: 1 }
const DEFESA_D: Mao = { p: [-0.07, 1.57, 0.2], dedos: [0.1, 1, 0.2], palma: [0, 0, -1], polo: [-0.25, -1, 0.3], punho: 1 }
const BAIXA_E: Mao = { p: [0.2, 1.1, 0.18], dedos: [0, -0.3, 1], palma: [-1, 0, 0], polo: [0.5, -1, -0.4], punho: 0.6 }
const BAIXA_D: Mao = { p: [-0.2, 1.1, 0.18], dedos: [0, -0.3, 1], palma: [1, 0, 0], polo: [-0.5, -1, -0.4], punho: 0.6 }
/** "anda cá": a mão da frente estendida de palma para cima, os dedos a chamar */
const CHAMAR_E: Mao = { p: [0.16, 1.25, 0.42], dedos: [0, 0.2, 1], palma: [0, 1, 0], polo: [0.6, -1, -0.3], punho: 0 }

/**
 * Põe a pose de luta no estado de um personagem (mãos, tronco, cabeça); `chao` é a altura do chão debaixo dele.
 * O peso das mãos sobe ao entrar no ringue e desce no K.O., no festejo e ao sair.
 */
export function poseLuta(L: Lutador, e: EstadoPersonagem, maos: { Left: AlvoMao; Right: AlvoMao }, chao: number, dt: number) {
  const a = L.acao
  const t = L.t
  const naLuta = LUTA.naArena && a !== 'ko' && a !== 'festejar' && LUTA.fase !== 'sair'
  // (parada no instante de um soco, devagar na câmara lenta)
  dt *= tempoLuta()
  L.wMaos = clamp(L.wMaos + (naLuta ? dt * 4 : -dt * 3), 0, 1)
  let me = GUARDA_E
  let md = GUARDA_D
  let rodar = 0
  let inclinar = 0.12
  let lado = 0
  let baixar = 0.1
  // a guarda baloiça (saltitar de pugilista)
  const tt = performance.now() / 1000
  const bob = Math.sin(tt * 5.5 + (L.eu ? 0 : 1.3)) * 0.012
  if (a === 'jab') {
    const k = t < ATAQUES.jab.hit ? ss(t, 0, ATAQUES.jab.hit) : 1 - ss(t, ATAQUES.jab.hit + 0.03, L.dur)
    me = mistura(GUARDA_E, JAB_E, k)
    rodar = -0.24 * k
    inclinar += 0.08 * k
  } else if (a === 'direto') {
    const k = t < ATAQUES.direto.hit ? ss(t, 0, ATAQUES.direto.hit) : 1 - ss(t, ATAQUES.direto.hit + 0.04, L.dur)
    md = mistura(GUARDA_D, DIRETO_D, k)
    rodar = 0.38 * k
    inclinar += 0.12 * k
  } else if (a === 'carregar') {
    const k = ss(t, 0, 0.25)
    const c = clamp(t / CARGA_MAX, 0, 1)
    md = mistura(GUARDA_D, ATRAS_D, k)
    rodar = -(0.25 + 0.2 * c) * k
    inclinar += 0.12 * k
    lado = -0.08 * k
    // cheio: treme
    if (c >= 1) rodar += Math.sin(tt * 60) * 0.015
  } else if (a === 'gancho') {
    const h = ATAQUES.gancho.hit
    if (t < h) {
      const k = t / h
      md = k < 0.5 ? mistura(ATRAS_D, GANCHO_MEIO, ss(k, 0, 0.5)) : mistura(GANCHO_MEIO, GANCHO_D, ss(k, 0.5, 1))
      rodar = -0.45 + 0.95 * ss(k, 0, 1)
    } else {
      const k = 1 - ss(t, h + 0.08, L.dur)
      md = mistura(GUARDA_D, GANCHO_D, k)
      rodar = 0.5 * k
    }
    inclinar += 0.15
  } else if (a === 'defender') {
    const k = ss(t, 0, 0.1)
    me = mistura(GUARDA_E, DEFESA_E, k)
    md = mistura(GUARDA_D, DEFESA_D, k)
    inclinar += 0.08 * k
    baixar += 0.2 * k
  } else if (a === 'esquiva') {
    const k = Math.sin(Math.PI * clamp(t / L.dur, 0, 1))
    lado = 0.32 * L.lado * k
    inclinar -= 0.1 * k
  } else if (a === 'levou') {
    const k = 1 - ss(t, 0, L.dur)
    me = mistura(GUARDA_E, BAIXA_E, 0.5 * k)
    md = mistura(GUARDA_D, BAIXA_D, 0.5 * k)
  } else if (a === 'atordoado') {
    me = BAIXA_E
    md = BAIXA_D
    lado = Math.sin(tt * 3.1) * 0.1
    inclinar = 0.05 + Math.sin(tt * 2.3) * 0.05
    baixar = 0.2
  } else if (a === 'provocar') {
    const k = ss(t, 0, 0.25) * (1 - ss(t, L.dur - 0.3, L.dur))
    me = mistura(GUARDA_E, { ...CHAMAR_E, punho: 0.55 + 0.45 * Math.sin(tt * 11) }, k)
    md = mistura(GUARDA_D, BAIXA_D, k)
    inclinar = 0.12 - 0.2 * k
    baixar = 0.1 - 0.15 * k
  }
  e.rodarTronco = rodar * L.wMaos
  e.inclinarLado = lado * L.wMaos
  e.inclinar = inclinar * L.wMaos
  e.baixar = baixar * L.wMaos
  e.levar = L.levar
  e.levarLado = L.levarLado
  if (a === 'atordoado') e.olhar?.set(Math.sin(tt * 2.7) * 0.5, -0.3 + Math.sin(tt * 1.9) * 0.2)
  else e.olhar?.set(0, -0.05)
  for (const [m, M] of [
    [maos.Left, me],
    [maos.Right, md],
  ] as const) {
    m.peito = false
    // as mãos vão um nada para trás com a cabeça quando leva
    noLutador(L, M.p[0], M.p[1] + bob, M.p[2] - 0.08 * L.levar, chao, m.p)
    dirLutador(L, M.dedos[0], M.dedos[1], M.dedos[2], m.dedos)
    dirLutador(L, M.palma[0], M.palma[1], M.palma[2], m.palma)
    dirLutador(L, M.polo[0], M.polo[1], M.polo[2], m.polo ?? (m.polo = new THREE.Vector3()))
    m.punho = M.punho
    m.teclar = 0
    m.w = ss(L.wMaos, 0, 1)
  }
  return vL
}

/** a queda no K.O.: de costas, com um ressalto no fim (0 de pé, 1 deitado) */
export const quedaKO = (ko: number) => {
  const k = clamp(ko, 0, 1)
  const cai = k * k
  return cai < 1 ? cai : 1
}

if (import.meta.env.DEV) (window as unknown as { __luta: unknown }).__luta = { L: LUTA, desafiar, desistir, ENTRADA }
