// O quarto do Soneca: a secretária do setup, a cómoda com o candeeiro, a cama, a cadeira gaming e o resto do quarto
// (o nicho de prateleiras está no mobiliaNicho.tsx).
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, rnd, textura } from './pecas'
import { CamaSoneca } from './Cama'
import { CadeiraGaming } from './Cadeira'
import { Nicho } from './mobiliaNicho'

/** secretária do Soneca (foto do setup), encostada à parede do corredor, de z 3.0 a 3.88 */
function Secretaria() {
  const m = mat('#d6b583', 0.6)
  const escuro = mat('#2a2622', 0.8)
  const preto = mat('#151517', 0.5)
  const livros = ['#2b4a6b', '#c0392b', '#1e1e1e', '#d6d0c2', '#3d5a3a', '#7a2a2a']
  // ecrã com o ambiente de trabalho: fundo escuro, forma azul a brilhar e a barra de baixo com as horas
  const ecra = useMemo(() => {
    const t = textura(256, (c, n) => {
      const g = c.createLinearGradient(0, 0, n, n)
      g.addColorStop(0, '#0b1a3a')
      g.addColorStop(1, '#13306a')
      c.fillStyle = g
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#3fa0ff'
      c.beginPath()
      c.moveTo(n * 0.25, n * 0.62)
      c.quadraticCurveTo(n * 0.45, n * 0.2, n * 0.62, n * 0.3)
      c.quadraticCurveTo(n * 0.85, n * 0.42, n * 0.78, n * 0.7)
      c.closePath()
      c.fill()
      c.fillStyle = 'rgba(200,235,255,0.7)'
      c.beginPath()
      c.ellipse(n * 0.55, n * 0.4, n * 0.12, n * 0.05, -0.4, 0, 7)
      c.fill()
      c.fillStyle = '#0a0f1c'
      c.fillRect(0, n * 0.9, n, n * 0.1)
      c.fillStyle = '#e8eefc'
      c.font = `${n * 0.06}px sans-serif`
      c.fillText('21:34', n * 0.04, n * 0.97)
    })
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.2 })
  }, [])
  // teclas pretas com a luz RGB a passar por baixo, em arco-íris
  const teclas = useMemo(() => {
    const t = textura(256, (c, n) => {
      const g = c.createLinearGradient(0, 0, n, 0)
      ;['#ff3b5c', '#ffb02e', '#3dff7a', '#2ec8ff', '#7a4bff', '#ff4fd8'].forEach((cor, i) => g.addColorStop(i / 5, cor))
      c.fillStyle = g
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#111114'
      const [cols, rows] = [15, 5]
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < cols; k++) c.fillRect((k * n) / cols + 2, (r * n) / rows + 4, n / cols - 4, n / rows - 8)
    })
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.5 })
  }, [])
  // fio do rato: sai pela frente do rato e vai por trás do monitor até ao PC
  const fio = useMemo(
    () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(7.807, 0.762, 3.1), new THREE.Vector3(7.76, 0.754, 3.1), new THREE.Vector3(7.7, 0.754, 3.16), new THREE.Vector3(7.64, 0.754, 3.3), new THREE.Vector3(7.6, 0.754, 3.45), new THREE.Vector3(7.5, 0.754, 3.5)]), 24, 0.003, 5),
    [],
  )
  return (
    <group>
      {/* tampo, ilhargas, divisória do PC e gaveta */}
      <B p={[7.36, 0.72, 3.0]} s={[0.6, 0.03, 0.88]} m={m} />
      <B p={[7.37, 0, 3.0]} s={[0.58, 0.72, 0.02]} m={m} />
      <B p={[7.37, 0, 3.86]} s={[0.58, 0.72, 0.02]} m={m} />
      <B p={[7.37, 0, 3.46]} s={[0.58, 0.72, 0.02]} m={m} />
      <B p={[7.37, 0.06, 3.02]} s={[0.01, 0.66, 0.84]} m={escuro} />
      <B p={[7.94, 0.58, 3.48]} s={[0.015, 0.13, 0.38]} m={m} />
      <B p={[7.955, 0.63, 3.62]} s={[0.015, 0.025, 0.06]} m={escuro} />
      <B p={[7.45, 0.02, 3.55]} s={[0.44, 0.46, 0.2]} m={preto} />
      {/* estante: costas, ilhargas, cacifos, prateleira dos livros, portinhas e cubo aberto */}
      <B p={[7.36, 0.75, 3.0]} s={[0.01, 1.05, 0.88]} m={m} />
      <B p={[7.36, 0.75, 3.0]} s={[0.28, 1.05, 0.02]} m={m} />
      <B p={[7.36, 0.75, 3.86]} s={[0.28, 1.05, 0.02]} m={m} />
      <B p={[7.36, 0.97, 3.0]} s={[0.28, 0.02, 0.88]} m={m} />
      {[3.18, 3.36, 3.54].map((z) => (
        <B key={z} p={[7.37, 0.75, z]} s={[0.27, 0.22, 0.015]} m={m} />
      ))}
      <B p={[7.37, 0.99, 3.43]} s={[0.27, 0.37, 0.02]} m={m} />
      <B p={[7.36, 1.36, 3.0]} s={[0.28, 0.02, 0.88]} m={m} />
      {livros.map((c, i) => (
        <B key={c} p={[7.4, 0.99, (i < 3 ? 3.06 : 3.5) + (i % 3) * 0.035]} s={[0.19, 0.25 - (i % 2) * 0.03, 0.03]} m={mat(c, 0.7)} />
      ))}
      <B p={[7.37, 1.38, 3.3]} s={[0.27, 0.4, 0.015]} m={m} />
      <B p={[7.37, 1.38, 3.57]} s={[0.27, 0.4, 0.015]} m={m} />
      <B p={[7.625, 1.38, 3.02]} s={[0.015, 0.4, 0.28]} m={m} />
      <B p={[7.625, 1.38, 3.585]} s={[0.015, 0.4, 0.275]} m={m} />
      {[3.26, 3.62].map((z) => (
        <B key={z} p={[7.64, 1.55, z]} s={[0.01, 0.02, 0.02]} m={escuro} />
      ))}
      <B p={[7.36, 1.78, 3.0]} s={[0.28, 0.02, 0.88]} m={m} />
      {/* peluche amarelo no cubo do meio */}
      <group position={[7.52, 1.38, 3.44]}>
        <mesh position={[0, 0.09, 0]} scale={[0.8, 1, 1]} material={mat('#f2cf2e', 0.95)}>
          <sphereGeometry args={[0.09, 16, 12]} />
        </mesh>
        <mesh position={[0.01, 0.22, 0]} material={mat('#f2cf2e', 0.95)}>
          <sphereGeometry args={[0.07, 16, 12]} />
        </mesh>
        {[-0.05, 0.05].map((z) => (
          <mesh key={z} position={[0, 0.29, z]} material={mat('#e3bd1f', 0.95)}>
            <sphereGeometry args={[0.025, 10, 8]} />
          </mesh>
        ))}
      </group>
      {/* torre do PC no vão da esquerda (debaixo da gavetinha): botão e luz de ligado */}
      <B p={[7.895, 0.36, 3.6]} s={[0.004, 0.012, 0.012]} m={mat('#9fd8ff', 0.3, { emissive: '#4fb8ff', emissiveIntensity: 1.5 })} />
      <B p={[7.895, 0.06, 3.58]} s={[0.003, 0.25, 0.16]} m={mat('#2a2a2d', 0.6)} />
      {/* monitor à esquerda, por cima da torre, no seu pé; teclado RGB solto à frente; rato à direita com o fio a sair pela frente */}
      <mesh position={[7.655, 0.756, 3.6]} scale={[0.75, 1, 1]} material={preto} castShadow>
        <cylinderGeometry args={[0.09, 0.1, 0.012, 24]} />
      </mesh>
      <B p={[7.64, 0.762, 3.585]} s={[0.025, 0.12, 0.03]} m={preto} />
      <B p={[7.655, 0.84, 3.35]} s={[0.025, 0.3, 0.5]} m={preto} />
      <mesh position={[7.6815, 0.99, 3.6]} rotation-y={Math.PI / 2} material={ecra}>
        <planeGeometry args={[0.47, 0.27]} />
      </mesh>
      <B p={[7.79, 0.75, 3.37]} s={[0.14, 0.022, 0.45]} m={preto} />
      <mesh position={[7.86, 0.7725, 3.595]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} material={teclas}>
        <planeGeometry args={[0.43, 0.12]} />
      </mesh>
      <mesh position={[7.86, 0.765, 3.1]} scale={[1.6, 0.6, 1]} material={mat('#ff4fa3', 0.3, { emissive: '#ff4fa3', emissiveIntensity: 1.4 })}>
        <sphereGeometry args={[0.035, 16, 10]} />
      </mesh>
      <mesh geometry={fio} material={preto} />
    </group>
  )
}


