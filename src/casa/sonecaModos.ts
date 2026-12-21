// O Soneca em cada modo, frame a frame (o useFrame do Soneca.tsx chama-os por esta ordem): sentado num lugar (e a
// levantar-se para ir a outro), a andar por uma rota, na sala a reclamar do fumo, livre (quem joga anda com ele) e,
// antes de tudo, a porrada (quem joga).
import * as THREE from 'three'
import { aFalar, dizer, tocar } from './fala'
import { LUTA } from './luta'
import { angulo, partir, seguirRota, VIDA } from './npc'
import { PEDIDO } from './pedido'
import { JOGADOR } from './quemJoga'
import { OLHOS_SALA } from './sofaSala'
import { dormirAteDeManha } from './tempo'
import type { Npc, Quadro } from './sonecaEstado'
import { FALAS_MOCA, FALAS_SENTAR, FALAS_SONO, FALAS_TV, RECLAMAR, RECLAMAR_VOZ, RESMUNGAR } from './sonecaFalas'
import { garagem } from './sonecaGanza'
import { CAMA, DA_GARAGEM, DA_SALA, EU, GARAGEM, LUGARES, NOME, P_, P_RECLAMAR, PARA_GARAGEM, PARA_SALA, PASSADA_EU, PASSADA_FODIDO, PC, TV } from './sonecaLugares'

let reclamacoes = 0

/** sentado num lugar: senta-se, faz lá a vida dele (o PC, a bola, a cama; a garagem é em sonecaGanza.ts) e levanta-se */
export function sentado(sn: Npc, qd: Quadro) {
  const { s, a, e, deitar } = sn
  const { dt, cam, vp } = qd
  const L = s.lugar
  qd.yawAlvo = L.yaw
  e.assento = L.assento
  // a rota acaba perto do lugar: acerta-se os pés no sítio enquanto se senta
  if (!s.levantar) {
    a.pos.x += (L.x - a.pos.x) * Math.min(1, dt * 3)
    a.pos.y += (L.z - a.pos.y) * Math.min(1, dt * 3)
  }
  if (L === PC) {
    // a jogar: tronco para a frente, mãos no teclado e no rato (largam-nos ao levantar)
    qd.wPC = THREE.MathUtils.smoothstep(e.sentar!, 0.6, 1)
    qd.inclinar = 0.22 * qd.wPC
    qd.baixar = 0.18 * qd.wPC
  } else if (L === TV) qd.inclinar = -0.15 * e.sentar!
  // como jogador: levanta-se quando se quer andar
  if (EU && !s.levantar && JOGADOR.querAndar && s.ganza !== 'enrolar' && (L === CAMA ? deitar.current : e.sentar!) > 0.9) s.levantar = 'livre'
  if (s.levantar) {
    // larga tudo, levanta-se e parte
    if (e.cigarro < 0.02 && e.telemovel! < 0.02) qd.sentar = 0
    else qd.sentar = 1
    if (L === CAMA && deitar.current > 0.02) {
      // primeiro sai da cama
      s.sono = 0
    } else if (e.sentar! < 0.02 && s.levantar === 'livre') {
      s.modo = 'livre'
      s.levantar = null
      s.t = 0
    } else if (e.sentar! < 0.02) {
      const rota = L === GARAGEM ? DA_GARAGEM : s.levantar === 'sala' ? PARA_SALA : PARA_GARAGEM
      s.modo = 'andar'
      s.destino = s.levantar === 'livre' ? 'pc' : s.levantar
      s.t = 0
      partir(a, rota)
      if (s.levantar === 'garagem' && Math.hypot(cam.x - a.pos.x, cam.z - a.pos.y) < 4) dizer(NOME, 'Vou ali à garagem desanuviar.')
      if (s.levantar === 'sala') VIDA.discussao = 'caminho'
    }
  } else {
    const alinhado = Math.abs(angulo(L.yaw - a.yaw)) < 0.12
    if (L === CAMA) {
      // atira-se para a cama; deitado, adormece e fala a dormir
      qd.deitarAlvo = deitar.current > 0 || alinhado ? 1 : 0
      if (deitar.current > 0.98) {
        s.sono += dt
        // quem joga adormece de noite: passa a noite (a cortina fecha) e acorda às 7h30
        if (EU && s.sono > 4 && s.sono - dt <= 4 && dormirAteDeManha()) setTimeout(() => dizer(NOME, '*acorda* Já é de manhã? Mais um dia de governo. Glória!', 3.4), 3000)
        if ((s.sono > 6 && s.sono - dt <= 6) || (s.sono > 6 && (s.sono - 6) % 16 < dt)) dizer(NOME, FALAS_SONO[s.falas++ % FALAS_SONO.length], 3.2)
      }
    } else qd.sentar = e.sentar! > 0 || alinhado ? 1 : 0
    if (L === TV && e.sentar! > 0.9) {
      // a ver a bola: de vez em quando grita para a TV
      s.bolaFala += dt
      if (s.bolaFala > 12 && !aFalar(NOME)) {
        s.bolaFala = Math.random() * 4
        dizer(NOME, FALAS_TV[s.falas++ % FALAS_TV.length], 2.4)
      }
    }
    if (L === PC && !EU) {
      // o Personaije sentou-se a fumar na sala: às vezes vai lá reclamar
      if (vp.sentado && vp.fumadas <= 1 && vp.cigarros !== s.visto && e.sentar! > 0.98) {
        s.visto = vp.cigarros
        if (Math.random() < P_RECLAMAR && VIDA.discussao === 'nada') s.levantar = 'sala'
      }
      if (s.t > s.espera && s.conversa <= 0 && vp.modo !== 'ir' && vp.modo !== 'voltar' && VIDA.discussao === 'nada') s.levantar = 'garagem'
    } else if (L === GARAGEM) garagem(sn, qd)
  }
}

