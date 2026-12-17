// Configurações → Automático e inteligência: estratégias do modelo Automático, a ordem do usuário
// e (administrador) a chave e os dados da Artificial Analysis, com correção manual da nota.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, LoaderCircle, Plus, RefreshCw, Save, X } from 'lucide-react';
import { api } from './api.js';
import { IntelBadge, QuotaCell, costLabel, costTitle } from './ModelPicker.jsx';
import { valueExplain, valueScore, DEFAULT_SUBSCRIPTION_COST } from './ranking.js';

const STRATEGY_TEXT = {
  value: ['Custo-benefício', 'Inteligência ÷ custo (US$ por milhão de tokens). Modelos grátis contam como custo 0,0001, então os grátis de nota alta ficam no topo; assinaturas (ChatGPT) contam com o custo definido abaixo. Pagos sem preço conhecido vão para o fim.'],
  smart: ['Maior inteligência', 'Só a inteligência, da maior para a menor; entre notas iguais, o mais barato.'],
  cheap: ['Econômico', 'Menor custo primeiro (todos os grátis empatam) e, entre custos iguais, o mais inteligente. Pagos sem preço vão para o fim.'],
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
  const [subCost, setSubCost] = useState('');
  const [backups, setBackups] = useState(null);
  const loadQuota = () => api('/models/quota').then(setQuota).catch(() => setQuota({}));

  const loadPreview = () => api('/auto-model/preview').then(setPreview).catch(e => notify(e.message));
  useEffect(() => {
    api('/auto-model').then(setConfig).catch(e => notify(e.message));
    api('/backup-models').then(setBackups).catch(() => {});
    loadPreview();
    api('/models/intel').then(setIntel).catch(() => {});
    if (user.admin) api('/settings').then(s => { setOverrides(s.modelIntel || {}); setSubCost(String(s.rankingSubscriptionCost ?? DEFAULT_SUBSCRIPTION_COST)); }).catch(() => {});
    if (user.admin) loadQuota();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveOrder(order) {
    try { setConfig(await api('/auto-model', { method: 'PUT', json: { order } })); loadPreview(); } catch (e) { notify(e.message); }
  }
  async function saveBackups(patch) {
    try { setBackups(await api('/backup-models', { method: 'PUT', json: patch })); } catch (e) { notify(e.message); }
  }
  const setSlot = (list, i, key) => {
    const next = [...list];
    next[i] = key;
    return next.filter(Boolean).filter((k, n, all) => all.indexOf(k) === n);
  };
  const move = (i, d) => { const o = [...config.order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; saveOrder(o); };

  async function saveKey() {
    setBusy(true);
    try { setIntel(await api('/models/intel/key', { method: 'PUT', json: { apiKey: key } })); setKey(''); notify('Chave salva.'); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function refresh() {
    setBusy(true);
    try { setIntel(await api('/models/intel/refresh', { method: 'POST' })); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function saveSubCost() {
    try { await api('/settings', { method: 'PUT', json: { rankingSubscriptionCost: Number(String(subCost).replace(',', '.')) } }); notify('Custo das assinaturas salvo.'); onChanged?.(); loadPreview(); } catch (e) { notify(e.message); }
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
        <p className="muted">No seletor de modelos, o grupo <strong>Automático</strong> tem quatro opções. A Cazia escolhe o melhor modelo disponível pela estratégia e, se ele falhar antes de responder (limite de uso, fora do ar), passa sozinha para o próximo da lista. A resposta mostra qual modelo atendeu.</p>
        <p className="muted">Regras em todas as estratégias: modelos com falha permanente ficam de fora; instáveis ou sem cota (Restante 0%) vão para o fim; notas estimadas pelo nome (≈) valem 10% menos. A ordenação do seletor de modelos usa exatamente a mesma conta.</p>
        <div className="strategy-grid">
          {Object.entries(STRATEGY_TEXT).map(([id, [title, text]]) => (
            <div className="strategy-card" key={id}>
              <strong>{title}</strong>
              <small>{text}</small>
              <ol>{(preview?.[id] || []).map(m => (
                <li key={m.key}><span>{m.name}</span> <IntelBadge intel={m.intel} /> <em>{m.providerName} · {costLabel(m.intel)}</em>
                  {id !== 'custom' && <small className="strategy-math" title="Conta usada no ranking (inteligência ÷ custo efetivo)">{valueExplain(m.intel, preview?._opts)}{m.health === 'limited' ? ' · instável' : ''}{m.quota === 0 ? ' · sem cota' : ''}</small>}
                </li>
              ))}</ol>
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

      <section className="settings-section">
        <h3>Modelos de reserva</h3>
        <p className="muted">Quando você escolhe um modelo fixo e ele não responde (limite de uso, sem saldo, fora do ar ou resposta vazia), a Cazia passa sozinha para a 1ª reserva, depois a 2ª e a 3ª. No modo Automático isso já acontece com a própria lista do Automático. A resposta mostra “Reserva →” e o modelo que atendeu.</p>
        {!backups ? <LoaderCircle size={16} className="spin" /> : (
          <>
            <BackupSlots title="Minhas reservas" list={backups.mine} models={real} onChange={(i, key) => saveBackups({ mine: setSlot(backups.mine, i, key) })} />
            <p className="muted">{backups.effective.source === 'user' ? 'Valendo: as suas reservas.' : backups.effective.source === 'admin' ? `Você não escolheu reservas, então vale o padrão do administrador: ${backups.effective.keys.map(k => byKey.get(k)?.name || k).join(' → ')}.` : 'Sem reservas: se o modelo falhar, a Cazia só mostra o erro.'}</p>
            {user.admin && (
              <>
                <h4>Reserva padrão de todos os usuários</h4>
                <p className="muted">Vale para quem não escolheu reservas próprias.</p>
                <BackupSlots title="Padrão do administrador" list={backups.defaults} models={real} onChange={(i, key) => saveBackups({ defaults: setSlot(backups.defaults, i, key) })} />
              </>
            )}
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

          <h4>Custo considerado para assinaturas</h4>
          <p className="muted">O ChatGPT pela conta não cobra por token. Para o ranking, ele entra com este custo (US$ por milhão de tokens): fica depois dos grátis e à frente de pagos mais caros. Padrão: 0,05.</p>
          <div className="order-add">
            <input className="text-input sub-cost" type="number" min="0" max="10" step="0.01" value={subCost} onChange={e => setSubCost(e.target.value)} aria-label="Custo considerado para assinaturas (ChatGPT), em US$ por milhão de tokens" />
            <button className="secondary-button" onClick={saveSubCost}><Save size={13} /> Salvar</button>
          </div>

          <h4>Notas por modelo</h4>
          <p className="muted">Corrija a nota quando a ligação automática errar ou não achar o modelo (0 a 100; vazio = automático).</p>
          <input className="text-input" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar modelos" />
          <div className="intel-table">
            <div className="intel-row head"><span>Modelo · na Artificial Analysis</span><span>Nota</span><span>Custo</span><span title="Custo-benefício: inteligência ÷ custo efetivo (grátis = 0,0001)">Custo-benefício</span><span title="Quanto ainda resta da cota do modelo. Passe o mouse para ver os detalhes.">Restante <button className="icon-button quota-refresh" onClick={() => { setQuota(null); loadQuota(); }} title="Atualizar" aria-label="Atualizar restante"><RefreshCw size={11} /></button></span><span>Corrigir</span></div>
            {table.slice(0, 300).map(m => (
              <div className="intel-row" key={m.key}>
                <span><strong>{m.name}</strong><small>{m.providerName} · {m.intel?.aaName ? `AA: ${m.intel.aaName}` : m.intel?.source === 'manual' ? 'nota manual' : 'não encontrado (estimado)'}</small></span>
                <span><IntelBadge intel={m.intel} /></span>
                <span title={costTitle(m.intel)}>{costLabel(m.intel)}</span>
                <span className="value-cell" title={valueExplain(m.intel, preview?._opts)}>{(() => { const v = m.intel ? valueScore(m.intel, preview?._opts) : null; return v === null ? '—' : Math.round(v).toLocaleString('pt-BR'); })()}</span>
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

// Três seletores em sequência (1ª, 2ª e 3ª reserva); a próxima só aparece depois de preencher a anterior.
function BackupSlots({ title, list, models, onChange }) {
  const slots = Math.min(3, list.length + 1);
  return (
    <div className="backup-slots" role="group" aria-label={title}>
      {Array.from({ length: slots }, (_, i) => (
        <label key={i} className="backup-slot">
          <span>{i + 1}ª reserva</span>
          <select value={list[i] || ''} onChange={e => onChange(i, e.target.value)}>
            <option value="">{list[i] ? 'Remover' : 'Escolher um modelo…'}</option>
            {models.filter(m => m.key === list[i] || !list.includes(m.key)).sort((a, b) => (b.intel?.index || 0) - (a.intel?.index || 0)).map(m => <option key={m.key} value={m.key}>{m.name} · {m.providerName} · IA {m.intel?.index ?? '?'} · {costLabel(m.intel)}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}
