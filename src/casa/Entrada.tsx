// Entrada da casa (foto entrada_porta): porta de madeira escura com vidro martelado e grade de ferro branca com
// volutas, almofadas em baixo, aro branco na fachada, e os dois degraus do passeio até à sala. Abre-se e fecha-se
// com a mira (tecla E); fechada não se passa.
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { B, mat, rnd, textura } from './pecas'
import { useInterativo } from './interacao'
import { Estatico, MOVEL, sombrasSujas } from './estatico'
import { DEGRAU, DEGRAUS, FACE, PASSEIO, RAMPA } from './rua'

const [X0, X1, ALT] = [3.6, 4.5, 2.05]

/** grade de ferro: traços brancos sobre transparente, do tamanho do vidro (larg × alt em metros) */
function grade(larg: number, alt: number) {
  const W = 512
  const H = Math.round((W * alt) / larg)
  const el = document.createElement('canvas')
  el.width = W
  el.height = H
  const c = el.getContext('2d')!
  const px = W / larg // píxeis por metro
  c.strokeStyle = '#fff'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = 0.012 * px
  const m = 0.035 * px // margem do caixilho de fora
  const ret = (x: number, y: number, w: number, h: number) => c.strokeRect(x, y, w, h)
  // voluta em C: espiral pequena
  const voluta = (x: number, y: number, r: number, a0: number, s: number) => {
    c.beginPath()
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const a = a0 + s * t * Math.PI * 2.2
      const rr = r * (1 - t * 0.75)
      const [px2, py2] = [x + Math.cos(a) * rr, y + Math.sin(a) * rr]
      if (i === 0) c.moveTo(px2, py2)
      else c.lineTo(px2, py2)
    }
    c.stroke()
  }
  ret(m, m, W - 2 * m, H - 2 * m)
  const i0 = m + 0.06 * px
  const [iw, ih] = [W - 2 * i0, H - 2 * i0]
  // dois quadros (em cima e em baixo) com uma faixa ao meio cruzada em X
  const faixa = 0.12 * px
  const qh = (ih - faixa) / 2
  ret(i0, i0, iw, qh)
  ret(i0, i0 + qh + faixa, iw, qh)
  c.beginPath()
  c.moveTo(i0, i0 + qh)
  c.lineTo(i0 + iw, i0 + qh + faixa)
  c.moveTo(i0 + iw, i0 + qh)
  c.lineTo(i0, i0 + qh + faixa)
  c.stroke()
  // volutas ao longo do caixilho de fora, nos cantos e na faixa
  const r = 0.028 * px
  for (const [x, y, a, s] of [
    [i0 - r * 0.2, i0 - r * 0.2, Math.PI, 1],
    [W - i0 + r * 0.2, i0 - r * 0.2, 0, -1],
    [i0 - r * 0.2, H - i0 + r * 0.2, Math.PI, -1],
    [W - i0 + r * 0.2, H - i0 + r * 0.2, 0, 1],
  ])
    voluta(x, y, r * 1.2, a, s)
  for (let k = 1; k <= 4; k++) {
    const y = i0 + (ih * k) / 5
    voluta(m + r * 0.9, y, r, Math.PI * 0.5, 1)
    voluta(W - m - r * 0.9, y, r, Math.PI * 0.5, -1)
  }
  for (let k = 1; k <= 2; k++) {
    const x = i0 + (iw * k) / 3
    voluta(x, m + r * 0.9, r, 0, 1)
    voluta(x, H - m - r * 0.9, r, Math.PI, 1)
  }
  for (const s of [-1, 1]) voluta(W / 2 + s * iw * 0.36, i0 + qh + faixa / 2, r * 0.9, s > 0 ? 0 : Math.PI, s)
  // motivo: haste com um trapézio (mais largo em cima) e uma estrela de seis pontas
  const motivo = (cx: number, y0: number, h: number, virado: boolean) => {
    const tw = 0.075 * px
    const th = h * 0.42
    const ty = virado ? y0 + h - th - h * 0.06 : y0 + h * 0.06
    c.beginPath()
    c.moveTo(cx, y0)
    c.lineTo(cx, y0 + h)
    c.stroke()
    const [a, b] = virado ? [tw * 0.32, tw * 0.5] : [tw * 0.5, tw * 0.32]
    c.beginPath()
    c.moveTo(cx - a, ty)
    c.lineTo(cx + a, ty)
    c.lineTo(cx + b, ty + th)
    c.lineTo(cx - b, ty + th)
    c.closePath()
    c.stroke()
    const sy = virado ? y0 + h * 0.2 : y0 + h * 0.75
    const sr = 0.045 * px
    c.beginPath()
    for (let k = 0; k < 3; k++) {
      const ang = Math.PI / 2 + (k * Math.PI) / 3
      c.moveTo(cx - Math.cos(ang) * sr, sy - Math.sin(ang) * sr)
      c.lineTo(cx + Math.cos(ang) * sr, sy + Math.sin(ang) * sr)
    }
    c.stroke()
  }
  for (const f of [0.3, 0.7]) {
    motivo(i0 + iw * f, i0, qh, false)
    motivo(i0 + iw * f, i0 + qh + faixa, qh, true)
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** vidro martelado escuro */
function martelado() {
  return textura(256, (c, n) => {
    c.fillStyle = '#3d4246'
    c.fillRect(0, 0, n, n)
    for (let k = 0; k < 260; k++) {
      c.strokeStyle = `rgba(${Math.random() < 0.5 ? '120,128,134' : '20,22,24'},${rnd(0.25, 0.5)})`
      c.lineWidth = rnd(1, 2.5)
      const [x, y] = [rnd(0, n), rnd(0, n)]
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + rnd(-10, 10), y + rnd(4, 10))
      c.lineTo(x + rnd(-6, 6), y + rnd(10, 16))
      c.stroke()
    }
  }, 2)
}

