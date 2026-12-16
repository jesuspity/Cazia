import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Cloud, HardDrive, RefreshCw, Search, Star, Sparkles, SlidersHorizontal } from 'lucide-react';
import { TIERS, tierOf } from './modelTiers.js';
import { api } from './api.js';

/** Nível pela nota (quando há índice) ou pelo nome do modelo. */
export const levelOf = m => (m.intel ? (m.intel.index >= 55 ? 'top' : m.intel.index >= 38 ? 'balanced' : 'fast') : tierOf(m));
// Custo mostrado = preço da Artificial Analysis (US$ por milhão de tokens, mistura 3:1 entrada:saída).
export function costLabel(intel) {
  if (!intel) return '';
  if (intel.billing === 'free') return 'R$ 0'; // modelo grátis (cota gratuita do provedor ou local)
  const p = intel.price;
  if (p === null || p === undefined) return 'US$ ?';
  if (p === 0) return 'US$ 0/M';
  return `US$ ${p < 0.1 ? p.toFixed(3) : p.toFixed(2)}/M`;
}
export const costTitle = intel => (intel?.billing === 'free' ? `Modelo grátis neste provedor${intel.price ? ` (preço de tabela na Artificial Analysis: US$ ${intel.price.toFixed(2)}/M)` : ''}.` : intel?.price === null || intel?.price === undefined
  ? 'Sem preço na Artificial Analysis para este modelo (o administrador pode informar em Configurações → Modelos).'
  : 'Preço por milhão de tokens segundo a Artificial Analysis (3 de entrada : 1 de saída).');
const SOURCE = { aa: 'Índice de inteligência da Artificial Analysis', manual: 'Nota definida pelo administrador', estimate: 'Estimativa pelo nome do modelo (sem dado da Artificial Analysis)' };
/** Barra com o quanto ainda resta do modelo (cota grátis, limite do provedor ou assinatura). */
export function QuotaCell({ quota }) {
  if (!quota) return <span className="quota-cell muted">…</span>;
  const p = quota.percent;
  const tone = p === null || p === undefined ? 'none' : p <= 10 ? 'low' : p <= 40 ? 'mid' : 'ok';
  return (
    <span className={`quota-cell ${tone}`} title={quota.detail}>
      {p !== null && p !== undefined && <i className="quota-bar"><b style={{ width: `${p}%` }} /></i>}
      <small>{quota.label}</small>
    </span>
  );
}
export function IntelBadge({ intel }) {
  if (!intel) return null;
  return <em className={`intel-badge ${intel.source}`} title={`${SOURCE[intel.source]}${intel.aaName ? ` · ${intel.aaName}` : ''}`}>{intel.source === 'estimate' ? '≈' : ''}IA {intel.index}</em>;
}
const SORTS = [['name', 'Nome'], ['smart', 'Inteligência'], ['value', 'Custo-benefício'], ['cheap', 'Menor custo']];
const effCost = m => (m.intel?.billing === 'free' ? 0 : m.intel?.price ?? 3); // preço da Artificial Analysis (o que aparece na lista)
const sorters = {
  name: (a, b) => a.name.localeCompare(b.name),
  smart: (a, b) => (b.intel?.index || 0) - (a.intel?.index || 0),
  value: (a, b) => (b.intel?.index || 0) / (effCost(b) + 0.15) - (a.intel?.index || 0) / (effCost(a) + 0.15),
  cheap: (a, b) => effCost(a) - effCost(b) || (b.intel?.index || 0) - (a.intel?.index || 0)
};

const load = () => { try { return JSON.parse(localStorage.getItem('casa-gpt-model-filters') || '{}'); } catch { return {}; } };

