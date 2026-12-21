// O som à volta de quem joga (dentro do Canvas): um só grafo de Web Audio que muda conforme a divisão onde se está e a
// distância a cada coisa. Lá fora, o trânsito ao longe e os pássaros; na sala, a bola na TV (quando está ligada); na
// garagem, o rádio a tocar um lo-fi (feito aqui, em somSintese.ts; E liga e desliga); na cozinha, o frigorífico; em
// casa, o zumbido baixinho de uma casa. O Simão ladra de onde está. Cada fonte passa pelas paredes: de outra divisão
// chega abafada (as portas abertas deixam passar). Os passos de quem joga mudam com o chão (madeira, ladrilho,
// tijoleira, pedra, cimento, alcatrão, o tapete da cozinha) e com a velocidade.
// De noite (tempo.ts) o trânsito acalma, os pássaros calam-se e cantam os grilos; e o Personaije ressona na cama do
// quarto da mãe (somNoite.ts), baixinho e do sítio dele. A TV e o rádio ficam como estão.
// E, fora do Canvas, o altifalante no canto (BotaoSom): silêncio (ou M) e o volume, guardados no browser.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { COLISAO_PORTA_ENTRADA } from './Entrada'
import { AO_DIZER } from './fala'
import { useInterativo } from './interacao'
import { COLISAO_PERSONAIJE } from './Personaije'
import { COLISOES_PORTA_COZINHA } from './PortaCozinha'
import { COLISOES_PORTAS_INTERIORES } from './PortasInteriores'
import { colisoes, gerarParedes } from './paredes'
import { ABERTURAS, divisaoEm, type Piso } from './planta'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { DEGRAUS, FACE } from './rua'
import { COLISAO_SIMAO } from './Simao'
import { CAMA_MAE } from './CamaMae'
import { VIDA } from './npc'
import { agendarGrilos, ressonar } from './somNoite'
import { escuro } from './tempo'
import { COLISAO_SONECA } from './Soneca'
import { ONDE, OUVIDO, SOM, TAPA_SOM, abafamento, alternarMudo, aoArrancar, atualizarVozes, oclusao, porVolume, saida, useSom } from './somMotor'
import {
  agendarCarros,
  agendarPassaros,
  altifalanteRadio,
  arranhar,
  frigorifico,
  ganir,
  gravarLofi,
  latir,
  passo,
  somDeSala,
  televisao,
  trafego,
  type Camada,
  type Superficie,
  type TV,
} from './somSintese'

// ---------- onde estão as coisas que fazem som ----------
/** o meio do ecrã da TV da sala (o mesmo do Soneca.tsx: é lá que a bola aparece quando ele está a ver) */
const TV_ECRA = new THREE.Vector3(6.162, 1.11, 7.11)
/** o frigorífico embutido da cozinha */
const FRIGORIFICO: [number, number, number] = [3.25, 0.9, 3.1]
/** o rádio, em cima da arca frigorífica da garagem, virado para o sofá */
const RADIO: [number, number, number] = [12.36, 0.9, 7.45]
/** a cabeça do Personaije deitado na cama do quarto da mãe (os pés na origem, a cabeça para +z) */
const ALMOFADA: [number, number, number] = [CAMA_MAE.pos.x, CAMA_MAE.pos.y + 0.1, CAMA_MAE.pos.z + 1.55]
/** o tapete de trapos da cozinha (x0, z0, x1, z1) */
const TAPETE = [0.305, 3.625, 1.655, 4.175]
/** o rádio está ligado? (E no rádio) */
const ESTADO_RADIO = { ligado: true }

/** o meio de uma caixa de colisão de personagem (mexe-se com ela); null antes de ela aparecer */
const meio = (c: readonly number[]) => (c[0] === 0 && c[2] === 0 ? null : { x: (c[0] + c[2]) / 2, z: (c[1] + c[3]) / 2 })
ONDE.set('Personaije', () => meio(COLISAO_PERSONAIJE))
ONDE.set('Simão', () => meio(COLISAO_SIMAO))
// quem joga como Soneca ouve-se a si próprio sempre limpo
ONDE.set('Rei Soneca', () => (SOU_SONECA ? null : meio(COLISAO_SONECA)))

