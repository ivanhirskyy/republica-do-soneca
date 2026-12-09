import { useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import { suspend } from 'suspend-react'
import * as THREE from 'three'
import { carregarMalha } from './malha'

/** Material que mistura a fotografia (frente) com a cor de base (cabelo/pele) por vértice. */
export function materialFoto(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float photo;\nvarying float vPhoto;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPhoto = photo;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPhoto;')
      .replace('#include <map_fragment>', '')
      .replace(
        '#include <color_fragment>',
        `vec4 texel = texture2D( map, vMapUv );
         diffuseColor.rgb = mix( vColor.rgb, texel.rgb, vPhoto );`,
      )
  }
  return m
}

export function CabecaReal(props: JSX.IntrinsicElements['group']) {
  const geo = suspend(() => carregarMalha(import.meta.env.BASE_URL + 'models/lider-cabeca'), ['lider-cabeca'])
  const foto = useLoader(THREE.TextureLoader, import.meta.env.BASE_URL + 'models/lider-foto.jpg')
  const mat = useMemo(() => {
    foto.colorSpace = THREE.SRGBColorSpace
    foto.anisotropy = 8
    return materialFoto(foto)
  }, [foto])
  return (
    <group {...props}>
      <mesh geometry={geo} material={mat} castShadow receiveShadow />
    </group>
  )
}
