// Paredes geradas a partir da planta: cada aresta das divisões interiores vira parede, exceto onde tem a mesma
// divisão dos dois lados (os retângulos de uma divisão em L) ou ar livre dos dois lados. As portas e janelas
// cortam a parede e deixam padieira (e peitoril, nas janelas).
import { ABERTURAS, DIVISOES, altura, divisaoEm } from './planta'

export interface Caixa {
  /** centro e tamanho no 3D (X = x da planta, Z = y da planta) */
  cx: number
  cy: number
  cz: number
  sx: number
  sy: number
  sz: number
  /** parede exterior (mais grossa, por fora rebocada de outra cor) */
  ext: boolean
  /** de que lado (ao longo da normal da parede) fica o exterior: +1, -1, ou 0 se é interior */
  fora: number
}

const ESP_INT = 0.12
const ESP_EXT = 0.22
const ALT_PORTA = 2.05
const ALT_PORTAO = 2.0
const PEITORIL = 1.0
const ALT_JANELA = 2.1

/** que divisão interior há num ponto (o pátio e a rua contam como fora) */
function dentro(x: number, y: number) {
  const d = divisaoEm(x, y)
  return d && !d.exterior ? d.id : null
}

export function gerarParedes(): { caixas: Caixa[]; aberturas: typeof ABERTURAS } {
  // 1. linhas: arestas agrupadas por orientação e coordenada
  const linhas = new Map<string, { o: 'h' | 'v'; em: number; cortes: Set<number> }>()
  const junta = (o: 'h' | 'v', em: number, a: number, b: number) => {
    const k = `${o}${em.toFixed(3)}`
    if (!linhas.has(k)) linhas.set(k, { o, em, cortes: new Set() })
    const l = linhas.get(k)!
    l.cortes.add(+a.toFixed(3))
    l.cortes.add(+b.toFixed(3))
  }
  for (const d of DIVISOES) {
    if (d.exterior) continue
    for (const [x, y, w, h] of d.rects) {
      junta('h', y, x, x + w)
      junta('h', y + h, x, x + w)
      junta('v', x, y, y + h)
      junta('v', x + w, y, y + h)
    }
  }
  // todos os cantos de todas as linhas cortam as linhas que atravessam (para os troços elementares)
  for (const l of linhas.values())
    for (const m of linhas.values()) if (m.o !== l.o) l.cortes.add(+m.em.toFixed(3))

  const caixas: Caixa[] = []
  const caixa = (o: 'h' | 'v', em: number, a: number, b: number, y0: number, y1: number, fora: number) => {
    const ext = fora !== 0
    if (b - a < 0.01 || y1 - y0 < 0.01) return
    const esp = ext ? ESP_EXT : ESP_INT
    const meio = (a + b) / 2
    // as paredes prolongam-se meia espessura para fechar os cantos
    const comp = b - a + esp
    if (o === 'h') caixas.push({ cx: meio, cy: (y0 + y1) / 2, cz: em, sx: comp, sy: y1 - y0, sz: esp, ext, fora })
    else caixas.push({ cx: em, cy: (y0 + y1) / 2, cz: meio, sx: esp, sy: y1 - y0, sz: comp, ext, fora })
  }

  for (const l of linhas.values()) {
    const cs = [...l.cortes].sort((a, b) => a - b)
    // troços elementares com parede, juntos quando seguidos e do mesmo tipo
    const trocos: [number, number, number, number][] = []
    for (let i = 0; i + 1 < cs.length; i++) {
      const a = cs[i]
      const b = cs[i + 1]
      const m = (a + b) / 2
      const [p1, p2] = l.o === 'h' ? [dentro(m, l.em - 0.05), dentro(m, l.em + 0.05)] : [dentro(l.em - 0.05, m), dentro(l.em + 0.05, m)]
      if (p1 === p2) continue // a mesma divisão ou fora dos dois lados
      const fora = !p1 ? -1 : !p2 ? 1 : 0
      // a parede tem a altura da divisão mais alta dos dois lados
      const alt = (id: string | null) => {
        const d = id ? DIVISOES.find((v) => v.id === id) : undefined
        return d ? altura(d) : 0
      }
      // por fora de uma divisão com muro (a marquise) a parede fica só à altura do muro
      const dDentro = fora ? DIVISOES.find((v) => v.id === (p1 ?? p2)) : undefined
      const H = dDentro?.muro ?? Math.max(alt(p1), alt(p2))
      const u = trocos[trocos.length - 1]
      if (u && Math.abs(u[1] - a) < 1e-3 && u[2] === fora && u[3] === H) u[1] = b
      else trocos.push([a, b, fora, H])
    }
    const nesta = ABERTURAS.filter((ab) => ab.o === l.o && Math.abs(ab.em - l.em) < 1e-3)
    for (const [a, b, ext, H] of trocos) {  // ext: lado de fora (+1/-1) ou 0
      let ini = a
      const aqui = nesta.filter((ab) => ab.de >= a - 1e-3 && ab.de + ab.larg <= b + 1e-3).sort((p, q) => p.de - q.de)
      for (const ab of aqui) {
        caixa(l.o, l.em, ini, ab.de, 0, H, ext)
        const f = ab.de + ab.larg
        if (ab.tipo === 'janela') {
          caixa(l.o, l.em, ab.de, f, 0, PEITORIL, ext)
          caixa(l.o, l.em, ab.de, f, ALT_JANELA, H, ext)
        } else caixa(l.o, l.em, ab.de, f, ab.tipo === 'portao' ? ALT_PORTAO : ALT_PORTA, H, ext)
        ini = f
      }
      caixa(l.o, l.em, ini, b, 0, H, ext)
    }
  }
  // na marquise, atrás é fechado: por cima do muro a parede sobe até ao teto nesses troços
  for (const d of DIVISOES)
    for (const [o, em, a, b] of d.fechado ?? []) {
      const fora = o === 'v' ? (divisaoEm(em + 0.05, (a + b) / 2) === d ? -1 : 1) : divisaoEm((a + b) / 2, em + 0.05) === d ? -1 : 1
      caixa(o, em, a, b, d.muro ?? 0, altura(d), fora)
    }
  // a extensão de meia espessura nos troços cortados por portas tapava parte da abertura: encolhe-se de volta
  for (const c of caixas) {
    for (const ab of ABERTURAS) {
      const naLinha = ab.o === 'h' ? Math.abs(c.cz - ab.em) < 1e-3 && c.sz < 0.3 : Math.abs(c.cx - ab.em) < 1e-3 && c.sx < 0.3
      if (!naLinha || c.cy - c.sy / 2 > 0.01) continue
      if (ab.tipo === 'janela' && c.cy + c.sy / 2 <= PEITORIL + 0.01) continue
      const [a0, a1] = [ab.de, ab.de + ab.larg]
      const [p, s] = ab.o === 'h' ? [c.cx, c.sx] : [c.cz, c.sz]
      let lo = p - s / 2
      let hi = p + s / 2
      if (hi > a0 && hi < a1 + 0.2 && lo < a0) hi = a0
      if (lo < a1 && lo > a0 - 0.2 && hi > a1) lo = a1
      if (ab.o === 'h') {
        c.cx = (lo + hi) / 2
        c.sx = hi - lo
      } else {
        c.cz = (lo + hi) / 2
        c.sz = hi - lo
      }
    }
  }
  return { caixas, aberturas: ABERTURAS }
}

/** caixas de colisão no chão (2D: x0, z0, x1, z1) */
export function colisoes(caixas: Caixa[]) {
  return caixas.filter((c) => c.cy - c.sy / 2 < 0.5 || c.sy > 1).map((c) => [c.cx - c.sx / 2, c.cz - c.sz / 2, c.cx + c.sx / 2, c.cz + c.sz / 2, c.cy - c.sy / 2, c.cy + c.sy / 2] as const)
}
