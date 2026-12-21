// O que acontece na Residência, avisado a quem quiser saber (os objetivos e os feitos, objetivos.ts). Quem faz as
// coisas só tem de dizer emitir('bafo', { forca }) numa linha; quem ouve não mexe no código de ninguém.
// Uns vêm de dentro das personagens (a ganza, o Simão, a porrada); os que se podem ver de fora (onde está o Soneca, o
// fumo na garagem, o Personaije a vir da câmara) vêm do vigia em objetivos.ts.
import type { Qualidade } from './inventario'

export interface Eventos {
  /** o Soneca levantou-se (da cadeira do PC, do sofá, da cama...) */
  levantou: { de: string }
  /** sentou-se num dos lugares dele (pc, garagem, tv, cama) */
  sentou: { onde: string }
  /** adormeceu na cama */
  adormeceu: undefined
  /** entrou na garagem a pé */
  'na-garagem': undefined
  'ganza-acesa': { qual: Qualidade }
  /** um bafo: forca 0.2 (clique) a 1 (segurou até ao limite); gastou em unidades de ganza */
  bafo: { forca: number; gastou: number }
  /** puxou demais e tossiu-se todo */
  tosse: undefined
  /** fumou-a até ao fim (atira a beata) */
  'ganza-acabada': { qual: Qualidade }
  /** acabou o mini-jogo de enrolar: a qualidade, ou null se se desfez */
  'ganza-enrolada': { qual: Qualidade | null }
  /** chamou o Simão: veio, ou fez-se de surdo */
  'simao-chamado': { veio: boolean }
  'simao-festinha': undefined
  /** o Simão anda atrás de quem joga (s deste frame) */
  'simao-segue': { dt: number }
  /** começou a porrada (o Soneca desafiou o Personaije) */
  'porrada-desafio': undefined
  /** acabou uma ronda: ganhou (null: empate), e se foi por K.O. */
  'porrada-ronda': { ganhou: boolean | null; ko: boolean }
  /** acabou a porrada: ganhou, sem perder rondas, o maior combo do Soneca; desistiu a meio */
  'porrada-fim': { ganhou: boolean; limpa: boolean; maiorCombo: number; desistiu?: boolean }
  /** o Personaije viu-o na câmara da garagem e vem aí */
  'confronto-visto': undefined
  /** chegou à garagem e apanhou-o no sofá */
  'confronto-apanhado': undefined
  /** o Soneca levantou-se a meio da discussão */
  'confronto-fugiu': undefined
  /** o Personaije estava a dormir e acordou com a tosse do Soneca */
  'personaije-acordou': undefined
  /** quanto fumo há na garagem (HOTBOX.nivel, 0 a 1.6), de vez em quando */
  hotbox: { nivel: number }
}
export type NomeEvento = keyof Eventos
type Dados<K extends NomeEvento> = Eventos[K] extends undefined ? [dados?: undefined] : [dados: Eventos[K]]
type Ouvinte = (evento: NomeEvento, dados: unknown) => void

const OUVINTES = new Map<NomeEvento, Set<(d: never) => void>>()
const TODOS = new Set<Ouvinte>()

/** avisa quem estiver a ouvir (um ouvinte que rebente não estraga o jogo) */
export function emitir<K extends NomeEvento>(evento: K, ...[dados]: Dados<K>) {
  const lista = OUVINTES.get(evento)
  try {
    lista?.forEach((f) => (f as (d: Eventos[K] | undefined) => void)(dados))
    TODOS.forEach((f) => f(evento, dados))
  } catch (e) {
    if (import.meta.env.DEV) console.error('evento', evento, e)
  }
}

/** ouve um evento; devolve a função que deixa de ouvir */
export function ouvir<K extends NomeEvento>(evento: K, f: (dados: Eventos[K]) => void) {
  let lista = OUVINTES.get(evento)
  if (!lista) OUVINTES.set(evento, (lista = new Set()))
  const g = f as (d: never) => void
  lista.add(g)
  return () => void lista.delete(g)
}

/** ouve todos (para testes e depuração) */
export const ouvirTudo = (f: Ouvinte) => (TODOS.add(f), () => void TODOS.delete(f))

if (import.meta.env.DEV) (window as unknown as { __eventos: unknown }).__eventos = { emitir, ouvirTudo }
