// Quem joga: WASD/setas e rato (com o cursor preso) no computador; no telemóvel, arrastar no lado esquerdo anda e no
// lado direito olha. Colisão com as paredes em 2D (círculo contra caixas).
// Como Rei Soneca (quemJoga.ts) a câmara fica atrás do ombro e chega-se à cabeça quando há uma parede atrás; V passa
// para a primeira pessoa. Quando o Soneca anda sozinho (JOGADOR.auto) os pés são dele e a câmara só o segue.
// A câmara não sai pelas janelas, chega-se à frente depressa quando bate e volta para trás devagar; encostada à
// cabeça o corpo desvanece-se (corpoSoneca.ts). Na porrada: tremor com os socos e, no K.O. final, aproxima-se.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { ABERTURAS, altura, divisaoEm } from './planta'
import { JOGADOR, SOU_SONECA } from './quemJoga'
import { chao } from './rua'
import { CORPO } from './corpoSoneca'
import { LUTA, tempoLuta } from './luta'
import { cobrir, CORTINA } from './transicao'

const OLHOS = 1.62
const RAIO = 0.22
const SENS = 0.0022
/** a passo (m/s) e a correr (Shift): o Soneca é mais pesado que a visita */
const VEL = SOU_SONECA ? 1.45 : 1.9
const CORRE = SOU_SONECA ? 1.6 : 1.8
/** câmara em terceira pessoa: distância atrás da cabeça, para o lado (ombro direito) e para cima */
const ATRAS = 1.55
const OMBRO = 0.32
const CIMA = 0.18
/** a câmara não entra nas paredes: fica a esta distância delas */
const FOLGA = 0.1
/** os vãos das janelas (o vidro): quem joga não passa por eles de qualquer maneira (o peitoril), mas a câmara passava
 *  e ia ver a casa lá de fora */
const JANELAS: readonly number[][] = ABERTURAS.filter((a) => a.tipo === 'janela').map((a) =>
  a.o === 'h' ? [a.de, a.em - 0.08, a.de + a.larg, a.em + 0.08, 0.9, 2.2] : [a.em - 0.08, a.de, a.em + 0.08, a.de + a.larg, 0.9, 2.2],
)
/** ao voltar para trás (deixou de bater) espera um nadinha e vai devagar; a chegar à frente, quase de uma vez */
const SOLTA_ESPERA = 0.25
const SOLTA_VEL = 2.2
const SOLTA_MAX = 1.6
const ENTRA_VEL = 22
/** o corpo desvanece-se com a câmara a menos disto da cabeça (de todo a de baixo) */
const DESVANECE: readonly [number, number] = [0.3, 0.6]
/** com a câmara perto da cabeça abre-se um pouco a lente (graus a mais, de todo a menos de PERTO m) */
const ABRE_LENTE = 8
const PERTO = 0.5
const LONGE_LENTE = 1.15
/** quem pediu menos movimento no sistema: os tremores e o zoom do K.O. ficam mais leves */
const MENOS_MOVIMENTO = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

/** x0, z0, x1, z1 e, opcional, a altura de baixo e de cima (por omissão é coisa do rés-do-chão) */
type Caixa2 = readonly number[]

export interface Toque {
  /** joystick: -1..1 */
  mx: number
  mz: number
  /** olhar acumulado (px) desde o último frame */
  dx: number
  dy: number
}

function bate(x: number, z: number, pe: number, cs: readonly Caixa2[]) {
  for (const [x0, z0, x1, z1, y0 = -1, y1 = 2.6] of cs) {
    // passa-se por cima do que fica abaixo dos pés e por baixo do que fica acima da cabeça
    if (pe >= y1 - 0.35 || pe + 1.75 <= y0) continue
    const px = Math.max(x0, Math.min(x, x1))
    const pz = Math.max(z0, Math.min(z, z1))
    if ((x - px) ** 2 + (z - pz) ** 2 < RAIO * RAIO) return true
  }
  return false
}