export default function ModelPicker({ status, selected, onSelect, favorites, onToggleFavorite, onRefresh, onOpenSettings, variant = 'top', canTest = false }) {
  // Automático aparece no topo; os modelos reais vêm depois.
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(() => ({ where: 'all', tier: 'all', provider: 'all', hideBroken: true, sort: 'name', ...load() }));
  const [testing, setTesting] = useState(null);
  const setFilter = patch => setFilters(f => { const next = { ...f, ...patch }; try { localStorage.setItem('casa-gpt-model-filters', JSON.stringify(next)); } catch { /* sem armazenamento */ } return next; });
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const allModels = status.models || [];
  const autos = allModels.filter(m => m.auto);
  const models = allModels.filter(m => !m.auto);
  const current = allModels.find(m => m.key === selected);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const close = event => { if (!wrapRef.current?.contains(event.target)) setOpen(false); };
    const esc = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    const match = m => (!term || m.name.toLowerCase().includes(term) || m.id.toLowerCase().includes(term) || m.providerName.toLowerCase().includes(term))
      && (filters.where === 'all' || (filters.where === 'local') === Boolean(m.local))
      && (filters.tier === 'all' || levelOf(m) === filters.tier)
      && (filters.provider === 'all' || m.providerID === filters.provider)
      && !(filters.hideBroken && m.health?.status === 'broken' && m.key !== selected);
    const favs = models.filter(m => favorites.includes(m.key) && match(m));
    const byProvider = new Map();
    for (const m of models) {
      if (!match(m)) continue;
      if (!byProvider.has(m.providerID)) byProvider.set(m.providerID, { name: m.providerName, items: [] });
      byProvider.get(m.providerID).items.push(m);
    }
    const sort = sorters[filters.sort] || sorters.name;
    const result = [];
    if (favs.length) result.push({ id: '__fav', name: '★ Favoritos', items: [...favs].sort(sort) });
    if (filters.sort !== 'name') {
      // Ordenado por nota ou custo: uma lista só, misturando os provedores.
      const all = [...byProvider.values()].flatMap(g => g.items).sort(sort);
      if (all.length) result.push({ id: '__all', name: `Todos · por ${SORTS.find(x => x[0] === filters.sort)[1].toLowerCase()}`, items: all });
      return result;
    }
    for (const [id, group] of byProvider) result.push({ id, ...group });
    return result;
  }, [models, favorites, query, filters, selected]);
  const brokenCount = models.filter(m => m.health?.status === 'broken' && m.key !== selected).length;

  useEffect(() => {
    if (!testing?.running) return undefined;
    const timer = setInterval(async () => {
      try { const j = await api('/models/test'); setTesting(j); if (!j.running) { clearInterval(timer); onRefresh(); } } catch (e) { clearInterval(timer); setTesting(t => ({ ...t, running: false, error: e.message })); }
    }, 3000);
    return () => clearInterval(timer);
  }, [testing?.running]); // eslint-disable-line react-hooks/exhaustive-deps
  async function startTest() { try { setTesting(await api('/models/test', { method: 'POST' })); } catch (e) { setTesting({ running: false, error: e.message }); } }
  const providersList = useMemo(() => [...new Map(models.map(m => [m.providerID, m.providerName]))], [models]);
  const hasLocal = models.some(m => m.local);
  const filtered = filters.where !== 'all' || filters.tier !== 'all' || filters.provider !== 'all';
  const shown = groups.reduce((n, g) => n + (g.id === '__fav' ? 0 : g.items.length), 0);

  const failing = (status.providers || []).filter(p => !p.ok);

  return (
    <div className={`model-select-wrap ${variant === 'composer' ? 'composer-picker' : ''}`} ref={wrapRef}>
      {variant === 'composer' ? (
        <button className="model-hint-button" onClick={() => setOpen(o => !o)} title="Trocar modelo">
          <span className={`model-status-dot ${current ? '' : 'off'}`} />
          <span className="model-hint-text">{current ? `${current.providerName} · ${current.name}` : 'Selecionar modelo'}</span>
          <ChevronDown size={13} />
        </button>
      ) : (
        <button className="model-select" onClick={() => setOpen(o => !o)} title={current ? `${current.providerName} · ${current.id}` : ''}>
          <span className={`model-status-dot ${models.length ? '' : 'off'}`} />
          <span className="model-select-label">
            <strong>{current?.auto ? current.name.replace('Automático · ', 'Auto · ') : current?.name || (status.loading ? 'Carregando modelos…' : models.length ? 'Selecionar modelo' : 'Nenhum modelo')}</strong>
            {current && <small>{current.providerName}</small>}
          </span>
          <ChevronDown size={14} />
        </button>
      )}
      {open && (
        <div className={`model-menu ${variant === 'composer' ? 'model-menu-up' : ''}`}>
          <div className="model-search">
            <Search size={14} />
            <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} placeholder={`Buscar entre ${models.length} modelos`} />
            <button className="icon-button small" title="Atualizar lista de modelos" onClick={onRefresh}><RefreshCw size={13} className={status.loading ? 'spin' : ''} /></button>
          </div>
          <div className="model-filters">
            <div className="seg" role="group" aria-label="Onde roda">
              {[['all', 'Todos'], ['local', 'Local'], ['remote', 'Remoto']].map(([id, label]) => (
                <button key={id} className={filters.where === id ? 'on' : ''} onClick={() => setFilter({ where: id })} title={id === 'local' ? 'Servidores neste computador ou na sua rede (Ollama, FreeLLM API…)' : id === 'remote' ? 'Serviços na internet (ChatGPT, Groq, Gemini…)' : ''}>
                  {id === 'local' ? <HardDrive size={11} /> : id === 'remote' ? <Cloud size={11} /> : null}{label}
                </button>
              ))}
            </div>
            <label className="sort-select"><SlidersHorizontal size={12} /> Ordenar
              <select value={filters.sort} onChange={e => setFilter({ sort: e.target.value })} aria-label="Ordenar modelos">
                {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="seg" role="group" aria-label="Nível de inteligência" title="Pelo índice de inteligência (ou estimado pelo nome)">
              <button className={filters.tier === 'all' ? 'on' : ''} onClick={() => setFilter({ tier: 'all' })}>Qualquer nível</button>
              {TIERS.map(t => <button key={t.id} className={filters.tier === t.id ? 'on' : ''} onClick={() => setFilter({ tier: t.id })} title={t.hint}>{t.label}</button>)}
            </div>
            <select value={filters.provider} onChange={e => setFilter({ provider: e.target.value })} aria-label="Provedor">
              <option value="all">Todos os provedores</option>
              {providersList.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <label className="hide-broken"><input type="checkbox" checked={filters.hideBroken} onChange={e => setFilter({ hideBroken: e.target.checked })} /> Ocultar modelos com falha{brokenCount ? ` (${brokenCount})` : ''}</label>
            {filtered && <div className="filter-count">{shown} modelo(s) <button onClick={() => setFilter({ where: 'all', tier: 'all', provider: 'all' })}>limpar filtros</button></div>}
          </div>
          <div className="model-menu-scroll">
            {!query.trim() && autos.length > 0 && (
              <div className="model-group auto-group">
                <div className="model-menu-title"><Sparkles size={12} /> Automático <span>escolhe o modelo por você</span></div>
                {autos.map(model => (
                  <div key={model.key} className={`model-option auto-option ${selected === model.key ? 'selected' : ''}`}>
                    <button className="model-option-main" onClick={() => { onSelect(model.key); setOpen(false); }}>
                      <span><span className="model-title"><strong>{model.name.replace('Automático · ', '')}</strong></span><small>{model.hint}{model.id === 'custom' ? ' (ajuste em Configurações → Modelos)' : ''}</small></span>
                      {selected === model.key && <Check size={15} />}
                    </button>
                  </div>
                ))}
              </div>
            )}
            {groups.map(group => (
              <div key={group.id} className="model-group">
                <div className="model-menu-title">{group.name} <span>{group.items.length}</span></div>
                {group.items.map(model => (
                  <div key={`${group.id}-${model.key}`} className={`model-option ${selected === model.key ? 'selected' : ''}`}>
                    <button className="model-option-main" onClick={() => { onSelect(model.key); setOpen(false); setQuery(''); }}>
                      <span>
                        <span className="model-title"><strong>{model.name}</strong> <IntelBadge intel={model.intel} />{model.local ? <em className="tier-badge local">local</em> : null}{model.health?.status === 'broken' ? <em className="tier-badge broken" title={`Falhou: ${model.health.reason}`}>com falha</em> : model.health?.status === 'limited' ? <em className="tier-badge limited" title={`Instável ou no limite de uso: ${model.health.reason}`}>instável</em> : model.health?.status === 'ok' ? <em className="tier-badge okay" title="Respondeu ao teste ou à última conversa">✓</em> : null}</span>
                        <small>{['__fav', '__all'].includes(group.id) ? `${model.providerName} · ` : ''}{model.id}{model.context ? ` · ${Math.round(model.context / 1000)}k ctx` : ''}{model.intel ? <b className="cost-label" title={costTitle(model.intel)}> · {costLabel(model.intel)}</b> : ''}</small>
                      </span>
                      {selected === model.key && <Check size={15} />}
                    </button>
                    <button className={`fav-button ${favorites.includes(model.key) ? 'on' : ''}`} onClick={() => onToggleFavorite(model.key)} title="Favoritar">
                      <Star size={13} fill={favorites.includes(model.key) ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                ))}
              </div>
            ))}
            {!groups.length && <div className="model-menu-empty">{models.length ? 'Nenhum modelo com esses filtros.' : 'Nenhum modelo disponível. Ative um provedor nas configurações.'}</div>}
          </div>
          {failing.length > 0 && (
            <div className="model-menu-errors">
              {failing.map(p => <div key={p.id}><AlertCircle size={12} /> <strong>{p.name}:</strong> {p.error}</div>)}
            </div>
          )}
          {canTest && (
            <button className="model-menu-footer" disabled={testing?.running} onClick={startTest} title="Manda uma mensagem curta a cada modelo (exceto ChatGPT) e esconde os que falham. Leva alguns minutos e pode gastar um pouco de cota dos provedores.">
              {testing?.running ? `Testando… ${testing.done}/${testing.total}` : testing?.finishedAt ? `Teste concluído: ${testing.ok} ok · ${testing.broken} com falha · ${testing.limited} instáveis. Testar de novo` : 'Testar todos os modelos…'}
            </button>
          )}
          <button className="model-menu-footer" onClick={() => { setOpen(false); onOpenSettings('models'); }}>Automático e índice de inteligência…</button>
          {canTest && <button className="model-menu-footer" onClick={() => { setOpen(false); onOpenSettings('providers'); }}>Gerenciar provedores e chaves…</button>}
        </div>
      )}
    </div>
  );
}
