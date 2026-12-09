import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles.css'
import { CATEGORIAS, EMISSORES, NOME_RARIDADE, raridade, type Categoria, type Emissor, type Senha } from '../data'
import senhasJson from '../senhas.json'
import { Cupao } from '../components/Senhas'
import cofreJson from './cofre.json'
import { abrirCofre, type Cofre } from './cofre'

// Ministério das Senhas: quem sabe a palavra-passe emite e retira senhas do site.
// Cada pedido é um issue no repositório; o workflow "Senhas" trata dele e volta a publicar o site.

const REPO = (import.meta.env.VITE_REPO as string | undefined) ?? 'ivanhirskyy/republica-do-soneca'
const API = `https://api.github.com/repos/${REPO}`
const cofre = cofreJson as Cofre
const SENHAS = (senhasJson as Senha[]).slice().sort((a, b) => b.serie - a.serie)
const NOME_CATEGORIA_FORM: Record<Categoria, string> = { jogo: 'Jogos', comida: 'Comida', saida: 'Saídas', simao: 'Don Simão', outro: 'Diversos' }

interface Pedido {
  numero: number
  url: string
  tipo: 'emitir' | 'retirar'
  titulo: string
  estado: 'enviado' | 'feito' | 'erro'
  msg?: string
}

async function github(token: string, caminho: string, init?: RequestInit) {
  const r = await fetch(API + caminho, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
  })
  if (r.status === 401) throw new Error('O token do Ministério expirou ou foi revogado. Avisa o Bacardi.')
  if (!r.ok) throw new Error(`O GitHub respondeu ${r.status}. Tenta outra vez daqui a pouco.`)
  return r.json()
}

function Porta({ onAbrir }: { onAbrir: (token: string) => void }) {
  const [pp, setPp] = useState('')
  const [erro, setErro] = useState('')
  const [aAbrir, setAAbrir] = useState(false)
  const semCofre = !cofre.it
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault()
    setAAbrir(true)
    setErro('')
    const token = await abrirCofre(cofre, pp.trim())
    setAAbrir(false)
    if (token) onAbrir(token)
    else setErro('Palavra-passe errada. O Ministério não reconhece este camarada.')
  }
  return (
    <form className="min__porta" onSubmit={entrar}>
      <h1 className="min__titulo">Ministério das Senhas</h1>
      <p className="min__lead">Acesso reservado ao Comité Central dos Rapazes. Mostra a palavra-passe ao guarda.</p>
      {semCofre ? (
        <p className="min__aviso">O cofre do Ministério ainda não foi configurado.</p>
      ) : (
        <>
          <label className="form__campo">
            <span>Palavra-passe</span>
            <input className="campo" type="password" autoComplete="current-password" required value={pp} onChange={(e) => setPp(e.target.value)} />
          </label>
          {erro && (
            <p className="min__erro" role="alert">
              {erro}
            </p>
          )}
          <button className="btn btn--ouro" type="submit" disabled={aAbrir}>
            {aAbrir ? 'A verificar…' : 'Entrar'}
          </button>
        </>
      )}
    </form>
  )
}

const corpoEmitir = (f: Form) =>
  [
    ['O que é que os rapazes pagam?', f.titulo],
    ['Desconto (%)', String(f.desconto)],
    ['Condição', f.condicao],
    ['Quem paga', f.emissor],
    ['Categoria', NOME_CATEGORIA_FORM[f.categoria]],
    ['Válida até (opcional)', f.validade || '_No response_'],
  ]
    .map(([k, v]) => `### ${k}\n\n${v}`)
    .join('\n\n') + '\n\n---\nEmitida pelo Ministério das Senhas.'

interface Form {
  titulo: string
  desconto: number
  condicao: string
  emissor: Emissor
  categoria: Categoria
  validade: string
}
const FORM_VAZIO: Form = { titulo: '', desconto: 30, condicao: '', emissor: 'Os rapazes', categoria: 'comida', validade: '' }