/** a normal da caixa onde (x, z) bate mais fundo (do ponto mais perto dela para (x, z)), ou nada */
function normalDoToque(x: number, z: number, pe: number, cs: readonly Caixa2[], n: THREE.Vector2) {
  let melhor = RAIO * RAIO
  let achou = false
  for (const [x0, z0, x1, z1, y0 = -1, y1 = 2.6] of cs) {
    if (pe >= y1 - 0.35 || pe + 1.75 <= y0) continue
    const px = Math.max(x0, Math.min(x, x1))
    const pz = Math.max(z0, Math.min(z, z1))
    const d = (x - px) ** 2 + (z - pz) ** 2
    if (d < melhor && d > 1e-10) {
      melhor = d
      n.set(x - px, z - pz).normalize()
      achou = true
    }
  }
  return achou
}
const NORMAL = new THREE.Vector2()

/** o sítio livre mais perto (em anéis de 5 cm até 1,2 m) */
function livrar(p: THREE.Vector2, pe: number, cs: readonly Caixa2[]) {
  for (let r = 0.05; r <= 1.2; r += 0.05)
    for (let i = 0; i < 24; i++) {
      const x = p.x + r * Math.cos((i / 24) * Math.PI * 2)
      const z = p.y + r * Math.sin((i / 24) * Math.PI * 2)
      if (!bate(x, z, pe, cs)) {
        p.set(x, z)
        return
      }
    }
}

/** um ponto da câmara (a uma altura y) dentro de alguma caixa, com folga */
function bateCam(x: number, y: number, z: number, cs: readonly Caixa2[], encostadas?: ReadonlySet<Caixa2>) {
  for (const cx of cs) {
    const [x0, z0, x1, z1, y0 = -1, y1 = 2.6] = cx
    // as caixas a que a cabeça já está encostada só contam lá dentro (a câmara pode deslizar rente a elas)
    const f = encostadas?.has(cx) ? 0.02 : FOLGA
    if (y < y0 - f || y > y1 + f) continue
    const px = Math.max(x0, Math.min(x, x1))
    const pz = Math.max(z0, Math.min(z, z1))
    if ((x - px) ** 2 + (z - pz) ** 2 < f * f) return true
  }
  return false
}
const ENCOSTADAS = new Set<Caixa2>()

/** a que altura pode ir a câmara num sítio (abaixo do teto, dentro de casa; ao ar livre, à vontade) */
function tetoEm(x: number, z: number) {
  const d = divisaoEm(x, z)
  return d && !d.exterior ? altura(d) - 0.15 : 99
}
/** a altura da câmara num ponto do caminho: nem abaixo dos joelhos nem acima do teto */
const altCam = (x: number, y: number, z: number, chaoY: number) => Math.min(Math.max(y, chaoY + 0.25), tetoEm(x, z))

const TRAS = new THREE.Vector3()
/** atrás da cabeça c, para uma câmara virada para yaw/pitch, por cima do ombro direito */
function atras(yaw: number, pitch: number, ombro = OMBRO, cima = CIMA, longe = 1) {
  const cp = Math.cos(pitch)
  const d = ATRAS * longe
  return TRAS.set(Math.sin(yaw) * cp * d + Math.cos(yaw) * ombro, -Math.sin(pitch) * d + cima, Math.cos(yaw) * cp * d - Math.sin(yaw) * ombro)
}
/** sítios para a câmara quando o de sempre (atrás do ombro direito) bate: o outro ombro, mais por cima e, quando
 *  nenhum tem espaço (encostado a uma parede, num corredor estreito), por cima da cabeça a olhar para ele de cima
 *  (ombro, altura acima da cabeça, distância) */
