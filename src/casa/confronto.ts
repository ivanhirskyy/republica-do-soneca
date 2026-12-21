// O confronto na garagem. O Personaije está sentado no centro de controlo do quarto da mãe a ver a câmara da garagem;
// quando o Soneca (quem joga, ou ele sozinho na visita) acende uma ganza no sofá de lá, às vezes repara ("Olha-me
// este..."), levanta-se, vai à garagem pelo hall, a cozinha e o pátio, põe-se à frente do sofá e discutem (um dos
// GUIOES, com as falas e os gestos dos dois). Depois volta para os monitores. Enquanto discutem, o Soneca esconde a
// ganza e o telemóvel, olha para ele e responde (as falas dele também vêm daqui; os gestos passam por CONFRONTO.gesto).
// Estado em VIDA.confronto (npc.ts): nada → caminho → discutir → fim (a voltar para o quarto) → nada.
// No máximo um confronto a cada INTERVALO, e só com CHANCE. ?confronto=1 repara sempre (sem intervalo) e ?confronto=0
// nunca.
// De madrugada (tempo.ts) ele dorme e não vê a câmara; mas uma tosse do Soneca perto (ou a duas paredes) pode
// acordá-lo (CHANCE_ACORDAR) e aí vem lá de mau humor, com os GUIOES_NOITE.
import type { Gesto } from '../three/Personagem'
import { dizer } from './fala'
import type { Ponto } from './npc'

const q = new URLSearchParams(location.search)
const MODO = q.get('confronto')
const CHANCE = MODO === '1' ? 1 : MODO === '0' ? 0 : 0.4
/** a tosse acorda-o? (multiplica a chance de cada tosse; com ?confronto=1 acorda sempre) */
export const CHANCE_ACORDAR = MODO === '1' ? 100 : MODO === '0' ? 0 : 1
/** segundos entre confrontos */
const INTERVALO = MODO === '1' ? 0 : 5 * 60

export const CONFRONTO = {
  /** quantas ganzas o Soneca já acendeu no sofá da garagem (o Personaije vê no monitor e decide uma vez por ganza) */
  acesas: 0,
  /** o gesto que o Soneca tem de fazer agora (o guião pede; o Soneca faz e limpa) */
  gesto: null as Gesto | null,
}

/** onde o Personaije fica de pé, à frente do sofá (entre a porta da garagem e o banco), virado para o Soneca */
export const FRENTE_SOFA = { x: 14.05, z: 4.72 }
const P = (x: number, z: number, porta?: string): Ponto => ({ x, z, porta })
/** da porta de separação à frente do sofá: corredor, cozinha, pátio pelas traseiras e porta da garagem (o caminho do
 *  Soneca, PARA_GARAGEM em Soneca.tsx) */
export const DO_HALL_A_GARAGEM: Ponto[] = [
  P(5.3, 4.3, 'separação'),
  P(4.75, 4.3),
  P(4.45, 1.85),
  P(3.6, 1.55, 'cozinha'),
  P(2.55, 1.6),
  P(2.75, 0.7, 'pátio'),
  P(2.95, 0.15),
  P(10.9, 0.15),
  P(11.2, 1.0),
  P(11.2, 4.8),
  P(11.9, 4.8),
  P(12.6, 4.7),
  P(13.5, 4.68),
  FRENTE_SOFA,
]

let ultimo = -Infinity
/** o Personaije viu o Soneca acender uma no monitor: vai lá? */
export function vaiConfrontar() {
  const agora = performance.now() / 1000
  if (agora - ultimo < INTERVALO || Math.random() >= CHANCE) return false
  ultimo = agora
  return true
}

export const FALAS_REPARAR = ['Olha-me este...', 'Olha-me este... Outra vez na garagem.', 'Olha-me este... Já vais ver.']
/** chegou à garagem e o Soneca já lá não estava, ou levantou-se a meio */
export const FUGIU = 'Fugiu... Eu vi-te na câmara, Soneca!'
export const FOGE = 'Isso, foge! Fica tudo gravado!'
/** acordou e vinha à garagem, mas o Soneca já não estava */
export const FUGIU_NOITE = 'Fugiu... Eu ouvi-te tossir, Soneca! A casa toda ouviu!'

