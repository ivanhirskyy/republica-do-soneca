// O Rei Soneca cá em casa (NPC): o Líder de fato e óculos, com o corpo articulado do Personaije (scripts/personagem).
// Vida normal:
// - passa o tempo no quarto, sentado na cadeira gaming, a jogar o MMO no PC: mão esquerda no teclado, direita no
//   rato, a olhar para o monitor;
// - de vez em quando vai à garagem pelo pátio fumar uma ganza, sentado no sofá velho, a jogar Clash no telemóvel;
// - às vezes, quando o Personaije se senta a fumar na sala, vai lá reclamar do fumo. Fica fodido, mas o Personaije
//   manda sempre: aponta-lhe o caminho e o Soneca volta para o cantinho dele (o PC), a resmungar.
// Com a mira (tecla E) fala-se com ele.
// Por omissão quem joga é ele (quemJoga.ts): começa sentado ao PC, levanta-se ao andar e com a mira senta-se ao PC
// ("Jogar no PC"), vai fumar ao sofá da garagem ("Fumar uma ganza") ou reclama com o Personaije que fuma na sala; a
// resposta é a do costume e o Soneca volta sozinho para o cantinho dele, a resmungar (as teclas não lhe valem).
// ?soneca=garagem começa no sofá da garagem, ?soneca=ir sai logo para a garagem, ?soneca=sala vai reclamar sempre
// que o Personaije se senta (junta-se bem com ?personaije=sala) e ?soneca=0 tira-o de casa.
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Oculos, useMeta } from '../three/LiderV2'
import { Personagem, type AlvoMao, type EstadoPersonagem, type Modelo, type PersonagemHandle } from '../three/Personagem'
import { aFalar, dizer } from './fala'
import { useInterativo } from './interacao'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { angulo, caixaNPC, mover, olharPara, partir, roda, seguirRota, texturaSombra, VIDA, type Andante, type Passada, type Ponto } from './npc'
import { OCUPANTES } from './portas'
import { OLHOS_SALA } from './sofaSala'

const BASE = import.meta.env.BASE_URL
const SONECA: Modelo = {
  glb: BASE + 'models/soneca.glb',
  anim: BASE + 'models/soneca-anim.bin',
  boca: [0.005, 1.543, 0.161],
  altura: 1.771,
  andarVel: 1.43,
  fuma: 'charro',
  rugosidade: 0.85,
}
const NOME = 'Rei Soneca'
/** o modelo limpo endireitou a cabeça na pose de descanso (a do Líder olhava para cima): os óculos, dados no espaço
 *  do Líder, vão com ela (a matriz "cabeca" do soneca_marcos.json do limpo_rig.py, por linhas) */
// prettier-ignore
const CABECA = new THREE.Matrix4().set(
  1, 0, 0, 0,
  0, 0.991938, -0.126723, 0.013217,
  0, 0.126723, 0.991938, -0.193017,
  0, 0, 0, 1,
)

interface Lugar {
  x: number
  z: number
  yaw: number
  assento: { altura: number; recuo: number }
}
/** na cadeira gaming (virada um nadinha para a janela), de frente para o monitor */
const PC: Lugar = { x: 7.84, z: 3.38, yaw: -Math.PI / 2 - 0.12, assento: { altura: 0.47, recuo: 0.44 } }
/** no lugar do sofá da garagem mais perto da porta, virado para a mesinha: o sofá é fundo e a base vai até ao chão,
 *  por isso senta-se à frente, com os pés fora do sofá, e recosta-se */
const GARAGEM: Lugar = { x: 14.95, z: 5.35, yaw: -Math.PI / 2, assento: { altura: 0.5, recuo: 0.5 } }

