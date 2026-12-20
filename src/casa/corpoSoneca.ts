// O corpo do Soneca (quem joga) para quem o vê. Na primeira pessoa (V) a câmara está dentro da cabeça dele e o corpo
// não se desenha, mas a câmara da garagem (CameraGaragem.tsx) continua a vê-lo: durante a imagem dela o corpo volta
// (paraCCTV). Em terceira pessoa, quando a câmara se encosta à cabeça (uma parede atrás), o corpo vai-se desvanecendo
// em vez de ser atravessado (CORPO.opac, posto pelo Jogador): às pintinhas (alphaHash), que não precisa de ordenar
// nada e não deixa ver a cara por dentro da nuca como a transparência a sério.
import * as THREE from 'three'
import { JOGADOR } from './quemJoga'

export const CORPO = {
  /** o grupo do corpo (o Soneca regista-o a cada frame) */
  g: null as THREE.Object3D | null,
  /** quanto se vê dele na câmara principal (0 = nada, 1 = todo; o Jogador baixa isto com a câmara encostada) */
  opac: 1,
}

/** a opacidade de origem de cada material (para voltar a ela) */
interface Origem {
  h: boolean
  o: number
}
const ORIGEM = new WeakMap<THREE.Material, Origem>()
let aplicada = 1

function opacidade(g: THREE.Object3D, k: number) {
  const opaco = k >= 0.999
  if (opaco ? aplicada === 1 : Math.abs(k - aplicada) < 0.01) return
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material
    if (!m) return
    for (const mat of Array.isArray(m) ? m : [m]) {
      let og = ORIGEM.get(mat)
      if (!og) ORIGEM.set(mat, (og = { h: mat.alphaHash, o: mat.opacity }))
      // (os que já são transparentes, como a sombra no chão, só baixam a opacidade)
      const h = opaco || mat.transparent ? og.h : true
      if (mat.alphaHash !== h) {
        mat.alphaHash = h
        mat.needsUpdate = true
      }
      mat.opacity = og.o * (opaco ? 1 : k)
    }
  })
  aplicada = opaco ? 1 : k
}

/** chamado pelo Soneca (quem joga) a cada frame: mostra, esconde ou desvanece o corpo na câmara principal */
export function mostrarCorpo(g: THREE.Object3D) {
  CORPO.g = g
  const k = JOGADOR.primeira ? 0 : CORPO.opac
  g.visible = k > 0.02
  if (g.visible) opacidade(g, k)
}

/** desenha a imagem de outra câmara (a da garagem) com o corpo todo à vista, e volta a pô-lo como estava */
export function paraCCTV(desenhar: () => void) {
  const g = CORPO.g
  if (!g || (g.visible && aplicada >= 1)) return desenhar()
  const vis = g.visible
  const k = aplicada
  g.visible = true
  opacidade(g, 1)
  desenhar()
  g.visible = vis
  opacidade(g, k)
}
