// Mobília (formas simples com materiais): quarto do Soneca e sala, a partir das fotos
import { useMemo } from 'react'
import * as THREE from 'three'

type V3 = [number, number, number]

const cacheMat = new Map<string, THREE.Material>()
function mat(cor: string, rough = 0.7, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  const k = cor + rough + JSON.stringify(extra)
  if (!cacheMat.has(k)) cacheMat.set(k, new THREE.MeshPhysicalMaterial({ color: cor, roughness: rough, ...extra }))
  return cacheMat.get(k)!
}

/** caixa pelo canto de baixo (x, y, z mínimos) e tamanho */
function B({ p, s, m, r = 0 }: { p: V3; s: V3; m: THREE.Material; r?: number }) {
  return (
    <mesh position={[p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]} rotation-y={r} material={m} castShadow receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  )
}

function textura(n: number, f: (c: CanvasRenderingContext2D, n: number) => void, rep = 1) {
  const el = document.createElement('canvas')
  el.width = el.height = n
  f(el.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rep, rep)
  return t
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function useTexturas() {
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
function Planta({ p, alt, larg = 0.35 }: { p: V3; alt: number; larg?: number }) {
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

function QuartoSoneca() {
  const tx = useTexturas()
  const colcha = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.animal, roughness: 0.95 }), [tx])
  const branco = mat('#f1efea', 0.6)
  const vidro = mat('#cfdde3', 0.05, { transparent: true, opacity: 0.25 })
  const caixilho = mat('#d9c9a8', 0.55)
  const vermelho = mat('#b51c22', 0.5)
  const preto = mat('#1b1b1d', 0.6)
  return (
    <group>
      {/* cama encostada à parede do lado do corredor, cabeceira para o pátio */}
      <B p={[7.38, 0, 1.86]} s={[1.4, 0.3, 2.0]} m={mat('#5b3b26', 0.7)} />
      <B p={[7.4, 0.3, 1.88]} s={[1.36, 0.2, 1.96]} m={mat('#ece7dc', 0.9)} />
      <B p={[7.36, 0.5, 2.3]} s={[1.44, 0.07, 1.6]} m={colcha} />
      {[7.55, 8.15].map((x) => (
        <mesh key={x} position={[x + 0.27, 0.58, 2.05]} material={mat('#e9e2d4', 0.95)} castShadow>
          <boxGeometry args={[0.55, 0.13, 0.32]} />
        </mesh>
      ))}
      <B p={[7.38, 0, 1.8]} s={[1.4, 0.95, 0.06]} m={mat('#5b3b26', 0.7)} />
      {/* vitrine ao fundo, no canto */}
      <group>
        <B p={[8.25, 0, 1.33]} s={[0.04, 1.95, 0.42]} m={caixilho} />
        <B p={[8.95, 0, 1.33]} s={[0.04, 1.95, 0.42]} m={caixilho} />
        <B p={[8.25, 1.91, 1.33]} s={[0.74, 0.06, 0.42]} m={caixilho} />
        <B p={[8.25, 0, 1.33]} s={[0.74, 0.1, 0.42]} m={caixilho} />
        <B p={[8.25, 0.1, 1.33]} s={[0.74, 1.81, 0.02]} m={mat('#efe9dc', 0.8)} />
        {[0.55, 1.0, 1.45].map((y) => (
          <B key={y} p={[8.29, y, 1.36]} s={[0.66, 0.02, 0.36]} m={vidro} />
        ))}
        <B p={[8.29, 0.1, 1.74]} s={[0.66, 1.8, 0.01]} m={vidro} />
        <B p={[8.6, 0.1, 1.735]} s={[0.03, 1.8, 0.02]} m={caixilho} />
      </group>
      {/* estante branca embutida na parede do fundo direito, com o skate e a guitarra */}
      <group>
        <B p={[10.04, 0, 1.9]} s={[0.35, 2.05, 0.03]} m={branco} />
        <B p={[10.04, 0, 3.47]} s={[0.35, 2.05, 0.03]} m={branco} />
        {[0, 0.45, 0.9, 1.35, 1.8, 2.03].map((y) => (
          <B key={y} p={[10.04, y, 1.9]} s={[0.35, 0.03, 1.6]} m={branco} />
        ))}
        {/* skate deitado na prateleira de cima */}
        <B p={[10.08, 1.83, 2.3]} s={[0.21, 0.025, 0.8]} m={preto} />
        {/* guitarra pequena (ukulele) deitada */}
        <mesh position={[10.2, 1.43, 2.55]} rotation-x={-Math.PI / 2} material={mat('#c08a4e', 0.45)} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.07, 20]} />
        </mesh>
        <mesh position={[10.2, 1.43, 2.75]} rotation-x={-Math.PI / 2} material={mat('#c08a4e', 0.45)} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 0.07, 20]} />
        </mesh>
        <B p={[10.18, 1.4, 2.82]} s={[0.05, 0.03, 0.35]} m={mat('#4a2c18', 0.5)} />
        <B p={[10.08, 0.48, 2.9]} s={[0.28, 0.32, 0.25]} m={preto} />
        <B p={[10.08, 0.93, 2.1]} s={[0.25, 0.18, 0.3]} m={mat('#7a6a5a', 0.8)} />
      </group>
      {/* cadeira gaming vermelha virada para a cama */}
      <group position={[9.7, 0, 3.95]} rotation-y={Math.PI / 2 + 0.3}>
        <mesh position={[0, 0.05, 0]} material={preto}>
          <cylinderGeometry args={[0.3, 0.3, 0.04, 5]} />
        </mesh>
        <mesh position={[0, 0.27, 0]} material={preto}>
          <cylinderGeometry args={[0.03, 0.03, 0.42, 8]} />
        </mesh>
        <B p={[-0.27, 0.45, -0.25]} s={[0.54, 0.11, 0.52]} m={vermelho} />
        <B p={[-0.26, 0.55, 0.22]} s={[0.52, 0.85, 0.11]} m={vermelho} />
        <B p={[-0.15, 1.05, 0.2]} s={[0.3, 0.16, 0.04]} m={preto} />
        <B p={[-0.32, 0.62, -0.2]} s={[0.06, 0.05, 0.4]} m={preto} />
        <B p={[0.26, 0.62, -0.2]} s={[0.06, 0.05, 0.4]} m={preto} />
      </group>
      {/* mochila no chão */}
      <B p={[9.0, 0, 4.3]} s={[0.32, 0.38, 0.2]} m={preto} r={0.4} />
    </group>
  )
}

