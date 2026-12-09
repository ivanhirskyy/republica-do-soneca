// O token do GitHub do CMS vai no site cifrado com a palavra-passe (PBKDF2 + AES-GCM).
// Sem a palavra-passe não se consegue usar. Para o criar: scripts/cifrar-token.mjs.

export interface Cofre {
  v: 1
  it: number
  salt: string
  iv: string
  ct: string
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export async function abrirCofre(cofre: Cofre, palavraPasse: string): Promise<string | null> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(palavraPasse), 'PBKDF2', false, ['deriveKey'])
  const chave = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64(cofre.salt), iterations: cofre.it, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  try {
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(cofre.iv) }, chave, b64(cofre.ct))
    return new TextDecoder().decode(claro)
  } catch {
    return null // palavra-passe errada
  }
}
