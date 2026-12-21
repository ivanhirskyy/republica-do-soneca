// A câmara de vigilância da garagem (o Personaije instalou uma a sério): câmara IP branca de parede, com suporte,
// pala, lente escura, antena do wi-fi e um LED a piscar, no canto alto ao pé do portão, virada para o sofá e a mesinha.
// O que ela vê vai para uma textura (CCTV.textura) que o centro de controlo do quarto da mãe mostra em direto:
// 256×144, 7 imagens por segundo, quase a preto e branco puxado ao verde, com grão, linhas e vinheta, e por cima
// "CAM 01 GARAGEM", a data e a hora. Só se desenha quando alguém está a olhar para os monitores (CCTV.ver, posto pelo
// CentroControlo): o Personaije, esse, "vê" sempre (confronto.ts). Com o fumo na garagem (Hotbox) a imagem fica turva.
// Tem zoom digital: sem ninguém mostra o sofá e a mesinha; com o Soneca na garagem vai-lhe atrás devagar e fecha o
// plano (e abre-o para caber o Personaije quando vem discutir), aos solavancos das 7 imagens por segundo.
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { OUTRAS_VISTAS } from '../three/Personagem'
import { MOVEL } from './estatico'
import { HOTBOX } from './Hotbox'
import { paraCCTV } from './corpoSoneca'
import { FRENTE_SOFA } from './confronto'
import { VIDA } from './npc'
import { divisaoEm } from './planta'
import { mat } from './pecas'
import { dataJogo } from './tempo'

/** a lente e o ponto para onde olha (o sofá do Soneca e a mesinha) */
export const CAM_POS = new THREE.Vector3(12.2, 2.0, 9.2)
const ALVO = new THREE.Vector3(14.75, 0.8, 5.4)
/** o zoom (campo de visão vertical, graus): o plano geral do sofá, o mais fechado e o mais aberto, e quanto pode
 *  virar do ALVO (rad) */
const FOV_GERAL = 34
const FOV_PERTO = 18
const FOV_ABERTO = 44
const VIRA_MAX = 0.42
/** quão depressa o zoom vai atrás de quem lá está (1/s) */
const SEGUE = 1.1
/** a imagem da câmara e a final (o dobro, para as letras se lerem) */
const W = 256
const H = 144
const WF = 512
const HF = 288
const FPS = 7

const cena = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType })
const final = new THREE.WebGLRenderTarget(WF, HF, { depthBuffer: false })
final.texture.generateMipmaps = false

export const CCTV = {
  /** o vídeo da câmara (para os monitores; valores já prontos para o ecrã, sem tone mapping) */
  textura: final.texture,
  /** alguém está a ver os monitores: vale a pena desenhar */
  ver: false,
}

const DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
const d2 = (n: number) => String(n).padStart(2, '0')

/** o texto por cima da imagem: câmara, data e hora (as do relógio da Residência, tempo.ts; os segundos são os de
 *  verdade, para o relógio não andar a rodar), REC a piscar */
