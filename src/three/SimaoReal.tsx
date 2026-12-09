import { forwardRef, useImperativeHandle, useMemo } from 'react'
import { suspend } from 'suspend-react'
import * as THREE from 'three'
import { carregarMalha } from './malha'

interface MetaCao {
  bones: string[]
  parent: Record<string, string | null>
  pos: Record<string, [number, number, number]>
  olhos: [number, number, number][]
  nariz: [number, number, number]
  olhoRaio?: number
  // linhas na superfície: [x, y, z, nx, ny, nz]
  boca?: number[][]
  // dentes: [x, y, z, comprimento, raio]; língua: [x, y, z, rx, ry, rz]
  dentes?: { cima: number[][]; baixo: number[][] }
  lingua?: number[]
  filtro?: number[][]
  pontos: { pila: [number, number, number]; traseiro: [number, number, number] }
}

/** Camada das cascas de pelo: a câmara principal vê-a, as sombras de contacto não. */
export const CAMADA_PELO = 1

export type Ossos = Record<string, THREE.Bone>

export interface CaoHandle {
  ossos: Ossos
  raiz: THREE.Group
}

export function materialPelo() {
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.85,
    sheen: 0.6,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#d9925a'),
  })
}

/** Camada de pelo (shell texturing): a malha é repetida, empurrada pela normal, e só ficam os "fios". */
function materialCamada(h: number, comprimento: number, densidade: number, focinho: THREE.Vector3) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uH = { value: h }
    s.uniforms.uLen = { value: comprimento }
    s.uniforms.uDens = { value: densidade }
    s.uniforms.uFocinho = { value: focinho }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
      uniform float uH; uniform float uLen; varying vec3 vRest; varying vec3 vRestN;`)
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
        vRest = position; vRestN = normal;
        transformed += normalize(objectNormal) * uH * uLen;
        transformed += vec3(-0.45, -0.35, 0.0) * uH * uH * uLen;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uH; uniform float uDens; uniform vec3 uFocinho; varying vec3 vRest; varying vec3 vRestN;
        float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // fios em colunas 2D (triplanar pela normal de repouso): cada fio atravessa todas as camadas
        vec3 an = abs(normalize(vRestN));
        vec2 q = an.x > an.y && an.x > an.z ? vRest.yz + vec2(0.0, 17.0) : (an.y > an.z ? vRest.xz + vec2(31.0, 0.0) : vRest.xy);
        q *= uDens;
        vec2 cel = floor(q);
        float rnd = hash12(cel);
        vec2 jit = vec2(hash12(cel + 7.1), hash12(cel + 3.7)) * 0.5 - 0.25;
        float r = length(fract(q) - 0.5 - jit);
        if (rnd < uH || r > 0.48 * (1.0 - uH / max(rnd, 0.001))) discard;
        // sem pelo dentro da boca (rosa)
        if (vColor.r > 5.0 * vColor.g) discard;
        // pelo rente no focinho: deixa ver a boca e o nariz
        if (uH > 0.15 + 0.85 * smoothstep(0.06, 0.11, distance(vRest, uFocinho))) discard;
        diffuseColor.rgb *= mix(0.62, 1.08, uH) * (0.9 + 0.2 * rnd);`,
      )
  }
  return m
}

