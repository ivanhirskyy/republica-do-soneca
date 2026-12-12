// O carro do Soneca: smart fortwo branco de 2016 (geração 453), com as medidas a sério: 2,695 m de comprido,
// 1,663 m de largo, 1,555 m de alto, distância entre eixos 1,873 m, pneus 165/65 R15 à frente e 185/60 R15 atrás.
// Carroçaria branca com a célula de segurança preta (tejadilho, pilares, o recorte atrás da porta até à roda e a
// tampa de trás), faróis em gota com o pisca âmbar, grelha em favo, tampões prateados em espiral e, por dentro, o
// rádio com Bluetooth de botões (sem ecrã tátil). Eixo local: frente em x = 0, para trás +x, cima +y.
import { RoundedBox } from '@react-three/drei'
import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, textura, type V3 } from './pecas'

const L = 2.695
const W = 1.663
/** centros das rodas: x, raio, largura do pneu, meia via */
const RODAS: [number, number, number, number][] = [
  [0.44, 0.298, 0.165, 0.7345],
  [2.313, 0.302, 0.185, 0.715],
]

function extrusao(s: THREE.Shape, largura: number, bt: number, bs: number) {
  const g = new THREE.ExtrudeGeometry(s, { depth: largura - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -bs, bevelSegments: 6, curveSegments: 28 })
  g.translate(0, 0, -(largura - 2 * bt) / 2)
  return g
}

/** perfil da carroçaria até à linha das janelas, com as cavas das rodas */
function perfilCorpo() {
  const s = new THREE.Shape()
  s.moveTo(0.06, 0.26)
  s.lineTo(0.015, 0.32)
  s.lineTo(0.0, 0.45)
  s.quadraticCurveTo(0.0, 0.66, 0.08, 0.74)
  s.quadraticCurveTo(0.18, 0.84, 0.4, 0.89)
  s.quadraticCurveTo(0.6, 0.93, 0.76, 0.97)
  s.lineTo(2.4, 1.03)
  s.quadraticCurveTo(2.64, 1.03, 2.68, 0.85)
  s.lineTo(2.695, 0.5)
  s.quadraticCurveTo(2.7, 0.36, 2.668, 0.318)
  s.absarc(RODAS[1][0], 0.3, 0.355, 0.05, Math.PI, false)
  s.lineTo(1.93, 0.22)
  s.lineTo(0.81, 0.22)
  s.absarc(RODAS[0][0], 0.3, 0.355, 0, Math.PI, false)
  s.lineTo(0.06, 0.26)
  return s
}

/** perfil dos vidros (para-brisas, janelas e vidro de trás) */
function perfilVidros() {
  const s = new THREE.Shape()
  s.moveTo(0.78, 0.92)
  s.lineTo(0.74, 0.95)
  s.lineTo(1.3, 1.47)
  s.quadraticCurveTo(1.38, 1.545, 1.55, 1.55)
  s.lineTo(2.3, 1.545)
  s.quadraticCurveTo(2.5, 1.54, 2.56, 1.42)
  s.lineTo(2.66, 1.02)
  s.lineTo(2.62, 0.98)
  s.lineTo(0.78, 0.92)
  return s
}

/** tejadilho preto por cima dos vidros */
function perfilTejadilho() {
  const s = new THREE.Shape()
  s.moveTo(1.28, 1.45)
  s.quadraticCurveTo(1.37, 1.565, 1.55, 1.568)
  s.lineTo(2.3, 1.563)
  s.quadraticCurveTo(2.53, 1.558, 2.59, 1.41)
  s.lineTo(2.53, 1.41)
  s.quadraticCurveTo(2.47, 1.512, 2.3, 1.515)
  s.lineTo(1.55, 1.52)
  s.quadraticCurveTo(1.42, 1.515, 1.34, 1.44)
  s.lineTo(1.28, 1.45)
  return s
}

/** polígono plano (para os recortes pretos coladas às faces de lado) */
function plano(pts: [number, number][]) {
  const s = new THREE.Shape()
  s.moveTo(...pts[0])
  for (const p of pts.slice(1)) s.lineTo(...p)
  return new THREE.ShapeGeometry(s)
}

