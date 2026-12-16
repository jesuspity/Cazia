import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, KeyRound, Plus, Server, Trash2 } from 'lucide-react';
import { api } from './api.js';

/** Aba "Usuários" das Configurações (administradores). */
export default function UsersPanel({ me, notify }) {
  const [users, setUsers] = useState(null);
  const [form, setForm] = useState({ username: '', name: '', password: '', admin: false, agent: false });
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [providers, setProviders] = useState([]);
  const [picking, setPicking] = useState(null);

  const load = useCallback(() => api('/users').then(d => setUsers(d.users)).catch(e => notify(e.message)), [notify]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api('/settings').then(d => setProviders((d.providers || []).filter(p => !p.owner).map(p => ({ id: p.id, name: p.name, enabled: p.enabled })))).catch(() => {}); }, []);

  function toggleProvider(user, id, on) {
    const current = user.providers || providers.map(p => p.id);
    const next = on ? [...new Set([...current, id])] : current.filter(x => x !== id);
    if (!next.length) { notify('Deixe pelo menos um provedor, ou marque “Todos”.'); return; }
    patch(user.username, { providers: next.length === providers.length ? null : next });
  }

  async function create(event) {
    event.preventDefault();
    try { await api('/users', { method: 'POST', json: form }); setForm({ username: '', name: '', password: '', admin: false, agent: false }); notify('Usuário criado.'); load(); } catch (e) { notify(e.message); }
  }
  async function patch(username, body, message) {
    try { await api(`/users/${username}`, { method: 'PATCH', json: body }); if (message) notify(message); load(); } catch (e) { notify(e.message); }
  }
  async function remove(user) {
    if (!window.confirm(`Excluir o usuário “${user.username}”? As conversas dele continuam guardadas, mas ele não entra mais.`)) return;
    try { await api(`/users/${user.username}`, { method: 'DELETE' }); notify('Usuário excluído.'); load(); } catch (e) { notify(e.message); }
  }

  if (!users) return <div className="settings-loading">Carregando…</div>;
  return (
    <div className="users-panel">
      <div className="agent-settings-head"><strong>Usuários</strong><small>As senhas ficam guardadas só como “hash” em <code>users.json</code>: nem este programa nem quem abrir o arquivo consegue ler a senha. Se você esquecer uma, defina outra aqui.</small></div>
      <div className="user-rows">
        {users.map(u => (
          <div className="user-row" key={u.username}>
            <div className="user-row-main">
              <strong>{u.name}</strong><small>{u.username}</small>
              {u.admin && <span className="badge">admin</span>}
              {u.agent && !u.admin && <span className="badge">agente</span>}
              {!u.admin && u.providers && <span className="badge" title={u.providers.join(', ')}>{u.providers.length} provedor{u.providers.length === 1 ? '' : 'es'}</span>}
              {u.defaultPassword && <span className="badge warn" title="Esta conta ainda usa a senha padrão do exemplo e não entra de fora de casa."><AlertCircle size={11} /> senha padrão</span>}
            </div>
            <div className="user-row-actions">
              <label className="mini-check" title="Libera o modo Agente (arquivos e comandos)"><input type="checkbox" checked={u.agent} disabled={u.admin} onChange={e => patch(u.username, { agent: e.target.checked })} /> Agente</label>
              <label className="mini-check"><input type="checkbox" checked={u.admin} disabled={u.username === me.username} onChange={e => patch(u.username, { admin: e.target.checked })} /> Admin</label>
              {!u.admin && <button className="secondary-button small" onClick={() => setPicking(picking === u.username ? null : u.username)} title="Escolher quais provedores este usuário pode usar"><Server size={13} /> Provedores</button>}
              <button className="secondary-button small" onClick={() => { setResetting(resetting === u.username ? null : u.username); setNewPassword(''); }}><KeyRound size={13} /> Senha</button>
              <button className="icon-button small danger" disabled={u.username === me.username} onClick={() => remove(u)} title="Excluir usuário"><Trash2 size={14} /></button>
            </div>
            {picking === u.username && !u.admin && (
              <div className="user-providers">
                <label className="mini-check"><input type="checkbox" checked={!u.providers} onChange={e => patch(u.username, { providers: e.target.checked ? null : providers.filter(p => p.enabled).map(p => p.id).slice(0, 1) })} /> Todos os provedores</label>
                <div className="user-providers-list">
                  {providers.map(p => (
                    <label className="mini-check" key={p.id} title={p.enabled ? '' : 'Este provedor está desativado nas configurações'}>
                      <input type="checkbox" disabled={!u.providers} checked={!u.providers || u.providers.includes(p.id)} onChange={e => toggleProvider(u, p.id, e.target.checked)} /> {p.name}{p.enabled ? '' : ' (desativado)'}
                    </label>
                  ))}
                </div>
                <small className="muted">Só os provedores marcados aparecem para este usuário. Administradores usam todos.</small>
              </div>
            )}
            {resetting === u.username && (
              <form className="user-reset" onSubmit={e => { e.preventDefault(); patch(u.username, { password: newPassword }, 'Senha alterada. O usuário foi desconectado.'); setResetting(null); }}>
                <input className="text-input" type="text" autoFocus placeholder="Nova senha (mín. 6 caracteres)" value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="off" />
                <button className="primary-button" disabled={newPassword.length < 6}>Definir</button>
              </form>
            )}
          </div>
        ))}
      </div>
      <form className="user-add" onSubmit={create}>
        <strong>Novo usuário</strong>
        <div className="user-add-grid">
          <input className="text-input" placeholder="usuário (ex.: maria)" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} autoComplete="off" />
          <input className="text-input" placeholder="Nome (ex.: Maria)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoComplete="off" />
          <input className="text-input" type="text" placeholder="Senha (mín. 6 caracteres)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete="off" />
        </div>
        <div className="user-add-foot">
          <label className="mini-check"><input type="checkbox" checked={form.agent} onChange={e => setForm({ ...form, agent: e.target.checked })} /> Modo Agente</label>
          <label className="mini-check"><input type="checkbox" checked={form.admin} onChange={e => setForm({ ...form, admin: e.target.checked })} /> Administrador</label>
          <button className="primary-button" disabled={!form.username.trim() || form.password.length < 6}><Plus size={14} /> Criar usuário</button>
        </div>
      </form>
    </div>
  );
}
