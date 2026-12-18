// Mobília (formas simples com materiais): quarto do Soneca e sala, a partir das fotos
import { useMemo } from 'react'
import * as THREE from 'three'
import quadroBebe from './img/quadro_bebe.jpg'
import { ABERTURAS, DIVISOES, PE_DIREITO, divisaoEm, type Divisao } from './planta'
import { B, mat, rnd, textura, type V3 } from './pecas'
import { MesinhaSala, MovelTV, PlantasCanto } from './Sala'
import { SOFA_SALA } from './sofaSala'
import { CamaSoneca } from './Cama'
import { CadeiraGaming } from './Cadeira'
import { GUARNICAO, temGuarnicao } from './PortasInteriores'
import { COLISOES_CENTRO } from './CentroControlo'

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

/** troços de parede de cada divisão (sem portas nem paredes entre retângulos da mesma divisão) */
function trocos(d: Divisao) {
  const out: { o: 'h' | 'v'; em: number; a: number; b: number; dentro: number; meia: number }[] = []
  const P = 0.05
  for (const [rx, ry, w, h] of d.rects) {
    const lados: ['h' | 'v', number, number, number, number][] = [
      ['h', ry, rx, rx + w, 1],
      ['h', ry + h, rx, rx + w, -1],
      ['v', rx, ry, ry + h, 1],
      ['v', rx + w, ry, ry + h, -1],
    ]
    for (const [o, em, a0, b0, dentro] of lados) {
      let ini: number | null = null
      let ext = false
      const fecha = (s: number) => {
        if (ini !== null && s - ini > 0.04) out.push({ o, em, a: ini, b: s, dentro, meia: ext ? 0.11 : 0.06 })
        ini = null
      }
      for (let s = a0; s <= b0 + 1e-6; s += P) {
        const m = Math.min(s + P / 2, b0)
        const px = o === 'h' ? m : em - dentro * 0.02
        const py = o === 'h' ? em - dentro * 0.02 : m
        const outra = divisaoEm(px, py)
        const porta = ABERTURAS.some((ab) => ab.tipo !== 'janela' && ab.o === o && Math.abs(ab.em - em) < 0.01 && m > ab.de && m < ab.de + ab.larg)
        const parede = outra?.id !== d.id && !porta && s < b0 - 1e-6
        const e = !outra || !!outra.exterior
        if (parede && (ini === null || e !== ext)) {
          fecha(s)
          ini = s
          ext = e
        } else if (!parede) fecha(s)
      }
      fecha(b0)
    }
  }
  return out
}

