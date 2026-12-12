// Fusão das peças fixas: escrevemos a cena peça a peça como sempre (cada <B>, cada <mesh>), e o <Estatico>, depois
// de o React montar tudo, junta as malhas com o mesmo material numa só (por material e por sombra). Cada peça
// passa de uma chamada de desenho por frame (mais outra para as sombras) a uma fração disso. As originais ficam
// escondidas na árvore, por isso editar o código e recarregar refaz a fusão. Ficam de fora: vidros e outros
// materiais transparentes (precisam de ser ordenados um a um), o que tem userData.movel (portas, chamas), malhas
// invisíveis (volumes da mira), instâncias e malhas com vários materiais. ?semfundir no endereço desliga isto.
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const DESLIGADO = new URLSearchParams(location.search).has('semfundir')

/** as funções de refazer de todos os <Estatico>, para o Vite as chamar depois de uma edição */
const REFAZER = new Set<() => void>()
if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', () => setTimeout(() => REFAZER.forEach((f) => f()), 50))

/** marca um objeto (e o que tem dentro) para ficar fora da fusão porque se mexe ou muda */
export const MOVEL = { movel: true }

function fundivel(m: THREE.Mesh, raiz: THREE.Object3D) {
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false
  if (m.renderOrder !== 0 || !m.frustumCulled) return false
  const ms = Array.isArray(m.material) ? m.material : [m.material]
  if (ms.some((x) => x.transparent)) return false
  const g = m.geometry
  if (!g.attributes.position || Object.keys(g.morphAttributes).length) return false
  if (Array.isArray(m.material) && !g.groups.length) return false
  for (let o: THREE.Object3D | null = m; o && o !== raiz; o = o.parent) if (!o.visible || o.userData.movel) return false
  return true
}

/** tudo o que distingue um material menos a cor (a cor vai para os vértices); dois materiais com a mesma assinatura
 * desenham-se como um só */
// (os campos com _ contam: o verniz, o brilho de tecido, o alphaTest... guardam-se em _clearcoat, _sheen, _alphaTest)
const IGNORAR = new Set(['uuid', 'id', 'name', 'version', 'userData', 'color', '_listeners'])
const ASSINATURAS = new WeakMap<THREE.Material, string>()
function assinaturaMat(m: THREE.Material) {
  let a = ASSINATURAS.get(m)
  if (a) return a
  const partes: string[] = []
  for (const k in m) {
    if (IGNORAR.has(k)) continue
    const v = (m as unknown as Record<string, unknown>)[k]
    let t: string
    if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') t = String(v)
    else if ((v as THREE.Color).isColor) t = (v as THREE.Color).getHexString()
    else if ((v as THREE.Texture).isTexture) t = (v as THREE.Texture).uuid
    else if ((v as THREE.Vector2).isVector2) t = `${(v as THREE.Vector2).x},${(v as THREE.Vector2).y}`
    else if (typeof v === 'function') t = m.uuid // shader mexido à mão: nunca se junta a outro
    else t = JSON.stringify(v) ?? ''
    partes.push(`${k}=${t}`)
  }
  a = partes.join(';')
  ASSINATURAS.set(m, a)
  return a
}

/** inverte a ordem dos vértices de cada triângulo (para malhas espelhadas, senão ficam do avesso) */
function inverter(g: THREE.BufferGeometry) {
  if (g.index) {
    const a = g.index.array
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]
    return
  }
  for (const at of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const s = at.itemSize
    const a = at.array
    for (let i = 0; i < at.count; i += 3)
      for (let k = 0; k < s; k++) [a[(i + 1) * s + k], a[(i + 2) * s + k]] = [a[(i + 2) * s + k], a[(i + 1) * s + k]]
  }
}

/** um pedaço de malha com um só material, já na posição relativa à raiz */
interface Pedaco {
  g: THREE.BufferGeometry
  m: THREE.Material
  dono: THREE.Mesh
}

/** separa uma malha de vários materiais (uma caixa com faces diferentes) em pedaços de um material cada */
function pedacos(o: THREE.Mesh, local: THREE.Matrix4): Pedaco[] {
  const base = o.geometry.clone()
  base.applyMatrix4(local)
  if (local.determinant() < 0) inverter(base)
  if (!Array.isArray(o.material)) {
    base.clearGroups()
    return [{ g: base, m: o.material, dono: o }]
  }
  const ms = o.material
  const out = base.groups.map((gr) => {
    const g = new THREE.BufferGeometry()
    if (base.index) {
      for (const [n, at] of Object.entries(base.attributes)) g.setAttribute(n, at.clone())
      g.setIndex(Array.from(base.index.array.slice(gr.start, gr.start + gr.count)))
    } else {
      for (const [n, at] of Object.entries(base.attributes) as [string, THREE.BufferAttribute][]) {
        const s = at.itemSize
        g.setAttribute(n, new THREE.BufferAttribute(at.array.slice(gr.start * s, (gr.start + gr.count) * s), s, at.normalized))
      }
    }
    return { g, m: ms[gr.materialIndex ?? 0], dono: o }
  })
  base.dispose()
  return out
}