/** o que tapa o som: as paredes da planta (as de cima a baixo), as portas (fechadas) e os vidros das janelas */
function montarTapaSom() {
  const caixas: { c: readonly number[]; peso: number }[] = []
  for (const c of colisoes(gerarParedes().caixas)) if (c[4] <= 0.3 && c[5] >= 2) caixas.push({ c, peso: 1 })
  for (const c of COLISOES_PORTAS_INTERIORES) caixas.push({ c, peso: 0.7 })
  caixas.push({ c: COLISAO_PORTA_ENTRADA, peso: 0.8 })
  caixas.push({ c: COLISOES_PORTA_COZINHA[0], peso: 0.5 }, { c: COLISOES_PORTA_COZINHA[1], peso: 0.6 })
  for (const a of ABERTURAS) {
    if (a.tipo === 'porta') continue
    // janela: o vidro deixa passar mais do que uma parede; o portão de chapa da garagem está sempre fechado
    const e = 0.06
    const c = a.o === 'h' ? [a.de, a.em - e, a.de + a.larg, a.em + e, -1, 2.6] : [a.em - e, a.de, a.em + e, a.de + a.larg, -1, 2.6]
    caixas.push({ c, peso: a.tipo === 'janela' ? 0.55 : 0.8 })
  }
  TAPA_SOM.caixas = caixas
}

// ---------- o chão debaixo dos pés ----------
const PISOS: Record<Piso, Superficie> = {
  madeira: 'madeira',
  mosaico: 'ladrilho',
  azulejo: 'ladrilho',
  marquise: 'ladrilho',
  tijoleira: 'barro',
  terracota: 'barro',
  cimento: 'cimento',
  lajeado: 'pedra',
  granitado: 'pedra',
}
function superficie(x: number, z: number, pe: number): Superficie {
  if (pe > 2.5) return 'ladrilho' // a varanda do vizinho
  if (pe > 0.1 && x < -0.11) return 'pedra' // as escadas do vizinho
  if (x > TAPETE[0] && x < TAPETE[2] && z > TAPETE[1] && z < TAPETE[3]) return 'tapete'
  const d = divisaoEm(x, z)
  if (d) return PISOS[d.piso]
  // os degraus de pedra à porta da entrada e do pátio; o resto lá fora é alcatrão
  if (z > FACE && DEGRAUS.some((g) => x >= g.x0 && x <= g.x1 && z - FACE < g.cima + g.baixo)) return 'pedra'
  return 'asfalto'
}

// ---------- o grafo ----------
interface Posicional {
  entrada: AudioNode
  lp: BiquadFilterNode
  g: GainNode
  pan: PannerNode
  x: number
  z: number
}
function porEm(p: PannerNode | AudioListener, x: number, y: number, z: number) {
  if ('positionX' in p && p.positionX) {
    p.positionX.value = x
    p.positionY.value = y
    p.positionZ.value = z
  } else (p as PannerNode).setPosition(x, y, z)
}
/** uma fonte com sítio: o filtro das paredes, o volume e o panner (mais longe, mais baixo; à esquerda, à esquerda) */
function posicional(c: AudioContext, [x, y, z]: readonly number[], ref = 1.2): Posicional {
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 18000
  lp.Q.value = 0.5
  const g = c.createGain()
  g.gain.value = 0
  const pan = c.createPanner()
  pan.panningModel = 'equalpower'
  pan.distanceModel = 'inverse'
  pan.refDistance = ref
  pan.rolloffFactor = 1.1
  pan.maxDistance = 60
  porEm(pan, x, y, z)
  lp.connect(g).connect(pan).connect(saida(c))
  return { entrada: lp, lp, g, pan, x, z }
}
/** as paredes entre quem ouve e a fonte: acerta o filtro e devolve quanto o volume baixa */
function paredes(p: Posicional, t: number) {
  const a = abafamento(oclusao(OUVIDO.x, OUVIDO.z, p.x, p.z))
  p.lp.frequency.setTargetAtTime(a.corte, t, 0.12)
  return a.ganho
}
/** uma camada sem sítio (o trânsito, os pássaros, o zumbido da casa), com o seu filtro e volume */
function camada(c: AudioContext) {
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 12000
  lp.Q.value = 0.5
  const g = c.createGain()
  g.gain.value = 0
  lp.connect(g).connect(saida(c))
  return { entrada: lp as AudioNode, lp, g }
}

