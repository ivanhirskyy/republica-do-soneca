// A mesa oval da cozinha com o pano de tricô amarelo e os três bancos.
import { useMemo } from 'react'
import * as THREE from 'three'
import { mat, rnd, textura } from './pecas'

/** malha de tricô: pontos em V, fundo mostarda com quadrados brancos de centro rosa ou azul; com bump=true sai o relevo */
function tricoTextura(bump: boolean) {
  return textura(512, (c, n) => {
    const cel = n / 32
    const q = 16
    for (let j = 0; j < 32; j++)
      for (let i = 0; i < 32; i++) {
        const [bi, bj, li, lj] = [Math.floor(i / q), Math.floor(j / q), i % q, j % q]
        const quadrado = (bi + bj) % 2 === 0 && li >= 3 && li <= 12 && lj >= 3 && lj <= 12
        const centro = quadrado && li >= 7 && li <= 8 && lj >= 7 && lj <= 8
        const [fio, fundo] = centro
          ? bi ? ['#e27aa0', '#9c4566'] : ['#4f9bd3', '#2c6290']
          : quadrado
            ? ['#f2ecdc', '#b3a88f']
            : [`hsl(${rnd(39, 42)}, ${rnd(72, 78)}%, ${rnd(44, 48)}%)`, '#6e4a08']
        const x = i * cel
        const y = j * cel
        c.fillStyle = bump ? '#000' : fundo
        c.fillRect(x, y, cel, cel)
        for (const [dx, r] of [
          [0.3, -0.42],
          [0.7, 0.42],
        ]) {
          c.save()
          c.translate(x + cel * dx, y + cel * 0.52)
          c.rotate(r)
          c.beginPath()
          c.ellipse(0, 0, cel * 0.2, cel * 0.47, 0, 0, Math.PI * 2)
          c.fillStyle = bump ? '#aaa' : fio
          c.fill()
          c.beginPath()
          c.ellipse(-cel * 0.03, -cel * 0.05, cel * 0.09, cel * 0.32, 0, 0, Math.PI * 2)
          c.fillStyle = bump ? '#fff' : 'rgba(255,255,255,0.13)'
          c.fill()
          c.restore()
        }
      }
  })
}

/** mesa da cozinha oval, ao comprido junto à parede vazia, com o pano de tricô amarelo e três bancos por baixo */
export function MesaCozinha() {
  const [cx, cz, a, b] = [0.665, 2.8, 0.52, 0.78]
  const T = 0.3 // um padrão (dois quadrados brancos) a cada 30 cm
  const { pano, aba, borda } = useMemo(() => {
    const [cor, relevo] = [tricoTextura(false), tricoTextura(true)]
    const material = (rx: number, ry: number) => {
      const [m, r] = [cor.clone(), relevo.clone()]
      for (const t of [m, r]) {
        t.repeat.set(rx, ry)
        t.needsUpdate = true
      }
      r.colorSpace = THREE.NoColorSpace
      return new THREE.MeshStandardMaterial({ map: m, bumpMap: r, bumpScale: 2, roughness: 1, side: THREE.DoubleSide })
    }
    // perfil do pano desde perto do meio, a dobrar redondo na borda e a cair 27 cm; reamostrado por comprimento para a malha não esticar
    const raw: [number, number][] = [[0.97, 0.766]]
    for (let k = 0; k <= 8; k++) {
      const t = (Math.PI / 2) * (1 - k / 8)
      raw.push([1 + Math.cos(t) * 0.03, 0.745 + Math.sin(t) * 0.021])
    }
    raw.push([1.06, 0.49])
    const R = (a + b) / 2
    const comp = [0]
    for (let k = 1; k < raw.length; k++) comp.push(comp[k - 1] + Math.hypot((raw[k][0] - raw[k - 1][0]) * R, raw[k][1] - raw[k - 1][1]))
    const total = comp[comp.length - 1]
    const pts: THREE.Vector2[] = []
    for (let s = 0; s <= 40; s++) {
      const d = (total * s) / 40
      let k = 1
      while (k < comp.length - 1 && comp[k] < d) k++
      const f = (d - comp[k - 1]) / (comp[k] - comp[k - 1] || 1)
      pts.push(new THREE.Vector2(raw[k - 1][0] + (raw[k][0] - raw[k - 1][0]) * f, raw[k - 1][1] + (raw[k][1] - raw[k - 1][1]) * f))
    }
    const volta = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
    return {
      pano: material((2 * a) / T, (2 * b) / T),
      aba: material(Math.round(volta / T), total / T),
      borda: new THREE.LatheGeometry(pts, 72),
    }
  }, [a, b])
  const madeira = mat('#3b2416', 0.5)
  const bancos = [-0.9, 0, 0.9].map((t) => [cx + Math.cos(t) * (a - 0.05), cz + Math.sin(t) * (b - 0.02)])
  return (
    <group>
      {/* tampo e pano de tricô (dobra redonda na borda e aba a cair à volta) */}
      <mesh position={[cx, 0.74, cz]} scale={[a, 1, b]} material={madeira} castShadow>
        <cylinderGeometry args={[1, 1, 0.03, 40, 1, false]} />
      </mesh>
      <group position={[cx, 0, cz]} scale={[a, 1, b]}>
        <mesh position-y={0.769} rotation-x={-Math.PI / 2} material={pano} receiveShadow>
          <circleGeometry args={[0.99, 72]} />
        </mesh>
        <mesh geometry={borda} material={aba} castShadow receiveShadow />
      </group>
      {/* pernas finas de madeira escura com ponteira */}
      {[-0.45, 0.45].flatMap((dz) => [-0.28, 0.28].map((dx) => [dx, dz])).map(([dx, dz]) => (
        <group key={`${dx}${dz}`} position={[cx + dx, 0, cz + dz]}>
          <mesh position={[0, 0.3, 0]} rotation-x={dz * 0.12} material={madeira}>
            <cylinderGeometry args={[0.022, 0.014, 0.6, 10]} />
          </mesh>
          <mesh position={[0, 0.015, dz * -0.07]} material={mat('#c9a24a', 0.3, { metalness: 0.8 })}>
            <cylinderGeometry args={[0.015, 0.015, 0.03, 10]} />
          </mesh>
        </group>
      ))}
      {/* três bancos redondos encostados por baixo do pano */}
      {bancos.map(([x, z]) => (
        <group key={z} position={[x, 0, z]}>
          <mesh position={[0, 0.445, 0]} material={mat('#6b4426', 0.6)} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 0.035, 20]} />
          </mesh>
          {/* pernas direitas, a direito até ao chão */}
          {[0, 2.1, 4.2].map((t) => (
            <mesh key={t} position={[Math.cos(t) * 0.11, 0.214, Math.sin(t) * 0.11]} material={madeira}>
              <cylinderGeometry args={[0.015, 0.015, 0.428, 8]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

