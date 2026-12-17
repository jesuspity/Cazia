import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, Gauge, KeyRound, Link2, Plus, Server, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { api } from './api.js';

const EMPTY_LIMITS = { messagesPerDay: 0, tokensPerDay: 0, costPerMonth: 0 };
const fmtDate = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const STATE_LABEL = { ativo: 'ativo', expirado: 'expirado', esgotado: 'esgotado', revogado: 'revogado' };

/** Campos de limite de uso (0 = sem limite). */
function LimitsFields({ value, onChange }) {
  const v = { ...EMPTY_LIMITS, ...(value || {}) };
  const set = (k, x) => onChange({ ...v, [k]: x === '' ? 0 : Number(x) });
  return (
    <div className="limits-fields">
      <label><span>Mensagens por dia</span><input className="text-input" type="number" min="0" value={v.messagesPerDay || ''} placeholder="sem limite" onChange={e => set('messagesPerDay', e.target.value)} /></label>
      <label><span>Tokens por dia</span><input className="text-input" type="number" min="0" step="1000" value={v.tokensPerDay || ''} placeholder="sem limite" onChange={e => set('tokensPerDay', e.target.value)} /></label>
      <label><span>Custo por mês (US$)</span><input className="text-input" type="number" min="0" step="0.5" value={v.costPerMonth || ''} placeholder="sem limite" onChange={e => set('costPerMonth', e.target.value)} /></label>
    </div>
  );
}

/** Perfil de permissões: provedores, modos, contas próprias e limites (e, só ao convidar ou aprovar, administrador). */
export function ProfileEditor({ value, onChange, providers, allowAdmin = false }) {
  const p = value || {};
  const set = patch => onChange({ ...p, ...patch });
  const all = !p.providers;
  const toggle = (id, on) => {
    const current = p.providers || providers.map(x => x.id);
    const next = on ? [...new Set([...current, id])] : current.filter(x => x !== id);
    if (next.length) set({ providers: next.length === providers.length ? null : next });
  };
  return (
    <div className="profile-editor">
      <div className="profile-row">
        <label className="mini-check"><input type="checkbox" checked={Boolean(p.agent)} onChange={e => set({ agent: e.target.checked })} /> Modo Agente</label>
        <label className="mini-check"><input type="checkbox" checked={Boolean(p.work)} onChange={e => set({ work: e.target.checked })} /> Modo Trabalho</label>
        <label className="mini-check" title="Pode conectar a própria conta do ChatGPT ou chave de API em Minhas contas"><input type="checkbox" checked={p.ownAccounts !== false} onChange={e => set({ ownAccounts: e.target.checked })} /> Contas próprias</label>
        {allowAdmin && <label className="mini-check warn-check" title="Acesso total, inclusive às configurações e a todas as contas"><input type="checkbox" checked={Boolean(p.admin)} onChange={e => set({ admin: e.target.checked })} /> Administrador</label>}
      </div>
      {!p.admin && <>
        <div className="profile-label">Provedores liberados</div>
        <div className="user-providers-list">
          <label className="mini-check"><input type="checkbox" checked={all} onChange={e => set({ providers: e.target.checked ? null : providers.filter(x => x.enabled).map(x => x.id).slice(0, 1) })} /> Todos</label>
          {providers.map(x => (
            <label className="mini-check" key={x.id}><input type="checkbox" disabled={all} checked={all || (p.providers || []).includes(x.id)} onChange={e => toggle(x.id, e.target.checked)} /> {x.name}{x.enabled ? '' : ' (desativado)'}</label>
          ))}
        </div>
        <div className="profile-label">Limites de uso <small>(vazio = sem limite; o uso de contas próprias não conta)</small></div>
        <LimitsFields value={p.limits} onChange={limits => set({ limits })} />
      </>}
    </div>
  );
}

