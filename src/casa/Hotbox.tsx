// Hotbox na garagem: o fumo dos bafos fica lá dentro. Junta-se primeiro debaixo do teto e vai descendo à medida que
// se fuma; com vários charros seguidos a garagem fica num nevoeiro. Desfaz-se devagar (minutos).
// - fora: nuvens grandes e suaves (sprites) dentro da caixa da garagem, que se veem pela porta;
// - dentro: além das nuvens, nevoeiro na cena (FogExp2), mais denso quanto mais fumo; quem joga como Soneca fica
//   pedrado só de lá estar.
// ?hotbox=0.8 começa já com fumo (para testar).
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { DIVISOES } from './planta'
import { JOGADOR, SOU_SONECA } from './quemJoga'

const q = new URLSearchParams(location.search)
const garagem = DIVISOES.find((d) => d.id === 'garagem')!
const [GX, GZ, GL, GF] = garagem.rects[0]
const TETO = garagem.alt ?? 2.25
/** a caixa onde o fumo fica (um nada para dentro das paredes) */
const CAIXA = { x0: GX + 0.15, z0: GZ + 0.15, x1: GX + GL - 0.15, z1: GZ + GF - 0.15 }
const COR = new THREE.Color('#cfcfcc')

/** quanto fumo há (0 = nada, 1 = nevoeiro, até 1.6) e quanto vai haver quando o último bafo se espalhar */
export const HOTBOX = { nivel: Number(q.get('hotbox') ?? 0), alvo: Number(q.get('hotbox') ?? 0) }
/** um bafo (ou a ganza a acender) dentro da garagem */
export function soprar(quanto: number) {
  HOTBOX.alvo = Math.min(1.6, HOTBOX.alvo + quanto)
}
export const naGaragem = (x: number, z: number) => x > GX && x < GX + GL && z > GZ && z < GZ + GF

function texturaNuvem() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  // várias manchas suaves para não parecer um círculo
  for (let i = 0; i < 7; i++) {
    const cx = 64 + Math.cos(i * 2.4) * 18 * (i % 3) * 0.6
    const cy = 64 + Math.sin(i * 2.4) * 14 * (i % 3) * 0.6
    const gr = x.createRadialGradient(cx, cy, 2, cx, cy, 46)
    gr.addColorStop(0, 'rgba(235,235,232,0.32)')
    gr.addColorStop(0.55, 'rgba(225,225,222,0.12)')
    gr.addColorStop(1, 'rgba(220,220,218,0)')
    x.fillStyle = gr
    x.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const N = 64

export function Hotbox() {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const nuvens = useMemo(() => {
    const tex = texturaNuvem()
    return Array.from({ length: N }, (_, i) => {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: COR, rotation: Math.random() * Math.PI * 2 })
      const s = new THREE.Sprite(m)
      s.renderOrder = 2
      s.visible = false
      return {
        s,
        m,
        x: CAIXA.x0 + Math.random() * (CAIXA.x1 - CAIXA.x0),
        z: CAIXA.z0 + Math.random() * (CAIXA.z1 - CAIXA.z0),
        /** a que fundura da camada de fumo fica (0 = colada ao teto) */
        fundo: (i + Math.random()) / N,
        tam: 1.4 + Math.random() * 1.2,
        fase: Math.random() * 100,
        gira: (Math.random() - 0.5) * 0.08,
      }
    })
  }, [])
  // o nevoeiro fica sempre na cena (com densidade 0 não se vê): trocar de "sem nevoeiro" para "com" obrigava a
  // recompilar os materiais todos
  const nevoeiro = useMemo(() => new THREE.FogExp2(COR.getHex(), 0), [])
  useEffect(() => {
    const antes = scene.fog
    scene.fog = nevoeiro
    return () => {
      scene.fog = antes
    }
  }, [scene, nevoeiro])

  useFrame((st, dtCru) => {
    const dt = Math.min(dtCru, 0.1)
    const t = st.clock.elapsedTime
    const h = HOTBOX
    // o fumo do bafo espalha-se em ~15 s; depois vai-se desfazendo (mais depressa quando há muito)
    h.alvo = Math.max(0, h.alvo - dt * (0.0007 + h.alvo * 0.0012))
    h.nivel += (h.alvo - h.nivel) * Math.min(1, dt / 15)
    const n = h.nivel
    // a camada desce do teto até ao chão
    const camada = 0.3 + 1.95 * Math.min(1, n)
    const opac = Math.min(1, n * 1.6) * 0.5
    for (const c of nuvens) {
      c.s.visible = opac > 0.004
      if (!c.s.visible) continue
      // nuvens achatadas e sempre inteiras entre o teto e o chão (a cortar o teto viam-se as arestas direitas)
      const s = c.tam * (1 + 0.5 * Math.min(1, n))
      const meia = s * 0.17
      const y = THREE.MathUtils.clamp(TETO - 0.08 - meia - c.fundo * camada + Math.sin(t * 0.07 + c.fase * 2) * 0.05, meia + 0.03, TETO - 0.06 - meia)
      c.s.position.set(c.x + Math.sin(t * 0.05 + c.fase) * 0.35, y, c.z + Math.cos(t * 0.04 + c.fase) * 0.35)
      c.s.scale.set(s, meia * 2, 1)
      c.m.rotation += c.gira * dt
      // as de baixo só aparecem quando a camada lá chega; as que estão perto da câmara desvanecem (não tapar o ecrã)
      const perto = THREE.MathUtils.smoothstep(c.s.position.distanceTo(camera.position), 0.4, 1.4)
      c.m.opacity = opac * (1 - 0.5 * c.fundo) * perto
    }
    // lá dentro: nevoeiro na cena, e quem joga fica pedrado só de respirar
    const cx = camera.position.x
    const cz = camera.position.z
    const dentro = naGaragem(cx, cz) && camera.position.y < TETO
    const alvoD = dentro ? 0.36 * Math.min(1.4, n) : 0
    nevoeiro.density += (alvoD - nevoeiro.density) * Math.min(1, dt * 3)
    if (SOU_SONECA && naGaragem(JOGADOR.corpo.x, JOGADOR.corpo.y) && n > 0.25) JOGADOR.moca = Math.min(1, JOGADOR.moca + dt * 0.003 * n)
  })

  return (
    <group>
      {nuvens.map((c, i) => (
        <primitive key={i} object={c.s} />
      ))}
    </group>
  )
}
