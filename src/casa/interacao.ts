// Interação com objetos: a mira no meio do ecrã aponta para o que estiver à frente e, se for um objeto registado
// e estiver perto, mostra o que se pode fazer (tecla E ou clique). Cada objeto regista-se com useInterativo.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'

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
    if (INTERATIVOS.size) {
      raio.setFromCamera(centro, camera)
      raio.far = ALCANCE
      const hit = raio.intersectObjects([...INTERATIVOS.keys()], true)[0]
      for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
        const f = INTERATIVOS.get(o)
        if (f) {
          achado = f()
          break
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