function letreiro() {
  const c = document.createElement('canvas')
  c.width = WF
  c.height = HF
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  const escrever = (texto: string, px: number, py: number, alinha: CanvasTextAlign, cor = '#f2f2f2') => {
    x.textAlign = alinha
    x.lineWidth = 4
    x.strokeStyle = 'rgba(0,0,0,0.85)'
    x.strokeText(texto, px, py)
    x.fillStyle = cor
    x.fillText(texto, px, py)
  }
  const desenhar = (agora: Date, seg: number) => {
    x.clearRect(0, 0, WF, HF)
    x.font = 'bold 19px "Courier New", monospace'
    x.textBaseline = 'top'
    escrever('CAM 01  GARAGEM', 14, 12, 'left')
    const data = `${d2(agora.getDate())}-${d2(agora.getMonth() + 1)}-${agora.getFullYear()} ${DIAS[agora.getDay()]}`
    escrever(data, WF - 14, 12, 'right')
    escrever(`${d2(agora.getHours())}:${d2(agora.getMinutes())}:${d2(seg)}`, WF - 14, 34, 'right')
    x.textBaseline = 'bottom'
    x.font = 'bold 16px "Courier New", monospace'
    if (seg % 2 === 0) {
      x.fillStyle = '#e02020'
      x.beginPath()
      x.arc(22, HF - 22, 6, 0, 7)
      x.fill()
    }
    escrever('REC', 34, HF - 13, 'left')
    escrever('VIGILÂNCIA POPULAR · 7 FPS', WF - 14, HF - 13, 'right', '#cfe8cf')
    tex.needsUpdate = true
  }
  return { tex, desenhar }
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`
// aspeto de CCTV: um nada de barril, quase sem cor e puxado ao verde, contraste, grão, linhas, vinheta e o texto
const FRAG = /* glsl */ `
uniform sampler2D tCena;
uniform sampler2D tTexto;
uniform float uT;
uniform float uExpo;
varying vec2 vUv;
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = vUv - 0.5;
  vec2 uv = 0.5 + c * (1.0 - 0.07 * dot(c, c));
  vec3 cor = texture2D(tCena, uv).rgb * uExpo;
  cor = cor / (1.0 + cor);
  cor = pow(cor, vec3(1.0 / 2.2));
  float l = dot(cor, vec3(0.299, 0.587, 0.114));
  vec3 g = mix(vec3(l), cor, 0.15) * vec3(0.86, 1.0, 0.84);
  g = (g - 0.45) * 1.3 + 0.45;
  g += (rnd(floor(vUv * vec2(${W}.0, ${H}.0)) + uT) - 0.5) * 0.1;
  g *= 0.93 + 0.07 * sin(vUv.y * ${HF}.0 * 3.14159);
  g *= 1.0 - 1.1 * dot(c, c);
  vec4 t = texture2D(tTexto, vUv);
  g = mix(g, t.rgb, t.a);
  // (a textura guarda valores lineares: o ecrã volta a pô-los em sRGB)
  gl_FragColor = vec4(pow(clamp(g, 0.0, 1.0), vec3(2.2)), 1.0);
}`

/** a câmara e o suporte, no mundo */
export function CameraGaragem() {
  const led = useRef<THREE.MeshBasicMaterial>(null)
  const texto = useMemo(() => letreiro(), [])
  const olho = useMemo(() => {
    const c = new THREE.PerspectiveCamera(FOV_GERAL, W / H, 0.05, 40)
    c.position.copy(CAM_POS)
    c.lookAt(ALVO)
    c.updateMatrixWorld()
    return c
  }, [])
  const pos = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { tCena: { value: cena.texture }, tTexto: { value: texto.tex }, uT: { value: 0 }, uExpo: { value: 1.05 } },
      depthTest: false,
      depthWrite: false,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)
    quad.frustumCulled = false
    const s = new THREE.Scene()
    s.add(quad)
    return { m, s, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }
  }, [texto])
  const relogio = useRef({ acc: 1, seg: -1 })
  /** para onde a câmara olha agora (desliza para o alvo) e o zoom */
  const mira = useRef({ p: ALVO.clone(), fov: FOV_GERAL, quer: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() })
  const glRef = useRef<THREE.WebGLRenderer | null>(null)
  // (para os testes: ver a imagem da câmara sem ir ao quarto da mãe)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __cctv: unknown }
    w.__cctv = {
      forcar: false,
      ler: () => {
        const gl = glRef.current
        if (!gl) return ''
        const px = new Uint8Array(WF * HF * 4)
        gl.readRenderTargetPixels(final, 0, 0, WF, HF, px)
        const c = document.createElement('canvas')
        c.width = WF
        c.height = HF
        const x = c.getContext('2d')!
        const img = x.createImageData(WF, HF)
        for (let y = 0; y < HF; y++)
          for (let i = 0; i < WF * 4; i++) {
            const v = px[(HF - 1 - y) * WF * 4 + i]
            img.data[y * WF * 4 + i] = i % 4 === 3 ? 255 : Math.round(255 * Math.pow(v / 255, 1 / 2.2))
          }
        x.putImageData(img, 0, 0)
        return c.toDataURL('image/png')
      },
    }
  }, [])
  useEffect(
    () => () => {
      OUTRAS_VISTAS.delete(olho)
      CCTV.ver = false
    },
    [olho],
  )

  useFrame((st, dt) => {
    // o LED pisca (azul: a gravar)
    if (led.current) led.current.color.setStyle(Math.floor(st.clock.elapsedTime * 1.6) % 2 ? '#1a2a40' : '#3aa0ff')
    // quem está à vista da câmara também se desenha (e faz a pose) quando alguém vê o monitor
    const ver = CCTV.ver || (import.meta.env.DEV && (window as unknown as { __cctv?: { forcar: boolean } }).__cctv?.forcar)
    if (ver) OUTRAS_VISTAS.add(olho)
    else OUTRAS_VISTAS.delete(olho)
    const r = relogio.current
    r.acc += dt
    if (!ver || r.acc < 1 / FPS) return
    const passo = r.acc
    r.acc = 0
    glRef.current = st.gl
    // o zoom digital: no Soneca, se estiver na garagem (sentado, ao peito; de pé, um pouco mais acima), e no meio dos
    // dois quando o Personaije veio discutir; sem ninguém, o plano geral
    const m = mira.current
    const so = VIDA.soneca
    const naGaragem = divisaoEm(so.x, so.z)?.id === 'garagem'
    let fov = FOV_GERAL
    if (naGaragem) {
      // o plano tem esta altura (m) onde ele está: sentado, do sofá ao teto; de pé, o corpo todo com folga
      const sentado = so.modo === 'garagem'
      m.quer.set(so.x, sentado ? 0.95 : 1.0, so.z)
      const alto = sentado ? 1.75 : 2.4
      fov = THREE.MathUtils.radToDeg(2 * Math.atan(alto / 2 / m.quer.distanceTo(CAM_POS)))
      if (VIDA.personaije.modo === 'garagem') {
        // os dois no plano: o meio deles, e o ângulo entre eles visto da câmara (na horizontal), com margem
        m.a.set(FRENTE_SOFA.x, 1.0, FRENTE_SOFA.z)
        m.quer.lerp(m.a, 0.5)
        const sep = m.a.sub(CAM_POS).angleTo(m.b.set(so.x, 1.0, so.z).sub(CAM_POS))
        const vert = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan((sep + 0.45) / 2) / (W / H)))
        fov = Math.max(vert, THREE.MathUtils.radToDeg(2 * Math.atan(2.5 / 2 / m.quer.distanceTo(CAM_POS))))
      }
      fov = THREE.MathUtils.clamp(fov, FOV_PERTO, FOV_ABERTO)
      // (não vira mais do que o suporte deixa)
      m.a.copy(ALVO).sub(CAM_POS).normalize()
      m.b.copy(m.quer).sub(CAM_POS)
      const longe = m.b.length()
      m.b.divideScalar(longe)
      const desvio = m.a.angleTo(m.b)
      if (desvio > VIRA_MAX) m.quer.copy(CAM_POS).addScaledVector(m.a.lerp(m.b, VIRA_MAX / desvio).normalize(), longe)
    } else m.quer.copy(ALVO)
    const k = 1 - Math.exp(-SEGUE * passo)
    m.p.lerp(m.quer, k)
    m.fov += (fov - m.fov) * k
    olho.lookAt(m.p)
    if (Math.abs(olho.fov - m.fov) > 0.01) {
      olho.fov = m.fov
      olho.updateProjectionMatrix()
    }
    olho.updateMatrixWorld()
    const seg = new Date().getSeconds()
    if (seg !== r.seg) {
      r.seg = seg
      texto.desenhar(dataJogo(), seg)
    }
    const gl = st.gl
    const antes = gl.getRenderTarget()
    // o nevoeiro do hotbox é o de quem está lá dentro (a câmara está sempre)
    const fog = st.scene.fog as THREE.FogExp2 | null
    const dens = fog?.density ?? 0
    if (fog) fog.density = 0.36 * Math.min(1.4, HOTBOX.nivel)
    gl.setRenderTarget(cena)
    // (na primeira pessoa o corpo do Soneca não se desenha para quem joga, mas a câmara vê-o)
    paraCCTV(() => gl.render(st.scene, olho))
    if (fog) fog.density = dens
    pos.m.uniforms.uT.value = (pos.m.uniforms.uT.value + 1.618) % 100
    gl.setRenderTarget(final)
    gl.render(pos.s, pos.cam)
    gl.setRenderTarget(antes)
  })

  // o corpo vai ao longo de -z (para onde a lente olha), como a câmara de three
  const q = useMemo(() => olho.quaternion.clone(), [olho])
  const branco = mat('#f1f1ee', 0.35)
  const preto = mat('#121314', 0.25)
  // o braço: da placa na parede (x da face de dentro da parede do pátio) até por baixo do corpo
  const braco = useMemo(() => {
    const de = new THREE.Vector3(12.03, 1.98, 9.27)
    const ate = new THREE.Vector3(0, -0.045, 0.07).applyQuaternion(q).add(CAM_POS)
    const d = ate.clone().sub(de)
    return { meio: de.clone().add(ate).multiplyScalar(0.5), comp: d.length(), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), de, ate }
  }, [q])
  const cabo = useMemo(() => {
    const curva = new THREE.CatmullRomCurve3([braco.de.clone().add(new THREE.Vector3(0.012, -0.03, 0)), new THREE.Vector3(12.025, 1.6, 9.33), new THREE.Vector3(12.025, 0.4, 9.36), new THREE.Vector3(12.03, 0.3, 9.2)])
    return new THREE.TubeGeometry(curva, 24, 0.0035, 5)
  }, [braco])

  return (
    <group>
      {/* placa na parede e braço articulado */}
      <mesh position={[12.02, 1.98, 9.27]} rotation-z={Math.PI / 2} material={branco}>
        <cylinderGeometry args={[0.045, 0.045, 0.018, 20]} />
      </mesh>
      <mesh position={braco.meio} quaternion={braco.q} material={branco}>
        <cylinderGeometry args={[0.011, 0.013, braco.comp, 10]} />
      </mesh>
      <mesh position={braco.ate} material={branco}>
        <sphereGeometry args={[0.019, 12, 8]} />
      </mesh>
      <mesh geometry={cabo} material={mat('#e8e8e4', 0.6)} />
      {/* tomada com o transformador, ao fundo do cabo */}
      <mesh position={[12.025, 0.3, 9.2]} material={branco}>
        <boxGeometry args={[0.03, 0.08, 0.08]} />
      </mesh>
      <mesh position={[12.05, 0.3, 9.2]} material={mat('#2a2a2a', 0.5)}>
        <boxGeometry args={[0.03, 0.05, 0.04]} />
      </mesh>
      <group position={CAM_POS} quaternion={q}>
        {/* corpo (bala) */}
        <mesh position-z={0.085} rotation-x={Math.PI / 2} material={branco}>
          <cylinderGeometry args={[0.036, 0.04, 0.16, 20]} />
        </mesh>
        <mesh position-z={0.165} rotation-x={Math.PI / 2} material={branco}>
          <sphereGeometry args={[0.04, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        {/* pala por cima, a passar à frente */}
        {/* (o cilindro deitado ao longo de z: o arco de cima é o de θ à volta de π) */}
        <mesh position={[0, 0.004, 0.07]} rotation-x={Math.PI / 2} material={mat('#f1f1ee', 0.35, { side: THREE.DoubleSide })}>
          <cylinderGeometry args={[0.048, 0.048, 0.2, 20, 1, true, Math.PI - 1.0, 2.0]} />
        </mesh>
        {/* frente: vidro escuro, lente e os LEDs de infravermelhos */}
        <mesh position-z={0.004} rotation-x={Math.PI / 2} material={preto}>
          <cylinderGeometry args={[0.033, 0.033, 0.008, 20]} />
        </mesh>
        <mesh position-z={-0.002} rotation-x={Math.PI / 2} material={mat('#05070c', 0.05, { metalness: 0.3, clearcoat: 1 })}>
          <cylinderGeometry args={[0.012, 0.014, 0.012, 16]} />
        </mesh>
        <mesh position-z={-0.0085} material={mat('#2b3b66', 0.02, { metalness: 0.6, clearcoat: 1 })}>
          <sphereGeometry args={[0.0075, 12, 8]} />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 0.024, Math.sin(a) * 0.024, -0.001]} material={mat('#3a1414', 0.3)}>
              <sphereGeometry args={[0.0032, 6, 4]} />
            </mesh>
          )
        })}
        {/* o LED, por baixo da lente */}
        <mesh position={[0, -0.0365, 0.003]} userData={MOVEL}>
          <sphereGeometry args={[0.0035, 8, 6]} />
          <meshBasicMaterial ref={led} color="#3aa0ff" toneMapped={false} />
        </mesh>
        {/* antena do wi-fi atrás */}
        <mesh position={[0.028, 0.06, 0.15]} rotation-x={-0.25} material={preto}>
          <cylinderGeometry args={[0.005, 0.006, 0.1, 8]} />
        </mesh>
      </group>
    </group>
  )
}