/** material partilhado com a cor nos vértices, um por assinatura */
const COM_CORES = new Map<string, THREE.Material>()
function materialComCores(m: THREE.Material) {
  const k = assinaturaMat(m)
  let r = COM_CORES.get(k)
  if (!r) {
    r = m.clone()
    r.vertexColors = true
    ;(r as THREE.MeshStandardMaterial).color?.set('#ffffff')
    COM_CORES.set(k, r)
  }
  return r
}

function pintar(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r
    a[i * 3 + 1] = c.g
    a[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
}

export function Estatico({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const { gl } = useThree()
  useLayoutEffect(() => {
    const raiz = g.current
    if (DESLIGADO || !raiz) return
    let fundidas: THREE.Mesh[] = []
    let escondidas: THREE.Mesh[] = []
    const desfazer = () => {
      fundidas.forEach((m) => {
        raiz.remove(m)
        m.geometry.dispose()
      })
      escondidas.forEach((m) => {
        m.visible = true
        m.matrixWorldAutoUpdate = true
      })
      fundidas = []
      escondidas = []
    }
    const fazer = () => {
      desfazer()
      raiz.updateWorldMatrix(true, true)
      const inv = raiz.matrixWorld.clone().invert()
      const grupos = new Map<string, Pedaco[]>()
      const donos: THREE.Mesh[] = []
      raiz.traverse((o) => {
        const m = o as THREE.Mesh
        if (!fundivel(m, raiz)) return
        donos.push(m)
        for (const p of pedacos(m, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))) {
          const k = `${assinaturaMat(p.m)}|${m.castShadow}|${m.receiveShadow}|${Object.keys(p.g.attributes).sort()}|${!!p.g.index}`
          const l = grupos.get(k)
          if (l) l.push(p)
          else grupos.set(k, [p])
        }
      })
      const feitos = new Set<THREE.Mesh>()
      const falhados = new Set<THREE.Mesh>()
      for (const ps of grupos.values()) {
        const m0 = ps[0].m
        // um pedaço sozinho de uma malha de um só material fica como está
        if (ps.length < 2 && !Array.isArray(ps[0].dono.material)) {
          ps[0].g.dispose()
          continue
        }
        const umaCor = ps.every((p) => p.m === m0)
        if (!umaCor) for (const p of ps) pintar(p.g, (p.m as THREE.MeshStandardMaterial).color ?? new THREE.Color(1, 1, 1))
        const junto = ps.length > 1 ? mergeGeometries(ps.map((p) => p.g), false) : ps[0].g
        if (ps.length > 1) ps.forEach((p) => p.g.dispose())
        if (!junto) {
          ps.forEach((p) => falhados.add(p.dono))
          continue
        }
        const f = new THREE.Mesh(junto, umaCor ? m0 : materialComCores(m0))
        f.castShadow = ps[0].dono.castShadow
        f.receiveShadow = ps[0].dono.receiveShadow
        f.userData.fundida = true
        f.matrixAutoUpdate = false
        raiz.add(f)
        fundidas.push(f)
        ps.forEach((p) => feitos.add(p.dono))
      }
      for (const o of donos) {
        if (!feitos.has(o) || falhados.has(o)) continue
        // escondida e sem contas de posição por frame (é aqui que se poupa o processador)
        o.visible = false
        o.matrixWorldAutoUpdate = false
        escondidas.push(o)
      }
      sombrasSujas()
    }
    fazer()
    REFAZER.add(fazer)
    return () => {
      REFAZER.delete(fazer)
      desfazer()
    }
  }, [gl])
  return <group ref={g}>{children}</group>
}

// Sombras estáticas: o mapa de sombras do sol só se recalcula quando alguma coisa que faz sombra se mexe (uma porta
// a abrir) ou quando a cena muda, em vez de em todos os frames.
let sujas = 8
/** pede para recalcular as sombras nos próximos frames */
export function sombrasSujas(n = 2) {
  sujas = Math.max(sujas, n)
}

export function SombrasEstaticas() {
  const { gl } = useThree()
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.autoUpdate = true
    }
  }, [gl])
  useFrame(() => {
    if (sujas > 0) {
      gl.shadowMap.needsUpdate = true
      sujas--
    }
  })
  return null
}
