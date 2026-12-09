import * as THREE from 'three'

interface Meta {
  count: number
  attrs: { name: string; itemSize: number; type: string; offset: number; normalized: boolean }[]
  index?: { offset: number; count: number }
}

const cache = new Map<string, Promise<THREE.BufferGeometry>>()

/** Carrega uma malha gerada pelos scripts de build (base.json + base.bin). */
export function carregarMalha(base: string): Promise<THREE.BufferGeometry> {
  if (!cache.has(base)) {
    cache.set(
      base,
      (async () => {
        const [meta, bin] = await Promise.all([
          fetch(base + '.json').then((r) => r.json() as Promise<Meta>),
          fetch(base + '.bin').then((r) => r.arrayBuffer()),
        ])
        const g = new THREE.BufferGeometry()
        for (const a of meta.attrs) {
          const n = meta.count * a.itemSize
          const arr =
            a.type === 'float32'
              ? new Float32Array(bin, a.offset, n)
              : a.type === 'uint16'
                ? new Uint16Array(bin, a.offset, n)
                : a.type === 'int8'
                  ? new Int8Array(bin, a.offset, n)
                  : new Uint8Array(bin, a.offset, n)
          g.setAttribute(a.name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized))
        }
        if (meta.index) g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, meta.index.offset, meta.index.count), 1))
        if (!g.getAttribute('normal')) g.computeVertexNormals()
        g.computeBoundingSphere()
        return g
      })(),
    )
  }
  return cache.get(base)!
}