const HORAS = ['À meia-noite', 'À uma da manhã', 'Às duas da manhã', 'Às três da manhã', 'Às quatro da manhã', 'Às cinco da manhã', 'Às seis da manhã', 'Às sete da manhã']
/** "Às três da manhã" (para a hora a que o acordaram) */
export const asHoras = (h: number) => HORAS[Math.floor(h)] ?? 'A esta hora'
/** acordou com a tosse e vai à garagem */
export const falasAcordar = (h: number) => [`${asHoras(h)}, a sério?! Vou já aí, Soneca!`, 'Quem é que tosse assim a esta hora?! Ah, pois... Já vais ver.', `${asHoras(h)}... Esta tosse é tua, Soneca!`]
/** acordou com a tosse, mas o Soneca não está na garagem: resmunga da cama e volta a dormir */
export const falasResmungar = (h: number) => [`${asHoras(h)}, a sério?! Vai dormir, Soneca!`, '*resmunga* Cala-me essa tosse... zzz', 'Há gente que trabalha amanhã... zzz']

export interface Deixa {
  quem: 'P' | 'S'
  texto: string
  gesto?: Gesto
  /** quando é dita (s desde que ele chegou) e quanto tempo fica no ecrã */
  t: number
  dur: number
}
type Linha = ['P' | 'S', string, Gesto?]
/** as deixas umas a seguir às outras, com tempo para se lerem */
function guiao(linhas: Linha[]): Deixa[] {
  let t = 0.6
  return linhas.map(([quem, texto, gesto]) => {
    const dur = Math.max(2.6, 1.1 + texto.length * 0.055)
    const d = { quem, texto, gesto, t, dur }
    t += dur + 0.2
    return d
  })
}

