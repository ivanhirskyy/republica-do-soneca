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
// Também vê a bola no cadeirão da sala ("Ver televisão") e atira-se para a cama ("Dormir uma soneca"), onde fala a
// dormir e a moca passa. As passas na ganza deixam-no pedrado (JOGADOR.moca: o Jogador balança a câmara e puxa as
// cores) e com a moca diz coisas. As teclas 1 a 4 são gestos: acenar, dançar, músculo e apontar.
// ?soneca=garagem começa no sofá da garagem, ?soneca=ir sai logo para a garagem, ?soneca=sala vai reclamar sempre
// que o Personaije se senta (junta-se bem com ?personaije=sala) e ?soneca=0 tira-o de casa.
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Oculos, useMeta } from '../three/LiderV2'
import { Personagem, type AlvoMao, type EstadoPersonagem, type Gesto, type Modelo, type PersonagemHandle } from '../three/Personagem'
import { useAcoes } from './acoes'
import { aFalar, dizer, precarregar, tocar } from './fala'
import { useInterativo } from './interacao'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { mostrarCorpo } from './corpoSoneca'
import { angulo, caixaNPC, mover, olharPara, partir, roda, seguirRota, texturaSombra, VIDA, type Andante, type Passada, type Ponto } from './npc'
import { soprar } from './Hotbox'
import { puxar, tossir } from './sons'
import { precarregarTosse, tossirAmostra } from './somTosse'
import { dormirAteDeManha } from './tempo'
import { acenderAmostra, precarregarGanza, puxarAmostra } from './somGanza'
import { desafiar, LUTA, poseLuta, quedaKO } from './luta'
import { PEDIDO, type Pedido } from './pedido'
import { abrirEnrolar } from './Enrolar'
import { BAFOS, enrolada, faltaParaEnrolar, INV, tirarGanza, type Qualidade } from './inventario'
import { OCUPANTES } from './portas'
import { OLHOS_SALA } from './sofaSala'
import { CONFRONTO, FRENTE_SOFA } from './confronto'
import { emitir } from './eventos'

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

/** no cadeirão da sala, virado na diagonal para a TV: os pés à frente do assento */
const TV: Lugar = { x: 3.15, z: 6.03, yaw: Math.PI / 4, assento: { altura: 0.62, recuo: 0.36 } }
/** o cadeirão da sala (Mobilia: origem no meio das costas, virado para -z local) e um ponto nele, no mundo */
const CADEIRAO = { x: 2.33, z: 5.33, rot: (-3 * Math.PI) / 4 }
const noCadeirao = (lx: number, ly: number, lz: number, out: THREE.Vector3) => {
  const c = Math.cos(CADEIRAO.rot)
  const s = Math.sin(CADEIRAO.rot)
  return out.set(CADEIRAO.x + lx * c + lz * s, ly, CADEIRAO.z - lx * s + lz * c)
}
/** ao lado da cama, virado para ela: daqui atira-se para cima dela */
const CAMA: Lugar = { x: 8.7, z: 3.15, yaw: Math.PI, assento: { altura: 0.5, recuo: 0 } }
/** deitado de costas: os pés (a origem do modelo) aos pés da cama, por cima do colchão; a cabeça (+y do modelo) para a
 *  cabeceira (-x) e a cara (+z) para o teto */
const DEITADO_POS = new THREE.Vector3(9.08, 0.66, 2.2)
const DEITADO = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)))
/** o meio do ecrã da TV da sala */
const TV_ECRA = new THREE.Vector3(6.162, 1.11, 7.11)
const LUGARES = { pc: PC, garagem: GARAGEM, tv: TV, cama: CAMA }
type Destino = keyof typeof LUGARES
const EIXO_Y = new THREE.Vector3(0, 1, 0)
const QY = new THREE.Quaternion()
const CAB = new THREE.Vector3()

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
/** bafos na ganza do Soneca sozinho (quem joga dá-os com a tecla, tantos quantos a ganza do stash der: ver BAFOS) */
const FUMADAS = 5
/** a ganza: guardada, a acender, a fumar, a atirar a beata, acabada; ou a enrolar uma (quem joga, no mini-jogo) */
type Ganza = 'nada' | 'acender' | 'fumar' | 'atirar' | 'fim' | 'enrolar'
const FALAS_ENROLADA: Record<Qualidade, string> = { perfeita: 'Olha-me esta obra de arte.', boa: 'Tá jeitosa.', torta: 'Tá torta, mas fuma-se.' }
/** o bafo: o gesto pára com a ganza na boca enquanto se segura (Personagem PAUSA) e quanto da ganza se gasta por
 * segundo a puxar (uma ganza tem BAFOS unidades: um clique gasta ~0.6, um bafo comprido até ~2.7) */
const PAUSA_BAFO = 1.6
const GASTO_S = 0.6
/** quanto tempo se aguenta a segurar (s) antes de tossir (pedrado aguenta menos) */
const LIMITE_BAFO = 3.4
const FALAS_TOSSE = ['Fogo... esta bateu.', 'Cof... tou bem, tou bem.', 'Puxei demais, caralho.', 'Ai os pulmões...']
/** a ganza a meio de enrolar, entre as mãos */
const MEIO = new THREE.Vector3()
/** beatas no chão da garagem (as mais antigas desaparecem) */
const MAX_BEATAS = 12
const ss = THREE.MathUtils.smoothstep
const DEITADA = new THREE.Euler()
const PONTA = new THREE.Vector3()
const QP = new THREE.Quaternion()
const EIXO_CIG = new THREE.Vector3()
/** 0 → 1 entre a e b, 1 até c, 1 → 0 até d */
const janela = (x: number, a: number, b: number, c: number, d: number) => ss(x, a, b) * (1 - ss(x, c, d))

