// O Personaije cá em casa (NPC). Passa o tempo na cozinha, ao pé da mesa, e de vez em quando vai à sala fumar um
// cigarro, sentado no sofá, e volta. Anda por uma rota de pontos marcados:
// - abre as portas que encontrar fechadas, parado fora do raio da folha;
// - espera se o jogador lhe estiver à frente;
// - o clipe de andar acompanha a velocidade, para os pés não patinarem.
// Com a mira (tecla E) fala-se com ele: vira-se, acena e diz qualquer coisa.
// ?personaije=sala começa já a fumar na sala, ?personaije=ir sai logo da cozinha e ?personaije=0 tira-o de casa.
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ANDAR_VEL, Personagem, type EstadoPersonagem, type PersonagemHandle } from '../three/Personagem'
import { dizer } from './fala'
import { useInterativo } from './interacao'
import { abrirPorta, OCUPANTES, portaAberta } from './PortasInteriores'

interface Ponto {
  x: number
  z: number
  /** para chegar a este ponto passa-se por esta porta (a do ponto é o meio do vão) */
  porta?: string
}

/** da cozinha à sala; a volta é a mesma ao contrário */
const ROTA: Ponto[] = [
  { x: 2.35, z: 2.45 }, // na cozinha, entre a mesa e o frigorífico
  { x: 2.85, z: 1.35 }, // fora do raio da porta da cozinha (abre para dentro da cozinha)
  { x: 3.6, z: 1.55, porta: 'cozinha' },
  { x: 4.4, z: 1.75 },
  { x: 4.6, z: 3.95 }, // fora do raio da porta da sala (abre para o corredor)
  { x: 4.45, z: 4.9, porta: 'sala' },
  { x: 4.3, z: 5.6 },
  { x: 3.3, z: 6.3 }, // entre o cadeirão e a mesinha
  { x: 3.22, z: 7.1 },
  { x: 2.97, z: 7.47 }, // à frente do lugar do meio do sofá (a 11 cm da frente do assento), onde se senta
]
const VOLTA = [...ROTA].reverse()
/** para onde fica virado: na cozinha para a mesa; na sala de costas para o sofá, para se sentar (virado para a TV) */
const YAW_COZINHA = -Math.PI / 2
const YAW_SALA = Math.PI / 2

const VMAX = 0.95
const ACEL = 1.6
/** rad/s a virar o corpo */
const VIRA = 3.2
const RAIO = 0.24
/** passas por cigarro */
const FUMADAS = 4
const NOME = 'Personaije'

const FALAS_CASA = ['Então, chefe? Tudo bem?', 'Estou só a descansar as pernas. A mota ficou lá fora.', 'Hoje os kebabs foram por minha conta.']
const FALAS_FUMAR = ['Não digas nada à tua mãe.', 'É só este e já está.', 'Isto é a minha pausa. Pausa oficial.']
const FALAS_ANDAR = ['Já volto, vou só ali.', 'Com licença, chefe.']

const q = new URLSearchParams(location.search)
const INICIO = q.get('personaije')

/** caixa de colisão dele para o jogador (mexe-se com ele; y0 lá em cima desliga-a) */
export const COLISAO_PERSONAIJE: number[] = [0, 0, 0, 0, 100, 101]

type Modo = 'casa' | 'ir' | 'fumar' | 'voltar'

const angulo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const roda = (de: number, para: number, max: number) => de + THREE.MathUtils.clamp(angulo(para - de), -max, max)

/** sombra de contacto: uma mancha escura e suave por baixo dos pés (as luzes de dentro não fazem sombra) */
function texturaSombra() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 31)
  g.addColorStop(0, 'rgba(0,0,0,0.5)')
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

export function Personaije() {
  if (INICIO === '0') return null
  return (
    <Suspense fallback={null}>
      <NPC />
    </Suspense>
  )
}