interface Grafo {
  c: AudioContext
  fora: ReturnType<typeof camada>
  aves: ReturnType<typeof camada>
  grilos: ReturnType<typeof camada>
  dentro: ReturnType<typeof camada>
  passos: GainNode
  frigo: Posicional
  tv: Posicional & { som: TV }
  radio: Posicional & { fonte: AudioBufferSourceNode | null }
  ronco: Posicional
  camadas: Camada[]
  carros: { t: number }
  passaros: { t: number }
  grilosT: { t: number }
  /** quando é o próximo ronco */
  roncoT: number
  parar: () => void
}

let lofi: Promise<AudioBuffer> | null = null

function montar(c: AudioContext): Grafo {
  const t = c.currentTime
  const fora = camada(c)
  const aves = camada(c)
  const grilos = camada(c)
  const dentro = camada(c)
  const passos = c.createGain()
  passos.gain.value = 0.6
  passos.connect(saida(c))
  const camadas = [trafego(c, fora.entrada, t), somDeSala(c, dentro.entrada, t)]
  const frigo = posicional(c, FRIGORIFICO, 0.8)
  camadas.push(frigorifico(c, frigo.entrada, t))
  const tvP = posicional(c, [TV_ECRA.x, TV_ECRA.y, TV_ECRA.z], 1.4)
  const tv = { ...tvP, som: televisao(c, tvP.entrada, t) }
  camadas.push(tv.som)
  const radioP = posicional(c, RADIO, 1.2)
  const radio: Grafo['radio'] = { ...radioP, fonte: null }
  // (baixinho: só se ouve no quarto da mãe e ao pé da porta)
  const ronco = posicional(c, ALMOFADA, 0.5)
  const alti = altifalanteRadio(c)
  alti.saida.connect(radio.entrada)
  let vivo = true
  lofi ??= gravarLofi()
  void lofi.then((b) => {
    if (!vivo) return
    const s = c.createBufferSource()
    s.buffer = b
    s.loop = true
    // o vinil a ondular um nadinha (wow)
    const wow = c.createOscillator()
    wow.frequency.value = 0.55
    const wg = c.createGain()
    wg.gain.value = 0.004
    wow.connect(wg).connect(s.playbackRate)
    s.connect(alti.entrada)
    s.start(c.currentTime + 0.05, Math.random() * b.duration)
    wow.start()
    radio.fonte = s
    camadas.push({ parar: () => [s, wow].forEach((x) => x.stop()) })
  })
  return {
    c,
    fora,
    aves,
    grilos,
    dentro,
    passos,
    frigo,
    tv,
    radio,
    ronco,
    camadas,
    carros: { t: 0 },
    passaros: { t: 0 },
    grilosT: { t: 0 },
    roncoT: 0,
    parar: () => {
      vivo = false
      for (const k of camadas) {
        try {
          k.parar()
        } catch {
          // já tinha parado
        }
      }
      for (const n of [fora.g, aves.g, grilos.g, dentro.g, passos, frigo.pan, tv.pan, radio.pan, ronco.pan]) n.disconnect()
    },
  }
}

/** o que se ouve de fora, conforme o sítio: [trânsito, corte do trânsito, pássaros, corte dos pássaros, casa] */
type Mistura = [number, number, number, number, number]
const MISTURAS: Record<string, Mistura> = {
  rua: [1, 9000, 0.6, 12000, 0],
  varanda: [0.9, 9000, 0.8, 12000, 0],
  patio: [0.42, 2600, 1, 12000, 0],
  marquise: [0.3, 1400, 0.35, 3000, 0.6],
  garagem: [0.3, 800, 0.1, 1800, 0.85],
  dentro: [0.16, 550, 0.08, 2000, 1],
}