const FALAS_PC = ['Agora não, chefe, estou numa raid.', 'Só mais esta dungeon e já falo contigo.', 'Shhh. Estou a farmar.', 'Se eu morrer agora perco o drop todo.']
const FALAS_GARAGEM = ['Shhh, estou a subir de arena.', 'Só mais um jogo de Clash e vou.', 'Isto aqui relaxa, chefe.', 'Não digas nada à mãe.']
const FALAS_ANDAR = ['Já volto.', 'Com licença, chefe.']
const RECLAMAR = ['Outra vez a fumar na sala?! A casa fica toda a cheirar a tabaco!', 'Ó Personaije, isto aqui não é a tasca! Vai fumar lá para fora!', 'Estou a tentar jogar e o fumo vai-me todo para o quarto, pá!']
/** a reclamação com a voz verdadeira do Soneca (recortada de um vídeo dele); a primeira vez é sempre esta */
const RECLAMAR_VOZ = { texto: 'Fds, abre a porta, caralho!', som: import.meta.env.BASE_URL + 'sons/soneca-abre-a-porta.mp3' }
precarregar(RECLAMAR_VOZ.som)
precarregarTosse()
precarregarGanza()
let reclamacoes = 0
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
const FALAS_SENTAR_TV = ['Bora lá ver a bola.', 'Vamos, Sonecas!', 'Árbitro, estás cego?!']
const FALAS_DEITAR = ['Só cinco minutos...', 'Uma soneca rápida.', 'Acordem-me para o jantar.']
const FALAS_SENTAR = new Map<Lugar, string[]>([
  [PC, FALAS_SENTAR_PC],
  [GARAGEM, FALAS_SENTAR_GARAGEM],
  [TV, FALAS_SENTAR_TV],
  [CAMA, FALAS_DEITAR],
])
const FALAS_SONO = ['Zzz... só mais um nível... zzz', 'Mãe... não é ganza, é incenso... zzz', 'Zzz... o drop é meu... zzz', 'Zzz... kebab... com tudo... zzz']
const FALAS_MOCA = ['Mano... as paredes estão a respirar.', 'Tenho uma larica do caraças.', 'Já reparaste que o chão é tipo... chão?', 'Será que o Simão sabe que é um cão?', 'Isto hoje bateu forte.', 'Quem é que mudou as cores da casa?']
const FALAS_TV = ['Golo! GOLO!', 'Passa a bola, pá!', 'Até eu marcava aquela.', 'Isso é penálti!']
/** gestos nas teclas 1 a 4, com o que diz */
const GESTOS: Record<string, [Gesto, string | null, string]> = {
  Digit1: ['acenar', 'Então, tudo bem?', 'Acenar'],
  Digit2: ['dancar', null, 'Dançar'],
  Digit3: ['musculo', 'Isto é tudo natural.', 'Mostrar o músculo'],
  Digit4: ['apontar', 'Olha ali!', 'Apontar'],
}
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

/** a bola na TV da sala: o relvado visto da bancada, os jogadores a correr atrás da bola e o marcador */
function ecraBola() {
  const W = 480
  const H = 276
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const desenhar = (t: number) => {
    // relvado às riscas, em perspetiva (mais estreito ao fundo)
    for (let i = 0; i < 10; i++) {
      x.fillStyle = i % 2 ? '#2f8a3a' : '#38994a'
      const y0 = 40 + (i * (H - 40)) / 10
      x.fillRect(0, y0, W, (H - 40) / 10 + 1)
    }
    x.fillStyle = '#1a2230'
    x.fillRect(0, 0, W, 40)
    // bancada com público aos pontinhos
    for (let i = 0; i < 160; i++) {
      x.fillStyle = ['#c33', '#fc3', '#eee', '#36c'][i % 4]
      x.fillRect((i * 37) % W, 6 + ((i * 13) % 30), 3, 3)
    }
    x.strokeStyle = '#ffffffcc'
    x.lineWidth = 2
    x.beginPath()
    x.moveTo(W / 2, 40)
    x.lineTo(W / 2, H)
    x.stroke()
    x.beginPath()
    x.ellipse(W / 2, 160, 60, 30, 0, 0, 7)
    x.stroke()
    x.strokeRect(-2, 110, 60, 100)
    x.strokeRect(W - 58, 110, 60, 100)
    // a bola anda de um lado para o outro e os jogadores vão atrás
    const bx = W / 2 + Math.sin(t * 0.7) * 170 + Math.sin(t * 2.3) * 20
    const by = 160 + Math.sin(t * 1.1) * 60
    for (let i = 0; i < 12; i++) {
      const equipa = i % 2
      const px = bx + Math.sin(t * 0.9 + i * 1.7) * (40 + i * 9) + (equipa ? 30 : -30)
      const py = by + Math.cos(t * 0.8 + i * 2.1) * (20 + i * 4)
      x.fillStyle = equipa ? '#f4f4f4' : '#d42a2a'
      x.fillRect(px - 3, py - 10, 7, 10)
      x.fillStyle = '#222'
      x.fillRect(px - 3, py, 2, 5)
      x.fillRect(px + 2, py, 2, 5)
    }
    x.fillStyle = '#fff'
    x.beginPath()
    x.arc(bx, by, 4, 0, 7)
    x.fill()
    // marcador
    const min = Math.floor((t * 2) % 90)
    x.fillStyle = '#000c'
    x.fillRect(10, 48, 178, 24)
    x.fillStyle = '#fff'
    x.font = 'bold 14px sans-serif'
    x.textAlign = 'left'
    x.fillText(`SONECAS ${min > 60 ? 2 : 1} - 1 VIZINHOS`, 16, 65)
    x.fillStyle = '#fc3'
    x.fillText(`${min}'`, 196, 65)
    tex.needsUpdate = true
  }
  desenhar(0)
  return { tex, desenhar }
}