function madeiraEscura() {
  const t = textura(256, (c, n) => {
    c.fillStyle = '#3a221b'
    c.fillRect(0, 0, n, n)
    for (let k = 0; k < 120; k++) {
      c.strokeStyle = `rgba(${Math.random() < 0.6 ? '20,10,6' : '90,55,40'},${rnd(0.15, 0.4)})`
      c.lineWidth = rnd(0.5, 1.8)
      const x = rnd(0, n)
      c.beginPath()
      c.moveTo(x, 0)
      c.bezierCurveTo(x + rnd(-4, 4), n / 3, x + rnd(-4, 4), (2 * n) / 3, x, n)
      c.stroke()
    }
  })
  return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.45, clearcoat: 0.35 })
}

/** almofada saliente com moldura */
function Almofada({ x, y, w, h, m, z }: { x: number; y: number; w: number; h: number; m: THREE.Material; z: number }) {
  const s = Math.sign(z) || 1
  const sombra = mat('#1e110c', 0.6)
  return (
    <group>
      <B p={[x, y, z - 0.004]} s={[w, h, 0.008]} m={sombra} />
      <B p={[x + 0.015, y + 0.015, z + s * 0.004 - 0.004]} s={[w - 0.03, h - 0.03, 0.008]} m={m} />
      <B p={[x + 0.05, y + 0.05, z + s * 0.01 - 0.004]} s={[w - 0.1, h - 0.1, 0.008]} m={m} />
    </group>
  )
}

