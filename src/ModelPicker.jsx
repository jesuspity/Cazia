import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SORTS, makeSorter, speedOf } from './ranking.js';
import { AlertCircle, ArrowUpDown, Check, ChevronDown, Cloud, Filter, HardDrive, RefreshCw, Search, Star, Sparkles } from 'lucide-react';
import { levelOf } from './ranking.js';
import { api } from './api.js';
import { effortLabel, EFFORT_HINTS } from './EffortPicker.jsx';

export { levelOf };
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
const LEVELS = [['all', 'Qualquer'], ['top', 'Máximo'], ['balanced', 'Equilibrado'], ['fast', 'Rápido']];
const WHERE = [['all', 'Todos'], ['local', 'Local'], ['remote', 'Remoto']];

const load = () => { try { return JSON.parse(localStorage.getItem('casa-gpt-model-filters') || '{}'); } catch { return {}; } };

const CHIPS = [['all', 'Todos'], ['fav', 'Favoritos'], ['free', 'Grátis'], ['smart', 'Mais inteligentes'], ['fast', 'Rápidos']];
const HEALTH = { ok: 'Respondeu ao teste ou à última conversa', limited: 'Instável ou no limite de uso', broken: 'Falhou no último teste' };

export default function ModelPicker({ status, selected, onSelect, favorites, onToggleFavorite, onRefresh, onOpenSettings, variant = 'top', canTest = false, effort = null }) {
  // Automático aparece no topo; os modelos reais vêm depois.
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(() => ({ where: 'all', tier: 'all', provider: 'all', hideBroken: true, sort: 'name', ...load() }));
  const [testing, setTesting] = useState(null);
  const [panel, setPanel] = useState(''); // '', 'sort' ou 'filter'
  const [chip, setChip] = useState('all'); // atalhos: todos, favoritos, grátis, mais inteligentes, rápidos
  const [advanced, setAdvanced] = useState(false);
  const sortId = chip === 'smart' ? 'smart' : chip === 'fast' ? 'fast' : filters.sort;
  const setFilter = patch => setFilters(f => { const next = { ...f, ...patch }; try { localStorage.setItem('casa-gpt-model-filters', JSON.stringify(next)); } catch { /* sem armazenamento */ } return next; });
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const allModels = status.models || [];
  const autos = allModels.filter(m => m.auto);
  const models = allModels.filter(m => !m.auto);
  const current = allModels.find(m => m.key === selected);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    // No toque, abrir já com o teclado esconderia a lista.
    if (!window.matchMedia?.('(pointer: coarse)').matches) inputRef.current?.focus();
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
      && (chip !== 'fav' || favorites.includes(m.key))
      && (chip !== 'free' || m.local || m.intel?.billing === 'free')
      && !(filters.hideBroken && m.health?.status === 'broken' && m.key !== selected);
    const favs = models.filter(m => favorites.includes(m.key) && match(m));
    const byProvider = new Map();
    for (const m of models) {
      if (!match(m)) continue;
      if (!byProvider.has(m.providerID)) byProvider.set(m.providerID, { name: m.providerName, items: [] });
      byProvider.get(m.providerID).items.push(m);
    }
    const sort = makeSorter(sortId, { quota: status.quotaHint || {}, opts: status.rankingOpts || {} });
    const result = [];
    if (sortId !== 'name' || chip === 'fav') {
      // Ordenado por nota, custo, velocidade ou cota: uma lista só, misturando os provedores.
      const all = [...byProvider.values()].flatMap(g => g.items).sort(sort);
      if (all.length) result.push({ id: '__all', name: chip === 'fav' ? 'Favoritos' : `Todos · ${(SORTS.find(x => x[0] === sortId) || SORTS[0])[1].toLowerCase()}`, items: all });
      return result;
    }
    // Cada modelo aparece uma vez só: o favorito fica no topo e sai do grupo do provedor.
    if (favs.length) result.push({ id: '__fav', name: '★ Favoritos', items: [...favs].sort(sort) });
    for (const [id, group] of byProvider) {
      const items = group.items.filter(m => !favorites.includes(m.key));
      if (items.length) result.push({ id, name: group.name, items });
    }
    return result;
  }, [models, favorites, query, filters, chip, sortId, selected, status.quotaHint, status.rankingOpts]);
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
  const activeFilters = (filters.where !== 'all') + (filters.tier !== 'all') + (filters.provider !== 'all');
  const filtered = activeFilters > 0;
  const sortLabel = (SORTS.find(x => x[0] === sortId) || SORTS[SORTS.length - 1])[1];
  const shown = groups.reduce((n, g) => n + g.items.length, 0);

  const failing = (status.providers || []).filter(p => !p.ok);
  // Esforço de raciocínio dentro do mesmo menu (só quando o modelo aceita o ajuste).
  const effortInfo = effort?.model?.effort;
  const effortLevels = effortInfo?.levels?.length ? effortInfo.levels : null;
  const effortNow = effortLevels && effortLevels.includes(effort.value) ? effort.value : '';

  return (
    <div className={`model-select-wrap ${variant === 'composer' ? 'composer-picker' : ''}`} ref={wrapRef}>
      {variant === 'composer' ? (
        <button className="model-hint-button" onClick={() => setOpen(o => !o)} aria-haspopup="dialog" aria-expanded={open}
          title={current ? `${current.providerName} · ${current.id}${effortNow ? ` · esforço: ${effortLabel(effortNow)}` : ''}. Clique para trocar o modelo.` : 'Selecionar modelo'}>
          <span className={`model-status-dot ${current ? '' : 'off'}`} />
          <span className="model-hint-text">{current ? current.name.replace('Automático · ', 'Auto · ') : 'Selecionar modelo'}</span>
          {effortNow && <span className="model-hint-effort">{effortLabel(effortNow)}</span>}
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
      {open && <button className="model-scrim" aria-label="Fechar a escolha de modelo" onClick={() => setOpen(false)} />}
      {open && (
        <div className={`model-menu ${variant === 'composer' ? 'model-menu-up' : ''}`} role="dialog" aria-label="Escolher modelo">
          <div className="sheet-handle" aria-hidden="true" />
          <div className="model-search">
            <Search size={14} />
            <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} placeholder={`Buscar entre ${models.length} modelos`} />
            <button className="icon-button small" title="Atualizar lista de modelos" onClick={onRefresh}><RefreshCw size={13} className={status.loading ? 'spin' : ''} /></button>
          </div>
          <div className="model-chips" role="group" aria-label="Atalhos">
            {CHIPS.map(([id, label]) => (
              <button key={id} className={chip === id ? 'on' : ''} aria-pressed={chip === id} onClick={() => setChip(id)}>{label}</button>
            ))}
            <button className={`chip-more ${advanced || filtered ? 'on' : ''}`} onClick={() => { setAdvanced(a => !a); if (advanced) setPanel(''); }} aria-expanded={advanced} title="Ordenar e filtrar com mais detalhes">
              <Filter size={12} /> Mais{filtered ? <i className="model-tool-count">{activeFilters}</i> : null}
            </button>
          </div>
          {advanced && (
            <div className="model-toolbar">
              <button className={`model-tool ${panel === 'sort' ? 'open' : ''}`} onClick={() => setPanel(p => (p === 'sort' ? '' : 'sort'))} aria-expanded={panel === 'sort'}>
                <ArrowUpDown size={13} /> <span>Ordenar: <b>{sortLabel}</b></span> <ChevronDown size={12} />
              </button>
              <button className={`model-tool ${panel === 'filter' ? 'open' : ''} ${filtered ? 'active' : ''}`} onClick={() => setPanel(p => (p === 'filter' ? '' : 'filter'))} aria-expanded={panel === 'filter'}>
                <Filter size={13} /> <span>Filtro</span>{filtered && <i className="model-tool-count">{activeFilters}</i>} <ChevronDown size={12} />
              </button>
            </div>
          )}
          {panel === 'sort' && (
            <div className="model-panel sort-panel" role="listbox" aria-label="Ordenar modelos">
              {SORTS.map(([id, label]) => (
                <button key={id} role="option" aria-selected={filters.sort === id} className={filters.sort === id ? 'on' : ''} onClick={() => { setFilter({ sort: id }); setChip('all'); setPanel(''); }}>
                  {label}{filters.sort === id && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
          {panel === 'filter' && (
            <div className="model-panel filter-panel">
              <div className="filter-row"><span>Nível</span>
                <div className="seg" role="group" aria-label="Nível de inteligência">
                  {LEVELS.map(([id, label]) => <button key={id} className={filters.tier === id ? 'on' : ''} onClick={() => setFilter({ tier: id })}>{label}</button>)}
                </div>
              </div>
              <div className="filter-row"><span>Onde roda</span>
                <div className="seg" role="group" aria-label="Onde roda">
                  {WHERE.map(([id, label]) => (
                    <button key={id} className={filters.where === id ? 'on' : ''} onClick={() => setFilter({ where: id })} title={id === 'local' ? 'Neste computador ou na sua rede (Ollama, FreeLLM API…)' : id === 'remote' ? 'Serviços na internet (ChatGPT, Groq, Gemini…)' : ''}>
                      {id === 'local' ? <HardDrive size={11} /> : id === 'remote' ? <Cloud size={11} /> : null}{label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="filter-row"><span>Provedor</span>
                <select value={filters.provider} onChange={e => setFilter({ provider: e.target.value })} aria-label="Provedor">
                  <option value="all">Todos</option>
                  {providersList.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
              <label className="hide-broken"><input type="checkbox" checked={filters.hideBroken} onChange={e => setFilter({ hideBroken: e.target.checked })} /> Ocultar modelos com falha{brokenCount ? ` (${brokenCount})` : ''}</label>
              <div className="filter-foot">
                <span>{shown} modelo(s)</span>
                {filtered && <button onClick={() => setFilter({ where: 'all', tier: 'all', provider: 'all' })}>Limpar filtros</button>}
                <button className="primary-button small" onClick={() => setPanel('')}>Pronto</button>
              </div>
            </div>
          )}
          <div className="model-menu-scroll">
            {!query.trim() && autos.length > 0 && chip === 'all' && (
              <div className="model-group auto-group">
                <div className="auto-row">
                  <span className="auto-label"><Sparkles size={13} /> Automático</span>
                  <div className="auto-pills" role="radiogroup" aria-label="Estratégia do modo automático">
                    {autos.map(model => (
                      <button key={model.key} role="radio" aria-checked={selected === model.key} className={selected === model.key ? 'on' : ''}
                        title={`${model.hint || ''}${model.id === 'custom' ? ' (ajuste em Configurações → Modelos)' : ''}`}
                        onClick={() => { onSelect(model.key); setOpen(false); }}>{model.name.replace('Automático · ', '')}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {groups.map(group => (
              <div key={group.id} className="model-group">
                <div className="model-menu-title">{group.name} <span>{group.items.length}</span></div>
                {group.items.map(model => (
                  <div key={`${group.id}-${model.key}`} className={`model-option ${selected === model.key ? 'selected' : ''}`}>
                    <button className="model-option-main" onClick={() => { onSelect(model.key); setOpen(false); setQuery(''); }}>
                      <span>
                        <span className="model-title"><strong>{model.name}</strong> <IntelBadge intel={model.intel} />{model.local ? <em className="tier-badge local">local</em> : null}{model.health?.status ? <i className={`health-dot ${model.health.status}`} title={`${HEALTH[model.health.status] || ''}${model.health.reason && model.health.status !== 'ok' ? `: ${model.health.reason}` : ''}`} /> : null}</span>
                        <small title={model.id}>{['__fav', '__all'].includes(group.id) ? `${model.providerName}` : model.id}{model.context ? ` · ${Math.round(model.context / 1000)}k` : ''}{model.intel ? <b className="cost-label" title={costTitle(model.intel)}> · {costLabel(model.intel)}</b> : ''}{['fast', 'slow'].includes(sortId) ? <b className="cost-label" title={model.intel?.speed ? 'Velocidade medida pela Artificial Analysis' : 'Estimada pelo nível do modelo'}> · {model.intel?.speed ? '' : '≈'}{speedOf(model)} tok/s</b> : null}{sortId === 'quota' && status.quotaHint?.[model.key] ? <b className="cost-label"> · {status.quotaHint[model.key].percent ?? '?'}% restante</b> : null}</small>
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
            {failing.length > 0 && (
              <div className="model-menu-errors">
                {failing.map(p => <div key={p.id}><AlertCircle size={12} /> <span><strong>{p.name}:</strong> {p.error}</span></div>)}
              </div>
            )}
          </div>
          {effortLevels && (
            <div className="effort-section">
              <div className="effort-head"><strong>Esforço de raciocínio</strong><small>{effortNow ? EFFORT_HINTS[effortNow] || '' : effortInfo.default ? `Padrão do modelo: ${effortLabel(effortInfo.default)}` : 'O provedor decide quanto pensar'}</small></div>
              <div className="effort-seg" role="radiogroup" aria-label="Esforço de raciocínio">
                {['', ...effortLevels].map(level => (
                  <button key={level || 'default'} role="radio" aria-checked={effortNow === level} className={effortNow === level ? 'on' : ''}
                    disabled={effort.disabled} onClick={() => effort.onChange(level)}>{level ? effortLabel(level) : 'Padrão'}</button>
                ))}
              </div>
            </div>
          )}
          <div className="model-menu-links">
            <button onClick={() => { setOpen(false); onOpenSettings('models'); }}>Automático e notas</button>
            {canTest && <button onClick={() => { setOpen(false); onOpenSettings('providers'); }}>Provedores e chaves</button>}
            {canTest && (
              <button disabled={testing?.running} onClick={startTest} title="Manda uma mensagem curta a cada modelo (exceto ChatGPT) e esconde os que falham. Leva alguns minutos e pode gastar um pouco de cota dos provedores.">
                {testing?.running ? `Testando… ${testing.done}/${testing.total}` : testing?.finishedAt ? `Testados: ${testing.ok} ok · ${testing.broken} com falha. Testar de novo` : 'Testar todos'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