/** cómoda estreita de carvalho claro com quatro gavetas, no canto entre a cama e a janela, com o candeeiro em cima */
function ComodaCandeeiro() {
  const carvalho = useMemo(() => {
    const t = textura(256, (c, n) => {
      c.fillStyle = '#c9a675'
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 90; k++) {
        c.strokeStyle = `rgba(${Math.random() < 0.5 ? '130,95,55' : '235,210,170'},${rnd(0.15, 0.4)})`
        c.lineWidth = rnd(0.5, 1.6)
        const y = rnd(0, n)
        c.beginPath()
        c.moveTo(0, y)
        c.bezierCurveTo(n / 3, y + rnd(-6, 6), (2 * n) / 3, y + rnd(-6, 6), n, y)
        c.stroke()
      }
    })
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })
  }, [])
  const base = useMemo(() => {
    // pé de loiça às riscas (gomos) estreito em cima
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      const r = 0.06 * Math.sin(Math.PI * (0.12 + 0.8 * t)) + 0.018 + 0.004 * Math.cos(t * 40)
      pts.push(new THREE.Vector2(r, t * 0.22))
    }
    return new THREE.LatheGeometry(pts, 24)
  }, [])
  const junta = mat('#8a6a45', 0.8)
  const [x0, z0, L, P, H] = [7.21, 0.82, 0.44, 0.42, 0.8]
  return (
    <group>
      <B p={[x0, 0, z0]} s={[P, H, L]} m={carvalho} />
      {[0.2, 0.4, 0.6].map((y) => (
        <B key={y} p={[x0 + P, y, z0]} s={[0.004, 0.006, L]} m={junta} />
      ))}
      <B p={[x0 + P, 0, z0]} s={[0.004, 0.04, L]} m={junta} />
      {/* candeeiro: pé de loiça cinzenta aos gomos e abajur cinzento; fio branco a descer pela parede */}
      <group position={[x0 + 0.2, H, z0 + 0.24]}>
        <mesh geometry={base} material={mat('#a9abad', 0.3, { clearcoat: 0.6 })} castShadow />
        <mesh position-y={0.23} material={mat('#c9c9c6', 0.3, { metalness: 0.6 })}>
          <cylinderGeometry args={[0.008, 0.008, 0.06, 8]} />
        </mesh>
        <mesh position-y={0.31} material={mat('#8f9294', 0.9, { side: THREE.DoubleSide })} castShadow>
          <cylinderGeometry args={[0.075, 0.12, 0.17, 24, 1, true]} />
        </mesh>
        <pointLight position-y={0.26} color="#ffd9a0" intensity={0.25} distance={1.5} decay={2} />
      </group>
      <mesh position={[x0 + 0.03, H / 2 + 0.05, z0 + 0.34]} material={mat('#f2f2f0', 0.5)}>
        <cylinderGeometry args={[0.003, 0.003, H + 0.1, 5]} />
      </mesh>
      {/* papéis em cima */}
      <B p={[x0 + 0.24, H, z0 + 0.05]} s={[0.15, 0.004, 0.2]} m={mat('#f4f2ec', 0.9)} r={0.2} />
    </group>
  )
}

