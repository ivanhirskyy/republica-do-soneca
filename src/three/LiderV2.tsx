import { forwardRef, useMemo } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { useLoader } from '@react-three/fiber'
import { suspend } from 'suspend-react'
import * as THREE from 'three'

/*
 * O Líder, versão 2: reconstruído a partir da folha de referência (8 vistas + grandes planos da cabeça).
 * - corpo e cabeça são malhas separadas; a cor vem das fotografias, projetadas a partir de cada vista
 *   (pesos por vértice escolhem a melhor vista, com costuras estreitas e suaves);
 * - óculos em 3D (armação, lentes e hastes);
 * - de pé em y = 0, ~1.8 de altura, virado para +Z; `cabecaRef` roda à volta do pescoço.
 */

const BASE = import.meta.env.BASE_URL + 'models/lider2-'

interface Vista {
  nome: string
  u: number[]
  v: number[]
}
interface MetaMalha {
  lo: number[]
  ext: number[]
  vistas: Vista[]
  n: number
}
export interface MetaOculos {
  lenteE: number[][]
  lenteD: number[][]
  Z0: number
  k: number
  cx: number
  hastes: number[][][]
}
interface Meta {
  corpo: MetaMalha
  cabeca: MetaMalha
  oculos: MetaOculos
  pivo: [number, number, number]
  altura: number
}
interface MetaBin {
  count: number
  attrs: { name: string; itemSize: number; type: string; offset: number; normalized: boolean }[]
  index: { offset: number; count: number; type: string }
}

const TIPOS = {
  float32: Float32Array,
  uint16: Uint16Array,
  int8: Int8Array,
  uint8: Uint8Array,
} as const

/** Lê base.json + base.bin; posições quantizadas (uint16) são convertidas para metros com lo/ext. */
async function carregar(base: string, lo: number[], ext: number[]) {
  const [m, bin] = await Promise.all([
    fetch(base + '.json').then((r) => r.json() as Promise<MetaBin>),
    fetch(base + '.bin').then((r) => r.arrayBuffer()),
  ])
  const g = new THREE.BufferGeometry()
  for (const a of m.attrs) {
    const T = TIPOS[a.type as keyof typeof TIPOS] as unknown as new (b: ArrayBuffer, o: number, n: number) => THREE.TypedArray
    const arr = new T(bin, a.offset, m.count * a.itemSize)
    if (a.name === 'position') {
      const p = new Float32Array(arr.length)
      for (let i = 0; i < arr.length; i++) p[i] = lo[i % 3] + (arr[i] / 65535) * ext[i % 3]
      g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    } else {
      g.setAttribute(a.name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized))
    }
  }
  const idx = m.index.type === 'uint16' ? new Uint16Array(bin, m.index.offset, m.index.count) : new Uint32Array(bin, m.index.offset, m.index.count)
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

export function useMeta() {
  return suspend(() => fetch(BASE + 'meta.json').then((r) => r.json() as Promise<Meta>), ['lider2-meta']) as Meta
}

/**
 * Material físico com textura projetada a partir de várias vistas (até 8).
 * Atributos: pesos0/pesos1 (peso de cada vista), mat = (rugosidade, brilho de tecido, verniz, extra).
 */