// (P: o Personaije, S: o Soneca)
const GUIOES: Deixa[][] = [
  guiao([
    ['S', '*esconde a ganza atrás das costas* Ah... olá. Tudo bem?'],
    ['P', 'Tudo bem? Eu vi tudo na câmara, Soneca. CAM 01, em direto.', 'apontar'],
    ['S', 'Câmara?! Puseste uma câmara na minha garagem?!', 'reclamar'],
    ['P', 'A garagem é da tua mãe. A câmara é minha. Instalei-a eu, com estas mãos.', 'reclamar'],
    ['S', 'Isto é incenso, juro.'],
    ['P', 'Incenso o caralho. A casa toda cheira a erva.', 'apontar'],
    ['S', 'Vai mas é ver os teus monitores e deixa-me em paz!', 'reclamar'],
    ['P', 'Apaga-me isso e abre o portão, que isto parece uma sauna.', 'apontar'],
    ['S', 'Tá bem, tá bem... Big Brother do caraças.'],
  ]),
  guiao([
    ['S', '*mete a ganza debaixo da almofada* Não é o que parece.'],
    ['P', 'É exatamente o que parece. Tenho-te em alta definição.', 'apontar'],
    ['S', 'Alta definição? Aquilo grava a sete imagens por segundo, pá!', 'reclamar'],
    ['P', 'Chega bem para te ver a enrolar. Três vezes hoje.', 'reclamar'],
    ['S', 'Estás a contar?! Não tens mais nada que fazer?', 'reclamar'],
    ['P', 'Tenho. Estou a fazer. Chama-se vigilância.', 'apontar'],
    ['S', 'Isto é uma violação da minha privacidade!'],
    ['P', 'Privacidade tens no teu cantinho. Isto aqui é zona vigiada.', 'apontar'],
    ['S', 'Pronto... nem na garagem um gajo tem paz.'],
  ]),
  guiao([
    ['S', '*esconde o telemóvel e a ganza* Personaije! Que surpresa boa.'],
    ['P', 'Surpresa boa é a conta da luz. Estás aqui há quanto tempo?', 'reclamar'],
    ['S', 'Cinco minutos. No máximo dez.'],
    ['P', 'Quarenta e três. Está tudo gravado.', 'apontar'],
    ['S', 'Tu fazes zoom ao meu telemóvel?! Perdi a arena por tua causa!', 'reclamar'],
    ['P', 'Perdeste porque jogas mal. Eu vi a repetição.', 'reclamar'],
    ['S', 'Isto aqui é o meu espaço! O meu sofá! A minha paz!', 'reclamar'],
    ['P', 'O sofá é da tua mãe e a paz acabou. Apaga isso.', 'apontar'],
    ['S', 'Tsss... Até a câmara está do lado dele.'],
  ]),
  guiao([
    ['S', '*abana o fumo com a mão* Isto já estava assim quando cheguei.'],
    ['P', 'O fumo já estava assim? Achas que eu nasci ontem?', 'reclamar'],
    ['S', 'Eu tenho direito a relaxar, pá!', 'reclamar'],
    ['P', 'Tens. No teu quarto, a jogar o teu joguinho, sem fumo.', 'apontar'],
    ['S', 'Lá não tenho a vibe.'],
    ['P', 'A vibe vai para o lixo. E tu vais para o cantinho.', 'apontar'],
    ['S', 'Isto não fica assim. Vou tapar a câmara com fita-cola.', 'reclamar'],
    ['P', 'Tapa. Tenho outra que tu não sabes onde está.'],
  ]),
]
/** de madrugada, acordado pela tosse */
const GUIOES_NOITE: Deixa[][] = [
  guiao([
    ['S', '*esconde a ganza* Personaije?! Não estavas a dormir?'],
    ['P', 'Estava. Até alguém tossir como um trator a meio da noite.', 'reclamar'],
    ['S', 'Foi o Simão. Está constipado.'],
    ['P', 'O Simão não fuma, Soneca.', 'apontar'],
    ['S', 'Fuma passivamente! Por causa dos teus cigarros!', 'reclamar'],
    ['P', 'Apaga isso e vai para a cama. Há gente que trabalha amanhã.', 'apontar'],
    ['S', 'O Líder também trabalha. Turno da noite.'],
    ['P', 'Turno da noite... Vou pôr uma câmara com visão noturna.', 'reclamar'],
  ]),
  guiao([
    ['S', '*abana o fumo* Estava só a apanhar ar fresco.'],
    ['P', 'Ar fresco? Isto parece uma fábrica de nevoeiro.', 'reclamar'],
    ['S', 'Não conseguia dormir. Insónia de Estado.'],
    ['P', 'Eu conseguia. Estava a sonhar com kebabs.', 'reclamar'],
    ['S', 'E agora a culpa de acordares é minha?', 'reclamar'],
    ['P', 'Tossiste tão alto que o vizinho de cima acendeu a luz.', 'apontar'],
    ['S', 'Pronto, pronto. Já apago.'],
    ['P', 'Amanhã falamos. Agora, cama. Os dois.', 'apontar'],
  ]),
]
let proximo = Math.floor(Math.random() * GUIOES.length)
let proximoNoite = Math.floor(Math.random() * GUIOES_NOITE.length)
/** o guião seguinte (vão rodando, a começar num ao acaso); `noite`: acordou com a tosse */
export const escolherGuiao = (noite = false) => (noite ? GUIOES_NOITE[proximoNoite++ % GUIOES_NOITE.length] : GUIOES[proximo++ % GUIOES.length])
/** quando acaba (s desde que ele chegou) */
export const fimDoGuiao = (g: Deixa[]) => g[g.length - 1].t + g[g.length - 1].dur

/** diz as deixas que já chegaram (até t); devolve em que deixa vai. Os gestos do Personaije fazem-se com `gestoP`, os
 *  do Soneca ficam em CONFRONTO.gesto */
export function deixas(g: Deixa[], passo: number, t: number, gestoP: (x: Gesto) => void) {
  while (passo < g.length && t >= g[passo].t) {
    const d = g[passo++]
    dizer(d.quem === 'P' ? 'Personaije' : 'Rei Soneca', d.texto, d.dur)
    if (d.gesto && d.quem === 'P') gestoP(d.gesto)
    else if (d.gesto) CONFRONTO.gesto = d.gesto
  }
  return passo
}
