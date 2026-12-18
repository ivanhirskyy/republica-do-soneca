// O centro de controlo do Personaije, no quarto da mãe, encostado à parede do pátio (do lado da garagem): secretária
// preta com três monitores, teclado, rato, torre, router, cadeira de escritório e cabos. O monitor do meio mostra a
// câmara da garagem em direto (CameraGaragem.tsx); o da esquerda a planta da casa com o Soneca marcado ("ALVO") e o
// da direita a câmara do quarto do Soneca, sem sinal (alguém lhe pôs fita-cola). Por cima, um cartaz da vigilância.
// É aqui que o Personaije descansa: sentado, a ver a garagem (Personaije.tsx, confronto.ts).
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CAM_POS, CCTV } from './CameraGaragem'
import { MOVEL } from './estatico'
import { VIDA } from './npc'
import { B, mat } from './pecas'
import { DIVISOES, divisaoEm } from './planta'

/** a secretária (encostada à face de dentro da parede do pátio, x 10.39) */
const MESA = { x0: 9.8, x1: 10.38, z0: 6.68, z1: 8.32, y: 0.74 }
export const CENTRO = {
  /** os pés dele sentado (o assento fica atrás) e para onde fica virado: para os monitores (+x) */
  pes: { x: 9.52, z: 7.5 },
  yaw: Math.PI / 2,
  assento: { altura: 0.6, recuo: 0.42 },
  /** o meio do monitor da garagem (para onde olha) */
  ecra: new THREE.Vector3(10.16, 1.06, 7.5),
}
/** caixas de colisão: a secretária com os monitores e a cadeira (formato de COLISOES_MOVEIS) */
export const COLISOES_CENTRO = [
  [MESA.x0, MESA.z0, 10.39, MESA.z1, -1, 1.45],
  [8.84, 7.26, 9.34, 7.74, -1, 1.12],
] as const
/** onde está o quarto (para saber se quem joga pode estar a ver os monitores) */
const ESFERA = new THREE.Sphere(new THREE.Vector3(10.15, 1.0, 7.5), 0.95)

/** um ecrã num canvas (o que se desenha nele muda poucas vezes por segundo) */
function ecraCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return { c, x, tex }
}

/** a planta da casa em verde, com a câmara e o Soneca marcados */
function ecraPlanta() {
  const e = ecraCanvas(320, 192)
  const { x } = e
  const X0 = -0.4
  const Z0 = -1.1
  const k = 18.5
  const px = (v: number) => 10 + (v - X0) * k
  const pz = (v: number) => 26 + (v - Z0) * k
  const desenhar = (t: number) => {
    x.fillStyle = '#04140a'
    x.fillRect(0, 0, 320, 192)
    x.fillStyle = '#7dff9a'
    x.font = 'bold 11px "Courier New", monospace'
    x.textAlign = 'left'
    x.fillText('RESIDÊNCIA OFICIAL · PLANTA', 8, 14)
    x.textAlign = 'right'
    x.fillText(`${Math.floor(t / 60) % 60 < 10 ? '0' : ''}${Math.floor(t / 60) % 60}:${String(Math.floor(t) % 60).padStart(2, '0')}`, 312, 14)
    x.strokeStyle = '#2fbf5a'
    x.lineWidth = 1
    for (const d of DIVISOES) {
      if (d.exterior) continue
      for (const [rx, ry, w, h] of d.rects) x.strokeRect(px(rx) + 0.5, pz(ry) + 0.5, w * k, h * k)
    }
    x.fillStyle = '#2fbf5a'
    x.font = '8px "Courier New", monospace'
    x.textAlign = 'center'
    for (const d of DIVISOES) {
      if (d.exterior || d.id === 'hall') continue
      const [rx, ry, w, h] = d.rects[0]
      x.fillText(d.nome.toUpperCase().replace('QUARTO DO ', 'Q. ').replace('QUARTO DA ', 'Q. ').replace('CASA DE BANHO', 'WC'), px(rx + w / 2), pz(ry + h / 2) + 3)
    }
    // a câmara: um triângulo a olhar para o sofá
    x.fillStyle = '#ffd23a'
    x.beginPath()
    x.moveTo(px(CAM_POS.x), pz(CAM_POS.z))
    x.lineTo(px(CAM_POS.x) + 14, pz(CAM_POS.z) - 22)
    x.lineTo(px(CAM_POS.x) + 26, pz(CAM_POS.z) - 10)
    x.closePath()
    x.globalAlpha = 0.35
    x.fill()
    x.globalAlpha = 1
    x.fillText('CAM 01', px(CAM_POS.x) + 18, pz(CAM_POS.z) + 6)
    // o alvo
    const sx = px(VIDA.soneca.x)
    const sz = pz(VIDA.soneca.z)
    if (Math.floor(t * 2) % 2 === 0) {
      x.fillStyle = '#ff3a3a'
      x.beginPath()
      x.arc(sx, sz, 3.5, 0, 7)
      x.fill()
    }
    x.strokeStyle = '#ff3a3a'
    x.beginPath()
    x.arc(sx, sz, 7 + ((t * 8) % 6), 0, 7)
    x.stroke()
    x.fillStyle = '#ff6a6a'
    x.font = 'bold 9px "Courier New", monospace'
    x.fillText('ALVO: SONECA', sx, sz - 11)
    e.tex.needsUpdate = true
  }
  desenhar(0)
  return { tex: e.tex, desenhar }
}

