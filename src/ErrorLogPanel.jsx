// Configurações → Erros e aprimoramentos (só administradores): registro de falhas e reclamações, correção pela própria IA
// da Cazia (numa cópia do código, testada antes de aplicar), aprimoramentos por pedido, versões e "voltar à anterior".
import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, LoaderCircle, MessageSquare, RefreshCw, RotateCcw, Sparkles, Trash2, Wrench, X } from 'lucide-react';
import { api, fileUrl } from './api.js';

const KIND_LABEL = { modelo: 'Modelo', ferramenta: 'Ferramenta', servidor: 'Servidor', interface: 'Interface', atualizacao: 'Atualização', cadastro: 'Cadastro', notebook: 'Notebook', insatisfacao: 'Insatisfação' };
const CATEGORY_LABEL = { context: 'tamanho', transient: 'passageiro', auth: 'chave/saldo', other: 'outro', reclamacao: 'reclamação', refazer: 'pediu para refazer' };
const STATUS_LABEL = { aberta: 'Em andamento', aplicada: 'Aplicada', revertida: 'Desfeita', descartada: 'Descartada' };

export default function ErrorLogPanel({ notify, onOpenChat }) {
  const [kind, setKind] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [note, setNote] = useState('');
  const [request, setRequest] = useState('');
  const [dev, setDev] = useState(null);
  const [busy, setBusy] = useState('');
  const poll = useRef(null);

  async function load() {
    try { setData(await api(`/errors?limit=300&kind=${kind}&q=${encodeURIComponent(query.trim())}`)); } catch (error) { notify(error.message); }
  }
  async function loadDev() {
    try { setDev(await api('/selfdev')); } catch { /* servidor reiniciando */ }
  }
  useEffect(() => { const t = setTimeout(load, query ? 300 : 0); return () => clearTimeout(t); }, [kind, query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadDev(); }, []);
  // Enquanto aplica ou reinicia, acompanha o andamento.
  const phase = dev?.job?.phase;
  useEffect(() => {
    clearInterval(poll.current);
    if (busy === 'apply' || phase === 'running' || phase === 'restarting') poll.current = setInterval(loadDev, 2000);
    return () => clearInterval(poll.current);
  }, [busy, phase]);

  async function clear() {
    if (!window.confirm('Apagar todo o registro de erros? Isso não pode ser desfeito.')) return;
    try { await api('/errors', { method: 'DELETE' }); notify('Registro de erros apagado.'); setPicked(new Set()); load(); } catch (error) { notify(error.message); }
  }
  function toggle(id) { setPicked(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  async function start(kindOf) {
    setBusy(kindOf);
    try {
      const d = await api('/selfdev/start', { method: 'POST', json: kindOf === 'correcao' ? { kind: 'correcao', errors: [...picked], note } : { kind: 'aprimoramento', request } });
      setPicked(new Set()); setNote(''); setRequest('');
      notify('Conversa criada no modo Agente. A IA começa a trabalhar numa cópia do código.');
      onOpenChat?.(d.chatId, { send: d.prompt });
    } catch (error) { notify(error.message); }
    setBusy('');
  }
  async function apply(s) {
    if (!window.confirm(`Testar e aplicar "${s.title}" como nova versão?\n\nA Cazia roda os testes, faz backup da versão atual, aplica e reinicia. Se algo falhar, volta sozinha.`)) return;
    setBusy('apply');
    try {
      const d = await api(`/selfdev/${s.id}/apply`, { method: 'POST' });
      setDev(d.overview);
      notify(d.message || `Versão ${d.to} aplicada.`);
    } catch (error) { notify(error.message); loadDev(); }
    setBusy('');
  }
  async function discard(s) {
    if (!window.confirm(`Descartar a cópia do código de "${s.title}"? As mudanças dela serão perdidas (o programa não muda).`)) return;
    try { setDev(await api(`/selfdev/${s.id}/discard`, { method: 'POST' })); } catch (error) { notify(error.message); }
  }
  async function rollback() {
    const r = dev.rollback;
    if (!window.confirm(`Voltar da versão ${r.from} para a ${r.to}? O programa reinicia.`)) return;
    setBusy('apply');
    try { const d = await api('/selfdev/rollback', { method: 'POST' }); setDev(d.overview); notify(`Voltando para a versão ${d.to}.`); } catch (error) { notify(error.message); loadDev(); }
    setBusy('');
  }

  if (!data) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  const job = dev?.job;
  const working = phase === 'running' || busy === 'apply';
  return (
    <div className="errorlog">
      <p className="settings-hint">Falhas de modelos, do servidor e da interface, e também as <b>reclamações</b> de quem usa (mensagens como “não era isso” ou “está errado”, e pedidos para refazer uma resposta). Escolha os itens e peça para a própria IA da Cazia corrigir: ela trabalha numa cópia do código e, quando você aplicar, a Cazia testa, faz backup e gera uma nova versão.</p>

      {/* Versões feitas pela IA */}
      <section className="selfdev">
        <div className="selfdev-head"><strong><Wrench size={15} /> Versões feitas pela IA</strong><span className="muted">Versão atual: {dev?.version || '…'}</span></div>
        {dev?.rollback && !working && (
          <div className="selfdev-rollback">
            <span>Última mudança: versão <b>{dev.rollback.from}</b> ({dev.rollback.source === 'cazia' ? 'feita pela IA' : 'atualização do GitHub'}). Backup guardado.</span>
            <button className="secondary-button small" onClick={rollback}><RotateCcw size={13} /> Voltar para a {dev.rollback.to}</button>
          </div>
        )}
        {job && !['idle', 'error'].includes(job.phase) && (
          <div className={`selfdev-job ${job.phase}`}>
            <ul>{job.steps.map(s => <li key={s.id} className={s.status}>{s.status === 'running' ? <LoaderCircle size={13} className="spin" /> : s.status === 'done' ? <Check size={13} /> : s.status === 'error' ? <X size={13} /> : <span className="dot" />}{s.label}{s.detail ? <small> · {s.detail}</small> : null}</li>)}</ul>
            {job.message && <p>{job.message}</p>}
            {job.error && <pre>{job.error}</pre>}
          </div>
        )}
        {!dev?.sessions?.length ? <p className="settings-hint">Nenhuma ainda. Escolha erros abaixo ou descreva um aprimoramento.</p> : (
          <ul className="selfdev-list">
            {dev.sessions.map(s => (
              <li key={s.id}>
                <div className="selfdev-title"><span className={`selfdev-status ${s.status}`}>{STATUS_LABEL[s.status] || s.status}</span><b>{s.kind === 'correcao' ? 'Correção' : 'Aprimoramento'}:</b> {s.title}</div>
                <small className="muted">{new Date(s.createdAt).toLocaleString('pt-BR')}{s.to ? ` · versão ${s.to}` : ''}{s.status === 'aberta' ? ` · ${s.changedCount ? `${s.changedCount} arquivo(s) mudado(s)` : 'nenhum arquivo mudado ainda'}` : ''}</small>
                {s.status === 'aberta' && s.changed?.length > 0 && <small className="selfdev-files">{s.changed.join(', ')}</small>}
                {s.lastError && s.status === 'aberta' && <pre className="selfdev-error">{s.lastError}</pre>}
                <div className="selfdev-actions">
                  <button className="secondary-button small" onClick={() => onOpenChat?.(s.chatId)}><MessageSquare size={13} /> Abrir conversa</button>
                  {s.status === 'aberta' && <button className="primary-button small" disabled={working || !s.changedCount} onClick={() => apply(s)}>{working ? <LoaderCircle size={13} className="spin" /> : <Check size={13} />} Testar e aplicar nova versão</button>}
                  {s.status === 'aberta' && <button className="secondary-button small" disabled={working} onClick={() => discard(s)}><Trash2 size={13} /> Descartar</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Aprimoramento por pedido */}
      <section className="selfdev">
        <div className="selfdev-head"><strong><Sparkles size={15} /> Aprimorar o programa</strong></div>
        <textarea rows={3} value={request} onChange={e => setRequest(e.target.value)} placeholder="Descreva a melhoria (ex.: no Notebook, deixar o botão de baixar o áudio maior no celular)" />
        <div className="selfdev-actions">
          <small className="muted">Abre uma conversa no modo Agente com as diretrizes de desenvolvimento da Cazia, usando o modelo escolhido na barra de mensagem.</small>
          <button className="primary-button small" disabled={busy === 'aprimoramento' || request.trim().length < 10} onClick={() => start('aprimoramento')}>{busy === 'aprimoramento' ? <LoaderCircle size={13} className="spin" /> : <Sparkles size={13} />} Abrir conversa de aprimoramento</button>
        </div>
      </section>

      {data.summary?.length > 0 && (
        <div className="errorlog-summary">
          <strong>Modelos com mais falhas (7 dias)</strong>
          <ul>{data.summary.map(s => <li key={s.model}><span>{s.model}</span><span className="errorlog-count">{s.count}</span></li>)}</ul>
        </div>
      )}
      <div className="errorlog-bar">
        <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Tipo de erro">
          <option value="">Todos ({data.total})</option>
          <option value="insatisfacao">Insatisfação dos usuários</option>
          <option value="modelo">Modelos</option>
          <option value="ferramenta">Ferramentas</option>
          <option value="notebook">Notebook</option>
          <option value="atualizacao">Atualizações</option>
          <option value="cadastro">Cadastro</option>
          <option value="servidor">Servidor</option>
          <option value="interface">Interface</option>
        </select>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar (modelo, usuário, texto)…" />
        <button className="icon-button" onClick={load} title="Atualizar"><RefreshCw size={15} /></button>
        <a className="icon-button" href={fileUrl('/errors/download')} title="Baixar o registro (JSONL)"><Download size={15} /></a>
        <button className="icon-button" onClick={clear} title="Apagar o registro"><Trash2 size={15} /></button>
      </div>
      {picked.size > 0 && (
        <div className="selfdev-pick">
          <b>{picked.size} selecionado(s)</b>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="Observação para a IA (opcional)" />
          <button className="secondary-button small" onClick={() => setPicked(new Set())}>Limpar</button>
          <button className="primary-button small" disabled={busy === 'correcao'} onClick={() => start('correcao')}>{busy === 'correcao' ? <LoaderCircle size={13} className="spin" /> : <Wrench size={13} />} Corrigir com IA</button>
        </div>
      )}
      {!data.errors.length ? <p className="settings-hint">Nenhum erro registrado{kind || query ? ' com esse filtro' : ''}.</p> : (
        <ul className="errorlog-list">
          {data.errors.map((row, i) => (
            <li key={row.id || `${row.at}-${i}`} className={`${open === i ? 'open' : ''} ${picked.has(row.id) ? 'picked' : ''}`} onClick={() => setOpen(open === i ? null : i)}>
              <div className="errorlog-head">
                <input type="checkbox" checked={picked.has(row.id)} onClick={e => e.stopPropagation()} onChange={() => toggle(row.id)} aria-label="Escolher para corrigir" />
                <span className={`errorlog-kind ${row.kind}`}>{KIND_LABEL[row.kind] || row.kind}</span>
                <span className="errorlog-when">{new Date(row.at).toLocaleString('pt-BR')}</span>
                {row.user && <span className="errorlog-user">{row.user}</span>}
                {row.model && <span className="errorlog-model">{row.provider ? `${row.provider} · ` : ''}{row.model}</span>}
                {row.category && <span className="errorlog-cat">{CATEGORY_LABEL[row.category] || row.category}</span>}
              </div>
              <div className="errorlog-msg">{row.message}</div>
              {open === i && (
                <div className="errorlog-detail">
                  {row.hint && <p><b>{row.kind === 'insatisfacao' ? 'Contexto:' : 'Explicação mostrada:'}</b> {row.hint}</p>}
                  {row.adjust && <p><b>Ajuste:</b> {row.adjust}</p>}
                  {row.attempts?.length > 0 && <p><b>Tentativas:</b> {row.attempts.map(a => `${CATEGORY_LABEL[a.kind] || a.kind}: ${a.message}`).join(' → ')}</p>}
                  {row.mode && <p><b>Modo:</b> {row.mode}{row.promptChars ? ` · pedido com ${row.promptChars.toLocaleString('pt-BR')} caracteres` : ''}</p>}
                  {row.chatId && row.kind === 'insatisfacao' && <p><button className="secondary-button small" onClick={e => { e.stopPropagation(); onOpenChat?.(row.chatId); }}><MessageSquare size={13} /> Abrir a conversa</button></p>}
                  {row.route && <p><b>Rota:</b> {row.route}</p>}
                  {row.page && <p><b>Página:</b> {row.page}</p>}
                  {row.stack && <pre>{row.stack}</pre>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
