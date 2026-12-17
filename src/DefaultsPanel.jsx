// Configurações → Padrões dos usuários (administrador): valores iniciais para todo mundo.
// Cada usuário pode mudar o que quiser na própria conta; a escolha dele vale sobre o padrão.
import React, { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { api } from './api.js';
import { AUTONOMY } from './AgentUI.jsx';

const STRATEGIES = [['value', 'Custo-benefício'], ['smart', 'Maior inteligência'], ['cheap', 'Econômico'], ['custom', 'Minha ordem']];

export default function DefaultsPanel({ notify, onChanged }) {
  const [defaults, setDefaults] = useState(null);
  const [options, setOptions] = useState([]);
  useEffect(() => {
    api('/user-defaults').then(d => setDefaults(d.defaults)).catch(e => notify(e.message));
    api('/token-saver').then(d => setOptions(d.options)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(patch) {
    try { setDefaults((await api('/user-defaults', { method: 'PUT', json: patch })).defaults); onChanged?.(); } catch (e) { notify(e.message); }
  }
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
        <small className="muted">Modelos de reserva e o modelo padrão ficam em “Automático e inteligência” e em “Geral”.</small>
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
