// O Personaije cá em casa (NPC). Descansa no quarto da mãe do Soneca e de vez em quando vai à sala fumar um
// cigarro, sentado no sofá, e volta. Anda por uma rota de pontos marcados (ver npc.ts).
// Às vezes o Soneca vem do quarto reclamar do fumo; o Personaije nem se levanta: aponta-lhe o caminho e manda-o
// para o cantinho dele. Não sai do quarto enquanto o Soneca anda pela casa (e não se levanta enquanto o Soneca
// estiver a caminho ou na sala), para não se cruzarem nas portas.
// Com a mira (tecla E) fala-se com ele: vira-se, acena e diz qualquer coisa. Quem joga como Soneca (quemJoga.ts) e o
// apanha a fumar no sofá pode ir reclamar do fumo, e leva com a resposta do costume.
// ?personaije=sala começa já a fumar na sala, ?personaije=ir sai logo do quarto e ?personaije=0 tira-o de casa.
// Descansa sentado no centro de controlo (CentroControlo.tsx), a ver a câmara da garagem: quando o Soneca acende lá
// uma ganza, às vezes vai lá discutir com ele e volta (confronto.ts; modo 'garagem').
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Personagem, PERSONAIJE, progressoSentar, type AlvoMao, type EstadoPersonagem, type PersonagemHandle } from '../three/Personagem'
import { aFalar, dizer } from './fala'
import { useInterativo } from './interacao'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { angulo, caixaNPC, mover, olharPara, partir, seguirRota, texturaSombra, VIDA, type Andante, type Passada, type Ponto } from './npc'
import { abrirPorta, OCUPANTES, portaAberta } from './portas'
import { gerarParedes } from './paredes'
import { ASSENTO_SALA, OLHOS_SALA, PES_SALA } from './sofaSala'
import { desafiar, LUTA, poseLuta, quedaKO } from './luta'
import { useAcoes } from './acoes'
import { chao } from './rua'
import { CENTRO } from './CentroControlo'
import { CONFRONTO, deixas, DO_HALL_A_GARAGEM, escolherGuiao, FALAS_REPARAR, fimDoGuiao, FOGE, FRENTE_SOFA, FUGIU, vaiConfrontar, type Deixa } from './confronto'

const REPOUSO = CENTRO.pes // sentado no centro de controlo do quarto da mãe, a ver a câmara da garagem
const PORTA_QUARTO = { x: 6.79, z: 4.9, porta: 'quarto da mãe', tolerancia: 0.04 }

/** Do quarto da mãe à sala e de volta pelo mesmo caminho. */
const ROTA: Ponto[] = [
  REPOUSO,
  { x: 9.45, z: 6.75 }, // de lado, ao longo da secretária (a cadeira fica atrás dele)
  { x: PORTA_QUARTO.x, z: 6.6 },
  { x: PORTA_QUARTO.x, z: 5.9 }, // fora do arco da folha
  PORTA_QUARTO,
  { x: PORTA_QUARTO.x, z: 4.3, tolerancia: 0.04 }, // alinhar antes de atravessar o vão de 63 cm
  { x: 6.45, z: 4.3 },
  { x: 5.3, z: 4.3, porta: 'separação' },
  { x: 4.7, z: 3.94 }, // fora do raio da porta da sala (abre para o corredor)
  { x: 4.45, z: 4.9, porta: 'sala' },
  { x: 4.3, z: 5.6 },
  { x: 3.42, z: 6.5 }, // entre o cadeirão e a mesinha, junto à mesinha (com o Soneca no cadeirão, os pés dele chegam ao meio)
  { x: 3.22, z: 7.1 },
  PES_SALA,
]
const VOLTA = [...ROTA].reverse()
/** à garagem: o princípio da ROTA até ao hall e depois o caminho do Soneca (confronto.ts) */
const PARA_GARAGEM: Ponto[] = [...ROTA.slice(0, 7), ...DO_HALL_A_GARAGEM]
const DA_GARAGEM = [...PARA_GARAGEM].reverse()
/** No quarto fica virado para os monitores e na sala de costas para o sofá, virado para a TV. */
const YAW_QUARTO = CENTRO.yaw
const YAW_SALA = Math.PI / 2

