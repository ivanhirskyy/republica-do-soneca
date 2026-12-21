// A cama de casal do quarto da mãe, no canto da rua (cabeceira na parede da frente, ao lado da janela): estrado de
// madeira escura, cabeceira almofadada, colchão, edredão de flores com a dobra do lençol, duas almofadas e uma mesinha
// de cabeceira com o despertador. É onde o Personaije dorme da meia-noite às 7h30 (Personaije.tsx).
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, textura } from './pecas'

/** o estrado: x de 6.53 (parede da sala) a 7.97 (antes da janela), z dos pés (7.78) à cabeceira (9.79, a parede) */
const X0 = 6.53
const X1 = 7.97
const Z0 = 7.78
const Z1 = 9.79
/** o cimo do colchão */
const TOPO = 0.55

export const CAMA_MAE = {
  /** onde fica de pé, ao lado da cama (do lado da janela), virado para ela */
  lado: { x: 8.34, z: 8.62, yaw: -Math.PI / 2 },
  /** deitado de costas do lado da janela: os pés (a origem do modelo) aos pés da cama, a cabeça para a cabeceira (+z)
   *  e a cara para o teto */
  pos: new THREE.Vector3(7.56, TOPO + 0.07, 7.9),
  rot: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))),
}

/** colisões: a cama (só até ao colchão) e a mesinha de cabeceira (formato de COLISOES_MOVEIS) */
export const COLISOES_CAMA_MAE = [
  [X0, Z0, X1, Z1, -1, 0.62],
  [8.02, 9.36, 8.44, 9.79, -1, 0.56],
] as const

/** edredão: flores pequenas cor-de-rosa e folhas verdes sobre creme */
function flores() {
  return textura(256, (c, n) => {
    c.fillStyle = '#efe3cf'
    c.fillRect(0, 0, n, n)
    const flor = (x: number, y: number, r: number, cor: string) => {
      c.fillStyle = '#8ea582'
      c.beginPath()
      c.ellipse(x + r * 1.3, y + r * 0.4, r * 0.9, r * 0.35, 0.6, 0, 7)
      c.fill()
      c.fillStyle = cor
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2
        c.beginPath()
        c.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, 0, 7)
        c.fill()
      }
      c.fillStyle = '#f3d27a'
      c.beginPath()
      c.arc(x, y, r * 0.3, 0, 7)
      c.fill()
    }
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = (i + 0.5 + (j % 2) * 0.5) * (n / 4)
        const y = (j + 0.5) * (n / 4)
        flor(x % n, y, 9, j % 2 ? '#d98c9a' : '#c97386')
      }
  }, 3)
}

export function CamaMae() {
  const m = useMemo(
    () => ({
      madeira: mat('#4a3022', 0.55),
      cabeceira: mat('#7a6656', 0.95, { sheen: 0.6, sheenColor: new THREE.Color('#b8a48c') }),
      colchao: mat('#ece8df', 0.9),
      lencol: mat('#f4f1ea', 0.92),
      almofada: mat('#f1ece2', 0.95, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff') }),
      edredao: new THREE.MeshStandardMaterial({ map: flores(), roughness: 0.95 }),
      mesinha: mat('#5a3a28', 0.5),
      despertador: mat('#b3342b', 0.4),
      mostrador: mat('#f4efe2', 0.6),
    }),
    [],
  )
  const w = X1 - X0
  return (
    <group>
      {/* estrado e pés */}
      <B p={[X0, 0.1, Z0]} s={[w, 0.25, Z1 - 0.06 - Z0]} m={m.madeira} />
      {[X0 + 0.02, X1 - 0.07].map((x) => (
        <B key={x} p={[x, 0, Z0 + 0.02]} s={[0.05, 0.1, 0.05]} m={m.madeira} />
      ))}
      {/* cabeceira almofadada com o caixilho de madeira */}
      <B p={[X0, 0, Z1 - 0.07]} s={[w, 1.08, 0.07]} m={m.madeira} />
      <B p={[X0 + 0.06, 0.5, Z1 - 0.1]} s={[w - 0.12, 0.5, 0.04]} m={m.cabeceira} />
      {/* colchão, lençol dobrado por cima do edredão, edredão a cair pelos lados e pelos pés */}
      <B p={[X0 + 0.04, 0.35, Z0 + 0.04]} s={[w - 0.08, TOPO - 0.37, Z1 - 0.12 - Z0 - 0.04]} m={m.colchao} />
      <B p={[X0 + 0.01, 0.3, Z0 + 0.01]} s={[w - 0.02, TOPO + 0.035 - 0.3, 1.38]} m={m.edredao} />
      <B p={[X0 + 0.01, TOPO + 0.005, Z0 + 1.32]} s={[w - 0.02, 0.04, 0.2]} m={m.lencol} />
      {/* as duas almofadas (fofas: esferas achatadas) */}
      {[X0 + w * 0.27, X0 + w * 0.73].map((x) => (
        <mesh key={x} position={[x, TOPO + 0.05, Z1 - 0.34]} scale={[0.29, 0.06, 0.17]} material={m.almofada} castShadow receiveShadow>
          <sphereGeometry args={[1, 16, 10]} />
        </mesh>
      ))}
      {/* mesinha de cabeceira com o despertador (debaixo do peitoril da janela) */}
      <B p={[8.04, 0, 9.38]} s={[0.4, 0.5, 0.4]} m={m.mesinha} />
      <B p={[8.06, 0.39, 9.37]} s={[0.36, 0.005, 0.005]} m={mat('#c9a86a', 0.3, { metalness: 0.8 })} />
      <group position={[8.24, 0.56, 9.6]} rotation-y={0.3}>
        <mesh rotation-x={Math.PI / 2} material={m.despertador} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.04, 20]} />
        </mesh>
        <mesh position-z={-0.021} rotation-y={Math.PI} material={m.mostrador}>
          <circleGeometry args={[0.045, 20]} />
        </mesh>
      </group>
    </group>
  )
}
