// O estado da porrada: os tipos, os números dos golpes, os dois lutadores, as teclas (ENTRADA), o LUTA partilhado
// por todos, o registo de vitórias, as falas e as ajudas pequenas que os outros bocados da luta usam.
import * as THREE from 'three'
import { PASSEIO } from './rua'

export type Acao = 'guarda' | 'jab' | 'direto' | 'carregar' | 'gancho' | 'defender' | 'esquiva' | 'levou' | 'atordoado' | 'ko' | 'provocar' | 'festejar'
export type Fase = 'nada' | 'entrar' | 'apresentar' | 'luta' | 'ko' | 'fim' | 'sair'
export type Ataque = 'jab' | 'direto' | 'gancho'

/** o ringue: no meio da rua, à frente da porta de casa (longe do carro) */
export const RINGUE = { x: 3.4, z: 14.6, r: 3.0, y: PASSEIO }
export const VIDA_MAX = 100
export const FOLEGO_MAX = 100
export const TEMPO_RONDA = 60
export const RONDAS_GANHAR = 2

/** hit: quando o soco chega (s); dur: quando acaba; alcance: de centro a centro (m) */
export const ATAQUES: Record<Ataque, { hit: number; dur: number; dano: number; custo: number; alcance: number; atordoa: number; empurra: number; avanco: number }> = {
  jab: { hit: 0.12, dur: 0.32, dano: 5, custo: 7, alcance: 0.98, atordoa: 0.22, empurra: 0.9, avanco: 0.7 },
  direto: { hit: 0.16, dur: 0.42, dano: 8, custo: 10, alcance: 1.02, atordoa: 0.3, empurra: 1.4, avanco: 0.9 },
  gancho: { hit: 0.15, dur: 0.56, dano: 10, custo: 14, alcance: 1.08, atordoa: 0.45, empurra: 2.2, avanco: 1.3 },
}
export const CUSTO_ESQUIVA = 16
export const CARGA_MAX = 1.0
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

export const FALAS_ELE_INICIO = ['Anda lá, miúdo. Vou-te ensinar respeito.', 'Na minha casa mando eu. Anda cá.', 'Vais levar uma lambada que nem sabes de onde veio.']
export const FALAS_ELE_PROVOCAR = ['Isso é tudo?', 'Bates como a tua mãe.', 'Anda cá, Soneca!', 'Já estou a ficar com sono.']
export const FALAS_ELE_LEVOU = ['Ai a minha costela!', 'Oh pá! Calma!', 'Ui...']
export const FALAS_ELE_GANHOU = ['Cantinho. Já.', 'Quem paga os kebabs sou eu. E quem bate também.', 'Para a próxima pensa duas vezes.']
export const FALAS_ELE_PERDEU = ['Pronto, pronto... hoje fumo lá fora.', 'Isto foi sorte, ouviste?', 'Vou-me deitar um bocado...']
export const FALAS_EU_PROVOCAR = ['Anda cá, velhote!', 'Fds, abre a porta, caralho!', 'Isso é que é um soco?', 'Vai fumar lá para fora!']
export const FALAS_EU_GANHOU = ['Quem manda nesta casa agora?', 'Rei Soneca, invicto!', 'Vai fumar lá para fora, vai.']

export const escolher = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]
export const clamp = THREE.MathUtils.clamp
export const ss = THREE.MathUtils.smoothstep
export const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function anunciar(texto: string, sub?: string, grande = true, dur = 1.4, de?: 'eu' | 'ele') {
  if (!grande) LUTA.anuncios = LUTA.anuncios.filter((a) => a.grande)
  LUTA.anuncios.push({ texto, sub, t: 0, dur, grande, de })
}
export function fazer(L: Lutador, a: Acao, dur = 0) {
  L.acao = a
  L.t = 0
  L.dur = dur
  L.bateu = false
}
export const livre = (L: Lutador) => L.acao === 'guarda'
/** pode cortar o fim de um soco rápido para o seguinte da cadeia */
export const podeEncadear = (L: Lutador) => (L.acao === 'jab' || L.acao === 'direto') && L.t > ATAQUES[L.acao].hit + 0.04
export const outro = (L: Lutador) => (L === LUTA.eu ? LUTA.ele : LUTA.eu)
export const dist = () => LUTA.eu.pos.distanceTo(LUTA.ele.pos)
/** a dificuldade sobe com as vitórias (até 1.5) */
export const dificuldade = () => 1 + 0.12 * clamp(LUTA.registo.vitorias - LUTA.registo.derrotas, 0, 4)
export function guardarRegisto() {
  if (CAPTURA) return
  try {
    localStorage.setItem(CHAVE, JSON.stringify(LUTA.registo))
  } catch {
    /* fica só nesta visita */
  }
}

/** quanto vale o tempo agora para a luta: 0 no instante parado de um soco, LENTO na câmara lenta do K.O. */
export const tempoLuta = () => (LUTA.paragem > 0 && LUTA.fase === 'luta' ? 0 : LUTA.lento > 0 ? LENTO : 1)
export const LENTO = 0.3
export const DURA_LENTO = 0.4
