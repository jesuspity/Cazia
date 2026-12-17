// Configurações → Padrões dos usuários (administrador): valores iniciais para todo mundo.
// Cada usuário pode mudar o que quiser na própria conta; a escolha dele vale sobre o padrão.
import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, LoaderCircle, Plus, X } from 'lucide-react';
import { api } from './api.js';
import { AUTONOMY } from './AgentUI.jsx';
import { BackupSlots } from './ModelsPanel.jsx';
import { IntelBadge, costLabel } from './ModelPicker.jsx';

const STRATEGIES = [['value', 'Custo-benefício'], ['smart', 'Maior inteligência'], ['cheap', 'Econômico'], ['custom', 'Minha ordem']];

export default function DefaultsPanel({ models = [], notify, onChanged }) {
  const real = models.filter(m => !m.auto);
  const byKey = new Map(real.map(m => [m.key, m]));
  const [adding, setAdding] = useState('');
  const [defaults, setDefaults] = useState(null);
  const [options, setOptions] = useState([]);
  useEffect(() => {
    api('/user-defaults').then(d => setDefaults(d.defaults)).catch(e => notify(e.message));
    api('/token-saver').then(d => setOptions(d.options)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(patch) {
    try { setDefaults((await api('/user-defaults', { method: 'PUT', json: patch })).defaults); onChanged?.(); } catch (e) { notify(e.message); }
  }
  const move = (i, d) => { const o = [...defaults.order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; save({ order: o }); };
  if (!defaults) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  return (
    <div className="defaults-panel">
      <section className="settings-section">
        <h3>Padrões dos usuários</h3>
        <p className="muted">Valores iniciais para todos os usuários. Quem já escolheu o seu em Configurações ou no campo de mensagem continua com a própria escolha; o padrão vale para quem nunca mexeu. Cada pessoa pode mudar depois e “voltar ao padrão”.</p>
      </section>

      <section className="settings-section">
        <h3>Autonomia do Agente</h3>
        <div className="segmented" role="radiogroup" aria-label="Autonomia padrão do Agente">
          {AUTONOMY.map(a => (
            <label key={a.id} className={`check-line ${defaults.autonomy === a.id ? 'on' : ''}`}>
              <input type="radio" name="autonomy" checked={defaults.autonomy === a.id} onChange={() => save({ autonomy: a.id })} />
              <span><strong>{a.label}</strong><small>{a.hint}</small></span>
            </label>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h3>Aparência e Automático</h3>
        <div className="field-row">
          <label className="field"><span>Tema</span>
            <select className="text-input" value={defaults.theme} onChange={e => save({ theme: e.target.value })}>
              <option value="light">Claro</option>
              <option value="dark">Escuro</option>
            </select>
          </label>
          <label className="field"><span>Estratégia do modelo Automático</span>
            <select className="text-input" value={defaults.autoStrategy} onChange={e => save({ autoStrategy: e.target.value })}>
              {STRATEGIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <small className="muted">O modelo padrão da conversa fica em “Geral”.</small>
      </section>

      <section className="settings-section">
        <h3>Minha ordem (padrão)</h3>
        <p className="muted">Lista usada pela opção “Minha ordem” do Automático por quem não montou a própria. Vazia, segue o custo-benefício.</p>
        <ol className="order-list">
          {defaults.order.map((k, i) => (
            <li key={k}>
              <span className="order-num">{i + 1}</span>
              <span className="order-name">{byKey.get(k)?.name || k}<small>{byKey.get(k)?.providerName || 'indisponível agora'}</small></span>
              {byKey.get(k) && <IntelBadge intel={byKey.get(k).intel} />}
              <button className="icon-button small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir"><ArrowUp size={14} /></button>
              <button className="icon-button small" onClick={() => move(i, 1)} disabled={i === defaults.order.length - 1} aria-label="Descer"><ArrowDown size={14} /></button>
              <button className="icon-button small" onClick={() => save({ order: defaults.order.filter(x => x !== k) })} aria-label="Remover"><X size={14} /></button>
            </li>
          ))}
        </ol>
        <div className="order-add">
          <select value={adding} onChange={e => setAdding(e.target.value)}>
            <option value="">Adicionar um modelo…</option>
            {real.filter(m => !defaults.order.includes(m.key)).sort((a, b) => (b.intel?.index || 0) - (a.intel?.index || 0)).map(m => <option key={m.key} value={m.key}>{m.name} · {m.providerName} · IA {m.intel?.index ?? '?'} · {costLabel(m.intel)}</option>)}
          </select>
          <button className="secondary-button" disabled={!adding} onClick={() => { save({ order: [...defaults.order, adding] }); setAdding(''); }}><Plus size={13} /> Adicionar</button>
        </div>
      </section>

      <section className="settings-section">
        <h3>Modelos de reserva (padrão)</h3>
        <p className="muted">Até 3, em sequência, para quando o modelo escolhido não responde. Vale para quem não definiu as próprias reservas.</p>
        <BackupSlots title="Reserva padrão" list={defaults.backups} models={real} onChange={(i, key) => { const next = [...defaults.backups]; next[i] = key; save({ backups: next.filter(Boolean).filter((k, n, all) => all.indexOf(k) === n) }); }} />
      </section>

      <section className="settings-section">
        <h3>Economia de tokens</h3>
        <p className="muted">Opções ligadas por padrão para quem ainda não escolheu.</p>
        {options.map(o => (
          <label className="check-line" key={o.id}>
            <input type="checkbox" checked={Boolean(defaults.tokenSaver[o.id])} onChange={e => save({ tokenSaver: { [o.id]: e.target.checked } })} />
            <span><strong>{o.label}</strong><small>{o.text}</small></span>
          </label>
        ))}
      </section>
    </div>
  );
}
