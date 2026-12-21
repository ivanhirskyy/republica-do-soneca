// O que várias divisões da mobília partilham: as texturas de canvas (colcha, tapete, madeira), a planta num vaso e o
// sofá simples.
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, rnd, textura, type V3 } from './pecas'

export function useTexturas() {
  return useMemo(() => {
    // colcha com padrão animal (manchas castanhas escuras com miolo claro sobre bege)
    const animal = textura(
      512,
      (c, n) => {
        c.fillStyle = '#c9a77c'
        c.fillRect(0, 0, n, n)
        for (let k = 0; k < 140; k++) {
          const x = rnd(0, n)
          const y = rnd(0, n)
          const r = rnd(10, 26)
          c.fillStyle = '#3a2416'
          c.beginPath()
          c.ellipse(x, y, r, r * rnd(0.6, 0.9), rnd(0, 3), 0, 7)
          c.fill()
          c.fillStyle = '#9a6b42'
          c.beginPath()
          c.ellipse(x, y, r * 0.55, r * 0.4, rnd(0, 3), 0, 7)
          c.fill()
        }
      },
      2,
    )
    // tapete bege com cercadura
    const tapete = textura(512, (c, n) => {
      c.fillStyle = '#d8ccb4'
      c.fillRect(0, 0, n, n)
      c.strokeStyle = '#7b6a55'
      c.lineWidth = 10
      c.strokeRect(24, 24, n - 48, n - 48)
      c.lineWidth = 4
      c.strokeRect(48, 48, n - 96, n - 96)
      c.fillStyle = '#9c8a70'
      for (let i = 0; i < 6; i++) {
        c.beginPath()
        c.arc(n / 2, n / 2, 40 + i * 18, 0, 7)
        c.lineWidth = 3
        c.strokeStyle = i % 2 ? '#9c8a70' : '#6d5d49'
        c.stroke()
      }
      const img = c.getImageData(0, 0, n, n)
      for (let i = 0; i < img.data.length; i += 4) {
        const r = (Math.random() - 0.5) * 18
        img.data[i] += r
        img.data[i + 1] += r
        img.data[i + 2] += r
      }
      c.putImageData(img, 0, 0)
    })
    const madeira = textura(256, (c, n) => {
      c.fillStyle = '#6b4126'
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 90; k++) {
        c.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '150,95,55'},${rnd(0.1, 0.3)})`
        c.lineWidth = rnd(0.5, 2)
        c.beginPath()
        const y = rnd(0, n)
        c.moveTo(0, y)
        c.bezierCurveTo(n / 3, y + rnd(-8, 8), (2 * n) / 3, y + rnd(-8, 8), n, y)
        c.stroke()
      }
    })
    return { animal, tapete, madeira }
  }, [])
}

/** planta num vaso: folhagem em bolas verdes */
export function Planta({ p, alt, larg = 0.35 }: { p: V3; alt: number; larg?: number }) {
  const folhas = useMemo(
    () =>
      Array.from({ length: 9 }, () => ({
        o: [rnd(-1, 1) * larg * 0.6, alt * rnd(0.55, 1), rnd(-1, 1) * larg * 0.6] as V3,
        r: rnd(0.09, 0.17) * (larg / 0.35),
        c: `hsl(${rnd(95, 130)}, ${rnd(35, 55)}%, ${rnd(22, 34)}%)`,
      })),
    [alt, larg],
  )
  return (
    <group position={p}>
      <mesh position={[0, 0.13, 0]} material={mat('#b8714a', 0.8)} castShadow>
        <cylinderGeometry args={[0.13, 0.1, 0.26, 16]} />
      </mesh>
      <mesh position={[0, alt * 0.45, 0]} material={mat('#4d3a22', 0.9)}>
        <cylinderGeometry args={[0.012, 0.015, alt * 0.8, 6]} />
      </mesh>
      {folhas.map((f, i) => (
        <mesh key={i} position={f.o} material={mat(f.c, 0.75)} castShadow>
          <icosahedronGeometry args={[f.r, 1]} />
        </mesh>
      ))}
    </group>
  )
}

/** sofá ao longo de z (0..comp), fundo em x (0..0,9), costas do lado x = 0 */
export function Sofa({ comp, m, m2, ...g }: { comp: number; m: THREE.Material; m2: THREE.Material } & JSX.IntrinsicElements['group']) {
  const n = Math.round(comp / 0.7)
  const a = (comp - 0.36) / n
  return (
    <group {...g}>
      <B p={[0, 0, 0]} s={[0.9, 0.42, comp]} m={m} />
      <B p={[0, 0.42, 0]} s={[0.22, 0.45, comp]} m={m2} />
      <B p={[0, 0.42, 0]} s={[0.9, 0.22, 0.18]} m={m2} />
      <B p={[0, 0.42, comp - 0.18]} s={[0.9, 0.22, 0.18]} m={m2} />
      {Array.from({ length: n }, (_, i) => (
        <B key={i} p={[0.22, 0.42, 0.19 + i * a]} s={[0.66, 0.1, a - 0.02]} m={m} />
      ))}
    </group>
  )
}
