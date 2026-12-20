// O ecrã de carregar (o #carregar do casa.html, que já se vê antes do JS): enquanto os modelos chegam mostra o
// progresso a sério (o DefaultLoadingManager do three, via useProgress), quem está a chegar e umas frases de
// propaganda a rodar; quando está tudo (e a cena já desenhou), desaparece devagar e sai da página.
import { useProgress } from '@react-three/drei'
import { useEffect, useRef } from 'react'

const FRASES = [
  'A Residência está a ser limpa para o Líder…',
  'O Personaije está a estacionar a mota…',
  'A afofar as almofadas de Sua Majestade…',
  'O Simão está a ser escovado para a visita…',
  'A aspirar o tapete da sala, por decreto…',
  'O Ministério garante: está tudo em ordem.',
  'A pôr o hino a tocar baixinho…',
  'A esconder a loiça suja do Personaije…',
]

/** quem está a chegar, pelo nome do ficheiro */
function quem(url: string) {
  if (/soneca/.test(url)) return 'A acordar o Rei Soneca'
  if (/personagem|personaije/.test(url)) return 'A chamar o Personaije'
  if (/simao/.test(url)) return 'A soltar o Simão'
  return 'A arrumar a casa'
}

const CAPTURA = new URLSearchParams(location.search).has('captura')
/** sem nada carregado ao fim disto (ou a demorar demais), sai na mesma */
const NADA_MS = 6000
const MAX_MS = 45000

export function Carregar() {
  const { active, progress, item, total } = useProgress()
  const el = useRef<HTMLElement | null>(null)
  if (!el.current) el.current = document.getElementById('carregar')
  /** o que se mostra só anda para a frente (aparecem ficheiros novos a meio e o total cresce) */
  const visto = useRef(0)
  const feito = useRef(false)
  const totalAgora = useRef(total)
  totalAgora.current = total

  const acabar = () => {
    const e = el.current
    if (!e || feito.current) return
    feito.current = true
    const barra = e.querySelector<HTMLElement>('.carregar-barra span')
    if (barra) barra.style.width = '100%'
    if (CAPTURA) {
      e.remove()
      return
    }
    // (dois fotogramas para a cena aparecer por baixo antes de se tirar o pano)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        e.classList.add('pronto')
        setTimeout(() => e.remove(), 800)
      }),
    )
  }

  // as frases a rodar
  useEffect(() => {
    const frase = el.current?.querySelector<HTMLElement>('.carregar-frase')
    if (!frase) return
    let i = 0
    let troca = 0
    const t = setInterval(() => {
      frase.classList.add('a-mudar')
      troca = window.setTimeout(() => {
        i = (i + 1) % FRASES.length
        frase.textContent = FRASES[i]
        frase.classList.remove('a-mudar')
      }, 300)
    }, 2600)
    const nada = setTimeout(() => totalAgora.current === 0 && acabar(), NADA_MS)
    const max = setTimeout(acabar, MAX_MS)
    return () => {
      clearInterval(t)
      clearTimeout(troca)
      clearTimeout(nada)
      clearTimeout(max)
    }
    // (só ao montar)
  }, [])

  // o progresso
  useEffect(() => {
    const e = el.current
    if (!e || feito.current || total === 0) return
    // até estar tudo a barra não chega ao fim
    visto.current = Math.max(visto.current, Math.min(96, progress))
    const barra = e.querySelector<HTMLElement>('.carregar-barra')
    barra?.classList.add('real')
    const pega = barra?.querySelector<HTMLElement>('span')
    if (pega) pega.style.width = `${visto.current}%`
    const conta = e.querySelector<HTMLElement>('.carregar-conta')
    if (conta) conta.textContent = `${active && item ? quem(item) : 'A acender as luzes'}… ${Math.round(visto.current)} %`
    if (active) return
    // parou de carregar: espera um pouco, pode vir outra leva (o Simão começa depois do Soneca)
    const t = setTimeout(acabar, 450)
    return () => clearTimeout(t)
  }, [active, progress, item, total])

  return null
}