/** recorte preto atrás da porta: desce da janela até à roda de trás, deixando o canto branco do para-choques */
function recorteTras(): [number, number][] {
  const pts: [number, number][] = [
    [2.03, 0.975],
    [2.6, 0.975],
    [2.64, 0.8],
    [2.635, 0.58],
  ]
  for (let a = 35; a <= 150; a += 8) {
    const r = (a * Math.PI) / 180
    pts.push([RODAS[1][0] + 0.4 * Math.cos(r), 0.3 + 0.4 * Math.sin(r)])
  }
  pts.push([1.94, 0.36], [1.99, 0.56], [2.03, 0.76])
  return pts
}

/** tampão de 15" prateado com as lâminas em espiral */
function tampao() {
  return textura(256, (c, n) => {
    const m = n / 2
    const g = c.createRadialGradient(m, m, 10, m, m, m)
    g.addColorStop(0, '#e4e6e9')
    g.addColorStop(0.8, '#bfc3c8')
    g.addColorStop(1, '#8f949a')
    c.fillStyle = '#1a1b1d'
    c.fillRect(0, 0, n, n)
    c.fillStyle = g
    c.beginPath()
    c.arc(m, m, m - 2, 0, 7)
    c.fill()
    c.fillStyle = '#2a2c30'
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI * 2
      c.beginPath()
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        const r = m * (0.36 + 0.46 * t)
        const a = a0 + t * 0.55
        const x = m + Math.cos(a) * r
        const y = m + Math.sin(a) * r
        i ? c.lineTo(x, y) : c.moveTo(x, y)
      }
      for (let i = 12; i >= 0; i--) {
        const t = i / 12
        const r = m * (0.36 + 0.46 * t)
        const a = a0 + t * 0.55 + 0.13 + 0.12 * t
        c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r)
      }
      c.fill()
    }
    c.strokeStyle = 'rgba(80,84,90,0.8)'
    c.lineWidth = 3
    c.beginPath()
    c.arc(m, m, m * 0.3, 0, 7)
    c.stroke()
    c.beginPath()
    c.arc(m, m, m * 0.88, 0, 7)
    c.stroke()
  })
}

/** matrícula portuguesa de brincadeira */
function matricula() {
  const el = document.createElement('canvas')
  el.width = 520
  el.height = 112
  const c = el.getContext('2d')!
  c.fillStyle = '#f6f6f2'
  c.fillRect(0, 0, 520, 112)
  c.fillStyle = '#1d3f9a'
  c.fillRect(0, 0, 52, 112)
  c.fillStyle = '#f2c94c'
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    c.beginPath()
    c.arc(26 + Math.cos(a) * 15, 36 + Math.sin(a) * 15, 2.6, 0, 7)
    c.fill()
  }
  c.fillStyle = '#fff'
  c.font = 'bold 34px Arial'
  c.textAlign = 'center'
  c.fillText('P', 26, 96)
  c.fillStyle = '#111'
  c.font = 'bold 76px Arial'
  c.fillText('SO-NE-CA', 290, 84)
  c.strokeStyle = '#111'
  c.lineWidth = 4
  c.strokeRect(2, 2, 516, 108)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** rádio de série com Bluetooth: visor pequeno e botões, sem ecrã tátil */