/** Aba "Usuários" das Configurações (administradores). */
export default function UsersPanel({ me, notify, onPendingChange }) {
  const [users, setUsers] = useState(null);
  const [form, setForm] = useState({ username: '', name: '', email: '', password: '', admin: false, agent: false });
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [providers, setProviders] = useState([]);
  const [picking, setPicking] = useState(null);
  const [limiting, setLimiting] = useState(null);
  const [limitDraft, setLimitDraft] = useState(null);
  const [signup, setSignup] = useState(null);
  const [defaultsDraft, setDefaultsDraft] = useState(null);
  const [invites, setInvites] = useState([]);
  const [inviteForm, setInviteForm] = useState(null);
  const [created, setCreated] = useState(null);
  const [requests, setRequests] = useState([]);
  const [approving, setApproving] = useState(null);

  const load = useCallback(() => api('/users').then(d => setUsers(d.users)).catch(e => notify(e.message)), [notify]);
  const loadSignup = useCallback(() => {
    api('/signup/settings').then(d => { setSignup(d); setDefaultsDraft(d.defaults); }).catch(() => {});
    api('/invites').then(d => setInvites(d.invites)).catch(() => {});
    api('/access-requests').then(d => { setRequests(d.requests); onPendingChange?.(d.requests.length); }).catch(() => {});
  }, [onPendingChange]);
  useEffect(() => { load(); loadSignup(); }, [load, loadSignup]);
  useEffect(() => { api('/settings').then(d => setProviders((d.providers || []).filter(p => !p.owner).map(p => ({ id: p.id, name: p.name, enabled: p.enabled })))).catch(() => {}); }, []);

  function toggleProvider(user, id, on) {
    const current = user.providers || providers.map(p => p.id);
    const next = on ? [...new Set([...current, id])] : current.filter(x => x !== id);
    if (!next.length) { notify('Deixe pelo menos um provedor, ou marque “Todos”.'); return; }
    patch(user.username, { providers: next.length === providers.length ? null : next });
  }

  async function create(event) {
    event.preventDefault();
    try { await api('/users', { method: 'POST', json: { ...form, ...(signup ? { work: signup.defaults.work, ownAccounts: signup.defaults.ownAccounts, limits: signup.defaults.limits, providers: signup.defaults.providers } : {}), agent: form.agent } }); setForm({ username: '', name: '', email: '', password: '', admin: false, agent: false }); notify('Usuário criado.'); load(); } catch (e) { notify(e.message); }
  }
  async function patch(username, body, message) {
    try { await api(`/users/${username}`, { method: 'PATCH', json: body }); if (message) notify(message); load(); } catch (e) { notify(e.message); }
  }
  async function remove(user) {
    if (!window.confirm(`Excluir o usuário “${user.username}”? As conversas dele continuam guardadas, mas ele não entra mais.`)) return;
    try { await api(`/users/${user.username}`, { method: 'DELETE' }); notify('Usuário excluído.'); load(); } catch (e) { notify(e.message); }
  }

  async function saveDefaults() {
    try { const d = await api('/signup/settings', { method: 'PUT', json: { defaults: defaultsDraft } }); setSignup(d); setDefaultsDraft(d.defaults); notify('Perfil padrão salvo.'); } catch (e) { notify(e.message); }
  }
  async function toggleRequests(on) {
    try { setSignup(await api('/signup/settings', { method: 'PUT', json: { accessRequests: on } })); } catch (e) { notify(e.message); }
  }
  async function createInvite(event) {
    event.preventDefault();
    try {
      const r = await api('/invites', { method: 'POST', json: inviteForm });
      setCreated(r); setInviteForm(null); loadSignup();
    } catch (e) { notify(e.message); }
  }
  async function revoke(inv) {
    if (!window.confirm('Revogar este convite? O link deixa de funcionar (contas já criadas continuam).')) return;
    try { await api(`/invites/${inv.id}`, { method: 'DELETE' }); loadSignup(); } catch (e) { notify(e.message); }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); notify('Link copiado.'); } catch { notify('Não foi possível copiar; selecione o link e copie à mão.'); }
  }
  async function approve(event) {
    event.preventDefault();
    try { await api(`/access-requests/${approving.id}/approve`, { method: 'POST', json: { profile: approving.profile } }); notify(`Acesso liberado para ${approving.username}.`); setApproving(null); load(); loadSignup(); } catch (e) { notify(e.message); }
  }
  async function reject(r) {
    if (!window.confirm(`Recusar o pedido de “${r.username}”? O pedido é apagado.`)) return;
    try { await api(`/access-requests/${r.id}`, { method: 'DELETE' }); loadSignup(); } catch (e) { notify(e.message); }
  }

  if (!users) return <div className="settings-loading">Carregando…</div>;
  return (
    <div className="users-panel">
      <div className="agent-settings-head"><strong>Usuários</strong><small>As senhas ficam guardadas só como “hash” em <code>users.json</code>: nem este programa nem quem abrir o arquivo consegue ler a senha. Se você esquecer uma, defina outra aqui.</small></div>
      <div className="user-rows">
        {users.map(u => (
          <div className="user-row" key={u.username}>
            <div className="user-row-main">
              <strong>{u.name}</strong><small>{u.username}{u.email ? ` · ${u.email}` : ''}</small>
              {u.admin && <span className="badge">admin</span>}
              {u.agent && !u.admin && <span className="badge">agente</span>}
              {u.work && !u.admin && <span className="badge">trabalho</span>}
              {!u.admin && u.providers && <span className="badge" title={u.providers.join(', ')}>{u.providers.length} provedor{u.providers.length === 1 ? '' : 'es'}</span>}
              {!u.admin && u.limits && <span className="badge" title="Limites de uso">{[u.limits.messagesPerDay && `${u.limits.messagesPerDay} msg/dia`, u.limits.tokensPerDay && `${u.limits.tokensPerDay.toLocaleString('pt-BR')} tokens/dia`, u.limits.costPerMonth && `US$ ${u.limits.costPerMonth}/mês`].filter(Boolean).join(' · ')}</span>}
              {u.defaultPassword && <span className="badge warn" title="Esta conta ainda usa a senha padrão do exemplo e não entra de fora de casa."><AlertCircle size={11} /> senha padrão</span>}
            </div>
            <div className="user-row-actions">
              <label className="mini-check" title="Libera o modo Agente (arquivos e comandos)"><input type="checkbox" checked={u.agent} disabled={u.admin} onChange={e => patch(u.username, { agent: e.target.checked })} /> Agente</label>
              <label className="mini-check" title="Libera o modo Trabalho (documentos, sem terminal)"><input type="checkbox" checked={u.work} disabled={u.admin} onChange={e => patch(u.username, { work: e.target.checked })} /> Trabalho</label>
              <label className="mini-check" title="Pode conectar contas próprias em Minhas contas"><input type="checkbox" checked={u.ownAccounts !== false} disabled={u.admin} onChange={e => patch(u.username, { ownAccounts: e.target.checked })} /> Contas próprias</label>
              <label className="mini-check" title="Pode executar Python e JavaScript (botão Código e botão Executar), isolados e sem internet"><input type="checkbox" checked={u.code !== false} disabled={u.admin} onChange={e => patch(u.username, { code: e.target.checked })} /> Código</label>
              <label className="mini-check"><input type="checkbox" checked={u.admin} disabled={u.username === me.username} onChange={e => patch(u.username, { admin: e.target.checked })} /> Admin</label>
              {!u.admin && <button className="secondary-button small" onClick={() => setPicking(picking === u.username ? null : u.username)} title="Escolher quais provedores este usuário pode usar"><Server size={13} /> Provedores</button>}
              {!u.admin && <button className="secondary-button small" onClick={() => { setLimiting(limiting === u.username ? null : u.username); setLimitDraft(u.limits || EMPTY_LIMITS); }} title="Limites de uso"><Gauge size={13} /> Limites</button>}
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
            {limiting === u.username && !u.admin && (
              <form className="user-providers" onSubmit={e => { e.preventDefault(); patch(u.username, { limits: limitDraft }, 'Limites salvos.'); setLimiting(null); }}>
                <LimitsFields value={limitDraft} onChange={setLimitDraft} />
                <small className="muted">Contam as respostas de hoje (renova à meia-noite) e o custo estimado do mês. O uso de contas próprias (Minhas contas) não conta.</small>
                <div className="user-add-foot"><button className="primary-button">Salvar limites</button></div>
              </form>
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
          <input className="text-input" type="email" placeholder="E-mail (opcional)" value={form.email} onChange={e => setForm({ ...form, email: e.target.value.trim() })} autoComplete="off" />
          <input className="text-input" type="text" placeholder="Senha (mín. 6 caracteres)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete="off" />
        </div>
        <div className="user-add-foot">
          <label className="mini-check"><input type="checkbox" checked={form.agent} onChange={e => setForm({ ...form, agent: e.target.checked })} /> Modo Agente</label>
          <label className="mini-check"><input type="checkbox" checked={form.admin} onChange={e => setForm({ ...form, admin: e.target.checked })} /> Administrador</label>
          <button className="primary-button" disabled={!form.username.trim() || form.password.length < 6}><Plus size={14} /> Criar usuário</button>
        </div>
        <small className="muted">Os outros itens (Trabalho, contas próprias, provedores e limites) seguem o perfil padrão abaixo.</small>
      </form>

      {/* ---------- Convites ---------- */}
      <section className="signup-section">
        <div className="signup-head">
          <strong><Link2 size={14} /> Convites</strong>
          <button className="primary-button small" onClick={() => { setCreated(null); setInviteForm({ profile: { ...(signup?.defaults || {}), admin: false }, expiresInDays: 7, maxUses: 1, note: '' }); }}><Plus size={13} /> Criar convite</button>
        </div>
        <small className="muted">Mande o link para a pessoa: ela cria o próprio usuário e senha e entra com as permissões do convite.</small>
        {created && (
          <div className="invite-created">
            <strong><Check size={14} /> Convite criado{created.invite.note ? ` (${created.invite.note})` : ''}</strong>
            <div className="invite-link"><input className="text-input" readOnly value={created.url} onFocus={e => e.target.select()} /><button className="secondary-button" onClick={() => copy(created.url)}><Copy size={13} /> Copiar</button></div>
            <small className="warn-text">Este link só aparece agora. Copie e envie; depois ele não pode ser visto de novo (dá para revogar e criar outro).</small>
          </div>
        )}
        {inviteForm && (
          <form className="invite-form" onSubmit={createInvite}>
            <div className="invite-form-head"><strong>Novo convite</strong><button type="button" className="icon-button small" onClick={() => setInviteForm(null)} aria-label="Fechar"><X size={14} /></button></div>
            <div className="limits-fields">
              <label><span>Observação</span><input className="text-input" maxLength={120} placeholder="ex.: para a Aline" value={inviteForm.note} onChange={e => setInviteForm({ ...inviteForm, note: e.target.value })} /></label>
              <label><span>Validade (dias)</span><input className="text-input" type="number" min="1" max="30" value={inviteForm.expiresInDays} onChange={e => setInviteForm({ ...inviteForm, expiresInDays: Number(e.target.value) })} /></label>
              <label><span>Número de usos</span><input className="text-input" type="number" min="1" max="50" value={inviteForm.maxUses} onChange={e => setInviteForm({ ...inviteForm, maxUses: Number(e.target.value) })} /></label>
            </div>
            <ProfileEditor value={inviteForm.profile} onChange={profile => setInviteForm({ ...inviteForm, profile })} providers={providers} allowAdmin />
            {inviteForm.profile.admin && <small className="warn-text"><AlertCircle size={12} /> Quem usar este convite vira administrador (acesso total).</small>}
            <div className="user-add-foot"><button className="primary-button"><Link2 size={13} /> Criar convite</button></div>
          </form>
        )}
        {invites.length > 0 && (
          <div className="invite-list">
            {invites.map(inv => (
              <div className={`invite-row ${inv.state}`} key={inv.id}>
                <div><strong>{inv.note || 'Convite sem observação'}</strong><small>criado por {inv.createdBy || '—'} em {fmtDate(inv.createdAt)} · vale até {fmtDate(inv.expiresAt)}{inv.usedBy?.length ? ` · usado por ${inv.usedBy.map(x => x.username).join(', ')}` : ''}</small></div>
                <span className={`badge state-${inv.state}`}>{STATE_LABEL[inv.state]}</span>
                <span className="invite-uses">{inv.uses}/{inv.maxUses} uso{inv.maxUses === 1 ? '' : 's'}</span>
                {inv.state === 'ativo' ? <button className="secondary-button small" onClick={() => revoke(inv)}>Revogar</button> : <span />}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ---------- Pedidos de acesso ---------- */}
      <section className="signup-section">
        <div className="signup-head">
          <strong><UserCheck size={14} /> Pedidos de acesso{requests.length ? ` (${requests.length})` : ''}</strong>
          <label className="mini-check"><input type="checkbox" checked={Boolean(signup?.accessRequests)} onChange={e => toggleRequests(e.target.checked)} /> Permitir pedidos de acesso na tela de login</label>
        </div>
        <small className="muted">Com a opção ligada, a tela de login mostra “Pedir acesso”. A pessoa escolhe usuário e senha e espera você aprovar. Pedidos pendentes expiram em 14 dias.</small>
        {requests.map(r => (
          <div className="invite-row" key={r.id}>
            <div><strong>{r.name} <small>({r.username})</small></strong><small>{r.email ? `${r.email} · ` : ''}{r.reason || 'Sem motivo informado'} · {fmtDate(r.createdAt)}</small></div>
            <span />
            <button className="primary-button small" onClick={() => setApproving({ ...r, profile: { ...(signup?.defaults || {}), admin: false } })}><UserCheck size={13} /> Aprovar</button>
            <button className="secondary-button small" onClick={() => reject(r)}><UserX size={13} /> Recusar</button>
          </div>
        ))}
        {!requests.length && signup?.accessRequests && <small className="muted">Nenhum pedido pendente.</small>}
        {approving && (
          <form className="invite-form" onSubmit={approve}>
            <div className="invite-form-head"><strong>Aprovar {approving.name} ({approving.username})</strong><button type="button" className="icon-button small" onClick={() => setApproving(null)} aria-label="Fechar"><X size={14} /></button></div>
            <ProfileEditor value={approving.profile} onChange={profile => setApproving({ ...approving, profile })} providers={providers} allowAdmin />
            <div className="user-add-foot"><button className="primary-button"><UserCheck size={13} /> Criar usuário</button></div>
          </form>
        )}
      </section>

      {/* ---------- Perfil padrão ---------- */}
      <section className="signup-section">
        <div className="signup-head"><strong>Perfil padrão de novos usuários</strong></div>
        <small className="muted">Usado ao criar convites e aprovar pedidos (dá para mudar caso a caso). Novos usuários nunca são administradores, a menos que você marque isso no convite ou na aprovação.</small>
        {defaultsDraft && <ProfileEditor value={defaultsDraft} onChange={setDefaultsDraft} providers={providers} />}
        <div className="user-add-foot"><button className="primary-button" onClick={saveDefaults} disabled={!defaultsDraft}>Salvar perfil padrão</button></div>
      </section>
    </div>
  );
}
