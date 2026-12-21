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
//
// Repartido em: lutaEstado.ts (tipos, números, LUTA, falas), lutaGolpes.ts (golpes e rondas), lutaControlo.ts (quem
// joga e o Personaije) e lutaPose.ts (a pose de cada um); aqui fica o andar das fases a cada frame.
import * as THREE from 'three'
import { emitir } from './eventos'
import { dizer } from './fala'
import { JOGADOR } from './quemJoga'
import { somMultidao, somSino } from './sons'
import { escurecer } from './transicao'
import { controlarEu, pensarEle } from './lutaControlo'
import { acabarRonda, atacar, resolver } from './lutaGolpes'
import {
  anunciar,
  ang,
  ATAQUES,
  CARGA_MAX,
  clamp,
  ENTRADA,
  escolher,
  FALAS_ELE_GANHOU,
  FALAS_ELE_INICIO,
  FALAS_ELE_PERDEU,
  FALAS_EU_GANHOU,
  FOLEGO_MAX,
  fazer,
  guardarRegisto,
  LENTO,
  LUTA,
  outro,
  RINGUE,
  RONDAS_GANHAR,
  ss,
  TEMPO_RONDA,
  VIDA_MAX,
  type Lutador,
} from './lutaEstado'

export { ENTRADA, FOLEGO_MAX, LUTA, RINGUE, SEGURAR_FORTE, tempoLuta, VIDA_MAX } from './lutaEstado'
export type { Acao, Anuncio, Efeito, Fase, Lutador } from './lutaEstado'
export { poseLuta, quedaKO } from './lutaPose'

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

if (import.meta.env.DEV) (window as unknown as { __luta: unknown }).__luta = { L: LUTA, desafiar, desistir, ENTRADA }
