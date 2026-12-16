// Configurações → Automático e inteligência: estratégias do modelo Automático, a ordem do usuário
// e (administrador) a chave e os dados da Artificial Analysis, com correção manual da nota.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, LoaderCircle, Plus, RefreshCw, Save, X } from 'lucide-react';
import { api } from './api.js';
import { IntelBadge, QuotaCell, costLabel, costTitle } from './ModelPicker.jsx';

const STRATEGY_TEXT = {
  value: ['Custo-benefício', 'Divide o índice de inteligência pelo custo por milhão de tokens. Modelos grátis contam com um custo mínimo, para a inteligência ainda pesar.'],
  smart: ['Maior inteligência', 'Só o índice de inteligência, do maior para o menor.'],
  cheap: ['Econômico', 'Primeiro o menor custo; entre modelos de mesmo custo, o mais inteligente.'],
  custom: ['Minha ordem', 'Exatamente a ordem que você montar abaixo.']
};

export default function ModelsPanel({ user, models, notify, onChanged }) {
  const real = useMemo(() => (models || []).filter(m => !m.auto), [models]);
  const byKey = useMemo(() => new Map(real.map(m => [m.key, m])), [real]);
  const [config, setConfig] = useState(null);
  const [preview, setPreview] = useState(null);
  const [adding, setAdding] = useState('');
  const [intel, setIntel] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [overrides, setOverrides] = useState({});
  const [filter, setFilter] = useState('');
  const [quota, setQuota] = useState(null);
  const loadQuota = () => api('/models/quota').then(setQuota).catch(() => setQuota({}));

  const loadPreview = () => api('/auto-model/preview').then(setPreview).catch(e => notify(e.message));
  useEffect(() => {
    api('/auto-model').then(setConfig).catch(e => notify(e.message));
    loadPreview();
    api('/models/intel').then(setIntel).catch(() => {});
    if (user.admin) api('/settings').then(s => setOverrides(s.modelIntel || {})).catch(() => {});
    if (user.admin) loadQuota();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveOrder(order) {
    try { setConfig(await api('/auto-model', { method: 'PUT', json: { order } })); loadPreview(); } catch (e) { notify(e.message); }
  }
  const move = (i, d) => { const o = [...config.order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; saveOrder(o); };

  async function saveKey() {
    setBusy(true);
    try { setIntel(await api('/models/intel/key', { method: 'PUT', json: { apiKey: key } })); setKey(''); notify('Chave salva.'); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function refresh() {
    setBusy(true);
    try { setIntel(await api('/models/intel/refresh', { method: 'POST' })); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function saveOverrides() {
    try { await api('/models/intel/overrides', { method: 'PUT', json: { overrides } }); notify('Notas salvas.'); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); }
  }

  const term = filter.trim().toLowerCase();
  const table = real.filter(m => !term || `${m.name} ${m.providerName} ${m.intel?.aaName || ''}`.toLowerCase().includes(term));

  return (
    <div className="models-panel">
      <section className="settings-section">
        <h3>Modelo Automático</h3>
        <p className="muted">No seletor de modelos, o grupo <strong>Automático</strong> tem quatro opções. A Cazia escolhe o melhor modelo disponível pela estratégia e, se ele falhar antes de responder (limite de uso, fora do ar), passa sozinha para o próximo da lista. Modelos com falha ficam de fora e os instáveis vão para o fim. A resposta mostra qual modelo atendeu.</p>
        <div className="strategy-grid">
          {Object.entries(STRATEGY_TEXT).map(([id, [title, text]]) => (
            <div className="strategy-card" key={id}>
              <strong>{title}</strong>
              <small>{text}</small>
              <ol>{(preview?.[id] || []).map(m => <li key={m.key}><span>{m.name}</span> <IntelBadge intel={m.intel} /> <em>{m.providerName} · {costLabel(m.intel)}</em></li>)}</ol>
              {preview && !preview[id]?.length && <small className="muted">Nenhum modelo.</small>}
            </div>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h3>Minha ordem</h3>
        <p className="muted">Usada pela opção “Minha ordem”. Vazia, ela segue o custo-benefício.</p>
        {!config ? <LoaderCircle size={16} className="spin" /> : (
          <>
            <ol className="order-list">
              {config.order.map((k, i) => (
                <li key={k}>
                  <span className="order-num">{i + 1}</span>
                  <span className="order-name">{byKey.get(k)?.name || k}<small>{byKey.get(k)?.providerName || 'indisponível agora'}</small></span>
                  {byKey.get(k) && <IntelBadge intel={byKey.get(k).intel} />}
                  <button className="icon-button small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir"><ArrowUp size={14} /></button>
                  <button className="icon-button small" onClick={() => move(i, 1)} disabled={i === config.order.length - 1} aria-label="Descer"><ArrowDown size={14} /></button>
                  <button className="icon-button small" onClick={() => saveOrder(config.order.filter(x => x !== k))} aria-label="Remover"><X size={14} /></button>
                </li>
              ))}
            </ol>
            <div className="order-add">
              <select value={adding} onChange={e => setAdding(e.target.value)}>
                <option value="">Adicionar um modelo…</option>
                {real.filter(m => !config.order.includes(m.key)).sort((a, b) => (b.intel?.index || 0) - (a.intel?.index || 0)).map(m => <option key={m.key} value={m.key}>{m.name} · {m.providerName} · IA {m.intel?.index ?? '?'} · {costLabel(m.intel)}</option>)}
              </select>
              <button className="secondary-button" disabled={!adding} onClick={() => { saveOrder([...config.order, adding]); setAdding(''); }}><Plus size={13} /> Adicionar</button>
            </div>
          </>
        )}
      </section>

      {user.admin && (
        <section className="settings-section">
          <h3>Índice de inteligência (Artificial Analysis)</h3>
          <p className="muted">
            A nota de cada modelo vem da <a href="https://artificialanalysis.ai/" target="_blank" rel="noreferrer">Artificial Analysis <ExternalLink size={11} /></a> (Intelligence Index), atualizada uma vez por dia pela API gratuita deles. Os dados ficam só neste computador (licença de uso interno). Sem chave, ou para modelos que não estão na lista, a nota é estimada pelo nome e aparece com “≈”.
          </p>
          <div className="intel-status">
            {intel ? (
              intel.hasKey
                ? <span>{intel.count ? `${intel.count} modelos da Artificial Analysis · atualizado ${new Date(intel.at).toLocaleString('pt-BR')}` : 'Chave configurada; ainda sem dados.'}{intel.error ? <b className="intel-error"> · {intel.error}</b> : null}</span>
                : <span>Sem chave. Crie uma conta grátis em artificialanalysis.ai, gere a chave da API e cole abaixo (ou ponha em <code>artificial_analysis.api_key</code> no apis.json).</span>
            ) : <LoaderCircle size={14} className="spin" />}
          </div>
          <div className="order-add">
            <input className="text-input" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder={intel?.hasKey ? 'Nova chave (deixe vazio para manter)' : 'Chave da API da Artificial Analysis'} />
            <button className="primary-button" onClick={saveKey} disabled={busy || !key.trim()}><Save size={13} /> Salvar chave</button>
            <button className="secondary-button" onClick={refresh} disabled={busy || !intel?.hasKey}><RefreshCw size={13} className={busy ? 'spin' : ''} /> Atualizar agora</button>
          </div>

          <h4>Notas por modelo</h4>
          <p className="muted">Corrija a nota quando a ligação automática errar ou não achar o modelo (0 a 100; vazio = automático).</p>
          <input className="text-input" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar modelos" />
          <div className="intel-table">
            <div className="intel-row head"><span>Modelo · na Artificial Analysis</span><span>Nota</span><span>Custo</span><span title="Quanto ainda resta da cota do modelo. Passe o mouse para ver os detalhes.">Restante <button className="icon-button quota-refresh" onClick={() => { setQuota(null); loadQuota(); }} title="Atualizar" aria-label="Atualizar restante"><RefreshCw size={11} /></button></span><span>Corrigir</span></div>
            {table.slice(0, 300).map(m => (
              <div className="intel-row" key={m.key}>
                <span><strong>{m.name}</strong><small>{m.providerName} · {m.intel?.aaName ? `AA: ${m.intel.aaName}` : m.intel?.source === 'manual' ? 'nota manual' : 'não encontrado (estimado)'}</small></span>
                <span><IntelBadge intel={m.intel} /></span>
                <span title={costTitle(m.intel)}>{costLabel(m.intel)}</span>
                <QuotaCell quota={quota ? quota[m.key] || { percent: null, label: '—', detail: '' } : null} />
                <span><input type="number" min="0" max="100" value={overrides[m.key]?.index ?? ''} onChange={e => setOverrides(o => ({ ...o, [m.key]: { ...(o[m.key] || {}), index: e.target.value === '' ? '' : Number(e.target.value) } }))} aria-label={`Nota de ${m.name}`} /></span>
              </div>
            ))}
          </div>
          <div className="modal-actions"><button className="primary-button" onClick={saveOverrides}><Save size={13} /> Salvar notas</button></div>
        </section>
      )}
    </div>
  );
}
