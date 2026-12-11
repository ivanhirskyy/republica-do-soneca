// Cadeira gaming vermelha e preta do quarto do Soneca, com medidas de uma cadeira a sério:
// assento a 47 cm do chão, 50 cm de largo, costas até 1,27 m, base de cinco pés com rodinhas.
// Origem no centro da base, no chão; o assento está virado para -z.
import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { mat } from './pecas'

/** silhueta das costas (origem em baixo ao centro): abas largas em baixo, ombros e cabeça mais estreita */
function costasForma() {
  const s = new THREE.Shape()
  const lado = [
    [0.2, 0],
    [0.245, 0.06],
    [0.255, 0.42],
    [0.24, 0.52],
    [0.17, 0.57],
    [0.155, 0.62],
    [0.16, 0.74],
  ] as const
  s.moveTo(-lado[0][0], lado[0][1])
  for (const [x, y] of lado) s.lineTo(-x, y)
  s.quadraticCurveTo(-0.16, 0.79, -0.1, 0.79)
  s.lineTo(0.1, 0.79)
  s.quadraticCurveTo(0.16, 0.79, 0.16, 0.74)
  for (let i = lado.length - 1; i >= 0; i--) s.lineTo(lado[i][0], lado[i][1])
  s.closePath()
  return s
}

export function CadeiraGaming(g: JSX.IntrinsicElements['group']) {
  const m = useMemo(() => {
    const forma = costasForma()
    const bevel = { bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 10 }
    return {
      vermelho: mat('#b51c22', 0.55, { clearcoat: 0.25, clearcoatRoughness: 0.6 }),
      preto: mat('#1b1b1d', 0.6, { clearcoat: 0.2, clearcoatRoughness: 0.7 }),
      plastico: mat('#111113', 0.45),
      cromado: mat('#8d9096', 0.3, { metalness: 0.8 }),
      costas: new THREE.ExtrudeGeometry(forma, { depth: 0.07, ...bevel }),
      painel: new THREE.ExtrudeGeometry(forma, { depth: 0.01, ...bevel, bevelThickness: 0.008, bevelSize: 0.008 }),
    }
  }, [])
  const R = (args: [number, number, number], pos: [number, number, number], mt: THREE.Material, r = 0.02) => (
    <RoundedBox args={args} radius={r} smoothness={3} position={pos} material={mt} />
  )
  return (
    <group {...g}>
      {/* base de cinco pés com rodinhas */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i * 2 * Math.PI) / 5 + 0.3
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0.15, 0.085, 0]} rotation-z={-0.08} material={m.plastico}>
              <boxGeometry args={[0.28, 0.035, 0.045]} />
            </mesh>
            <mesh position={[0.29, 0.07, 0]} material={m.plastico}>
              <cylinderGeometry args={[0.012, 0.012, 0.04, 8]} />
            </mesh>
            <mesh position={[0.3, 0.03, 0]} rotation-x={Math.PI / 2} material={m.plastico}>
              <cylinderGeometry args={[0.03, 0.03, 0.035, 14]} />
            </mesh>
          </group>
        )
      })}
      <mesh position={[0, 0.1, 0]} material={m.plastico}>
        <cylinderGeometry args={[0.045, 0.055, 0.06, 16]} />
      </mesh>
      {/* pistão a gás com a capa telescópica */}
      <mesh position={[0, 0.2, 0]} material={m.plastico}>
        <cylinderGeometry args={[0.035, 0.04, 0.14, 16]} />
      </mesh>
      <mesh position={[0, 0.31, 0]} material={m.cromado}>
        <cylinderGeometry args={[0.022, 0.022, 0.1, 12]} />
      </mesh>
      {/* mecanismo por baixo do assento, com a alavanca */}
      {R([0.24, 0.04, 0.26], [0, 0.37, 0], m.plastico, 0.01)}
      <mesh position={[0.17, 0.37, -0.06]} rotation-z={Math.PI / 2} material={m.plastico}>
        <cylinderGeometry args={[0.008, 0.008, 0.1, 6]} />
      </mesh>
      {/* assento: almofada vermelha ao centro e abas pretas dos lados */}
      {R([0.36, 0.075, 0.47], [0, 0.43, 0], m.vermelho, 0.03)}
      {[-1, 1].map((k) => (
        <group key={k}>
          {R([0.075, 0.1, 0.47], [k * 0.215, 0.445, 0], m.preto, 0.035)}
          {/* braços: poste e apoio */}
          {R([0.035, 0.22, 0.06], [k * 0.285, 0.5, 0.04], m.plastico, 0.01)}
          {R([0.05, 0.03, 0.08], [k * 0.27, 0.39, 0.04], m.plastico, 0.01)}
          {R([0.075, 0.03, 0.25], [k * 0.285, 0.625, 0.01], m.plastico, 0.014)}
        </group>
      ))}
      {/* costas ligeiramente reclinadas */}
      <group position={[0, 0.46, 0.2]} rotation-x={0.12}>
        <mesh geometry={m.costas} material={m.preto} />
        <mesh geometry={m.painel} material={m.vermelho} position={[0, 0.03, -0.015]} scale={[0.6, 0.93, 1]} />
        {/* rasgos do cinto das costas */}
        {[-0.08, 0.08].map((x) => (
          <group key={x}>{R([0.035, 0.07, 0.012], [x, 0.7, -0.02], m.plastico, 0.012)}</group>
        ))}
        {/* almofada da cabeça e almofada lombar */}
        {R([0.22, 0.11, 0.06], [0, 0.575, -0.045], m.preto, 0.03)}
        {R([0.28, 0.13, 0.07], [0, 0.17, -0.05], m.preto, 0.035)}
      </group>
    </group>
  )
}
