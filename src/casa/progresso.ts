// O progresso do Soneca na Residência, guardado no browser numa só chave (localStorage 'casa-progresso-v1'): o stash
// (inventario.ts), as contas de tudo o que fez, os feitos desbloqueados, a instrução cívica (o tutorial da primeira
// visita) e as tarefas do dia. O site (App.tsx) lê a mesma chave para mostrar os feitos deste aparelho.
// Aqui só se lê e escreve (sem React nem three, e sem nada a correr ao importar, que o site também usa isto): dados
// estragados ou de outra versão não rebentam, recomeça-se. O progresso desta visita, esse, está em progressoVivo.ts.

export const CHAVE_PROGRESSO = 'casa-progresso-v1'

export interface DiaGuardado {
  /** o dia destas tarefas (AAAA-MM-DD, hora de cá) */
  data: string
  /** as contas de hoje (bafos, festinhas...) */
  contas: Record<string, number>
  /** as tarefas de hoje já cumpridas */
  feitas: string[]
}
export interface Progresso {
  v: 1
  /** o stash (inventario.ts valida) */
  inventario?: unknown
  /** as contas de sempre */
  stats: Record<string, number>
  /** feito → quando foi desbloqueado (ms) */
  feitos: Record<string, number>
  /** em que passo da instrução cívica vai (igual ao número de passos: acabou) */
  tutorial: number
  dia: DiaGuardado
}

export const novoProgresso = (): Progresso => ({ v: 1, stats: {}, feitos: {}, tutorial: 0, dia: { data: '', contas: {}, feitas: [] } })

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** só os números a sério (nada de NaN, texto ou negativos) */
function numeros(x: unknown): Record<string, number> {
  const r: Record<string, number> = {}
  if (objeto(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) r[k] = v
  return r
}

/** limpa o que veio do localStorage (ou de outro sítio qualquer) */
export function validarProgresso(x: unknown): Progresso {
  const p = novoProgresso()
  if (!objeto(x) || x.v !== 1) return p
  p.inventario = x.inventario
  p.stats = numeros(x.stats)
  p.feitos = numeros(x.feitos)
  p.tutorial = typeof x.tutorial === 'number' && Number.isFinite(x.tutorial) ? Math.max(0, Math.floor(x.tutorial)) : 0
  if (objeto(x.dia) && typeof x.dia.data === 'string') {
    p.dia.data = x.dia.data
    p.dia.contas = numeros(x.dia.contas)
    p.dia.feitas = Array.isArray(x.dia.feitas) ? x.dia.feitas.filter((t): t is string => typeof t === 'string') : []
  }
  return p
}

export function lerProgresso(): Progresso {
  try {
    return validarProgresso(JSON.parse(localStorage.getItem(CHAVE_PROGRESSO) ?? 'null'))
  } catch {
    return novoProgresso()
  }
}

export function guardarProgresso(p: Progresso) {
  try {
    localStorage.setItem(CHAVE_PROGRESSO, JSON.stringify(p))
  } catch {
    /* sem espaço ou bloqueado: fica só nesta visita */
  }
}
