// O Personaije cá em casa (NPC). Descansa no quarto da mãe do Soneca e de vez em quando vai à sala fumar um
// cigarro, sentado no sofá, e volta. Anda por uma rota de pontos marcados (ver npc.ts).
// Às vezes o Soneca vem do quarto reclamar do fumo; o Personaije nem se levanta: aponta-lhe o caminho e manda-o
// para o cantinho dele. Não sai do quarto enquanto o Soneca anda pela casa (e não se levanta enquanto o Soneca
// estiver a caminho ou na sala), para não se cruzarem nas portas.
// Com a mira (tecla E) fala-se com ele: vira-se, acena e diz qualquer coisa. Quem joga como Soneca (quemJoga.ts) e o
// apanha a fumar no sofá pode ir reclamar do fumo, e leva com a resposta do costume.
// ?personaije=sala começa já a fumar na sala, ?personaije=ir sai logo do quarto e ?personaije=0 tira-o de casa.
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Personagem, PERSONAIJE, progressoSentar, type EstadoPersonagem, type PersonagemHandle } from '../three/Personagem'
import { aFalar, dizer } from './fala'
import { useInterativo } from './interacao'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { angulo, caixaNPC, mover, olharPara, partir, seguirRota, texturaSombra, VIDA, type Andante, type Passada, type Ponto } from './npc'
import { OCUPANTES } from './portas'
import { ASSENTO_SALA, OLHOS_SALA, PES_SALA } from './sofaSala'

const REPOUSO = { x: 8.6, z: 8.8 } // junto à janela do quarto da mãe
const PORTA_QUARTO = { x: 6.79, z: 4.9, porta: 'quarto da mãe', tolerancia: 0.04 }

/** Do quarto da mãe à sala e de volta pelo mesmo caminho. */
const ROTA: Ponto[] = [
  REPOUSO,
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
/** No quarto olha para a porta e na sala fica de costas para o sofá, virado para a TV. */
const YAW_QUARTO = Math.atan2(PORTA_QUARTO.x - REPOUSO.x, PORTA_QUARTO.z - REPOUSO.z)
const YAW_SALA = Math.PI / 2

const PASSADA: Passada = { vmax: 0.95, acel: 1.6, vira: 3.2, andarVel: PERSONAIJE.andarVel }
const RAIO = 0.24
const LONGE = new THREE.Vector3(1e4, 0, 1e4)
/** passas por cigarro */
const FUMADAS = 4
const NOME = 'Personaije'

const FALAS_CASA = SOU_SONECA
  ? ['Então, Soneca? Já saíste do quarto?', 'Estou a descansar as pernas. Vai lá jogar o teu joguinho.', 'Hoje os kebabs foram por minha conta. De nada.']
  : ['Então, chefe? Tudo bem?', 'Estou só a descansar as pernas. A mota ficou lá fora.', 'Hoje os kebabs foram por minha conta.']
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
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const p = useRef<PersonagemHandle>(null)
  const sala = INICIO === 'sala'
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: PASSADA.vmax / PERSONAIJE.andarVel, cigarro: 0, olhar: new THREE.Vector2(), sentar: sala ? 1 : 0, assento: ASSENTO_SALA })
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
    }
  }, [ocupante, sala])

  const falar = () => {
    const s = S.current
    if (s.conversa > 0 || VIDA.discussao !== 'nada') return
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

  const sombra = useMemo(() => texturaSombra(), [])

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

    let vAlvo = 0
    let yawAlvo = a.yaw
    let cigarro = 0
    let sentar = 0
    if (s.modo === 'casa') {
      yawAlvo = YAW_QUARTO
      if (s.t > s.espera && s.conversa <= 0 && !VIDA.soneca.anda) {
        s.modo = 'ir'
        s.t = 0
        partir(a, ROTA)
        if (Math.hypot(cam.x - a.pos.x, cam.z - a.pos.y) < 4) dizer(NOME, 'Vou só ali à sala fumar um cigarrinho.')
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
      const r = seguirRota(a, dt, PASSADA, sentado ? LONGE : cam, () => dizer(NOME, LICENCA))
      vAlvo = r.vAlvo
      yawAlvo = r.yawAlvo
      if (r.chegou) {
        s.modo = a.rota === ROTA ? 'fumar' : 'casa'
        s.t = 0
        s.fumadas = 0
        s.proxima = Infinity
        s.espera = 45 + Math.random() * 45
      }
    }
    // a conversar: para e vira-se para o jogador
    if (s.conversa > 0) {
      vAlvo = 0
      if (s.modo !== 'fumar') yawAlvo = paraJogador // (sentado no sofá fica onde está, só vira a cabeça)
      cigarro = Math.max(cigarro, e.cigarro > 0.5 ? 1 : 0)
    }

    mover(a, e, vAlvo, yawAlvo, dt, PASSADA, s.modo === 'ir' || s.modo === 'voltar')
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(cigarro - e.cigarro) * dt * 1.4, 0, 1)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(sentar - e.sentar!) * dt * 0.9, 0, 1)
    // cabeça: na discussão olha para o Soneca; senão segue o jogador se estiver perto e à frente (a andar, olha para
    // o caminho)
    const sentado = progressoSentar(e.sentar!)
    const olhos = THREE.MathUtils.lerp(1.46, OLHOS_SALA.y, sentado)
    if (s.modo === 'fumar' && disc !== 'nada' && Math.hypot(VIDA.soneca.x - a.pos.x, VIDA.soneca.z - a.pos.y) < 3.5)
      olharPara(e, a, olhos, VIDA.soneca.x, 1.62, VIDA.soneca.z)
    else if (a.v < 0.3) olharPara(e, a, olhos, cam.x, cam.y, cam.z)
    else e.olhar!.set(0, 0)

    const v = VIDA.personaije
    v.modo = s.modo
    v.sentado = s.modo === 'fumar' && e.sentar! > 0.98
    v.fumadas = s.fumadas

    if (grupo.current) {
      grupo.current.position.set(a.pos.x, 0, a.pos.y)
      grupo.current.rotation.y = a.yaw
    }
    ocupante.x = a.pos.x
    ocupante.z = a.pos.y
    const recuo = ASSENTO_SALA.recuo * sentado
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
