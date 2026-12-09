// Lê o corpo de um issue "Nova senha" (formulário do GitHub), valida e adiciona/atualiza a senha em src/senhas.json.
// Uso (no workflow): CORPO, NUMERO e AUTOR em variáveis de ambiente. Escreve serie/titulo em $GITHUB_OUTPUT.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const FICHEIRO = new URL('../src/senhas.json', import.meta.url)
const EMISSORES = ['Os rapazes', 'Bacardi', 'Snape', 'Meitolz', 'Absinto']
const CATEGORIAS = { Jogos: 'jogo', Comida: 'comida', 'Saídas': 'saida', 'Don Simão': 'simao', Diversos: 'outro' }

function falhar(msg) {
  console.error(msg)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `erro=${msg.replace(/\n/g, ' ')}\n`)
  process.exit(1)
}

// o formulário gera secções "### Etiqueta\n\nvalor"
const corpo = (process.env.CORPO ?? '').replace(/\r\n/g, '\n')
const campos = {}
for (const bloco of corpo.split(/^### /m).slice(1)) {
  const [etiqueta, ...resto] = bloco.split('\n')
  // um rodapé depois de uma linha "---" (ex.: o do Ministério) não conta para o último campo
  const valor = resto.join('\n').split(/^---\s*$/m)[0].trim()
  campos[etiqueta.trim()] = valor === '_No response_' ? '' : valor
}
const campo = (inicio) => Object.entries(campos).find(([k]) => k.startsWith(inicio))?.[1] ?? ''

const titulo = campo('O que é que os rapazes pagam').replace(/\s+/g, ' ').trim()
const desconto = Number(campo('Desconto'))
const condicao = campo('Condição').replace(/\s+/g, ' ').trim()
const emissor = campo('Quem paga')
const categoria = CATEGORIAS[campo('Categoria')]
const validade = campo('Válida até')

if (!titulo) falhar('Falta dizer o que é que os rapazes pagam.')
if (titulo.length > 70) falhar(`O título tem ${titulo.length} caracteres; o máximo é 70.`)
if (!Number.isInteger(desconto) || desconto < 1 || desconto > 100) falhar('O desconto tem de ser um número inteiro entre 1 e 100.')
if (!condicao) falhar('Falta a condição.')
if (condicao.length > 160) falhar(`A condição tem ${condicao.length} caracteres; o máximo é 160.`)
if (!EMISSORES.includes(emissor)) falhar(`"Quem paga" tem de ser um de: ${EMISSORES.join(', ')}.`)
if (!categoria) falhar('Categoria inválida.')
if (validade && !/^\d{4}-\d{2}-\d{2}$/.test(validade)) falhar('A validade tem de estar no formato AAAA-MM-DD (ex.: 2027-01-31).')

const senhas = JSON.parse(readFileSync(FICHEIRO, 'utf8'))
const id = `gh-${process.env.NUMERO}`
const existente = senhas.find((s) => s.id === id)
const senha = {
  id,
  serie: existente?.serie ?? Math.max(0, ...senhas.map((s) => s.serie)) + 1,
  titulo,
  desconto,
  condicao,
  emissor,
  categoria,
  ...(validade ? { validade } : {}),
}
if (existente) senhas[senhas.indexOf(existente)] = senha
else senhas.push(senha)
writeFileSync(FICHEIRO, JSON.stringify(senhas, null, 2) + '\n')

console.log(`${existente ? 'Atualizada' : 'Emitida'} a senha Nº ${senha.serie}: ${desconto}% — ${titulo}`)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `serie=${String(senha.serie).padStart(4, '0')}\nacao=${existente ? 'atualizada' : 'emitida'}\n`)
}
