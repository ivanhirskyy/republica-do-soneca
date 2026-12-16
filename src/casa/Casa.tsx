// A Residência Oficial em 3D: pisos, paredes com portas e janelas, tetos e o terreno à volta
import { useMemo } from 'react'
import * as THREE from 'three'
import { ABERTURAS, DIVISOES, altura } from './planta'
import { gerarParedes, type Caixa } from './paredes'
import { FACE } from './rua'
import { METROS, repetida, texturas } from './texturas'

const LAJE = 0.18
const SEM_TETO = new URLSearchParams(location.search).has('semteto')

export function useCasa() {
  return useMemo(() => {
    const tx = texturas()
    const { caixas } = gerarParedes()
    return { tx, caixas }
  }, [])
}

function Parede({ c, tx }: { c: Caixa; tx: ReturnType<typeof texturas> }) {
  const mat = useMemo(() => {
    const comp = Math.max(c.sx, c.sz)
    const m = new THREE.MeshStandardMaterial({ map: repetida(c.cx > 11.75 ? tx.paredeGaragem : tx.parede, comp, c.sy, METROS.parede), roughness: 0.92 })
    if (!c.ext) return m
    // a face larga do lado de fora leva o reboco da fachada (caixa: +x, -x, +y, -y, +z, -z)
    // (empurrado um nada para trás: onde uma ponta fica à face do lado de dentro de outra parede, ganha o de dentro
    //  — no recanto da garagem junto ao portão piscava uma faixa de reboco)
    const f = new THREE.MeshStandardMaterial({ map: repetida(tx.fachada, comp, c.sy, METROS.fachada), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })
    const faces = [m, m, m, m, m, m]
    faces[c.sx > c.sz ? (c.fora > 0 ? 4 : 5) : c.fora > 0 ? 0 : 1] = f
    // as pontas também (no canto da marquise com o muro da rua ficavam à face e piscavam)
    for (const i of c.sx > c.sz ? [0, 1] : [4, 5]) faces[i] = f
    return faces
  }, [c, tx])
  return (
    <mesh position={[c.cx, c.cy, c.cz]} material={mat} castShadow receiveShadow>
      <boxGeometry args={[c.sx, c.sy, c.sz]} />
    </mesh>
  )
}

export function Casa({ casa }: { casa: ReturnType<typeof useCasa> }) {
  const { tx, caixas } = casa
  const pisos = useMemo(
    () =>
      DIVISOES.flatMap((d) =>
        d.rects.map(([x, y, w, h], i) => ({
          k: `${d.id}${i}`,
          x: x + w / 2,
          z: y + h / 2,
          w,
          h,
          mat: new THREE.MeshStandardMaterial({ map: repetida(tx.piso[d.piso], w, h, METROS[d.piso]), roughness: d.piso === 'azulejo' || d.piso === 'mosaico' || d.piso === 'tijoleira' ? 0.35 : d.piso === 'terracota' ? 0.5 : d.piso === 'granitado' || d.piso === 'lajeado' ? 0.9 : 0.75 }),
          teto: !d.exterior,
          alt: altura(d),
        })),
      ),
    [tx],
  )
  const tetoMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 1 }), [])
  const telhado = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8e9193', roughness: 0.9 }), [])
  const vidro = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#cfe4ee', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, side: THREE.DoubleSide }), [])
  const caixilho = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f2f2f0', roughness: 0.5 }), [])
  const relva = useMemo(() => {
    const t = repetida(tx.relva, 60, 60, 1.5)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 })
  }, [tx])

  return (
    <group>
      {/* terreno */}
      {/* só até à fachada: à frente o passeio está mais abaixo (Rua) */}
      <mesh rotation-x={-Math.PI / 2} position={[8, -0.01, (-25 + FACE) / 2]} receiveShadow material={relva}>
        <planeGeometry args={[60, FACE + 25]} />
      </mesh>
      {pisos.map((p) => (
        <group key={p.k}>
          <mesh rotation-x={-Math.PI / 2} position={[p.x, 0.001, p.z]} receiveShadow material={p.mat}>
            <planeGeometry args={[p.w, p.h]} />
          </mesh>
          {p.teto && !SEM_TETO && (
            <mesh position={[p.x, p.alt + LAJE / 2, p.z]} castShadow receiveShadow material={[telhado, telhado, telhado, tetoMat, telhado, telhado]}>
              <boxGeometry args={[p.w + 0.22, LAJE, p.h + 0.22]} />
            </mesh>
          )}
        </group>
      ))}
      {caixas.map((c, i) => (
        <Parede key={i} c={c} tx={tx} />
      ))}
      {/* janelas: vidro e caixilho */}
      {ABERTURAS.filter((a) => a.tipo === 'janela').map((a, i) => {
        const meio = a.de + a.larg / 2
        const pos: [number, number, number] = a.o === 'h' ? [meio, 1.55, a.em] : [a.em, 1.55, meio]
        const rot = a.o === 'h' ? 0 : Math.PI / 2
        return (
          <group key={i} position={pos} rotation-y={rot}>
            <mesh material={vidro}>
              <planeGeometry args={[a.larg, 1.1]} />
            </mesh>
            {[
              [0, 0.56, a.larg + 0.06, 0.05],
              [0, -0.56, a.larg + 0.06, 0.05],
              [-a.larg / 2, 0, 0.05, 1.1],
              [a.larg / 2, 0, 0.05, 1.1],
              [0, 0, 0.04, 1.1],
            ].map(([x, y, w, h], j) => (
              <mesh key={j} position={[x, y, 0]} material={caixilho}>
                <boxGeometry args={[w, h, 0.07]} />
              </mesh>
            ))}
          </group>
        )
      })}
    </group>
  )
}
