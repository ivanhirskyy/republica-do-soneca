// A ganza do Soneca, sentado no sofá da garagem: tirá-la da lata (ou enrolar uma, no mini-jogo), acendê-la, os bafos
// (quem joga segura a tecla para puxar mais; o Soneca sozinho vai dando), a tosse de puxar demais, e no fim a beata
// atirada para o chão, onde fica com a brasa a apagar-se.
import * as THREE from 'three'
import { abrirEnrolar } from './Enrolar'
import { CONFRONTO } from './confronto'
import { emitir } from './eventos'
import { dizer } from './fala'
import { soprar } from './Hotbox'
import { BAFOS, enrolada, faltaParaEnrolar, INV, tirarGanza } from './inventario'
import { LUTA } from './luta'
import { VIDA } from './npc'
import { PEDIDO } from './pedido'
import { JOGADOR } from './quemJoga'
import { acenderAmostra, puxarAmostra } from './somGanza'
import { tossirAmostra } from './somTosse'
import { puxar, tossir } from './sons'
import type { Npc, Quadro } from './sonecaEstado'
import { FALAS_ENROLADA } from './sonecaFalas'
import { EU, NOME } from './sonecaLugares'

/** bafos na ganza do Soneca sozinho (quem joga dá-os com a tecla, tantos quantos a ganza do stash der: ver BAFOS) */
const FUMADAS = 5
/** o bafo: o gesto pára com a ganza na boca enquanto se segura (Personagem PAUSA) e quanto da ganza se gasta por
 * segundo a puxar (uma ganza tem BAFOS unidades: um clique gasta ~0.6, um bafo comprido até ~2.7) */
const PAUSA_BAFO = 1.6
const GASTO_S = 0.6
/** quanto tempo se aguenta a segurar (s) antes de tossir (pedrado aguenta menos) */
const LIMITE_BAFO = 3.4
/** beatas no chão da garagem (as mais antigas desaparecem) */
const MAX_BEATAS = 12
export const ss = THREE.MathUtils.smoothstep
const DEITADA = new THREE.Euler()
/** 0 → 1 entre a e b, 1 até c, 1 → 0 até d */
const janela = (x: number, a: number, b: number, c: number, d: number) => ss(x, a, b) * (1 - ss(x, c, d))

/** as beatas, todas criadas de uma vez (escondidas até serem atiradas) */
export function criarBeatas() {
  const papelM = new THREE.MeshStandardMaterial({ color: '#8f8b82', roughness: 0.6 })
  const cartaoM = new THREE.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.75 })
  const papelG = new THREE.CylinderGeometry(0.0052, 0.0044, 0.02, 8)
  const cartaoG = new THREE.CylinderGeometry(0.0042, 0.0042, 0.017, 8)
  const brasaG = new THREE.SphereGeometry(0.0052, 8, 6)
  return Array.from({ length: MAX_BEATAS }, () => {
    const g = new THREE.Group()
    const papel = new THREE.Mesh(papelG, papelM)
    papel.position.y = 0.0085
    const cartao = new THREE.Mesh(cartaoG, cartaoM)
    cartao.position.y = -0.01
    const brasaM = new THREE.MeshStandardMaterial({ color: '#3a2a20', emissive: '#ff3a00', emissiveIntensity: 2 })
    const brasa = new THREE.Mesh(brasaG, brasaM)
    brasa.position.y = 0.019
    brasa.scale.y = 0.45
    g.add(papel, cartao, brasa)
    g.visible = false
    return { g, brasaM, v: new THREE.Vector3(), rot: new THREE.Vector3(), voa: false, idade: 0 }
  })
}
export type Beata = ReturnType<typeof criarBeatas>[number]

/** sentado no sofá da garagem: abre o stash e enrola (o mini-jogo); no fim a ganza vai para o inventário */
export function enrolar(sn: Npc) {
  const s = sn.s
  s.querEnrolar = false
  if (s.ganza !== 'nada' && s.ganza !== 'fim') return
  const falta = faltaParaEnrolar()
  if (falta) return void dizer(NOME, falta, 2.4)
  s.antesEnrolar = s.ganza
  s.ganza = 'enrolar'
  abrirEnrolar((r) => {
    s.ganza = s.antesEnrolar
    if (r === 'desistiu') return void dizer(NOME, 'Depois enrolo.', 2)
    enrolada(r)
    dizer(NOME, r ? FALAS_ENROLADA[r] : '*a ganza desfaz-se toda* Foda-se...', 2.8)
  })
}

