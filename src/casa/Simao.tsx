// O Don Simão cá em casa: o cão salsicha do Soneca, feito a partir das fotos dele (scripts/simao). Tem a vida dele:
// dorme na casota de tecido ao lado do frigorífico, passeia e fareja, deita-se nos cantinhos de que gosta. Na barra de
// ações (F) chama-se ("Chamar o Simão"; às vezes faz-se de surdo à primeira), manda-se sentar ou ir para a casota.
// Chamado ou com festinhas (mira + E) segue quem joga pela casa, mas não abre portas: se lha fecharem, arranha-a e
// choraminga. Ignorado um bocado, vai à vida dele. Não tapa o corredor: quem vem contra ele, ele chega-se para o lado.
// A animação é feita aqui, osso a osso: as rotações são dadas nos eixos do cão (x para a frente, y para cima, z para a
// direita dele) como se os pais estivessem em repouso, e convertem-se para o espaço de cada osso.
// ?simao=0 tira-o de casa; ?simao=acordado começa já fora da casota.
import { useFrame, useLoader } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as clonarComEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { useAcoes } from './acoes'
import { emitir } from './eventos'
import { dizer } from './fala'
import { useInterativo } from './interacao'
import { angulo, caixaNPC, texturaSombra } from './npc'
import { OCUPANTES, portaAberta } from './portas'
import { JOGADOR, SOU_SONECA } from './quemJoga'

const BASE = import.meta.env.BASE_URL
const NOME = 'Simão'
const q = new URLSearchParams(location.search)
const INICIO = q.get('simao')

/** quem joga, nas falas dele para o cão */
const EU = SOU_SONECA ? 'Rei Soneca' : 'Tu'
const escolher = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
type Pose = 'pe' | 'sentar' | 'deitar' | 'farejar'

/** as paredes e os móveis (main.tsx põe aqui as caixas de colisão): para ele saber para onde se pode chegar */
export const PAREDES_SIMAO: { caixas: readonly (readonly number[])[] } = { caixas: [] }
function bateParede(x: number, z: number) {
  for (const c of PAREDES_SIMAO.caixas) {
    if (c === COLISAO_SIMAO || (c[4] ?? -1) > 0.3) continue
    const px = Math.max(c[0], Math.min(x, c[2]))
    const pz = Math.max(c[1], Math.min(z, c[3]))
    if ((x - px) ** 2 + (z - pz) ** 2 < 0.16 * 0.16) return true
  }
  return false
}

/** caixa de colisão dele para o jogador (mexe-se com ele) */
export const COLISAO_SIMAO: number[] = [0, 0, 0, 0, 100, 101]

/** a casota de tecido, encostada aos armários, à esquerda do frigorífico, com a porta virada para a cozinha (-z) */
const CASOTA = { x: 2.66, z: 3.92, larg: 0.56, fundo: 0.5, alt: 0.5 }
export const COLISAO_CASOTA = [CASOTA.x - CASOTA.larg / 2, CASOTA.z - CASOTA.fundo / 2, CASOTA.x + CASOTA.larg / 2, CASOTA.z + CASOTA.fundo / 2, -1, CASOTA.alt]

