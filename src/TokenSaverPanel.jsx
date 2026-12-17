// Configurações → Economia de tokens: técnicas que cada usuário liga para gastar menos.
import React, { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { api } from './api.js';

export default function TokenSaverPanel({ notify, onChanged }) {
  const [data, setData] = useState(null);
  useEffect(() => { api('/token-saver').then(setData).catch(e => notify(e.message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function set(id, value) {
    try { setData(await api('/token-saver', { method: 'PUT', json: { [id]: value } })); onChanged?.(); } catch (e) { notify(e.message); }
  }
  const all = data && data.options.every(o => data.config[o.id]);
  const hasOwn = Boolean(data?.own?.length);
  return (
    <section className="settings-section">
      <h3>Economia de tokens</h3>
      <p className="muted">Cada opção reduz o que vai para o modelo em cada mensagem: menos custo nos provedores pagos, menos limite gasto nos grátis e respostas mais rápidas. Valem só para a sua conta. Em troca, o modelo pode lembrar menos da conversa ou dos anexos.</p>
      {!data ? <LoaderCircle size={16} className="spin" /> : (
        <>
          <div className="order-add"><button className="secondary-button" onClick={() => Promise.all(data.options.map(o => api('/token-saver', { method: 'PUT', json: { [o.id]: !all } }))).then(r => { setData(r.at(-1)); onChanged?.(); })}>{all ? 'Desligar todas' : 'Ligar todas'}</button> <button className="secondary-button" disabled={!hasOwn} onClick={() => set('reset', true)} title="Descarta as suas escolhas e volta ao que o administrador definiu">Voltar ao padrão</button></div>
          {data.options.map(o => (
            <label className="check-line" key={o.id}>
              <input type="checkbox" checked={data.config[o.id]} onChange={e => set(o.id, e.target.checked)} />
              <span><strong>{o.label}</strong><small>{o.text}{data.own?.includes(o.id) ? '' : (data.defaults?.[o.id] ? ' · padrão do administrador: ligado' : '')}</small></span>
            </label>
          ))}
          <p className="muted">Também ajuda: escolher um modelo grátis ou o Automático em “Econômico”, desligar a Internet quando não precisar e começar uma conversa nova quando mudar de assunto.</p>
        </>
      )}
    </section>
  );
}
