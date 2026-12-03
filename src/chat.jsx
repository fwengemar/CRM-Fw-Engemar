import React, { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './lib'
import { Avatar, Botao, inputCls } from './ui'

/* ===================== dados ===================== */
// Uma chamada só traz a lista toda: nome, última mensagem e quantas faltam ler.
export function useConversas(user) {
  const [conversas, setConversas] = useState([])

  const carregar = useCallback(async () => {
    const { data } = await supabase.rpc('minhas_conversas')
    setConversas(data || [])
  }, [])

  useEffect(() => {
    if (!user) return
    carregar()
    const canal = supabase.channel('fw-chat-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, carregar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversa_membros' }, carregar)
      .subscribe()
    const id = setInterval(carregar, 60 * 1000)   // rede caiu, volta sozinho
    return () => { supabase.removeChannel(canal); clearInterval(id) }
  }, [user?.id, carregar])

  const naoLidas = conversas.reduce((s, c) => s + Number(c.nao_lidas || 0), 0)
  return { conversas, naoLidas, recarregar: carregar }
}

const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const diaCheio = (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
const ehHoje = (d) => new Date(d).toDateString() === new Date().toDateString()
const diaDe = (d) => (ehHoje(d) ? 'Hoje' : diaCheio(d))

function quando(d) {
  if (!d) return ''
  if (ehHoje(d)) return hora(d)
  const ontem = new Date(Date.now() - 86400000).toDateString()
  if (new Date(d).toDateString() === ontem) return 'ontem'
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/* ===================== tela ===================== */
export function Chat({ user, perfis, conversas, onRecarregar, abrirConversa, onAbriu }) {
  const [aberta, setAberta] = useState(null)
  const [nova, setNova] = useState(null)      // 'direta' | 'grupo'

  const nomeDe = (id) => perfis.find((p) => p.id === id)?.nome || 'Alguém'

  // link do aviso do celular: /?conversa=<id>
  useEffect(() => {
    if (!abrirConversa || !conversas.length) return
    const c = conversas.find((x) => x.id === abrirConversa)
    if (c) { setAberta(c); onAbriu?.() }
  }, [abrirConversa, conversas])

  // a conversa aberta precisa acompanhar a lista (contador, último texto)
  const atual = aberta ? conversas.find((c) => c.id === aberta.id) || aberta : null

  const titulo = (c) => (c.tipo === 'grupo' ? c.nome || 'Grupo' : nomeDe(c.outro))

  return (
    <div className="flex h-full min-h-0">
      {/* lista */}
      <aside className={'w-full md:w-80 shrink-0 border-r border-slate-200 bg-white flex flex-col min-h-0 '
        + (atual ? 'hidden md:flex' : 'flex')}>
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-800 flex-1">Conversas</h2>
          <button onClick={() => setNova('direta')} title="Conversa particular"
            className="rounded-lg border border-slate-200 px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-50">
            + pessoa
          </button>
          <button onClick={() => setNova('grupo')} title="Novo grupo"
            className="rounded-lg border border-slate-200 px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-50">
            + grupo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {conversas.length === 0 && (
            <p className="px-4 py-8 text-[13px] text-slate-400 text-center leading-relaxed">
              Nenhuma conversa ainda.<br />Comece por <b>+ pessoa</b> ou <b>+ grupo</b>.
            </p>
          )}
          {conversas.map((c) => (
            <button key={c.id} onClick={() => setAberta(c)}
              className={'w-full text-left px-3 py-2.5 border-b border-slate-50 flex items-center gap-3 hover:bg-slate-50 '
                + (atual?.id === c.id ? 'bg-[#0073ea]/5' : '')}>
              {c.tipo === 'grupo'
                ? <span className="w-9 h-9 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-[15px] shrink-0">#</span>
                : <Avatar nome={nomeDe(c.outro)} id={c.outro || 'x'} size={36} />}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-slate-700 flex-1 line-clamp-1">{titulo(c)}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">{quando(c.ultima_em)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-slate-400 flex-1 line-clamp-1">
                    {c.ultimo_autor === user.id ? 'Você: ' : c.tipo === 'grupo' && c.ultimo_autor ? nomeDe(c.ultimo_autor).split(' ')[0] + ': ' : ''}
                    {c.ultimo_texto || 'sem mensagem'}
                  </span>
                  {Number(c.nao_lidas) > 0 && (
                    <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e2445c] text-white text-[10px] font-bold flex items-center justify-center">
                      {c.nao_lidas}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* conversa */}
      <section className={'flex-1 min-w-0 min-h-0 ' + (atual ? 'flex' : 'hidden md:flex')}>
        {atual
          ? <Conversa key={atual.id} conversa={atual} user={user} perfis={perfis}
              titulo={titulo(atual)} onVoltar={() => setAberta(null)} onMexeu={onRecarregar} />
          : <div className="flex-1 flex items-center justify-center text-[13px] text-slate-400 p-6 text-center">
              Escolha uma conversa à esquerda.
            </div>}
      </section>

      {nova && (
        <NovaConversa tipo={nova} user={user} perfis={perfis}
          onFechar={() => setNova(null)}
          onPronto={async (id) => {
            setNova(null)
            await onRecarregar()
            const { data } = await supabase.rpc('minhas_conversas')
            setAberta((data || []).find((c) => c.id === id) || null)
          }} />
      )}
    </div>
  )
}

/* ===================== uma conversa ===================== */
function Conversa({ conversa, user, perfis, titulo, onVoltar, onMexeu }) {
  const [mensagens, setMensagens] = useState([])
  const [membros, setMembros] = useState([])
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState(null)
  const [verMembros, setVerMembros] = useState(false)
  const fim = useRef(null)
  const arquivo = useRef(null)

  const nomeDe = (id) => perfis.find((p) => p.id === id)?.nome || 'Alguém'

  const carregar = useCallback(async () => {
    const [m, mb] = await Promise.all([
      supabase.from('mensagens').select('*').eq('conversa_id', conversa.id)
        .is('excluida_em', null).order('criado_em').limit(300),
      supabase.from('conversa_membros').select('*').eq('conversa_id', conversa.id).is('saiu_em', null),
    ])
    setMensagens(m.data || [])
    setMembros(mb.data || [])
    await supabase.rpc('marcar_lida', { conversa: conversa.id })
    onMexeu?.()
  }, [conversa.id])

  useEffect(() => { carregar() }, [carregar])

  useEffect(() => {
    const canal = supabase.channel('fw-conversa-' + Math.random().toString(36).slice(2))
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'mensagens', filter: 'conversa_id=eq.' + conversa.id },
        carregar)
      .subscribe()
    return () => { supabase.removeChannel(canal) }
  }, [conversa.id, carregar])

  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [mensagens.length])

  async function enviar(e) {
    e?.preventDefault()
    const limpo = texto.trim()
    if (!limpo) return
    setEnviando(true); setErro(null)
    setTexto('')
    const { error } = await supabase.from('mensagens')
      .insert({ conversa_id: conversa.id, autor_id: user.id, texto: limpo })
    setEnviando(false)
    if (error) { setErro('Não saiu: ' + error.message); setTexto(limpo); return }
    carregar()
  }

  async function mandarArquivo(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 25 * 1024 * 1024) { setErro('Arquivo grande demais: o limite é 25 MB.'); return }
    setEnviando(true); setErro(null)
    const limpo = f.name.replace(/[^\w.\-]+/g, '_')
    const caminho = `${conversa.id}/${crypto.randomUUID()}-${limpo}`
    const { error: eUp } = await supabase.storage.from('chat').upload(caminho, f, { contentType: f.type || undefined })
    if (eUp) { setEnviando(false); setErro('Não consegui subir o arquivo: ' + eUp.message); return }
    const { error } = await supabase.from('mensagens').insert({
      conversa_id: conversa.id, autor_id: user.id,
      anexo_caminho: caminho, anexo_nome: f.name, anexo_tipo: f.type, anexo_tamanho: f.size,
    })
    setEnviando(false)
    if (error) { setErro('O arquivo subiu mas a mensagem não: ' + error.message); return }
    carregar()
  }

  async function apagar(m) {
    if (!confirm('Apagar esta mensagem para todo mundo?')) return
    await supabase.from('mensagens').update({ excluida_em: new Date().toISOString() }).eq('id', m.id)
    carregar()
  }

  async function sair() {
    if (!confirm(`Sair do grupo "${titulo}"?\n\nVocê para de receber as mensagens. Dá para ser adicionado de novo depois.`)) return
    const { error } = await supabase.rpc('sair_do_grupo', { conversa: conversa.id })
    if (error) return alert(error.message)
    onVoltar(); onMexeu?.()
  }

  async function renomear() {
    const novo = window.prompt('Novo nome do grupo', titulo)
    if (novo === null || !novo.trim()) return
    const { error } = await supabase.rpc('renomear_grupo', { conversa: conversa.id, novo: novo.trim() })
    if (error) return alert(error.message)
    onMexeu?.()
  }

  async function adicionar(id) {
    const { error } = await supabase.rpc('adicionar_ao_grupo', { conversa: conversa.id, quem: id })
    if (error) return alert(error.message)
    carregar()
  }

  const deFora = perfis.filter((p) => !membros.some((m) => m.perfil_id === p.id))

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50/60">
      <header className="px-3 md:px-4 py-2.5 border-b border-slate-200 bg-white flex items-center gap-2">
        <button onClick={onVoltar} className="md:hidden text-slate-400 hover:text-slate-600 px-1 text-lg leading-none">‹</button>
        {conversa.tipo === 'grupo'
          ? <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">#</span>
          : <Avatar nome={titulo} id={conversa.outro || 'x'} size={32} />}
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-bold text-slate-800 line-clamp-1">{titulo}</div>
          <div className="text-[11px] text-slate-400 line-clamp-1">
            {conversa.tipo === 'grupo'
              ? membros.map((m) => nomeDe(m.perfil_id)).join(', ')
              : 'conversa particular'}
          </div>
        </div>
        {conversa.tipo === 'grupo' && (
          <button onClick={() => setVerMembros(!verMembros)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-50">
            gente
          </button>
        )}
      </header>

      {verMembros && conversa.tipo === 'grupo' && (
        <div className="px-4 py-3 bg-white border-b border-slate-100 text-[13px]">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {membros.map((m) => (
              <span key={m.perfil_id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 pl-1 pr-2.5 py-0.5">
                <Avatar nome={nomeDe(m.perfil_id)} id={m.perfil_id} size={20} />
                <span className="text-[12px] text-slate-600">{nomeDe(m.perfil_id)}</span>
              </span>
            ))}
          </div>
          {deFora.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] text-slate-400">Adicionar:</span>
              {deFora.map((p) => (
                <button key={p.id} onClick={() => adicionar(p.id)}
                  className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[12px] text-slate-500 hover:bg-slate-50">
                  + {p.nome}
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex gap-3">
            <button onClick={renomear} className="text-[12px] font-semibold text-[#0073ea] hover:underline">Trocar o nome</button>
            <button onClick={sair} className="text-[12px] font-semibold text-[#e2445c] hover:underline">Sair do grupo</button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 md:px-5 py-4 space-y-1">
        {mensagens.length === 0 && (
          <p className="text-center text-[13px] text-slate-400 py-10">Nenhuma mensagem ainda. Manda a primeira.</p>
        )}
        {mensagens.map((m, i) => {
          const minha = m.autor_id === user.id
          const anterior = mensagens[i - 1]
          const novoDia = !anterior || new Date(anterior.criado_em).toDateString() !== new Date(m.criado_em).toDateString()
          const emenda = anterior && !novoDia && anterior.autor_id === m.autor_id
          return (
            <div key={m.id}>
              {novoDia && (
                <div className="text-center my-4">
                  <span className="text-[11px] text-slate-400 bg-white border border-slate-200 rounded-full px-3 py-0.5">{diaDe(m.criado_em)}</span>
                </div>
              )}
              <div className={'flex gap-2 ' + (minha ? 'justify-end' : 'justify-start')}>
                {!minha && (
                  <span className={emenda ? 'w-7 shrink-0' : 'shrink-0'}>
                    {!emenda && <Avatar nome={nomeDe(m.autor_id)} id={m.autor_id || 'x'} size={28} />}
                  </span>
                )}
                <div className={'max-w-[78%] rounded-2xl px-3 py-2 shadow-sm ' +
                  (minha ? 'bg-[#0073ea] text-white rounded-br-sm' : 'bg-white text-slate-700 rounded-bl-sm')}>
                  {!minha && !emenda && (
                    <div className="text-[11px] font-bold text-slate-400 mb-0.5">{nomeDe(m.autor_id)}</div>
                  )}
                  {m.anexo_caminho && <Anexo m={m} minha={minha} />}
                  {m.texto && <div className="text-[13.5px] whitespace-pre-wrap break-words">{m.texto}</div>}
                  <div className={'text-[10px] mt-0.5 text-right ' + (minha ? 'text-white/70' : 'text-slate-400')}>
                    {hora(m.criado_em)}
                    {minha && (
                      <button onClick={() => apagar(m)} title="Apagar para todos"
                        className="ml-2 opacity-60 hover:opacity-100">apagar</button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={fim} />
      </div>

      {erro && <div className="px-4 py-2 text-[12px] text-[#e2445c] bg-[#e2445c]/5">{erro}</div>}

      <form onSubmit={enviar} className="p-2 md:p-3 border-t border-slate-200 bg-white flex items-end gap-2">
        <input ref={arquivo} type="file" className="hidden" onChange={mandarArquivo} />
        <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando}
          title="Mandar foto ou arquivo"
          className="shrink-0 w-10 h-10 rounded-lg border border-slate-200 text-slate-400 hover:bg-slate-50 text-[18px] leading-none disabled:opacity-50">
          +
        </button>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
          placeholder={conversa.tipo === 'grupo' ? 'Mensagem · use @nome para chamar alguém' : 'Mensagem'}
          className={inputCls + ' resize-none max-h-32 py-2.5'} />
        <Botao type="submit" disabled={enviando || !texto.trim()} className="shrink-0">
          {enviando ? '…' : 'Enviar'}
        </Botao>
      </form>
    </div>
  )
}

/* ===================== anexo ===================== */
function Anexo({ m, minha }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let vivo = true
    supabase.storage.from('chat').createSignedUrl(m.anexo_caminho, 3600).then(({ data }) => {
      if (vivo) setUrl(data?.signedUrl || null)
    })
    return () => { vivo = false }
  }, [m.anexo_caminho])

  const imagem = (m.anexo_tipo || '').startsWith('image/')
  const tamanho = m.anexo_tamanho ? (m.anexo_tamanho / 1024 / 1024).toFixed(1) + ' MB' : ''

  if (imagem) {
    return url
      ? <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={m.anexo_nome || 'imagem'} className="rounded-lg max-h-72 mb-1" />
        </a>
      : <div className="w-40 h-28 rounded-lg bg-slate-200/60 animate-pulse mb-1" />
  }
  return (
    <a href={url || '#'} target="_blank" rel="noreferrer"
      className={'flex items-center gap-2 rounded-lg px-2 py-1.5 mb-1 ' + (minha ? 'bg-white/15' : 'bg-slate-100')}>
      <span className="text-[18px] leading-none">📎</span>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold line-clamp-1">{m.anexo_nome || 'arquivo'}</span>
        <span className={'block text-[10px] ' + (minha ? 'text-white/70' : 'text-slate-400')}>{tamanho || 'baixar'}</span>
      </span>
    </a>
  )
}

/* ===================== nova conversa ===================== */
function NovaConversa({ tipo, user, perfis, onFechar, onPronto }) {
  const [nome, setNome] = useState('')
  const [escolhidos, setEscolhidos] = useState([])
  const [indo, setIndo] = useState(false)
  const outros = perfis.filter((p) => p.id !== user.id)

  async function criar() {
    setIndo(true)
    const r = tipo === 'grupo'
      ? await supabase.rpc('criar_grupo', { nome, membros: escolhidos })
      : await supabase.rpc('abrir_conversa_direta', { outro: escolhidos[0] })
    setIndo(false)
    if (r.error) return alert(r.error.message)
    onPronto(r.data)
  }

  const pode = tipo === 'grupo' ? nome.trim() && escolhidos.length > 0 : escolhidos.length === 1

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onFechar}>
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5" onMouseDown={(e) => e.stopPropagation()}>
        <h3 className="text-[15px] font-extrabold text-slate-800 mb-1">
          {tipo === 'grupo' ? 'Novo grupo' : 'Conversa particular'}
        </h3>
        <p className="text-[12px] text-slate-400 mb-4">
          {tipo === 'grupo' ? 'Dê um nome e escolha quem entra.' : 'Escolha com quem você quer falar.'}
        </p>

        {tipo === 'grupo' && (
          <input className={inputCls + ' mb-3'} value={nome} onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Obra Salvador" autoFocus />
        )}

        <div className="space-y-1 max-h-64 overflow-y-auto mb-4">
          {outros.map((p) => {
            const on = escolhidos.includes(p.id)
            return (
              <button key={p.id} onClick={() => setEscolhidos(
                tipo === 'grupo'
                  ? (on ? escolhidos.filter((x) => x !== p.id) : [...escolhidos, p.id])
                  : [p.id])}
                className={'w-full flex items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 '
                  + (on ? 'bg-[#0073ea]/5' : '')}>
                <Avatar nome={p.nome} id={p.id} size={28} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold text-slate-700 line-clamp-1">{p.nome}</span>
                  <span className="block text-[11px] text-slate-400 line-clamp-1">{p.cargo || p.email}</span>
                </span>
                {on && <span className="text-[#0073ea] font-bold">✓</span>}
              </button>
            )
          })}
          {outros.length === 0 && <p className="text-[13px] text-slate-400 px-2 py-3">Só tem você no CRM por enquanto.</p>}
        </div>

        <div className="flex gap-2 justify-end">
          <Botao variante="neutro" onClick={onFechar}>Cancelar</Botao>
          <Botao onClick={criar} disabled={!pode || indo}>{indo ? 'Criando…' : 'Começar'}</Botao>
        </div>
      </div>
    </div>
  )
}
