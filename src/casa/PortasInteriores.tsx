// Portas interiores com folha: aro de madeira no vão, guarnições dos dois lados da parede, folha de mogno almofadada
// (a de separação do corredor com vidro impresso em cima) e manípulos dos dois lados. Abrem com a mira (tecla E).
// Regras de arquiteto para o sentido: abrem para dentro das divisões (não para o corredor, exceto a da sala, que
// abre para o corredor e fica encostada à parede da cozinha) e com as dobradiças do lado em que a folha aberta
// não estorva (encostada a uma parede ou ao canto).
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { Estatico, MOVEL, sombrasSujas } from './estatico'
import { useInterativo } from './interacao'
import { B, mat } from './pecas'
import { ABERTURAS, divisaoEm, type Abertura } from './planta'
import { Almofada, mognoPortas, Vidro, vidroPortas } from './PortaCozinha'

const ALT = 2.05
/** espessura das paredes interiores (o aro forra o vão todo) */
const T = 0.12
/** aro (ombreiras e padieira) */
const A = 0.025
/** espessura da folha */
const E = 0.04
const PUX = 1.0

interface Config {
  o: 'h' | 'v'
  em: number
  de: number
  /** para que lado abre (no mundo) */
  para: 'x+' | 'x-' | 'z+' | 'z-'
  /** dobradiças no princípio (a, coordenada menor) ou no fim (b) do vão */
  dob: 'a' | 'b'
  vidro?: boolean
  nome: string
}

const PORTAS: Config[] = [
  { o: 'v', em: 3.6, de: 1.15, para: 'x-', dob: 'b', nome: 'cozinha' },
  { o: 'h', em: 4.9, de: 4.0, para: 'z-', dob: 'a', nome: 'sala' },
  { o: 'v', em: 5.3, de: 3.85, para: 'x+', dob: 'a', vidro: true, nome: 'separação' },
  { o: 'h', em: 3.7, de: 6.38, para: 'z-', dob: 'b', nome: 'casa de banho' },
  { o: 'v', em: 7.15, de: 3.97, para: 'x+', dob: 'b', nome: 'quarto do Soneca' },
  { o: 'h', em: 4.9, de: 6.46, para: 'z+', dob: 'a', nome: 'quarto da mãe' },
]

const abertura = (c: Config): Abertura => {
  const a = ABERTURAS.find((x) => x.tipo === 'porta' && x.o === c.o && Math.abs(x.em - c.em) < 1e-3 && Math.abs(x.de - c.de) < 1e-3)
  if (!a) throw new Error(`porta ${c.nome} não está na planta`)
  return a
}

/** largura da guarnição para fora do vão (os rodapés acabam encostados a ela) */
export const GUARNICAO = 0.06
/** a abertura tem uma destas portas (com guarnições)? */
export const temGuarnicao = (a: Abertura) => PORTAS.some((c) => c.o === a.o && Math.abs(c.em - a.em) < 1e-3 && Math.abs(c.de - a.de) < 1e-3)

/** quanto cabe de guarnição de um lado do vão, numa das faces da parede: anda ao longo da parede a partir da ponta do
 *  vão até dar com outra divisão (uma parede perpendicular) e desconta meia espessura dessa parede */
function livre(c: Config, u0: number, dir: 1 | -1, f: 1 | -1) {
  // f é o lado no z local; nas paredes 'v' o z local é o -x do mundo
  const w = c.em + (c.o === 'h' ? f : -f) * 0.1
  const em = (u: number) => (c.o === 'h' ? divisaoEm(u, w) : divisaoEm(w, u))?.id
  const ref = em(u0 - dir * 0.05)
  for (let d = 0; d <= GUARNICAO + 0.08; d += 0.005) if (em(u0 + dir * d) !== ref) return Math.max(0, d - T / 2)
  return GUARNICAO
}

/** caixas de colisão (uma por porta, no vão); saem do alcance (y0 lá em cima) quando a porta abre */
export const COLISOES_PORTAS_INTERIORES: number[][] = PORTAS.map((c) => {
  const { larg } = abertura(c)
  return c.o === 'h' ? [c.de, c.em - T / 2, c.de + larg, c.em + T / 2, -1, 2.6] : [c.em - T / 2, c.de, c.em + T / 2, c.de + larg, -1, 2.6]
})

