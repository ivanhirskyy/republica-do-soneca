// Lê o corpo de um issue "Retirar senha" e apaga essa senha de src/senhas.json.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const FICHEIRO = new URL('../src/senhas.json', import.meta.url)
const saida = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${String(v).replace(/\n/g, ' ')}\n`)
const corpo = (process.env.CORPO ?? '').replace(/\r\n/g, '\n')
const m = corpo.match(/### Senha a retirar\s*\n+\s*`?([A-Za-z0-9_-]+)`?/)
if (!m) {
  saida('erro', 'Não encontrei o identificador da senha (secção "Senha a retirar").')
  process.exit(1)
}
const senhas = JSON.parse(readFileSync(FICHEIRO, 'utf8'))
const alvo = senhas.find((s) => s.id === m[1])
if (!alvo) {
  saida('erro', `A senha "${m[1]}" já não está no site.`)
  process.exit(1)
}
writeFileSync(FICHEIRO, JSON.stringify(senhas.filter((s) => s !== alvo), null, 2) + '\n')
console.log(`Retirada a senha Nº ${alvo.serie}: ${alvo.titulo}`)
saida('serie', String(alvo.serie).padStart(4, '0'))
saida('titulo', alvo.titulo)
