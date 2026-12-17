// O inventário do Soneca (quem joga): ganzas enroladas e o material do stash da garagem (erva, mortalhas, filtros).
// Fica guardado no browser (localStorage) entre visitas. Enrolar gasta material e dá uma ganza (com a qualidade do
// mini-jogo); fumar gasta uma ganza. ?inventario=novo recomeça; ?ganzas=0 começa sem ganzas enroladas (testes).

export type Qualidade = 'perfeita' | 'boa' | 'torta'
/** bafos que cada ganza dá: a perfeita puxa bem, a torta arde mal e acaba depressa */
export const BAFOS: Record<Qualidade, number> = { perfeita: 8, boa: 7, torta: 5 }
export const NOME_QUALIDADE: Record<Qualidade, [string, string]> = { perfeita: ['perfeita', 'perfeitas'], boa: ['boa', 'boas'], torta: ['torta', 'tortas'] }
/** erva por ganza (g) */
export const GRAMAS = 0.5

export interface Inventario {
  ganzas: Qualidade[]
  erva: number
  mortalhas: number
  filtros: number
}
const CHAVE = 'casa-inventario-v1'
const INICIAL: Inventario = { ganzas: ['boa'], erva: 10, mortalhas: 32, filtros: 40 }

const q = new URLSearchParams(location.search)
function carregar(): Inventario {
  if (q.get('inventario') === 'novo' || q.has('captura')) return { ...INICIAL, ganzas: [...INICIAL.ganzas] }
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Inventario | null
    if (v && Array.isArray(v.ganzas)) return v
  } catch {
    /* estragado: recomeça */
  }
  return { ...INICIAL, ganzas: [...INICIAL.ganzas] }
}
export const INV: Inventario = carregar()
if (q.get('ganzas') === '0') INV.ganzas = []

const OUVINTES = new Set<() => void>()
let versao = 0
function mudou() {
  versao++
  if (!q.has('captura'))
    try {
      localStorage.setItem(CHAVE, JSON.stringify(INV))
    } catch {
      /* sem espaço ou bloqueado: fica só nesta visita */
    }
  OUVINTES.forEach((f) => f())
}
export const ouvirInventario = (f: () => void) => (OUVINTES.add(f), () => void OUVINTES.delete(f))
export const versaoInventario = () => versao

/** o que falta para enrolar (null: há tudo) */
export function faltaParaEnrolar(): string | null {
  if (INV.erva < GRAMAS - 1e-6) return 'Acabou-se a erva.'
  if (INV.mortalhas < 1) return 'Acabaram-se as mortalhas.'
  if (INV.filtros < 1) return 'Acabaram-se os filtros.'
  return null
}
/** acabou o mini-jogo: com qualidade guarda a ganza; null = desfez-se (a mortalha vai, a erva e o filtro ficam) */
export function enrolada(qual: Qualidade | null) {
  INV.mortalhas -= 1
  if (qual) {
    INV.erva = Math.max(0, Math.round((INV.erva - GRAMAS) * 10) / 10)
    INV.filtros -= 1
    INV.ganzas.push(qual)
  }
  mudou()
}
/** tira a melhor ganza para fumar */
export function tirarGanza(): Qualidade | undefined {
  const ordem: Qualidade[] = ['perfeita', 'boa', 'torta']
  for (const o of ordem) {
    const i = INV.ganzas.indexOf(o)
    if (i >= 0) {
      INV.ganzas.splice(i, 1)
      mudou()
      return o
    }
  }
  return undefined
}