/** a andar por uma rota: ao chegar senta-se no lugar (ou fica na sala, a reclamar) */
export function andar(sn: Npc, qd: Quadro) {
  const { s, a, e } = sn
  const { dt, cam } = qd
  const r = seguirRota(a, dt, qd.passada, cam, () => dizer(NOME, 'Com licença, chefe.'))
  qd.vAlvo = r.vAlvo
  qd.yawAlvo = r.yawAlvo
  if (s.fodido) qd.baixar = 0.15
  if (r.chegou) {
    s.t = 0
    s.levantar = null
    if (s.destino === 'sala') {
      s.modo = 'sala'
      s.fase = 0
    } else {
      s.modo = 'sentado'
      s.lugar = LUGARES[s.destino]
      if (EU && !s.fodido) dizer(NOME, FALAS_SENTAR.get(s.lugar)![s.falas++ % 3], 2.6)
      s.sono = 0
      s.bolaFala = 0
      s.fumadas = 0
      s.proxima = Infinity
      s.ganza = 'nada'
      s.acendeu = -1
      s.querBafo = false
      s.segura = false
      s.eBafo = 10
      s.contado = true
      e.consumido = 0
      e.acesa = 0
      s.espera = 60 + Math.random() * 40
      s.fodido = false
    }
  }
}

/** na sala, à frente do Personaije: reclama, leva com a resposta e volta para o quarto */
export function sala(sn: Npc, qd: Quadro) {
  const { s, a, p, pedidoPorrada } = sn
  qd.yawAlvo = Math.atan2(OLHOS_SALA.x - a.pos.x, OLHOS_SALA.z - a.pos.y)
  qd.baixar = 0.12
  if (s.fase === 0 && s.t > 0.5) {
    s.fase = 1
    VIDA.discussao = 'reclamar'
    p.current?.gesto('reclamar')
    if (reclamacoes++ === 0 || Math.random() < 0.5) {
      dizer(NOME, RECLAMAR_VOZ.texto, 4.3)
      // ouve-se mais baixo de longe (quem joga é o Soneca: a voz é a dele, alto)
      const longe = EU ? 0 : Math.hypot(a.pos.x - JOGADOR.pos.x, a.pos.y - JOGADOR.pos.z)
      tocar(RECLAMAR_VOZ.som, THREE.MathUtils.clamp(1.15 - longe / 10, 0.15, 1))
    } else dizer(NOME, RECLAMAR[Math.floor(Math.random() * RECLAMAR.length)], 4.3)
  } else if (s.fase === 1 && s.t > 4.9) {
    s.fase = 2
    VIDA.discussao = 'resposta'
  } else if (s.fase === 2 && EU && LUTA.fase === 'nada' && s.t > 5.2) PEDIDO.lista.push(pedidoPorrada)
  if (s.fase === 2 && s.t > (EU ? 9.6 : 8.7) && LUTA.fase === 'nada') {
    s.fase = 3
    dizer(NOME, RESMUNGAR[Math.floor(Math.random() * RESMUNGAR.length)], 3.2)
    s.fodido = true
    qd.passada = PASSADA_FODIDO
    VIDA.discussao = 'nada'
    s.modo = 'andar'
    s.destino = 'pc'
    s.t = 0
    // como jogador reclamou de onde estava: primeiro ao sítio de onde o NPC reclama, depois o caminho do quarto
    partir(a, EU ? [P_(a.pos), ...DA_SALA] : DA_SALA)
  }
  // levou com a resposta: cabeça mais baixa
  if (s.fase >= 2) qd.baixar = 0.3 * THREE.MathUtils.smoothstep(s.t, 5.5, 7)
}