/** sem sinal: chuva de pontos com o letreiro */
function ecraSemSinal() {
  const W = 160
  const H = 90
  const e = ecraCanvas(W, H)
  const { x } = e
  const img = x.createImageData(W, H)
  const desenhar = () => {
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 150
      d[i] = d[i + 1] = d[i + 2] = v
      d[i + 3] = 255
    }
    x.putImageData(img, 0, 0)
    x.fillStyle = '#000c'
    x.fillRect(22, 30, W - 44, 30)
    x.fillStyle = '#fff'
    x.font = 'bold 13px "Courier New", monospace'
    x.textAlign = 'center'
    x.fillText('SEM SINAL', W / 2, 44)
    x.font = '8px "Courier New", monospace'
    x.fillText('CAM 02 · QUARTO SONECA', W / 2, 55)
    x.textAlign = 'left'
    x.fillText('CAM 02', 6, 10)
    e.tex.needsUpdate = true
  }
  desenhar()
  return { tex: e.tex, desenhar }
}

/** o cartaz por cima dos monitores: um olho grande e a palavra de ordem */
function cartaz() {
  const e = ecraCanvas(256, 360)
  const { x } = e
  x.fillStyle = '#c8202a'
  x.fillRect(0, 0, 256, 360)
  x.fillStyle = '#f3e6c8'
  x.fillRect(10, 10, 236, 340)
  x.fillStyle = '#c8202a'
  x.fillRect(18, 18, 220, 200)
  // o olho
  x.fillStyle = '#f3e6c8'
  x.beginPath()
  x.ellipse(128, 118, 92, 50, 0, 0, 7)
  x.fill()
  x.fillStyle = '#1b1b1b'
  x.beginPath()
  x.arc(128, 118, 34, 0, 7)
  x.fill()
  x.fillStyle = '#c8202a'
  x.beginPath()
  x.arc(128, 118, 13, 0, 7)
  x.fill()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    x.fillStyle = '#f3e6c8'
    x.fillRect(128 + Math.cos(a) * 100 - 3, 118 + Math.sin(a) * 74 - 3, 6, 6)
  }
  x.fillStyle = '#1b1b1b'
  x.textAlign = 'center'
  x.font = 'bold 30px Georgia, serif'
  x.fillText('VIGILÂNCIA', 128, 258)
  x.fillText('POPULAR', 128, 292)
  x.font = 'italic 15px Georgia, serif'
  x.fillText('A República vê tudo.', 128, 322)
  x.font = '11px Georgia, serif'
  x.fillText('Especialmente a garagem.', 128, 340)
  e.tex.needsUpdate = true
  return e.tex
}