function materialProjetado(atlas: THREE.Texture, meta: MetaMalha, opts: THREE.MeshPhysicalMaterialParameters, cabelo = false) {
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 8
  atlas.minFilter = THREE.LinearMipmapLinearFilter
  atlas.generateMipmaps = true
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.8,
    sheen: 1,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#5a5864'),
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    specularIntensity: 0.6,
    ...opts,
  })
  const n = meta.n
  const U = meta.vistas.map((v) => new THREE.Vector4(...(v.u as [number, number, number, number])))
  const V = meta.vistas.map((v) => new THREE.Vector4(...(v.v as [number, number, number, number])))
  const dois = n > 4
  m.onBeforeCompile = (s) => {
    s.uniforms.tAtlas = { value: atlas }
    s.uniforms.uU = { value: U }
    s.uniforms.uV = { value: V }
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 pesos0;${dois ? ' attribute vec4 pesos1;' : ''}
        attribute vec4 mat;
        varying vec3 vRest; varying vec4 vW0; varying vec4 vW1; varying vec4 vMat;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRest = position; vW0 = pesos0; vW1 = ${dois ? 'pesos1' : 'vec4(0.0)'}; vMat = mat;`,
      )
    let amostras = ''
    for (let i = 0; i < n; i++) {
      const w = i < 4 ? `vW0.${'xyzw'[i]}` : `vW1.${'xyzw'[i - 4]}`
      amostras += `if (${w} > 0.002) { c += ${w} * texture2D(tAtlas, vec2(dot(uU[${i}], p4), dot(uV[${i}], p4))).rgb; ws += ${w}; }\n`
    }
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tAtlas; uniform vec4 uU[${n}]; uniform vec4 uV[${n}];
        varying vec3 vRest; varying vec4 vW0; varying vec4 vW1; varying vec4 vMat;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec4 p4 = vec4(vRest, 1.0);
          vec3 c = vec3(0.0); float ws = 0.0;
          ${amostras}
          diffuseColor.rgb = c / max(ws, 1e-3);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = vMat.x;`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        material.sheenColor *= vMat.y;
        material.clearcoat = ${cabelo ? '0.0' : 'vMat.z'};`,
      )
  }
  m.customProgramCacheKey = () => `lider2-${n}-${cabelo}`
  return m
}

/* ---------- óculos ---------- */

/** desloca um polígono convexo (sentido qualquer) para fora (d > 0) ou para dentro (d < 0) */
function deslocar(pts: THREE.Vector2[], d: number) {
  const n = pts.length
  let area = 0
  for (let i = 0; i < n; i++) area += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y
  const s = area > 0 ? 1 : -1
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n]
    const b = pts[(i + 1) % n]
    const e1 = p.clone().sub(a).normalize()
    const e2 = b.clone().sub(p).normalize()
    const n1 = new THREE.Vector2(e1.y, -e1.x).multiplyScalar(s)
    const n2 = new THREE.Vector2(e2.y, -e2.x).multiplyScalar(s)
    const bis = n1.clone().add(n2).normalize()
    const k = d / Math.max(0.35, bis.dot(n1))
    return p.clone().addScaledVector(bis, k)
  })
}

/** contorno com cantos arredondados */
function contorno(pts: THREE.Vector2[], r: number, alvo: THREE.Shape | THREE.Path) {
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const a = pts[(i + n - 1) % n]
    const b = pts[(i + 1) % n]
    const ra = Math.min(r, p.distanceTo(a) / 2)
    const rb = Math.min(r, p.distanceTo(b) / 2)
    const p1 = p.clone().add(a.clone().sub(p).setLength(ra))
    const p2 = p.clone().add(b.clone().sub(p).setLength(rb))
    if (i === 0) alvo.moveTo(p1.x, p1.y)
    else alvo.lineTo(p1.x, p1.y)
    alvo.quadraticCurveTo(p.x, p.y, p2.x, p2.y)
  }
  alvo.closePath()
}

/** os óculos do Líder (lentes claras) ou, com `escuras`, uns de sol com as lentes azuis espelhadas (os do Personaije) */
export function Oculos({ o, escuras = false }: { o: MetaOculos; escuras?: boolean }) {
  const { armacao, lentes, hastes } = useMemo(() => {
    const curvar = (g: THREE.BufferGeometry, recuo: number) => {
      const p = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        p.setZ(i, o.Z0 - o.k * (x - o.cx) ** 2 - p.getZ(i) - recuo)
      }
      p.needsUpdate = true
      g.computeVertexNormals()
      return g
    }
    const aro = 0.0042
    const formas: THREE.Shape[] = []
    const vidros: THREE.Shape[] = []
    for (const l of [o.lenteE, o.lenteD]) {
      const pts = l.map(([x, y]) => new THREE.Vector2(x, y))
      const fora = new THREE.Shape()
      contorno(deslocar(pts, aro), 0.013, fora)
      const furo = new THREE.Path()
      contorno(deslocar(pts, -aro), 0.009, furo)
      fora.holes.push(furo)
      formas.push(fora)
      const v = new THREE.Shape()
      contorno(deslocar(pts, -aro * 0.5), 0.01, v)
      vidros.push(v)
    }
    // ponte entre as duas lentes
    const e = o.lenteE[1]
    const d = o.lenteD[0]
    const ponte = new THREE.Shape()
    const yb = Math.max(e[1], d[1]) - 0.004
    ponte.moveTo(e[0] - 0.003, yb + 0.0005)
    ponte.quadraticCurveTo((e[0] + d[0]) / 2, yb + 0.0045, d[0] + 0.003, yb + 0.0005)
    ponte.lineTo(d[0] + 0.003, yb - 0.0035)
    ponte.quadraticCurveTo((e[0] + d[0]) / 2, yb + 0.0005, e[0] - 0.003, yb - 0.0035)
    ponte.closePath()
    formas.push(ponte)
    const armacao = curvar(
      new THREE.ExtrudeGeometry(formas, { depth: 0.0055, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 10 }),
      0,
    )
    const lentes = curvar(new THREE.ShapeGeometry(vidros, 10), 0.0022)
    const hastes = o.hastes.map(
      (h) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(h.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), 48, 0.0026, 8, false),
    )
    return { armacao, lentes, hastes }
  }, [o])
  const preto = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#0c0c0e', roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    [],
  )
  const vidro = useMemo(
    () =>
      escuras
        ? new THREE.MeshPhysicalMaterial({
            color: '#1e5a8c',
            roughness: 0.1,
            metalness: 0.6,
            clearcoat: 1,
            clearcoatRoughness: 0.05,
            sheen: 1,
            sheenColor: new THREE.Color('#3fb6e8'),
            transparent: true,
            opacity: 0.94,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#dfe8ee',
            roughness: 0.04,
            metalness: 0,
            transparent: true,
            opacity: 0.14,
            envMapIntensity: 1.6,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
    [escuras],
  )
  return (
    <group>
      <mesh geometry={armacao} material={preto} castShadow />
      <mesh geometry={lentes} material={vidro} renderOrder={2} />
      {hastes.map((h, i) => (
        <mesh key={i} geometry={h} material={preto} castShadow />
      ))}
    </group>
  )
}

export type LiderV2Props = ThreeElements['group'] & {
  /** grupo com pivô no pescoço (para rodar/abanar a cabeça) */
  cabecaRef?: React.Ref<THREE.Group>
}

/** O Líder (V2), de pé em y = 0, ~1.8 de altura, virado para +Z. Suspende enquanto carrega. */
export const LiderV2 = forwardRef<THREE.Group, LiderV2Props>(function LiderV2({ cabecaRef, ...props }, ref) {
  const meta = useMeta()
  const geoCorpo = suspend(() => carregar(BASE + 'corpo', meta.corpo.lo, meta.corpo.ext), ['lider2-corpo']) as THREE.BufferGeometry
  const geoCabeca = suspend(() => carregar(BASE + 'cabeca', meta.cabeca.lo, meta.cabeca.ext), ['lider2-cabeca']) as THREE.BufferGeometry
  const [atlasCorpo, atlasCabeca] = useLoader(THREE.TextureLoader, [BASE + 'corpo.jpg', BASE + 'cabeca.jpg'])
  const matCorpo = useMemo(() => materialProjetado(atlasCorpo, meta.corpo, {}), [atlasCorpo, meta])
  const matCabeca = useMemo(
    () =>
      materialProjetado(atlasCabeca, meta.cabeca, {
        sheenColor: new THREE.Color('#6b6670'),
        sheenRoughness: 0.35,
        specularIntensity: 0.45,
      }, true),
    [atlasCabeca, meta],
  )
  const [px, py, pz] = meta.pivo
  return (
    <group ref={ref} {...props}>
      <mesh geometry={geoCorpo} material={matCorpo} castShadow receiveShadow />
      <group position={[px, py, pz]}>
        <group ref={cabecaRef}>
          <group position={[-px, -py, -pz]}>
            <mesh geometry={geoCabeca} material={matCabeca} castShadow receiveShadow />
            <Oculos o={meta.oculos} />
          </group>
        </group>
      </group>
    </group>
  )
})

export default LiderV2