export function Ambiente() {
  const grafo = useRef<Grafo | null>(null)
  const scene = useThree((s) => s.scene)
  const S = useRef({
    // passos
    px: NaN,
    pz: NaN,
    andado: 0,
    vel: 0,
    nPassos: 0,
    piso: '' as string,
    // a cada 0,1 s (o que é mais pesado)
    lento: 0,
    agendado: 0,
    // a TV
    ecra: null as THREE.Object3D | null,
    procurar: 0,
    tentativas: 0,
    tvLigada: false,
    // o Simão
    simaoX: NaN,
    simaoZ: NaN,
    simaoMexeu: -1e9,
    proxLatido: 30,
    lugar: '',
    /** quanto é de noite (tempo.ts), de 0,1 em 0,1 s */
    noite: 0,
  })

  useEffect(() => {
    montarTapaSom()
    const larga = aoArrancar((c) => {
      grafo.current?.parar()
      grafo.current = montar(c)
    })
    // o que as personagens dizem também se ouve: o Simão ladra, choraminga e arranha a porta; golo na TV
    const ouvir = (quem: string, texto: string) => {
      const G = grafo.current
      if (!G) return
      if (quem === 'Simão') {
        const n = (texto.match(/\bAu\b/g) ?? []).length
        if (n) cao((c, out, t) => latir(c, out, t, n))
        if (/Hmm/.test(texto)) cao((c, out, t) => (ganir(c, out, t, 0.8), ganir(c, out, t + 1.1, 0.6)))
        if (/arranha/.test(texto)) cao((c, out, t) => arranhar(c, out, t))
      } else if (quem === 'Rei Soneca' && /golo/i.test(texto) && S.current.tvLigada) G.tv.som.golo()
    }
    AO_DIZER.add(ouvir)
    if (import.meta.env.DEV) void import('./somGravar').then((m) => m.expor(() => grafo.current, () => S.current))
    return () => {
      larga()
      AO_DIZER.delete(ouvir)
      grafo.current?.parar()
      grafo.current = null
    }
  }, [])

  /** um som do Simão, de onde ele está (com as paredes pelo meio) */
  const cao = (f: (c: AudioContext, out: AudioNode, t: number) => void) => {
    const G = grafo.current
    const p = meio(COLISAO_SIMAO)
    if (!G || !p || SOM.mudo) return
    const c = G.c
    const src = posicional(c, [p.x, 0.35, p.z], 1.5)
    const a = abafamento(oclusao(OUVIDO.x, OUVIDO.z, p.x, p.z))
    src.lp.frequency.value = a.corte
    src.g.gain.value = 0.85 * a.ganho
    f(c, src.entrada, c.currentTime + 0.02)
    setTimeout(() => src.pan.disconnect(), 4000)
  }

  const fwd = useMemo(() => new THREE.Vector3(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }, dtCru) => {
    const dt = Math.min(dtCru, 0.1)
    const s = S.current
    OUVIDO.x = JOGADOR.pos.x
    OUVIDO.z = JOGADOR.pos.z
    const G = grafo.current
    const agora = clock.elapsedTime

    // ---- passos ----
    const x = JOGADOR.corpo.x
    const z = JOGADOR.corpo.y
    const d = Math.hypot(x - s.px, z - s.pz)
    s.px = x
    s.pz = z
    if (!(d < 0.6)) {
      // primeiro frame, ou um salto (teleporte): não é andar
      s.andado = 0
    } else {
      s.vel += (d / Math.max(dt, 1e-3) - s.vel) * Math.min(1, dt * 8)
      s.andado += d
      // a passada cresce com a velocidade (a correr, passos mais largos e mais fortes)
      const passada = 0.56 + 0.26 * THREE.MathUtils.clamp((s.vel - 1.2) / 1.8, 0, 1)
      if (s.vel < 0.3) s.andado = Math.min(s.andado, passada * 0.6)
      else if (s.andado >= passada) {
        s.andado -= passada
        s.nPassos++
        const sup = superficie(x, z, JOGADOR.pe)
        s.piso = sup
        if (G && !SOM.mudo) passo(G.c, G.passos, G.c.currentTime + 0.01, sup, THREE.MathUtils.clamp((s.vel - 0.4) / 2.2, 0.25, 1))
      }
    }
    if (!G) return
    const c = G.c
    const t = c.currentTime

    // ---- quem ouve: a câmara (o panner sabe o que fica à esquerda e à direita) ----
    const L = c.listener
    camera.getWorldDirection(fwd)
    porEm(L, camera.position.x, camera.position.y, camera.position.z)
    if (L.forwardX) {
      L.forwardX.value = fwd.x
      L.forwardY.value = fwd.y
      L.forwardZ.value = fwd.z
      L.upX.value = 0
      L.upY.value = 1
      L.upZ.value = 0
    } else L.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0)

    // ---- a TV está ligada? (a bola aparece no ecrã quando o Soneca está a ver) ----
    s.procurar -= dt
    if (!s.ecra && s.procurar <= 0 && s.tentativas < 30) {
      s.procurar = 1
      s.tentativas++
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (s.ecra || !m.isMesh || Array.isArray(m.material) || !(m.material as THREE.MeshStandardMaterial).emissiveMap) return
        if (m.getWorldPosition(v).distanceTo(TV_ECRA) < 0.08) s.ecra = m
      })
    }
    let liga = !!s.ecra
    for (let o: THREE.Object3D | null = s.ecra; o && liga; o = o.parent) liga = o.visible
    s.tvLigada = liga

    // ---- as camadas (a cada 0,1 s) ----
    s.lento -= dt
    if (s.lento <= 0) {
      s.lento = 0.1
      const div = divisaoEm(JOGADOR.pos.x, JOGADOR.pos.z)
      const lugar = JOGADOR.pe > 2.5 ? 'varanda' : !div ? 'rua' : div.exterior ? 'patio' : div.id === 'marquise' ? 'marquise' : div.id === 'garagem' || div.id === 'arrumos' ? 'garagem' : 'dentro'
      s.lugar = div && !div.exterior ? div.id : lugar
      const m = [...MISTURAS[lugar]] as Mistura
      // com a porta da rua (ou a da cozinha) aberta, entra mais de fora, sobretudo perto dela
      const perto = (x0: number, z0: number) => THREE.MathUtils.clamp(1 - Math.hypot(JOGADOR.pos.x - x0, JOGADOR.pos.z - z0) / 5, 0, 1)
      if (lugar === 'dentro' && COLISAO_PORTA_ENTRADA[4] > 50) {
        const k = perto(4.05, 9.9)
        m[0] += 0.45 * k
        m[1] += 3000 * k
        m[2] += 0.25 * k
      }
      if (lugar === 'dentro' && COLISOES_PORTA_COZINHA[1][4] > 50) {
        const k = perto(2.9, 0.7)
        m[0] += 0.15 * k
        m[2] += 0.6 * k
        m[3] += 6000 * k
      }
      // de noite: menos trânsito, nada de pássaros e os grilos no lugar deles (com o mesmo filtro, vêm de fora)
      const noite = escuro()
      s.noite = noite
      G.fora.g.gain.setTargetAtTime(0.5 * m[0] * (1 - 0.6 * noite), t, 0.35)
      G.fora.lp.frequency.setTargetAtTime(m[1], t, 0.35)
      G.aves.g.gain.setTargetAtTime(0.9 * m[2] * (1 - noite), t, 0.35)
      G.aves.lp.frequency.setTargetAtTime(m[3], t, 0.35)
      G.grilos.g.gain.setTargetAtTime(0.75 * m[2] * noite, t, 0.5)
      G.grilos.lp.frequency.setTargetAtTime(m[3], t, 0.35)
      G.ronco.g.gain.setTargetAtTime(VIDA.personaije.dorme ? 0.5 * paredes(G.ronco, t) : 0, t, 0.2)
      G.dentro.g.gain.setTargetAtTime(0.3 * m[4], t, 0.5)
      // as fontes com sítio, pelas paredes
      G.frigo.g.gain.setTargetAtTime(0.35 * paredes(G.frigo, t), t, 0.15)
      G.tv.g.gain.setTargetAtTime(liga ? 0.85 * paredes(G.tv, t) : 0, t, liga ? 0.15 : 0.05)
      G.radio.g.gain.setTargetAtTime(ESTADO_RADIO.ligado ? 0.45 * paredes(G.radio, t) : 0, t, 0.06)
      atualizarVozes()
    }

    // ---- o que vai acontecendo (marcado uns segundos à frente) ----
    if (t >= s.agendado - 1) {
      s.agendado = t + 2
      // (de noite passa um carro de longe a longe)
      const antes = G.carros.t
      agendarCarros(c, G.fora.entrada, t, t + 2, G.carros)
      if (G.carros.t !== antes && s.noite > 0.5) G.carros.t += s.noite * (15 + Math.random() * 25)
      if (s.noite < 0.98) agendarPassaros(c, G.aves.entrada, t, t + 2, G.passaros)
      if (s.noite > 0.02) agendarGrilos(c, G.grilos.entrada, t, t + 2, G.grilosT)
      // o Personaije a dormir: um ronco a cada 3,5 s, mais ou menos
      if (VIDA.personaije.dorme && !SOM.mudo) {
        if (G.roncoT < t) G.roncoT = t + 0.3
        while (G.roncoT < t + 2) {
          ressonar(c, G.ronco.entrada, G.roncoT, 0.8 + Math.random() * 0.3)
          G.roncoT += 3.3 + Math.random() * 0.8
        }
      }
      G.tv.som.agendar(t, t + 2)
    }

    // ---- o Simão ladra de vez em quando (se andar por aí acordado) ----
    const p = meio(COLISAO_SIMAO)
    if (p) {
      if (Math.hypot(p.x - s.simaoX, p.z - s.simaoZ) > 0.05) s.simaoMexeu = agora
      s.simaoX = p.x
      s.simaoZ = p.z
      if (agora > s.proxLatido) {
        s.proxLatido = agora + 35 + Math.random() * 55
        if (agora - s.simaoMexeu < 25) cao((cc, out, tt) => latir(cc, out, tt, 1 + Math.floor(Math.random() * 3), 0.8))
      }
    }
  })

  return <Radio />
}

