// Peças comuns da mobília: materiais em cache, caixas pelo canto, texturas de canvas
import * as THREE from 'three'

export type V3 = [number, number, number]

const cacheMat = new Map<string, THREE.Material>()
export function mat(cor: string, rough = 0.7, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  const k = cor + rough + JSON.stringify(extra)
  if (!cacheMat.has(k)) cacheMat.set(k, new THREE.MeshPhysicalMaterial({ color: cor, roughness: rough, ...extra }))
  return cacheMat.get(k)!
}

/** caixa pelo canto de baixo (x, y, z mínimos) e tamanho */
export function B({ p, s, m, r = 0 }: { p: V3; s: V3; m: THREE.Material; r?: number }) {
  return (
    <mesh position={[p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]} rotation-y={r} material={m} castShadow receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  )
}

export function textura(n: number, f: (c: CanvasRenderingContext2D, n: number) => void, rep = 1) {
  const el = document.createElement('canvas')
  el.width = el.height = n
  f(el.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rep, rep)
  return t
}
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)