/** rodapés de madeira nas divisões com chão de madeira ou mosaico, azulejo até ao teto na cozinha e na casa de banho */
function Rodapes() {
  const rodape = mat('#6b4421', 0.55)
  const azul = useMemo(
    () =>
      textura(256, (c, n) => {
        c.fillStyle = '#c9cac6'
        c.fillRect(0, 0, n, n)
        const t = n / 4
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            c.fillStyle = `hsl(45, 12%, ${rnd(91, 95)}%)`
            c.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3)
          }
      }),
    [],
  )
  const pecas = useMemo(() => {
    const l: { pos: V3; s: V3; azulejo: boolean; comp: number }[] = []
    for (const d of DIVISOES) {
      if (d.exterior || d.id === 'garagem' || d.id === 'arrumos') continue
      const azulejo = d.id === 'cozinha' || d.id === 'wc'
      const esp = azulejo ? 0.008 : 0.015
      const alt = azulejo ? PE_DIREITO : 0.08
      for (const t of trocos(d)) {
        // nos cantos o rodapé estica meia parede para fechar a esquina; junto a uma porta acaba no vão, ou encostado à
        // guarnição se a porta a tiver (antes esticava para dentro do vão e via-se a ponta a sair da guarnição)
        let [a, b] = [t.a, t.b]
        const ponta = azulejo ? 0 : 0.06
        let [ea, eb] = [ponta, ponta]
        for (const ab of ABERTURAS) {
          if (ab.tipo === 'janela' || ab.o !== t.o || Math.abs(ab.em - t.em) > 0.01) continue
          const [d0, d1] = [ab.de, ab.de + ab.larg]
          const g = temGuarnicao(ab) ? GUARNICAO : 0
          if (a < d0 && b > d0 - 0.12 && b < d1) {
            b = d0 - g
            eb = 0
          }
          if (b > d1 && a < d1 + 0.12 && a > d0) {
            a = d1 + g
            ea = 0
          }
        }
        const c = (a + b) / 2 + (eb - ea) / 2
        const comp = b - a + ea + eb
        const off = t.em + t.dentro * (t.meia + esp / 2)
        l.push(
          t.o === 'h'
            ? { pos: [c, alt / 2, off], s: [comp, alt, esp], azulejo, comp }
            : { pos: [off, alt / 2, c], s: [esp, alt, comp], azulejo, comp },
        )
      }
    }
    return l
  }, [])
  return (
    <group>
      {pecas.map((p, i) =>
        p.azulejo ? (
          <mesh key={i} position={p.pos} receiveShadow>
            <boxGeometry args={p.s} />
            <meshPhysicalMaterial
              map={(() => {
                const t = azul.clone()
                t.needsUpdate = true
                t.repeat.set(p.comp / 0.8, PE_DIREITO / 0.8)
                return t
              })()}
              roughness={0.25}
              clearcoat={0.5}
            />
          </mesh>
        ) : (
          <mesh key={i} position={p.pos} material={rodape} receiveShadow>
            <boxGeometry args={p.s} />
          </mesh>
        ),
      )}
    </group>
  )
}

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
function MesaCozinha() {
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

function Cozinha() {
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

/** sofá ao longo de z (0..comp), fundo em x (0..0,9), costas do lado x = 0 */
function Sofa({ comp, m, m2, ...g }: { comp: number; m: THREE.Material; m2: THREE.Material } & JSX.IntrinsicElements['group']) {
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

/** nicho com prateleiras embutido na parede do pátio do quarto (a parede fica mais grossa à volta) */
function Nicho() {
  const reboco = useMemo(() => {
    const t = textura(256, (c, n) => {
      c.fillStyle = '#efdec0'
      c.fillRect(0, 0, n, n)
      const img = c.getImageData(0, 0, n, n)
      for (let i = 0; i < img.data.length; i += 4) {
        const r = (Math.random() - 0.5) * 7
        img.data[i] += r
        img.data[i + 1] += r
        img.data[i + 2] += r
      }
      c.putImageData(img, 0, 0)
    })
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 })
  }, [])
  const X = 10.09
  const E = 10.39 - X
  // o nicho fica a meio da parede do lado da garagem (foto quarto_ultrawide); o recheio foi feito para z 1,55–2,85
  const DZ = 0.63
  const FUNDO = 4.84 // face da parede do quarto da mãe
  const [z0, z1, y1] = [1.55 + DZ, 2.85 + DZ, 2.05]
  const livros = ['#1f2a44', '#2f6f9e', '#3b8fc7', '#4aa0d8', '#d9532b', '#c23b22', '#e0662f']
  const preto = mat('#151517', 0.5)
  const rodape = mat('#6b4421', 0.55)
  const madeira = mat('#b9824a', 0.45, { clearcoat: 0.5 })
  const escura = mat('#3b2414', 0.5)
  const prato = mat('#f1efe8', 0.35)
  const ketchup = mat('#b3150f', 0.25, { clearcoat: 0.6 })
  const molho = mat('#8e0d08', 0.1, { clearcoat: 1 })
  const prancha = useMemo(() => {
    const meio = new THREE.Shape()
    meio.moveTo(-0.1, -0.28)
    meio.lineTo(0.1, -0.28)
    meio.lineTo(0.1, 0.28)
    meio.lineTo(-0.1, 0.28)
    meio.closePath()
    const ponta = new THREE.Shape()
    ponta.moveTo(-0.1, 0)
    ponta.lineTo(0.1, 0)
    ponta.lineTo(0.1, 0.01)
    ponta.absarc(0, 0.01, 0.1, 0, Math.PI, false)
    ponta.closePath()
    const o = { depth: 0.014, bevelEnabled: false }
    return [new THREE.ExtrudeGeometry(meio, o), new THREE.ExtrudeGeometry(ponta, o)]
  }, [])
  return (
    <group>
      {/* parede engrossada à volta do nicho, que vai do chão até 2,05 m */}
      <B p={[X, y1, 0.81]} s={[E, PE_DIREITO - y1, FUNDO - 0.81]} m={reboco} />
      <B p={[X, 0, 0.81]} s={[E, y1, z0 - 0.81]} m={reboco} />
      <B p={[X, 0, z1]} s={[E, y1, FUNDO - z1]} m={reboco} />
      {/* prateleiras: chão, 0,5, 1,0 e 1,5 m */}
      <B p={[X, 0, z0]} s={[E, 0.05, z1 - z0]} m={reboco} />
      {[0.47, 0.97, 1.47].map((y) => (
        <B key={y} p={[X, y, z0]} s={[E, 0.03, z1 - z0]} m={reboco} />
      ))}
      <B p={[X - 0.015, 0, 0.81]} s={[0.015, 0.08, z0 - 0.81]} m={rodape} />
      <B p={[X - 0.015, 0, z1]} s={[0.015, 0.08, FUNDO - z1]} m={rodape} />
      <group position-z={DZ}>
      {/* prateleira de cima: livros, consola e comando */}
      {livros.map((c, i) => (
        <B key={c} p={[10.15, 1.5, z0 + 0.06 + i * 0.035]} s={[0.2, 0.24 - (i % 3) * 0.02, 0.032]} m={mat(c, 0.7)} />
      ))}
      <B p={[10.14, 1.5, 2.55]} s={[0.22, 0.06, 0.25]} m={mat('#d8d8d4', 0.5)} />
      <B p={[10.12, 1.5, 2.25]} s={[0.16, 0.03, 0.3]} m={preto} />
      <B p={[10.2, 1.5, 2.12]} s={[0.1, 0.04, 0.08]} m={mat('#2a8a4a', 0.5)} />
      {/* a 1 m: garrafas, jarro com sumo e copo à frente do skate */}
      <mesh position={[10.15, 1.15, 1.65]} material={mat('#5a1a14', 0.2, { transparent: true, opacity: 0.85 })}>
        <cylinderGeometry args={[0.04, 0.045, 0.3, 12]} />
      </mesh>
      <mesh position={[10.16, 1.1, 1.79]} material={mat('#c8243a', 0.15, { transparent: true, opacity: 0.75 })}>
        <cylinderGeometry args={[0.065, 0.06, 0.2, 16]} />
      </mesh>
      <mesh position={[10.15, 1.06, 1.93]} material={mat('#e3b23c', 0.1, { transparent: true, opacity: 0.8 })}>
        <cylinderGeometry args={[0.03, 0.028, 0.12, 12]} />
      </mesh>
      {/* o skate de lado, encostado à parede do fundo, rodas para fora; a prancha tem as pontas redondas e levantadas */}
      <group position={[10.285, 1.1, 1.99]} rotation-z={-Math.PI / 2}>
        <mesh geometry={prancha[0]} position={[0, 0.082, 0]} rotation-x={Math.PI / 2} material={preto} castShadow />
        {[0, Math.PI].map((r) => (
          <group key={r} rotation-y={r}>
            <group position={[0, 0.082, 0.28]} rotation-x={-0.22}>
              <mesh geometry={prancha[1]} rotation-x={Math.PI / 2} material={preto} castShadow />
            </group>
          </group>
        ))}
        {[-0.2, 0.2].map((z) => (
          <group key={z}>
            <B p={[-0.07, 0.045, z - 0.015]} s={[0.14, 0.02, 0.03]} m={mat('#9a9ea2', 0.3, { metalness: 0.7 })} />
            <B p={[-0.015, 0.06, z - 0.02]} s={[0.03, 0.015, 0.04]} m={mat('#9a9ea2', 0.3, { metalness: 0.7 })} />
            {[-0.075, 0.075].map((x) => (
              <mesh key={x} position={[x, 0.027, z]} rotation-z={Math.PI / 2} material={mat('#e9e2c8', 0.6)}>
                <cylinderGeometry args={[0.027, 0.027, 0.03, 14]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {/* ao lado do skate: a pilha de pratos sujos com restos e um garfo */}
      <group position={[10.23, 1.0, 2.64]}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[(i % 2) * 0.01, 0.01 + i * 0.022, (i % 3) * 0.008]} material={prato} castShadow>
            <cylinderGeometry args={[0.12, 0.1, 0.018, 24]} />
          </mesh>
        ))}
        {[
          [0.03, 0.02, '#a0521d'],
          [-0.04, -0.03, '#d9a441'],
          [0.0, 0.05, '#7a3b16'],
          [-0.02, 0.04, '#c96a2a'],
        ].map(([x, z, c]) => (
          <mesh key={c as string} position={[x as number, 0.175, z as number]} scale={[1, 0.4, 1]} material={mat(c as string, 0.8)}>
            <sphereGeometry args={[0.03, 8, 6]} />
          </mesh>
        ))}
        <B p={[-0.08, 0.17, -0.01]} s={[0.17, 0.006, 0.015]} m={mat('#b8bcc0', 0.3, { metalness: 0.8 })} />
      </group>
      {/* garrafa de ketchup deitada à frente do skate, com a tampa aberta virada para a prateleira e uma poça a escorrer pela borda */}
      <group position={[10.15, 1.0, 2.35]} rotation-y={Math.PI / 2 - 0.08}>
        <group rotation-z={0.12}>
          <mesh position={[0, 0.036, 0]} rotation-z={Math.PI / 2} material={ketchup} castShadow>
            <cylinderGeometry args={[0.034, 0.03, 0.15, 16]} />
          </mesh>
          <mesh position={[0, 0.036, 0]} rotation-z={Math.PI / 2} material={mat('#f2ede0', 0.6)}>
            <cylinderGeometry args={[0.0345, 0.0345, 0.06, 16]} />
          </mesh>
          <mesh position={[-0.09, 0.036, 0]} rotation-z={Math.PI / 2} material={ketchup}>
            <cylinderGeometry args={[0.03, 0.02, 0.03, 16]} />
          </mesh>
          <mesh position={[-0.115, 0.036, 0]} rotation-z={Math.PI / 2} material={mat('#f4f2ec', 0.5)}>
            <cylinderGeometry args={[0.02, 0.02, 0.025, 14]} />
          </mesh>
        </group>
        <mesh position={[-0.12, 0.002, 0.01]} scale={[1.1, 0.06, 1.4]} material={molho}>
          <sphereGeometry args={[0.05, 16, 8]} />
        </mesh>
      </group>
      <mesh position={[10.1, 1.0, 2.49]} scale={[1, 0.08, 1.6]} material={molho}>
        <sphereGeometry args={[0.03, 12, 6]} />
      </mesh>
      <mesh position={[10.093, 0.975, 2.49]} material={molho}>
        <cylinderGeometry args={[0.009, 0.006, 0.05, 8]} />
      </mesh>
      <mesh position={[10.093, 0.948, 2.49]} material={molho}>
        <sphereGeometry args={[0.011, 8, 6]} />
      </mesh>
      {/* a 0,5 m: a viola deitada, braço para o lado da sala */}
      <group position={[10.21, 0.5, 0]}>
        <mesh position={[0, 0.05, 1.83]} material={madeira} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 0.09, 28]} />
        </mesh>
        <mesh position={[0, 0.05, 2.09]} material={madeira} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.09, 28]} />
        </mesh>
        <mesh position={[0, 0.096, 1.93]} material={escura}>
          <cylinderGeometry args={[0.045, 0.045, 0.004, 20]} />
        </mesh>
        <B p={[-0.07, 0.095, 1.74]} s={[0.14, 0.008, 0.03]} m={escura} />
        <B p={[-0.025, 0.07, 2.2]} s={[0.05, 0.03, 0.44]} m={escura} />
        <B p={[-0.035, 0.07, 2.64]} s={[0.07, 0.025, 0.16]} m={escura} />
      </group>
      {/* no chão do nicho: uma tigela esquecida */}
      <group position={[10.23, 0.05, 1.8]}>
        <mesh position={[0.02, 0.06, 0.27]} material={prato}>
          <cylinderGeometry args={[0.1, 0.085, 0.09, 20]} />
        </mesh>
      </group>
      </group>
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

function QuartoSoneca() {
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

/** garagem: zona de convívio com sofá, mesinha e bancos; armário e arca frigorífica do lado do pátio */
function Garagem() {
  const tx = useTexturas()
  const madeira = useMemo(() => new THREE.MeshStandardMaterial({ map: tx.madeira, roughness: 0.55 }), [tx])
  const arca = mat('#f2f2ee', 0.35)
  const metal = mat('#8d8a84', 0.4, { metalness: 0.6 })
  const armario = mat('#7c6a55', 0.7)
  return (
    <group>
      {/* armário */}
      <B p={[12.02, 0, 5.5]} s={[0.6, 1.9, 1.15]} m={armario} />
      <B p={[12.615, 0.05, 6.07]} s={[0.01, 1.8, 0.012]} m={mat('#3d3227', 0.8)} />
      {[5.98, 6.16].map((z) => (
        <B key={z} p={[12.62, 0.95, z]} s={[0.025, 0.15, 0.02]} m={metal} />
      ))}
      {/* arca frigorífica */}
      <B p={[12.02, 0.05, 6.75]} s={[0.68, 0.8, 1.1]} m={arca} />
      <B p={[12.02, 0.85, 6.75]} s={[0.68, 0.05, 1.1]} m={mat('#e9e9e4', 0.3)} />
      <B p={[12.02, 0, 6.77]} s={[0.66, 0.05, 1.06]} m={mat('#55575a', 0.6)} />
      <B p={[12.7, 0.7, 7.15]} s={[0.03, 0.04, 0.3]} m={mat('#9a9a96', 0.4)} />
      {/* mesinha oval com pé central */}
      <mesh position={[14.4, 0.45, 6.3]} scale={[0.4, 1, 0.8]} material={madeira} castShadow receiveShadow>
        <cylinderGeometry args={[1, 1, 0.045, 40]} />
      </mesh>
      <mesh position={[14.4, 0.22, 6.3]} material={madeira} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 0.44, 12]} />
      </mesh>
      <mesh position={[14.4, 0.015, 6.3]} scale={[0.25, 1, 0.45]} material={madeira}>
        <cylinderGeometry args={[1, 1, 0.03, 24]} />
      </mesh>
      <mesh position={[14.3, 0.58, 6.0]} material={mat('#3a6b2a', 0.15, { transparent: true, opacity: 0.8 })}>
        <cylinderGeometry args={[0.035, 0.035, 0.22, 12]} />
      </mesh>
      <mesh position={[14.5, 0.53, 6.6]} material={mat('#c9a227', 0.3, { metalness: 0.5 })}>
        <cylinderGeometry args={[0.033, 0.033, 0.12, 12]} />
      </mesh>
      {/* bancos redondos */}
      {[
        [14.15, 5.28],
        [13.7, 6.2],
      ].map(([x, z]) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.44, 0]} material={mat('#3b3b3e', 0.6)} castShadow>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 20]} />
          </mesh>
          {[0, 2.1, 4.2].map((a) => (
            <mesh key={a} position={[Math.cos(a) * 0.11, 0.21, Math.sin(a) * 0.11]} material={metal}>
              <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* sofá velho encostado à parede do fundo, virado para a mesinha */}
      <Sofa comp={2.3} m={mat('#5a4032', 0.85)} m2={mat('#4a3328', 0.85)} position={[15.99, 0, 7.15]} rotation-y={Math.PI} />
    </group>
  )
}

function Sala() {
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

/** corredor e hall dos quartos: moldura de gesso no teto, plafons de vidro e uma passadeira ao comprido */
function Corredor() {
  const moldura = mat('#f6f4ef', 0.8)
  const vidro = mat('#fbf6ea', 0.3, { emissive: '#fff1d6', emissiveIntensity: 0.9 })
  const latao = mat('#b89a5a', 0.35, { metalness: 0.8 })
  const passadeira = useMemo(() => {
    const t = textura(512, (c, n) => {
      // bordeaux com cercadura creme e losangos ao meio (ao comprido em y)
      c.fillStyle = '#6e1f24'
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#d9c9a3'
      c.fillRect(n * 0.06, 0, n * 0.03, n)
      c.fillRect(n * 0.91, 0, n * 0.03, n)
      c.fillStyle = '#2d3550'
      c.fillRect(n * 0.11, 0, n * 0.05, n)
      c.fillRect(n * 0.84, 0, n * 0.05, n)
      for (let y = 0; y < n; y += n / 4) {
        c.fillStyle = '#c9a65a'
        c.beginPath()
        c.moveTo(n / 2, y + n * 0.02)
        c.lineTo(n * 0.72, y + n / 8)
        c.lineTo(n / 2, y + n / 4 - n * 0.02)
        c.lineTo(n * 0.28, y + n / 8)
        c.fill()
        c.fillStyle = '#2d3550'
        c.beginPath()
        c.moveTo(n / 2, y + n * 0.06)
        c.lineTo(n * 0.62, y + n / 8)
        c.lineTo(n / 2, y + n / 4 - n * 0.06)
        c.lineTo(n * 0.38, y + n / 8)
        c.fill()
      }
      for (let k = 0; k < 4000; k++) {
        c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,220'},0.05)`
        c.fillRect(rnd(0, n), rnd(0, n), 2, 2)
      }
    })
    t.repeat.set(1, 3.4 / 0.7 / 4)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 })
  }, [])
  // frisos da moldura: [x0, z0, x1, z1] por dentro das paredes (rectângulo do corredor e o L do hall)
  const frisos: [number, number, number, number][] = [
    [3.66, 0.81, 5.24, 0.89],
    [3.66, 4.76, 5.24, 4.84],
    [3.66, 0.81, 3.74, 4.84],
    [5.16, 0.81, 5.24, 4.84],
    [5.36, 3.76, 7.09, 3.84],
    [5.36, 3.76, 5.44, 4.84],
    [7.01, 3.76, 7.09, 4.84],
    [5.36, 4.76, 7.09, 4.84],
  ]
  return (
    <group>
      {frisos.map(([x0, z0, x1, z1], i) => (
        <B key={i} p={[x0, PE_DIREITO - 0.08, z0]} s={[x1 - x0, 0.08, z1 - z0]} m={moldura} />
      ))}
      {[
        [4.45, 1.9],
        [4.45, 3.7],
        [6.2, 4.3],
      ].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, PE_DIREITO, z]}>
          <mesh position-y={-0.012} material={latao}>
            <cylinderGeometry args={[0.13, 0.13, 0.024, 24]} />
          </mesh>
          <mesh position-y={-0.024} scale={[1, 0.55, 1]} material={vidro}>
            <sphereGeometry args={[0.15, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          </mesh>
        </group>
      ))}
      {/* passadeira ao comprido do corredor, da porta da sala até perto da janela */}
      <mesh rotation-x={-Math.PI / 2} position={[4.45, 0.006, 2.85]} material={passadeira} receiveShadow>
        <planeGeometry args={[0.7, 3.4]} />
      </mesh>
    </group>
  )
}

