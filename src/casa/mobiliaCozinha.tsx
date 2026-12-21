// A cozinha: a bancada em L, os armários, o armário alto na diagonal, a coluna de especiarias e o tapete de trapos.
import { useMemo } from 'react'
import * as THREE from 'three'
import { B, mat, rnd, textura } from './pecas'

/** armário alto e estreito com a frente na diagonal e portas de vidro fosco (planta: p0 e p1 na parede,
 *  p3 encostado ao móvel vizinho com o fundo todo, p2 na ponta livre, mais estreita) */
function ArmarioDiagonal({ p0, p1, p2, p3 }: { p0: [number, number]; p1: [number, number]; p2: [number, number]; p3: [number, number] }) {
  const mel = mat('#b8783a', 0.5, { clearcoat: 0.3 })
  const fosco = mat('#d9dfe0', 0.4, { transparent: true, opacity: 0.85 })
  const inox = mat('#c3c6c9', 0.3, { metalness: 0.85 })
  const geo = useMemo(() => {
    const s = new THREE.Shape([p0, p1, p2, p3].map(([x, z]) => new THREE.Vector2(x, -z)))
    return new THREE.ExtrudeGeometry(s, { depth: 2.17, bevelEnabled: false })
  }, [p0, p1, p2, p3])
  // frente: do p2 ao p3, virada para fora da parede
  const [mx, mz] = [(p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2]
  const L = Math.hypot(p3[0] - p2[0], p3[1] - p2[1])
  let [nx, nz] = [-(p3[1] - p2[1]) / L, (p3[0] - p2[0]) / L]
  const [wx, wz] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
  if ((mx - wx) * nx + (mz - wz) * nz < 0) [nx, nz] = [-nx, -nz]
  const rot = Math.atan2(nx, nz)
  return (
    <group>
      <mesh geometry={geo} rotation-x={-Math.PI / 2} material={mel} castShadow receiveShadow />
      <group position={[mx + nx * 0.004, 0, mz + nz * 0.004]} rotation-y={rot}>
        {[
          [0.1, 1.04],
          [1.18, 0.96],
        ].map(([y, h]) => (
          <group key={y}>
            <mesh position={[0, y + h / 2, 0]} material={fosco}>
              <planeGeometry args={[L - 0.12, h - 0.14]} />
            </mesh>
            <mesh position={[L / 2 - 0.05, y + h / 2, 0.012]} material={inox}>
              <boxGeometry args={[0.018, 0.4, 0.02]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}


/** cozinha (foto): bancada em L com armários cor de mel e puxadores compridos, tampo de granito escuro,
 *  máquina de lavar debaixo da bancada, armários de cima com duas portas de vidro fosco */
/** coluna estreita de prateleiras abertas (18 cm) ao lado do armário do exaustor, com frascos de especiarias */
function Nichos({ x0 }: { x0: number }) {
  const mel = mat('#b8783a', 0.5, { clearcoat: 0.3 })
  const fundo = mat('#7d5428', 0.7)
  const [w, y0, h, z0, d] = [0.18, 1.45, 0.72, 0.81, 0.3]
  const prat = [0, 1, 2, 3, 4, 5].map((k) => y0 + (k * h) / 5)
  // o que está em cada nicho: [cor, raio, altura] ou nada
  const coisas = useMemo(() => {
    const cores = ['#c23b22', '#e0a21c', '#7a8b3a', '#f2efe6', '#5a3a22', '#d9d2c0']
    return prat.slice(0, 5).map((_, k) => (k === 2 && x0 > 0.5 ? [] : Array.from({ length: 1 + ((k + Math.round(x0 * 10)) % 3) }, (_, i) => [cores[(k * 2 + i + Math.round(x0 * 7)) % cores.length], rnd(0.022, 0.03), rnd(0.07, 0.11), i] as const)))
  }, [x0])
  return (
    <group>
      <B p={[x0, y0, z0]} s={[w, h, 0.02]} m={fundo} />
      <B p={[x0, y0, z0]} s={[0.018, h, d]} m={mel} />
      <B p={[x0 + w - 0.018, y0, z0]} s={[0.018, h, d]} m={mel} />
      {prat.map((y, k) => (
        <B key={k} p={[x0, k === 5 ? y - 0.018 : y, z0]} s={[w, 0.018, d]} m={mel} />
      ))}
      {coisas.map((l, k) =>
        l.map(([c, r, a, i]) => (
          <group key={`${k}${i}`} position={[x0 + w / 2 + (i - (l.length - 1) / 2) * 0.012, prat[k] + 0.018, z0 + 0.08 + i * 0.07]}>
            <mesh position-y={a / 2} material={mat(c, 0.3, { transparent: c !== '#f2efe6', opacity: 0.9 })}>
              <cylinderGeometry args={[r, r, a, 12]} />
            </mesh>
            <mesh position-y={a + 0.008} material={mat(i % 2 ? '#d33' : '#222', 0.5)}>
              <cylinderGeometry args={[r * 0.95, r * 0.95, 0.016, 12]} />
            </mesh>
          </group>
        )),
      )}
    </group>
  )
}

/** tapete de trapos às riscas miúdas (cinzento, branco, bege, azul e rosa), com franja nas pontas */
function TapeteTrapos() {
  const m = useMemo(() => {
    const t = textura(512, (c, n) => {
      c.clearRect(0, 0, n, n)
      const f = n * 0.06 // franja em cada ponta (ao longo de x)
      c.fillStyle = '#d8d2c6'
      c.fillRect(f, 0, n - 2 * f, n)
      const cores = ['#8d8f93', '#b9b6af', '#f1eee6', '#c9b89c', '#9fb2c4', '#d3a6a6', '#6f6a66', '#e3ddd0']
      for (let x = f; x < n - f; x += 3)
        for (let y = 0; y < n; ) {
          const l = rnd(4, 18)
          c.fillStyle = cores[Math.floor(Math.random() * cores.length)]
          c.fillRect(x, y, 3, l)
          y += l
        }
      c.fillStyle = 'rgba(0,0,0,0.12)'
      for (let x = f; x < n - f; x += 6) c.fillRect(x, 0, 1, n)
      c.strokeStyle = '#e9e4da'
      c.lineWidth = 2
      for (let y = 4; y < n; y += 8)
        for (const [x0, s] of [
          [f, -1],
          [n - f, 1],
        ]) {
          c.beginPath()
          c.moveTo(x0, y)
          c.lineTo(x0 + s * rnd(f * 0.6, f), y + rnd(-3, 3))
          c.stroke()
        }
    })
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1, alphaTest: 0.5, transparent: false })
  }, [])
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0.98, 0.007, 3.9]} material={m} receiveShadow>
      <planeGeometry args={[1.35, 0.55]} />
    </mesh>
  )
}

export function Cozinha() {
  const mel = mat('#b8783a', 0.5, { clearcoat: 0.3 })
  const granito = mat('#2a2d2c', 0.25, { clearcoat: 0.6 })
  const inox = mat('#c3c6c9', 0.3, { metalness: 0.85 })
  const branco = mat('#f3f3f0', 0.35)
  const rodaPe = mat('#3a2a1c', 0.8)
  const fosco = mat('#d9dfe0', 0.4, { transparent: true, opacity: 0.85 })
  const preto = mat('#151517', 0.5)
  // parede da sala, de nascente (canto do frigorífico) para poente (parede do azulejo); puxador do lado 'e' ou 'o'
  // em baixo: canto cego, uma porta, máquina de lavar, e duas portas grandes debaixo do lava-loiça
  // (a cozinha ficou 30 cm mais estreita para o corredor: as duas portas do lava-loiça passaram de 81 para 71 cm e a
  // porta ao lado da máquina de 50 para 40 cm)
  const portasBaixo: [number, number, 'e' | 'o'][] = [
    [2.14, 2.54, 'o'],
    [0.825, 1.54, 'o'],
    [0.11, 0.825, 'e'],
  ]
  // em cima: duas portas, duas de vidro fosco, duas portas (o armário pequeno do canto fica na parede do corredor)
  // seis portas iguais da parede do azulejo (x -0.29 no grupo) até ao armário pequeno perpendicular (x 2.74);
  // aos pares com os puxadores juntos, as duas do meio de vidro fosco
  const PORTA_CIMA = (2.74 + 0.29) / 6
  const portasCima = Array.from({ length: 6 }, (_, i) => {
    const a = -0.29 + i * PORTA_CIMA
    return [a, a + PORTA_CIMA, i % 2 ? 'o' : 'e', i === 2 || i === 3] as [number, number, 'e' | 'o', boolean]
  })
  return (
    <group>
      {/* gaveteiro de quatro gavetas no canto da parede do azulejo, ao lado do lava-loiça */}
      <B p={[0.11, 0.1, 4.25]} s={[0.4, 0.76, 0.59]} m={mel} />
      <B p={[0.11, 0, 4.3]} s={[0.4, 0.1, 0.54]} m={rodaPe} />
      <B p={[0.08, 0.86, 4.2]} s={[0.43, 0.04, 0.64]} m={granito} />
      <B p={[0.508, 0.1, 4.244]} s={[0.006, 0.76, 0.01]} m={rodaPe} />
      {[0.29, 0.48, 0.67].map((y) => (
        <B key={y} p={[0.11, y, 4.244]} s={[0.4, 0.006, 0.01]} m={rodaPe} />
      ))}
      {[0.86, 0.67, 0.48, 0.29].map((y) => (
        <B key={y} p={[0.18, y - 0.06, 4.225]} s={[0.26, 0.018, 0.02]} m={inox} />
      ))}
      {/* tapete de trapos à frente do gaveteiro e do lava-loiça */}
      <TapeteTrapos />
      {/* bancada ao longo da parede da sala (a seguir ao gaveteiro) */}
      <group position-x={0.4}>
      <B p={[2.14, 0.1, 4.25]} s={[1.0, 0.76, 0.59]} m={mel} />
      <B p={[0.11, 0.1, 4.25]} s={[1.43, 0.76, 0.59]} m={mel} />
      {portasBaixo.map(([a, b, l]) => (
        <group key={a}>
          <B p={[a + 0.003, 0.1, 4.244]} s={[0.006, 0.76, 0.01]} m={rodaPe} />
          <B p={[l === 'o' ? a + 0.05 : b - 0.068, 0.42, 4.225]} s={[0.018, 0.38, 0.02]} m={inox} />
        </group>
      ))}
      <B p={[0.11, 0, 4.3]} s={[3.03, 0.1, 0.54]} m={rodaPe} />
      {/* máquina de lavar roupa */}
      <B p={[1.54, 0.02, 4.26]} s={[0.6, 0.84, 0.58]} m={branco} />
      <mesh position={[1.84, 0.38, 4.255]} material={branco}>
        <torusGeometry args={[0.2, 0.035, 10, 32]} />
      </mesh>
      <mesh position={[1.84, 0.38, 4.258]} rotation-x={Math.PI / 2} material={mat('#24272b', 0.1, { clearcoat: 1 })}>
        <cylinderGeometry args={[0.17, 0.17, 0.01, 32]} />
      </mesh>
      <B p={[1.56, 0.74, 4.255]} s={[0.56, 0.08, 0.01]} m={mat('#e2e2de', 0.4)} />
      <B p={[0.08, 0.86, 4.2]} s={[3.06, 0.04, 0.64]} m={granito} />
      {/* lava-loiça, torneira e escorredor com pratos */}
      <B p={[0.5, 0.86, 4.32]} s={[0.75, 0.045, 0.44]} m={inox} />
      <B p={[0.56, 0.75, 4.37]} s={[0.63, 0.12, 0.34]} m={mat('#8e9295', 0.35, { metalness: 0.8 })} />
      <mesh position={[0.87, 1.03, 4.74]} material={inox}>
        <cylinderGeometry args={[0.015, 0.02, 0.3, 10]} />
      </mesh>
      <B p={[0.855, 1.16, 4.55]} s={[0.03, 0.025, 0.2]} m={inox} />
      <B p={[0.12, 0.9, 4.4]} s={[0.42, 0.02, 0.36]} m={inox} />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0.2 + i * 0.06, 1.02, 4.58]} rotation-z={Math.PI / 2} material={mat(i === 2 ? '#2e6fb7' : i === 4 ? '#b8262e' : '#ecebe6', 0.3)}>
          <cylinderGeometry args={[0.11, 0.11, 0.015, 24]} />
        </mesh>
      ))}
      {/* máquina de café */}
      <B p={[2.65, 0.9, 4.55]} s={[0.2, 0.32, 0.26]} m={mat('#16171a', 0.4)} />
      {/* armários de cima (parede da sala): duas portas, duas de vidro fosco ao meio, duas portas */}
      {/* armários de cima fundos (55 cm), quase até à frente do balcão */}
      {/* vão de ponta a ponta, até à parede do azulejo por cima do gaveteiro; o canto cego fica atrás do armário pequeno */}
      <B p={[-0.29, 1.45, 4.29]} s={[3.43, 0.72, 0.55]} m={mel} />
      {portasCima.map(([a, b, l, vidro]) => (
        <group key={a}>
          {vidro && <B p={[a + 0.06, 1.51, 4.285]} s={[b - a - 0.12, 0.6, 0.008]} m={fosco} />}
          <B p={[a + 0.003, 1.45, 4.285]} s={[0.006, 0.72, 0.008]} m={rodaPe} />
          <B p={[l === 'o' ? a + 0.05 : b - 0.066, 1.5, 4.27]} s={[0.016, 0.22, 0.02]} m={inox} />
        </group>
      ))}
      </group>
      <group position-x={0.1}>
      {/* parede do corredor, do pátio para a sala: porta, armário estreito de vidro na diagonal, frigorífico cinzento
          embutido (nicho e armário por cima), armário alto, e o balcão que continua 30 cm (com prateleiras abertas
          por baixo) antes de fazer a curva para a bancada da parede da sala */}
      <ArmarioDiagonal p0={[3.44, 2.74]} p1={[3.44, 2.34]} p2={[3.19, 2.34]} p3={[2.84, 2.74]} />
      <B p={[2.84, 1.76, 2.74]} s={[0.6, 0.41, 0.7]} m={mel} />
      <B p={[2.835, 1.78, 2.77]} s={[0.006, 0.2, 0.64]} m={mat('#2b2018', 0.9)} />
      <mesh position={[3.0, 1.86, 3.04]} material={inox}>
        <cylinderGeometry args={[0.07, 0.08, 0.16, 14]} />
      </mesh>
      <B p={[2.835, 1.99, 2.75]} s={[0.006, 0.006, 0.68]} m={rodaPe} />
      <B p={[2.86, 0.02, 2.75]} s={[0.58, 1.74, 0.68]} m={mat('#a9acae', 0.35, { metalness: 0.35 })} />
      <B p={[2.855, 1.05, 2.76]} s={[0.006, 0.006, 0.66]} m={mat('#6d7072', 0.5)} />
      <B p={[2.835, 0.55, 3.34]} s={[0.025, 0.4, 0.025]} m={inox} />
      <B p={[2.835, 1.15, 3.34]} s={[0.025, 0.4, 0.025]} m={inox} />
      <B p={[2.84, 0, 3.44]} s={[0.6, 2.17, 0.5]} m={mel} />
      <B p={[2.835, 1.45, 3.45]} s={[0.006, 0.008, 0.48]} m={rodaPe} />
      <B p={[2.82, 0.85, 3.49]} s={[0.02, 0.4, 0.018]} m={inox} />
      <B p={[2.82, 1.55, 3.49]} s={[0.02, 0.3, 0.018]} m={inox} />
      {/* os 30 cm de balcão com prateleiras abertas por baixo */}
      <B p={[2.86, 0, 3.94]} s={[0.58, 0.86, 0.02]} m={mel} />
      <B p={[3.42, 0, 3.96]} s={[0.02, 0.86, 0.29]} m={mel} />
      {[0, 0.3, 0.58].map((y) => (
        <B key={y} p={[2.86, y, 3.94]} s={[0.58, 0.025, 0.31]} m={mel} />
      ))}
      <B p={[2.8, 0.86, 3.92]} s={[0.64, 0.04, 0.33]} m={granito} />
      {[3.0, 3.18].map((x) => (
        <mesh key={x} position={[x, 0.36, 4.1]} material={mat('#f2f2ee', 0.4)}>
          <cylinderGeometry args={[0.045, 0.036, 0.07, 14]} />
        </mesh>
      ))}
      <mesh position={[3.1, 0.62, 4.08]} material={mat('#f2f2ee', 0.4)}>
        <cylinderGeometry args={[0.07, 0.06, 0.02, 18]} />
      </mesh>
      <mesh position={[3.15, 0.95, 4.08]} material={mat('#3a2a1e', 0.3, { transparent: true, opacity: 0.85 })}>
        <cylinderGeometry args={[0.05, 0.05, 0.14, 14]} />
      </mesh>
      {/* armário pequeno de cima, perpendicular, encostado ao armário alto ao lado do frigorífico */}
      <B p={[3.04, 1.45, 3.94]} s={[0.4, 0.72, 0.35]} m={mel} />
      <B p={[3.02, 1.5, 4.2]} s={[0.02, 0.22, 0.016]} m={inox} />
      </group>
      {/* canto do pátio: bancada com placa a gás embutida e exaustor fino debaixo do armário, prateleiras abertas,
          e a coluna com gavetas, forno, nicho do micro-ondas e armário por cima */}
      <B p={[0.12, 0.1, 0.82]} s={[0.85, 0.76, 0.58]} m={mel} />
      <B p={[0.12, 0, 0.86]} s={[0.85, 0.1, 0.54]} m={rodaPe} />
      <B p={[0.542, 0.1, 1.4]} s={[0.006, 0.76, 0.01]} m={rodaPe} />
      {[0.47, 0.6].map((x) => (
        <B key={x} p={[x, 0.45, 1.41]} s={[0.018, 0.34, 0.02]} m={inox} />
      ))}
      <B p={[0.08, 0.86, 0.81]} s={[0.91, 0.04, 0.64]} m={granito} />
      <B p={[0.26, 0.9, 0.9]} s={[0.56, 0.006, 0.46]} m={mat('#9c9fa2', 0.35, { metalness: 0.6 })} />
      {[
        [0.39, 1.0],
        [0.39, 1.25],
        [0.69, 1.0],
        [0.69, 1.25],
      ].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0.906, z]}>
          <mesh position={[0, 0.012, 0]} material={mat('#2a2b2e', 0.5)}>
            <cylinderGeometry args={[0.04, 0.045, 0.022, 16]} />
          </mesh>
          <B p={[-0.09, 0.02, -0.006]} s={[0.18, 0.012, 0.012]} m={preto} />
          <B p={[-0.006, 0.02, -0.09]} s={[0.012, 0.012, 0.18]} m={preto} />
        </group>
      ))}
      {/* armário por cima da placa, com o exaustor fino por baixo, e uma coluna de prateleiras abertas de cada lado */}
      <B p={[0.29, 1.5, 0.81]} s={[0.5, 0.67, 0.33]} m={mel} />
      <B p={[0.77, 1.55, 1.142]} s={[0.016, 0.22, 0.02]} m={inox} />
      <B p={[0.29, 1.42, 0.81]} s={[0.5, 0.08, 0.4]} m={mat('#c9ccce', 0.3, { metalness: 0.4 })} />
      <Nichos x0={0.11} />
      <Nichos x0={0.79} />
      <group position-x={0.17}>
      {/* coluna do forno: ilhargas, costas, gavetas e forno em baixo, nicho oco com o micro-ondas, armário em cima */}
      <B p={[0.8, 0, 0.81]} s={[0.02, 2.17, 0.6]} m={mel} />
      <B p={[1.38, 0, 0.81]} s={[0.02, 2.17, 0.6]} m={mel} />
      <B p={[0.82, 0, 0.81]} s={[0.56, 2.17, 0.02]} m={mel} />
      <B p={[0.82, 0, 0.83]} s={[0.56, 1.38, 0.57]} m={mel} />
      <B p={[0.82, 1.38, 0.83]} s={[0.56, 0.02, 0.58]} m={mel} />
      <B p={[0.82, 1.8, 0.83]} s={[0.56, 0.37, 0.57]} m={mel} />
      {/* armário estreito de vidro na diagonal, igual ao do lado do frigorífico */}
      <ArmarioDiagonal p0={[1.4, 0.81]} p1={[1.8, 0.81]} p2={[1.8, 1.06]} p3={[1.4, 1.41]} />
      {[0.1, 0.42].map((y) => (
        <group key={y}>
          <B p={[0.81, y, 1.405]} s={[0.58, 0.3, 0.012]} m={mel} />
          <B p={[0.95, y + 0.22, 1.415]} s={[0.3, 0.018, 0.02]} m={inox} />
        </group>
      ))}
      <B p={[0.81, 0.76, 1.405]} s={[0.58, 0.6, 0.014]} m={mat('#b4b7ba', 0.3, { metalness: 0.5 })} />
      <B p={[0.83, 0.79, 1.418]} s={[0.54, 0.44, 0.004]} m={mat('#0e0f11', 0.1, { clearcoat: 1 })} />
      <B p={[0.85, 1.25, 1.42]} s={[0.5, 0.02, 0.025]} m={inox} />
      <B p={[1.05, 1.28, 1.418]} s={[0.1, 0.05, 0.004]} m={mat('#1a0606', 0.2, { emissive: '#ff2a2a', emissiveIntensity: 0.6 })} />
      <B p={[0.82, 1.4, 0.83]} s={[0.56, 0.4, 0.005]} m={mat('#5a3c20', 0.9)} />
      <B p={[0.86, 1.41, 0.93]} s={[0.46, 0.27, 0.36]} m={mat('#f1f1ee', 0.4)} />
      <B p={[0.88, 1.44, 1.292]} s={[0.3, 0.2, 0.004]} m={mat('#16171a', 0.1, { clearcoat: 1 })} />
      <B p={[0.81, 1.8, 1.405]} s={[0.58, 0.36, 0.012]} m={mel} />
      <B p={[1.32, 1.84, 1.415]} s={[0.018, 0.2, 0.02]} m={inox} />
      </group>
    </group>
  )
}