/** livre: quem joga anda com ele */
export function livre(sn: Npc, qd: Quadro) {
  const { s, a } = sn
  const { dt, vp } = qd
  // quem joga anda com ele: os pés são os do Jogador; o corpo vira para onde anda (parado, fica) e as pernas
  // acompanham a velocidade; a cabeça vira para onde a câmara olha
  a.pos.copy(JOGADOR.corpo)
  const vel = JOGADOR.vel.length()
  if (LUTA.naArena) {
    // na porrada: sempre virado para o Personaije (menos caído ou a festejar)
    const ac = LUTA.eu.acao
    if (ac !== 'ko' && ac !== 'festejar') qd.yawAlvo = Math.atan2(LUTA.ele.pos.x - a.pos.x, LUTA.ele.pos.y - a.pos.y)
  } else if (vel > 0.15) qd.yawAlvo = Math.atan2(JOGADOR.vel.x, JOGADOR.vel.y)
  else if (JOGADOR.primeira) qd.yawAlvo = JOGADOR.yaw + Math.PI
  qd.passada = PASSADA_EU
  if (VIDA.queixa && vp.sentado && VIDA.discussao === 'nada') {
    // vai reclamar do fumo (dali mesmo, virado para o Personaije)
    s.modo = 'sala'
    s.fase = 0
    s.t = 0
    VIDA.discussao = 'caminho'
  }
  VIDA.queixa = false
  // pedrado diz coisas
  if (JOGADOR.moca > 0.25) {
    s.mocaFala += dt
    if (s.mocaFala > 28 && s.conversa <= 0 && !aFalar(NOME)) {
      s.mocaFala = 0
      dizer(NOME, FALAS_MOCA[Math.floor(Math.random() * FALAS_MOCA.length)], 3)
    }
  } else s.mocaFala = 18
}

/** a porrada (quem joga): ao entrar no ringue larga tudo e fica de pé; ao acabar, se levou, acorda na cama */
export function porrada(sn: Npc) {
  const { maos, deitar, enrolarW, naLuta } = sn
  const s = sn.s
  const e = sn.e
  if (LUTA.naArena && !naLuta.current) {
    naLuta.current = true
    s.modo = 'livre'
    s.levantar = null
    s.ganza = 'nada'
    s.querBafo = s.tecla = s.segura = s.querAcender = s.querEnrolar = false
    s.tosse = 0
    s.t = 0
    e.cigarro = e.telemovel = e.sentar = 0
    e.acesa = 0
    deitar.current = 0
    enrolarW.current = 0
    if (VIDA.discussao !== 'nada') VIDA.discussao = 'nada'
  } else if (!LUTA.naArena && naLuta.current) {
    naLuta.current = false
    e.rodarTronco = e.inclinarLado = e.levar = 0
    maos.Left.w = maos.Right.w = 0
    if (LUTA.vencedor && !LUTA.vencedor.eu) {
      // levou uma tareia: acorda na cama, todo partido
      const a = sn.a
      s.modo = 'sentado'
      s.lugar = CAMA
      s.levantar = null
      s.sono = 0
      s.t = 0
      a.pos.set(CAMA.x, CAMA.z)
      a.yaw = CAMA.yaw
      e.assento = CAMA.assento
      e.sentar = 1
      deitar.current = 1
      JOGADOR.teleporte = new THREE.Vector2(CAMA.x, CAMA.z)
      JOGADOR.corpo.set(CAMA.x, CAMA.z)
    }
  }
}