export function Mobilia() {
  return (
    <>
      <QuartoSoneca />
      <Sala />
      <Garagem />
      <Cozinha />
      <MesaCozinha />
      <Rodapes />
      <Corredor />
    </>
  )
}

/** caixas de colisão dos móveis grandes (x0, z0, x1, z1 e, nos baixos, y0, y1: a câmara passa-lhes por cima) */
export const COLISOES_MOVEIS: (readonly [number, number, number, number] | readonly [number, number, number, number, number, number])[] = [
  [7.21, 1.49, 9.31, 2.91, -1, 0.62], // cama (só até ao colchão: deitado, a cabeça fica por cima)
  [7.21, 0.81, 7.69, 1.27, -1, 1.25], // cómoda com o candeeiro
  [9.3, 0.81, 10.06, 1.25], // vitrine
  [10.09, 0.81, 10.4, 4.84], // parede do nicho
  [9.3, 3.54, 10.09, 4.84], // roupeiro cinzento e escadote
  [7.21, 3.0, 7.81, 3.88], // secretária
  [1.97, 6.4, 2.9, 8.54, -1, 0.9], // sofá
  [3.66, 6.7, 4.34, 7.9, -1, 0.55], // mesinha
  [5.95, 6.36, 6.36, 7.86, -1, 1.45], // móvel da TV
  [5.85, 4.96, 6.36, 5.45], // suporte alto das plantas
  [5.99, 5.82, 6.31, 6.14], // suporte do bambu
  [1.97, 4.97, 2.97, 5.97, -1, 1.0], // cadeirão
  [0.11, 4.2, 3.54, 4.84], // bancada da cozinha (com o gaveteiro)
  [3.1, 2.34, 3.54, 2.74], // armário de vidro na diagonal
  [2.94, 2.74, 3.54, 3.94], // frigorífico e armário alto
  [2.94, 3.94, 3.54, 4.25], // balcão de 30 cm
  [0.08, 0.81, 1.97, 1.42], // placa, coluna do forno e armário de vidro
  [0.11, 2.0, 1.3, 3.6, -1, 0.85], // mesa da cozinha e bancos
  [12.02, 5.5, 12.7, 7.85], // armário e arca da garagem
  [14.0, 5.55, 14.8, 7.05, -1, 0.55], // mesinha da garagem
  [15.09, 4.85, 16.0, 7.15, -1, 0.9], // sofá da garagem (só até ao encosto: sentado, a cabeça fica por cima)
  ...COLISOES_CENTRO, // secretária e cadeira do centro de controlo, no quarto da mãe (CentroControlo.tsx)
]
