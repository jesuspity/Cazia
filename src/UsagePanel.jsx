// Configurações → Uso: tokens por modelo e custo estimado (com os preços informados pelo administrador).
import React, { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { api } from './api.js';
import UsageAdmin from './UsageAdmin.jsx';

const fmt = n => Number(n || 0).toLocaleString('pt-BR');
const money = v => (v == null ? '—' : `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);

function PersonalUsage({ user, notify }) {
  const [days, setDays] = useState(30);
  const [all, setAll] = useState(false);
  const [data, setData] = useState(null);
  const [prices, setPrices] = useState({});
  const [dirty, setDirty] = useState(false);
  const [limits, setLimits] = useState(null);
  useEffect(() => { api('/limits').then(setLimits).catch(() => {}); }, []);

  async function load() {
    try {
      const report = await api(`/usage?days=${days}${all ? '&all=1' : ''}`);
      setData(report);
      setPrices(Object.fromEntries(report.models.map(m => [m.key, { in: m.price?.in ?? '', out: m.price?.out ?? '' }])));
      setDirty(false);
    } catch (error) { notify(error.message); }
  }
  useEffect(() => { load(); }, [days, all]); // eslint-disable-line react-hooks/exhaustive-deps

  async function savePrices() {
    try { await api('/usage/prices', { method: 'PUT', json: { prices } }); notify('Preços salvos.'); await load(); } catch (error) { notify(error.message); }
  }
  if (!data) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  const peak = Math.max(1, ...data.series.map(d => d.tokens));
  return (
    <div className="lib-list">
      <div className="agent-settings-head"><strong>Uso e custo</strong>
        <small>Soma os tokens de cada resposta{data.scope === 'all' ? ' de todos os usuários' : ' das suas conversas'}. Quando o provedor não informa a contagem, o programa estima (≈ 4 caracteres por token). O ChatGPT pela conta entra na sua assinatura (sem custo por token). O custo é uma estimativa com os preços que você informar abaixo.</small></div>
      {limits && <LimitsCard data={limits} admin={user.admin} />}
      <div className="field-row">
        <label className="field"><span>Período</span>
          <select value={days} onChange={e => setDays(Number(e.target.value))}>{[7, 30, 90, 365].map(d => <option key={d} value={d}>Últimos {d} dias</option>)}</select>
        </label>
        {user.admin && <label className="check-line"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /><span><strong>Todos os usuários</strong></span></label>}
      </div>
      <div className="usage-cards">
        <div><b>{fmt(data.total.messages)}</b><small>respostas</small></div>
        <div><b>{fmt(data.total.input)}</b><small>tokens enviados</small></div>
        <div><b>{fmt(data.total.output)}</b><small>tokens recebidos</small></div>
        <div><b>{money(data.models.some(m => m.cost != null) ? data.total.cost : null)}</b><small>custo estimado</small></div>
      </div>
      <div className="usage-bars" title="Tokens por dia">{data.series.map(d => <i key={d.day} style={{ height: `${Math.max(3, (d.tokens / peak) * 100)}%` }} title={`${d.day}: ${fmt(d.tokens)} tokens, ${d.messages} respostas`} />)}</div>
      {data.models.length ? (
        <table className="usage-table">
          <thead><tr><th>Modelo</th><th>Respostas</th><th>Enviados</th><th>Recebidos</th><th>Custo</th>{user.admin && <th>US$/1M env. · rec.</th>}</tr></thead>
          <tbody>{data.models.map(m => (
            <tr key={m.key}>
              <td>{m.provider} · {m.model}{m.estimated ? <small title="Respostas sem contagem do provedor foram estimadas"> ≈{m.estimated} est.</small> : null}</td>
              <td>{fmt(m.messages)}</td><td>{fmt(m.input)}</td><td>{fmt(m.output)}</td>
              <td>{m.subscription ? 'assinatura' : money(m.cost)}</td>
              {user.admin && <td>{m.subscription ? '—' : <>
                <input className="text-input price-input" type="number" min="0" step="0.01" placeholder="entrada" value={prices[m.key]?.in ?? ''} onChange={e => { setPrices(p => ({ ...p, [m.key]: { ...p[m.key], in: e.target.value } })); setDirty(true); }} />{' '}
                <input className="text-input price-input" type="number" min="0" step="0.01" placeholder="saída" value={prices[m.key]?.out ?? ''} onChange={e => { setPrices(p => ({ ...p, [m.key]: { ...p[m.key], out: e.target.value } })); setDirty(true); }} />
              </>}</td>}
            </tr>
          ))}</tbody>
        </table>
      ) : <div className="lib-empty">Ainda não há respostas neste período.</div>}
      {user.admin && dirty && <div className="lib-actions"><button className="primary-button" onClick={savePrices}>Salvar preços</button></div>}
    </div>
  );
}

/** Barra de consumo de um limite (verde, amarela a partir de 80%, vermelha no limite). */
function LimitLine({ label, used, limit, money = false }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const show = v => (money ? `US$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : fmt(v));
  return (
    <div className="limit-line">
      <span>{label}</span>
      <div className="limit-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><i className={pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''} style={{ width: `${pct}%` }} /></div>
      <span>{show(used)} de {show(limit)}</span>
    </div>
  );
}
function limitLines(limits, used) {
  if (!limits) return null;
  return (
    <>
      {limits.messagesPerDay > 0 && <LimitLine label="Mensagens hoje" used={used.messages} limit={limits.messagesPerDay} />}
      {limits.tokensPerDay > 0 && <LimitLine label="Tokens hoje" used={used.tokens} limit={limits.tokensPerDay} />}
      {limits.costPerMonth > 0 && <LimitLine label="Custo do mês" used={used.cost} limit={limits.costPerMonth} money />}
    </>
  );
}
/** Configurações → Uso: o próprio limite e consumo (e, para o administrador, o de todos). */
function LimitsCard({ data, admin }) {
  const others = (data.all || []).filter(u => !u.admin && u.limits);
  return (
    <div className="limit-card">
      <strong>Limites de uso</strong>
      {admin
        ? <small className="muted">Administradores não têm limite. O uso de contas próprias (Minhas contas) não conta para ninguém. Mensagens e tokens renovam à meia-noite; o custo, no dia 1º.</small>
        : data.mine.limits
          ? <>{limitLines(data.mine.limits, data.mine.used)}<small className="muted">Renova à meia-noite (custo: no dia 1º). O uso das suas contas próprias (Minhas contas) não conta.</small></>
          : <small className="muted">Seu usuário não tem limite de uso.</small>}
      {admin && (others.length
        ? others.map(u => <div key={u.username} className="limit-user"><b>{u.name} <small>({u.username})</small></b>{limitLines(u.limits, u.used)}</div>)
        : <small className="muted">Nenhum usuário tem limite definido (Configurações → Usuários → Limites).</small>)}
    </div>
  );
}

/** Configurações → Uso. O administrador abre no painel de todos os usuários; a visão de modelos e preços fica na outra aba. */
export default function UsagePanel({ user, notify }) {
  const [view, setView] = useState(user.admin ? 'users' : 'mine');
  if (!user.admin) return <PersonalUsage user={user} notify={notify} />;
  return (
    <div className="ua-shell">
      <div className="ua-tabs" role="tablist">
        <button role="tab" aria-selected={view === 'users'} className={view === 'users' ? 'on' : ''} onClick={() => setView('users')}>Painel dos usuários</button>
        <button role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => setView('mine')}>Modelos, preços e limites</button>
      </div>
      {view === 'users' ? <UsageAdmin notify={notify} /> : <PersonalUsage user={user} notify={notify} />}
    </div>
  );
}
