// O progresso desta visita à Residência (um só objeto, lido do browser ao abrir: progresso.ts). Quem o muda (o
// inventário, os objetivos) chama gravar().
import { guardarProgresso, lerProgresso, novoProgresso, type Progresso } from './progresso'

const q = new URLSearchParams(location.search)
/** os testes (?captura, as capturas de ecrã) começam do zero e não gravam nada, como o inventário */
export const SO_NESTA_VISITA = q.has('captura') || q.get('progresso') === 'novo'

export const PROGRESSO: Progresso = SO_NESTA_VISITA ? novoProgresso() : lerProgresso()

let pendente = 0
/** grava daqui a nada (vários eventos seguidos dão uma só escrita) */
export function gravar(jaJa = false) {
  if (SO_NESTA_VISITA) return
  clearTimeout(pendente)
  if (jaJa) guardarProgresso(PROGRESSO)
  else pendente = window.setTimeout(() => guardarProgresso(PROGRESSO), 400)
}
// ao fechar a página não se perde o último bafo
addEventListener('pagehide', () => gravar(true))
