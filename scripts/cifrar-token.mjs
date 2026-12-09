// Cifra o token do GitHub do CMS com a palavra-passe e grava src/cms/cofre.json (é este ficheiro que vai no site).
// Uso: CMS_PALAVRA_PASSE=... node scripts/cifrar-token.mjs <ficheiro-com-o-token>
import { readFileSync, writeFileSync } from 'node:fs'
import { webcrypto as crypto } from 'node:crypto'

const token = readFileSync(process.argv[2], 'utf8').trim()
const palavraPasse = process.env.CMS_PALAVRA_PASSE
if (!token || !palavraPasse) {
  console.error('Uso: CMS_PALAVRA_PASSE=... node scripts/cifrar-token.mjs <ficheiro-com-o-token>')
  process.exit(1)
}
const it = 600000
const salt = crypto.getRandomValues(new Uint8Array(16))
const iv = crypto.getRandomValues(new Uint8Array(12))
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(palavraPasse), 'PBKDF2', false, ['deriveKey'])
const chave = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(token)))
const b64 = (u) => Buffer.from(u).toString('base64')
writeFileSync(new URL('../src/cms/cofre.json', import.meta.url), JSON.stringify({ v: 1, it, salt: b64(salt), iv: b64(iv), ct: b64(ct) }, null, 2) + '\n')
console.log('src/cms/cofre.json gravado.')
