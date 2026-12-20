// O inventário do Soneca (quem joga): ganzas enroladas e o material do stash da garagem (erva, mortalhas, filtros).
// Fica guardado no browser entre visitas, com o resto do progresso (progressoVivo.ts, a chave 'casa-progresso-v1';
// a chave antiga, 'casa-inventario-v1', passa para lá na primeira visita). Enrolar gasta material e dá uma ganza (com
// a qualidade do mini-jogo); fumar gasta uma ganza. ?inventario=novo recomeça; ?ganzas=0 começa sem ganzas enroladas
// (testes).
import { emitir } from './eventos'
import { gravar, PROGRESSO } from './progressoVivo'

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
const QUALIDADES = Object.keys(BAFOS) as Qualidade[]
const quantidade = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : d)
/** o que estava guardado, limpo (estragado: null) */
function validar(v: unknown): Inventario | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Partial<Record<keyof Inventario, unknown>>
  if (!Array.isArray(o.ganzas)) return null
  return {
    ganzas: o.ganzas.filter((g): g is Qualidade => QUALIDADES.includes(g as Qualidade)).slice(0, 999),
    erva: quantidade(o.erva, INICIAL.erva),
    mortalhas: Math.floor(quantidade(o.mortalhas, INICIAL.mortalhas)),
    filtros: Math.floor(quantidade(o.filtros, INICIAL.filtros)),
  }
}
function carregar(): Inventario {
  if (q.get('inventario') === 'novo' || q.has('captura')) return { ...INICIAL, ganzas: [...INICIAL.ganzas] }
  const guardado = validar(PROGRESSO.inventario)
  if (guardado) return guardado
  // (da versão antiga, que tinha a chave dela)
  try {
    const antigo = validar(JSON.parse(localStorage.getItem(CHAVE) ?? 'null'))
    if (antigo) return antigo
  } catch {
    /* estragado: recomeça */
  }
  return { ...INICIAL, ganzas: [...INICIAL.ganzas] }
}
export const INV: Inventario = carregar()
if (q.get('ganzas') === '0') INV.ganzas = []
// passa logo para o progresso (e a chave antiga sai)
if (!q.has('captura') && !PROGRESSO.inventario) {
  PROGRESSO.inventario = INV
  gravar()
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* bloqueado: fica lá, não faz mal */
  }
} else PROGRESSO.inventario = INV

const OUVINTES = new Set<() => void>()
let versao = 0
function mudou() {
  versao++
  if (!q.has('captura')) gravar()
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
  emitir('ganza-enrolada', { qual })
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