/** o rádio pequeno em cima da arca da garagem (E liga e desliga) */
function Radio() {
  const grupo = useRef<THREE.Group>(null)
  const luz = useRef<THREE.MeshStandardMaterial>(null)
  const m = useMemo(
    () => ({
      caixa: new THREE.MeshStandardMaterial({ color: '#6b2a22', roughness: 0.55 }),
      grelha: new THREE.MeshStandardMaterial({ color: '#2a2624', roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.3, metalness: 0.8 }),
    }),
    [],
  )
  useInterativo(grupo, () => ({
    nome: ESTADO_RADIO.ligado ? 'Desligar o rádio' : 'Ligar o rádio',
    fazer: () => {
      ESTADO_RADIO.ligado = !ESTADO_RADIO.ligado
      if (luz.current) luz.current.emissiveIntensity = ESTADO_RADIO.ligado ? 0.25 : 0
    },
  }))
  // frente virada para dentro da garagem (+x)
  return (
    <group ref={grupo} position={RADIO}>
      <mesh position={[0, 0.085, 0]} material={m.caixa} castShadow>
        <boxGeometry args={[0.11, 0.17, 0.3]} />
      </mesh>
      <mesh position={[0.056, 0.085, -0.055]} material={m.grelha}>
        <boxGeometry args={[0.004, 0.12, 0.15]} />
      </mesh>
      <mesh position={[0.056, 0.12, 0.085]}>
        <boxGeometry args={[0.004, 0.035, 0.1]} />
        <meshStandardMaterial ref={luz} attach="material" color="#d8c79a" roughness={0.4} emissive="#ffcc66" emissiveIntensity={0.25} />
      </mesh>
      {[0.05, 0.12].map((dz) => (
        <mesh key={dz} position={[0.062, 0.055, dz]} rotation-z={Math.PI / 2} material={m.metal}>
          <cylinderGeometry args={[0.012, 0.012, 0.014, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, 0.13]} material={m.grelha}>
        <boxGeometry args={[0.03, 0.02, 0.05]} />
      </mesh>
      {/* a antena, inclinada */}
      <mesh position={[-0.02, 0.36, 0.09]} rotation-x={-0.35} material={m.metal}>
        <cylinderGeometry args={[0.003, 0.003, 0.34, 6]} />
      </mesh>
    </group>
  )
}

// ---------- o altifalante no canto (fora do Canvas) ----------
export function BotaoSom() {
  const som = useSom()
  const calado = som.mudo || som.volume < 0.01
  const nome = calado ? 'Ligar o som' : 'Tirar o som'
  return (
    <div className="som" onPointerDown={(e) => e.stopPropagation()}>
      <button
        className="som-botao"
        aria-pressed={calado}
        aria-label={nome}
        title={`${nome} (M)`}
        onClick={(e) => {
          alternarMudo()
          // (sem foco, o espaço e o enter não voltam a carregar no botão a meio do jogo)
          e.currentTarget.blur()
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          {calado ? (
            <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
          ) : (
            <>
              <path d="M16 9a4 4 0 0 1 0 6" />
              {som.volume > 0.5 && <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />}
            </>
          )}
        </svg>
      </button>
      <input
        className="som-volume"
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round((som.mudo ? 0 : som.volume) * 100)}
        aria-label="Volume"
        onChange={(e) => porVolume(Number(e.target.value) / 100)}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  )
}
