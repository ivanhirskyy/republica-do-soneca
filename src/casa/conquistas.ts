// Os Feitos da Residência: o que o Líder Supremo pode fazer de glorioso cá em casa. Só a lista (sem React nem three),
// para o jogo (objetivos.ts decide quando se desbloqueiam) e o site (App.tsx mostra os deste aparelho).

export interface Feito {
  id: string
  titulo: string
  /** o que é preciso fazer */
  texto: string
}

export const FEITOS_CASA: Feito[] = [
  { id: 'instrucao', titulo: 'Graduado da Residência', texto: 'Acabou a instrução cívica do Líder. O Comité está comovido.' },
  { id: 'primeira', titulo: 'Primeira do Mandato', texto: 'Fumou uma ganza até ao fim, como manda a tradição.' },
  { id: 'perfeita', titulo: 'Obra-Prima do Povo', texto: 'Enrolou uma ganza perfeita. Vai para o museu nacional.' },
  { id: 'enrolador', titulo: 'Mestre Enrolador', texto: 'Enrolou 10 ganzas na mesinha da garagem.' },
  { id: 'pulmao', titulo: 'Pulmão do Povo', texto: 'Deu 100 bafos ao serviço da nação.' },
  { id: 'tosse', titulo: 'Tosse de Campeão', texto: 'Tossiu-se todo três vezes na mesma ganza.' },
  { id: 'nevoeiro', titulo: 'Nevoeiro de Estado', texto: 'Hotbox máximo: a garagem ficou num nevoeiro cerrado.' },
  { id: 'amigo', titulo: 'Melhor Amigo do Líder', texto: 'O Simão seguiu-te pela casa 5 minutos.' },
  { id: 'festinhas', titulo: 'Ministro das Festinhas', texto: 'Fez 25 festinhas ao Simão.' },
  { id: 'surdo', titulo: 'Ouvidos de Salsicha', texto: 'O Simão fez-se de surdo quando o chamaste.' },
  { id: 'campeao', titulo: 'Campeão da Rua', texto: 'Ganhou uma porrada ao Personaije.' },
  { id: 'tri-ko', titulo: 'Três K.O. Seguidos', texto: 'Deitou o Personaije por K.O. três rondas seguidas.' },
  { id: 'limpa', titulo: 'Vitória Sem Mácula', texto: 'Ganhou uma porrada sem perder uma ronda.' },
  { id: 'combo', titulo: 'Combo Revolucionário', texto: 'Acertou cinco socos seguidos.' },
  { id: 'derrota', titulo: 'Derrota Estratégica', texto: 'Perdeu uma porrada. Estava a deixá-lo ganhar, claro.' },
  { id: 'cam01', titulo: 'Estrela da CAM 01', texto: 'Apanhado pela câmara da garagem três vezes.' },
  { id: 'fuga', titulo: 'Fuga Heroica', texto: 'Fugiu do Personaije a meio da discussão.' },
  { id: 'resposta', titulo: 'Resolvido Lá Fora', texto: 'Apanhado na garagem, respondeu com porrada.' },
  { id: 'sesta', titulo: 'Sesta Governamental', texto: 'Adormeceu na cama oficial do Líder.' },
  { id: 'turno', titulo: 'Turno da Noite', texto: 'Fumou três ganzas de madrugada sem acordar o Personaije. O Estado nunca dorme.' },
  { id: 'trabalhador', titulo: 'Trabalhador Exemplar', texto: 'Cumpriu as três tarefas do dia.' },
]