/** o momento do gesto de atirar: a ganza sai da mão e voa para o chão, à frente e um pouco para a direita dele */
export function atirarBeata(sn: Npc) {
  const { s, a, e, p, beatas, proxBeata } = sn
  if (s.ganza !== 'atirar') return
  s.ganza = 'fim'
  s.acabou = s.t
  e.cigarro = 0
  const b = beatas[proxBeata.current++ % MAX_BEATAS]
  p.current?.cigarroNoMundo(b.g.position, b.g.quaternion)
  const yaw = a.yaw
  const fx = Math.sin(yaw)
  const fz = Math.cos(yaw)
  b.v.set(fx * 1.5 - fz * 0.35 + (Math.random() - 0.5) * 0.3, 1.0 + Math.random() * 0.3, fz * 1.5 + fx * 0.35 + (Math.random() - 0.5) * 0.3)
  b.rot.set(Math.random() * 14 - 7, Math.random() * 6 - 3, Math.random() * 14 - 7)
  b.voa = true
  b.idade = 0
  b.g.visible = true
  if (EU || Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y) < 5) dizer(NOME, '*atira a beata para o chão*', 2)
}

/**
 * na garagem, sentado: tira a ganza e acende-a; depois os bafos (quem joga carrega na tecla, o Soneca sozinho vai
 * dando), a ganza vai ardendo e no fim atira a beata para o chão. Telemóvel na esquerda, a jogar Clash.
 * Quem joga escolhe: acender uma do stash (E) ou enrolar outra (R; E se não houver nenhuma).
 */
