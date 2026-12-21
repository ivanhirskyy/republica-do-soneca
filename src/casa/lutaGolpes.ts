// Os golpes da porrada: atacar e esquivar, o soco a chegar (falha, esquivado, defendido ou entra), o dano e o fim
// de cada ronda.
import * as THREE from 'three'
import { emitir } from './eventos'
import { dizer } from './fala'
import { JOGADOR } from './quemJoga'
import { somAr, somDefesa, somKO, somSino, somSoco } from './sons'
import { anunciar, ang, ATAQUES, clamp, CUSTO_ESQUIVA, dist, DURA_LENTO, ENTRADA, escolher, FALAS_ELE_LEVOU, fazer, LUTA, outro, RINGUE, RONDAS_GANHAR, type Ataque, type Lutador } from './lutaEstado'

// ---------- golpes ----------
export function atacar(L: Lutador, tipo: Ataque, carga = 0) {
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
export function esquivar(L: Lutador, dir: THREE.Vector2) {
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
export function resolver(at: Lutador) {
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

export function acabarRonda(vencedor: Lutador | null, como: 'ko' | 'tempo') {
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