/** um Z para o sono (sprite) */
export function texturaZ() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  x.font = 'bold 52px sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineWidth = 6
  x.strokeStyle = '#1b2440'
  x.strokeText('Z', 32, 34)
  x.fillStyle = '#ffe9a0'
  x.fillText('Z', 32, 34)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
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
  const alvoStash = useRef<THREE.Mesh>(null)
  const alvoTV = useRef<THREE.Mesh>(null)
  const alvoCama = useRef<THREE.Mesh>(null)
  const sombraRef = useRef<THREE.Mesh>(null)
  const ecraTV = useRef<THREE.Mesh>(null)
  const zzz = useRef<THREE.Group>(null)
  /** 0 = de pé, 1 = deitado na cama */
  const deitar = useRef(0)
  const maos = useMemo(
    () => ({
      Left: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
      Right: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
    }),
    [],
  )
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: PASSADA.vmax / SONECA.andarVel, cigarro: 0, consumido: 0, acesa: 0, olhar: new THREE.Vector2(), sentar: EU_LIVRE ? 0 : 1, assento: inicio.assento, maos, telemovel: 0 })
  const S = useRef({
    /** livre: quem joga anda com ele (só como jogador) */
    modo: (EU_LIVRE ? 'livre' : 'sentado') as 'sentado' | 'andar' | 'sala' | 'livre',
    lugar: inicio,
    /** para onde vai quando se levantar (null: fica; livre: quem joga pega nele) */
    levantar: null as null | 'sala' | 'garagem' | 'pc' | 'livre',
    /** onde acaba a rota em que vai */
    destino: 'pc' as 'sala' | Destino,
    /** há quanto tempo dorme */
    sono: 0,
    /** contas para as falas da moca e da bola */
    mocaFala: 18,
    bolaFala: 0,
    t: 0,
    /** quanto fica sentado ao PC até ir à garagem */
    espera: INICIO === 'ir' ? 0.5 : 30 + Math.random() * 20,
    conversa: 0,
    falas: 0,
    fumadas: 0,
    proxima: Infinity,
    ganza: 'nada' as Ganza,
    /** quando acendeu (-1: ainda não) e quando começou o último bafo */
    acendeu: -1,
    bafo: -10,
    /** quem joga carregou na tecla do bafo, na de acender, ou escolheu enrolar no stash (vai sentar-se e enrola) */
    querBafo: false,
    /** quem joga tem a tecla do bafo carregada */
    tecla: false,
    /** o bafo de agora: a segurar, o relógio do gesto (parado na pausa), quanto já puxou e segurou, se já contou */
    segura: false,
    eBafo: 10,
    puxou: 0,
    seguro: 0,
    contado: true,
    /** o Soneca sozinho: quanto quer segurar este bafo */
    alvoSegura: 0,
    /** a tossir (s que faltam) */
    tosse: 0,
    querAcender: false,
    querEnrolar: false,
    /** a ganza do stash que está a fumar */
    qual: 'boa' as Qualidade,
    /** como estava antes de pôr-se a enrolar (sem ganza, ou com a beata já atirada) */
    antesEnrolar: 'nada' as Ganza,
    acabou: 0,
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

  // a ganza: a tecla do bafo (quem joga) e as beatas atiradas para o chão
  const pedidoBafo = useMemo<Pedido>(
    () => ({
      tecla: 'E',
      texto: 'Dar um bafo',
      fazer: () => {
        S.current.querBafo = true
        S.current.tecla = true
      },
      largar: () => void (S.current.tecla = false),
      resta: 1,
    }),
    [],
  )
  /** o chiar da ganza enquanto puxa */
  const somPuxar = useRef<{ nivel: (x: number) => void; parar: () => void } | null>(null)
  const pedidoAcender = useMemo<Pedido>(() => ({ tecla: 'E', texto: 'Acender uma ganza', fazer: () => void (S.current.querAcender = true) }), [])
  // (a tecla muda: R ao lado de acender, E quando não há ganzas enroladas)
  // na sala, depois de levar com a resposta: ou se vai para o quarto, ou resolve-se isto lá fora
  const pedidoPorrada = useMemo<Pedido>(() => ({ tecla: 'R', texto: 'Resolver isto lá fora', fazer: () => void desafiar() }), [])
  const pedidoEnrolar = useMemo<Pedido>(() => ({ tecla: 'R', texto: 'Enrolar uma ganza', fazer: () => void (S.current.querEnrolar = true) }), [])
  /** sentado no sofá da garagem: abre o stash e enrola (o mini-jogo); no fim a ganza vai para o inventário */
  const enrolar = () => {
    const s = S.current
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
  const enrolarW = useRef(0)
  const enrolando = useRef<THREE.Group>(null)
  const beatas = useMemo(() => {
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
  }, [])
  const proxBeata = useRef(0)
  /** o momento do gesto de atirar: a ganza sai da mão e voa para o chão, à frente e um pouco para a direita dele */
  const atirarBeata = () => {
    const s = S.current
    if (s.ganza !== 'atirar') return
    s.ganza = 'fim'
    s.acabou = s.t
    estado.current.cigarro = 0
    const b = beatas[proxBeata.current++ % MAX_BEATAS]
    p.current?.cigarroNoMundo(b.g.position, b.g.quaternion)
    const yaw = A.current.yaw
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    b.v.set(fx * 1.5 - fz * 0.35 + (Math.random() - 0.5) * 0.3, 1.0 + Math.random() * 0.3, fz * 1.5 + fx * 0.35 + (Math.random() - 0.5) * 0.3)
    b.rot.set(Math.random() * 14 - 7, Math.random() * 6 - 3, Math.random() * 14 - 7)
    b.voa = true
    b.idade = 0
    b.g.visible = true
    if (EU || Math.hypot(JOGADOR.pos.x - A.current.pos.x, JOGADOR.pos.z - A.current.pos.y) < 5) dizer(NOME, '*atira a beata para o chão*', 2)
  }

  useEffect(() => {
    OCUPANTES.add(ocupante)
    if (import.meta.env.DEV) (window as unknown as { __soneca: unknown }).__soneca = { s: S.current, e: estado.current, ir: (d: Destino) => irPara(d), g: () => grupo.current }
    return () => {
      if (EU) PEDIDO.lista.length = 0
      somPuxar.current?.parar()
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
  const irPara = (destino: Destino) => {
    const s = S.current
    if (s.modo !== 'livre') return
    const L = LUGARES[destino]
    s.modo = 'andar'
    s.destino = destino
    s.t = 0
    partir(A.current, [P_(A.current.pos), P(L.x, L.z)])
  }
  useInterativo(alvoPC, () => ({ nome: S.current.modo === 'livre' ? 'Jogar no PC' : '', fazer: () => irPara('pc') }))
  useInterativo(alvoGaragem, () => ({ nome: S.current.modo === 'livre' ? (INV.ganzas.length ? 'Fumar uma ganza' : 'Sentar no sofá') : '', fazer: () => irPara('garagem') }))
  // o stash na mesinha: vai sentar-se no sofá e enrola lá
  useInterativo(alvoStash, () => ({
    nome: S.current.modo === 'livre' ? 'Enrolar uma ganza' : '',
    fazer: () => {
      if (S.current.modo !== 'livre') return
      irPara('garagem')
      S.current.querEnrolar = true
    },
  }))
  useInterativo(alvoTV, () => ({ nome: S.current.modo === 'livre' ? 'Ver televisão' : '', fazer: () => irPara('tv') }))
  useInterativo(alvoCama, () => ({ nome: S.current.modo === 'livre' ? 'Dormir uma soneca' : '', fazer: () => irPara('cama') }))

  // gestos (só de pé e à vontade): teclas 1 a 4, ou na barra de ações (F)
  const gesto = (g: (typeof GESTOS)[string]) => {
    p.current?.gesto(g[0])
    if (g[1]) dizer(NOME, g[1], 2.2)
  }
  useAcoes(20, () => (EU && S.current.modo === 'livre' && !LUTA.naArena ? Object.values(GESTOS).map((g) => ({ nome: g[2], fazer: () => gesto(g) })) : []))
  useEffect(() => {
    if (!EU) return
    const baixo = (ev: KeyboardEvent) => {
      const g = GESTOS[ev.code]
      if (!g || ev.repeat || S.current.modo !== 'livre' || LUTA.naArena) return
      gesto(g)
    }
    window.addEventListener('keydown', baixo)
    return () => window.removeEventListener('keydown', baixo)
  }, [])

  const sombra = useMemo(() => texturaSombra(), [])
  const ecra = useMemo(() => ecraJogo(), [])
  const bola = useMemo(() => ecraBola(), [])
  const zMats = useMemo(() => {
    const t = texturaZ()
    return [0, 1, 2].map(() => new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  }, [])
  const relogio = useRef(0)

  /** a porrada (quem joga): ao entrar no ringue larga tudo e fica de pé; ao acabar, se levou, acorda na cama */
  const naLuta = useRef(false)
  const porrada = () => {
    const s = S.current
    const e = estado.current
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
        const a = A.current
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

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    const a = A.current
    const e = estado.current
    s.t += dt
    e.falar = aFalar(NOME) ? 1 : 0
    s.conversa = Math.max(0, s.conversa - dt)
    // o confronto na garagem (confronto.ts): os gestos das falas dele
    if (CONFRONTO.gesto) {
      if (VIDA.confronto === 'discutir') p.current?.gesto(CONFRONTO.gesto)
      CONFRONTO.gesto = null
    }
    // quem o Soneca vê e por quem espera nas portas (como jogador ninguém: é ele)
    const cam = EU ? LONGE : JOGADOR.pos
    const vp = VIDA.personaije

    if (EU) PEDIDO.lista.length = 0
    if (EU) porrada()
    e.isqueiro = 0
    /** a mão esquerda com o isqueiro à ponta da ganza (a acender) */
    let maoIsqueiro = 0
    /** a puxar a ganza neste frame (senão cala-se o chiar) */
    let puxando = false
    let vAlvo = 0
    let yawAlvo = a.yaw
    let cigarro = 0
    let telemovel = 0
    let sentar = 0
    let passada = s.fodido ? PASSADA_FODIDO : PASSADA
    let baixar = 0
    let inclinar = 0
    let wPC = 0
    let deitarAlvo = 0
    if (s.modo === 'sentado') {
      const L = s.lugar
      yawAlvo = L.yaw
      e.assento = L.assento
      // a rota acaba perto do lugar: acerta-se os pés no sítio enquanto se senta
      if (!s.levantar) {
        a.pos.x += (L.x - a.pos.x) * Math.min(1, dt * 3)
        a.pos.y += (L.z - a.pos.y) * Math.min(1, dt * 3)
      }
      if (L === PC) {
        // a jogar: tronco para a frente, mãos no teclado e no rato (largam-nos ao levantar)
        wPC = THREE.MathUtils.smoothstep(e.sentar!, 0.6, 1)
        inclinar = 0.22 * wPC
        baixar = 0.18 * wPC
      } else if (L === TV) inclinar = -0.15 * e.sentar!
      // como jogador: levanta-se quando se quer andar
      if (EU && !s.levantar && JOGADOR.querAndar && s.ganza !== 'enrolar' && (L === CAMA ? deitar.current : e.sentar!) > 0.9) s.levantar = 'livre'
      if (s.levantar) {
        // larga tudo, levanta-se e parte
        if (e.cigarro < 0.02 && e.telemovel! < 0.02) sentar = 0
        else sentar = 1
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
          deitarAlvo = deitar.current > 0 || alinhado ? 1 : 0
          if (deitar.current > 0.98) {
            s.sono += dt
            // quem joga adormece de noite: passa a noite (a cortina fecha) e acorda às 7h30
            if (EU && s.sono > 4 && s.sono - dt <= 4 && dormirAteDeManha()) setTimeout(() => dizer(NOME, '*acorda* Já é de manhã? Mais um dia de governo. Glória!', 3.4), 3000)
            if ((s.sono > 6 && s.sono - dt <= 6) || (s.sono > 6 && (s.sono - 6) % 16 < dt)) dizer(NOME, FALAS_SONO[s.falas++ % FALAS_SONO.length], 3.2)
          }
        } else sentar = e.sentar! > 0 || alinhado ? 1 : 0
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
        } else if (L === GARAGEM) {
          // na garagem: sentado, tira a ganza e acende-a; depois os bafos (quem joga carrega na tecla, o Soneca sozinho
          // vai dando), a ganza vai ardendo e no fim atira a beata para o chão. Telemóvel na esquerda, a jogar Clash.
          // Quem joga escolhe: acender uma do stash (E) ou enrolar outra (R; E se não houver nenhuma).
          const pronto = e.sentar! > 0.9
          const n = EU ? BAFOS[s.qual] : FUMADAS
          inclinar = -0.2 * e.sentar!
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
            } else if (s.querEnrolar) enrolar()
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
          cigarro = pronto && !apanhado && (s.ganza === 'acender' || s.ganza === 'fumar' || s.ganza === 'atirar') ? 1 : 0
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
              maoIsqueiro = janela(k, 0.3, 0.75, 1.95, 2.45)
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
              puxando = true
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
          if (s.ganza === 'atirar' && s.t - s.acabou > 1.4) atirarBeata()
          // quem joga fica no Clash depois de acabar a ganza (até se levantar); sozinho, volta ao PC
          telemovel = pronto && !apanhado && s.ganza !== 'acender' && s.ganza !== 'enrolar' && (s.ganza !== 'fim' || EU) ? 1 : 0
          baixar = 0.5 * e.telemovel!
          // a enrolar: debruça-se sobre as mãos, à frente da barriga
          if (s.ganza === 'enrolar') {
            inclinar = 0.3 * enrolarW.current
            baixar = 0.45 * enrolarW.current
          }
          if (s.ganza === 'fim' && !EU && s.t - s.acabou > 2.5 && e.telemovel! < 0.02 && vp.modo !== 'ir' && vp.modo !== 'voltar' && VIDA.confronto === 'nada') s.levantar = 'pc'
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
          estado.current.consumido = 0
          estado.current.acesa = 0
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
      if (LUTA.naArena) {
        // na porrada: sempre virado para o Personaije (menos caído ou a festejar)
        const ac = LUTA.eu.acao
        if (ac !== 'ko' && ac !== 'festejar') yawAlvo = Math.atan2(LUTA.ele.pos.x - a.pos.x, LUTA.ele.pos.y - a.pos.y)
      } else if (vel > 0.15) yawAlvo = Math.atan2(JOGADOR.vel.x, JOGADOR.vel.y)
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
      // pedrado diz coisas
      if (JOGADOR.moca > 0.25) {
        s.mocaFala += dt
        if (s.mocaFala > 28 && s.conversa <= 0 && !aFalar(NOME)) {
          s.mocaFala = 0
          dizer(NOME, FALAS_MOCA[Math.floor(Math.random() * FALAS_MOCA.length)], 3)
        }
      } else s.mocaFala = 18
    }
    if (EU) {
      // a moca passa devagar, e a dormir passa logo
      const dorme = s.modo === 'sentado' && s.lugar === CAMA && deitar.current > 0.98
      JOGADOR.moca = Math.max(0, JOGADOR.moca - dt * (dorme ? 0.05 : 0.002))
    }
    // o chiar só enquanto puxa; a tosse: solavancos (Personagem), a câmara a abanar e no fim um desabafo
    if (!puxando && somPuxar.current) {
      somPuxar.current.parar()
      somPuxar.current = null
    }
    e.tosse = THREE.MathUtils.clamp((e.tosse ?? 0) + (s.tosse > 0 ? dt * 5 : -dt * 1.5), 0, 1)
    if (s.tosse > 0) {
      s.tosse -= dt
      if (s.tosse <= 0 && (EU || Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y) < 6)) dizer(NOME, FALAS_TOSSE[Math.floor(Math.random() * FALAS_TOSSE.length)], 2.6)
    }
    if (EU) JOGADOR.abanao = e.tosse
    if (s.conversa > 0) {
      vAlvo = 0
      if (s.modo === 'andar') yawAlvo = Math.atan2(cam.x - a.pos.x, cam.z - a.pos.y)
    }

    if (s.modo === 'livre') {
      const vel = JOGADOR.vel.length()
      a.yaw = roda(a.yaw, yawAlvo, (LUTA.naArena ? 9 : PASSADA_EU.vira) * dt)
      if (EU) LUTA.eu.yaw = a.yaw
      a.v = vel
      e.andar += (Math.min(1, vel / 0.6) - e.andar) * Math.min(1, dt * 10)
      e.ritmo = Math.max(vel, 0.6) / SONECA.andarVel
    } else mover(a, e, vAlvo, yawAlvo, dt, passada, s.modo === 'andar')
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(cigarro - e.cigarro) * dt * 1.4, 0, 1)
    e.telemovel = THREE.MathUtils.clamp(e.telemovel! + Math.sign(telemovel - e.telemovel!) * dt * 1.6, 0, 1)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(sentar - e.sentar!) * dt * 0.9, 0, 1)
    deitar.current = THREE.MathUtils.clamp(deitar.current + Math.sign(deitarAlvo - deitar.current) * dt * 0.8, 0, 1)
    const wTV = s.modo === 'sentado' && s.lugar === TV ? e.sentar! : 0
    e.inclinar = inclinar
    e.baixar = baixar
    const olhos = 1.62 - 0.42 * e.sentar!
    if (deitar.current > 0.01) e.olhar!.set(0, 0)
    else if (s.modo === 'livre') {
      // a cabeça vai para onde quem joga olha (até onde o pescoço deixa)
      const off = angulo(JOGADOR.yaw + Math.PI - a.yaw)
      e.olhar!.set(Math.abs(off) < 1.7 ? THREE.MathUtils.clamp(off / 0.32, -1, 1) : 0, THREE.MathUtils.clamp(JOGADOR.pitch / 0.14 / 3, -1, 1))
    } else if (VIDA.confronto === 'discutir' && s.modo === 'sentado' && s.lugar === GARAGEM) olharPara(e, a, olhos, FRENTE_SOFA.x, 1.5, FRENTE_SOFA.z)
    else if (s.conversa > 0) olharPara(e, a, olhos, cam.x, cam.y, cam.z)
    else if (wPC > 0.5) olharPara(e, a, olhos, 7.53, 0.99, 3.6)
    else if (s.modo === 'sala') olharPara(e, a, olhos, OLHOS_SALA.x, OLHOS_SALA.y, OLHOS_SALA.z)
    else if (wTV > 0.5) olharPara(e, a, olhos, TV_ECRA.x, TV_ECRA.y, TV_ECRA.z)
    else e.olhar!.set(0, 0)

    // mãos: ao PC, no teclado (WASD) e no rato, a mexer; na garagem, o telemóvel à frente do peito
    const tt = s.t
    const L = maos.Left
    const R = maos.Right
    if (EU && (LUTA.naArena || LUTA.eu.wMaos > 0.001)) {
      // na porrada: a guarda, os socos, a defesa (luta.ts)
      poseLuta(LUTA.eu, e, maos, JOGADOR.pe, dt)
      if (LUTA.eu.acao === 'festejar' && !LUTA.eu.festejou) {
        LUTA.eu.festejou = true
        // (a dança é comprida: só na vitória; a meio, o músculo)
        p.current?.gesto(LUTA.eu.rondas >= 2 ? 'dancar' : 'musculo')
      }
    } else if (wPC > 0.001) {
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
    } else if (maoIsqueiro > 0.001 && p.current) {
      // a acender: a mão esquerda em concha por baixo da ponta da ganza, com o isqueiro
      p.current.cigarroNoMundo(PONTA, QP)
      PONTA.addScaledVector(EIXO_CIG.set(0, 1, 0).applyQuaternion(QP), 0.035)
      const ex = Math.cos(a.yaw)
      const ez = -Math.sin(a.yaw)
      L.peito = false
      L.p.copy(PONTA).add(EIXO_CIG.set(ex * 0.03 + Math.sin(a.yaw) * 0.02, -0.08, ez * 0.03 + Math.cos(a.yaw) * 0.02))
      L.dedos.copy(PONTA).sub(L.p).normalize()
      L.palma.set(-ex, 0.2, -ez)
      L.polo!.set(ex * 0.7, -1, ez * 0.7)
      L.teclar = 0
      L.w = maoIsqueiro
      R.w = 0
    } else if (enrolarW.current > 0.001) {
      // a enrolar: as duas mãos juntas à frente da barriga, com a ganza entre os dedos, a rolá-la para a frente e para trás
      const fx = Math.sin(a.yaw)
      const fz = Math.cos(a.yaw)
      const ex = Math.cos(a.yaw)
      const ez = -Math.sin(a.yaw)
      const rola = 0.012 * Math.sin(tt * 6.5)
      MEIO.set(a.pos.x + fx * (0.02 + rola), 0.72, a.pos.y + fz * (0.02 + rola))
      for (const [m, sg] of [[L, 1], [R, -1]] as const) {
        m.peito = false
        m.p.set(MEIO.x + ex * sg * 0.065, MEIO.y, MEIO.z + ez * sg * 0.065)
        m.dedos.set(fx - ex * sg * 0.6, -0.35, fz - ez * sg * 0.6)
        m.palma.set(-ex * sg, -0.45, -ez * sg)
        m.polo!.set(sg * ex * 0.7 - fx * 0.6, -1, sg * ez * 0.7 - fz * 0.6)
        m.teclar = 0
        m.w = ss(enrolarW.current, 0, 0.8)
      }
    } else if (e.telemovel! > 0.001) {
      L.peito = true
      L.p.set(0.06, 1.06, 0.36)
      L.dedos.set(-0.35, 0.45, 1)
      L.palma.set(0.1, 1, -0.45)
      L.polo!.set(0.6, -1, -0.3)
      L.teclar = 0
      L.w = THREE.MathUtils.smoothstep(e.telemovel!, 0, 0.6)
      R.w = 0
    } else if (wTV > 0.001) {
      // a ver a bola: as mãos pousadas na ponta dos braços enrolados do cadeirão (senão os antebraços enterravam-se na
      // barriga); os dedos para a frente, a palma para baixo e os cotovelos para fora e para trás
      const fx = Math.sin(TV.yaw)
      const fz = Math.cos(TV.yaw)
      for (const [m, lx, sg] of [[L, -0.4, 1], [R, 0.4, -1]] as const) {
        m.peito = false
        noCadeirao(lx, 0.765, -0.7, m.p)
        m.dedos.set(fx, -0.15, fz)
        m.palma.set(0, -1, 0)
        // o lado de fora do Soneca: a esquerda dele é (cos yaw, -sin yaw)
        m.polo!.set(sg * fz * 0.7 - fx * 0.6, -1, -sg * fx * 0.7 - fz * 0.6)
        m.teclar = 0
        m.w = THREE.MathUtils.smoothstep(wTV, 0.6, 1)
      }
    } else L.w = R.w = 0

    const aEnrolar = s.modo === 'sentado' && s.ganza === 'enrolar'
    enrolarW.current = THREE.MathUtils.clamp(enrolarW.current + (aEnrolar ? dt * 1.6 : -dt * 2.2), 0, 1)
    if (enrolando.current) {
      enrolando.current.visible = enrolarW.current > 0.7
      enrolando.current.position.copy(MEIO)
      // deitada de lado a lado (a esquerda dele), a rolar entre os dedos
      enrolando.current.rotation.set(0, a.yaw, 0)
      enrolando.current.children[0].rotation.x = tt * 6
    }

    // o ecrã do PC: o jogo anda quando ele está a jogar (fora disso fica parado)
    relogio.current += dt
    if (relogio.current > 0.2) {
      relogio.current = 0
      ecra.desenhar(performance.now() / 1000, wPC > 0.5)
      if (wTV > 0.5) bola.desenhar(performance.now() / 1000)
    }
    if (ecraTV.current) ecraTV.current.visible = wTV > 0.5

    VIDA.soneca.anda = EU ? s.modo === 'andar' || s.modo === 'sala' : s.modo !== 'sentado' || s.levantar !== null
    VIDA.soneca.x = a.pos.x
    VIDA.soneca.z = a.pos.y
    VIDA.soneca.modo = s.modo === 'andar' ? `andar ${a.i}/${a.rota.length}` : s.modo === 'sentado' ? (Object.keys(LUGARES) as Destino[]).find((k) => LUGARES[k] === s.lugar)! : s.modo === 'livre' ? 'livre' : `sala ${s.fase}`

    // deitar: do pé ao lado da cama, num arco, para de costas em cima dela
    const k = THREE.MathUtils.smoothstep(deitar.current, 0, 1)
    if (grupo.current) {
      const g = grupo.current
      if (k > 0.001) {
        QY.setFromAxisAngle(EIXO_Y, a.yaw)
        g.quaternion.slerpQuaternions(QY, DEITADO, k)
        g.position.set(a.pos.x, 0, a.pos.y).lerp(DEITADO_POS, k)
        g.position.y += Math.sin(k * Math.PI) * 0.25
      } else if (EU && LUTA.eu.ko > 0.001) {
        // K.O.: cai de costas no chão da rua
        const q = quedaKO(LUTA.eu.ko)
        g.position.set(a.pos.x, JOGADOR.pe + 0.12 * q, a.pos.y)
        g.rotation.set((-Math.PI / 2) * q, a.yaw, 0, 'YXZ')
      } else {
        // (lá fora o chão não está a 0: o passeio, a rua)
        g.position.set(a.pos.x, EU && s.modo === 'livre' ? JOGADOR.pe : 0, a.pos.y)
        g.rotation.set(0, a.yaw, 0)
      }
      if (sombraRef.current) sombraRef.current.visible = k < 0.01
      CAB.set(0, 1.6, 0.05).applyQuaternion(g.quaternion).add(g.position)
    }
    // os Z por cima da cabeça, a subir
    if (zzz.current) {
      zzz.current.visible = s.modo === 'sentado' && s.lugar === CAMA && !s.levantar && s.sono > 1.5 && !(EU && JOGADOR.primeira)
      if (zzz.current.visible) {
        zzz.current.position.set(CAB.x, CAB.y + 0.15, CAB.z)
        zzz.current.children.forEach((c, i) => {
          const f = (s.sono * 0.4 + i / 3) % 1
          c.position.set(0.12 * f + 0.04 * Math.sin(f * 9), 0.55 * f, 0.08 * f)
          c.scale.setScalar(0.07 + 0.09 * f)
          zMats[i].opacity = Math.sin(f * Math.PI)
        })
      }
    }
    // as beatas: caem, ressaltam um nada no chão e ficam deitadas, com a brasa a apagar-se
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

    ocupante.x = a.pos.x
    ocupante.z = a.pos.y
    // sentado, o corpo fica entre os pés e o assento
    const rec = (e.assento?.recuo ?? 0) * 0.5 * e.sentar!
    if (EU) {
      // os pés e a cabeça para o Jogador (câmara) e para os outros (que olham para ele e esperam por ele)
      JOGADOR.auto = s.modo !== 'livre'
      if (JOGADOR.auto) JOGADOR.corpo.copy(a.pos)
      JOGADOR.yawCorpo = a.yaw
      if (k > 0.001) {
        // deitado, a cabeça está na almofada
        JOGADOR.olhos = CAB.y
        JOGADOR.desvio.set(CAB.x - a.pos.x, CAB.z - a.pos.y)
      } else if (LUTA.eu.ko > 0.001) {
        // caído na rua: a câmara vai com a cabeça
        JOGADOR.olhos = CAB.y - JOGADOR.pe
        JOGADOR.desvio.set(CAB.x - a.pos.x, CAB.z - a.pos.y)
      } else {
        JOGADOR.olhos = olhos
        JOGADOR.desvio.set(-Math.sin(a.yaw) * rec * 2, -Math.cos(a.yaw) * rec * 2)
      }
      if (grupo.current) mostrarCorpo(grupo.current)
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
      {beatas.map((b, i) => (
        <primitive key={i} object={b.g} />
      ))}
      <group ref={grupo}>
        <Personagem ref={p} estado={estado} modelo={SONECA} fumoNoMundo sombra={false} poupar naCabeca={oculos} onMomento={(g) => void (g === 'atirar' && atirarBeata())} />
        {!EU && (
          <mesh ref={alvoMira} visible={false} position={[0, 0.95, 0]}>
            <boxGeometry args={[0.6, 1.9, 0.45]} />
          </mesh>
        )}
        <mesh ref={sombraRef} rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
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
          {/* o stash na mesinha da garagem */}
          <mesh ref={alvoStash} visible={false} position={[14.52, 0.52, 5.98]}>
            <boxGeometry args={[0.34, 0.12, 0.62]} />
          </mesh>
          {/* a ganza a meio de enrolar, deitada entre as mãos (de lado a lado) */}
          <group ref={enrolando} visible={false}>
            <group rotation-z={Math.PI / 2}>
              <mesh>
                <cylinderGeometry args={[0.0062, 0.0055, 0.075, 10]} />
                <meshStandardMaterial color="#a9a69d" roughness={0.55} transparent opacity={0.92} />
              </mesh>
              <mesh position-y={-0.045}>
                <cylinderGeometry args={[0.0049, 0.0049, 0.018, 10]} />
                <meshStandardMaterial color="#f7f5ef" roughness={0.75} />
              </mesh>
            </group>
          </group>
          {/* o cadeirão da sala e a cama */}
          <mesh ref={alvoTV} visible={false} position={[2.5, 0.5, 5.5]}>
            <boxGeometry args={[0.9, 1.0, 0.9]} />
          </mesh>
          <mesh ref={alvoCama} visible={false} position={[8.26, 0.4, 2.2]}>
            <boxGeometry args={[2.0, 0.5, 1.35]} />
          </mesh>
          {/* a bola na TV da sala (só ligada quando ele está a ver) */}
          <mesh ref={ecraTV} visible={false} position={[TV_ECRA.x - 0.002, TV_ECRA.y, TV_ECRA.z]} rotation-y={-Math.PI / 2}>
            <planeGeometry args={[0.86, 0.49]} />
            <meshStandardMaterial map={bola.tex} emissive="#ffffff" emissiveMap={bola.tex} emissiveIntensity={0.9} roughness={0.2} />
          </mesh>
          <group ref={zzz} visible={false}>
            {zMats.map((m, i) => (
              <sprite key={i} material={m} />
            ))}
          </group>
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