export function QuartoSoneca() {
  const branco = mat('#f1efea', 0.6)
  const vidro = mat('#cfdde3', 0.05, { transparent: true, opacity: 0.25 })
  const caixilho = mat('#d9c9a8', 0.55)
  const preto = mat('#1b1b1d', 0.6)
  const cinza = mat('#666a71', 0.45, { metalness: 0.15 })
  const alu = mat('#f4f4f2', 0.4)
  return (
    <group>
      {/* cama de 1,35 atravessada: cabeceira na parede do corredor, entre a cómoda (ao pé da janela) e a secretária */}
      <CamaSoneca x0={7.22} z0={1.53} />
      <ComodaCandeeiro />
      {/* vitrine (o «armário» do esboço) encostada à parede da janela, ao lado dela */}
      <group>
        <B p={[9.3, 0, 0.81]} s={[0.04, 1.95, 0.42]} m={caixilho} />
        <B p={[10.0, 0, 0.81]} s={[0.04, 1.95, 0.42]} m={caixilho} />
        <B p={[9.3, 1.91, 0.81]} s={[0.74, 0.06, 0.42]} m={caixilho} />
        <B p={[9.3, 0, 0.81]} s={[0.74, 0.1, 0.42]} m={caixilho} />
        <B p={[9.3, 0.1, 0.81]} s={[0.74, 1.81, 0.02]} m={mat('#efe9dc', 0.8)} />
        {[0.55, 1.0, 1.45].map((y) => (
          <B key={y} p={[9.34, y, 0.84]} s={[0.66, 0.02, 0.36]} m={vidro} />
        ))}
        <B p={[9.34, 0.1, 1.22]} s={[0.66, 1.8, 0.01]} m={vidro} />
        <B p={[9.65, 0.1, 1.215]} s={[0.03, 1.8, 0.02]} m={caixilho} />
      </group>
      {/* prateleiras embutidas na parede do pátio: nicho rebocado do chão até 2 m, com quatro prateleiras */}
      <Nicho />
      {/* secretária com estante por cima (madeira clara), junto à porta: torre do PC à esquerda, teclado RGB */}
      <group position-x={-0.15}>
        <Secretaria />
      </group>
      {/* cadeira gaming vermelha e preta virada para a secretária */}
      <CadeiraGaming position={[8.2, 0, 3.42]} rotation-y={Math.PI / 2 - 0.2} />
      {/* mochila no chão, encostada à parede do quarto da mãe */}
      <B p={[8.85, 0, 4.55]} s={[0.32, 0.38, 0.2]} m={preto} r={0.2} />
      {/* roupeiro cinzento de duas portas a seguir ao nicho, até ao canto; escadote branco encostado e roupa pendurada */}
      <group>
        <B p={[9.53, 0, 3.54]} s={[0.56, 1.95, 1.3]} m={cinza} />
        <B p={[9.52, 1.9, 3.53]} s={[0.58, 0.06, 1.32]} m={preto} />
        <B p={[9.524, 0.04, 4.188]} s={[0.008, 1.84, 0.006]} m={mat('#2a2c30', 0.5)} />
        {[4.13, 4.25].map((z) => (
          <mesh key={z} position={[9.515, 1.0, z]} rotation-z={Math.PI / 2} material={mat('#9a9ea4', 0.3, { metalness: 0.7 })}>
            <cylinderGeometry args={[0.012, 0.012, 0.025, 10]} />
          </mesh>
        ))}
        {/* casaco cinzento e camisola azul pendurados na porta da direita */}
        <B p={[9.47, 0.95, 4.35]} s={[0.05, 0.75, 0.42]} m={mat('#55595d', 0.95)} r={0.04} />
        <B p={[9.46, 0.85, 4.42]} s={[0.04, 0.4, 0.26]} m={mat('#1f7fc4', 0.9)} />
        <B p={[9.475, 1.35, 4.62]} s={[0.04, 0.35, 0.09]} m={mat('#55595d', 0.95)} r={-0.2} />
      </group>
      <group position={[9.36, 0, 4.28]} rotation-z={-0.1}>
        {[-0.22, 0.22].map((z) => (
          <B key={z} p={[-0.02, 0, z - 0.015]} s={[0.04, 1.62, 0.03]} m={alu} />
        ))}
        {[0.3, 0.62, 0.94, 1.26].map((y) => (
          <B key={y} p={[-0.07, y, -0.21]} s={[0.12, 0.025, 0.42]} m={mat('#f3f3f1', 0.5)} />
        ))}
        <B p={[-0.05, 1.56, -0.24]} s={[0.12, 0.08, 0.48]} m={mat('#c9ccd0', 0.5)} />
        <B p={[-0.03, 1.2, -0.08]} s={[0.03, 0.42, 0.22]} m={mat('#efefeb', 0.95)} />
      </group>
      {/* TV no canto por cima da vitrine, presa à parede num suporte curto, na diagonal virada para a cama e inclinada para baixo */}
      <B p={[10.06, 2.13, 1.07]} s={[0.03, 0.22, 0.16]} m={preto} />
      <mesh position={[9.92, 2.25, 1.175]} rotation-y={0.18} material={preto}>
        <boxGeometry args={[0.29, 0.04, 0.05]} />
      </mesh>
      <group position={[9.75, 2.25, 1.22]} rotation-y={-0.9}>
        <group rotation-x={0.2}>
          <B p={[-0.1, -0.1, -0.06]} s={[0.2, 0.2, 0.04]} m={preto} />
          <B p={[-0.41, -0.24, -0.0225]} s={[0.82, 0.48, 0.045]} m={mat('#141416', 0.3, { clearcoat: 0.6 })} />
          <B p={[-0.39, -0.22, 0.0225]} s={[0.78, 0.44, 0.004]} m={mat('#060708', 0.08, { clearcoat: 1 })} />
          <B p={[-0.04, -0.235, 0.0235]} s={[0.08, 0.012, 0.003]} m={mat('#c9ccd0', 0.4)} />
        </group>
      </group>
    </group>
  )
}