function NPC() {
  const { camera } = useThree()
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const p = useRef<PersonagemHandle>(null)
  const sala = INICIO === 'sala'
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: VMAX / ANDAR_VEL, cigarro: 0, olhar: new THREE.Vector2(), sentar: sala ? 1 : 0 })
  const S = useRef({
    modo: (sala ? 'fumar' : 'casa') as Modo,
    /** tempo no modo atual */
    t: 0,
    /** quanto fica na cozinha até ir fumar (a primeira vez é cedo, para se ver) */
    espera: INICIO === 'ir' ? 0.5 : 15 + Math.random() * 10,
    rota: ROTA,
    i: 1,
    pos: new THREE.Vector2(sala ? ROTA[ROTA.length - 1].x : ROTA[0].x, sala ? ROTA[ROTA.length - 1].z : ROTA[0].z),
    yaw: sala ? YAW_SALA : YAW_COZINHA,
    v: 0,
    /** há quanto tempo está parado à frente de uma porta fechada */
    porta: 0,
    /** há quanto tempo o jogador lhe tapa o caminho */
    tapado: 0,
    /** segundos de conversa que faltam (fica virado para o jogador) */
    conversa: 0,
    fumadas: 0,
    /** quando é a próxima passa (Infinity até estar sentado) */
    proxima: sala ? 1.5 : Infinity,
    falas: 0,
  })
  const ocupante = useMemo(() => ({ x: S.current.pos.x, z: S.current.pos.y }), [])
  useEffect(() => {
    OCUPANTES.add(ocupante)
    return () => {
      OCUPANTES.delete(ocupante)
      COLISAO_PERSONAIJE[4] = 100
    }
  }, [ocupante])

  const perto = (d: number) => Math.hypot(camera.position.x - S.current.pos.x, camera.position.z - S.current.pos.y) < d

  useInterativo(alvoMira, () => ({
    nome: `Falar com o ${NOME}`,
    fazer: () => {
      const s = S.current
      if (s.conversa > 0) return
      s.conversa = 4
      const lista = s.modo === 'fumar' ? FALAS_FUMAR : s.modo === 'casa' ? FALAS_CASA : FALAS_ANDAR.slice(0, 1)
      dizer(NOME, lista[s.falas++ % lista.length])
      // a fumar não larga o cigarro para acenar (a mão do cigarro é a outra, mas o gesto novo interrompia a fumada)
      if (s.modo !== 'fumar') p.current?.gesto('acenar')
    },
  }))

  const sombra = useMemo(() => texturaSombra(), [])
  const va = useMemo(() => new THREE.Vector2(), [])

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    const e = estado.current
    s.t += dt
    s.conversa = Math.max(0, s.conversa - dt)
    const cam = camera.position
    const paraJogador = Math.atan2(cam.x - s.pos.x, cam.z - s.pos.y)
    const distJogador = Math.hypot(cam.x - s.pos.x, cam.z - s.pos.y)

    let vAlvo = 0
    let yawAlvo = s.yaw
    let cigarro = 0
    let sentar = 0
    if (s.modo === 'casa') {
      yawAlvo = YAW_COZINHA
      if (s.t > s.espera && s.conversa <= 0) {
        s.modo = 'ir'
        s.t = 0
        s.rota = ROTA
        s.i = 1
        if (perto(4)) dizer(NOME, 'Vou só ali à sala fumar um cigarrinho.')
      }
    } else if (s.modo === 'fumar') {
      yawAlvo = YAW_SALA
      // vira-se de costas para o sofá e senta-se; tira o cigarro, dá umas quantas passas com tempo entre elas, guarda-o,
      // levanta-se e volta para a cozinha
      const acabou = s.fumadas >= FUMADAS && s.t > s.proxima
      if (acabou) sentar = e.cigarro < 0.02 ? 0 : 1
      else sentar = e.sentar! > 0 || Math.abs(angulo(YAW_SALA - s.yaw)) < 0.12 ? 1 : 0
      if (e.sentar! >= 0.98 && s.proxima === Infinity) s.proxima = s.t + 1.2
      cigarro = e.sentar! > 0.9 && !acabou ? 1 : 0
      if (s.fumadas < FUMADAS && s.t > s.proxima && s.conversa <= 0) {
        p.current?.gesto('fumar')
        s.fumadas++
        // depois da última passa guarda o cigarro quando o gesto acaba
        s.proxima = s.t + (s.fumadas < FUMADAS ? 7.5 + Math.random() * 3 : 5.5)
      }
      if (acabou && e.cigarro < 0.02 && e.sentar! < 0.02) {
        s.modo = 'voltar'
        s.t = 0
        s.rota = VOLTA
        s.i = 1
      }
    } else {
      // a andar pela rota
      const alvo = s.rota[s.i]
      const ultimo = s.i === s.rota.length - 1
      const fechada = !!alvo.porta && !portaAberta(alvo.porta)
      va.set(alvo.x - s.pos.x, alvo.z - s.pos.y)
      const d = va.length()
      if (fechada) {
        // parado no ponto antes da porta: vira-se para ela e abre-a
        yawAlvo = Math.atan2(va.x, va.y)
        s.porta += dt
        if (s.porta > 0.6) abrirPorta(alvo.porta!)
      } else {
        s.porta = 0
        yawAlvo = d > 0.05 ? Math.atan2(va.x, va.y) : s.yaw
        // trava antes de pontos onde tem de parar (o fim, ou uma porta fechada a seguir)
        const seguinte = s.rota[s.i + 1]
        const para = ultimo || (!!seguinte?.porta && !portaAberta(seguinte.porta))
        vAlvo = para ? Math.min(VMAX, Math.sqrt(2 * ACEL * 0.8 * Math.max(0, d - 0.02))) : VMAX
        // vira primeiro e anda depois, quando a curva é apertada
        vAlvo *= Math.max(0.1, Math.cos(Math.min(Math.PI / 2, Math.abs(angulo(yawAlvo - s.yaw)))))
        if (d < (para ? 0.06 : 0.3)) {
          if (ultimo) {
            s.modo = s.rota === ROTA ? 'fumar' : 'casa'
            s.t = 0
            s.fumadas = 0
            s.proxima = Infinity
            s.espera = 45 + Math.random() * 45
            vAlvo = 0
          } else s.i++
        }
      }
      // o jogador à frente, perto: espera (e pede licença se a coisa demorar)
      const frente = Math.cos(angulo(paraJogador - s.yaw))
      if (distJogador < 0.85 && frente > 0.35) {
        vAlvo = 0
        s.tapado += dt
        if (s.tapado > 1.5 && s.tapado - dt <= 1.5) dizer(NOME, 'Com licença, chefe.')
      } else s.tapado = 0
    }
    // a conversar: para e vira-se para o jogador
    if (s.conversa > 0) {
      vAlvo = 0
      if (s.modo !== 'fumar') yawAlvo = paraJogador // (sentado no sofá fica onde está, só vira a cabeça)
      cigarro = Math.max(cigarro, e.cigarro > 0.5 ? 1 : 0)
    }

    // ---- movimento ----
    s.v += THREE.MathUtils.clamp(vAlvo - s.v, -ACEL * dt * 1.5, ACEL * dt)
    if (s.v > 0.001 && (s.modo === 'ir' || s.modo === 'voltar')) {
      const alvo = s.rota[s.i]
      va.set(alvo.x - s.pos.x, alvo.z - s.pos.y)
      const d = va.length()
      if (d > 1e-4) s.pos.addScaledVector(va.divideScalar(d), Math.min(d, s.v * dt))
    }
    const erro = Math.abs(angulo(yawAlvo - s.yaw))
    s.yaw = roda(s.yaw, yawAlvo, VIRA * dt * (0.4 + 0.6 * Math.min(1, erro / 0.6)))
    // pernas: o clipe de andar ao ritmo da velocidade (e um bocadinho ao virar no sítio, para não rodar como um pião)
    const andar = Math.max(s.v / VMAX, s.v < 0.05 && erro > 0.15 ? 0.35 : 0)
    e.andar += (andar - e.andar) * Math.min(1, dt * 8)
    e.ritmo = VMAX / ANDAR_VEL
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(cigarro - e.cigarro) * dt * 1.4, 0, 1)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(sentar - e.sentar!) * dt * 0.9, 0, 1)
    // cabeça: segue o jogador se estiver perto e à frente (a andar, olha para o caminho)
    const off = angulo(paraJogador - s.yaw)
    if (distJogador < 4.5 && Math.abs(off) < 1.7 && s.v < 0.3) {
      const alt = Math.atan2(cam.y - 1.5, distJogador)
      e.olhar!.set(THREE.MathUtils.clamp(off / 0.32, -1, 1), THREE.MathUtils.clamp(alt / 0.14, -1, 1))
    } else e.olhar!.set(0, 0)

    if (grupo.current) {
      grupo.current.position.set(s.pos.x, 0, s.pos.y)
      grupo.current.rotation.y = s.yaw
    }
    ocupante.x = s.pos.x
    ocupante.z = s.pos.y
    // a caixa dele para o jogador; desliga-se se o jogador já estiver lá dentro (senão ficava preso)
    const c = COLISAO_PERSONAIJE
    c[0] = s.pos.x - RAIO
    c[1] = s.pos.y - RAIO
    c[2] = s.pos.x + RAIO
    c[3] = s.pos.y + RAIO
    const px = Math.max(c[0], Math.min(cam.x, c[2]))
    const pz = Math.max(c[1], Math.min(cam.z, c[3]))
    c[4] = (cam.x - px) ** 2 + (cam.z - pz) ** 2 < 0.22 ** 2 ? 100 : -1
    c[5] = 1.85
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