/** um monitor em cima da mesa: pé, braço, caixa preta e o ecrã (a frente é +z local) */
function Monitor({ p, rot, larg, alt, ecra }: { p: [number, number, number]; rot: number; larg: number; alt: number; ecra: THREE.Material }) {
  const preto = mat('#151618', 0.4)
  const base = 0.12
  return (
    <group position={p} rotation-y={rot}>
      <B p={[-0.11, 0, -0.14]} s={[0.22, 0.015, 0.16]} m={preto} />
      <B p={[-0.025, 0.015, -0.09]} s={[0.05, base + 0.06, 0.02]} m={preto} />
      <mesh position={[0, base + alt / 2 + 0.012, -0.03]} material={preto} castShadow>
        <boxGeometry args={[larg + 0.024, alt + 0.03, 0.03]} />
      </mesh>
      <mesh position={[0, base + alt / 2 + 0.012, -0.05]} material={preto}>
        <boxGeometry args={[larg * 0.5, alt * 0.5, 0.025]} />
      </mesh>
      <mesh position={[0, base + alt / 2 + 0.016, -0.0145]} material={ecra} userData={MOVEL}>
        <planeGeometry args={[larg, alt]} />
      </mesh>
      {/* o LED de ligado, em baixo à direita */}
      <mesh position={[larg / 2 - 0.01, base + 0.006, -0.0145]}>
        <planeGeometry args={[0.006, 0.003]} />
        <meshBasicMaterial color="#5ad1ff" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** cadeira de escritório preta, virada para +z local: base de 5 pés com rodas, coluna, assento, costas e braços */
function Cadeira() {
  const tecido = mat('#1d1e22', 0.9)
  const plastico = mat('#26272b', 0.45)
  const metal = mat('#7d8085', 0.35, { metalness: 0.7 })
  return (
    <group>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 + 0.3
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0, 0.07, 0.15]} rotation-x={0.08} material={plastico}>
              <boxGeometry args={[0.04, 0.03, 0.3]} />
            </mesh>
            <mesh position={[0, 0.028, 0.29]} rotation-z={Math.PI / 2} material={plastico}>
              <cylinderGeometry args={[0.026, 0.026, 0.03, 10]} />
            </mesh>
          </group>
        )
      })}
      <mesh position-y={0.25} material={metal}>
        <cylinderGeometry args={[0.022, 0.026, 0.34, 10]} />
      </mesh>
      <B p={[-0.12, 0.41, -0.1]} s={[0.24, 0.03, 0.22]} m={plastico} />
      {/* assento almofadado */}
      <mesh position={[0, 0.465, 0.01]} material={tecido} castShadow>
        <boxGeometry args={[0.5, 0.07, 0.48]} />
      </mesh>
      {/* costas, um nada inclinadas para trás */}
      <group position={[0, 0.5, -0.22]} rotation-x={-0.12}>
        <B p={[-0.03, 0, -0.03]} s={[0.06, 0.18, 0.03]} m={plastico} />
        <mesh position={[0, 0.42, 0]} material={tecido} castShadow>
          <boxGeometry args={[0.46, 0.56, 0.07]} />
        </mesh>
        <mesh position={[0, 0.74, -0.005]} material={tecido}>
          <boxGeometry args={[0.3, 0.12, 0.06]} />
        </mesh>
      </group>
      {/* braços */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 0.265, 0, 0]}>
          <B p={[-0.015, 0.47, -0.06]} s={[0.03, 0.17, 0.04]} m={plastico} />
          <B p={[-0.03, 0.64, -0.14]} s={[0.06, 0.03, 0.26]} m={plastico} />
        </group>
      ))}
    </group>
  )
}

