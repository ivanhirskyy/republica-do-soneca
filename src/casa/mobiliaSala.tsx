// A mobília da sala: o sofá grande e o cadeirão da mesma família, o quadro do Soneca bebé, a mesinha, o móvel da TV,
// as plantas e a moldura de gesso no teto.
import { useMemo } from 'react'
import * as THREE from 'three'
import quadroBebe from './img/quadro_bebe.jpg'
import { B, mat, textura, type V3 } from './pecas'
import { MesinhaSala, MovelTV, PlantasCanto } from './Sala'
import { SOFA_SALA } from './sofaSala'
import { Planta, useTexturas } from './mobiliaComum'

/** cadeirão pequeno da sala (foto): tecido azul-marinho com pintinhas, costas em gomos, braços enrolados
 *  com frente de madeira entalhada e cordão; origem no meio das costas, no chão, virado para -z */
function Cadeirao({ lugares = 1, ...g }: { lugares?: number } & JSX.IntrinsicElements['group']) {
  const S = 0.6 * lugares
  const sofa = lugares === 3
  const assento = sofa ? SOFA_SALA.altura : 0.555
  const frente = sofa ? SOFA_SALA.frente : 0.88
  const base = assento - 0.125
  const encosto = sofa ? SOFA_SALA.encosto : 0.22
  const W = S + 0.34
  const h = W / 2
  const tex = useMemo(
    () =>
      textura(
        256,
        (c, n) => {
          c.fillStyle = '#2c3549'
          c.fillRect(0, 0, n, n)
          // grega discreta em tom mais escuro
          c.strokeStyle = 'rgba(15,20,32,0.55)'
          c.lineWidth = 3
          for (let y = 16; y < n; y += 64)
            for (let x = 0; x < n; x += 32) {
              c.beginPath()
              c.moveTo(x, y + 16)
              c.lineTo(x, y)
              c.lineTo(x + 24, y)
              c.lineTo(x + 24, y + 12)
              c.lineTo(x + 10, y + 12)
              c.lineTo(x + 10, y + 6)
              c.stroke()
            }
          // pintinhas claras
          c.fillStyle = '#9aa6bb'
          for (let y = 0; y < n; y += 32)
            for (let x = (y / 32) % 2 ? 16 : 0; x < n; x += 32) c.fillRect(x + 6, y + 6, 4, 3)
          const img = c.getImageData(0, 0, n, n)
          for (let i = 0; i < img.data.length; i += 4) {
            const r = (Math.random() - 0.5) * 14
            img.data[i] += r
            img.data[i + 1] += r
            img.data[i + 2] += r
          }
          c.putImageData(img, 0, 0)
        },
        3,
      ),
    [],
  )
  const tecido = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), [tex])
  const madeira = mat('#5e3820', 0.45, { clearcoat: 0.4 })
  const cordao = mat('#c9a77a', 0.6)
  const lug = Array.from({ length: lugares }, (_, i) => -S / 2 + 0.3 + i * 0.6)
  return (
    <group {...g}>
      {/* base de madeira e pés */}
      <B p={[-h, 0.05, -0.9]} s={[W, 0.1, 0.86]} m={madeira} />
      {[-h + 0.05, h - 0.09].map((x) =>
        [-0.86, -0.12].map((z) => <B key={`${x}${z}`} p={[x, 0, z]} s={[0.05, 0.05, 0.05]} m={madeira} />),
      )}
      {/* frente do assento, com cordão */}
      <B p={[-S / 2, 0.15, -frente]} s={[S, base - 0.15, frente - 0.18]} m={tecido} />
      <B p={[-S / 2, (0.15 + base) / 2, -frente - 0.005]} s={[S, 0.015, 0.01]} m={cordao} />
      <B p={[-S / 2, 0.15, -frente - 0.005]} s={[S, 0.015, 0.01]} m={cordao} />
      {/* almofadas do assento */}
      {lug.map((x) => (
        <mesh key={x} position={[x, assento - 0.065, -(frente + encosto) / 2]} material={tecido} castShadow receiveShadow>
          <boxGeometry args={[0.59, 0.13, frente - encosto]} />
        </mesh>
      ))}
      {/* braços enrolados, com a frente de madeira entalhada */}
      {[-1, 1].map((l) => (
        <group key={l}>
          <B p={[l < 0 ? -h : h - 0.17, 0.15, -0.86]} s={[0.17, 0.45, 0.76]} m={tecido} />
          <mesh position={[l * (h - 0.07), 0.62, -0.5]} rotation-x={Math.PI / 2} material={tecido} castShadow>
            <capsuleGeometry args={[0.105, 0.62, 6, 14]} />
          </mesh>
          <mesh position={[l * (h - 0.07), 0.42, -0.885]} material={madeira} castShadow>
            <boxGeometry args={[0.2, 0.55, 0.025]} />
          </mesh>
          <mesh position={[l * (h - 0.07), 0.62, -0.88]} rotation-x={Math.PI / 2} material={madeira}>
            <cylinderGeometry args={[0.115, 0.115, 0.03, 20]} />
          </mesh>
          <mesh position={[l * (h - 0.07), 0.62, -0.897]} rotation-x={Math.PI / 2} material={cordao}>
            <torusGeometry args={[0.095, 0.008, 6, 24]} />
          </mesh>
          <B p={[l * (h - 0.07) - 0.005, 0.18, -0.9]} s={[0.01, 0.34, 0.01]} m={cordao} />
        </group>
      ))}
      {/* costas: painel e quatro gomos verticais por lugar */}
      <B p={[-(h - 0.05), base - 0.01, -encosto + 0.02]} s={[W - 0.1, 1.05 - base, encosto - 0.04]} m={tecido} />
      {lug.flatMap((c) =>
        [-0.27, -0.09, 0.09, 0.27].map((x) => (
          <mesh key={c + x} position={[c + x, (assento + 1.005) / 2, -encosto]} material={tecido} castShadow>
            <capsuleGeometry args={[0.095, 0.975 - assento, 6, 14]} />
          </mesh>
        )),
      )}
      <mesh position={[0, 1.04, 0.09 - encosto]} rotation-z={Math.PI / 2} material={tecido} castShadow>
        <capsuleGeometry args={[0.1, W - 0.28, 6, 14]} />
      </mesh>
    </group>
  )
}

