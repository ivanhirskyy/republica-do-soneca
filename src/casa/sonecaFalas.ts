// O que o Soneca diz: ao PC, na garagem, a andar, a reclamar do fumo na sala e a resmungar no fim, ao sentar-se, a
// dormir, pedrado, a ver a bola, a tossir e quando acaba de enrolar; e os gestos das teclas 1 a 4.
import type { Gesto } from '../three/Personagem'
import type { Qualidade } from './inventario'
import { CAMA, GARAGEM, PC, TV, type Lugar } from './sonecaLugares'

export const FALAS_ENROLADA: Record<Qualidade, string> = { perfeita: 'Olha-me esta obra de arte.', boa: 'Tá jeitosa.', torta: 'Tá torta, mas fuma-se.' }
export const FALAS_TOSSE = ['Fogo... esta bateu.', 'Cof... tou bem, tou bem.', 'Puxei demais, caralho.', 'Ai os pulmões...']

export const FALAS_PC = ['Agora não, chefe, estou numa raid.', 'Só mais esta dungeon e já falo contigo.', 'Shhh. Estou a farmar.', 'Se eu morrer agora perco o drop todo.']
export const FALAS_GARAGEM = ['Shhh, estou a subir de arena.', 'Só mais um jogo de Clash e vou.', 'Isto aqui relaxa, chefe.', 'Não digas nada à mãe.']
export const FALAS_ANDAR = ['Já volto.', 'Com licença, chefe.']
export const RECLAMAR = ['Outra vez a fumar na sala?! A casa fica toda a cheirar a tabaco!', 'Ó Personaije, isto aqui não é a tasca! Vai fumar lá para fora!', 'Estou a tentar jogar e o fumo vai-me todo para o quarto, pá!']
/** a reclamação com a voz verdadeira do Soneca (recortada de um vídeo dele); a primeira vez é sempre esta */
export const RECLAMAR_VOZ = { texto: 'Fds, abre a porta, caralho!', som: import.meta.env.BASE_URL + 'sons/soneca-abre-a-porta.mp3' }
export const RESMUNGAR = ['Pronto, pronto... já vou.', 'Tá bem, tá bem... Isto não fica assim.', 'Tsss... Ninguém me respeita nesta casa.']

const FALAS_SENTAR_PC = ['Bora lá farmar.', 'Só mais uma dungeon.', 'Hoje subo de nível, juro.']
const FALAS_SENTAR_GARAGEM = ['Hora da ganza.', 'Isto aqui relaxa.', 'Não digam nada à mãe.']
const FALAS_SENTAR_TV = ['Bora lá ver a bola.', 'Vamos, Sonecas!', 'Árbitro, estás cego?!']
const FALAS_DEITAR = ['Só cinco minutos...', 'Uma soneca rápida.', 'Acordem-me para o jantar.']
export const FALAS_SENTAR = new Map<Lugar, string[]>([
  [PC, FALAS_SENTAR_PC],
  [GARAGEM, FALAS_SENTAR_GARAGEM],
  [TV, FALAS_SENTAR_TV],
  [CAMA, FALAS_DEITAR],
])
export const FALAS_SONO = ['Zzz... só mais um nível... zzz', 'Mãe... não é ganza, é incenso... zzz', 'Zzz... o drop é meu... zzz', 'Zzz... kebab... com tudo... zzz']
export const FALAS_MOCA = ['Mano... as paredes estão a respirar.', 'Tenho uma larica do caraças.', 'Já reparaste que o chão é tipo... chão?', 'Será que o Simão sabe que é um cão?', 'Isto hoje bateu forte.', 'Quem é que mudou as cores da casa?']
export const FALAS_TV = ['Golo! GOLO!', 'Passa a bola, pá!', 'Até eu marcava aquela.', 'Isso é penálti!']
/** gestos nas teclas 1 a 4, com o que diz */
export const GESTOS: Record<string, [Gesto, string | null, string]> = {
  Digit1: ['acenar', 'Então, tudo bem?', 'Acenar'],
  Digit2: ['dancar', null, 'Dançar'],
  Digit3: ['musculo', 'Isto é tudo natural.', 'Mostrar o músculo'],
  Digit4: ['apontar', 'Olha ali!', 'Apontar'],
}
