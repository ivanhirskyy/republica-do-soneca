// Interação com objetos: a mira no meio do ecrã aponta para o que estiver à frente e, se for um objeto registado
// e estiver perto, mostra o que se pode fazer (tecla E ou clique). Cada objeto regista-se com useInterativo.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { JOGADOR } from './quemJoga'
import { LUTA } from './luta'

export type Acao = { nome: string; fazer: () => void }

/** objetos que se podem usar e o que fazem */
const INTERATIVOS = new Map<THREE.Object3D, () => Acao>()
/** até onde a mão chega */
const ALCANCE = 2.2
let alvo: Acao | null = null

/** regista um objeto (o grupo ou a malha do ref) com a sua ação; a ação pode mudar (abrir/fechar) */
export function useInterativo(ref: React.RefObject<THREE.Object3D>, acao: () => Acao) {
  const a = useRef(acao)
  a.current = acao
  useEffect(() => {
    const o = ref.current
    if (!o) return
    INTERATIVOS.set(o, () => a.current())
    return () => {
      INTERATIVOS.delete(o)
    }
  }, [ref])
}

/** faz a ação do que está debaixo da mira, se houver */
export function usarAlvo() {
  alvo?.fazer()
}

const raio = new THREE.Raycaster()
const olhar = new THREE.Vector3()
const para = new THREE.Vector3()
const meio = new THREE.Vector3()
const caixa = new THREE.Box3()
const centro = new THREE.Vector2(0, 0)

/** dentro do Canvas: vê o que está debaixo da mira umas 10 vezes por segundo e avisa quando muda */
export function Mira({ onAlvo }: { onAlvo: (nome: string | null) => void }) {
  const camera = useThree((s) => s.camera)
  const t = useRef(0)
  const ultimo = useRef<string | null>(null)
  useFrame((_, dt) => {
    t.current += dt
    if (t.current < 0.1) return
    t.current = 0
    let achado: Acao | null = null
    // o Soneca a andar sozinho ou sentado não pega em nada (sentado levanta-se a andar)
    if (INTERATIVOS.size && !JOGADOR.auto && !LUTA.naArena) {
      raio.setFromCamera(centro, camera)
      // o alcance conta-se da cabeça de quem joga (em terceira pessoa a câmara está atrás dela)
      const atras = camera.position.distanceTo(JOGADOR.pos)
      raio.far = ALCANCE + atras
      const hit = raio.intersectObjects([...INTERATIVOS.keys()], true).find((h) => h.distance > atras * 0.8 && h.point.distanceTo(JOGADOR.pos) < ALCANCE)
      for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
        const f = INTERATIVOS.get(o)
        if (f) {
          achado = f()
          break
        }
      }
      // com a câmara atrás do ombro a mira passa facilmente por cima: vale o que estiver mais perto do meio do olhar
      // (até 14°) e ao alcance da cabeça
      if (!achado && atras > 0.3) {
        camera.getWorldDirection(olhar)
        let melhor = Math.cos(THREE.MathUtils.degToRad(14))
        for (const [o, f] of INTERATIVOS) {
          caixa.setFromObject(o).getCenter(meio)
          if (meio.distanceTo(JOGADOR.pos) > ALCANCE) continue
          const c = para.subVectors(meio, camera.position).normalize().dot(olhar)
          const a = c > melhor ? f() : null
          if (a?.nome) {
            melhor = c
            achado = a
          }
        }
      }
    }
    alvo = achado
    const nome = achado?.nome ?? null
    if (nome !== ultimo.current) {
      ultimo.current = nome
      onAlvo(nome)
    }
  })
  return null
}
