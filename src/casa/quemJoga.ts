// Quem joga. Por omissão és o Rei Soneca (em terceira pessoa; V muda para a primeira): o Jogador trata das teclas,
// das colisões e da câmara, e o Soneca (Soneca.tsx) desenha o corpo, senta-se ao PC ou na garagem e vai reclamar com
// o Personaije, vê a bola no cadeirão da sala ou dorme uma soneca na cama. ?visita (ou qualquer ?soneca=..., os modos de teste do Soneca NPC) volta à visita na primeira pessoa,
// com o Soneca a fazer a vida dele sozinho.
import * as THREE from 'three'

const q = new URLSearchParams(location.search)
export const SOU_SONECA = !q.has('visita') && !q.has('soneca')

export const JOGADOR = {
  /** a cabeça de quem joga (os NPCs olham para aqui, esperam por ele e as portas não se fecham em cima dele) */
  pos: new THREE.Vector3(),
  /** os pés: no chão (x, z) */
  corpo: new THREE.Vector2(),
  /** velocidade dos pés (m/s, no chão) */
  vel: new THREE.Vector2(),
  /** os olhos acima do chão (sentado ficam mais baixos) e a cabeça em relação aos pés (sentado fica para trás) */
  olhos: 1.62,
  desvio: new THREE.Vector2(),
  /** o Soneca anda sozinho (a sentar-se, ou mandado para o quarto): as teclas não mexem os pés */
  auto: false,
  /** há uma tecla (ou o joystick) de andar carregada */
  querAndar: false,
  /** câmara nos olhos (o corpo não se desenha) */
  primeira: !SOU_SONECA,
  /** a câmara ficou tão perto da cabeça (parede atrás) que o corpo se esconde */
  colado: false,
  /** para onde o corpo do Soneca está virado (rad; a frente é sin, cos) */
  yawCorpo: 0,
  /** para onde a câmara olha (rad; a frente é -sin, -cos) */
  yaw: 0,
  pitch: 0,
  /** quão pedrado está (0..1): sobe com as passas na ganza, desce com o tempo e muito depressa a dormir */
  moca: 0,
  /** a câmara aos solavancos (0..1): o Soneca a tossir */
  abanao: 0,
  /** a câmara a tremer de um soco (0..1, desce sozinho) */
  tremor: 0,
  /** a altura do chão debaixo dos pés */
  pe: 0,
  // --- à porrada (luta.ts) ---
  /** leva os pés (e a câmara, se yawCam) para aqui de uma vez */
  teleporte: null as THREE.Vector2 | null,
  yawCam: null as number | null,
  /** multiplica a velocidade a andar (a defender anda-se devagar; parado entre rondas) */
  passo: 1,
  /** empurrão (m/s, no chão): esquivas, avançar com o soco, ser atirado para trás; vai-se gastando */
  empurrao: new THREE.Vector2(),
  /** não sai deste círculo */
  arena: null as { x: number; z: number; r: number } | null,
  /** a câmara roda sozinha para ter isto à frente (o adversário) */
  alvoCam: null as THREE.Vector3 | null,
  /** para onde as teclas mandam andar (no chão, no mundo; comprimento 0 a 1) */
  direcao: new THREE.Vector2(),
}

if (import.meta.env.DEV) (window as unknown as { __jogador: typeof JOGADOR }).__jogador = JOGADOR