// ---------------------------------------------------------------------------------------------------------------
// caminhos: pontos livres no chão e as passagens entre eles (com o nome da porta, se houver uma pelo meio)
type No = { x: number; z: number }
const NOS: Record<string, No> = {
  casota: { x: CASOTA.x, z: CASOTA.z - 0.02 },
  c_casota: { x: 2.62, z: 3.2 },
  c_meio: { x: 2.1, z: 2.4 },
  c_placa: { x: 2.45, z: 1.7 },
  c_mesa: { x: 1.75, z: 3.15 },
  c_fundo: { x: 1.6, z: 3.92 },
  c_porta: { x: 3.2, z: 1.55 },
  r_cozinha: { x: 4.05, z: 1.55 },
  r_meio: { x: 4.45, z: 2.7 },
  r_fundo: { x: 4.7, z: 3.94 },
  r_sala: { x: 4.45, z: 4.45 },
  s_porta: { x: 4.3, z: 5.6 },
  s_cadeirao: { x: 3.42, z: 6.5 },
  s_tv: { x: 5.0, z: 6.25 },
  s_janela: { x: 5.1, z: 8.7 },
  s_entrada: { x: 3.3, z: 9.2 },
  s_sofa: { x: 3.3, z: 7.3 },
  h_meio: { x: 5.95, z: 4.3 },
  h_fundo: { x: 6.79, z: 4.3 },
  q_porta: { x: 7.6, z: 4.4 },
  q_pc: { x: 8.75, z: 3.35 },
  m_porta: { x: 6.79, z: 6.2 },
}
const LIGACOES: [string, string, string?][] = [
  ['casota', 'c_casota'],
  ['c_casota', 'c_meio'],
  ['c_casota', 'c_mesa'],
  ['c_meio', 'c_placa'],
  ['c_meio', 'c_mesa'],
  ['c_mesa', 'c_fundo'],
  ['c_meio', 'c_porta'],
  ['c_placa', 'c_porta'],
  ['c_porta', 'r_cozinha', 'cozinha'],
  ['r_cozinha', 'r_meio'],
  ['r_meio', 'r_fundo'],
  ['r_fundo', 'r_sala'],
  ['r_sala', 's_porta', 'sala'],
  ['s_porta', 's_cadeirao'],
  ['s_porta', 's_tv'],
  ['s_tv', 's_janela'],
  ['s_cadeirao', 's_sofa'],
  ['s_sofa', 's_entrada'],
  ['s_janela', 's_entrada'],
  ['r_fundo', 'h_meio', 'separação'],
  ['h_meio', 'h_fundo'],
  ['h_fundo', 'q_porta', 'quarto do Soneca'],
  ['q_porta', 'q_pc'],
  ['h_fundo', 'm_porta', 'quarto da mãe'],
]
/** pontos de passagem (corredores, portas): não é sítio para ficar */
const PASSAGEM = new Set(['c_porta', 'r_cozinha', 'r_meio', 'r_fundo', 'r_sala', 's_porta', 'h_meio', 'h_fundo', 'q_porta', 'm_porta'])
/** onde gosta de se deitar */
const CANTINHOS = ['c_fundo', 'c_mesa', 's_janela', 's_tv', 's_sofa', 's_entrada', 'q_pc']
const VIZINHOS: Record<string, { para: string; porta?: string; d: number }[]> = {}
for (const [a, b, porta] of LIGACOES) {
  const d = Math.hypot(NOS[a].x - NOS[b].x, NOS[a].z - NOS[b].z)
  ;(VIZINHOS[a] ??= []).push({ para: b, porta, d })
  ;(VIZINHOS[b] ??= []).push({ para: a, porta, d })
}
/** distâncias pelos caminhos de `de` a todos os pontos onde se chega sem passar portas fechadas */
function alcance(de: string) {
  const dist: Record<string, number> = { [de]: 0 }
  const veio: Record<string, string> = {}
  const fila = [de]
  while (fila.length) {
    fila.sort((a, b) => dist[a] - dist[b])
    const n = fila.shift()!
    for (const v of VIZINHOS[n] ?? []) {
      if (v.porta && !portaAberta(v.porta)) continue
      const d = dist[n] + v.d
      if (d < (dist[v.para] ?? Infinity)) {
        dist[v.para] = d
        veio[v.para] = n
        fila.push(v.para)
      }
    }
  }
  return { dist, veio }
}
function caminho(de: string, para: string) {
  const { veio } = alcance(de)
  if (de !== para && !veio[para]) return null
  const r = [para]
  while (r[0] !== de) r.unshift(veio[r[0]])
  return r
}
const maisPerto = (x: number, z: number, entre: string[]) =>
  entre.reduce((m, n) => (Math.hypot(NOS[n].x - x, NOS[n].z - z) < Math.hypot(NOS[m].x - x, NOS[m].z - z) ? n : m), entre[0])
/** a primeira porta fechada no caminho (ignorando as portas) de `de` a `para` */
function portaFechadaAte(de: string, para: string) {
  const dist: Record<string, number> = { [de]: 0 }
  const veio: Record<string, { n: string; porta?: string }> = {}
  const fila = [de]
  while (fila.length) {
    fila.sort((a, b) => dist[a] - dist[b])
    const n = fila.shift()!
    for (const v of VIZINHOS[n] ?? []) {
      const d = dist[n] + v.d
      if (d < (dist[v.para] ?? Infinity)) {
        dist[v.para] = d
        veio[v.para] = { n, porta: v.porta }
        fila.push(v.para)
      }
    }
  }
  const r: { n: string; porta?: string }[] = []
  for (let n = para; n !== de && veio[n]; n = veio[n].n) r.unshift({ n: veio[n].n, porta: veio[n].porta })
  return r.find((p) => p.porta && !portaAberta(p.porta))
}

// ---------------------------------------------------------------------------------------------------------------
// o esqueleto: rotações nos eixos do cão (como se os pais estivessem em repouso)
const EIXO = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }
interface Osso {
  b: THREE.Bone
  q0: THREE.Quaternion
  p0: THREE.Vector3
  /** rotação do pai em repouso, no espaço do cão, e a inversa */
  pai: THREE.Quaternion
  paiInv: THREE.Quaternion
  /** onde fica a cabeça do osso em repouso, no espaço do cão */
  cabeca: THREE.Vector3
  /** a rotação desta frame (espaço do cão) */
  q: THREE.Quaternion
}
const qa = new THREE.Quaternion()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vDelta = new THREE.Vector3()

function montar(raiz: THREE.Object3D) {
  raiz.updateMatrixWorld(true)
  const inv = raiz.matrixWorld.clone().invert()
  const ossos: Record<string, Osso> = {}
  const m = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const esc = new THREE.Vector3()
  raiz.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return
    const b = o as THREE.Bone
    const pai = new THREE.Quaternion()
    m.multiplyMatrices(inv, b.parent!.matrixWorld).decompose(pos, pai, esc)
    const cab = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, b.matrixWorld))
    ossos[b.name] = { b, q0: b.quaternion.clone(), p0: b.position.clone(), pai, paiInv: pai.clone().invert(), cabeca: cab, q: new THREE.Quaternion() }
  })
  return ossos
}

// ---------------------------------------------------------------------------------------------------------------
type Modo = 'dormir' | 'ir' | 'parado' | 'porta' | 'festa'

export function Simao() {
  if (INICIO === '0') return null
  return (
    <Suspense fallback={null}>
      <Cao />
    </Suspense>
  )
}