const OPCOES: readonly [number, number, number][] = [
  [OMBRO, CIMA, 1],
  [-OMBRO, CIMA, 1],
  [OMBRO * 0.5, 0.5, 0.9],
  [-OMBRO * 0.5, 0.5, 0.9],
]
const DE_CIMA: readonly [number, number, number] = [0, 0.62, 0.2]
/** com quanto espaço (m) um sítio serve; o de agora serve com um pouco menos, para não saltar de um para o outro */
const SERVE = 1.0
const SERVE_AGORA = 0.85
/** abaixo disto nenhum dos sítios atrás presta: vai-se para cima da cabeça */
const APERTADO = 0.7
/** que fração do caminho de c até atrás() está livre (avança-se pelo segmento até bater em alguma coisa) */
function livreAte(c: THREE.Vector3, t: THREE.Vector3, chaoY: number, cs: readonly Caixa2[]) {
  // a cabeça pode estar encostada a alguma coisa (sentado no sofá, contra a parede, rente a uma porta): essas caixas
  // só contam se a câmara lhes entrar
  ENCOSTADAS.clear()
  for (const cx of cs) if (bateCam(c.x, c.y, c.z, [cx])) ENCOSTADAS.add(cx)
  for (let s = 0.04; s <= 1.0001; s += 0.04) {
    const x = c.x + t.x * s
    const z = c.z + t.z * s
    if (bateCam(x, altCam(x, c.y + t.y * s, z, chaoY), z, cs, ENCOSTADAS)) return Math.max(0, s - 0.06)
  }
  return 1
}
/** para onde se vira a câmara quando o Soneca anda sozinho: atrás dele, ou o mais perto disso que tiver espaço */
const VOLTAS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, Math.PI]