const P = (x: number, z: number, porta?: string): Ponto => ({ x, z, porta })
/** do PC ao corredor: porta do quarto (abre para dentro do quarto), hall e porta de separação (abre para o hall) */
const QUARTO = [P(PC.x, PC.z), P(7.95, 4.3), P(7.15, 4.37, 'quarto do Soneca'), P(6.3, 4.3), P(5.3, 4.3, 'separação'), P(4.75, 4.3)]
/** à sala, a ficar à frente do Personaije, entre o cadeirão e a mesinha */
const PARA_SALA = [...QUARTO, P(4.45, 4.9, 'sala'), P(4.3, 5.6), P(3.3, 6.5)]
/** à garagem: corredor, cozinha (por fora do raio da porta do pátio), pátio pelas traseiras e porta da garagem */
const PARA_GARAGEM = [
  ...QUARTO,
  P(4.45, 1.85),
  P(3.6, 1.55, 'cozinha'),
  P(2.55, 1.6),
  P(2.75, 0.7, 'pátio'),
  P(2.95, 0.15),
  P(10.9, 0.15),
  P(11.2, 1.0),
  P(11.2, 4.8),
  P(11.9, 4.8),
  P(12.6, 4.7),
  P(14.75, 4.65),
  P(GARAGEM.x, GARAGEM.z),
]
const DA_SALA = [...PARA_SALA].reverse()
const DA_GARAGEM = [...PARA_GARAGEM].reverse()

const PASSADA: Passada = { vmax: 1.0, acel: 1.7, vira: 3.4, andarVel: SONECA.andarVel }
/** de volta da sala, fodido: mais depressa */
const PASSADA_FODIDO: Passada = { ...PASSADA, vmax: 1.2 }
const RAIO = 0.25
/** passas na ganza */
const FUMADAS = 5

const FALAS_PC = ['Agora não, chefe, estou numa raid.', 'Só mais esta dungeon e já falo contigo.', 'Shhh. Estou a farmar.', 'Se eu morrer agora perco o drop todo.']
const FALAS_GARAGEM = ['Shhh, estou a subir de arena.', 'Só mais um jogo de Clash e vou.', 'Isto aqui relaxa, chefe.', 'Não digas nada à mãe.']
const FALAS_ANDAR = ['Já volto.', 'Com licença, chefe.']
const RECLAMAR = ['Outra vez a fumar na sala?! A casa fica toda a cheirar a tabaco!', 'Ó Personaije, isto aqui não é a tasca! Vai fumar lá para fora!', 'Estou a tentar jogar e o fumo vai-me todo para o quarto, pá!']
const RESMUNGAR = ['Pronto, pronto... já vou.', 'Tá bem, tá bem... Isto não fica assim.', 'Tsss... Ninguém me respeita nesta casa.']

const q = new URLSearchParams(location.search)
const INICIO = q.get('soneca')
/** chance de ir reclamar de cada vez que o Personaije se senta a fumar */
const P_RECLAMAR = INICIO === 'sala' ? 1 : 0.5

/** quem joga é o Soneca: onde começa (sentado ao PC, a câmara atrás dele a ver o monitor; com ?x=.. começa de pé lá) */
const EU = SOU_SONECA
const EU_LIVRE = EU && q.has('x')
export const INICIO_SONECA: [number, number, number, number, number] = [PC.x, PC.z, PC.yaw + Math.PI, -0.22, 0]
/** a passo como jogador (o Jogador manda nos pés; isto é só para as pernas e para virar o corpo) */
const PASSADA_EU: Passada = { vmax: 1.45, acel: 8, vira: 7, andarVel: SONECA.andarVel }
/** o Soneca a andar sozinho não espera por si próprio */
const LONGE = new THREE.Vector3(1e4, 0, 1e4)
const FALAS_SENTAR_PC = ['Bora lá farmar.', 'Só mais uma dungeon.', 'Hoje subo de nível, juro.']
const FALAS_SENTAR_GARAGEM = ['Hora da ganza.', 'Isto aqui relaxa.', 'Não digam nada à mãe.']
const P_ = (v: THREE.Vector2): Ponto => ({ x: v.x, z: v.y })

/** caixa de colisão dele para o jogador */
export const COLISAO_SONECA: number[] = [0, 0, 0, 0, 100, 101]

export function Soneca() {
  if (INICIO === '0') return null
  return (
    <Suspense fallback={null}>
      <NPC />
    </Suspense>
  )
}

/**
 * o ecrã do PC com o MMO a correr (um jogo de fantasia qualquer): terceira pessoa, o boneco dele à frente de um
 * bicho com a barra de vida, números de dano a subir, barras de vida e mana, minimapa, chat e a barra de skills
 */
