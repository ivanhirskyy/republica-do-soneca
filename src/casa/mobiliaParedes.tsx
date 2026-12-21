// O que corre ao longo das paredes: os rodapés e o azulejo de cada divisão, e o corredor (moldura de gesso, plafons
// e a passadeira).
import { useMemo } from 'react'
import * as THREE from 'three'
import { ABERTURAS, DIVISOES, PE_DIREITO, divisaoEm, type Divisao } from './planta'
import { B, mat, rnd, textura, type V3 } from './pecas'
import { GUARNICAO, temGuarnicao } from './PortasInteriores'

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
export function Rodapes() {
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

/** corredor e hall dos quartos: moldura de gesso no teto, plafons de vidro e uma passadeira ao comprido */
export function Corredor() {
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