/** folha da porta, com a origem na dobradiça (do lado de x maior) e a estender-se para -x */
function Folha() {
  const madeira = useMemo(madeiraEscura, [])
  const L = X1 - X0 - 0.02
  const H = ALT - 0.02
  const E = 0.05
  const [gx0, gx1, gy0, gy1] = [0.08, L - 0.08, 0.98, H - 0.1]
  const { vidro, ferro } = useMemo(() => {
    const vidro = new THREE.MeshPhysicalMaterial({ map: martelado(), roughness: 0.25, clearcoat: 0.6, transparent: true, opacity: 0.88 })
    const ferro = new THREE.MeshStandardMaterial({ map: grade(gx1 - gx0, gy1 - gy0), color: '#f2f2f0', roughness: 0.5, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })
    return { vidro, ferro }
  }, [gx0, gx1, gy0, gy1])
  const sombraFerro = useMemo(() => {
    const m = ferro.clone()
    m.color = new THREE.Color('#6b6d70')
    return m
  }, [ferro])
  const latao = mat('#c9a24a', 0.25, { metalness: 0.9 })
  return (
    <group position-x={-L}>
      {/* montantes e travessas */}
      <B p={[0, 0, -E / 2]} s={[gx0, H, E]} m={madeira} />
      <B p={[gx1, 0, -E / 2]} s={[L - gx1, H, E]} m={madeira} />
      <B p={[gx0, gy1, -E / 2]} s={[gx1 - gx0, H - gy1, E]} m={madeira} />
      <B p={[gx0, 0, -E / 2]} s={[gx1 - gx0, gy0, E]} m={madeira} />
      {/* vidro martelado com a grade de ferro por fora */}
      <mesh position={[(gx0 + gx1) / 2, (gy0 + gy1) / 2, 0]} material={vidro}>
        <boxGeometry args={[gx1 - gx0, gy1 - gy0, 0.008]} />
      </mesh>
      <mesh position={[(gx0 + gx1) / 2, (gy0 + gy1) / 2, E / 2 + 0.012]} material={ferro}>
        <planeGeometry args={[gx1 - gx0, gy1 - gy0]} />
      </mesh>
      <mesh position={[(gx0 + gx1) / 2 + 0.003, (gy0 + gy1) / 2 - 0.003, E / 2 + 0.006]} material={sombraFerro}>
        <planeGeometry args={[gx1 - gx0, gy1 - gy0]} />
      </mesh>
      {/* bite à volta do vidro */}
      {[
        [gx0 - 0.012, gy0 - 0.012, gx1 - gx0 + 0.024, 0.014],
        [gx0 - 0.012, gy1 - 0.002, gx1 - gx0 + 0.024, 0.014],
        [gx0 - 0.012, gy0, 0.014, gy1 - gy0],
        [gx1 - 0.002, gy0, 0.014, gy1 - gy0],
      ].map(([x, y, w, h], i) => (
        <group key={i}>
          <B p={[x, y, E / 2 - 0.002]} s={[w, h, 0.012]} m={madeira} />
          <B p={[x, y, -E / 2 - 0.01]} s={[w, h, 0.012]} m={madeira} />
        </group>
      ))}
      {/* duas almofadas em baixo, dos dois lados */}
      {[E / 2 + 0.004, -E / 2 - 0.004].map((z) => (
        <group key={z}>
          <Almofada x={0.1} y={0.1} w={L - 0.2} h={0.36} m={madeira} z={z} />
          <Almofada x={0.1} y={0.54} w={L - 0.2} h={0.36} m={madeira} z={z} />
        </group>
      ))}
      {/* puxador de latão com espelho comprido, dos dois lados, do lado da fechadura */}
      {[1, -1].map((s) => (
        <group key={s} position={[0.07, 1.0, s * (E / 2 + 0.006)]}>
          <B p={[-0.02, -0.12, -0.004]} s={[0.04, 0.26, 0.008]} m={latao} />
          <B p={[-0.012, 0.03, s * 0.004 - 0.006]} s={[0.12, 0.018, 0.02]} m={latao} />
          <mesh position={[0, -0.07, s * 0.006]} rotation-x={Math.PI / 2} material={mat('#111', 0.5)}>
            <cylinderGeometry args={[0.006, 0.006, 0.004, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** a folha fechada no vão; quando a porta abre, a caixa passa para fora do alcance (y0 lá em cima) */
export const COLISAO_PORTA_ENTRADA = [X0, 9.86, X1, 9.95, -1, 2.6]

/** a porta da entrada: aro, folha a abrir para dentro, aro branco na fachada */
export function PortaEntrada() {
  const tudo = useRef<THREE.Group>(null)
  const pivo = useRef<THREE.Group>(null)
  const ang = useRef(0)
  const aberta = useRef(false)
  const { camera } = useThree()
  useInterativo(tudo, () => ({
    nome: aberta.current ? 'Fechar' : 'Abrir',
    fazer: () => {
      // não se fecha com alguém no vão
      const noVao = camera.position.x > X0 - 0.2 && camera.position.x < X1 + 0.2 && Math.abs(camera.position.z - 9.9) < 0.4
      if (aberta.current && noVao) return
      aberta.current = !aberta.current
      COLISAO_PORTA_ENTRADA[4] = aberta.current ? 100 : -1
    },
  }))
  useFrame((_, dt) => {
    const alvo = aberta.current ? -1.7 : 0
    if (Math.abs(alvo - ang.current) > 1e-4) sombrasSujas()
    ang.current += (alvo - ang.current) * Math.min(1, dt * 4)
    if (pivo.current) pivo.current.rotation.y = ang.current
  })
  const aro = mat('#2e1a14', 0.5, { clearcoat: 0.3 })
  const branco = mat('#f1f1ee', 0.8)
  return (
    <group ref={tudo}>
      {/* a moldura funde-se; a folha funde-se à parte, dentro da dobradiça que roda */}
      <Estatico>
        {/* volume invisível no vão, para a mira apanhar a porta mesmo aberta */}
        <mesh visible={false} position={[(X0 + X1) / 2, ALT / 2, 9.9]}>
          <boxGeometry args={[X1 - X0, ALT, 0.2]} />
        </mesh>
        {/* aro de madeira no vão */}
        <B p={[X0, 0, 9.82]} s={[0.04, ALT, 0.16]} m={aro} />
        <B p={[X1 - 0.04, 0, 9.82]} s={[0.04, ALT, 0.16]} m={aro} />
        <B p={[X0, ALT - 0.04, 9.82]} s={[X1 - X0, 0.04, 0.16]} m={aro} />
        <group ref={pivo} position={[X1 - 0.04, 0.01, 9.9]} userData={MOVEL}>
          <Estatico>
            <Folha />
          </Estatico>
        </group>
        {/* soleira de pedra no vão */}
        <B p={[X0, -0.02, 9.79]} s={[X1 - X0, 0.025, 0.22]} m={mat('#bcb8af', 0.85)} />
        {/* aro branco saliente à volta da porta, na fachada */}
        <B p={[X0 - 0.16, 0, FACE]} s={[0.16, ALT + 0.16, 0.03]} m={branco} />
        <B p={[X1, 0, FACE]} s={[0.16, ALT + 0.16, 0.03]} m={branco} />
        <B p={[X0, ALT, FACE]} s={[X1 - X0, 0.16, 0.03]} m={branco} />
      </Estatico>
    </group>
  )
}

/** o passeio mais abaixo, os degraus, a rampa da garagem e o rodapé cinzento escuro da fachada */
export function Rua() {
  // a rua é de alcatrão gasto até à parede: cinzento claro com a brita à vista, manchas e sem juntas
  const passeio = useMemo(() => {
    const t = textura(512, (c, n) => {
      c.fillStyle = '#878885'
      c.fillRect(0, 0, n, n)
      // manchas grandes (remendos e desgaste), repetidas nas bordas para não se ver a costura
      for (let k = 0; k < 40; k++) {
        const x = rnd(0, n)
        const y = rnd(0, n)
        const r = rnd(30, 110)
        const tom = Math.random() < 0.5 ? '70,71,70' : '150,150,146'
        for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
          const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
          g.addColorStop(0, `rgba(${tom},${rnd(0.03, 0.08)})`)
          g.addColorStop(1, `rgba(${tom},0)`)
          c.fillStyle = g
          c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r)
        }
      }
      // brita: grãos claros e escuros de vários tamanhos
      for (let k = 0; k < 26000; k++) {
        const v = Math.random()
        c.fillStyle = v < 0.45 ? `rgba(70,70,69,${rnd(0.1, 0.32)})` : v < 0.9 ? `rgba(165,164,158,${rnd(0.1, 0.3)})` : `rgba(140,128,112,${rnd(0.1, 0.28)})`
        const d = Math.random() < 0.9 ? rnd(0.8, 1.6) : rnd(1.6, 2.6)
        c.fillRect(rnd(0, n), rnd(0, n), d, d)
      }
    }, 1)
    t.repeat.set(15, 15)
    t.anisotropy = 8
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.97 })
  }, [])
  // terra e pó acumulados junto à parede
  const sujo = useMemo(() => {
    const t = textura(256, (c, n) => {
      const g = c.createLinearGradient(0, 0, 0, n)
      g.addColorStop(0, 'rgba(120,104,82,0.55)')
      g.addColorStop(0.5, 'rgba(120,104,82,0.2)')
      g.addColorStop(1, 'rgba(120,104,82,0)')
      c.fillStyle = g
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 900; k++) {
        const y = n * Math.random() ** 2
        c.fillStyle = `rgba(95,82,64,${rnd(0.1, 0.4) * (1 - y / n)})`
        c.fillRect(rnd(0, n), y, rnd(1, 3), rnd(1, 3))
      }
    }, 1)
    t.repeat.set(12, 1)
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1 })
  }, [])
  // tampa de saneamento redonda no meio da rua
  const tampa = useMemo(() => {
    const t = textura(128, (c, n) => {
      const m = n / 2
      c.fillStyle = '#4b4a47'
      c.beginPath()
      c.arc(m, m, m - 1, 0, 7)
      c.fill()
      c.strokeStyle = '#33322f'
      c.lineWidth = 3
      for (let i = -5; i <= 5; i++) {
        c.beginPath()
        c.moveTo(m + i * 9, 10)
        c.lineTo(m + i * 9, n - 10)
        c.stroke()
      }
      c.strokeStyle = '#5c5b57'
      c.lineWidth = 6
      c.beginPath()
      c.arc(m, m, m - 5, 0, 7)
      c.stroke()
    }, 1)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3, transparent: true, alphaTest: 0.5 })
  }, [])
  const pedra = mat('#bcb8af', 0.85)
  const espelho = mat('#7c8085', 0.9)
  const rodape = mat('#6e7277', 0.92)
  const [a, b] = [-22, 38]
  // rodapé escuro ao longo da frente, cortado nos degraus e na rampa
  const cortes = [...DEGRAUS.map((g) => [g.x0, g.x1]), [RAMPA.x0, RAMPA.x1]].sort((p, q) => p[0] - q[0])
  const troços: [number, number][] = []
  let x = -0.11
  for (const [c0, c1] of cortes) {
    if (c1 <= x) continue
    troços.push([x, c0])
    x = c1
  }
  troços.push([x, 16.06])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(a + b) / 2, PASSEIO, FACE + 30]} material={passeio} receiveShadow>
        <planeGeometry args={[b - a, 60]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(a + b) / 2, PASSEIO + 0.002, FACE + 0.35]} material={sujo}>
        <planeGeometry args={[b - a, 0.7]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[19.5, PASSEIO + 0.003, FACE + 4.2]} material={tampa}>
        <planeGeometry args={[0.7, 0.7]} />
      </mesh>
      {/* o desnível ao longo da frente */}
      <B p={[a, PASSEIO, FACE - 0.01]} s={[b - a, -PASSEIO - 0.005, 0.01]} m={espelho} />
      {troços.map(([x0, x1]) => (
        <B key={x0} p={[x0, PASSEIO, FACE]} s={[x1 - x0, 0.2 - PASSEIO, 0.025]} m={rodape} />
      ))}
      {DEGRAUS.map((g) => (
        <group key={g.x0}>
          <B p={[g.x0, PASSEIO, FACE]} s={[g.x1 - g.x0, -PASSEIO, g.cima]} m={pedra} />
          <B p={[g.x0, PASSEIO, FACE + g.cima]} s={[g.x1 - g.x0, DEGRAU, g.baixo]} m={pedra} />
          <B p={[g.x0 - 0.001, PASSEIO, FACE + g.cima + g.baixo - 0.005]} s={[g.x1 - g.x0 + 0.002, DEGRAU - 0.03, 0.01]} m={espelho} />
          <B p={[g.x0 - 0.001, PASSEIO + DEGRAU, FACE + g.cima - 0.005]} s={[g.x1 - g.x0 + 0.002, DEGRAU - 0.03, 0.01]} m={espelho} />
        </group>
      ))}
      {/* a soleira da garagem está em Portoes.tsx */}
    </group>
  )
}
