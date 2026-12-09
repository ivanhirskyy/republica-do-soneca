import { useCallback, useEffect, useState } from 'react'
import type { Senha } from './data'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** useState que sobrevive a recarregar a página (localStorage), sincronizado entre abas. */
export function usePersistente<T>(key: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => read(key, inicial))

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(valor))
    } catch {
      /* modo privado: fica só em memória */
    }
  }, [key, valor])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setValor(read(key, inicial))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return [valor, setValor] as const
}

export interface Resgate {
  codigo: string
  em: string // ISO
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function gerarCodigo(): string {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  return 'SNH-' + Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('')
}

export function novoId(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return 'x-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/* ---------- Links de partilha: a senha viaja dentro do URL ---------- */

function toBase64Url(s: string) {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  bytes.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function linkDaSenha(senha: Senha): string {
  const url = new URL(window.location.href)
  url.hash = 'senha=' + toBase64Url(JSON.stringify(senha))
  return url.toString()
}

export function senhaDoHash(hash: string): Senha | null {
  const m = hash.match(/senha=([A-Za-z0-9_-]+)/)
  if (!m) return null
  try {
    const s = JSON.parse(fromBase64Url(m[1])) as Senha
    if (!s.id || !s.titulo || typeof s.desconto !== 'number') return null
    s.desconto = Math.max(1, Math.min(100, Math.round(s.desconto)))
    return s
  } catch {
    return null
  }
}

export async function avisarDiscord(mensagem: string): Promise<boolean> {
  const url = import.meta.env.VITE_DISCORD_WEBHOOK_URL as string | undefined
  if (!url) return false
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: mensagem, username: 'Ministério das Senhas' }),
    })
    return r.ok
  } catch {
    return false
  }
}

export function useCopiar() {
  const [copiado, setCopiado] = useState(false)
  const copiar = useCallback(async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = texto
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1800)
  }, [])
  return { copiado, copiar }
}