export const SimaoReal = forwardRef<CaoHandle, { material?: THREE.Material; camadas?: number }>(function SimaoReal({ material, camadas = 10 }, ref) {
  const meta = suspend(() => fetch(import.meta.env.BASE_URL + 'models/simao-meta.json').then((r) => r.json()), ['simao-meta']) as MetaCao
  const corpo = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/simao-corpo'), ['simao-corpo']) as THREE.BufferGeometry
  const orelhas = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/simao-orelhas'), ['simao-orelhas']) as THREE.BufferGeometry
  const maxilar = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/simao-maxilar'), ['simao-maxilar']) as THREE.BufferGeometry

  const montagem = useMemo(() => {
    const ossos: Ossos = {}
    for (const nome of meta.bones) {
      const b = new THREE.Bone()
      b.name = nome
      ossos[nome] = b
    }
    for (const nome of meta.bones) {
      const pai = meta.parent[nome]
      const p = new THREE.Vector3(...meta.pos[nome])
      if (pai) {
        p.sub(new THREE.Vector3(...meta.pos[pai]))
        ossos[pai].add(ossos[nome])
      }
      ossos[nome].position.copy(p)
    }
    const raiz = new THREE.Group()
    raiz.add(ossos.root)
    raiz.updateMatrixWorld(true)
    const esqueleto = new THREE.Skeleton(meta.bones.map((n) => ossos[n]))
    const mat = material ?? materialPelo()
    const geos = [corpo, orelhas, maxilar]
    const malhas = geos.map((g) => new THREE.SkinnedMesh(g, mat))
    for (let i = 1; i <= camadas; i++) {
      const mc = materialCamada(i / camadas, 0.0075, 480, new THREE.Vector3(...meta.nariz))
      for (const g of geos) malhas.push(new THREE.SkinnedMesh(g, mc))
    }
    const base = geos.length
    malhas.forEach((m, i) => {
      m.castShadow = i < base
      m.receiveShadow = i < base
      m.frustumCulled = false
      // o raycast de uma SkinnedMesh é feito no CPU, triângulo a triângulo: desligado (ver CAMADA_PELO e o proxy abaixo)
      m.raycast = () => {}
      if (i >= base) m.layers.set(CAMADA_PELO)
      raiz.add(m)
      m.bind(esqueleto, new THREE.Matrix4())
    })
    // alvo invisível e barato para cliques/hover
    corpo.computeBoundingBox()
    const bb = corpo.boundingBox!
    const tam = bb.getSize(new THREE.Vector3())
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(tam.x, tam.y, tam.z), new THREE.MeshBasicMaterial({ visible: false }))
    bb.getCenter(proxy.position)
    raiz.add(proxy)
    // pontos presos ao tronco (engordam com ele): abertura da bainha (xixi) e traseiro (cocó)
    const corpoPos = new THREE.Vector3(...meta.pos.corpo)
    const prender = (o: THREE.Object3D, p: [number, number, number]) => {
      const g = new THREE.Group()
      g.position.set(...p).sub(corpoPos)
      g.add(o)
      ossos.corpo.add(g)
    }
    // a bainha e o escroto fazem parte da malha (com pelo); aqui só a pontinha rosada dentro da abertura
    const ponta = new THREE.Mesh(
      new THREE.SphereGeometry(0.0062, 16, 12),
      new THREE.MeshPhysicalMaterial({ color: '#c46a68', roughness: 0.35, clearcoat: 0.5 }),
    )
    ponta.scale.set(1.25, 1, 1)
    prender(ponta, [meta.pontos.pila[0] - 0.006, meta.pontos.pila[1] + 0.001, 0])
    const pila = new THREE.Bone()
    prender(pila, meta.pontos.pila)
    ossos.pila = pila
    const traseiro = new THREE.Bone()
    prender(traseiro, meta.pontos.traseiro)
    ossos.traseiro = traseiro
    // ânus: anel de pele com pregas, virado para trás/baixo, dentro da reentrância da malha.
    // formar(furo, saida) abre o anel à volta do que está a sair: o furo alarga, a pele estica e afina e as pregas desaparecem.
    const R0 = 0.0085
    const T0 = 0.0042
    const NU = 48
    const NV = 10
    const anel = new THREE.TorusGeometry(R0, T0, NV, NU)
    const pa = anel.attributes.position as THREE.BufferAttribute
    const furoBase = R0 - T0
    const fundo = new THREE.Mesh(new THREE.CircleGeometry(R0, 32), new THREE.MeshBasicMaterial({ color: '#1e0d0a' }))
    let ultimo = ''
    const formar = (furo: number, saida: number) => {
      const chave = furo.toFixed(5) + saida.toFixed(5)
      if (chave === ultimo) return
      ultimo = chave
      const h = Math.max(furoBase * 0.55, furo)
      const esticado = Math.max(0, h - furoBase)
      // esticado fica um colar de pele inchado e rosado à volta do que sai
      const tubo = Math.max(0.0045, T0 * Math.sqrt(furoBase / Math.max(h, furoBase)))
      const R = h + tubo
      const pregas = THREE.MathUtils.clamp(1 - esticado / 0.003, 0, 1)
      for (let j = 0; j <= NV; j++)
        for (let i = 0; i <= NU; i++) {
          const u = (i / NU) * Math.PI * 2
          const v = (j / NV) * Math.PI * 2
          const prega = (0.5 + 0.5 * Math.cos(u * 11)) * pregas
          const rr = R + tubo * Math.cos(v) - 0.0011 * prega
          // esticado, a borda de dentro sai mais (como uma manga à volta do cocó)
          const manga = saida * (0.6 + 0.4 * Math.max(0, -Math.cos(v)))
          pa.setXYZ(i + j * (NU + 1), rr * Math.cos(u), rr * Math.sin(u), tubo * Math.sin(v) * 0.55 - 0.0008 * prega + manga)
        }
      pa.needsUpdate = true
      anel.computeVertexNormals()
      fundo.scale.setScalar(R / R0)
      fundo.position.z = -0.0015 + saida * 0.5
    }
    formar(furoBase, 0)
    const cu = new THREE.Bone()
    cu.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.98, -0.2, 0).normalize())
    cu.add(new THREE.Mesh(anel, new THREE.MeshPhysicalMaterial({ color: '#a8564d', roughness: 0.4, clearcoat: 0.4 })))
    cu.add(fundo)
    cu.position.set(-0.002, -0.0004, 0)
    cu.userData.formar = formar
    traseiro.add(cu)
    ossos.anel = cu

    // olhos e nariz presos ao osso da cabeça
    const cab = ossos.cabeca
    const cabPos = new THREE.Vector3(...meta.pos.cabeca)
    const olhoMat = new THREE.MeshPhysicalMaterial({ color: '#2a1206', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 })
    for (const o of meta.olhos) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(meta.olhoRaio ?? 0.023, 32, 24), olhoMat)
      e.position.set(o[0], o[1], o[2]).sub(cabPos)
      cab.add(e)
    }
    const nariz = new THREE.Mesh(
      new THREE.SphereGeometry(0.027, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: '#141011', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    )
    nariz.scale.set(0.8, 0.75, 1.15)
    nariz.position.set(...meta.nariz).sub(cabPos)
    cab.add(nariz)
    // lábios: linha preta fina pousada na pele, do canto da boca, por baixo do nariz, ao outro canto; e o sulco nariz-lábio
    const labioMat = new THREE.MeshStandardMaterial({ color: '#1a1110', roughness: 0.35 })
    const linha = (pts: number[][], raio: number, pontas: number) => {
      // pontas: quanto a linha afina nas pontas (0 = nada, 1 = até zero)
      const curva = new THREE.CatmullRomCurve3(
        pts.map((q) => new THREE.Vector3(q[0] + q[3] * 0.0006, q[1] + q[4] * 0.0006, q[2] + q[5] * 0.0006).sub(cabPos)),
      )
      const seg = pts.length * 12
      const lados = 8
      const g = new THREE.TubeGeometry(curva, seg, raio, lados, false)
      const pa = g.attributes.position as THREE.BufferAttribute
      const c = new THREE.Vector3()
      const v = new THREE.Vector3()
      for (let i = 0; i <= seg; i++) {
        const t = i / seg
        curva.getPointAt(t, c)
        // mais grossa ao meio (por baixo do nariz), fina nos cantos da boca
        const k = pontas * Math.pow(Math.sin(Math.PI * t), 0.6) + (1 - pontas)
        for (let j = 0; j <= lados; j++) {
          const idx = i * (lados + 1) + j
          v.fromBufferAttribute(pa, idx).sub(c).multiplyScalar(k).add(c)
          pa.setXYZ(idx, v.x, v.y, v.z)
        }
      }
      g.computeVertexNormals()
      cab.add(new THREE.Mesh(g, labioMat))
    }
    if (meta.boca) linha(meta.boca, 0.0032, 0.6)
    if (meta.filtro) linha(meta.filtro, 0.0013, 0.5)

    // boca por dentro: dentes de cima presos à cabeça, de baixo e língua ao maxilar (escondidos com a boca fechada)
    const mx = ossos.maxilar
    if (mx && meta.dentes) {
      const mxPos = new THREE.Vector3(...meta.pos.maxilar)
      const denteMat = new THREE.MeshPhysicalMaterial({ color: '#f1e9d6', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 })
      const dente = (d: number[], osso: THREE.Object3D, origem: THREE.Vector3, paraCima: boolean) => {
        // caninos (compridos) bicudos, os outros rombos
        const ponta = d[3] > 0.011 ? 0.12 : 0.45
        const g = new THREE.CylinderGeometry(d[4] * ponta, d[4], d[3], 10, 1)
        if (!paraCima) g.rotateX(Math.PI)
        const m = new THREE.Mesh(g, denteMat)
        m.position.set(d[0], d[1], d[2]).sub(origem)
        osso.add(m)
      }
      for (const d of meta.dentes.cima) dente(d, cab, cabPos, false)
      for (const d of meta.dentes.baixo) dente(d, mx, mxPos, true)
      if (meta.lingua) {
        const l = meta.lingua
        const lingua = new THREE.Mesh(
          new THREE.SphereGeometry(1, 24, 12),
          new THREE.MeshPhysicalMaterial({ color: '#c8575f', roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
        )
        lingua.scale.set(l[3], l[4], l[5])
        lingua.position.set(l[0], l[1], l[2]).sub(mxPos)
        mx.add(lingua)
      }
    }
    return { raiz, ossos }
  }, [meta, corpo, orelhas, maxilar, material, camadas])

  useImperativeHandle(ref, () => ({ ossos: montagem.ossos, raiz: montagem.raiz }), [montagem])
  return <primitive object={montagem.raiz} />
})