const PASSADA: Passada = { vmax: 0.95, acel: 1.6, vira: 3.2, andarVel: PERSONAIJE.andarVel }
/** a caminho da garagem vai com pressa: passo apressado à vista (o clipe de andar acelera com a velocidade, os pés não
 *  patinam) e, onde ninguém o vê (atrás das paredes, nas traseiras), ainda mais depressa. Assim chega em ~12 s */
const PRESSA: Passada = { vmax: 2.0, acel: 4, vira: 7, andarVel: PERSONAIJE.andarVel }
const PRESSA_ESCONDIDO: Passada = { ...PRESSA, vmax: 3.4 }
/** com pressa abre as portas antes de lá chegar (não pára à frente delas) */
const ABRE_ANTES = 2.6
/** as paredes à altura dos olhos (as janelas deixam ver), em 2D: x0, z0, x1, z1 */
const PAREDES_OLHOS = gerarParedes()
  .caixas.filter((c) => c.cy - c.sy / 2 < 1.5 && c.cy + c.sy / 2 > 1.5)
  .map((c) => [c.cx - c.sx / 2, c.cz - c.sz / 2, c.cx + c.sx / 2, c.cz + c.sz / 2])
/** o segmento de (ax, az) a (bx, bz) passa por alguma parede? (slab test em 2D) */
function tapado(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  for (const [x0, z0, x1, z1] of PAREDES_OLHOS) {
    let t0 = 0
    let t1 = 1
    let ok = true
    for (const [o, d, lo, hi] of [
      [ax, dx, x0, x1],
      [az, dz, z0, z1],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) ok = false
      } else {
        const ta = (lo - o) / d
        const tb = (hi - o) / d
        t0 = Math.max(t0, Math.min(ta, tb))
        t1 = Math.min(t1, Math.max(ta, tb))
      }
      if (!ok || t0 > t1) break
    }
    if (ok && t0 <= t1) return true
  }
  return false
}
const VISTA = { fr: new THREE.Frustum(), m: new THREE.Matrix4(), p: new THREE.Vector3() }
const RAIO = 0.24
const LONGE = new THREE.Vector3(1e4, 0, 1e4)
/** passas por cigarro */
const FUMADAS = 4
const NOME = 'Personaije'

const FALAS_CASA = SOU_SONECA
  ? ['Então, Soneca? Já saíste do quarto?', 'Shhh. Estou de vigia. Vai lá jogar o teu joguinho.', 'Hoje os kebabs foram por minha conta. De nada.']
  : ['Então, chefe? Tudo bem?', 'Instalei uma câmara na garagem. Agora vejo tudo.', 'Hoje os kebabs foram por minha conta.']
const FALAS_FUMAR = ['Não digas nada à tua mãe.', 'É só este e já está.', 'Isto é a minha pausa. Pausa oficial.']
const LICENCA = SOU_SONECA ? 'Sai da frente, Soneca.' : 'Com licença, chefe.'
const FALAS_ANDAR = ['Já volto, vou só ali.', LICENCA]
/** a resposta ao Soneca, sempre por cima */
const FALAS_ALFA = ['Soneca. Cantinho. Já.', 'Olha quem fala... Vai lá para o teu cantinho, vai.', 'Quem paga os kebabs cá em casa sou eu. Vai jogar o teu joguinho.', 'Estás a falar comigo? Cantinho.']

const q = new URLSearchParams(location.search)
const INICIO = q.get('personaije')

/** caixa de colisão dele para o jogador (mexe-se com ele; y0 lá em cima desliga-a) */
export const COLISAO_PERSONAIJE: number[] = [0, 0, 0, 0, 100, 101]

