// Texturas procedimentais (canvas): pisos e paredes, sem ficheiros de imagem
import * as THREE from 'three'
import type { Piso } from './planta'

function canvas(n: number, f: (c: CanvasRenderingContext2D, n: number) => void) {
  const el = document.createElement('canvas')
  el.width = el.height = n
  f(el.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(el)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** ruído fino para não ficar liso */
function grao(c: CanvasRenderingContext2D, n: number, a: number) {
  const img = c.getImageData(0, 0, n, n)
  for (let i = 0; i < img.data.length; i += 4) {
    const r = (Math.random() - 0.5) * a
    img.data[i] += r
    img.data[i + 1] += r
    img.data[i + 2] += r
  }
  c.putImageData(img, 0, 0)
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** quantos metros cobre cada textura (para a repetição) */
export const METROS: Record<Piso | 'parede' | 'fachada', number> = {
  madeira: 1.6,
  mosaico: 0.9,
  azulejo: 0.6,
  cimento: 2,
  lajeado: 2.4,
  marquise: 0.9,
  tijoleira: 0.9,
  terracota: 0.99,
  granitado: 0.8,
  parede: 2,
  fachada: 2,
}

export function texturas() {
  const madeira = canvas(512, (c, n) => {
    // tábuas de 12 cm em 1,6 m: 13 tábuas, juntas desencontradas
    const t = n / 13
    for (let i = 0; i < 13; i++) {
      // a mesma tábua no fim e no início da coluna, para a textura repetir sem costura
      const off = rnd(0, n)
      let y = 0
      while (y < n) {
        const comp = Math.min(rnd(0.5, 1.0) * n, n - y)
        c.fillStyle = `hsl(${rnd(27, 30)}, ${rnd(46, 52)}%, ${rnd(40, 44)}%)`
        for (const dy of [0, -n]) {
          const y0 = ((y + off) % n) + dy
          c.fillRect(i * t, y0, t, comp)
          if (y0 + comp > n) c.fillRect(i * t, y0 - n, t, comp)
        }
        for (let k = 0; k < 6; k++) {
          c.strokeStyle = `rgba(60,35,15,${rnd(0.05, 0.16)})`
          const x = i * t + rnd(2, t - 2)
          c.beginPath()
          c.moveTo(x, 0)
          c.lineTo(x + rnd(-2, 2), n)
          c.stroke()
        }
        c.fillStyle = 'rgba(40,22,10,0.55)'
        c.fillRect(i * t, (y + off) % n, t, 1.5)
        y += comp
      }
      c.fillStyle = 'rgba(40,22,10,0.5)'
      c.fillRect(i * t, 0, 1.5, n)
    }
    grao(c, n, 10)
  })
  const ladrilho = (cor: () => string, junta: string, k: number, jl: number) =>
    canvas(512, (c, n) => {
      const t = n / k
      c.fillStyle = junta
      c.fillRect(0, 0, n, n)
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
        c.fillStyle = cor()
        c.fillRect(i * t + jl, j * t + jl, t - 2 * jl, t - 2 * jl)
      }
      grao(c, n, 8)
    })
  const mosaico = ladrilho(() => `hsl(${rnd(30, 38)}, ${rnd(18, 26)}%, ${rnd(62, 70)}%)`, '#8d8273', 3, 2)
  const azulejo = ladrilho(() => `hsl(200, ${rnd(8, 14)}%, ${rnd(86, 92)}%)`, '#b9bcbd', 4, 1.5)
  const marquise = ladrilho(() => `hsl(${rnd(10, 18)}, ${rnd(38, 50)}%, ${rnd(40, 48)}%)`, '#5d4436', 3, 2)
  // mosaico cerâmico castanho do quarto (~45 cm), com veios
  const tijoleira = canvas(512, (c, n) => {
    const t = n / 2
    c.fillStyle = '#4a3326'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const g = c.createLinearGradient(i * t, j * t, i * t + t, j * t + t)
      const h = rnd(18, 24)
      g.addColorStop(0, `hsl(${h}, ${rnd(42, 52)}%, ${rnd(30, 36)}%)`)
      g.addColorStop(1, `hsl(${h + 3}, ${rnd(40, 50)}%, ${rnd(36, 42)}%)`)
      c.fillStyle = g
      c.fillRect(i * t + 2, j * t + 2, t - 4, t - 4)
      for (let k = 0; k < 25; k++) {
        c.fillStyle = `rgba(${Math.random() < 0.5 ? '30,15,8' : '180,120,80'},${rnd(0.04, 0.1)})`
        c.beginPath()
        c.ellipse(i * t + rnd(0, t), j * t + rnd(0, t), rnd(10, 50), rnd(3, 12), rnd(0, 3), 0, 7)
        c.fill()
      }
    }
    grao(c, n, 10)
  })
  // pátio: lajes de granito irregulares (opus incertum), em mosaico que repete sem costura
  const lajeado = canvas(512, (c, n) => {
    const pts = Array.from({ length: 36 }, () => [rnd(0, n), rnd(0, n), rnd(58, 72), rnd(4, 9), rnd(28, 45)])
    const img = c.createImageData(n, n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let d1 = 1e9
        let d2 = 1e9
        let k = 0
        for (let i = 0; i < pts.length; i++) {
          let dx = Math.abs(x - pts[i][0])
          let dy = Math.abs(y - pts[i][1])
          if (dx > n / 2) dx = n - dx
          if (dy > n / 2) dy = n - dy
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < d1) {
            d2 = d1
            d1 = d
            k = i
          } else if (d < d2) d2 = d
        }
        const o = (y * n + x) * 4
        let v: number
        if (d2 - d1 < 3.2) v = 112
        else {
          const r = Math.random()
          v = pts[k][2] * 2.2 + (r < 0.08 ? -55 : r > 0.95 ? 30 : (Math.random() - 0.5) * 26)
        }
        img.data[o] = v + 6
        img.data[o + 1] = v + 3
        img.data[o + 2] = v - 2
        img.data[o + 3] = 255
      }
    c.putImageData(img, 0, 0)
  })
  // cozinha: tijoleira de barro (≈33 cm) com juntas claras
  const terracota = canvas(512, (c, n) => {
    const t = n / 3
    c.fillStyle = '#c4b49a'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const g = c.createLinearGradient(i * t, j * t, i * t + t, j * t + t)
        // barro cozido acastanhado (foto cozinha_gavetas): menos vermelho e mais claro do que parecia
        const h = rnd(22, 26)
        g.addColorStop(0, `hsl(${h}, ${rnd(40, 46)}%, ${rnd(49, 53)}%)`)
        g.addColorStop(1, `hsl(${h}, ${rnd(38, 44)}%, ${rnd(45, 49)}%)`)
        c.fillStyle = g
        c.fillRect(i * t + 2, j * t + 2, t - 4, t - 4)
      }
    grao(c, n, 14)
  })
  // garagem: ladrilho granitado de 20 cm, cantos redondos, juntas escuras
  const granitado = canvas(512, (c, n) => {
    const t = n / 4
    c.fillStyle = '#353738'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        c.save()
        c.beginPath()
        c.roundRect(i * t + 6, j * t + 6, t - 12, t - 12, 14)
        c.clip()
        c.fillStyle = `hsl(150, 2%, ${rnd(40, 46)}%)`
        c.fillRect(i * t, j * t, t, t)
        for (let k = 0; k < 900; k++) {
          const r = Math.random()
          c.fillStyle = r < 0.45 ? '#1e1f20' : r < 0.8 ? '#d6d4cc' : '#8c8a84'
          c.fillRect(i * t + rnd(0, t), j * t + rnd(0, t), rnd(1, 3), rnd(1, 3))
        }
        c.restore()
      }
  })
  const cimento = canvas(512, (c, n) => {
    c.fillStyle = '#9a968f'
    c.fillRect(0, 0, n, n)
    for (let k = 0; k < 400; k++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? '60,58,55' : '200,198,190'},${rnd(0.02, 0.06)})`
      c.beginPath()
      c.arc(rnd(0, n), rnd(0, n), rnd(8, 60), 0, 7)
      c.fill()
    }
    grao(c, n, 26)
  })
  const reboco = (base: string, a: number) =>
    canvas(256, (c, n) => {
      c.fillStyle = base
      c.fillRect(0, 0, n, n)
      grao(c, n, a)
    })
  return {
    piso: { madeira, mosaico, azulejo, marquise, lajeado, cimento, tijoleira, terracota, granitado } as Record<Piso, THREE.Texture>,
    parede: reboco('#efdec0', 7),
    paredeGaragem: reboco('#e8e8e3', 12),
    fachada: reboco('#8f97a1', 12),
    relva: canvas(256, (c, n) => {
      c.fillStyle = '#6b6a45'
      c.fillRect(0, 0, n, n)
      for (let k = 0; k < 3000; k++) {
        c.fillStyle = `hsl(${rnd(55, 90)}, ${rnd(20, 40)}%, ${rnd(22, 40)}%)`
        c.fillRect(rnd(0, n), rnd(0, n), 1.5, rnd(2, 5))
      }
    }),
  }
}

/** cópia da textura com a repetição certa para uma superfície de w × h metros */
export function repetida(t: THREE.Texture, w: number, h: number, m: number) {
  const c = t.clone()
  c.needsUpdate = true
  c.repeat.set(w / m, h / m)
  return c
}
