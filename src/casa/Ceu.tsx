// O céu e as luzes, ao ritmo do relógio da Residência (tempo.ts): o sol nasce, sobe e põe-se (quente de manhã cedo e
// ao fim da tarde), de noite fica uma lua azulada no lugar dele (a mesma luz, com as mesmas sombras), o céu escurece
// para um azul-noite com estrelas, as luzes de cada divisão acendem-se a sério, os dois candeeiros da rua deitam o seu
// cone quente (e o do pátio, nas traseiras, acende-se com eles) e as janelas brilham vistas de fora (as da casa e as do vizinho de cima, que se vai deitando).
// Tudo muda por uniformes e propriedades das luzes, sem mexer em geometria; nenhuma luz nova faz sombra.
import { Sky } from '@react-three/drei'
import type { Sky as SkyImpl } from 'three-stdlib'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ABERTURAS, DIVISOES, divisaoEm } from './planta'
import { FACE, PASSEIO } from './rua'
import { hora } from './tempo'
import { SOMBRA } from './desempenho'

const sm = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp

/** o sol nasce e põe-se a estas horas (o ano inteiro: é uma república, não um observatório) */
const NASCER = 6.6
const POR = 19.4
/** a distância da luz ao centro (a mesma de antes: [20, 26, 14]), para o retângulo das sombras não mudar */
const DIST = Math.hypot(20, 26, 14)
/** de onde vem a lua: da frente e um bocadinho da esquerda, para a fachada da rua ficar à vista */
const LUA = new THREE.Vector3(-0.38, 0.72, 0.58).normalize()

/** o sol a esta hora: direção (para onde está) e quanto está acima do horizonte (seno da altura) */
function sol(h: number, dir: THREE.Vector3) {
  const dia = POR - NASCER
  // de dia vai de 0 (nascer) a π (pôr); de noite continua de π a 2π, por baixo
  const a = h >= NASCER && h <= POR ? ((h - NASCER) / dia) * Math.PI : Math.PI + ((((h - POR) % 24) + 24) % 24 / (24 - dia)) * Math.PI
  const alt = Math.sin(a) * 0.95
  // ao meio-dia vem da frente à direita (como a luz de sempre); de manhã mais da esquerda, à tarde mais de trás
  const az = THREE.MathUtils.degToRad(55) + (a - Math.PI / 2) * 0.85
  const c = Math.cos(alt)
  dir.set(Math.sin(az) * c, Math.sin(alt), Math.cos(az) * c).normalize()
  return dir.y
}

/** as cores das horas */
const C = {
  solDia: new THREE.Color('#fff3e0'),
  solBaixo: new THREE.Color('#ffa65c'),
  lua: new THREE.Color('#a9bcf0'),
  ceuDia: new THREE.Color('#eef2f6'),
  ceuDourado: new THREE.Color('#f5c7a0'),
  ceuNoite: new THREE.Color('#4a5f96'),
  chaoDia: new THREE.Color('#a39276'),
  chaoNoite: new THREE.Color('#363645'),
  casa: new THREE.Color('#ffe6c4'),
  casaNoite: new THREE.Color('#ffd7a3'),
}

