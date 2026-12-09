import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ALCUNHA_EMISSOR,
  CATEGORIAS,
  EMISSORES,
  NOME_RARIDADE,
  SENHAS_BASE,
  raridade,
  type Categoria,
  type Emissor,
  type Senha,
} from '../data'
import { avisarDiscord, gerarCodigo, linkDaSenha, novoId, senhaDoHash, useCopiar, usePersistente, type Resgate } from '../store'

// repositório no GitHub (definido no build do GitHub Pages), para emitir senhas que ficam no site
const REPO = import.meta.env.VITE_REPO as string | undefined

const fmtData = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })

function expirada(s: Senha) {
  if (!s.validade) return false
  return new Date(s.validade + 'T23:59:59') < new Date()
}

function mensagemDiscord(s: Senha, r: Resgate) {
  return `🎟️ O Camarada Soneca resgatou a senha Nº ${String(s.serie).padStart(4, '0')}: **${s.desconto}% — ${s.titulo}**, emitida por ${s.emissor}. Código ${r.codigo}. Os rapazes que preparem a carteira.`
}

function Cupao({
  senha,
  resgate,
  acabadaDeCarimbar,
  onResgatar,
  onRemover,
}: {
  senha: Senha
  resgate?: Resgate
  acabadaDeCarimbar: boolean
  onResgatar: () => void
  onRemover?: () => void
}) {
  const rar = raridade(senha.desconto)
  const exp = expirada(senha)
  const estado = resgate ? 'resgatada' : exp ? 'expirada' : 'disponivel'
  return (
    <div className="cupao-sombra">
    <article className={`cupao cupao--${rar} cupao--${estado}`} aria-label={`Senha de ${senha.desconto}%: ${senha.titulo}`}>
      <div className="cupao__canhoto">
        <span className={`cupao__pct ${senha.desconto >= 100 ? 'cupao__pct--tres' : ''}`}>
          {senha.desconto}
          <small>%</small>
        </span>
        <span className="cupao__desc">{senha.desconto === 100 ? 'pago pelos rapazes' : 'de desconto'}</span>
      </div>
      <div className="cupao__corpo">
        <div className="cupao__topo">
          <span className="cupao__serie">Nº {String(senha.serie).padStart(4, '0')}</span>
          <span className={`cupao__rar cupao__rar--${rar}`}>{NOME_RARIDADE[rar]}</span>
        </div>
        <h3 className="cupao__titulo">{senha.titulo}</h3>
        <p className="cupao__cond">{senha.condicao}</p>
        <div className="cupao__pe">
          <span className="cupao__emissor">
            Emitida por <strong>{ALCUNHA_EMISSOR[senha.emissor] ?? senha.emissor}</strong>
            {senha.validade && <>, válida até {fmtData(senha.validade)}</>}
          </span>
          {estado === 'disponivel' && (
            <button className="btn btn--carimbo" onClick={onResgatar}>
              Resgatar
            </button>
          )}
          {resgate && <span className="cupao__codigo">{resgate.codigo}</span>}
        </div>
        {onRemover && !resgate && (
          <button className="cupao__remover" onClick={onRemover} aria-label={`Rasgar a senha ${senha.titulo}`}>
            Rasgar
          </button>
        )}
      </div>
      {resgate && <span className={`carimbo ${acabadaDeCarimbar ? 'carimbo--agora' : ''}`}>Resgatada</span>}
      {!resgate && exp && <span className="carimbo carimbo--azul">Expirada</span>}
    </article>
    </div>
  )
}

function Dialogo({ aberto, onFechar, children, titulo }: { aberto: boolean; onFechar: () => void; children: React.ReactNode; titulo: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])
  return (
    <dialog
      ref={ref}
      className="dialogo"
      onClose={onFechar}
      onClick={(e) => e.target === ref.current && onFechar()}
      aria-label={titulo}
    >
      <div className="dialogo__in">
        <h2 className="dialogo__titulo">{titulo}</h2>
        {children}
      </div>
    </dialog>
  )
}

const VAZIA = {
  titulo: '',
  desconto: 50,
  condicao: '',
  emissor: 'Os rapazes' as Emissor,
  categoria: 'comida' as Categoria,
  validade: '',
}