function Sala() {
  const tx = useTexturas()
  const tapete = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.tapete, roughness: 1 }), [tx])
  const madeira = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.madeira, roughness: 0.5 }), [tx])
  const branco = mat('#f3f1ec', 0.5)
  const tecido = mat('#6f6a64', 0.95)
  const tecido2 = mat('#5c5650', 0.95)
  const moldura = mat('#f6f4ef', 0.8)
  return (
    <group>
      {/* sofá na parede da marquise, virado para a TV */}
      <group>
        <B p={[1.98, 0, 6.3]} s={[0.9, 0.42, 2.1]} m={tecido} />
        <B p={[1.98, 0.42, 6.3]} s={[0.22, 0.45, 2.1]} m={tecido2} />
        <B p={[1.98, 0.42, 6.3]} s={[0.9, 0.22, 0.18]} m={tecido2} />
        <B p={[1.98, 0.42, 8.22]} s={[0.9, 0.22, 0.18]} m={tecido2} />
        {[6.5, 7.15, 7.8].map((z) => (
          <B key={z} p={[2.2, 0.42, z]} s={[0.66, 0.1, 0.62]} m={tecido} />
        ))}
      </group>
      {/* tapete e mesinha de centro com prateleira por baixo */}
      <mesh rotation-x={-Math.PI / 2} position={[4.0, 0.006, 7.35]} material={tapete} receiveShadow>
        <planeGeometry args={[1.5, 2.1]} />
      </mesh>
      <group>
        <B p={[3.65, 0.4, 6.75]} s={[0.7, 0.05, 1.2]} m={madeira} />
        <B p={[3.7, 0.12, 6.8]} s={[0.6, 0.03, 1.1]} m={madeira} />
        {[
          [3.67, 6.77],
          [4.27, 6.77],
          [3.67, 7.87],
          [4.27, 7.87],
        ].map(([x, z]) => (
          <B key={`${x}${z}`} p={[x, 0, z]} s={[0.06, 0.4, 0.06]} m={madeira} />
        ))}
        {/* coisas em cima: pratos, garrafas, copos */}
        <mesh position={[3.9, 0.46, 7.0]} material={mat('#f4f0e8', 0.3)}>
          <cylinderGeometry args={[0.13, 0.11, 0.025, 20]} />
        </mesh>
        <mesh position={[4.1, 0.46, 7.55]} material={mat('#2e6fb7', 0.3)}>
          <cylinderGeometry args={[0.12, 0.1, 0.025, 20]} />
        </mesh>
        <mesh position={[4.15, 0.55, 7.2]} material={mat('#d9e4e6', 0.05, { transparent: true, opacity: 0.5 })}>
          <cylinderGeometry args={[0.04, 0.04, 0.24, 12]} />
        </mesh>
        <mesh position={[3.85, 0.5, 7.75]} material={mat('#e9f0f2', 0.05, { transparent: true, opacity: 0.45 })}>
          <cylinderGeometry args={[0.035, 0.03, 0.1, 12]} />
        </mesh>
      </group>
      {/* móvel branco com a TV, na parede do quarto da mãe; estante pequena ao lado */}
      <group>
        <B p={[5.92, 0, 6.6]} s={[0.42, 0.5, 1.7]} m={branco} />
        {[6.65, 7.22, 7.79].map((z) => (
          <B key={z} p={[5.9, 0.08, z]} s={[0.02, 0.34, 0.5]} m={mat('#d9d6cf', 0.6)} />
        ))}
        <B p={[6.2, 0.5, 7.15]} s={[0.12, 0.04, 0.6]} m={mat('#202022', 0.4)} />
        <B p={[6.23, 0.54, 7.4]} s={[0.04, 0.12, 0.08]} m={mat('#202022', 0.4)} />
        <B p={[6.22, 0.62, 6.88]} s={[0.05, 0.68, 1.15]} m={mat('#0d0d0f', 0.25)} />
        <B p={[6.215, 0.645, 6.905]} s={[0.006, 0.63, 1.1]} m={mat('#111318', 0.1, { clearcoat: 1 })} />
        <B p={[5.98, 0, 6.15]} s={[0.36, 1.45, 0.4]} m={branco} />
        {[0.35, 0.7, 1.05].map((y) => (
          <B key={y} p={[5.97, y, 6.17]} s={[0.02, 0.02, 0.36]} m={mat('#d9d6cf', 0.6)} />
        ))}
      </group>
      {/* plantas junto à parede do corredor */}
      <Planta p={[5.25, 0, 5.3]} alt={0.9} />
      <Planta p={[5.7, 0, 5.25]} alt={1.35} larg={0.42} />
      <Planta p={[6.1, 0, 5.4]} alt={0.7} larg={0.3} />
      <group position={[2.6, 0, 5.3]}>
        <B p={[-0.15, 0, -0.15]} s={[0.3, 0.6, 0.3]} m={madeira} />
        <Planta p={[0, 0.6, 0]} alt={0.55} larg={0.3} />
      </group>
      {/* poltrona do lado da rua, virada para a mesinha */}
      <group position={[5.35, 0, 9.1]} rotation-y={Math.PI - 0.7}>
        <B p={[-0.42, 0, -0.4]} s={[0.84, 0.42, 0.8]} m={tecido2} />
        <B p={[-0.42, 0.42, 0.22]} s={[0.84, 0.48, 0.18]} m={tecido} />
        <B p={[-0.42, 0.42, -0.4]} s={[0.14, 0.24, 0.8]} m={tecido} />
        <B p={[0.28, 0.42, -0.4]} s={[0.14, 0.24, 0.8]} m={tecido} />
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

export function Mobilia() {
  return (
    <>
      <QuartoSoneca />
      <Sala />
    </>
  )
}

/** caixas de colisão dos móveis grandes (x0, z0, x1, z1) */
export const COLISOES_MOVEIS: (readonly [number, number, number, number])[] = [
  [7.36, 1.8, 8.8, 3.86], // cama
  [8.25, 1.31, 9.0, 1.76], // vitrine
  [10.04, 1.9, 10.4, 3.5], // estante
  [1.98, 6.3, 2.88, 8.4], // sofá
  [3.65, 6.75, 4.35, 7.95], // mesinha
  [5.9, 6.1, 6.36, 8.3], // móvel da TV e estante
  [4.85, 8.6, 5.85, 9.6], // poltrona
]