/** o estado de cada porta, por nome, para quem anda pela casa sem ser o jogador (o Personaije) as poder abrir */
const ESTADO = new Map<string, { aberta: { current: boolean }; ang: { current: number }; col: number[] }>()
/** abre uma porta pelo nome (as que já estão abertas ficam) */
export function abrirPorta(nome: string) {
  const e = ESTADO.get(nome)
  if (!e) return
  e.aberta.current = true
  e.col[4] = 100
}
/** a porta já está aberta o bastante para se passar? (as que não existem contam como abertas) */
export const portaAberta = (nome: string) => (ESTADO.get(nome)?.ang.current ?? 2) > 1.2
/** onde estão (x, z) os que andam pela casa sem ser o jogador: as portas não se fecham em cima deles */
export const OCUPANTES = new Set<{ x: number; z: number }>()

/** folha: origem no canto de baixo do lado das dobradiças, estende-se para +x; z = 0 no meio da espessura */
function Folha({ L, H, vidro, fech }: { L: number; H: number; vidro?: boolean; fech: 1 | -1 }) {
  const m = mognoPortas()
  const lat = mat('#c9b27a', 0.3, { metalness: 0.8 })
  const mont = 0.1
  const yb = 0.2
  const ym = PUX - 0.07
  const yt = H - 0.11
  return (
    <group>
      <B p={[0, 0, -E / 2]} s={[mont, H, E]} m={m} />
      <B p={[L - mont, 0, -E / 2]} s={[mont, H, E]} m={m} />
      <B p={[mont, 0, -E / 2]} s={[L - 2 * mont, yb, E]} m={m} />
      <B p={[mont, ym, -E / 2]} s={[L - 2 * mont, 0.14, E]} m={m} />
      <B p={[mont, yt, -E / 2]} s={[L - 2 * mont, 0.11, E]} m={m} />
      {/* almofada de baixo */}
      <B p={[mont, yb, -E / 4]} s={[L - 2 * mont, ym - yb, E / 2]} m={m} />
      <Almofada x={mont + 0.03} y={yb + 0.03} w={L - 2 * mont - 0.06} h={ym - yb - 0.06} e={E / 2} m={m} />
      {/* em cima: almofada alta, ou vidro impresso na porta de separação (o hall não tem janela) */}
      {vidro ? (
        <Vidro x={mont} y={ym + 0.14} w={L - 2 * mont} h={yt - ym - 0.14} e={E} m={m} v={vidroPortas()} />
      ) : (
        <>
          <B p={[mont, ym + 0.14, -E / 4]} s={[L - 2 * mont, yt - ym - 0.14, E / 2]} m={m} />
          <Almofada x={mont + 0.03} y={ym + 0.17} w={L - 2 * mont - 0.06} h={yt - ym - 0.2} e={E / 2} m={m} />
        </>
      )}
      {/* manípulo latonado dos dois lados, junto à ponta livre; o braço aponta para as dobradiças */}
      {[1, -1].map((s) => (
        <group key={s} position={[fech > 0 ? L - 0.065 : 0.065, PUX, s * (E / 2 + 0.004)]}>
          <B p={[-0.02, -0.11, -0.004]} s={[0.04, 0.2, 0.008]} m={lat} />
          <B p={[fech > 0 ? -0.11 : -0.01, 0.02, s > 0 ? 0.004 : -0.022]} s={[0.12, 0.016, 0.018]} m={lat} />
          <B p={[-0.006, -0.08, s > 0 ? 0.004 : -0.006]} s={[0.012, 0.025, 0.002]} m={mat('#222', 0.5)} />
        </group>
      ))}
    </group>
  )
}

