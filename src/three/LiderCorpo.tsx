import { forwardRef, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import { suspend } from 'suspend-react'
import * as THREE from 'three'
import { carregarMalha } from './malha'
import { CabecaReal } from './Cabeca'

interface Vista {
  nome: string
  ax: [number, number]
  s: number
  sy: number
  cx: number
  bot: number
}
interface MetaCorpo {
  W: number
  H: number
  vistas: Vista[]
  altura: number
  pescoco: [number, number, number]
  cabeca: { pos: [number, number, number]; escala: number }
}

export function useMetaCorpo() {
  return suspend(() => fetch(import.meta.env.BASE_URL + 'models/lider-corpo-meta.json').then((r) => r.json() as Promise<MetaCorpo>), ['lider-corpo-meta']) as MetaCorpo
}

/**
 * Corpo inteiro reconstruído da folha de referência (6 vistas).
 * A cor de cada ponto vem das fotografias, projetadas a partir de cada vista e misturadas pela orientação.
 */
export const LiderCorpo = forwardRef<THREE.Mesh>(function LiderCorpo(_, ref) {
  const meta = useMetaCorpo()
  const geo = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/lider-corpo'), ['lider-corpo']) as THREE.BufferGeometry
  const folha = useLoader(THREE.TextureLoader, import.meta.env.BASE_URL + 'models/lider-folha.jpg')

  const mat = useMemo(() => {
    folha.colorSpace = THREE.SRGBColorSpace
    folha.anisotropy = 8
    folha.generateMipmaps = true
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.72, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#3a3840') })
    const v = meta.vistas
    const u = {
      tFolha: { value: folha },
      uAx: { value: v.map((x) => new THREE.Vector2(...x.ax)) },
      uS: { value: v.map((x) => x.s) },
      uSy: { value: v.map((x) => x.sy) },
      uCx: { value: v.map((x) => x.cx) },
      uBot: { value: v.map((x) => x.bot) },
      uTam: { value: new THREE.Vector2(meta.W, meta.H) },
    }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec3 pesos0; attribute vec3 pesos1;
          varying vec3 vRest; varying vec3 vP0; varying vec3 vP1;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vRest = position; vP0 = pesos0; vP1 = pesos1;`,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D tFolha; uniform vec2 uAx[6]; uniform float uS[6]; uniform float uSy[6];
          uniform float uCx[6]; uniform float uBot[6]; uniform vec2 uTam;
          varying vec3 vRest; varying vec3 vP0; varying vec3 vP1;
          vec3 vista(int i) {
            float u = uCx[i] + uS[i] * (uAx[i].x * vRest.x + uAx[i].y * vRest.z);
            float v = uBot[i] - uSy[i] * vRest.y;
            return texture2D(tFolha, vec2(u / uTam.x, 1.0 - v / uTam.y)).rgb;
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float wsum = vP0.x + vP0.y + vP0.z + vP1.x + vP1.y + vP1.z + 1e-4;
          vec3 c = vista(0) * vP0.x + vista(1) * vP0.y + vista(2) * vP0.z + vista(3) * vP1.x + vista(4) * vP1.y + vista(5) * vP1.z;
          diffuseColor.rgb = c / wsum;`,
        )
    }
    return m
  }, [folha, meta])

  return <mesh ref={ref} geometry={geo} material={mat} castShadow receiveShadow />
})

/** O Líder de corpo inteiro: corpo da folha de referência + cabeça reconstruída da fotografia real. */
export const LiderCompleto = forwardRef<THREE.Group, { cabecaRef?: React.Ref<THREE.Group> }>(function LiderCompleto({ cabecaRef }, ref) {
  const meta = useMetaCorpo()
  const { pos, escala } = meta.cabeca
  // pivô no pescoço (por baixo do queixo, ligeiramente atrás do nariz)
  const pivo: [number, number, number] = [pos[0], pos[1] - 0.17, pos[2] - 0.12]
  return (
    <group ref={ref}>
      <LiderCorpo />
      <group position={pivo}>
        <group ref={cabecaRef}>
          <group position={[pos[0] - pivo[0], pos[1] - pivo[1], pos[2] - pivo[2]]} scale={escala}>
            <CabecaReal />
          </group>
        </group>
      </group>
    </group>
  )
})