function ecraJogo() {
  const W = 512
  const H = 294
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const chat = ['[Guild] Kael: alguém para a dungeon?', '[Trade] Vendo Lapis +5', '[Party] Soneca: buffs!', '[Guild] Nyx: gg', '[Shout] procura-se healer']
  const desenhar = (t: number, aJogar: boolean) => {
    // céu, montanhas e chão
    const ceu = x.createLinearGradient(0, 0, 0, H * 0.55)
    ceu.addColorStop(0, '#5d7fb8')
    ceu.addColorStop(1, '#c9b48a')
    x.fillStyle = ceu
    x.fillRect(0, 0, W, H)
    x.fillStyle = '#6a6f88'
    x.beginPath()
    x.moveTo(0, 150)
    for (let i = 0; i <= 8; i++) x.lineTo(i * 64, 110 + ((i * 37) % 45))
    x.lineTo(W, 160)
    x.lineTo(0, 160)
    x.fill()
    const chao = x.createLinearGradient(0, 150, 0, H)
    chao.addColorStop(0, '#5d7a3a')
    chao.addColorStop(1, '#3c5424')
    x.fillStyle = chao
    x.fillRect(0, 150, W, H - 150)
    // caminho de terra
    x.fillStyle = '#8a7350'
    x.beginPath()
    x.moveTo(230, 150)
    x.lineTo(280, 150)
    x.lineTo(380, H)
    x.lineTo(130, H)
    x.fill()
    // árvores ao fundo
    for (const [ax, ay, r] of [
      [60, 160, 22],
      [110, 150, 16],
      [420, 158, 24],
      [470, 150, 15],
    ]) {
      x.fillStyle = '#4a3624'
      x.fillRect(ax - 3, ay, 6, 22)
      x.fillStyle = '#2f5a2a'
      x.beginPath()
      x.arc(ax, ay - r * 0.4, r, 0, 7)
      x.fill()
    }
    // o bicho: um javali-demónio roxo que salta quando leva
    const leva = aJogar ? Math.max(0, Math.sin(t * 6)) : 0
    const bx = 300
    const by = 178 - leva * 4
    x.fillStyle = '#5b3a6e'
    x.beginPath()
    x.ellipse(bx, by, 34, 20, 0, 0, 7)
    x.fill()
    x.fillStyle = '#e8e0d0'
    x.beginPath()
    x.moveTo(bx - 30, by + 2)
    x.lineTo(bx - 44, by - 8)
    x.lineTo(bx - 30, by - 4)
    x.fill()
    x.fillStyle = '#ff3a3a'
    x.fillRect(bx - 22, by - 8, 4, 4)
    x.fillStyle = '#3a2448'
    for (const px of [-20, -6, 10, 22]) x.fillRect(bx + px, by + 14, 6, 12)
    // barra de vida do bicho, por cima
    const vida = aJogar ? 1 - ((t * 0.07) % 1) : 0.8
    x.fillStyle = '#000a'
    x.fillRect(bx - 36, by - 42, 72, 7)
    x.fillStyle = '#d83a3a'
    x.fillRect(bx - 35, by - 41, 70 * vida, 5)
    x.fillStyle = '#ffe9a0'
    x.font = 'bold 10px sans-serif'
    x.textAlign = 'center'
    x.fillText('Javali Sombrio Nv. 47', bx, by - 46)
    // o boneco dele de costas, com a espada a dar
    const gx = 220
    const gy = 236
    const golpe = aJogar ? Math.sin(t * 6) : 0
    x.fillStyle = '#2b2b3a'
    x.fillRect(gx - 14, gy - 40, 28, 42) // capa
    x.fillStyle = '#8a8fa0'
    x.fillRect(gx - 12, gy - 52, 24, 16) // ombreiras
    x.fillStyle = '#d9b48a'
    x.beginPath()
    x.arc(gx, gy - 58, 9, 0, 7)
    x.fill()
    x.fillStyle = '#3a2a1a'
    x.beginPath()
    x.arc(gx, gy - 60, 9, Math.PI, 0)
    x.fill()
    x.save()
    x.translate(gx + 14, gy - 40)
    x.rotate(-0.9 + golpe * 0.8)
    x.fillStyle = '#c8d4e8'
    x.fillRect(-2, -46, 4, 46)
    x.fillStyle = '#c9a227'
    x.fillRect(-7, -2, 14, 4)
    x.restore()
    x.fillStyle = '#7cf'
    x.font = 'bold 9px sans-serif'
    x.fillText('Soneca', gx, gy - 74)
    // números de dano a subir
    if (aJogar) {
      for (let i = 0; i < 3; i++) {
        const f = (t * 0.9 + i / 3) % 1
        x.globalAlpha = 1 - f
        x.fillStyle = i === 1 ? '#ffd23a' : '#fff'
        x.font = `bold ${i === 1 ? 16 : 12}px sans-serif`
        x.fillText(String([1287, 4410, 980][i] + Math.floor(t) * 7), bx + (i - 1) * 26, by - 52 - f * 40)
      }
      x.globalAlpha = 1
    }
    // vida e mana (canto de cima à esquerda) e minimapa (à direita)
    x.textAlign = 'left'
    x.fillStyle = '#000a'
    x.fillRect(8, 8, 150, 34)
    x.fillStyle = '#c33'
    x.fillRect(12, 12, 142 * (0.7 + 0.1 * Math.sin(t * 0.3)), 10)
    x.fillStyle = '#36c'
    x.fillRect(12, 26, 142 * (0.45 + 0.2 * Math.sin(t * 0.5 + 1)), 10)
    x.fillStyle = '#000b'
    x.beginPath()
    x.arc(W - 44, 44, 34, 0, 7)
    x.fill()
    x.strokeStyle = '#c9a227'
    x.lineWidth = 3
    x.stroke()
    x.fillStyle = '#4d7a3a'
    x.beginPath()
    x.arc(W - 44, 44, 30, 0, 7)
    x.fill()
    x.fillStyle = '#ff3'
    x.fillRect(W - 46, 42, 4, 4)
    x.fillStyle = '#f33'
    x.fillRect(W - 36, 34, 3, 3)
    // chat
    x.fillStyle = '#0008'
    x.fillRect(8, H - 92, 200, 62)
    x.font = '9px sans-serif'
    const k = Math.floor(t / 2.5)
    for (let i = 0; i < 5; i++) {
      x.fillStyle = ['#8f8', '#fc6', '#6cf', '#8f8', '#f9c'][(i + k) % 5]
      x.fillText(chat[(i + k) % chat.length], 12, H - 80 + i * 11)
    }
    // barra de skills, com uma a recarregar
    const sx = W / 2 - 130
    for (let i = 0; i < 10; i++) {
      x.fillStyle = '#111'
      x.fillRect(sx + i * 26, H - 26, 24, 22)
      x.fillStyle = ['#a33', '#36a', '#3a6', '#a83', '#83a', '#3aa', '#aa3', '#a55', '#55a', '#5a5'][i]
      x.fillRect(sx + i * 26 + 2, H - 24, 20, 18)
      const cd = aJogar ? (t * 0.8 + i * 0.37) % 1 : 1
      if (cd < 0.6) {
        x.fillStyle = '#000a'
        x.fillRect(sx + i * 26 + 2, H - 24, 20, 18 * (1 - cd / 0.6))
      }
    }
    tex.needsUpdate = true
  }
  desenhar(0, false)
  return { tex, desenhar }
}