export function CentroControlo() {
  const planta = useMemo(() => ecraPlanta(), [])
  const semSinal = useMemo(() => ecraSemSinal(), [])
  const poster = useMemo(() => cartaz(), [])
  const mats = useMemo(
    () => ({
      garagem: new THREE.MeshBasicMaterial({ map: CCTV.textura, toneMapped: false }),
      planta: new THREE.MeshBasicMaterial({ map: planta.tex, toneMapped: false, color: '#c8c8c8' }),
      semSinal: new THREE.MeshBasicMaterial({ map: semSinal.tex, toneMapped: false, color: '#b0b0b0' }),
    }),
    [planta, semSinal],
  )
  const conta = useRef({ planta: 1, ruido: 1 })
  const vista = useMemo(() => ({ fr: new THREE.Frustum(), m: new THREE.Matrix4() }), [])

  useFrame((st, dt) => {
    // quem joga pode estar a ver os monitores? (no quarto ou à porta, com eles no campo de visão)
    const c = st.camera
    const onde = divisaoEm(c.position.x, c.position.z)?.id
    vista.fr.setFromProjectionMatrix(vista.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse))
    CCTV.ver = (onde === 'mae' || onde === 'hall') && vista.fr.intersectsSphere(ESFERA)
    if (!CCTV.ver) return
    const k = conta.current
    k.planta += dt
    k.ruido += dt
    if (k.planta > 0.5) {
      k.planta = 0
      planta.desenhar(st.clock.elapsedTime)
    }
    if (k.ruido > 0.12) {
      k.ruido = 0
      semSinal.desenhar()
    }
  })

  // os monitores olham para a cadeira
  const olhar = (x: number, z: number) => Math.atan2(CENTRO.pes.x - 0.35 - x, CENTRO.pes.z - z)
  const preto = mat('#18191b', 0.45)
  const metal = mat('#2c2d30', 0.35, { metalness: 0.6 })
  const cabo = mat('#0e0e0f', 0.6)
  const cabos = useMemo(() => {
    const atras = MESA.x1 - 0.02
    const fios: THREE.Vector3[][] = [
      // dos monitores para trás da mesa e pela parede abaixo até à torre
      [new THREE.Vector3(10.25, 0.9, 6.98), new THREE.Vector3(atras, 0.76, 7.05), new THREE.Vector3(atras + 0.01, 0.45, 7.4), new THREE.Vector3(10.2, 0.05, 7.9), new THREE.Vector3(10.15, 0.25, 8.12)],
      [new THREE.Vector3(10.26, 0.9, 7.5), new THREE.Vector3(atras, 0.75, 7.55), new THREE.Vector3(atras, 0.35, 7.7), new THREE.Vector3(10.22, 0.04, 7.95), new THREE.Vector3(10.15, 0.3, 8.14)],
      [new THREE.Vector3(10.25, 0.9, 8.02), new THREE.Vector3(atras, 0.76, 8.0), new THREE.Vector3(atras, 0.5, 8.1), new THREE.Vector3(10.2, 0.35, 8.16)],
      // o teclado e o rato
      [new THREE.Vector3(9.98, 0.755, 7.5), new THREE.Vector3(10.1, 0.752, 7.48), new THREE.Vector3(atras, 0.75, 7.3), new THREE.Vector3(atras, 0.3, 7.5), new THREE.Vector3(10.15, 0.2, 8.13)],
      [new THREE.Vector3(9.97, 0.752, 7.86), new THREE.Vector3(10.12, 0.752, 7.9), new THREE.Vector3(atras, 0.6, 8.05), new THREE.Vector3(10.15, 0.18, 8.15)],
      // o router, pendurado da mesa até à ficha
      [new THREE.Vector3(10.33, 0.77, 6.78), new THREE.Vector3(atras + 0.01, 0.6, 6.75), new THREE.Vector3(10.37, 0.32, 6.72)],
    ]
    return fios.map((f) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(f), 30, 0.0035, 5))
  }, [])

  return (
    <group>
      {/* secretária: tampo preto e pés de metal */}
      <B p={[MESA.x0, MESA.y - 0.03, MESA.z0]} s={[MESA.x1 - MESA.x0, 0.03, MESA.z1 - MESA.z0]} m={preto} />
      {[MESA.z0 + 0.03, MESA.z1 - 0.07].map((z) => (
        <group key={z}>
          <B p={[MESA.x0 + 0.04, 0, z]} s={[0.04, MESA.y - 0.03, 0.04]} m={metal} />
          <B p={[MESA.x1 - 0.08, 0, z]} s={[0.04, MESA.y - 0.03, 0.04]} m={metal} />
          <B p={[MESA.x0 + 0.04, 0, z]} s={[MESA.x1 - MESA.x0 - 0.08, 0.03, 0.04]} m={metal} />
        </group>
      ))}
      <B p={[MESA.x1 - 0.04, 0.35, MESA.z0 + 0.07]} s={[0.02, 0.3, MESA.z1 - MESA.z0 - 0.14]} m={metal} />
      {/* monitores: a planta, a garagem e sem sinal */}
      <Monitor p={[10.2, MESA.y, 6.98]} rot={olhar(10.2, 6.98)} larg={0.48} alt={0.28} ecra={mats.planta} />
      <Monitor p={[10.24, MESA.y, 7.5]} rot={olhar(10.24, 7.5)} larg={0.6} alt={0.34} ecra={mats.garagem} />
      <Monitor p={[10.2, MESA.y, 8.02]} rot={olhar(10.2, 8.02)} larg={0.48} alt={0.28} ecra={mats.semSinal} />
      {/* fita-cola no canto do monitor sem sinal ("alguém" tapou a câmara): um post-it */}
      <mesh position={[10.03, 1.15, 8.2]} rotation-y={olhar(10.2, 8.02) + 0.05} rotation-z={0.12}>
        <planeGeometry args={[0.06, 0.06]} />
        <meshStandardMaterial color="#f4e04d" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* teclado (com as teclas) e rato em cima do tapete */}
      <B p={[9.88, MESA.y, 7.26]} s={[0.15, 0.02, 0.46]} m={mat('#202124', 0.5)} />
      {Array.from({ length: 5 }, (_, fila) =>
        Array.from({ length: 15 }, (_, i) => (
          <mesh key={`${fila}-${i}`} position={[9.9 + fila * 0.026, MESA.y + 0.023, 7.29 + i * 0.0285]} material={mat('#34363a', 0.6)}>
            <boxGeometry args={[0.02, 0.008, 0.023]} />
          </mesh>
        )),
      )}
      <B p={[9.84, MESA.y, 7.76]} s={[0.24, 0.004, 0.26]} m={mat('#101010', 0.9)} />
      <mesh position={[9.95, MESA.y + 0.015, 7.86]} scale={[1, 0.5, 0.65]} material={mat('#1c1d20', 0.35)}>
        <sphereGeometry args={[0.05, 14, 10]} />
      </mesh>
      {/* lata de bebida energética e caneca */}
      <mesh position={[9.92, MESA.y + 0.062, 8.18]} material={mat('#1f8a3a', 0.25, { metalness: 0.6 })}>
        <cylinderGeometry args={[0.033, 0.033, 0.124, 16]} />
      </mesh>
      <mesh position={[9.92, MESA.y + 0.05, 6.86]} material={mat('#efe9dc', 0.3)}>
        <cylinderGeometry args={[0.04, 0.036, 0.1, 16]} />
      </mesh>
      <mesh position={[9.92, MESA.y + 0.055, 6.815]} rotation-y={Math.PI / 2} material={mat('#efe9dc', 0.3)}>
        <torusGeometry args={[0.024, 0.006, 8, 16]} />
      </mesh>
      {/* router com antenas e luzes, ao canto */}
      <B p={[10.26, MESA.y, 6.72]} s={[0.1, 0.03, 0.17]} m={mat('#f0f0ee', 0.4)} />
      {[-0.06, 0, 0.06].map((dz) => (
        <mesh key={dz} position={[10.34, MESA.y + 0.1, 6.805 + dz]} rotation-z={0.15} material={preto}>
          <cylinderGeometry args={[0.006, 0.007, 0.16, 8]} />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[10.259, MESA.y + 0.017, 6.76 + i * 0.03]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[0.006, 0.004]} />
          <meshBasicMaterial color="#4dff7a" toneMapped={false} />
        </mesh>
      ))}
      {/* a torre debaixo da mesa, com a risca azul */}
      <B p={[9.92, 0.01, 8.03]} s={[0.42, 0.44, 0.2]} m={mat('#141518', 0.4)} />
      <mesh position={[9.915, 0.24, 8.13]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[0.012, 0.4]} />
        <meshBasicMaterial color="#3a7dff" toneMapped={false} />
      </mesh>
      {cabos.map((g, i) => (
        <mesh key={i} geometry={g} material={cabo} />
      ))}
      {/* o cartaz na parede por cima dos monitores */}
      <mesh position={[10.384, 1.75, 7.5]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[0.42, 0.59]} />
        <meshStandardMaterial map={poster} roughness={0.85} />
      </mesh>
      {/* a cadeira, de frente para os monitores */}
      <group position={[CENTRO.pes.x - CENTRO.assento.recuo, 0, CENTRO.pes.z]} rotation-y={CENTRO.yaw}>
        <Cadeira />
      </group>
    </group>
  )
}