/** o quadro do Soneca bebé, encostado à parede em cima das costas do cadeirão */
function QuadroBebe(g: JSX.IntrinsicElements['group']) {
  const foto = useMemo(() => {
    const t = new THREE.TextureLoader().load(quadroBebe)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  const moldura = mat('#6c6e66', 0.55)
  const W = 0.46
  const H = 0.64
  const f = 0.05
  return (
    <group {...g}>
      <B p={[-W / 2, 0, -0.03]} s={[W, f, 0.03]} m={moldura} />
      <B p={[-W / 2, H - f, -0.03]} s={[W, f, 0.03]} m={moldura} />
      <B p={[-W / 2, 0, -0.03]} s={[f, H, 0.03]} m={moldura} />
      <B p={[W / 2 - f, 0, -0.03]} s={[f, H, 0.03]} m={moldura} />
      <B p={[-W / 2, 0, -0.01]} s={[W, H, 0.01]} m={mat('#1c1c22', 0.9)} />
      <mesh position={[0, H / 2, -0.016]} rotation-y={Math.PI}>
        <planeGeometry args={[W - 2 * f + 0.004, H - 2 * f + 0.004]} />
        <meshStandardMaterial map={foto} roughness={0.35} />
      </mesh>
    </group>
  )
}

export function Sala() {
  const tx = useTexturas()
  const tapete = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.tapete, roughness: 1 }), [tx])
  const madeira = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.madeira, roughness: 0.5 }), [tx])
  const branco = mat('#f3f1ec', 0.5)
  const moldura = mat('#f6f4ef', 0.8)
  return (
    <group>
      {/* sofá grande (da mesma família do cadeirão) na parede da marquise, virado para a TV */}
      <Cadeirao lugares={3} position={[SOFA_SALA.x, 0, SOFA_SALA.z]} rotation-y={-Math.PI / 2} />
      {/* mesinha de centro de mogno com naperons, o móvel de cubos com a TV e o canto das plantas (foto sala_tv) */}
      <MesinhaSala p={[4.0, 0, 7.3]} />
      <MovelTV />
      <PlantasCanto />
      <group position={[2.2, 0, 9.55]}>
        <B p={[-0.15, 0, -0.15]} s={[0.3, 0.6, 0.3]} m={madeira} />
        <Planta p={[0, 0.6, 0]} alt={0.55} larg={0.3} />
      </group>
      {/* cadeirão pequeno na diagonal, no canto ao lado do sofá, com o quadro do Soneca bebé encostado à parede */}
      <Cadeirao position={[2.33, 0, 5.33]} rotation-y={(-3 * Math.PI) / 4} />
      <group position={[2.365, 1.14, 5.365]} rotation-y={(-3 * Math.PI) / 4}>
        <QuadroBebe rotation-x={0.33} />
      </group>
      {/* moldura de gesso no teto */}
      {[
        [[1.96, 2.52, 4.96], [4.38, 0.08, 0.08]],
        [[1.96, 2.52, 9.71], [4.38, 0.08, 0.08]],
        [[1.96, 2.52, 4.96], [0.08, 0.08, 4.83]],
        [[6.26, 2.52, 4.96], [0.08, 0.08, 4.83]],
      ].map(([p, s], i) => (
        <B key={i} p={p as V3} s={s as V3} m={moldura} />
      ))}
    </group>
  )
}