export function Personaije() {
  if (INICIO === '0') return null
  return (
    <Suspense fallback={null}>
      <NPC />
    </Suspense>
  )
}

function NPC() {
  const camera = useThree((s) => s.camera)
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const p = useRef<PersonagemHandle>(null)
  const sala = INICIO === 'sala'
  const maos = useMemo(
    () => ({
      Left: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
      Right: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
    }),
    [],
  )
  // (começa sentado: no sofá da sala ou no centro de controlo)
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: PASSADA.vmax / PERSONAIJE.andarVel, cigarro: 0, olhar: new THREE.Vector2(), sentar: 1, assento: sala ? ASSENTO_SALA : CENTRO.assento, maos })
  const fim = ROTA[ROTA.length - 1]
  const S = useRef({
    modo: (sala ? 'fumar' : 'casa') as typeof VIDA.personaije.modo,
    /** tempo no modo atual */
    t: 0,
    /** quanto fica no quarto até ir fumar (a primeira vez é cedo, para se ver) */
    espera: INICIO === 'ir' ? 0.5 : 15 + Math.random() * 10,
    /** segundos de conversa que faltam (fica virado para o jogador) */
    conversa: 0,
    fumadas: 0,
    /** quando é a próxima passa (Infinity até estar sentado) */
    proxima: sala ? 1.5 : Infinity,
    falas: 0,
    /** já respondeu ao Soneca nesta discussão */
    respondeu: false,
    /** levanta-se da cadeira do centro de controlo para ir à sala ou à garagem (a partir de `saiEm`) */
    sair: null as null | 'sala' | 'garagem',
    saiEm: 0,
    /** a última ganza do Soneca que já viu no monitor */
    vistas: CONFRONTO.acesas,
    /** o confronto: o guião, em que deixa vai e quando se vai embora */
    guiao: [] as Deixa[],
    passo: 0,
    fimEm: 0,
  })
  const inicio = sala ? fim : REPOUSO
  const A = useRef<Andante>({ rota: ROTA, i: 1, pos: new THREE.Vector2(inicio.x, inicio.z), yaw: sala ? YAW_SALA : YAW_QUARTO, v: 0, porta: 0, tapado: 0 })
  const ocupante = useMemo(() => ({ x: A.current.pos.x, z: A.current.pos.y }), [])
  useEffect(() => {
    OCUPANTES.add(ocupante)
    if (sala) VIDA.personaije.cigarros++
    return () => {
      OCUPANTES.delete(ocupante)
      COLISAO_PERSONAIJE[4] = 100
      VIDA.confronto = 'nada'
    }
  }, [ocupante, sala])

  const falar = () => {
    const s = S.current
    if (s.conversa > 0 || VIDA.discussao !== 'nada' || s.modo === 'garagem') return
    s.conversa = 4
    const lista = s.modo === 'fumar' ? FALAS_FUMAR : s.modo === 'casa' ? FALAS_CASA : FALAS_ANDAR.slice(0, 1)
    dizer(NOME, lista[s.falas++ % lista.length])
    // a fumar não larga o cigarro para acenar (a mão do cigarro é a outra, mas o gesto novo interrompia a fumada)
    if (s.modo !== 'fumar') p.current?.gesto('acenar')
  }
  useInterativo(alvoMira, () => {
    // o Soneca (quem joga) apanha-o a fumar no sofá: vai lá reclamar (e já se sabe como acaba)
    if (SOU_SONECA && VIDA.personaije.sentado && VIDA.discussao === 'nada' && !VIDA.queixa && S.current.fumadas < FUMADAS)
      return { nome: 'Reclamar do fumo', fazer: () => void (VIDA.queixa = true) }
    return { nome: `Falar com o ${NOME}`, fazer: falar }
  })
  // o Soneca (quem joga) pode desafiá-lo para a porrada lá fora, se estiver perto dele (barra de ações, F)
  useAcoes(15, () =>
    SOU_SONECA && LUTA.fase === 'nada' && VIDA.soneca.modo === 'livre' && VIDA.discussao === 'nada' && Math.hypot(JOGADOR.corpo.x - A.current.pos.x, JOGADOR.corpo.y - A.current.pos.y) < 6
      ? [{ nome: `Andar à porrada com o ${NOME}`, fazer: desafiar }]
      : [],
  )

  const sombra = useMemo(() => texturaSombra(), [])

  /** no ringue: segue o lutador dele (posição, viragem, pose); ao acabar volta para o quarto da mãe */
  const porrada = (dt: number) => {
    const s = S.current
    const a = A.current
    const e = estado.current
    const L = LUTA.ele
    if (LUTA.naArena && s.modo !== 'luta') {
      // entrou agora (o ecrã está preto): larga o cigarro e o sofá
      s.modo = 'luta'
      s.t = 0
      s.conversa = 0
      s.fumadas = FUMADAS
      e.cigarro = 0
      e.sentar = 0
      VIDA.personaije.sentado = false
      // (se veio discutir à garagem, a discussão acaba aqui)
      s.sair = null
      if (VIDA.confronto !== 'nada') VIDA.confronto = 'nada'
    }
    if (!LUTA.naArena) {
      // acabou: de volta ao quarto (se levou, fica lá muito tempo a lamber as feridas)
      s.modo = 'casa'
      s.t = 0
      s.espera = LUTA.vencedor?.eu ? 300 : 45 + Math.random() * 30
      a.pos.set(REPOUSO.x, REPOUSO.z)
      a.yaw = YAW_QUARTO
      a.v = 0
      a.i = 1
      a.rota = ROTA
      e.rodarTronco = e.inclinarLado = e.inclinar = e.baixar = e.levar = 0
      maos.Left.w = maos.Right.w = 0
      e.andar = 0
      VIDA.personaije.modo = 'casa'
      return
    }
    a.pos.copy(L.pos)
    a.yaw = L.yaw
    const pe = chao(a.pos.x, a.pos.y)
    e.andar += (Math.min(1, L.vel.length() / PASSADA.vmax) - e.andar) * Math.min(1, dt * 8)
    e.ritmo = PASSADA.vmax / PERSONAIJE.andarVel
    e.cigarro = 0
    e.sentar = 0
    poseLuta(L, e, maos, pe, dt)
    if (L.acao === 'festejar' && !L.festejou) {
      L.festejou = true
      p.current?.gesto('musculo')
    }
    VIDA.personaije.modo = 'luta'
    VIDA.personaije.sentado = false
    const k = quedaKO(L.ko)
    if (grupo.current) {
      grupo.current.position.set(a.pos.x, pe + 0.12 * k, a.pos.y)
      grupo.current.rotation.set((-Math.PI / 2) * k, a.yaw, 0, 'YXZ')
    }
    ocupante.x = a.pos.x
    ocupante.z = a.pos.y
    if (alvoMira.current) alvoMira.current.position.z = 0
    caixaNPC(COLISAO_PERSONAIJE, a.pos.x, a.pos.y, RAIO, JOGADOR.pos)
  }

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    const a = A.current
    const e = estado.current
    s.t += dt
    e.falar = aFalar(NOME) ? 1 : 0
    s.conversa = Math.max(0, s.conversa - dt)
    const cam = JOGADOR.pos
    const paraJogador = Math.atan2(cam.x - a.pos.x, cam.z - a.pos.y)
    const disc = VIDA.discussao

    // a porrada: lá fora, no ringue, quem manda nele é o luta.ts
    if (LUTA.naArena || s.modo === 'luta') {
      porrada(dt)
      return
    }

    let vAlvo = 0
    let yawAlvo = a.yaw
    let passada = PASSADA
    let cigarro = 0
    let sentar = 0
    if (s.modo === 'casa') {
      // sentado no centro de controlo, a ver a câmara da garagem
      yawAlvo = YAW_QUARTO
      a.pos.x = THREE.MathUtils.damp(a.pos.x, REPOUSO.x, 12, dt)
      a.pos.y = THREE.MathUtils.damp(a.pos.y, REPOUSO.z, 12, dt)
      const perto = Math.hypot(cam.x - a.pos.x, cam.z - a.pos.y)
      // o Soneca acendeu uma ganza no sofá da garagem: viu-o no monitor e às vezes vai lá (aponta para o ecrã)
      if (CONFRONTO.acesas !== s.vistas) {
        s.vistas = CONFRONTO.acesas
        if (!s.sair && e.sentar! > 0.9 && VIDA.soneca.modo === 'garagem' && VIDA.confronto === 'nada' && vaiConfrontar()) {
          s.sair = 'garagem'
          s.saiEm = s.t + 1.2
          p.current?.gesto('apontar')
          if (perto < 6) dizer(NOME, FALAS_REPARAR[Math.floor(Math.random() * FALAS_REPARAR.length)], 2.6)
        }
      }
      if (!s.sair && s.t > s.espera && s.conversa <= 0 && !VIDA.soneca.anda) s.sair = 'sala'
      // (entretanto o Soneca pôs-se a andar: fica)
      if (s.sair === 'sala' && VIDA.soneca.anda) s.sair = null
      const levanta = !!s.sair && s.t >= s.saiEm
      sentar = levanta ? 0 : e.sentar! > 0 || Math.abs(angulo(YAW_QUARTO - a.yaw)) < 0.12 ? 1 : 0
      if (levanta && e.sentar! < 0.02) {
        const g = s.sair === 'garagem'
        s.modo = 'ir'
        s.t = 0
        s.sair = null
        partir(a, g ? PARA_GARAGEM : ROTA)
        if (g) VIDA.confronto = 'caminho'
        if (perto < 4) dizer(NOME, g ? 'Vou só ali à garagem ter uma conversinha.' : 'Vou só ali à sala fumar um cigarrinho.')
      }
    } else if (s.modo === 'garagem') {
      // à frente do sofá da garagem, virado para o Soneca: discutem (o guião) e volta para os monitores; se o Soneca
      // não estiver (ou se levantar a meio), manda a boca e volta
      a.pos.x = THREE.MathUtils.damp(a.pos.x, FRENTE_SOFA.x, 12, dt)
      a.pos.y = THREE.MathUtils.damp(a.pos.y, FRENTE_SOFA.z, 12, dt)
      yawAlvo = Math.atan2(VIDA.soneca.x - a.pos.x, VIDA.soneca.z - a.pos.y)
      if (VIDA.confronto === 'discutir' && VIDA.soneca.modo !== 'garagem') {
        dizer(NOME, s.passo === 0 ? FUGIU : FOGE, 3)
        p.current?.gesto('apontar')
        VIDA.confronto = 'fim'
        s.fimEm = s.t + 3
      } else if (VIDA.confronto === 'discutir') {
        s.passo = deixas(s.guiao, s.passo, s.t, (g) => p.current?.gesto(g))
        if (s.passo >= s.guiao.length && s.t > fimDoGuiao(s.guiao)) {
          VIDA.confronto = 'fim'
          s.fimEm = s.t + 0.5
        }
      }
      if (VIDA.confronto === 'fim' && s.t > s.fimEm) {
        s.modo = 'voltar'
        s.t = 0
        partir(a, DA_GARAGEM)
      }
    } else if (s.modo === 'fumar') {
      yawAlvo = YAW_SALA
      // A rota termina com alguns centímetros de tolerância. Acertar o lugar ao virar.
      a.pos.x = THREE.MathUtils.damp(a.pos.x, fim.x, 12, dt)
      a.pos.y = THREE.MathUtils.damp(a.pos.y, fim.z, 12, dt)
      // vira-se de costas para o sofá e senta-se; tira o cigarro, dá umas quantas passas com tempo entre elas, guarda-o,
      // levanta-se e volta para o quarto da mãe (mas não enquanto o Soneca anda por aí)
      const podeIr = disc === 'nada' && !VIDA.soneca.anda
      const acabou = s.fumadas >= FUMADAS && s.t > s.proxima && podeIr
      if (acabou) sentar = e.cigarro < 0.02 ? 0 : 1
      else sentar = e.sentar! > 0 || Math.abs(angulo(YAW_SALA - a.yaw)) < 0.12 ? 1 : 0
      if (e.sentar! >= 0.98 && s.proxima === Infinity) {
        s.proxima = s.t + 1.2
        VIDA.personaije.cigarros++
      }
      cigarro = e.sentar! > 0.9 && !acabou ? 1 : 0
      // o Soneca veio reclamar: quando ele acaba, aponta-lhe o caminho do quarto (sem largar o cigarro)
      if (disc === 'resposta' && !s.respondeu) {
        s.respondeu = true
        p.current?.gesto('apontar')
        dizer(NOME, FALAS_ALFA[Math.floor(Math.random() * FALAS_ALFA.length)], 3.6)
        s.proxima = Math.max(s.proxima, s.t + 4)
      }
      if (disc === 'nada') s.respondeu = false
      if (s.fumadas < FUMADAS && s.t > s.proxima && s.conversa <= 0 && disc !== 'resposta') {
        p.current?.gesto('fumar')
        s.fumadas++
        // depois da última passa guarda o cigarro quando o gesto acaba
        s.proxima = s.t + (s.fumadas < FUMADAS ? 7.5 + Math.random() * 3 : 5.5)
      }
      if (acabou && e.cigarro < 0.02 && e.sentar! < 0.02) {
        s.modo = 'voltar'
        s.t = 0
        partir(a, VOLTA)
      }
    } else {
      // a andar pela rota
      // o Soneca sentado (quem joga) não sai da frente: contorna-o em vez de esperar por ele
      const sentado = SOU_SONECA && ['pc', 'garagem', 'tv', 'cama'].includes(VIDA.soneca.modo)
      // a caminho da garagem vai com pressa (ver PRESSA); abre as portas à frente antes de lá chegar
      const pressa = a.rota === PARA_GARAGEM
      if (pressa) {
        for (let j = a.i; j <= Math.min(a.i + 1, a.rota.length - 1); j++) {
          const pt = a.rota[j]
          if (pt.porta && !portaAberta(pt.porta) && Math.hypot(pt.x - a.pos.x, pt.z - a.pos.y) < ABRE_ANTES) abrirPorta(pt.porta)
        }
        // à vista de quem joga (na câmara dele e sem paredes no meio) vai a passo apressado; escondido, mais depressa
        VISTA.fr.setFromProjectionMatrix(VISTA.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
        const visto = Math.hypot(cam.x - a.pos.x, cam.z - a.pos.y) < 3 || (VISTA.fr.containsPoint(VISTA.p.set(a.pos.x, 1.2, a.pos.y)) && !tapado(camera.position.x, camera.position.z, a.pos.x, a.pos.y))
        passada = visto ? PRESSA : PRESSA_ESCONDIDO
      }
      const r = seguirRota(a, dt, passada, sentado ? LONGE : cam, () => dizer(NOME, LICENCA))
      vAlvo = r.vAlvo
      yawAlvo = r.yawAlvo
      if (r.chegou) {
        s.modo = a.rota === ROTA ? 'fumar' : a.rota === PARA_GARAGEM ? 'garagem' : 'casa'
        if (s.modo === 'garagem') {
          VIDA.confronto = 'discutir'
          s.guiao = escolherGuiao()
          s.passo = 0
        } else if (a.rota === DA_GARAGEM) VIDA.confronto = 'nada'
        s.t = 0
        s.fumadas = 0
        s.proxima = Infinity
        s.espera = 45 + Math.random() * 45
      }
    }
    // a conversar: para e vira-se para o jogador
    if (s.conversa > 0) {
      vAlvo = 0
      if (e.sentar! < 0.02) yawAlvo = paraJogador // (sentado fica onde está, só vira a cabeça)
      cigarro = Math.max(cigarro, e.cigarro > 0.5 ? 1 : 0)
    }

    mover(a, e, vAlvo, yawAlvo, dt, passada, s.modo === 'ir' || s.modo === 'voltar')
    // (com pressa o clipe vai ao ritmo da velocidade de agora, não da máxima, e o tronco vai inclinado para a frente)
    if (passada !== PASSADA) e.ritmo = Math.max(PASSADA.vmax, a.v) / PERSONAIJE.andarVel
    const pressa = s.modo === 'ir' && a.rota === PARA_GARAGEM
    e.inclinar = THREE.MathUtils.damp(e.inclinar ?? 0, pressa ? 0.12 * Math.min(1, a.v / PRESSA.vmax) : 0, 6, dt)
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(cigarro - e.cigarro) * dt * 1.4, 0, 1)
    // (levanta-se mais depressa quando vai à garagem)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(sentar - e.sentar!) * dt * (s.sair === 'garagem' && sentar === 0 ? 2.2 : 0.9), 0, 1)
    if (s.modo === 'fumar' || s.modo === 'casa') e.assento = s.modo === 'fumar' ? ASSENTO_SALA : CENTRO.assento
    // cabeça: na discussão olha para o Soneca; senão segue o jogador se estiver perto e à frente (a andar, olha para
    // o caminho)
    const sentado = progressoSentar(e.sentar!)
    const olhos = THREE.MathUtils.lerp(1.46, OLHOS_SALA.y, sentado)
    if (s.modo === 'fumar' && disc !== 'nada' && Math.hypot(VIDA.soneca.x - a.pos.x, VIDA.soneca.z - a.pos.y) < 3.5)
      olharPara(e, a, olhos, VIDA.soneca.x, 1.62, VIDA.soneca.z)
    else if (s.modo === 'garagem') olharPara(e, a, olhos, VIDA.soneca.x, 1.15, VIDA.soneca.z)
    else if (s.modo === 'casa' && s.conversa <= 0 && e.sentar! > 0.5) olharPara(e, a, olhos, CENTRO.ecra.x, CENTRO.ecra.y, CENTRO.ecra.z)
    else if (a.v < 0.3) olharPara(e, a, olhos, cam.x, cam.y, cam.z)
    else e.olhar!.set(0, 0)

    const v = VIDA.personaije
    v.modo = s.modo
    v.sentado = s.modo === 'fumar' && e.sentar! > 0.98
    v.fumadas = s.fumadas

    if (grupo.current) {
      grupo.current.position.set(a.pos.x, 0, a.pos.y)
      grupo.current.rotation.set(0, a.yaw, 0)
    }
    ocupante.x = a.pos.x
    ocupante.z = a.pos.y
    const recuo = e.assento!.recuo * sentado
    if (alvoMira.current) alvoMira.current.position.z = -recuo
    caixaNPC(COLISAO_PERSONAIJE, a.pos.x - Math.sin(a.yaw) * recuo * 0.5, a.pos.y - Math.cos(a.yaw) * recuo * 0.5, RAIO, cam)
  })

  return (
    <group ref={grupo}>
      <Personagem ref={p} estado={estado} fumoNoMundo sombra={false} poupar />
      {/* volume invisível para a mira (a malha com esqueleto é cara de apanhar com o raio) */}
      <mesh ref={alvoMira} visible={false} position={[0, 0.9, 0]}>
        <boxGeometry args={[0.55, 1.8, 0.4]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
        <planeGeometry args={[0.75, 0.75]} />
        <meshBasicMaterial map={sombra} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}