export function Jogador({ caixas, inicio, toque, onPosicao }: { caixas: readonly Caixa2[]; inicio: [number, number, number, number?, number?]; toque: React.MutableRefObject<Toque>; onPosicao: (x: number, z: number, pe: number) => void }) {
  const { camera, gl } = useThree()
  const teclas = useRef(new Set<string>())
  const ang = useRef({ yaw: inicio[2], pitch: inicio[3] ?? 0 })
  const pos = useRef(new THREE.Vector2(inicio[0], inicio[1]))
  const ultimo = useRef('')
  const alt = useRef(chao(inicio[0], inicio[1], inicio[4] ?? 0))
  const pe = useRef(alt.current)
  /** distância da câmara à cabeça agora (aproxima-se logo, afasta-se devagar) */
  const dist = useRef(ATRAS)
  const eraAuto = useRef(JOGADOR.auto)
  /** quando se mexeu o rato (ou o dedo de olhar) pela última vez */
  const mexeu = useRef(0)
  /** quanto a câmara automática se desvia de estar atrás do Soneca */
  const volta = useRef(0)
  const filtroAntes = useRef('')
  /** qual das OPCOES a câmara está a usar, e o ombro, altura e distância de agora (deslizam de uma para a outra) */
  const opcao = useRef(0)
  const jeito = useRef([OMBRO, CIMA, 1])
  /** há quanto tempo a câmara deixou de bater (para só voltar para trás passado um nadinha) */
  const solta = useRef(0)
  /** graus a mais na lente (perto da cabeça) */
  const lente = useRef(0)
  /** as caixas para a câmara: as de quem joga e os vidros das janelas */
  const caixasCam = useRef<readonly Caixa2[]>([])
  if (caixasCam.current.length !== caixas.length + JANELAS.length) caixasCam.current = [...caixas, ...JANELAS]

  // (para os testes: virar a câmara sem rato preso)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __olhar: (y: number, p: number) => void }).__olhar = (y, p) => {
      ang.current.yaw = y
      ang.current.pitch = p
    }
    ;(window as unknown as { __camara: THREE.Camera }).__camara = camera
  }, [camera])

  useEffect(() => {
    const el = gl.domElement
    const baixo = (e: KeyboardEvent) => {
      teclas.current.add(e.code)
      if (e.code === 'KeyV' && !e.repeat && SOU_SONECA) JOGADOR.primeira = !JOGADOR.primeira
    }
    const cima = (e: KeyboardEvent) => teclas.current.delete(e.code)
    const mexe = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return
      mexeu.current = performance.now()
      ang.current.yaw -= e.movementX * SENS
      ang.current.pitch = THREE.MathUtils.clamp(ang.current.pitch - e.movementY * SENS, -1.35, 1.35)
    }
    const clica = () => {
      if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== el) el.requestPointerLock()
    }
    const perde = () => teclas.current.clear()
    window.addEventListener('keydown', baixo)
    window.addEventListener('keyup', cima)
    window.addEventListener('blur', perde)
    document.addEventListener('mousemove', mexe)
    el.addEventListener('click', clica)
    return () => {
      window.removeEventListener('keydown', baixo)
      window.removeEventListener('keyup', cima)
      window.removeEventListener('blur', perde)
      document.removeEventListener('mousemove', mexe)
      el.removeEventListener('click', clica)
    }
  }, [gl])

  const fr = useRef(new THREE.Vector3())
  const di = useRef(new THREE.Vector3())
  const eu = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))
  const cab = useRef(new THREE.Vector3())
  const tras = useRef(new THREE.Vector3())
  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 0.05)
    const t = toque.current
    const primeira = !SOU_SONECA || JOGADOR.primeira
    // em terceira pessoa não se olha tanto para cima nem para baixo (a câmara ia ao chão ou ao teto)
    const [pMin, pMax] = primeira ? [-1.35, 1.35] : [-1.0, 0.9]
    if (t.dx || t.dy) mexeu.current = performance.now()
    // o Soneca anda sozinho (ou está sentado): a câmara vai-se pondo atrás dele, se não se estiver a olhar à volta
    if (SOU_SONECA && JOGADOR.auto && !primeira && performance.now() - mexeu.current > 1500) {
      // (encostado a uma parede, como sentado no sofá da garagem, vê-se de lado ou de frente)
      const base = JOGADOR.yawCorpo + Math.PI
      const fica = livreAte(JOGADOR.pos, atras(base + volta.current, ang.current.pitch), alt.current, caixasCam.current) * ATRAS >= 1.0
      if (!fica) {
        let melhor = 0
        let longe = -1
        for (const v of VOLTAS) {
          const l = livreAte(JOGADOR.pos, atras(base + v, ang.current.pitch), alt.current, caixasCam.current)
          if (l * ATRAS >= 1.1) {
            melhor = v
            break
          }
          if (l > longe) {
            longe = l
            melhor = v
          }
        }
        volta.current = melhor
      }
      const alvo = base + volta.current
      const d = Math.atan2(Math.sin(alvo - ang.current.yaw), Math.cos(alvo - ang.current.yaw))
      ang.current.yaw += THREE.MathUtils.clamp(d, -2 * dt, 2 * dt)
    } else volta.current = 0
    // à porrada: a câmara vai rodando para o adversário ficar à frente (o rato ainda espreita, mas volta)
    if (JOGADOR.alvoCam) {
      const ac = JOGADOR.alvoCam
      // (de onde está a câmara, por cima do ombro: o adversário fica ao meio e o Soneca de lado, sem o tapar)
      const ox = primeira ? pos.current.x : camera.position.x
      const oz = primeira ? pos.current.y : camera.position.z
      const quer = Math.atan2(-(ac.x - ox), -(ac.z - oz))
      const d = Math.atan2(Math.sin(quer - ang.current.yaw), Math.cos(quer - ang.current.yaw))
      const solto = performance.now() - mexeu.current > 450
      ang.current.yaw += d * Math.min(1, dt * (solto ? 6 : 1.5))
      // (no K.O. final olha mais para baixo, para quem caiu)
      if (solto && !primeira) ang.current.pitch += (-0.22 - 0.3 * LUTA.zoomKO - ang.current.pitch) * Math.min(1, dt * 3)
    }
    ang.current.yaw -= t.dx * SENS * 1.6
    ang.current.pitch = THREE.MathUtils.clamp(ang.current.pitch - t.dy * SENS * 1.6, pMin, pMax)
    t.dx = t.dy = 0
    const k = teclas.current
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - t.mz
    let l = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + t.mx
    const n = Math.hypot(f, l)
    if (n > 1) {
      f /= n
      l /= n
    }
    JOGADOR.querAndar = n > 0.2
    const corre = k.has('ShiftLeft') || k.has('ShiftRight') ? CORRE : 1
    const yaw = ang.current.yaw
    fr.current.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    di.current.set(Math.cos(yaw), 0, -Math.sin(yaw))
    const p = pos.current
    JOGADOR.direcao.set(fr.current.x * f + di.current.x * l, fr.current.z * f + di.current.z * l)
    if (JOGADOR.teleporte) {
      // um salto de sítio fica escondido num piscar de preto (ao entrar e sair do ringue já está preto)
      if (SOU_SONECA && LUTA.fase !== 'entrar' && LUTA.fase !== 'sair' && CORTINA.k < 0.9) cobrir()
      p.copy(JOGADOR.teleporte)
      JOGADOR.corpo.copy(p)
      pe.current = alt.current = chao(p.x, p.y, 0)
      if (JOGADOR.yawCam !== null) ang.current.yaw = JOGADOR.yawCam
      JOGADOR.teleporte = null
      JOGADOR.yawCam = null
    }
    let dx = 0
    let dz = 0
    const auto = JOGADOR.auto
    if (auto) {
      // o Soneca anda sozinho: os pés vêm dele
      dx = JOGADOR.corpo.x - p.x
      dz = JOGADOR.corpo.y - p.y
      p.copy(JOGADOR.corpo)
    } else {
      // acabou de voltar às teclas (levantou-se de uma cadeira) dentro de alguma coisa: passa para o sítio livre mais
      // perto (andar sem colisões até sair atravessava a secretária e a parede)
      if (eraAuto.current && bate(p.x, p.y, pe.current, caixas)) livrar(p, pe.current, caixas)
      // pedrado anda mais devagar
      const v = VEL * corre * dt * (1 - 0.3 * JOGADOR.moca) * JOGADOR.passo
      dx = (fr.current.x * f + di.current.x * l) * v
      dz = (fr.current.z * f + di.current.z * l) * v
      // os empurrões (esquivar, avançar com o soco, levar) somam-se e gastam-se depressa
      const em = JOGADOR.empurrao
      // (no instante parado de um soco que entra os empurrões esperam, e na câmara lenta vão devagar)
      const tl = JOGADOR.arena ? tempoLuta() : 1
      if (em.lengthSq() > 1e-6 && tl > 0) {
        dx += em.x * dt * tl
        dz += em.y * dt * tl
        em.multiplyScalar(Math.exp(-dt * tl * 7))
      }
      const qx = dx
      const qz = dz
      if (!bate(p.x + dx, p.y, pe.current, caixas)) p.x += dx
      else dx = 0
      if (!bate(p.x, p.y + dz, pe.current, caixas)) p.y += dz
      else dz = 0
      // bateu nos dois eixos (de frente contra uma esquina, a andar na diagonal): em vez de parar, desliza à volta dela,
      // pela tangente do sítio onde toca (num canto de duas paredes a tangente também bate e fica parado na mesma)
      if (dx === 0 && dz === 0 && (qx !== 0 || qz !== 0) && normalDoToque(p.x + qx, p.y + qz, pe.current, caixas, NORMAL)) {
        const ao = qx * -NORMAL.y + qz * NORMAL.x
        const tx = -NORMAL.y * ao
        const tz = NORMAL.x * ao
        if (!bate(p.x + tx, p.y + tz, pe.current, caixas)) {
          p.x += tx
          p.y += tz
          dx = tx
          dz = tz
        }
      }
      const ar = JOGADOR.arena
      if (ar) {
        const ox = p.x - ar.x
        const oz = p.y - ar.z
        const d = Math.hypot(ox, oz)
        if (d > ar.r) p.set(ar.x + (ox / d) * ar.r, ar.z + (oz / d) * ar.r)
      }
      JOGADOR.corpo.copy(p)
    }
    eraAuto.current = auto
    JOGADOR.vel.set(dx / dt, dz / dt)
    pe.current = chao(p.x, p.y, pe.current)
    JOGADOR.pe = pe.current
    // degraus e rampa lá fora: os olhos acompanham o chão com um pouco de suavidade
    alt.current += (pe.current - alt.current) * Math.min(1, dt * 10)
    JOGADOR.yaw = yaw
    JOGADOR.pitch = ang.current.pitch
    // a moca: o mundo balança devagar, a lente respira e as cores puxam para o néon
    const moca = SOU_SONECA ? JOGADOR.moca : 0
    const tm = performance.now() / 1000
    // a tossir: a câmara dá esticões ao ritmo da tosse
    const ab = SOU_SONECA ? JOGADOR.abanao : 0
    // os socos: um tremor irregular (soma de senos desencontrados), do tamanho do soco (JOGADOR.tremor, posto pelo
    // luta.ts conforme o dano), que se gasta depressa
    const menos = MENOS_MOVIMENTO?.matches ? 0.35 : 1
    const tr = SOU_SONECA ? JOGADOR.tremor * menos : 0
    const esticao = (ab > 0.001 ? ab * Math.max(0, Math.sin(tm * 18)) ** 6 : 0) + tr * (Math.sin(tm * 47) * 0.45 + Math.sin(tm * 71 + 1.3) * 0.25)
    const tremorLado = tr * (Math.sin(tm * 53 + 0.7) * 0.016 + Math.sin(tm * 89) * 0.008)
    JOGADOR.tremor *= Math.exp(-dt * 9)
    eu.current.set(ang.current.pitch + Math.sin(tm * 0.9) * 0.025 * moca - esticao * 0.04, yaw + Math.sin(tm * 0.37) * 0.03 * moca + esticao * 0.012 * Math.sin(tm * 7) + tremorLado, Math.sin(tm * 0.55) * 0.07 * moca + tremorLado * 0.6)
    camera.quaternion.setFromEuler(eu.current)
    const cam = camera as THREE.PerspectiveCamera
    // no K.O. final a lente fecha (aproxima-se); perto da cabeça abre-se um pouco (não se fica com a nuca no ecrã todo)
    const zoomKO = SOU_SONECA ? LUTA.zoomKO * (MENOS_MOVIMENTO?.matches ? 0.4 : 1) : 0
    const fov = 60 + 7 * moca * (0.5 + 0.5 * Math.sin(tm * 0.45)) + lente.current - 14 * zoomKO
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    const filtro = moca > 0.02 ? `saturate(${(1 + 1.3 * moca).toFixed(2)}) hue-rotate(${(moca * 35 * Math.sin(tm * 0.3)).toFixed(0)}deg) contrast(${(1 + 0.1 * moca).toFixed(2)})` : ''
    if (filtroAntes.current !== filtro) gl.domElement.style.filter = filtroAntes.current = filtro
    if (!SOU_SONECA) {
      // passo: um balanço leve ao andar
      const andar = Math.min(1, Math.hypot(dx, dz) / (VEL * dt + 1e-6))
      const bal = Math.sin(performance.now() / 160) * 0.018 * andar
      camera.position.set(p.x, OLHOS + alt.current + bal, p.y)
      JOGADOR.pos.copy(camera.position)
    } else {
      const c = cab.current.set(p.x + JOGADOR.desvio.x, alt.current + JOGADOR.olhos, p.y + JOGADOR.desvio.y)
      JOGADOR.pos.copy(c)
      if (primeira) {
        camera.position.copy(c)
        JOGADOR.colado = false
        CORPO.opac = 1
        lente.current = 0
      } else {
        // atrás da cabeça e por cima do ombro; avança-se pelo segmento até bater em alguma coisa
        // de cada sítio possível, até onde se chega sem bater; fica-se no de agora enquanto não houver um bem melhor
        // (e o de sempre ganha os empates)
        // o primeiro sítio (pela ordem das OPCOES) que está livre; o de agora conta como livre com um pouco menos
        // (para não saltar de um para o outro); nenhum livre: o que chega mais longe
        let serve = -1
        let melhor = 0
        let longe = -1
        // na porrada a câmara afasta-se (vê-se os dois) e vai mais para o lado
        // (no K.O. final chega-se mais perto)
        const ka = JOGADOR.arena ? 1.6 - 0.45 * zoomKO : 1
        const cs = caixasCam.current
        OPCOES.forEach(([om, ci, lo], i) => {
          const d = livreAte(c, atras(yaw, ang.current.pitch, om * ka, ci, lo * ka), alt.current, cs) * TRAS.length()
          if (serve < 0 && d >= (i === opcao.current ? SERVE_AGORA : SERVE)) serve = i
          if (d > longe + 0.05) {
            longe = d
            melhor = i
          }
        })
        // (o de cima: índice -1)
        opcao.current = serve >= 0 ? serve : longe < (opcao.current < 0 ? APERTADO + 0.1 : APERTADO) ? -1 : melhor
        // a câmara vira logo com o rato; a mudança de sítio é que desliza
        const j = jeito.current
        const op = opcao.current < 0 ? DE_CIMA : OPCOES[opcao.current]
        op.forEach((v, i) => (j[i] += (v * (i === 1 || opcao.current < 0 ? 1 : ka) - j[i]) * Math.min(1, dt * 6)))
        tras.current.copy(atras(yaw, ang.current.pitch, j[0], j[1], j[2]))
        const comp = tras.current.length()
        const alvo = livreAte(c, tras.current, alt.current, cs) * comp
        // bate: chega-se à frente quase de uma vez (com a folga das paredes para suavizar os toques pequenos);
        // deixou de bater: espera um nadinha e afasta-se devagar (sem ir e vir ao passar rente a uma parede)
        if (alvo < dist.current) {
          dist.current = Math.min(alvo + FOLGA * 0.8, dist.current - (dist.current - alvo) * Math.min(1, dt * ENTRA_VEL))
          solta.current = 0
        } else {
          solta.current += dt
          if (solta.current > SOLTA_ESPERA) dist.current += Math.min((alvo - dist.current) * Math.min(1, dt * SOLTA_VEL), SOLTA_MAX * dt)
        }
        const s = Math.min(1, dist.current / comp)
        const cx = c.x + tras.current.x * s
        const cz = c.z + tras.current.z * s
        camera.position.set(cx, altCam(cx, c.y + tras.current.y * s, cz, alt.current), cz)
        // o tremor dos socos também abana um nadinha o sítio da câmara
        if (tr > 0.01) camera.position.y += tr * Math.sin(tm * 61) * 0.02
        // mais por cima, a olhar mais para baixo: a cabeça fica uns 20° abaixo do meio do ecrã
        const w = THREE.MathUtils.clamp((j[1] - CIMA) / (DE_CIMA[1] - CIMA), 0, 1)
        if (w > 0.01) {
          const baixo = Math.atan2(camera.position.y - c.y, Math.hypot(camera.position.x - c.x, camera.position.z - c.z))
          const quer = -baixo + 0.35
          if (quer < eu.current.x) {
            eu.current.x += (quer - eu.current.x) * w
            camera.quaternion.setFromEuler(eu.current)
          }
        }
        // encostada à cabeça a câmara via o cabelo por dentro: o corpo desvanece-se e, mesmo rente, a câmara desliza
        // para os olhos (sem saltar)
        JOGADOR.colado = dist.current < 0.35
        CORPO.opac = THREE.MathUtils.smoothstep(dist.current, DESVANECE[0], DESVANECE[1])
        if (dist.current < 0.3) camera.position.lerp(c, 1 - THREE.MathUtils.smoothstep(dist.current, 0.1, 0.3))
        const abre = ABRE_LENTE * (1 - THREE.MathUtils.smoothstep(dist.current, PERTO, LONGE_LENTE))
        lente.current += (abre - lente.current) * Math.min(1, dt * 4)
      }
    }
    const chave = `${p.x.toFixed(1)},${p.y.toFixed(1)},${pe.current.toFixed(1)}`
    if (chave !== ultimo.current) {
      ultimo.current = chave
      onPosicao(p.x, p.y, pe.current)
    }
  })
  return null
}
