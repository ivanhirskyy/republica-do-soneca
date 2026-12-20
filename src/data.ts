import senhasJson from './senhas.json'
export type Emissor = 'Bacardi' | 'Snape' | 'Meitolz' | 'Absinto' | 'Os rapazes'
export type Categoria = 'jogo' | 'comida' | 'saida' | 'simao' | 'outro'

export interface Senha {
  id: string
  titulo: string
  desconto: number // 1..100
  condicao: string
  emissor: Emissor
  categoria: Categoria
  validade?: string // YYYY-MM-DD
  serie: number
}

export const EMISSORES: Emissor[] = ['Os rapazes', 'Bacardi', 'Snape', 'Meitolz', 'Absinto']

export const CATEGORIAS: Record<Categoria, string> = {
  jogo: 'Jogos',
  comida: 'Comida',
  saida: 'Saídas',
  simao: 'Don Simão',
  outro: 'Diversos',
}

export const ALCUNHA_EMISSOR: Record<Emissor, string> = {
  'Os rapazes': 'Comité Central dos Rapazes',
  Bacardi: 'Camarada Bacardi (Ivo)',
  Snape: 'Camarada Snape (Cheems)',
  Meitolz: 'Camarada Meitolz (Néctar)',
  Absinto: 'Camarada Absinto (Chouriço)',
}

export type Raridade = 'comum' | 'rara' | 'epica' | 'lendaria'
export function raridade(desconto: number): Raridade {
  if (desconto >= 100) return 'lendaria'
  if (desconto > 50) return 'epica'
  if (desconto > 25) return 'rara'
  return 'comum'
}
export const NOME_RARIDADE: Record<Raridade, string> = {
  comum: 'Comum',
  rara: 'Rara',
  epica: 'Épica',
  lendaria: 'Lendária',
}

// As senhas base vivem em src/senhas.json (é o ficheiro que o "CMS" do GitHub edita: ver README).
// Mais recentes primeiro.
export const SENHAS_BASE: Senha[] = (senhasJson as Senha[]).slice().sort((a, b) => b.serie - a.serie)

export interface Foto {
  src: string
  titulo: string
  legenda: string
  alt: string
}

export const ARQUIVO: Foto[] = [
  {
    src: import.meta.env.BASE_URL + 'img/lider-supremo.jpg',
    titulo: 'Inspeção às tropas do servidor',
    legenda: 'O Líder passa revista ao Discord. Três bans antes do almoço, todos merecidos segundo ele.',
    alt: 'O Soneca de fato escuro em frente a uma parada militar, numa montagem dos rapazes',
  },
  {
    src: import.meta.env.BASE_URL + 'img/testa.jpg',
    titulo: 'Retrato em ecrã panorâmico',
    legenda: 'Montagem oficial do Ministério. Na testa cabem três folhetos do Continente.',
    alt: 'Montagem do Soneca com a testa aumentada e bigode, de braços cruzados',
  },
  {
    src: import.meta.env.BASE_URL + 'img/banquete-de-estado.jpg',
    titulo: 'Banquete de Estado',
    legenda: 'Noite de festa na casa do Soneca. O Líder decidiu deitar-se no chão por vontade própria.',
    alt: 'O Soneca deitado no chão, de olhos fechados e boca aberta, com uma t-shirt amarela às riscas',
  },
  {
    src: import.meta.env.BASE_URL + 'img/retrato-oficial.jpg',
    titulo: 'Retrato para os manuais escolares',
    legenda: 'A preto e branco para parecer que já fez história. Ainda não fez.',
    alt: 'Retrato a preto e branco do Soneca de óculos e camisa',
  },
  {
    src: import.meta.env.BASE_URL + 'img/mogli.jpg',
    titulo: 'Mogli, criado pela selva',
    legenda: 'Fotografado pouco depois de ser encontrado. Ainda hoje não sabe nada da vida.',
    alt: 'Fotografia antiga do Soneca de óculos com um emoji de macaco no canto',
  },
  {
    src: import.meta.env.BASE_URL + 'img/discurso.jpg',
    titulo: 'Mensagem de Ano Novo à nação',
    legenda: 'Muito beicinho, nenhum conteúdo. A nação aplaudiu por medo.',
    alt: 'Selfie do Soneca a fazer beicinho e a acenar',
  },
  {
    src: import.meta.env.BASE_URL + 'img/banho-de-gelo.jpg',
    titulo: 'Treino de resistência ao frio',
    legenda: 'Saiu do banho de gelo sem óculos. Não via nada mas estava muito feliz.',
    alt: 'O Soneca molhado, a rir-se, com uma toalha rosa ao peito',
  },
  {
    src: import.meta.env.BASE_URL + 'img/sem-oculos.jpg',
    titulo: 'Sem óculos, sem rumo',
    legenda: 'A visão estratégica do Líder ficou temporariamente suspensa.',
    alt: 'O Soneca na webcam a semicerrar os olhos sem óculos',
  },
  {
    src: import.meta.env.BASE_URL + 'img/exercito.jpg',
    titulo: 'Exercício do Exército Popular',
    legenda: 'O Líder aponta à câmara, como sempre. O Ministério garante que o resto era treino.',
    alt: 'O Soneca de óculos numa selfie a segurar uma réplica de arma',
  },
]