function Painel({ token }: { token: string }) {
  const [form, setForm] = useState<Form>(FORM_VAZIO)
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [erro, setErro] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const retiradas = useMemo(() => new Set(pedidos.filter((p) => p.tipo === 'retirar').map((p) => p.titulo)), [pedidos])
  const proxima = Math.max(0, ...SENHAS.map((s) => s.serie)) + 1

  // acompanha cada pedido até o bot o fechar (publicado) ou responder com um erro
  useEffect(() => {
    if (!pedidos.some((p) => p.estado === 'enviado')) return
    const id = setInterval(async () => {
      for (const p of pedidos.filter((x) => x.estado === 'enviado')) {
        try {
          const issue = await github(token, `/issues/${p.numero}`)
          const comentarios = issue.comments ? await github(token, `/issues/${p.numero}/comments`) : []
          const ultimo: string = comentarios.at(-1)?.body ?? ''
          const novo: Partial<Pedido> =
            issue.state === 'closed'
              ? { estado: 'feito', msg: p.tipo === 'emitir' ? 'Publicada. Aparece no site daqui a um minuto.' : 'Retirada do site.' }
              : ultimo.startsWith('❌')
                ? { estado: 'erro', msg: ultimo.replace(/^❌\s*/, '').split('\n')[0] }
                : {}
          if (novo.estado) setPedidos((ps) => ps.map((x) => (x.numero === p.numero ? { ...x, ...novo } : x)))
        } catch {
          /* tenta na próxima volta */
        }
      }
    }, 8000)
    return () => clearInterval(id)
  }, [pedidos, token])

  const pedir = async (tipo: Pedido['tipo'], titulo: string, corpo: string, etiqueta: string) => {
    const issue = await github(token, '/issues', {
      method: 'POST',
      body: JSON.stringify({ title: `${tipo === 'emitir' ? 'Senha' : 'Retirar senha'}: ${titulo}`, body: corpo, labels: [etiqueta] }),
    })
    setPedidos((ps) => [{ numero: issue.number, url: issue.html_url, tipo, titulo, estado: 'enviado' }, ...ps])
  }

  const emitir = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    setAEnviar(true)
    try {
      await pedir('emitir', form.titulo.trim(), corpoEmitir({ ...form, titulo: form.titulo.trim(), condicao: form.condicao.trim() }), 'senha')
      setForm(FORM_VAZIO)
    } catch (err) {
      setErro((err as Error).message)
    }
    setAEnviar(false)
  }

  const retirar = async (s: Senha) => {
    if (!confirm(`Retirar do site a senha Nº ${String(s.serie).padStart(4, '0')} "${s.titulo}"?`)) return
    setErro('')
    try {
      await pedir('retirar', s.titulo, `### Senha a retirar\n\n${s.id}\n\n### Título\n\n${s.titulo}\n\n---\nPedido do Ministério das Senhas.`, 'retirar-senha')
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  const previa: Senha = {
    id: 'previa',
    serie: proxima,
    titulo: form.titulo || 'O que é que os rapazes pagam?',
    desconto: form.desconto,
    condicao: form.condicao || 'A condição aparece aqui.',
    emissor: form.emissor,
    categoria: form.categoria,
    validade: form.validade || undefined,
  }

  return (
    <div className="min__painel">
      <section className="min__folha" aria-labelledby="emitir-titulo">
        <h2 id="emitir-titulo" className="min__sub">
          Emitir senha para o site
        </h2>
        <form className="form" onSubmit={emitir}>
          <label className="form__campo form__campo--largo">
            <span>O que é que os rapazes pagam?</span>
            <input className="campo" required maxLength={70} placeholder="Ex.: Kebab nos Melhores Kebabs" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
          </label>
          <label className="form__campo form__campo--largo">
            <span>
              Desconto: <strong>{form.desconto}%</strong>{' '}
              <em className={`form__rar cupao__rar--${raridade(form.desconto)}`}>{NOME_RARIDADE[raridade(form.desconto)]}</em>
            </span>
            <input type="range" min={5} max={100} step={5} value={form.desconto} onChange={(e) => setForm({ ...form, desconto: Number(e.target.value) })} />
          </label>
          <label className="form__campo form__campo--largo">
            <span>Condição</span>
            <textarea className="campo" required rows={2} maxLength={160} placeholder="Ex.: Só se jogares connosco até ao fim, sem sair da call ofendido." value={form.condicao} onChange={(e) => setForm({ ...form, condicao: e.target.value })} />
          </label>
          <label className="form__campo">
            <span>Quem paga</span>
            <select className="campo" value={form.emissor} onChange={(e) => setForm({ ...form, emissor: e.target.value as Emissor })}>
              {EMISSORES.map((em) => (
                <option key={em}>{em}</option>
              ))}
            </select>
          </label>
          <label className="form__campo">
            <span>Categoria</span>
            <select className="campo" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as Categoria })}>
              {Object.entries(CATEGORIAS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="form__campo">
            <span>Válida até (opcional)</span>
            <input className="campo" type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} />
          </label>
          <div className="form__campo form__campo--largo min__previa" aria-label="Pré-visualização">
            <Cupao senha={previa} acabadaDeCarimbar={false} onResgatar={() => {}} />
          </div>
          {erro && (
            <p className="min__erro form__campo--largo" role="alert">
              {erro}
            </p>
          )}
          <div className="form__campo--largo">
            <button className="btn btn--ouro" type="submit" disabled={aEnviar}>
              {aEnviar ? 'A enviar…' : 'Emitir senha'}
            </button>
          </div>
        </form>
      </section>

      <aside className="min__lado">
        {pedidos.length > 0 && (
          <section className="min__folha" aria-labelledby="pedidos-titulo">
            <h2 id="pedidos-titulo" className="min__sub">
              Pedidos desta sessão
            </h2>
            <ul className="min__lista" aria-live="polite">
              {pedidos.map((p) => (
                <li key={p.numero} className={`min__pedido min__pedido--${p.estado}`}>
                  <span>
                    {p.tipo === 'emitir' ? 'Emitir' : 'Retirar'}: <strong>{p.titulo}</strong>
                  </span>
                  <span className="min__estado">
                    {p.estado === 'enviado' ? 'O bot está a tratar (1 a 2 minutos)…' : p.msg}{' '}
                    <a href={p.url} target="_blank" rel="noreferrer">
                      #{p.numero}
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="min__folha" aria-labelledby="site-titulo">
          <h2 id="site-titulo" className="min__sub">
            Senhas no site
          </h2>
          <ul className="min__lista">
            {SENHAS.map((s) => (
              <li key={s.id} className="min__linha">
                <span className="min__num">Nº {String(s.serie).padStart(4, '0')}</span>
                <span className="min__desc">
                  <strong>{s.desconto}%</strong> {s.titulo}
                  <small>{s.emissor}</small>
                </span>
                {retiradas.has(s.titulo) ? (
                  <span className="min__estado">A retirar</span>
                ) : (
                  <button className="btn btn--fantasma min__retirar" onClick={() => retirar(s)}>
                    Retirar
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="min__nota">A lista é a do site publicado; senhas acabadas de emitir aparecem aqui quando recarregares a página.</p>
        </section>
      </aside>
    </div>
  )
}

function Ministerio() {
  const [token, setToken] = useState<string | null>(null)
  return (
    <div className="min">
      <header className="min__topo">
        <a className="min__marca" href={import.meta.env.BASE_URL}>
          <span aria-hidden="true">★</span> República Popular do Soneca
        </a>
        <a className="min__voltar" href={import.meta.env.BASE_URL + '#senhas'}>
          Voltar ao cofre
        </a>
      </header>
      <main className="min__main">{token ? <Painel token={token} /> : <Porta onAbrir={setToken} />}</main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Ministerio />
  </StrictMode>,
)