function PortaInterior({ c, i }: { c: Config; i: number }) {
  const tudo = useRef<THREE.Group>(null)
  const pivo = useRef<THREE.Group>(null)
  const ang = useRef(0)
  const aberta = useRef(false)
  const { camera } = useThree()
  const { larg } = abertura(c)
  const col = COLISOES_PORTAS_INTERIORES[i]
  useInterativo(tudo, () => ({
    nome: aberta.current ? 'Fechar' : 'Abrir',
    fazer: () => {
      // não fecha em cima de quem está no vão
      const noVao = (p: { x: number; z: number }) => p.x > col[0] - 0.3 && p.x < col[2] + 0.3 && p.z > col[1] - 0.3 && p.z < col[3] + 0.3
      if (aberta.current && (noVao(camera.position) || [...OCUPANTES].some(noVao))) return
      aberta.current = !aberta.current
      col[4] = aberta.current ? 100 : -1
    },
  }))
  // referencial da porta: x ao longo do vão (0 → larg), z atravessa a parede; nas paredes 'v' o x local é o z do
  // mundo e o z local é o -x do mundo
  useEffect(() => {
    ESTADO.set(c.nome, { aberta, ang, col })
    return () => {
      ESTADO.delete(c.nome)
    }
  }, [c.nome, col])
  const s = c.o === 'h' ? (c.para === 'z+' ? 1 : -1) : c.para === 'x-' ? 1 : -1
  const naPonta = c.dob === 'b'
  const ABRE = 1.55
  useFrame((_, dt) => {
    const alvo = aberta.current ? ABRE : 0
    if (Math.abs(alvo - ang.current) > 1e-4) sombrasSujas()
    ang.current += (alvo - ang.current) * Math.min(1, dt * 4)
    if (pivo.current) pivo.current.rotation.y = (naPonta ? 1 : -1) * s * ang.current
  })
  const m = mognoPortas()
  const L = larg - 2 * A - 0.006
  const H = ALT - A - 0.012
  const zf = s * (T / 2 - E / 2 - 0.006)
  const pos: [number, number, number] = c.o === 'h' ? [c.de, 0, c.em] : [c.em, 0, c.de]
  const G = GUARNICAO + 0.01
  return (
    <group ref={tudo} position={pos} rotation-y={c.o === 'h' ? 0 : -Math.PI / 2}>
      {/* volume invisível no vão, para a mira apanhar a porta mesmo aberta */}
      <mesh visible={false} position={[larg / 2, ALT / 2, 0]}>
        <boxGeometry args={[larg, ALT, 0.3]} />
      </mesh>
      <Estatico>
        {/* aro a forrar o vão e guarnições dos dois lados */}
        <B p={[0, 0, -T / 2]} s={[A, ALT, T]} m={m} />
        <B p={[larg - A, 0, -T / 2]} s={[A, ALT, T]} m={m} />
        <B p={[0, ALT - A, -T / 2]} s={[larg, A, T]} m={m} />
        {/* (cada guarnição encolhe se do lado dela houver uma parede perpendicular, num canto) */}
        {([1, -1] as const).map((f) => {
          const ga = Math.min(GUARNICAO, livre(c, c.de, -1, f))
          const gb = Math.min(GUARNICAO, livre(c, c.de + larg, 1, f))
          const z = f > 0 ? T / 2 : -T / 2 - 0.015
          return (
            <group key={f}>
              <B p={[-ga, 0, z]} s={[ga + 0.01, ALT + G - 0.01, 0.015]} m={m} />
              <B p={[larg - 0.01, 0, z]} s={[gb + 0.01, ALT + G - 0.01, 0.015]} m={m} />
              <B p={[-ga, ALT - 0.01, z]} s={[larg + ga + gb, G, 0.015]} m={m} />
            </group>
          )
        })}
        <group ref={pivo} position={[naPonta ? larg - A - 0.003 : A + 0.003, 0.006, zf]} userData={MOVEL}>
          <Estatico>
            <group position-x={naPonta ? -L : 0}>
              <Folha L={L} H={H} vidro={c.vidro} fech={naPonta ? -1 : 1} />
            </group>
          </Estatico>
        </group>
      </Estatico>
    </group>
  )
}

export function PortasInteriores() {
  return (
    <>
      {PORTAS.map((c, i) => (
        <PortaInterior key={c.nome} c={c} i={i} />
      ))}
    </>
  )
}