export function garagem(sn: Npc, qd: Quadro) {
  const { s, a, e, p, enrolarW, somPuxar, pedidoBafo, pedidoAcender, pedidoPorrada, pedidoEnrolar } = sn
  const { dt, vp } = qd
  const pronto = e.sentar! > 0.9
  const n = EU ? BAFOS[s.qual] : FUMADAS
  qd.inclinar = -0.2 * e.sentar!
  // o Personaije veio cá discutir (viu-o na câmara): esconde a ganza e o telemóvel até ele se ir embora
  const apanhado = VIDA.confronto === 'discutir'
  if (apanhado) s.segura = false
  // (ou não se fica calado: resolve-se isto lá fora)
  if (EU && apanhado && LUTA.fase === 'nada') PEDIDO.lista.push(pedidoPorrada)
  if (!EU && pronto && s.ganza === 'nada' && !apanhado) {
    s.ganza = 'acender'
    s.acendeu = -1
    s.proxima = s.t + 0.6
  }
  const semGanza = s.ganza === 'nada' || s.ganza === 'fim'
  if (EU && pronto && semGanza && !apanhado) {
    if (s.querAcender && INV.ganzas.length) {
      s.qual = tirarGanza()!
      s.ganza = 'acender'
      s.acendeu = -1
      s.proxima = s.t + 0.6
      s.fumadas = 0
      e.consumido = 0
      e.acesa = 0
      dizer(NOME, '*tira uma ganza da lata*', 1.8)
    } else if (s.querEnrolar) enrolar(sn)
    else {
      const falta = faltaParaEnrolar()
      if (INV.ganzas.length) PEDIDO.lista.push(pedidoAcender)
      if (INV.ganzas.length && !falta) {
        pedidoEnrolar.tecla = 'R'
        pedidoEnrolar.texto = 'Enrolar outra'
        PEDIDO.lista.push(pedidoEnrolar)
      } else if (!INV.ganzas.length) {
        pedidoEnrolar.tecla = 'E'
        pedidoEnrolar.texto = falta ? 'Sem material para enrolar' : 'Enrolar uma ganza'
        PEDIDO.lista.push(pedidoEnrolar)
      }
    }
  }
  s.querAcender = false
  qd.cigarro = pronto && !apanhado && (s.ganza === 'acender' || s.ganza === 'fumar' || s.ganza === 'atirar') ? 1 : 0
  if (s.ganza === 'acender') {
    // leva-a à boca e acende: a chama na ponta enquanto puxa, a brasa pega
    if (s.acendeu < 0 && s.t > s.proxima && e.cigarro > 0.95) {
      s.acendeu = s.t
      CONFRONTO.acesas++
      if (EU) emitir('ganza-acesa', { qual: s.qual })
      const longeI = EU ? 0 : Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y)
      if (longeI < 8) acenderAmostra(EU ? 1 : THREE.MathUtils.clamp(1.1 - longeI / 8, 0, 1))
      p.current?.gesto('fumar')
      e.forcaBafo = 0.35
      dizer(NOME, '*acende a ganza*', 2)
      soprar(0.03)
    }
    if (s.acendeu >= 0) {
      const k = s.t - s.acendeu
      e.isqueiro = janela(k, 0.75, 0.95, 1.75, 2.0)
      qd.maoIsqueiro = janela(k, 0.3, 0.75, 1.95, 2.45)
      e.acesa = ss(k, 1.25, 1.85)
      if (k > 3.4) {
        s.ganza = 'fumar'
        s.eBafo = 10
        s.segura = false
        s.contado = true
        s.proxima = s.t + 3 + Math.random() * 3
      }
    }
  }
  if (s.ganza === 'fumar') {
    // Os bafos: carregar e largar logo é um bafo leve; segurar deixa a ganza na boca a puxar, cada vez mais
    // forte (mais moca, mais fumo, gasta mais ganza), até ao limite: aí engasga-se e tosse-se todo.
    // (s.fumadas conta a ganza gasta, em unidades: a ganza tem n)
    const livre = s.eBafo > 3.6 && s.conversa <= 0 && s.tosse <= 0 && !apanhado && e.cigarro > 0.95
    const quer = EU ? s.querBafo : s.t > s.proxima
    s.querBafo = false
    if (livre && s.fumadas < n - 0.05 && quer) {
      p.current?.gesto('fumar')
      s.eBafo = 0
      s.puxou = 0
      s.seguro = 0
      s.contado = false
      s.segura = true
      // sozinho: quase sempre bafos normais, às vezes compridos, e de vez em quando puxa demais
      s.alvoSegura = Math.random() < 0.08 ? 99 : Math.random() < 0.55 ? 0 : 0.4 + Math.random() * 1.8
      s.proxima = s.t + 8 + Math.random() * 4
    }
    if (EU && !s.tecla) s.segura = false
    if (!EU && s.seguro >= s.alvoSegura) s.segura = false
    // o relógio do bafo pára com a ganza na boca enquanto se segura
    if (s.segura && s.eBafo >= PAUSA_BAFO) {
      s.eBafo = PAUSA_BAFO
      s.seguro += dt
    } else s.eBafo += dt
    const k = s.eBafo
    const limite = LIMITE_BAFO / (1 + 0.6 * (EU ? JOGADOR.moca : 0.3))
    const carga = s.seguro / limite
    e.forcaBafo = THREE.MathUtils.clamp(0.2 + 0.8 * carga, 0.2, 1)
    // a puxar: a ganza arde (gasta-se) e ouve-se a brasa
    const aPuxar = k > 1.15 && k < 2.2 && s.fumadas < n
    if (aPuxar) {
      s.puxou += dt
      s.fumadas = Math.min(n, s.fumadas + dt * GASTO_S)
      qd.puxando = true
      const longe = EU ? 0 : Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y)
      if (!somPuxar.current && longe < 8) {
        // o bafo gravado; sem ele (ainda não carregou...), o sintetizado
        const vol = EU ? 1 : THREE.MathUtils.clamp(1.1 - longe / 8, 0, 1)
        somPuxar.current = puxarAmostra(vol) ?? puxar(vol)
      }
      somPuxar.current?.nivel(carga)
    }
    p.current?.segurar('fumar', s.segura)
    // acabou-se a ganza a meio do bafo: larga
    if (s.fumadas >= n) s.segura = false
    // passou do limite: engasga-se
    if (s.segura && carga >= 1) {
      s.segura = false
      s.tosse = 3.4
      const longe = EU ? 0 : Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y)
      const volT = EU ? 1 : THREE.MathUtils.clamp(1.1 - longe / 9, 0, 1)
      // a tosse gravada (e logo outra a seguir); sem ela, a sintetizada
      if (tossirAmostra(volT)) setTimeout(() => tossirAmostra(volT * 0.8), 900 + Math.random() * 400)
      else tossir(7, volT)
      if (EU || longe < 6) dizer(NOME, '*engasga-se e tosse-se todo* Cof! Cof! Cof!', 3)
      if (EU) JOGADOR.moca = Math.min(1, JOGADOR.moca + 0.12)
      if (EU) emitir('tosse')
      soprar(0.03)
    }
    // o bafo acabou de puxar: a moca e o fumo na garagem (hotbox) contam pelo que puxou e pela força
    if (!s.contado && k >= 2.2) {
      s.contado = true
      const gastou = s.puxou * GASTO_S
      const f = e.forcaBafo
      if (EU) JOGADOR.moca = Math.min(1, JOGADOR.moca + gastou * (0.08 + 0.06 * f))
      soprar(0.045 * gastou * (0.8 + 0.4 * f))
      if (EU) emitir('bafo', { forca: f, gastou })
    }
    e.consumido = Math.min(1, s.fumadas / n)
    if (EU && livre && s.fumadas < n - 0.05) {
      pedidoBafo.texto = 'Dar um bafo'
      pedidoBafo.dica = 'Segura para puxar mais'
      pedidoBafo.resta = 1 - e.consumido
      pedidoBafo.carga = undefined
      PEDIDO.lista.push(pedidoBafo)
    } else if (EU && s.segura) {
      pedidoBafo.texto = carga < 0.55 ? 'A puxar...' : carga < 0.82 ? 'Puxa forte...' : 'Larga, senão tosses!'
      pedidoBafo.dica = undefined
      pedidoBafo.resta = undefined
      pedidoBafo.carga = Math.min(1, carga)
      PEDIDO.lista.push(pedidoBafo)
    }
    // acabou: deita o último fumo e atira a beata
    if (s.fumadas >= n - 0.05 && k > 4.6 && s.tosse <= 0 && !apanhado) {
      s.ganza = 'atirar'
      s.acabou = s.t
      p.current?.gesto('atirar')
      if (EU) emitir('ganza-acabada', { qual: s.qual })
    }
  }
  // (se o gesto for cortado a meio, a beata sai na mesma)
  if (s.ganza === 'atirar' && s.t - s.acabou > 1.4) atirarBeata(sn)
  // quem joga fica no Clash depois de acabar a ganza (até se levantar); sozinho, volta ao PC
  qd.telemovel = pronto && !apanhado && s.ganza !== 'acender' && s.ganza !== 'enrolar' && (s.ganza !== 'fim' || EU) ? 1 : 0
  qd.baixar = 0.5 * e.telemovel!
  // a enrolar: debruça-se sobre as mãos, à frente da barriga
  if (s.ganza === 'enrolar') {
    qd.inclinar = 0.3 * enrolarW.current
    qd.baixar = 0.45 * enrolarW.current
  }
  if (s.ganza === 'fim' && !EU && s.t - s.acabou > 2.5 && e.telemovel! < 0.02 && vp.modo !== 'ir' && vp.modo !== 'voltar' && VIDA.confronto === 'nada') s.levantar = 'pc'
}

/** as beatas: caem, ressaltam um nada no chão e ficam deitadas, com a brasa a apagar-se */
export function cairBeatas(beatas: Beata[], dt: number) {
  for (const b of beatas) {
    if (!b.g.visible) continue
    b.idade += dt
    if (b.voa) {
      b.v.y -= 9.8 * dt
      b.g.position.addScaledVector(b.v, dt)
      b.g.rotateX(b.rot.x * dt)
      b.g.rotateY(b.rot.y * dt)
      b.g.rotateZ(b.rot.z * dt)
      if (b.g.position.y < 0.0055) {
        b.g.position.y = 0.0055
        if (b.v.y < -0.7) {
          b.v.set(b.v.x * 0.5, -b.v.y * 0.28, b.v.z * 0.5)
          b.rot.multiplyScalar(0.5)
        } else {
          b.voa = false
          b.g.quaternion.setFromEuler(DEITADA.set(Math.PI / 2, Math.random() * Math.PI * 2, 0, 'YXZ'))
        }
      }
    }
    b.brasaM.emissiveIntensity = 2.2 * Math.max(0, 1 - b.idade / 40) * (0.8 + 0.2 * Math.sin(b.idade * 3))
  }
}
