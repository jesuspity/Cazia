// Configurações → Minhas contas: cada usuário conecta a própria conta do ChatGPT ou a própria chave de API.
// Os modelos dessas contas só aparecem para ele (e para os administradores, que veem e gerenciam todas).
import React, { useEffect, useState } from 'react';
import { KeyRound, LoaderCircle, MessageSquare, Plus, Trash2, UserRound } from 'lucide-react';
import { api } from './api.js';

function AccountCard({ account, ChatGPTAccount, onChanged, notify, showOwner }) {
  const [name, setName] = useState(account.name);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  async function update(patch, done) {
    setBusy(true);
    try { await api(`/my-providers/${account.id}`, { method: 'PUT', json: patch }); notify(done); onChanged(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm(`Remover a conta “${account.name}”${showOwner ? ` de ${account.owner}` : ''}? ${account.type === 'chatgpt' ? 'O login do ChatGPT dela é apagado deste computador.' : 'A chave é apagada.'}`)) return;
    try { await api(`/my-providers/${account.id}`, { method: 'DELETE' }); notify('Conta removida.'); onChanged(); } catch (e) { notify(e.message); }
  }
  return (
    <div className={`my-account ${account.enabled ? '' : 'off'}`}>
      <div className="my-account-head">
        <span className="my-account-icon">{account.type === 'chatgpt' ? <MessageSquare size={15} /> : <KeyRound size={15} />}</span>
        <input className="text-input" value={name} onChange={e => setName(e.target.value)} onBlur={() => name.trim() && name !== account.name && update({ name }, 'Nome salvo.')} aria-label="Nome da conta" />
        {showOwner && <span className="my-account-owner" title="Dono da conta"><UserRound size={12} /> {account.owner}</span>}
        <label className="switch-line"><input type="checkbox" checked={account.enabled} disabled={busy} onChange={e => update({ enabled: e.target.checked }, e.target.checked ? 'Conta ativada.' : 'Conta desativada.')} /> Ativa</label>
        <button className="icon-button small" onClick={remove} title="Remover conta"><Trash2 size={14} /></button>
      </div>
      {account.type === 'chatgpt'
        ? <ChatGPTAccount account={account.id} onLoggedIn={onChanged} />
        : (
          <div className="my-account-key">
            <small>{account.baseURL} · chave {account.keyHint || '—'}</small>
            <form onSubmit={e => { e.preventDefault(); if (key.trim()) update({ apiKey: key.trim() }, 'Chave trocada.').then(() => setKey('')); }}>
              <input className="text-input" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder="Nova chave (para trocar)" />
              <button className="secondary-button" disabled={!key.trim() || busy}>{busy ? <LoaderCircle size={13} className="spin" /> : 'Trocar chave'}</button>
            </form>
          </div>
        )}
    </div>
  );
}

export default function MyAccountsPanel({ user, notify, onChanged, ChatGPTAccount }) {
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(null); // 'chatgpt' | 'api'
  const [form, setForm] = useState({ preset: 'openai', baseURL: '', apiKey: '', name: '' });
  const [saving, setSaving] = useState(false);
  const load = () => api('/my-providers').then(setData).catch(e => notify(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = () => { load(); onChanged?.(); };

  async function add(kind) {
    setSaving(true);
    try {
      await api('/my-providers', { method: 'POST', json: kind === 'chatgpt' ? { kind } : { kind, ...form, preset: form.preset === 'custom' ? '' : form.preset } });
      notify(kind === 'chatgpt' ? 'Conta criada. Agora entre com o ChatGPT.' : 'Conta conectada. Os modelos dela já aparecem na lista.');
      setAdding(null); setForm({ preset: 'openai', baseURL: '', apiKey: '', name: '' });
      changed();
    } catch (e) { notify(e.message); } finally { setSaving(false); }
  }

  if (!data) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  const preset = data.presets.find(p => p.id === form.preset);
  const full = data.providers.length >= data.limit;
  return (
    <section className="settings-section my-accounts">
      <h3>Minhas contas</h3>
      <p className="muted">Conecte a sua própria conta do ChatGPT ou a chave de uma API (OpenAI, Anthropic, Gemini, OpenRouter…). Os modelos delas aparecem só para você na lista de modelos, junto com os que o administrador liberou. {user.admin ? 'Como administrador, você vê abaixo também as contas particulares dos outros usuários.' : 'O administrador desta Cazia pode ver e gerenciar estas contas.'}</p>
      <div className="my-account-list">
        {data.providers.length === 0 && <div className="ws-empty">Você ainda não conectou nenhuma conta particular.</div>}
        {data.providers.map(a => <AccountCard key={a.id} account={a} ChatGPTAccount={ChatGPTAccount} notify={notify} onChanged={changed} />)}
      </div>
      {!user.admin && user.ownAccounts === false && <div className="ws-empty">O administrador não liberou contas próprias para o seu usuário.</div>}
      {!adding && (user.admin || user.ownAccounts !== false) && (
        <div className="my-account-add">
          <button className="secondary-button" disabled={full || !data.chatgptAvailable} onClick={() => add('chatgpt')} title={data.chatgptAvailable ? 'Usa o login da sua assinatura do ChatGPT (Plus, Pro, Business…)' : 'O Codex não está instalado neste computador.'}><Plus size={14} /> Conta do ChatGPT</button>
          <button className="secondary-button" disabled={full} onClick={() => setAdding('api')}><Plus size={14} /> Chave de API</button>
          {full && <small>Limite de {data.limit} contas.</small>}
        </div>
      )}
      {adding === 'api' && (
        <form className="my-account-form" onSubmit={e => { e.preventDefault(); add('api'); }}>
          <label className="field"><span>Serviço</span>
            <select value={form.preset} onChange={e => setForm(f => ({ ...f, preset: e.target.value }))}>
              {data.presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="custom">Outro (compatível com OpenAI)</option>
            </select>
          </label>
          {form.preset === 'custom' && <label className="field"><span>Endereço da API (https://…/v1)</span><input className="text-input" value={form.baseURL} onChange={e => setForm(f => ({ ...f, baseURL: e.target.value }))} placeholder="https://api.exemplo.com/v1" /></label>}
          <label className="field"><span>Chave da API {preset?.docs && <a href={preset.docs} target="_blank" rel="noreferrer">(onde gerar)</a>}</span>
            <input className="text-input" type="password" autoComplete="off" value={form.apiKey} onChange={e => setForm(f => ({ ...f, apiKey: e.target.value }))} placeholder="sk-…" /></label>
          <label className="field"><span>Nome (opcional)</span><input className="text-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder={`${preset?.name || 'API'} de ${user.name || user.username}`} /></label>
          <div className="my-account-add">
            <button className="primary-button" disabled={saving || !form.apiKey.trim() || (form.preset === 'custom' && !form.baseURL.trim())}>{saving ? <><LoaderCircle size={14} className="spin" /> Testando a chave…</> : 'Conectar'}</button>
            <button type="button" className="secondary-button" onClick={() => setAdding(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {user.admin && (
        <>
          <h3 className="my-accounts-others">Contas particulares dos usuários</h3>
          <p className="muted">Você pode usar os modelos destas contas, desativá-las ou removê-las.</p>
          <div className="my-account-list">
            {data.others.length === 0 && <div className="ws-empty">Nenhum usuário conectou uma conta particular.</div>}
            {data.others.map(a => <AccountCard key={a.id} account={a} ChatGPTAccount={ChatGPTAccount} notify={notify} onChanged={changed} showOwner />)}
          </div>
        </>
      )}
    </section>
  );
}