function radio() {
  const el = document.createElement('canvas')
  el.width = 256
  el.height = 96
  const c = el.getContext('2d')!
  c.fillStyle = '#121315'
  c.fillRect(0, 0, 256, 96)
  c.fillStyle = '#0c1a22'
  c.fillRect(70, 14, 116, 34)
  c.fillStyle = '#e9f3ff'
  c.font = 'bold 15px monospace'
  c.fillText('BT  Soneca', 78, 31)
  c.font = '12px monospace'
  c.fillText('FM 97.4  12:07', 78, 44)
  c.fillStyle = '#3a3c40'
  for (let i = 0; i < 6; i++) c.fillRect(70 + i * 20, 58, 16, 10)
  c.fillStyle = '#9aa0a6'
  c.font = '9px sans-serif'
  for (let i = 0; i < 6; i++) c.fillText(String(i + 1), 75 + i * 20, 66)
  c.fillStyle = '#3a3c40'
  for (const x of [36, 220]) {
    c.beginPath()
    c.arc(x, 48, 22, 0, 7)
    c.fill()
  }
  c.fillStyle = '#5aa0ff'
  c.font = 'bold 11px sans-serif'
  c.fillText('ᛒ', 196, 86)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Roda({ x, r, w, z, lado }: { x: number; r: number; w: number; z: number; lado: 1 | -1 }) {
  const { pneu, aro } = useMemo(() => {
    const ri = 0.19
    const pts = [
      [ri, -w / 2 + 0.012],
      [ri + 0.02, -w / 2],
      [r - 0.035, -w / 2],
      [r - 0.008, -w / 2 + 0.02],
      [r, -w / 2 + 0.04],
      [r, w / 2 - 0.04],
      [r - 0.008, w / 2 - 0.02],
      [r - 0.035, w / 2],
      [ri + 0.02, w / 2],
      [ri, w / 2 - 0.012],
    ].map(([a, b]) => new THREE.Vector2(a, b))
    const g = new THREE.LatheGeometry(pts, 40)
    g.rotateX(Math.PI / 2)
    const aro = new THREE.MeshStandardMaterial({ map: tampao(), roughness: 0.35, metalness: 0.6 })
    return { pneu: g, aro }
  }, [r, w])
  return (
    <group position={[x, r, z]}>
      <mesh geometry={pneu} material={mat('#141414', 0.92, { side: THREE.DoubleSide })} castShadow />
      {/* tampão por fora, ligeiramente abaulado, e fundo escuro por dentro */}
      <mesh position-z={lado * (w / 2 - 0.01)} rotation-y={lado > 0 ? 0 : Math.PI} material={aro}>
        <circleGeometry args={[0.2, 40]} />
      </mesh>
      <mesh position-z={-lado * (w / 2 - 0.02)} material={mat('#1c1c1e', 0.8, { side: THREE.DoubleSide })}>
        <circleGeometry args={[0.2, 24]} />
      </mesh>
    </group>
  )
}

/** farol em gota com o pisca âmbar do lado de fora */
function Farol({ lado }: { lado: 1 | -1 }) {
  const vidro = mat('#dfe6ea', 0.05, { metalness: 0.6, clearcoat: 1 })
  return (
    <group position={[0.04, 0.71, lado * 0.6]} rotation={[0, lado * -0.6, lado * 0.15]}>
      <mesh scale={[0.045, 0.085, 0.17]} material={vidro}>
        <sphereGeometry args={[1, 24, 16]} />
      </mesh>
      <mesh position={[0.0, 0.0, lado * 0.01]} scale={[0.038, 0.058, 0.058]} material={mat('#9aa3aa', 0.15, { metalness: 0.9 })}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
      <mesh position={[0.012, -0.012, lado * 0.125]} scale={[0.03, 0.055, 0.05]} material={mat('#e58a1f', 0.2, { clearcoat: 1, emissive: '#3a1c00' })}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
    </group>
  )
}

function SmartFortwo() {
  const g = useMemo(() => {
    const placaTex = matricula()
    return {
      corpo: extrusao(perfilCorpo(), W, 0.07, 0.045),
      vidros: extrusao(perfilVidros(), 1.46, 0.08, 0.06),
      tejadilho: extrusao(perfilTejadilho(), 1.5, 0.05, 0.02),
      recorte: plano(recorteTras()),
      pilarB: plano([[1.98, 0.98], [2.06, 0.98], [2.08, 1.48], [2.0, 1.48]]),
      pilarC: plano([[2.36, 0.98], [2.6, 0.99], [2.56, 1.3], [2.47, 1.46], [2.37, 1.48]]),
      soleira: plano([[2.06, 0.98], [2.36, 0.98], [2.36, 1.12], [2.06, 1.1]]),
      placa: new THREE.MeshStandardMaterial({ map: placaTex, roughness: 0.5 }),
      radio: new THREE.MeshStandardMaterial({ map: radio(), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    }
  }, [])
  const branco = mat('#f1f0ea', 0.28, { clearcoat: 1, clearcoatRoughness: 0.08 })
  const preto = mat('#0d0e10', 0.25, { clearcoat: 1, clearcoatRoughness: 0.1 })
  const plastico = mat('#18191b', 0.75)
  const vidro = mat('#33404a', 0.03, { transparent: true, opacity: 0.5, clearcoat: 1, metalness: 0.35, depthWrite: false })
  const tecido = mat('#4d5056', 0.95)
  const zl = W / 2 + 0.002
  const zv = 1.46 / 2 + 0.002
  return (
    <group>
      <mesh geometry={g.corpo} material={branco} castShadow receiveShadow />
      <mesh geometry={g.vidros} material={vidro} />
      <mesh geometry={g.tejadilho} material={preto} castShadow />
      {[1, -1].map((k) => (
        <group key={k}>
          {/* célula preta: recorte atrás da porta, pilares e soleira, dos dois lados */}
          <mesh geometry={g.recorte} position-z={k * zl} rotation-y={k > 0 ? 0 : Math.PI} scale-x={k > 0 ? 1 : -1} material={preto} />
          {[g.pilarB, g.pilarC, g.soleira].map((p, i) => (
            <mesh key={i} geometry={p} position-z={k * zv} rotation-y={k > 0 ? 0 : Math.PI} scale-x={k > 0 ? 1 : -1} material={preto} />
          ))}
          <B p={[0.8, 0.2, k > 0 ? W / 2 - 0.05 : -W / 2 - 0.012]} s={[1.16, 0.13, 0.062]} m={preto} />
          {/* pilar A ao longo do para-brisas */}
          <mesh position={[1.03, 1.215, k * 0.69]} rotation-z={-Math.atan2(0.56, 0.52)} material={preto}>
            <boxGeometry args={[0.07, Math.hypot(0.56, 0.52), 0.06]} />
          </mesh>
          {/* espelho, puxador, junta da porta e pisca de lado */}
          <group position={[0.86, 1.05, k * (W / 2 + 0.02)]}>
            <B p={[-0.02, -0.02, k > 0 ? 0 : -0.04]} s={[0.06, 0.04, 0.04]} m={preto} />
            <mesh position={[0.02, 0.03, k * 0.1]} scale={[0.07, 0.065, 0.1]} material={preto}>
              <sphereGeometry args={[1, 16, 12]} />
            </mesh>
          </group>
          <B p={[1.72, 0.93, k > 0 ? W / 2 - 0.01 : -W / 2 - 0.01]} s={[0.13, 0.025, 0.02]} m={plastico} />
          <B p={[0.86, 0.36, k > 0 ? zl - 0.001 : -zl - 0.003]} s={[0.006, 0.6, 0.004]} m={plastico} />
          <B p={[0.86, 0.34, k > 0 ? zl - 0.001 : -zl - 0.003]} s={[1.08, 0.006, 0.004]} m={plastico} />
          <B p={[0.55, 0.77, k > 0 ? zl - 0.002 : -zl - 0.004]} s={[0.05, 0.016, 0.006]} m={mat('#e9e9e4', 0.3)} />
          {/* farolim de trás vermelho no canto, a dobrar para o lado */}
          <B p={[2.62, 0.78, k > 0 ? 0.6 : -0.79]} s={[0.075, 0.2, 0.19]} m={mat('#b3121b', 0.15, { clearcoat: 1, emissive: '#2a0003' })} />
          {/* entrada de ar no recorte de trás */}
          <mesh position={[2.44, 0.78, k * (zl + 0.004)]} scale={[0.07, 0.035, 0.01]} material={mat('#050506', 0.6)}>
            <sphereGeometry args={[1, 16, 8]} />
          </mesh>
          <Farol lado={k as 1 | -1} />
        </group>
      ))}
      {/* frente: grelha em favo entre os faróis, grelha de baixo, matrícula */}
      <B p={[-0.012, 0.5, -0.42]} s={[0.04, 0.15, 0.84]} m={mat('#0b0b0c', 0.5)} />
      <B p={[0.0, 0.335, -0.5]} s={[0.03, 0.1, 1.0]} m={plastico} />
      <mesh position={[-0.014, 0.395, 0]} rotation-y={-Math.PI / 2} material={g.placa}>
        <planeGeometry args={[0.52, 0.11]} />
      </mesh>
      {/* trás: tampa preta com o vidro, matrícula, para-choques de baixo preto */}
      <B p={[2.668, 0.55, -0.62]} s={[0.034, 0.3, 1.24]} m={preto} />
      <mesh position={[2.714, 0.66, 0]} rotation-y={Math.PI / 2} material={g.placa}>
        <planeGeometry args={[0.52, 0.11]} />
      </mesh>
      <B p={[2.64, 0.22, -0.7]} s={[0.05, 0.1, 1.4]} m={plastico} />
      {/* escovas do para-brisas */}
      {[-0.3, 0.32].map((z) => (
        <mesh key={z} position={[0.8, 0.985, z]} rotation-y={0.12} material={plastico}>
          <boxGeometry args={[0.014, 0.014, 0.5]} />
        </mesh>
      ))}
      {/* por dentro: fundo escuro, tablier com o rádio Bluetooth de botões, quadrante, volante e os dois bancos */}
      <B p={[0.82, 1.0, -0.68]} s={[1.8, 0.04, 1.36]} m={tecido} />
      <B p={[0.86, 1.0, -0.66]} s={[0.36, 0.14, 1.32]} m={mat('#2b2d31', 0.9)} />
      <mesh position={[1.222, 1.075, 0]} rotation-y={Math.PI / 2} material={g.radio}>
        <planeGeometry args={[0.26, 0.098]} />
      </mesh>
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[1.222, 1.08, z]} rotation-z={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 16]} />
        </mesh>
      ))}
      <mesh position={[1.17, 1.2, -0.33]} rotation-z={Math.PI / 2 + 0.4} material={plastico}>
        <cylinderGeometry args={[0.085, 0.09, 0.08, 20]} />
      </mesh>
      <mesh position={[1.21, 1.215, -0.33]} rotation={[0, Math.PI / 2, 0]} material={mat('#d9dde2', 0.4, { emissive: '#203040', emissiveIntensity: 0.3 })}>
        <circleGeometry args={[0.07, 24]} />
      </mesh>
      <group position={[1.36, 1.17, -0.33]} rotation-z={0.5}>
        <mesh rotation-y={Math.PI / 2} material={plastico}>
          <torusGeometry args={[0.18, 0.018, 10, 32]} />
        </mesh>
        <B p={[-0.02, -0.035, -0.06]} s={[0.04, 0.07, 0.12]} m={plastico} />
        <mesh rotation-x={Math.PI / 2} material={plastico}>
          <cylinderGeometry args={[0.012, 0.012, 0.34, 6]} />
        </mesh>
      </group>
      {[-0.33, 0.33].map((z) => (
        <group key={z} position={[1.9, 1.0, z]} rotation-z={-0.16}>
          <RoundedBox args={[0.12, 0.4, 0.48]} radius={0.05} smoothness={3} position={[0, 0.19, 0]} material={mat('#4a4d52', 0.95)} />
          <RoundedBox args={[0.13, 0.14, 0.4]} radius={0.06} smoothness={3} position={[0, 0.4, 0]} material={mat('#4a4d52', 0.95)} />
          <RoundedBox args={[0.125, 0.3, 0.24]} radius={0.03} smoothness={2} position={[-0.004, 0.19, 0]} material={mat('#7c8087', 0.95)} />
        </group>
      ))}
    </group>
  )
}

/** estacionado na rua em frente à casa, encostado ao passeio, virado para oeste */
export const CarroSoneca = memo(function CarroSoneca({ p, r = 0 }: { p: V3; r?: number }) {
  return (
    <group position={p} rotation-y={r}>
      <group position-x={-L / 2}>
        <SmartFortwo />
        {RODAS.flatMap(([x, rr, w, z]) =>
          [1, -1].map((k) => <Roda key={`${x}${k}`} x={x} r={rr} w={w} z={k * z} lado={k as 1 | -1} />),
        )}
      </group>
    </group>
  )
})

export const L_CARRO = L
export const W_CARRO = W