export const FRASES = [
  'Para a semana deixo a ganza. Juro.',
  'Quem falar mal de mim leva ban do servidor.',
  'Não estou ofendido. Só vou sair da call.',
  'Hoje não dá, entro de manhã no Conti.',
  'Essa ronda não contou, tinha lag.',
  'O Simão não está gordo. Tem ossos largos.',
  'Só vou se pagarem metade.',
  'O Personaije já vem aí com os kebabs.',
  'Eu sei programar. Só não me lembro como.',
  'No Shaiya isto era diferente.',
  'O Smart estava a puxar para a direita.',
]

export const FEITOS = [
  {
    titulo: 'Comandante do turno da manhã',
    texto: 'Aos 26 anos, em part-time no Continente. Passou para a manhã porque à noite ninguém confiava na preguiça dele.',
  },
  {
    titulo: 'Piloto de ensaios do Smart',
    texto: 'Já testou o Smart contra o mundo várias vezes. O Smart nunca ganhou.',
  },
  {
    titulo: 'Último da turma, com distinção',
    texto: 'Terminou o curso de programação em último lugar na média. Continua sem saber programar, por coerência.',
  },
  {
    titulo: 'Veterano do Shaiya',
    texto: 'Anos de dedicação ao Shaiya e ao Clash Royale. Zero sinais de melhoria. Lealdade inabalável.',
  },
  {
    titulo: 'Invencível na teimosia',
    texto: 'Perde sempre, insiste sempre. O Snape mantém o registo e lembra-o disso todos os dias.',
  },
  {
    titulo: 'Doutrina do kebab à boquinha',
    texto: 'O Personaije traz-lhe os kebabs a casa. Sair de casa tornou-se opcional por decreto.',
  },
]

/** o bloco dos Feitos da Residência (o jogo, casa.html), na secção dos Feitos: lê o progresso guardado neste aparelho */
export const FEITOS_RESIDENCIA = {
  titulo: 'Feitos da Residência',
  texto: 'Conquistados pelo Líder na Residência Oficial, neste aparelho. O Comité confirma: estão gravados para a posteridade.',
  vazio: 'Neste aparelho a história ainda não começou. Na Residência Oficial enrola-se, fuma-se no sofá da garagem, chama-se o Simão e resolve-se tudo lá fora com o Personaije. Há 20 feitos à espera de um líder.',
  ir: 'Ir à Residência',
  comecar: 'Começar a instrução cívica',
}

export const TICKER = [
  'Glória eterna ao Camarada Soneca',
  'O Don Simão volta a ganhar peso, a nação celebra',
  'Líder anuncia que deixa a ganza para a semana, pela enésima vez',
  'Turno da manhã no Continente decorre sem incidentes',
  'Smart sofre novo encontro com um poste',
  'Rapazes emitem novas senhas de subsídio',
  'Personaije entrega kebab à boquinha em tempo recorde',
]
