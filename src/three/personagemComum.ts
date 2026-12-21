// O que as partes do Personagem partilham: os ossos e os clipes de animação (e como se leem), os vetores e
// quaterniões de rascunho (uma só instância para todos), os números do pulso e as funções suaves.
import * as THREE from 'three'
import ANIM from './personaije-anim.json'

export interface Osso {
  bone: THREE.Bone
  /** rotação do pai no mundo, na pose de descanso (para converter eixos do mundo em eixos locais) */
  paiRestInv: THREE.Quaternion
  restPos: THREE.Vector3
  restQ: THREE.Quaternion
}

export interface Clipe {
  frames: number
  q: number
  p: number
}
export const CLIPES = ANIM.clipes as Record<'idle' | 'agree' | 'nao' | 'andar', Clipe>
export const NB = ANIM.ossos.length

export const X = new THREE.Vector3(1, 0, 0)
export const Y = new THREE.Vector3(0, 1, 0)
export const Z = new THREE.Vector3(0, 0, 1)
export const ID = new THREE.Quaternion()
export const qa = new THREE.Quaternion()
export const qb = new THREE.Quaternion()
export const qc = new THREE.Quaternion()
export const va = new THREE.Vector3()
export const vb = new THREE.Vector3()
export const vc = new THREE.Vector3()
export const vd = new THREE.Vector3()
export const m4 = new THREE.Matrix4()
export const qd = new THREE.Quaternion()
export const ve = new THREE.Vector3()
export const vf = new THREE.Vector3()
/** dobra máxima do pulso (rad) */
export const PULSO_MAX = 1.0
/** fração da torção do pulso que levam o antebraço e os ossos de torção 1 e 2 (o resto fica no pulso) */
export const TORCAO_F = [0.2, 0.5, 0.8]

export const ss = THREE.MathUtils.smoothstep
export const clamp = THREE.MathUtils.clamp
/** sobe de 0 a 1 entre a e b e volta a 0 entre c e d (suave) */
export const janela = (e: number, a: number, b: number, c: number, d: number) => ss(e, a, b) * (1 - ss(e, c, d))
/** sai com um bocadinho de balanço para lá do alvo (easeOutBack) */
export const balanco = (x: number) => {
  const k = 1.70158
  const u = clamp(x, 0, 1) - 1
  return 1 + (k + 1) * u * u * u + k * u * u
}
/** chaves [t, valor]: interpolação suave entre chaves seguidas */
export function chave(e: number, ch: [number, number][]) {
  if (e <= ch[0][0]) return ch[0][1]
  for (let i = 1; i < ch.length; i++) {
    const [t1, v1] = ch[i]
    if (e <= t1) {
      const [t0, v0] = ch[i - 1]
      return v0 + (v1 - v0) * ss(e, t0, t1)
    }
  }
  return ch[ch.length - 1][1]
}

/** prende `obj` (com a geometria em coordenadas do mundo de descanso) a um osso, sem o mexer */
export function prender(obj: THREE.Object3D, osso: THREE.Object3D) {
  obj.applyMatrix4(osso.matrixWorld.clone().invert())
  osso.add(obj)
}

/** lê um quaternião de um clipe (frame fracionário, interpolação linear normalizada) */
export function lerQuat(d: Int16Array, c: Clipe, f: number, k: number, out: THREE.Quaternion) {
  const i0 = Math.min(Math.floor(f), c.frames - 1)
  const u = f - i0
  const a = c.q + (i0 * NB + k) * 4
  const b = i0 + 1 < c.frames ? a + NB * 4 : a
  const s = d[a] * d[b] + d[a + 1] * d[b + 1] + d[a + 2] * d[b + 2] + d[a + 3] * d[b + 3] < 0 ? -u : u
  return out.set(d[a] * (1 - u) + d[b] * s, d[a + 1] * (1 - u) + d[b + 1] * s, d[a + 2] * (1 - u) + d[b + 2] * s, d[a + 3] * (1 - u) + d[b + 3] * s).normalize()
}
export function lerPos(d: Int16Array, c: Clipe, f: number, out: THREE.Vector3) {
  const i0 = Math.min(Math.floor(f), c.frames - 1)
  const u = f - i0
  const a = c.p + i0 * 3
  const b = i0 + 1 < c.frames ? a + 3 : a
  return out.set(d[a] + (d[b] - d[a]) * u, d[a + 1] + (d[b + 1] - d[a + 1]) * u, d[a + 2] + (d[b + 2] - d[a + 2]) * u).multiplyScalar(1e-4)
}