// ---------- o céu de noite: uma cúpula por cima do Sky, com o azul-noite, as estrelas e a lua ----------
const VERT_NOITE = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vDir = p.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * p;
  gl_Position.z = gl_Position.w; // lá ao fundo, atrás de tudo
}`
const FRAG_NOITE = /* glsl */ `
uniform float noite;
uniform float t;
uniform vec3 lua;
varying vec3 vDir;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  // do horizonte (um azul mais claro, a luz da cidade) para o zénite quase preto
  vec3 hor = vec3(0.13, 0.17, 0.30);
  vec3 zen = vec3(0.015, 0.03, 0.09);
  vec3 cor = mix(hor, zen, smoothstep(-0.02, 0.55, y));
  // estrelas: uma por célula, poucas, a cintilar; somem perto do horizonte
  vec3 p = d * 170.0;
  vec3 cel = floor(p);
  float h = hash(cel);
  if (h > 0.985) {
    float r = length(fract(p) - 0.5);
    float brilho = smoothstep(0.32, 0.0, r) * (0.55 + 0.45 * sin(t * (1.5 + h * 3.0) + h * 40.0));
    cor += vec3(0.85, 0.9, 1.0) * brilho * smoothstep(0.05, 0.35, y) * (h - 0.985) * 66.0;
  }
  // a lua: o disco e um halo à volta
  float k = dot(d, lua);
  cor += vec3(0.95, 0.96, 1.0) * smoothstep(0.99955, 0.9997, k);
  cor += vec3(0.25, 0.3, 0.45) * pow(max(k, 0.0), 180.0) * 0.6;
  gl_FragColor = vec4(cor, noite);
}`

function CeuDeNoite({ mat }: { mat: THREE.ShaderMaterial }) {
  const m = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => m.current?.position.copy(camera.position))
  return (
    <mesh ref={m} material={mat} frustumCulled={false} renderOrder={-1}>
      <sphereGeometry args={[150, 32, 16]} />
    </mesh>
  )
}

// ---------- os candeeiros da rua ----------
/** onde estão (no passeio, encostados à fachada): entre a marquise e a porta da rua, e entre o portão do pátio e o
 *  da garagem; o braço e a lanterna vêm para a rua */
const CANDEEIROS = [
  { x: 2.62, z: FACE + 0.22 },
  { x: 12.36, z: FACE + 0.22 },
]
const ALTURA = 4.3
const BRACO = 0.85
/** as colisões dos postes (formato de COLISOES_MOVEIS) */
export const COLISOES_CANDEEIROS = CANDEEIROS.map(({ x, z }) => [x - 0.08, z - 0.08, x + 0.08, z + 0.08] as const)

const VERT_CONE = /* glsl */ `
varying float vY;
varying vec3 vN;
varying vec3 vV;
void main() {
  vY = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`
// o cone de luz: mais forte em cima, a desvanecer para o chão e nas bordas (de perfil quase não se vê)
const FRAG_CONE = /* glsl */ `
uniform float noite;
varying float vY;
varying vec3 vN;
varying vec3 vV;
void main() {
  float borda = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float a = noite * 0.16 * borda * smoothstep(0.0, 0.9, vY) * (0.35 + 0.65 * vY);
  gl_FragColor = vec4(1.0, 0.78, 0.46, a);
}`

function Candeeiro({ x, z, luz, cone, vidro }: { x: number; z: number; luz: (l: THREE.SpotLight | null) => void; cone: THREE.ShaderMaterial; vidro: THREE.MeshStandardMaterial }) {
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f3432', roughness: 0.55, metalness: 0.6 }), [])
  const alvo = useMemo(() => new THREE.Object3D(), [])
  const y0 = PASSEIO
  const cabeca: [number, number, number] = [x, y0 + ALTURA - 0.12, z + BRACO]
  const chao = y0 - cabeca[1]
  return (
    <group>
      {/* o poste, com a base mais grossa, e o braço curvo para a rua */}
      <mesh position={[x, y0 + 0.35, z]} material={metal} castShadow>
        <cylinderGeometry args={[0.075, 0.095, 0.7, 12]} />
      </mesh>
      <mesh position={[x, y0 + ALTURA / 2, z]} material={metal} castShadow>
        <cylinderGeometry args={[0.045, 0.06, ALTURA, 10]} />
      </mesh>
      <mesh position={[x, y0 + ALTURA + 0.02, z + BRACO / 2]} rotation-x={Math.PI / 2} material={metal}>
        <cylinderGeometry args={[0.025, 0.025, BRACO, 8]} />
      </mesh>
      <mesh position={[x, y0 + ALTURA - 0.25, z + 0.18]} rotation-x={-Math.PI / 4} material={metal}>
        <cylinderGeometry args={[0.018, 0.018, 0.55, 6]} />
      </mesh>
      {/* a lanterna: tampa, vidro aceso e o fundo */}
      <mesh position={[x, y0 + ALTURA - 0.0, z + BRACO]} material={metal}>
        <cylinderGeometry args={[0.04, 0.2, 0.1, 6]} />
      </mesh>
      <mesh position={[cabeca[0], cabeca[1] - 0.02, cabeca[2]]} material={vidro}>
        <cylinderGeometry args={[0.15, 0.1, 0.22, 6]} />
      </mesh>
      <mesh position={[x, cabeca[1] - 0.15, z + BRACO]} material={metal}>
        <cylinderGeometry args={[0.1, 0.06, 0.05, 6]} />
      </mesh>
      <spotLight
        ref={(l) => {
          if (l) {
            l.target = alvo
            alvo.position.set(cabeca[0], y0, cabeca[2] + 0.5)
            alvo.updateMatrixWorld()
          }
          luz(l)
        }}
        position={[cabeca[0], cabeca[1] - 0.1, cabeca[2]]}
        intensity={0}
        color="#ffc27a"
        angle={0.92}
        penumbra={0.75}
        distance={13}
        decay={1.3}
      />
      <primitive object={alvo} />
      {/* o cone de luz que se vê no ar (aberto, sem tampas) */}
      <mesh position={[cabeca[0], cabeca[1] + chao / 2 - 0.1, cabeca[2] + 0.25]} rotation-x={-0.11} material={cone} renderOrder={2}>
        <cylinderGeometry args={[0.12, 2.7, -chao, 24, 1, true]} />
      </mesh>
    </group>
  )
}

// ---------- o candeeiro de parede do pátio (nas traseiras, entre as janelas do corredor e do quarto) ----------
const PATIO: [number, number, number] = [6.6, 2.25, 0.57]

function CandeeiroPatio({ luz, vidro }: { luz: (l: THREE.PointLight | null) => void; vidro: THREE.MeshStandardMaterial }) {
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f3432', roughness: 0.55, metalness: 0.6 }), [])
  const [x, y, z] = PATIO
  return (
    <group>
      <mesh position={[x, y + 0.02, z - 0.015]} material={metal}>
        <boxGeometry args={[0.12, 0.2, 0.03]} />
      </mesh>
      <mesh position={[x, y + 0.08, z - 0.07]} material={metal}>
        <boxGeometry args={[0.16, 0.025, 0.13]} />
      </mesh>
      <mesh position={[x, y - 0.02, z - 0.07]} material={vidro}>
        <boxGeometry args={[0.11, 0.17, 0.09]} />
      </mesh>
      <pointLight ref={luz} position={[x, y - 0.05, z - 0.25]} intensity={0} color="#ffc68a" distance={9} decay={1.3} />
    </group>
  )
}

// ---------- as janelas acesas, vistas de fora ----------
/** um cortinado quente: mais claro ao meio, com pregas */
function texturaCortinado() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 70, 6, 64, 70, 92)
  g.addColorStop(0, 'rgba(255,226,170,1)')
  g.addColorStop(0.55, 'rgba(255,186,110,0.85)')
  g.addColorStop(1, 'rgba(200,110,50,0.55)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 128; i += 2) {
    const k = 0.5 + 0.5 * Math.sin(i * 0.42)
    x.fillStyle = `rgba(90,40,10,${0.08 + 0.14 * k})`
    x.fillRect(i, 0, 2, 128)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

interface Janela {
  pos: [number, number, number]
  rot: number
  w: number
  h: number
  /** a que horas se apaga (o vizinho vai-se deitar); a casa fica acesa até de manhã */
  apaga?: number
}
/** as janelas da casa (planta.ts): um retângulo aceso logo por dentro do vidro, virado para fora */
const JANELAS_CASA: Janela[] = ABERTURAS.filter((a) => a.tipo === 'janela').map((a) => {
  const meio = a.de + a.larg / 2
  // de que lado fica a divisão (o outro é a rua ou o pátio)
  const d = a.o === 'h' ? divisaoEm(meio, a.em + 0.3) : divisaoEm(a.em + 0.3, meio)
  const dentro = d && !d.exterior ? 1 : -1
  const off = 0.15 * dentro
  return a.o === 'h'
    ? { pos: [meio, 1.55, a.em + off], rot: dentro > 0 ? Math.PI : 0, w: a.larg, h: 1.1 }
    : { pos: [a.em + off, 1.55, meio], rot: dentro > 0 ? -Math.PI / 2 : Math.PI / 2, w: a.larg, h: 1.1 }
})
/** as do vizinho de cima (as JanelaEstore de Vizinho.tsx: o vidro que fica por baixo do estore) */
const JANELAS_VIZINHO: Janela[] = (
  [
    [4.8, 3.65, 10.02, 0, 1.2, 0.82, 23.6],
    [8.6, 3.65, 10.02, 0, 1.2, 0.88, 1.2],
    [1.79, 3.65, 8.8, -Math.PI / 2, 1.0, 0.6, 0.4],
    [3.8, 3.65, 0.59, Math.PI, 1.2, 0.5, 22.8],
    [8.2, 3.65, 0.59, Math.PI, 1.2, 0.7, 2.0],
  ] as const
).map(([x, y, z, r, larg, fecha, apaga]) => {
  const h = 1.1 * (1 - fecha) - 0.02
  const fx = Math.sin(r) * 0.02
  const fz = Math.cos(r) * 0.02
  return { pos: [x + fx, y + h / 2 + 0.01, z + fz], rot: r, w: larg - 0.02, h, apaga }
})

// ---------- tudo junto ----------
export function Ceu() {
  const sky = useRef<SkyImpl>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const dir = useRef<THREE.DirectionalLight>(null)
  const casas = useRef<(THREE.PointLight | null)[]>([])
  const ruas = useRef<(THREE.SpotLight | null)[]>([])
  const patio = useRef<THREE.PointLight | null>(null)
  const posSol = useMemo(() => new THREE.Vector3(30, 40, 20), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const divisoes = useMemo(() => DIVISOES.filter((d) => !d.exterior), [])
  const m = useMemo(() => {
    const noite = new THREE.ShaderMaterial({ vertexShader: VERT_NOITE, fragmentShader: FRAG_NOITE, uniforms: { noite: { value: 0 }, t: { value: 0 }, lua: { value: LUA.clone() } }, transparent: true, depthWrite: false, side: THREE.BackSide })
    const cone = new THREE.ShaderMaterial({ vertexShader: VERT_CONE, fragmentShader: FRAG_CONE, uniforms: { noite: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    const vidro = new THREE.MeshStandardMaterial({ color: '#f7ecd8', roughness: 0.3, emissive: '#ffc27a', emissiveIntensity: 0 })
    const cortinado = texturaCortinado()
    // (a cor acima de 1 puxa o brilho: vista de fora, através do vidro e das portadas, tem de se ver acesa)
    const janela = new THREE.MeshBasicMaterial({ map: cortinado, color: new THREE.Color(1.7, 1.45, 1.2), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
    const vizinho = JANELAS_VIZINHO.map(() => new THREE.MeshBasicMaterial({ map: cortinado, color: '#ffe1b0', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }))
    return { noite, cone, vidro, janela, vizinho }
  }, [])
  const janelas = useRef<THREE.Group>(null)
  const ultimo = useRef(-1)

  useFrame(({ clock }) => {
    const h = hora()
    m.noite.uniforms.t.value = clock.elapsedTime
    // (a hora anda um minuto de jogo por segundo: chega mexer nas luzes umas 20 vezes por segundo)
    if (Math.abs(h - ultimo.current) < 0.003) return
    ultimo.current = h
    const y = sol(h, v)
    /** 1 de dia, 0 de noite */
    const dia = sm(y, -0.1, 0.16)
    /** o sol baixinho: as horas douradas */
    const dourado = dia * (1 - sm(y, 0.06, 0.42))
    const noite = 1 - sm(y, -0.16, 0.02)

    // o sol (ou a lua, de noite): a mesma luz, com as mesmas sombras
    const L = dir.current
    if (L) {
      if (y > -0.04) {
        L.position.copy(v).multiplyScalar(DIST)
        L.color.copy(C.solDia).lerp(C.solBaixo, dourado)
        L.intensity = 2.2 * sm(y, -0.02, 0.22)
      } else {
        L.position.copy(LUA).multiplyScalar(DIST)
        L.color.copy(C.lua)
        // (a lua começa do zero, para não se ver a luz a saltar de sítio)
        L.intensity = 0.8 * (1 - sm(y, -0.22, -0.04))
      }
    }
    // o céu: o do Sky com o sol onde está (mais avermelhado ao nascer e ao pôr); por cima, a noite
    const s = sky.current?.material as THREE.ShaderMaterial | undefined
    if (s) {
      s.uniforms.sunPosition.value.copy(v)
      s.uniforms.turbidity.value = lerp(6, 9, dourado)
      s.uniforms.rayleigh.value = lerp(1.2, 2.6, dourado)
      s.uniforms.mieCoefficient.value = lerp(0.005, 0.012, dourado)
    }
    if (sky.current) sky.current.visible = noite < 0.995
    m.noite.uniforms.noite.value = noite
    // a luz do céu e do chão (é a que chega a todo o lado, até dentro de casa)
    const H = hemi.current
    if (H) {
      H.color.copy(C.ceuNoite).lerp(C.ceuDia, dia).lerp(C.ceuDourado, dourado * 0.55)
      H.groundColor.copy(C.chaoNoite).lerp(C.chaoDia, dia)
      H.intensity = lerp(0.78, 1.15, dia)
    }
    // as luzes de dentro: discretas de dia, acesas a sério à noite
    const acesas = 1 - dia
    casas.current.forEach((p, i) => {
      if (!p) return
      const d = divisoes[i]
      const [, , w, hh] = d.rects[0]
      p.intensity = lerp(0.75, 1.9, acesas)
      p.distance = Math.max(w, hh) * lerp(1.8, 2.3, acesas)
      p.color.copy(C.casa).lerp(C.casaNoite, acesas)
    })
    // os candeeiros da rua acendem-se ao fim da tarde e apagam-se de manhã
    const rua = 1 - sm(y, -0.06, 0.08)
    ruas.current.forEach((l) => l && (l.intensity = 34 * rua))
    if (patio.current) patio.current.intensity = 5 * rua
    m.cone.uniforms.noite.value = rua
    m.vidro.emissiveIntensity = 2.6 * rua
    // as janelas acesas
    const brilho = sm(acesas, 0.25, 0.9)
    m.janela.opacity = 0.9 * brilho
    m.vizinho.forEach((x, i) => {
      const a = JANELAS_VIZINHO[i].apaga!
      // acesa ao fim do dia até à hora de se deitar (a contar a partir das 18h, para passar da meia-noite)
      const acordado = (h - 18 + 24) % 24 < (a - 18 + 24) % 24
      x.opacity = 0.5 * brilho * (acordado ? 1 : 0)
    })
    if (janelas.current) janelas.current.visible = brilho > 0.01
  })

  return (
    <>
      <Sky ref={sky} sunPosition={posSol} turbidity={6} rayleigh={1.2} />
      <CeuDeNoite mat={m.noite} />
      <hemisphereLight ref={hemi} args={['#eef2f6', '#a39276', 1.15]} />
      <directionalLight ref={dir} position={[20, 26, 14]} intensity={2.2} color="#fff3e0" castShadow shadow-mapSize={[SOMBRA, SOMBRA]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-14, 14, 12, -12, 1, 70]} />
      </directionalLight>
      {/* luz de teto em cada divisão (quente, sem sombras) */}
      {divisoes.map((d, i) => {
        const [x, y, w, h] = d.rects[0]
        return <pointLight key={d.id} ref={(l) => void (casas.current[i] = l)} position={[x + w / 2, 1.9, y + h / 2]} intensity={1.1} distance={Math.max(w, h) * 1.8} decay={1.2} color="#ffe6c4" />
      })}
      {CANDEEIROS.map((c, i) => (
        <Candeeiro key={i} x={c.x} z={c.z} luz={(l) => void (ruas.current[i] = l)} cone={m.cone} vidro={m.vidro} />
      ))}
      {/* (desenhadas antes dos vidros, que estão à frente delas e escrevem a profundidade) */}
      <CandeeiroPatio luz={(l) => void (patio.current = l)} vidro={m.vidro} />
      <group ref={janelas} visible={false}>
        {JANELAS_CASA.map((j, i) => (
          <mesh key={i} position={j.pos} rotation-y={j.rot} material={m.janela} renderOrder={-0.5}>
            <planeGeometry args={[j.w, j.h]} />
          </mesh>
        ))}
        {JANELAS_VIZINHO.map((j, i) => (
          <mesh key={`v${i}`} position={j.pos} rotation-y={j.rot} material={m.vizinho[i]} renderOrder={-0.5}>
            <planeGeometry args={[j.w, j.h]} />
          </mesh>
        ))}
      </group>
    </>
  )
}