function Cao() {
  const gltf = useLoader(GLTFLoader, BASE + 'models/simao-casa.glb')
  const raiz = useMemo(() => {
    const r = clonarComEsqueleto(gltf.scene)
    r.traverse((o) => {
      const mm = o as THREE.Mesh
      if (!mm.isMesh) return
      mm.castShadow = true
      mm.frustumCulled = false
      const mat = mm.material as THREE.MeshStandardMaterial
      mat.roughness = 0.82
      mat.metalness = 0
      mat.envMapIntensity = 0.6
    })
    return r
  }, [gltf])
  const ossos = useMemo(() => montar(raiz), [raiz])
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const sombra = useMemo(() => texturaSombra(), [])
  const acordado = INICIO === 'acordado'
  const S = useRef({
    modo: (acordado ? 'parado' : 'dormir') as Modo,
    x: acordado ? NOS.c_meio.x : NOS.casota.x,
    z: acordado ? NOS.c_meio.z : NOS.casota.z,
    yaw: Math.PI,
    v: 0,
    no: acordado ? 'c_meio' : 'casota',
    rota: [] as string[],
    /** há quanto tempo está no que está a fazer, e até quando (espera) */
    t: 0,
    espera: acordado ? 3 : 30 + Math.random() * 60,
    pose: 'pe' as Pose,
    /** ao chegar ao destino: a pose e quanto tempo fica (a vida dele) */
    chegada: { pose: 'pe' as Pose, espera: 5 },
    /** segundos que ainda tem vontade de andar atrás de quem joga (chamado ou com festinhas); a 0 vai à vida dele */
    interesse: 0,
    /** a seguir a uma vez que não ligou: a próxima chamada já resulta */
    preguica: 0,
    /** até voltar a vir dizer olá sozinho */
    ola: 20,
    /** "senta!": fica sentado este tempo */
    senta: 0,
    /** resposta dele a uma ordem, daqui a um bocadinho (para dar tempo a ler a fala de quem joga) */
    pendente: null as null | { t: number; f: () => void },
    porta: '',
    falas: 0,
    // pesos das poses e fases da animação
    wSentar: 0,
    wDeitar: acordado ? 0 : 1,
    wFarejar: 0,
    wArranhar: 0,
    passo: 0,
    lado: 0,
    cauda: 0,
    caudaVel: 3,
    caudaAmp: 0.15,
    orelha: 0,
    orelhaV: 0,
    yawAntes: Math.PI,
    olhar: new THREE.Vector2(),
    respira: 0,
    festa: 0,
    forcado: '' as string,
    forcaYaw: NaN,
  })
  const ocupante = useMemo(() => ({ x: S.current.x, z: S.current.z }), [])
  useEffect(() => {
    OCUPANTES.add(ocupante)
    if (import.meta.env.DEV)
      (window as unknown as { __simao: unknown }).__simao = {
        estado: S.current,
        /** congela uma pose para os testes: 'pe', 'sentar', 'deitar', 'farejar', 'andar', 'arranhar' ou '' */
        forcar: (p: string, yaw?: number) => {
          S.current.forcado = p
          S.current.forcaYaw = yaw ?? NaN
        },
        ir: (no: string) => irPara(no),
        chamar: () => chamar(),
      }
    return () => {
      OCUPANTES.delete(ocupante)
      COLISAO_SIMAO[4] = 100
    }
  }, [ocupante])

  const irPara = (no: string, pose: Pose = 'pe', espera = 4) => {
    const s = S.current
    const r = caminho(s.no, no)
    if (!r) return false
    s.rota = r.slice(1)
    s.modo = s.rota.length ? 'ir' : 'parado'
    s.chegada = { pose, espera }
    s.t = 0
    return true
  }
  /** a vida dele: dormir na casota, passear e farejar, deitar-se num cantinho ou sentar-se um bocado (nunca a meio
   *  do corredor, que é passagem) */
  const vida = () => {
    const s = S.current
    const alc = Object.keys(alcance(s.no).dist)
    const sitios = alc.filter((n) => n !== s.no && n !== 'casota' && !PASSAGEM.has(n))
    const cantinhos = sitios.filter((n) => CANTINHOS.includes(n))
    const r = Math.random() * 9
    if (r < 3 && alc.includes('casota') && s.no !== 'casota') irPara('casota')
    else if (r < 5 && cantinhos.length) irPara(escolher(cantinhos), 'deitar', 25 + Math.random() * 35)
    else if (r < 6 && !PASSAGEM.has(s.no)) {
      s.modo = 'parado'
      s.t = 0
      s.pose = 'sentar'
      s.espera = 6 + Math.random() * 6
    } else if (sitios.length) irPara(escolher(sitios), Math.random() < 0.6 ? 'farejar' : 'pe', 6 + Math.random() * 9)
    else irPara('casota')
  }
  /** daqui a nada (o tempo de ler o que quem joga disse) */
  const depois = (f: () => void, t = 0.9) => void (S.current.pendente = { t, f })

  /** "Simão! Anda cá!": vem para a beira de quem joga (às vezes faz-se de surdo à primeira) */
  const chamar = () => {
    const s = S.current
    dizer(EU, escolher(['Simããão! Anda cá!', 'Simão! Anda cá, rapaz!', '*assobia* Simão! Simão!']), 1.6)
    depois(() => {
      const d = JOGADOR.corpo
      if (Math.hypot(d.x - s.x, d.y - s.z) > 16) return
      const surdo = s.preguica <= 0 && Math.random() < (s.modo === 'dormir' ? 0.35 : 0.12)
      if (surdo) {
        s.preguica = 15
        emitir('simao-chamado', { veio: false })
        dizer(NOME, s.modo === 'dormir' ? '*abre um olho... e volta a dormir*' : '*finge que não ouviu*', 2.6)
        return
      }
      s.preguica = 0
      emitir('simao-chamado', { veio: true })
      s.interesse = Math.max(s.interesse, 40)
      s.senta = 0
      const dormia = s.modo === 'dormir'
      if (s.modo !== 'porta') {
        s.modo = 'parado'
        s.rota = []
        s.pose = 'pe'
        s.t = 0
        // a sair da casota ainda se espreguiça
        s.espera = dormia ? 1 : 0
      }
      dizer(NOME, dormia ? 'Au! *sai da casota a abanar o rabo*' : escolher(['Au! Au!', '*vem a correr, de orelhas a abanar*', 'Au!']), 2.4)
    })
  }
  const sentar = () => {
    const s = S.current
    dizer(EU, 'Simão, senta!', 1.4)
    depois(() => {
      if (Math.random() < 0.2) return void dizer(NOME, '*finge que não ouviu*', 2.4)
      if (s.modo === 'ir') {
        s.no = maisPerto(s.x, s.z, [s.no, s.rota[0]])
        s.rota = []
      }
      s.modo = 'parado'
      s.t = 0
      s.espera = 9
      s.senta = 9
      s.interesse = Math.max(s.interesse, 20)
      dizer(NOME, '*senta-se todo direitinho*', 2.4)
    })
  }
  const casota = () => {
    const s = S.current
    dizer(EU, 'Simão, casota!', 1.4)
    depois(() => {
      if (Math.random() < 0.3) return void dizer(NOME, '*olha para ti com cara de pena*', 2.6)
      s.interesse = 0
      s.senta = 0
      if (s.modo === 'ir') {
        s.no = maisPerto(s.x, s.z, [s.no, s.rota[0]])
        s.rota = []
      }
      if (irPara('casota')) dizer(NOME, '*vai de orelhas murchas para a casota*', 2.6)
      else dizer(NOME, '*não sabe como lá chegar*', 2.4)
    })
  }
  useAcoes(10, () => {
    const s = S.current
    const d = JOGADOR.corpo
    const perto = Math.hypot(d.x - s.x, d.y - s.z) < 5 && s.modo !== 'dormir' && s.modo !== 'porta'
    return [
      { nome: 'Chamar o Simão', fazer: chamar },
      ...(perto ? [{ nome: 'Mandar o Simão sentar', fazer: sentar }] : []),
      ...(s.modo !== 'dormir' && s.no !== 'casota' ? [{ nome: 'Mandar o Simão para a casota', fazer: casota }] : []),
    ]
  })

  useInterativo(alvoMira, () => ({
    nome: 'Fazer festinhas ao Simão',
    fazer: () => {
      const s = S.current
      s.modo = 'festa'
      s.t = 0
      s.festa = 4.5
      s.rota = []
      s.senta = 0
      // com festinhas fica com vontade de te seguir mais um bocado
      s.interesse = Math.min(Math.max(s.interesse, 0) + 35, 80)
      emitir('simao-festinha')
      dizer(NOME, ['*abana o rabo todo*', 'Au! *lambe-te a mão*', '*vira a barriga para cima... quase*', '*fecha os olhos de contente*'][s.falas++ % 4], 3)
    },
  }))

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    s.t += dt
    const d = { x: JOGADOR.corpo.x, z: JOGADOR.corpo.y }
    const dDono = Math.hypot(d.x - s.x, d.z - s.z)
    const donoAnda = JOGADOR.vel.length() > 0.2
    let vAlvo = 0
    let yawAlvo = s.yaw
    let pose: Pose = 'pe'

    if (s.pendente && (s.pendente.t -= dt) <= 0) {
      const f = s.pendente.f
      s.pendente = null
      f()
    }
    // o interesse vai-se gastando; ignorado tempo demais, vai à vida dele
    const seguia = s.interesse > 0
    if (s.modo !== 'festa') s.interesse = Math.max(0, s.interesse - dt)
    s.preguica = Math.max(0, s.preguica - dt)
    s.senta = Math.max(0, s.senta - dt)
    s.ola -= dt
    const segue = s.interesse > 0
    if (segue && SOU_SONECA && dDono < 4 && s.modo !== 'dormir') emitir('simao-segue', { dt })
    if (seguia && !segue && (s.modo === 'parado' || s.modo === 'ir')) {
      if (Math.random() < 0.6) dizer(NOME, escolher(['*boceja e vai à vida dele*', '*perde o interesse e vai cheirar outra coisa*', '*suspira e afasta-se*']), 2.6)
      s.modo = 'parado'
      if (s.rota.length) s.no = maisPerto(s.x, s.z, [s.no, s.rota[0]])
      s.rota = []
      s.t = 0
      s.espera = 1 + Math.random() * 2
      s.pose = 'pe'
    }

    // ---------- o que faz
    const alc = alcance(s.no)
    const noDono = maisPerto(d.x, d.z, Object.keys(NOS))
    const alcancaDono = noDono in alc.dist && Math.hypot(NOS[noDono].x - d.x, NOS[noDono].z - d.z) < 2.5
    if (s.modo === 'dormir') {
      pose = 'deitar'
      yawAlvo = Math.PI
      if (s.t > s.espera) {
        s.modo = 'parado'
        s.t = 0
        s.espera = 1.5
        s.pose = 'pe'
      }
    } else if (s.modo === 'festa') {
      s.festa -= dt
      pose = 'sentar'
      yawAlvo = Math.atan2(d.x - s.x, d.z - s.z)
      if (s.festa <= 0) {
        s.modo = 'parado'
        s.t = 0
        s.espera = 1
      }
    } else if (s.modo === 'porta') {
      // à porta fechada por onde quem joga foi: arranha e choraminga, e desiste ao fim de um bocado
      const n = NOS[s.no]
      yawAlvo = s.porta ? Math.atan2(d.x - n.x, d.z - n.z) : s.yaw
      pose = 'pe'
      // de vez em quando choraminga outra vez
      const vez = Math.floor(s.t / 3.2)
      if (vez > 0 && vez !== Math.floor((s.t - dt) / 3.2)) dizer(NOME, ['Hmmmm... hmmm...', '*arranha, arranha*', 'Au!'][vez % 3], 2.2)
      if (s.porta && portaAberta(s.porta)) {
        s.modo = 'parado'
        s.t = 0
        s.espera = 0
        s.porta = ''
      } else if (s.t > 7 || !segue) {
        s.modo = 'parado'
        s.t = 0
        s.espera = 2
        s.porta = ''
        s.interesse = 0
      }
    } else if (s.modo === 'ir') {
      const alvo = NOS[s.rota[0]]
      const dx = alvo.x - s.x
      const dz = alvo.z - s.z
      const dist = Math.hypot(dx, dz)
      yawAlvo = Math.atan2(dx, dz)
      const ultimo = s.rota.length === 1
      const pressa = segue && dDono > 3 ? 1.25 : 0.62
      vAlvo = ultimo ? Math.min(pressa, Math.sqrt(2 * 1.5 * Math.max(0, dist - 0.02))) : pressa
      vAlvo *= Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(angulo(yawAlvo - s.yaw)))))
      // a porta fechou-se-lhe à frente: fica a arranhá-la (se ia atrás de alguém) ou vai a outro lado
      const lig = VIZINHOS[s.no]?.find((v) => v.para === s.rota[0])
      if (segue && dDono < 0.75 && s.rota.length <= 2) {
        // já está ao pé de quem joga: não vai até ao ponto onde ele está (ficava-lhe em cima)
        s.no = maisPerto(s.x, s.z, [s.no, s.rota[0]])
        s.rota = []
        s.modo = 'parado'
        s.t = 0
        s.espera = 2
        s.pose = 'pe'
        vAlvo = 0
      } else if (lig?.porta && !portaAberta(lig.porta)) {
        s.rota = []
        vAlvo = 0
        s.t = 0
        if (segue) {
          s.modo = 'porta'
          s.porta = lig.porta
          dizer(NOME, '*arranha a porta* Hmmmm...', 2.5)
        } else {
          s.modo = 'parado'
          s.espera = 0.5
        }
      } else if (dist < (ultimo ? 0.05 : 0.22)) {
        s.no = s.rota.shift()!
        if (!s.rota.length) {
          s.t = 0
          if (s.no === 'casota' && !segue) {
            s.modo = 'dormir'
            s.espera = 40 + Math.random() * 80
          } else {
            s.modo = 'parado'
            s.pose = s.chegada.pose
            s.espera = s.chegada.espera
          }
          if (s.porta && !portaAberta(s.porta)) {
            s.modo = 'porta'
            dizer(NOME, '*arranha a porta* Hmmmm...', 2.5)
          } else s.porta = ''
        }
      }
    } else {
      // parado num ponto
      pose = s.pose
      if (segue && dDono < 3) {
        yawAlvo = Math.atan2(d.x - s.x, d.z - s.z)
        pose = s.t > 2.5 ? 'sentar' : 'pe'
        if (s.t > 25 && !donoAnda) pose = 'deitar'
      }
      if (s.senta > 0) {
        pose = 'sentar'
        yawAlvo = Math.atan2(d.x - s.x, d.z - s.z)
      }
      // às vezes vem dizer olá sozinho a quem passa
      if (!segue && s.ola <= 0 && dDono < 2.2 && s.t > 1.5) {
        s.ola = 50 + Math.random() * 40
        if (Math.random() < 0.3) {
          s.interesse = 10 + Math.random() * 8
          s.espera = 0
          dizer(NOME, escolher(['Au!', '*vem cheirar-te os sapatos*', '*abana o rabo*']), 2.2)
        }
      }
      if (s.t > s.espera && s.senta <= 0) {
        s.t = 0
        s.espera = 0.8
        if (segue) {
          if (alcancaDono) {
            // segue quem joga: vai para o ponto mais perto dele (se ainda não estiver lá)
            if (noDono !== s.no && dDono > 1.1 && Math.hypot(NOS[s.no].x - d.x, NOS[s.no].z - d.z) > 1.3) irPara(noDono, 'pe', 0.8)
          } else {
            // quem joga foi-se por uma porta fechada: vai lá arranhar
            const fechada = dDono < 12 ? portaFechadaAte(s.no, noDono) : undefined
            if (fechada && fechada.n !== s.no && irPara(fechada.n, 'pe', 0.8)) s.porta = fechada.porta!
            else if (fechada && fechada.n === s.no) {
              s.modo = 'porta'
              s.porta = fechada.porta!
              s.t = 0
              dizer(NOME, '*arranha a porta* Hmmmm...', 2.5)
            }
          }
        } else vida()
      }
    }
    if (s.forcado) {
      vAlvo = s.forcado === 'andar' ? 0.62 : 0
      pose = (['sentar', 'deitar', 'farejar'].includes(s.forcado) ? s.forcado : 'pe') as Pose
      if (!Number.isNaN(s.forcaYaw)) yawAlvo = s.forcaYaw
    }

    // ---------- dá passagem: quem joga a vir contra ele, chega-se para o lado (onde houver chão livre)
    s.lado = 0
    if (dDono < 0.65 && s.modo !== 'dormir' && s.modo !== 'festa' && !s.forcado) {
      const vx = JOGADOR.vel.x
      const vz = JOGADOR.vel.y
      const vj = Math.hypot(vx, vz)
      // para longe de quem joga; se ele anda, de lado em relação ao caminho dele
      let ax = (s.x - d.x) / Math.max(dDono, 1e-3)
      let az = (s.z - d.z) / Math.max(dDono, 1e-3)
      if (vj > 0.3) {
        const lx = -vz / vj
        const lz = vx / vj
        const sinal = lx * ax + lz * az >= 0 ? 1 : -1
        ax = lx * sinal * 0.8 + ax * 0.2
        az = lz * sinal * 0.8 + az * 0.2
      }
      const passo = 1.1 * dt * (1 - dDono / 0.65) * 2
      for (const [cx, cz] of [[ax, az], [-az, ax], [az, -ax]]) {
        const nx = s.x + cx * passo
        const nz = s.z + cz * passo
        if (!bateParede(nx, nz)) {
          s.x = nx
          s.z = nz
          s.lado = 0.7
          if (s.modo === 'parado') s.pose = 'pe'
          break
        }
      }
    }

    // ---------- mexer-se
    s.v += THREE.MathUtils.clamp(vAlvo - s.v, -2.5 * dt, 1.8 * dt)
    if (s.v > 0.001 && s.modo === 'ir' && !s.forcado) {
      const alvo = NOS[s.rota[0]]
      va.set(alvo.x - s.x, 0, alvo.z - s.z)
      const dist = va.length()
      if (dist > 1e-4) {
        const k = Math.min(dist, s.v * dt) / dist
        s.x += va.x * k
        s.z += va.z * k
      }
    }
    if (s.modo === 'dormir' && !s.forcado) {
      s.x = THREE.MathUtils.damp(s.x, NOS.casota.x, 6, dt)
      s.z = THREE.MathUtils.damp(s.z, NOS.casota.z, 6, dt)
    }
    const erro = angulo(yawAlvo - s.yaw)
    s.yaw += THREE.MathUtils.clamp(erro, -4.5 * dt, 4.5 * dt)
    const vira = Math.abs(erro) > 0.15 && s.v < 0.1 ? 0.35 : 0

    // ---------- pesos das poses
    const ir = (w: number, alvo: number, vel: number) => w + THREE.MathUtils.clamp(alvo - w, -vel * dt, vel * dt)
    s.wSentar = ir(s.wSentar, pose === 'sentar' ? 1 : 0, 1.8)
    s.wDeitar = ir(s.wDeitar, pose === 'deitar' ? 1 : 0, 1.1)
    s.wFarejar = ir(s.wFarejar, pose === 'farejar' ? 1 : 0, 2)
    s.wArranhar = ir(s.wArranhar, s.modo === 'porta' || s.forcado === 'arranhar' ? 1 : 0, 3)
    const andar = THREE.MathUtils.clamp((s.v + s.lado) / 0.62, 0, 1.6)
    const anda = Math.max(Math.min(1, andar), vira)
    // patas: ~4 passos por metro (o passo do cão é curto), a rodar no sítio também mexem
    s.passo += dt * ((s.v + s.lado) * 4.2 + vira * 2.2)
    const feliz = s.modo === 'festa' ? 1 : dDono < 2.5 && s.modo !== 'dormir' ? 0.6 : s.modo === 'dormir' ? 0 : 0.25
    s.caudaVel = THREE.MathUtils.damp(s.caudaVel, 3 + feliz * 11, 3, dt)
    s.caudaAmp = THREE.MathUtils.damp(s.caudaAmp, 0.08 + feliz * 0.5, 3, dt)
    s.cauda += dt * s.caudaVel
    s.respira += dt * (s.wDeitar > 0.5 ? 1.6 : 2.6)

    // cabeça: para o dono se estiver perto e à frente; a andar olha para o caminho
    const fx = Math.sin(s.yaw)
    const fz = Math.cos(s.yaw)
    const off = angulo(Math.atan2(d.x - s.x, d.z - s.z) - s.yaw)
    const olhaDono = dDono < 4 && Math.abs(off) < 1.9 && s.v < 0.4 && s.modo !== 'dormir'
    const altOlhos = 0.33 - 0.06 * s.wDeitar
    const altDono = SOU_SONECA ? JOGADOR.olhos : 1.62
    s.olhar.x = THREE.MathUtils.damp(s.olhar.x, olhaDono ? THREE.MathUtils.clamp(off, -1.1, 1.1) : 0, 5, dt)
    s.olhar.y = THREE.MathUtils.damp(s.olhar.y, olhaDono ? THREE.MathUtils.clamp(Math.atan2(altDono - altOlhos, Math.max(dDono, 0.3)), -0.4, 0.75) : 0, 5, dt)
    // orelhas com mola: abanam com as viragens e com os passos
    const vYaw = angulo(s.yaw - s.yawAntes) / Math.max(dt, 1e-4)
    s.yawAntes = s.yaw
    s.orelhaV += (-s.orelha * 90 - s.orelhaV * 7 + vYaw * 3 + Math.sin(s.passo * Math.PI * 2) * s.v * 40) * dt
    s.orelha += s.orelhaV * dt

    // ---------- pose dos ossos
    for (const k in ossos) ossos[k].q.identity()
    const rod = (n: string, eixo: keyof typeof EIXO, a: number) => {
      const o = ossos[n]
      if (o && a) o.q.premultiply(qa.setFromAxisAngle(EIXO[eixo], a))
    }
    const t = s.passo * Math.PI * 2
    // andar: sequência lateral (TE, FE, TD, FD); cada pata vai para a frente (rotZ+) e dobra-se no ar
    const pata = (fase: number, frente: boolean, lado: 'E' | 'D') => {
      const f = t + fase * Math.PI * 2
      const amp = 0.34 * anda * (1 - s.wSentar) * (1 - s.wDeitar)
      const ar = Math.max(0, Math.cos(f)) ** 1.5 * anda * (1 - s.wSentar) * (1 - s.wDeitar)
      if (frente) {
        rod('ombro' + lado, 'z', amp * Math.sin(f))
        rod('braco' + lado, 'z', -0.35 * ar)
        rod('mao' + lado, 'z', -1.0 * ar)
      } else {
        rod('coxa' + lado, 'z', amp * 0.9 * Math.sin(f))
        rod('perna' + lado, 'z', -0.55 * ar)
        rod('pe' + lado, 'z', 0.75 * ar)
      }
    }
    pata(0, false, 'E')
    pata(0.25, true, 'E')
    pata(0.5, false, 'D')
    pata(0.75, true, 'D')
    // o tronco balança um nada com os passos
    const bal = Math.sin(t * 2) * anda
    rod('peito', 'x', 0.03 * Math.sin(t) * anda)
    rod('anca', 'x', -0.03 * Math.sin(t) * anda)
    rod('lombo', 'y', 0.04 * Math.sin(t) * anda)
    // respirar
    rod('peito', 'z', 0.012 * Math.sin(s.respira))

    // sentar: o tronco roda à volta dos ombros (o rabo desce até ao chão), as patas da frente ficam direitas
    const ws = THREE.MathUtils.smoothstep(s.wSentar, 0, 1) * (1 - s.wDeitar)
    const SENTA = 0.52
    const rotRaiz = new THREE.Quaternion()
    const pivo = va.set(0.09, 0.215, 0)
    const delta = vDelta.set(0, 0, 0)
    if (ws > 0) {
      qa.setFromAxisAngle(EIXO.z, SENTA * ws)
      rotRaiz.premultiply(qa)
      for (const l of ['E', 'D']) {
        rod('ombro' + l, 'z', -SENTA * ws)
        rod('coxa' + l, 'z', 1.15 * ws)
        rod('perna' + l, 'z', -2.0 * ws)
        rod('pe' + l, 'z', 0.55 * ws)
      }
      rod('pescoco', 'z', -SENTA * 0.75 * ws)
      rod('cauda1', 'z', -0.9 * ws)
    }
    // deitar (esfinge): o corpo desce até à barriga no chão, as patas da frente estendem-se, as de trás dobram por baixo
    const wd = THREE.MathUtils.smoothstep(s.wDeitar, 0, 1)
    if (wd > 0) {
      delta.y -= 0.105 * wd
      for (const l of ['E', 'D']) {
        rod('ombro' + l, 'z', -0.75 * wd)
        rod('braco' + l, 'z', 2.15 * wd)
        rod('mao' + l, 'z', -1.0 * wd)
        rod('coxa' + l, 'z', 1.0 * wd)
        rod('perna' + l, 'z', -2.1 * wd)
        rod('pe' + l, 'z', 1.1 * wd)
      }
      rod('pescoco', 'z', -0.3 * wd)
      rod('cabeca', 'z', -0.15 * wd * (s.modo === 'dormir' ? 1 : 0.3))
      rod('cauda1', 'z', -0.8 * wd)
    }
    // farejar: pescoço e cabeça para o chão, a abanar devagar
    const wf = s.wFarejar * (1 - ws) * (1 - wd)
    if (wf > 0) {
      rod('pescoco', 'z', -0.75 * wf)
      rod('cabeca', 'z', -0.35 * wf)
      rod('cabeca', 'y', 0.25 * Math.sin(s.t * 1.7) * wf)
    }
    // arranhar a porta: em pé, as patas da frente alternam a raspar
    const wa = s.wArranhar * (1 - ws) * (1 - wd)
    if (wa > 0) {
      const r1 = Math.max(0, Math.sin(s.t * 9))
      const r2 = Math.max(0, Math.sin(s.t * 9 + Math.PI))
      rod('ombroE', 'z', (0.9 * r1 + 0.2) * wa)
      rod('maoE', 'z', -0.8 * r1 * wa)
      rod('ombroD', 'z', (0.9 * r2 + 0.2) * wa)
      rod('maoD', 'z', -0.8 * r2 * wa)
      rod('pescoco', 'z', -0.2 * wa)
    }
    // cabeça a olhar
    rod('pescoco', 'y', s.olhar.x * 0.4)
    rod('cabeca', 'y', s.olhar.x * 0.6)
    rod('pescoco', 'z', s.olhar.y * 0.45)
    rod('cabeca', 'z', s.olhar.y * 0.4 + (s.modo === 'festa' ? 0.12 * Math.sin(s.t * 3) : 0))
    // orelhas (a esquerda está do lado -z: para fora é rotX+)
    const oa = THREE.MathUtils.clamp(s.orelha, -0.5, 0.5)
    rod('orelhaE', 'x', 0.12 + oa + 0.15 * wd)
    rod('orelhaD', 'x', -0.12 + oa - 0.15 * wd)
    // cauda: abana de lado a lado (mais quando está contente)
    const w1 = Math.sin(s.cauda) * s.caudaAmp
    rod('cauda1', 'y', w1)
    rod('cauda2', 'y', Math.sin(s.cauda - 0.8) * s.caudaAmp * 0.7)
    rod('cauda3', 'y', Math.sin(s.cauda - 1.5) * s.caudaAmp * 0.5)

    // aplica: rotação no espaço do pai em repouso; a raiz roda à volta do pivô e desce
    const raizO = ossos.anca
    raizO.q.premultiply(rotRaiz)
    for (const k in ossos) {
      const o = ossos[k]
      o.b.quaternion.copy(o.paiInv).multiply(o.q).multiply(o.pai).multiply(o.q0)
    }
    // a cabeça da raiz: p' = pivô + R (p - pivô)
    vb.copy(raizO.cabeca).sub(pivo).applyQuaternion(rotRaiz).add(pivo).sub(raizO.cabeca).add(delta)
    vb.y += -0.004 * Math.abs(bal)
    raizO.b.position.copy(vb.applyQuaternion(raizO.paiInv)).add(raizO.p0)

    // ---------- no mundo
    if (grupo.current) {
      grupo.current.position.set(s.x, 0, s.z)
      grupo.current.rotation.y = s.yaw - Math.PI / 2
    }
    ocupante.x = s.x
    ocupante.z = s.z
    // só faz parede deitado num cantinho (de pé ou no corredor chega-se para o lado, em vez de tapar a passagem)
    caixaNPC(COLISAO_SIMAO, s.x + fx * 0.04, s.z + fz * 0.04, 0.2, JOGADOR.pos)
    COLISAO_SIMAO[5] = 0.45
    if (!(s.wDeitar > 0.6 && !PASSAGEM.has(s.no) && s.modo !== 'ir')) COLISAO_SIMAO[4] = 100
  })

  return (
    <group ref={grupo}>
      <primitive object={raiz} />
      {/* volume invisível para a mira */}
      <mesh ref={alvoMira} visible={false} position={[0, 0.2, 0]}>
        <boxGeometry args={[0.6, 0.4, 0.3]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005} renderOrder={1}>
        <planeGeometry args={[0.75, 0.38]} />
        <meshBasicMaterial map={sombra} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

/** a casota de tecido do Simão (a da cozinha, no vídeo): telhado de duas águas, porta em arco e almofada amarela */
export function CasotaSimao() {
  const { tecido, almofada } = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const x = c.getContext('2d')!
    x.fillStyle = '#d9d0c0'
    x.fillRect(0, 0, 256, 256)
    // estampado discreto de folhas e borboletas, em cinzento-acastanhado
    x.strokeStyle = 'rgba(90,80,70,0.45)'
    x.lineWidth = 2
    for (let i = 0; i < 40; i++) {
      const px = (i * 97) % 256
      const py = (i * 53) % 256
      x.beginPath()
      x.ellipse(px, py, 9, 4, (i % 5) * 0.7, 0, Math.PI * 2)
      x.stroke()
      x.beginPath()
      x.moveTo(px - 6, py + 10)
      x.quadraticCurveTo(px, py + 4, px + 7, py + 12)
      x.stroke()
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1.5, 1.5)
    return {
      tecido: new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }),
      almofada: new THREE.MeshStandardMaterial({ color: '#d8b04a', roughness: 0.9 }),
    }
  }, [])
  const { larg: L, fundo: F, alt: A } = CASOTA
  const parede = 0.34
  const frente = useMemo(() => {
    // parede da frente com a porta em arco
    const s = new THREE.Shape()
    s.moveTo(-L / 2, 0)
    s.lineTo(L / 2, 0)
    s.lineTo(L / 2, parede)
    s.lineTo(0, A)
    s.lineTo(-L / 2, parede)
    s.lineTo(-L / 2, 0)
    const p = new THREE.Path()
    const r = 0.15
    p.moveTo(-r, 0.02)
    p.lineTo(-r, 0.2)
    p.absarc(0, 0.2, r, Math.PI, 0, true)
    p.lineTo(r, 0.02)
    p.lineTo(-r, 0.02)
    s.holes.push(p)
    return new THREE.ShapeGeometry(s)
  }, [L, A])
  const traseira = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-L / 2, 0)
    s.lineTo(L / 2, 0)
    s.lineTo(L / 2, parede)
    s.lineTo(0, A)
    s.lineTo(-L / 2, parede)
    return new THREE.ShapeGeometry(s)
  }, [L, A])
  const agua = Math.hypot(L / 2, A - parede)
  const inc = Math.atan2(A - parede, L / 2)
  return (
    <group position={[CASOTA.x, 0, CASOTA.z]}>
      <mesh geometry={frente} material={tecido} position={[0, 0, -F / 2]} castShadow />
      <mesh geometry={traseira} material={tecido} position={[0, 0, F / 2]} />
      {[-1, 1].map((l) => (
        <group key={l}>
          <mesh material={tecido} position={[(l * L) / 2, parede / 2, 0]} rotation-y={Math.PI / 2} castShadow>
            <planeGeometry args={[F, parede]} />
          </mesh>
          <mesh material={tecido} position={[(l * L) / 4, (parede + A) / 2, 0]} rotation-z={-l * inc} castShadow>
            <boxGeometry args={[agua + 0.02, 0.012, F + 0.02]} />
          </mesh>
        </group>
      ))}
      {/* almofada amarela no fundo */}
      <mesh material={almofada} position={[0, 0.03, 0.02]} receiveShadow>
        <boxGeometry args={[L - 0.06, 0.06, F - 0.08]} />
      </mesh>
    </group>
  )
}