function NPC() {
  const meta = useMeta()
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const p = useRef<PersonagemHandle>(null)
  const naGaragem = INICIO === 'garagem'
  const inicio = naGaragem ? GARAGEM : PC
  const alvoPC = useRef<THREE.Mesh>(null)
  const alvoGaragem = useRef<THREE.Mesh>(null)
  const maos = useMemo(
    () => ({
      Left: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
      Right: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
    }),
    [],
  )
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: PASSADA.vmax / SONECA.andarVel, cigarro: 0, olhar: new THREE.Vector2(), sentar: EU_LIVRE ? 0 : 1, assento: inicio.assento, maos, telemovel: 0 })
  const S = useRef({
    /** livre: quem joga anda com ele (só como jogador) */
    modo: (EU_LIVRE ? 'livre' : 'sentado') as 'sentado' | 'andar' | 'sala' | 'livre',
    lugar: inicio,
    /** para onde vai quando se levantar (null: fica; livre: quem joga pega nele) */
    levantar: null as null | 'sala' | 'garagem' | 'pc' | 'livre',
    /** onde acaba a rota em que vai */
    destino: 'pc' as 'sala' | 'garagem' | 'pc',
    t: 0,
    /** quanto fica sentado ao PC até ir à garagem */
    espera: INICIO === 'ir' ? 0.5 : 30 + Math.random() * 20,
    conversa: 0,
    falas: 0,
    fumadas: 0,
    proxima: Infinity,
    /** o último cigarro do Personaije em que já decidiu se ia reclamar */
    visto: 0,
    /** fala da discussão já dita, por fase */
    fase: 0,
    fodido: false,
  })
  const A = useRef<Andante>({ rota: QUARTO, i: 1, pos: EU_LIVRE ? JOGADOR.corpo.clone() : new THREE.Vector2(inicio.x, inicio.z), yaw: EU_LIVRE ? Number(q.get('yaw') ?? 0) + Math.PI : inicio.yaw, v: 0, porta: 0, tapado: 0 })
  // como jogador, começa sentado ao PC: os pés são do Soneca até se levantar
  if (EU && !EU_LIVRE && !JOGADOR.auto && S.current.t === 0) {
    JOGADOR.auto = true
    JOGADOR.corpo.set(inicio.x, inicio.z)
  }
  const ocupante = useMemo(() => ({ x: A.current.pos.x, z: A.current.pos.y }), [])
  useEffect(() => {
    OCUPANTES.add(ocupante)
    return () => {
      OCUPANTES.delete(ocupante)
      COLISAO_SONECA[4] = 100
      VIDA.soneca.anda = false
      VIDA.discussao = 'nada'
      if (EU) JOGADOR.auto = false
    }
  }, [ocupante])

  useInterativo(alvoMira, () => ({
    nome: `Falar com o ${NOME}`,
    fazer: () => {
      const s = S.current
      if (s.conversa > 0 || s.modo === 'sala') return
      s.conversa = 4
      const lista = s.modo === 'andar' ? (s.fodido ? ['Agora não!'] : FALAS_ANDAR.slice(0, 1)) : s.lugar === PC ? FALAS_PC : FALAS_GARAGEM
      dizer(NOME, lista[s.falas++ % lista.length])
    },
  }))

  /** quem joga vai sentar-se num lugar: anda até lá sozinho (direito, está perto) */
  const irPara = (destino: 'pc' | 'garagem') => {
    const s = S.current
    if (s.modo !== 'livre') return
    const L = destino === 'pc' ? PC : GARAGEM
    s.modo = 'andar'
    s.destino = destino
    s.t = 0
    partir(A.current, [P_(A.current.pos), P(L.x, L.z)])
  }
  useInterativo(alvoPC, () => ({ nome: S.current.modo === 'livre' ? 'Jogar no PC' : '', fazer: () => irPara('pc') }))
  useInterativo(alvoGaragem, () => ({ nome: S.current.modo === 'livre' ? 'Fumar uma ganza' : '', fazer: () => irPara('garagem') }))

  const sombra = useMemo(() => texturaSombra(), [])
  const ecra = useMemo(() => ecraJogo(), [])
  const relogio = useRef(0)

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    const a = A.current
    const e = estado.current
    s.t += dt
    e.falar = aFalar(NOME) ? 1 : 0
    s.conversa = Math.max(0, s.conversa - dt)
    // quem o Soneca vê e por quem espera nas portas (como jogador ninguém: é ele)
    const cam = EU ? LONGE : JOGADOR.pos
    const vp = VIDA.personaije

    let vAlvo = 0
    let yawAlvo = a.yaw
    let cigarro = 0
    let telemovel = 0
    let sentar = 0
    let passada = s.fodido ? PASSADA_FODIDO : PASSADA
    let baixar = 0
    let inclinar = 0
    let wPC = 0
    if (s.modo === 'sentado') {
      const L = s.lugar
      yawAlvo = L.yaw
      e.assento = L.assento
      if (L === PC) {
        // a jogar: tronco para a frente, mãos no teclado e no rato (largam-nos ao levantar)
        wPC = THREE.MathUtils.smoothstep(e.sentar!, 0.6, 1)
        inclinar = 0.22 * wPC
        baixar = 0.18 * wPC
      }
      // como jogador: levanta-se quando se quer andar
      if (EU && !s.levantar && JOGADOR.querAndar && e.sentar! > 0.9) s.levantar = 'livre'
      if (s.levantar) {
        // larga tudo, levanta-se e parte
        if (e.cigarro < 0.02 && e.telemovel! < 0.02) sentar = 0
        else sentar = 1
        if (e.sentar! < 0.02 && s.levantar === 'livre') {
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
        sentar = e.sentar! > 0 || Math.abs(angulo(L.yaw - a.yaw)) < 0.12 ? 1 : 0
        if (L === PC && !EU) {
          // o Personaije sentou-se a fumar na sala: às vezes vai lá reclamar
          if (vp.sentado && vp.fumadas <= 1 && vp.cigarros !== s.visto && e.sentar! > 0.98) {
            s.visto = vp.cigarros
            if (Math.random() < P_RECLAMAR && VIDA.discussao === 'nada') s.levantar = 'sala'
          }
          if (s.t > s.espera && s.conversa <= 0 && vp.modo !== 'ir' && vp.modo !== 'voltar' && VIDA.discussao === 'nada') s.levantar = 'garagem'
        } else if (L === GARAGEM) {
          // na garagem: ganza na mão direita e o telemóvel na esquerda, de cabeça baixa a jogar; umas passas
          const pronto = e.sentar! > 0.9
          if (pronto && s.proxima === Infinity) s.proxima = s.t + 2
          const acabou = s.fumadas >= FUMADAS && s.t > s.proxima
          cigarro = pronto && !acabou ? 1 : 0
          // como jogador fica no Clash depois de acabar a ganza (até se levantar)
          telemovel = pronto && (!acabou || EU) ? 1 : 0
          baixar = 0.5 * e.telemovel!
          inclinar = -0.2 * e.sentar!
          if (s.fumadas < FUMADAS && s.t > s.proxima && s.conversa <= 0) {
            p.current?.gesto('fumar')
            s.fumadas++
            s.proxima = s.t + (s.fumadas < FUMADAS ? 8 + Math.random() * 4 : 5.5)
          }
          if (!EU && acabou && e.cigarro < 0.02 && vp.modo !== 'ir' && vp.modo !== 'voltar') s.levantar = 'pc'
        }
      }
    } else if (s.modo === 'andar') {
      const r = seguirRota(a, dt, passada, cam, () => dizer(NOME, 'Com licença, chefe.'))
      vAlvo = r.vAlvo
      yawAlvo = r.yawAlvo
      if (s.fodido) baixar = 0.15
      if (r.chegou) {
        s.t = 0
        s.levantar = null
        if (s.destino === 'sala') {
          s.modo = 'sala'
          s.fase = 0
        } else {
          s.modo = 'sentado'
          s.lugar = s.destino === 'garagem' ? GARAGEM : PC
          if (EU && !s.fodido) dizer(NOME, (s.lugar === PC ? FALAS_SENTAR_PC : FALAS_SENTAR_GARAGEM)[s.falas++ % 3], 2.6)
          s.fumadas = 0
          s.proxima = Infinity
          s.espera = 60 + Math.random() * 40
          s.fodido = false
        }
      }
    } else if (s.modo === 'sala') {
      // na sala, à frente do Personaije: reclama, leva com a resposta e volta para o quarto
      yawAlvo = Math.atan2(OLHOS_SALA.x - a.pos.x, OLHOS_SALA.z - a.pos.y)
      baixar = 0.12
      if (s.fase === 0 && s.t > 0.5) {
        s.fase = 1
        VIDA.discussao = 'reclamar'
        p.current?.gesto('reclamar')
        dizer(NOME, RECLAMAR[Math.floor(Math.random() * RECLAMAR.length)], 4.3)
      } else if (s.fase === 1 && s.t > 4.9) {
        s.fase = 2
        VIDA.discussao = 'resposta'
      } else if (s.fase === 2 && s.t > 8.7) {
        s.fase = 3
        dizer(NOME, RESMUNGAR[Math.floor(Math.random() * RESMUNGAR.length)], 3.2)
        s.fodido = true
        passada = PASSADA_FODIDO
        VIDA.discussao = 'nada'
        s.modo = 'andar'
        s.destino = 'pc'
        s.t = 0
        // como jogador reclamou de onde estava: primeiro ao sítio de onde o NPC reclama, depois o caminho do quarto
        partir(a, EU ? [P_(a.pos), ...DA_SALA] : DA_SALA)
      }
      // levou com a resposta: cabeça mais baixa
      if (s.fase >= 2) baixar = 0.3 * THREE.MathUtils.smoothstep(s.t, 5.5, 7)
    }
    if (s.modo === 'livre') {
      // quem joga anda com ele: os pés são os do Jogador; o corpo vira para onde anda (parado, fica) e as pernas
      // acompanham a velocidade; a cabeça vira para onde a câmara olha
      a.pos.copy(JOGADOR.corpo)
      const vel = JOGADOR.vel.length()
      if (vel > 0.15) yawAlvo = Math.atan2(JOGADOR.vel.x, JOGADOR.vel.y)
      else if (JOGADOR.primeira) yawAlvo = JOGADOR.yaw + Math.PI
      passada = PASSADA_EU
      if (VIDA.queixa && vp.sentado && VIDA.discussao === 'nada') {
        // vai reclamar do fumo (dali mesmo, virado para o Personaije)
        s.modo = 'sala'
        s.fase = 0
        s.t = 0
        VIDA.discussao = 'caminho'
      }
      VIDA.queixa = false
    }
    if (s.conversa > 0) {
      vAlvo = 0
      if (s.modo === 'andar') yawAlvo = Math.atan2(cam.x - a.pos.x, cam.z - a.pos.y)
    }

    if (s.modo === 'livre') {
      const vel = JOGADOR.vel.length()
      a.yaw = roda(a.yaw, yawAlvo, PASSADA_EU.vira * dt)
      a.v = vel
      e.andar += (Math.min(1, vel / 0.6) - e.andar) * Math.min(1, dt * 10)
      e.ritmo = Math.max(vel, 0.6) / SONECA.andarVel
    } else mover(a, e, vAlvo, yawAlvo, dt, passada, s.modo === 'andar')
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(cigarro - e.cigarro) * dt * 1.4, 0, 1)
    e.telemovel = THREE.MathUtils.clamp(e.telemovel! + Math.sign(telemovel - e.telemovel!) * dt * 1.6, 0, 1)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(sentar - e.sentar!) * dt * 0.9, 0, 1)
    e.inclinar = inclinar
    e.baixar = baixar
    const olhos = 1.62 - 0.42 * e.sentar!
    if (s.modo === 'livre') {
      // a cabeça vai para onde quem joga olha (até onde o pescoço deixa)
      const off = angulo(JOGADOR.yaw + Math.PI - a.yaw)
      e.olhar!.set(Math.abs(off) < 1.7 ? THREE.MathUtils.clamp(off / 0.32, -1, 1) : 0, THREE.MathUtils.clamp(JOGADOR.pitch / 0.14 / 3, -1, 1))
    } else if (s.conversa > 0) olharPara(e, a, olhos, cam.x, cam.y, cam.z)
    else if (wPC > 0.5) olharPara(e, a, olhos, 7.53, 0.99, 3.6)
    else if (s.modo === 'sala') olharPara(e, a, olhos, OLHOS_SALA.x, OLHOS_SALA.y, OLHOS_SALA.z)
    else e.olhar!.set(0, 0)

    // mãos: ao PC, no teclado (WASD) e no rato, a mexer; na garagem, o telemóvel à frente do peito
    const tt = s.t
    const L = maos.Left
    const R = maos.Right
    if (wPC > 0.001) {
      L.peito = R.peito = false
      L.p.set(7.81 + 0.006 * Math.sin(tt * 1.3), 0.815, 3.68 + 0.01 * Math.sin(tt * 0.7))
      L.dedos.set(-1, -0.25, 0.05)
      L.palma.set(-0.2, -1, 0)
      L.polo!.set(0.6, -1, 0.6)
      L.teclar = 0.35
      R.p.set(7.8 + 0.012 * Math.sin(tt * 0.9 + 1), 0.805, 3.12 + 0.018 * Math.sin(tt * 1.7))
      R.dedos.set(-1, -0.2, -0.05)
      R.palma.set(-0.2, -1, 0)
      R.polo!.set(0.6, -1, -0.6)
      R.teclar = 0.25
      L.w = R.w = wPC
    } else if (e.telemovel! > 0.001) {
      L.peito = true
      L.p.set(0.06, 1.06, 0.36)
      L.dedos.set(-0.35, 0.45, 1)
      L.palma.set(0.1, 1, -0.45)
      L.polo!.set(0.6, -1, -0.3)
      L.teclar = 0
      L.w = THREE.MathUtils.smoothstep(e.telemovel!, 0, 0.6)
      R.w = 0
    } else L.w = R.w = 0

    // o ecrã do PC: o jogo anda quando ele está a jogar (fora disso fica parado)
    relogio.current += dt
    if (relogio.current > 0.2) {
      relogio.current = 0
      ecra.desenhar(performance.now() / 1000, wPC > 0.5)
    }

    VIDA.soneca.anda = EU ? s.modo === 'andar' || s.modo === 'sala' : s.modo !== 'sentado' || s.levantar !== null
    VIDA.soneca.x = a.pos.x
    VIDA.soneca.z = a.pos.y
    VIDA.soneca.modo = s.modo === 'andar' ? `andar ${a.i}/${a.rota.length}` : s.modo === 'sentado' ? (s.lugar === PC ? 'pc' : 'garagem') : s.modo === 'livre' ? 'livre' : `sala ${s.fase}`

    if (grupo.current) {
      grupo.current.position.set(a.pos.x, 0, a.pos.y)
      grupo.current.rotation.y = a.yaw
    }
    ocupante.x = a.pos.x
    ocupante.z = a.pos.y
    // sentado, o corpo fica entre os pés e o assento
    const rec = (e.assento?.recuo ?? 0) * 0.5 * e.sentar!
    if (EU) {
      // os pés e a cabeça para o Jogador (câmara) e para os outros (que olham para ele e esperam por ele)
      JOGADOR.auto = s.modo !== 'livre'
      if (JOGADOR.auto) JOGADOR.corpo.copy(a.pos)
      JOGADOR.olhos = olhos
      JOGADOR.yawCorpo = a.yaw
      JOGADOR.desvio.set(-Math.sin(a.yaw) * rec * 2, -Math.cos(a.yaw) * rec * 2)
      if (grupo.current) grupo.current.visible = !JOGADOR.primeira && !JOGADOR.colado
    } else caixaNPC(COLISAO_SONECA, a.pos.x - Math.sin(a.yaw) * rec, a.pos.y - Math.cos(a.yaw) * rec, RAIO, cam)
  })

  const oculos = useMemo(
    () => (
      <group matrix={CABECA} matrixAutoUpdate={false}>
        <group position-y={-0.007}>
          <Oculos o={meta.oculos} />
        </group>
      </group>
    ),
    [meta],
  )

  return (
    <>
      <group ref={grupo}>
        <Personagem ref={p} estado={estado} modelo={SONECA} fumoNoMundo sombra={false} poupar naCabeca={oculos} />
        {!EU && (
          <mesh ref={alvoMira} visible={false} position={[0, 0.95, 0]}>
            <boxGeometry args={[0.6, 1.9, 0.45]} />
          </mesh>
        )}
        <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshBasicMaterial map={sombra} transparent depthWrite={false} />
        </mesh>
      </group>
      {EU && (
        <>
          {/* para a mira: a secretária com o PC e o sofá da garagem */}
          <mesh ref={alvoPC} visible={false} position={[7.72, 0.8, 3.38]}>
            <boxGeometry args={[0.55, 0.9, 0.9]} />
          </mesh>
          <mesh ref={alvoGaragem} visible={false} position={[15.25, 0.55, 5.35]}>
            <boxGeometry args={[0.7, 0.7, 1.1]} />
          </mesh>
        </>
      )}
      {/* o jogo no monitor do quarto (por cima do ambiente de trabalho) */}
      <mesh position={[7.5325, 0.99, 3.6]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.47, 0.27]} />
        <meshStandardMaterial map={ecra.tex} emissive="#ffffff" emissiveMap={ecra.tex} emissiveIntensity={0.9} roughness={0.2} />
      </mesh>
    </>
  )
}