export default function Senhas({ onToast }: { onToast: (m: string) => void }) {
  const [extras, setExtras] = usePersistente<Senha[]>('soneca:senhas-extra', [])
  const [resgates, setResgates] = usePersistente<Record<string, Resgate>>('soneca:resgates', {})
  const [rasgadas, setRasgadas] = usePersistente<string[]>('soneca:rasgadas', [])
  const [filtro, setFiltro] = useState<'disponiveis' | 'resgatadas'>('disponiveis')
  const [aResgatar, setAResgatar] = useState<Senha | null>(null)
  const [talao, setTalao] = useState<{ senha: Senha; resgate: Resgate; avisado: boolean } | null>(null)
  const [carimbada, setCarimbada] = useState<string | null>(null)
  const [emitir, setEmitir] = useState(false)
  const [form, setForm] = useState(VAZIA)
  const [linkGerado, setLinkGerado] = useState<string | null>(null)
  const copiarTalao = useCopiar()
  const copiarLink = useCopiar()

  // Senhas recebidas por link (#senha=...)
  useEffect(() => {
    const receber = () => {
      const s = senhaDoHash(window.location.hash)
      if (!s) return
      setExtras((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]))
      setRasgadas((prev) => prev.filter((id) => id !== s.id))
      history.replaceState(null, '', window.location.pathname + window.location.search + '#senhas')
      onToast(`Nova senha recebida do ${s.emissor === 'Os rapazes' ? 'Comité Central' : 'Camarada ' + s.emissor}: ${s.desconto}% em ${s.titulo}`)
      setTimeout(() => document.getElementById('senhas')?.scrollIntoView({ behavior: 'smooth' }), 300)
    }
    receber()
    window.addEventListener('hashchange', receber)
    return () => window.removeEventListener('hashchange', receber)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const todas = useMemo(
    () => [...extras, ...SENHAS_BASE].filter((s) => !rasgadas.includes(s.id)),
    [extras, rasgadas],
  )
  // a senha acabada de carimbar fica à vista até se mudar de separador
  const disponiveis = todas.filter((s) => !resgates[s.id] || s.id === carimbada)
  const resgatadas = todas
    .filter((s) => resgates[s.id])
    .sort((a, b) => resgates[b.id].em.localeCompare(resgates[a.id].em))
  const lista = filtro === 'disponiveis' ? disponiveis : resgatadas
  const poupado = resgatadas.length
  const porUsar = todas.filter((s) => !resgates[s.id]).length

  const confirmarResgate = async () => {
    if (!aResgatar) return
    const r: Resgate = { codigo: gerarCodigo(), em: new Date().toISOString() }
    const s = aResgatar
    setResgates((prev) => ({ ...prev, [s.id]: r }))
    setAResgatar(null)
    setCarimbada(s.id)
    const avisado = await avisarDiscord(mensagemDiscord(s, r))
    setTimeout(() => setTalao({ senha: s, resgate: r, avisado }), 950)
  }

  const proximaSerie = () => Math.max(0, ...todas.map((s) => s.serie), ...extras.map((s) => s.serie)) + 1

  const emitirSenha = (e: React.FormEvent) => {
    e.preventDefault()
    const s: Senha = {
      id: novoId(),
      serie: proximaSerie(),
      titulo: form.titulo.trim(),
      desconto: Math.max(1, Math.min(100, Math.round(form.desconto))),
      condicao: form.condicao.trim() || 'Sem condições. O Comité está generoso hoje.',
      emissor: form.emissor,
      categoria: form.categoria,
      ...(form.validade ? { validade: form.validade } : {}),
    }
    setExtras((prev) => [s, ...prev])
    const link = linkDaSenha(s)
    setLinkGerado(link)
    history.replaceState(null, '', window.location.pathname + window.location.search + '#senhas')
  }

  const fecharEmitir = () => {
    setEmitir(false)
    setLinkGerado(null)
    setForm(VAZIA)
  }

  return (
    <section id="senhas" className="cofre" aria-labelledby="senhas-titulo">
      <div className="cofre__cab">
        <div>
          <h2 id="senhas-titulo" className="titulo-seccao">
            Senhas de Subsídio
          </h2>
          <p className="cofre__lead">
            O Comité Central dos Rapazes paga uma parte para o Líder sair de casa. Escolhe uma senha, carrega em
            resgatar e manda o talão no Discord.
          </p>
        </div>
        <div className="cofre__acoes">
          <div className="seletor" role="tablist" aria-label="Filtrar senhas">
            <button role="tab" aria-selected={filtro === 'disponiveis'} onClick={() => {
                setFiltro('disponiveis')
                setCarimbada(null)
              }}>
              Por usar <span>{porUsar}</span>
            </button>
            <button role="tab" aria-selected={filtro === 'resgatadas'} onClick={() => {
                setFiltro('resgatadas')
                setCarimbada(null)
              }}>
              Resgatadas <span>{poupado}</span>
            </button>
          </div>
          <button className="btn btn--ouro" onClick={() => setEmitir(true)}>
            Emitir nova senha
          </button>
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="cofre__vazio">
          {filtro === 'disponiveis' ? (
            <>
              <p>O Líder gastou todas as senhas. Os rapazes têm de emitir mais.</p>
              <button className="btn btn--ouro" onClick={() => setEmitir(true)}>
                Emitir nova senha
              </button>
            </>
          ) : (
            <p>Ainda nenhuma senha resgatada. O Líder continua em casa, como previsto.</p>
          )}
        </div>
      ) : (
        <div className="cofre__grelha">
          {lista.map((s) => (
            <Cupao
              key={s.id}
              senha={s}
              resgate={resgates[s.id]}
              acabadaDeCarimbar={carimbada === s.id}
              onResgatar={() => setAResgatar(s)}
              onRemover={s.id.startsWith('x-') ? () => setRasgadas((p) => [...p, s.id]) : undefined}
            />
          ))}
        </div>
      )}

      {/* Confirmar resgate */}
      <Dialogo aberto={!!aResgatar} onFechar={() => setAResgatar(null)} titulo="Confirmar resgate">
        {aResgatar && (
          <>
            <p className="dialogo__texto">
              Vais resgatar <strong>{aResgatar.desconto}% em {aResgatar.titulo.toLowerCase()}</strong>. Ao resgatar, o
              Líder compromete-se a sair de casa e a cumprir a condição:
            </p>
            <blockquote className="dialogo__cond">{aResgatar.condicao}</blockquote>
            <div className="dialogo__botoes">
              <button className="btn btn--fantasma" onClick={() => setAResgatar(null)}>
                Fico em casa
              </button>
              <button className="btn btn--carimbo" onClick={confirmarResgate} autoFocus>
                Resgatar senha
              </button>
            </div>
          </>
        )}
      </Dialogo>

      {/* Talão do resgate */}
      <Dialogo aberto={!!talao} onFechar={() => setTalao(null)} titulo="Senha resgatada">
        {talao && (
          <>
            <div className="talao">
              <span className="talao__lbl">Código de resgate</span>
              <span className="talao__codigo">{talao.resgate.codigo}</span>
              <span className="talao__det">
                {talao.senha.desconto}% em {talao.senha.titulo}, pago por {talao.senha.emissor}
              </span>
            </div>
            <p className="dialogo__texto">
              {talao.avisado
                ? 'O Ministério já avisou os rapazes no Discord. Agora é só aparecer.'
                : 'Copia a mensagem e cola no Discord. Sem talão, os rapazes não pagam.'}
            </p>
            <div className="dialogo__botoes">
              <button className="btn btn--fantasma" onClick={() => setTalao(null)}>
                Fechar
              </button>
              <button className="btn btn--ouro" onClick={() => copiarTalao.copiar(mensagemDiscord(talao.senha, talao.resgate))}>
                {copiarTalao.copiado ? 'Mensagem copiada' : 'Copiar mensagem para o Discord'}
              </button>
            </div>
          </>
        )}
      </Dialogo>

      {/* Emitir senha */}
      <Dialogo aberto={emitir} onFechar={fecharEmitir} titulo={linkGerado ? 'Senha emitida' : 'Emitir senha de subsídio'}>
        {linkGerado ? (
          <>
            <p className="dialogo__texto">
              Manda este link ao Soneca. Quando ele o abrir, a senha entra diretamente no cofre dele.
            </p>
            <input className="campo campo--link" readOnly value={linkGerado} onFocus={(e) => e.currentTarget.select()} aria-label="Link da senha" />
            <div className="dialogo__botoes">
              <button className="btn btn--fantasma" onClick={fecharEmitir}>
                Fechar
              </button>
              <button className="btn btn--ouro" onClick={() => copiarLink.copiar(linkGerado)}>
                {copiarLink.copiado ? 'Link copiado' : 'Copiar link'}
              </button>
            </div>
          </>
        ) : (
          <form className="form" onSubmit={emitirSenha}>
            {REPO && (
              <p className="dialogo__texto form__campo--largo">
                Este formulário gera um link só para o Soneca. Para a senha ficar no site para toda a gente,{' '}
                <a href={`https://github.com/${REPO}/issues/new?template=nova-senha.yml`} target="_blank" rel="noreferrer">
                  emite-a no GitHub
                </a>
                .
              </p>
            )}
            <label className="form__campo form__campo--largo">
              <span>O que é que os rapazes pagam?</span>
              <input
                className="campo"
                required
                maxLength={70}
                placeholder="Ex.: Kebab nos Melhores Kebabs"
                value={form.titulo}
                onChange={(e) => setForm({ ...form, titulo: e.target.value })}
              />
            </label>
            <label className="form__campo form__campo--largo">
              <span>
                Desconto: <strong>{form.desconto}%</strong>{' '}
                <em className={`form__rar cupao__rar--${raridade(form.desconto)}`}>{NOME_RARIDADE[raridade(form.desconto)]}</em>
              </span>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={form.desconto}
                onChange={(e) => setForm({ ...form, desconto: Number(e.target.value) })}
              />
            </label>
            <label className="form__campo form__campo--largo">
              <span>Condição</span>
              <textarea
                className="campo"
                rows={2}
                maxLength={160}
                placeholder="Ex.: Só se jogares connosco até ao fim, sem sair da call ofendido."
                value={form.condicao}
                onChange={(e) => setForm({ ...form, condicao: e.target.value })}
              />
            </label>
            <label className="form__campo">
              <span>Quem paga</span>
              <select className="campo" value={form.emissor} onChange={(e) => setForm({ ...form, emissor: e.target.value as Emissor })}>
                {EMISSORES.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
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
            <div className="dialogo__botoes form__campo--largo">
              <button type="button" className="btn btn--fantasma" onClick={fecharEmitir}>
                Cancelar
              </button>
              <button type="submit" className="btn btn--ouro">
                Emitir senha
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </section>
  )
}
