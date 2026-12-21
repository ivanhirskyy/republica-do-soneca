// Quem mexe os lutadores na porrada: o Soneca pelas teclas de quem joga (ENTRADA) e o Personaije pela cabeça dele
// (reage aos socos, defende, esquiva, castiga, recua e provoca).
import * as THREE from 'three'
import { dizer } from './fala'
import { JOGADOR } from './quemJoga'
import { atacar, esquivar } from './lutaGolpes'
import { anunciar, ATAQUES, CARGA_MAX, clamp, dificuldade, dist, ENTRADA, escolher, FALAS_ELE_PROVOCAR, FALAS_EU_PROVOCAR, fazer, livre, LUTA, podeEncadear, SEGURAR_FORTE } from './lutaEstado'

// ---------- quem joga ----------
export function controlarEu(dt: number) {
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
export function pensarEle(dt: number) {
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
