// Configurações → Uso → Painel do administrador: consumo de cada usuário por hora ou por dia, num período
// escolhido. Inspirado nos painéis de uso da OpenAI, da Anthropic e do OpenRouter: cartões com variação contra o
// período anterior, barras empilhadas por usuário (passe o mouse para ver quem usou), ranking com mini-gráficos,
// mapa de atividade por dia da semana e hora, divisão por modelo e exportação em CSV.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, LoaderCircle, RefreshCw } from 'lucide-react';
import { api } from './api.js';

const PALETTE = ['#4f8df5', '#f4a340', '#3fb68b', '#d9648f', '#9b7be8', '#e0c341', '#45b7c9', '#e5735c', '#8aa0b8', '#7fbf4d'];
const compactFmt = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const intFmt = new Intl.NumberFormat('pt-BR');
const METRICS = {
  tokens: { label: 'Tokens', short: 'tokens', value: o => o.tokens, show: v => compactFmt.format(v), full: v => `${intFmt.format(Math.round(v))} tokens` },
  messages: { label: 'Respostas', short: 'respostas', value: o => o.messages, show: v => intFmt.format(v), full: v => `${intFmt.format(v)} respostas` },
  cost: { label: 'Custo estimado', short: 'US$', value: o => o.cost, show: v => `US$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: v < 1 ? 3 : 2 })}`, full: v => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}` }
};
const pad = n => String(n).padStart(2, '0');
const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shiftDay = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return dayStr(d); };
const shortDay = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function ago(ms, now = Date.now()) {
  if (!ms) return 'nunca';
  const min = Math.round((now - ms) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const d = new Date(ms);
  const sameDay = dayStr(d) === dayStr(new Date(now));
  if (sameDay) return `hoje ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${shortDay(dayStr(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function Delta({ now, before }) {
  if (before == null) return null;
  if (!before) return now ? <small className="ua-delta">novo no período</small> : null;
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.5) return <small className="ua-delta">= período anterior</small>;
  return <small className="ua-delta" title="Comparação com o período anterior, de mesma duração">{pct > 0 ? '▲' : '▼'} {Math.abs(Math.round(pct))}% vs. anterior</small>;
}

/** Barras empilhadas por usuário, uma por hora (ou por dia), com dica ao passar o mouse. */
function StackedChart({ data, metric, colors, hidden, userNames }) {
  const box = useRef(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState(null);
  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setWidth(Math.max(320, el.clientWidth)));
    ro.observe(el); setWidth(Math.max(320, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const m = METRICS[metric];
  const order = Object.keys(colors).filter(u => !hidden.has(u));
  const rows = data.buckets.map(b => {
    const parts = order.map(u => ({ u, v: b.users[u] ? m.value(b.users[u]) : 0 })).filter(p => p.v > 0);
    return { b, parts, total: parts.reduce((a, p) => a + p.v, 0) };
  });
  const H = 250; const L = 48; const R = 8; const T = 10; const B = 30;
  const max = niceMax(Math.max(...rows.map(r => r.total), 0));
  const n = rows.length;
  const band = (width - L - R) / n;
  const bw = Math.max(2, Math.min(44, band * 0.74));
  const y = v => T + (H - T - B) * (1 - v / max);
  const every = Math.max(1, Math.ceil(46 / band));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => max * f);
  const hourly = data.range.bucket === 'hour';
  const multiDay = data.range.days > 1;
  const peak = rows.reduce((best, r) => (r.total > (best?.total || 0) ? r : best), null);
  const hov = hover != null ? rows[hover] : null;
  const label = b => (hourly ? `${pad(b.hour)}h` : shortDay(b.day));
  return (
    <div className="ua-chart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={H} role="img" aria-label={`${m.label} por ${hourly ? 'hora' : 'dia'}`}
        onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientX - r.left - L) / band); setHover(i >= 0 && i < n ? i : null); }}>
        {ticks.map(t => (
          <g key={t}><line x1={L} x2={width - R} y1={y(t)} y2={y(t)} className="ua-grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="ua-axis">{m.show(t)}</text></g>
        ))}
        {hov && <rect x={L + hover * band} y={T} width={band} height={H - T - B} className="ua-hover" />}
        {rows.map((r, i) => {
          const x = L + i * band + (band - bw) / 2;
          let acc = 0;
          return <g key={r.b.key}>{r.parts.map(p => { const y0 = y(acc); acc += p.v; const y1 = y(acc); return <rect key={p.u} x={x} y={y1} width={bw} height={Math.max(0, y0 - y1 - (r.parts.length > 1 ? 0.6 : 0))} fill={colors[p.u]} rx={r.parts.length === 1 ? 2 : 0} />; })}</g>;
        })}
        {rows.map((r, i) => {
          const midnight = hourly && multiDay && r.b.hour === 0;
          if (i % every && !midnight) return null;
          const x = L + i * band + band / 2;
          return <text key={r.b.key} x={x} y={H - 10} textAnchor="middle" className={`ua-axis${midnight ? ' ua-axis-day' : ''}`}>{midnight ? shortDay(r.b.day) : label(r.b)}</text>;
        })}
        {peak && peak.total > 0 && n > 3 && (() => { const x = L + rows.indexOf(peak) * band + band / 2; return <text x={x} y={y(peak.total) - 5} textAnchor="middle" className="ua-peak">pico</text>; })()}
      </svg>
      {hov && (
        <div className="ua-tip" style={{ left: Math.min(width - 190, Math.max(4, L + hover * band + band / 2 - 90)) }}>
          <b>{hourly ? `${shortDay(hov.b.day)} · ${pad(hov.b.hour)}h às ${pad((hov.b.hour + 1) % 24)}h` : `${shortDay(hov.b.day)} (${WEEK[parseDay(hov.b.day).getDay()]})`}</b>
          {hov.total ? <>
            {hov.parts.slice().sort((a, b) => b.v - a.v).slice(0, 8).map(p => <div key={p.u}><i style={{ background: colors[p.u] }} />{userNames[p.u] || p.u}<span>{m.full(p.v)}</span></div>)}
            {hov.parts.length > 1 && <div className="ua-tip-total">Total<span>{m.full(hov.total)}</span></div>}
          </> : <small>Sem uso</small>}
        </div>
      )}
    </div>
  );
}

function Spark({ values, color }) {
  const W = 92; const H = 26; const max = Math.max(...values, 1);
  if (!values.some(v => v > 0)) return <span className="muted">Sem uso</span>;
  const step = values.length > 1 ? W / (values.length - 1) : W;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(H - 2 - (v / max) * (H - 4)).toFixed(1)}`);
  return <svg width={W} height={H} aria-hidden="true"><polygon points={`0,${H} ${pts.join(' ')} ${W},${H}`} fill={color} opacity=".18" /><polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

function Heatmap({ heat }) {
  const max = Math.max(1, ...heat.flat());
  return (
    <div className="ua-heat" role="img" aria-label="Respostas por dia da semana e hora">
      <div className="ua-heat-row ua-heat-head"><span />{Array.from({ length: 24 }, (_, h) => <span key={h}>{h % 3 === 0 ? pad(h) : ''}</span>)}</div>
      {heat.map((row, d) => (
        <div className="ua-heat-row" key={d}><span>{WEEK[d]}</span>{row.map((v, h) => <i key={h} title={`${WEEK[d]}, ${pad(h)}h: ${v} respostas`} style={{ opacity: v ? 0.2 + 0.8 * (v / max) : 0.06 }} />)}</div>
      ))}
    </div>
  );
}

function csv(data, userNames) {
  const lines = [['Período', 'Usuário', 'Nome', 'Respostas', 'Tokens', 'Custo estimado (US$)']];
  for (const b of data.buckets) {
    const when = data.range.bucket === 'hour' ? `${b.day} ${pad(b.hour)}:00` : b.day;
    for (const [u, v] of Object.entries(b.users)) lines.push([when, u, userNames[u] || u, v.messages, v.tokens, v.cost.toFixed(6)]);
  }
  return `﻿${lines.map(l => l.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')}\n`;
}

export default function UsageAdmin({ notify }) {
  const today = dayStr(new Date());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [bucket, setBucket] = useState('auto');
  const [metric, setMetric] = useState('tokens');
  const [focus, setFocus] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const q = new URLSearchParams({ from, to, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '' });
      if (bucket !== 'auto') q.set('bucket', bucket);
      if (focus) q.set('user', focus);
      setData(await api(`/usage/admin?${q}`));
    } catch (error) { notify(error.message); } finally { setLoading(false); }
  }, [from, to, bucket, focus, notify]);
  useEffect(() => { load(); }, [load]);
  const live = to >= today;
  useEffect(() => { if (!live) return undefined; const id = setInterval(() => load(true), 60000); return () => clearInterval(id); }, [live, load]);

  const days = data?.range.days || 1;
  const preset = key => {
    const t = dayStr(new Date());
    if (key === 'today') { setFrom(t); setTo(t); } else if (key === 'yesterday') { const y = shiftDay(t, -1); setFrom(y); setTo(y); } else { const n = Number(key); setFrom(shiftDay(t, -(n - 1))); setTo(t); }
    setBucket('auto');
  };
  const active = to === today && from === today ? 'today' : from === to && to === shiftDay(today, -1) ? 'yesterday' : to === today ? String(days) : '';
  const step = dir => { const span = days; setFrom(shiftDay(from, dir * span)); setTo(shiftDay(to, dir * span)); };

  const userNames = useMemo(() => Object.fromEntries((data?.users || []).map(u => [u.username, u.name])), [data]);
  const colors = useMemo(() => {
    const all = [...(data?.users || [])].map(u => u.username).sort();
    return Object.fromEntries(all.map((u, i) => [u, PALETTE[i % PALETTE.length]]));
  }, [data]);

  if (!data) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  const m = METRICS[metric];
  const t = data.totals; const prev = data.previous;
  const hourly = data.range.bucket === 'hour';
  const modelMax = Math.max(1, ...data.models.map(x => x.tokens));
  const canHour = days <= data.range.hourlyMax;
  const peakLabel = data.peak ? (hourly ? `${days > 1 ? `${shortDay(data.peak.key.slice(0, 10))} ` : ''}${data.peak.key.slice(11)}h` : shortDay(data.peak.key)) : '—';
  const rowsUsers = data.users.filter(u => !focus || u.username === focus);

  return (
    <div className="ua">
      <div className="ua-toolbar">
        <div className="ua-chips" role="group" aria-label="Período">
          {[['today', 'Hoje'], ['yesterday', 'Ontem'], ['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias']].map(([k, l]) => <button key={k} className={active === k ? 'on' : ''} onClick={() => preset(k)}>{l}</button>)}
        </div>
        <div className="ua-range">
          <button onClick={() => step(-1)} aria-label="Período anterior" title="Período anterior"><ChevronLeft size={15} /></button>
          <input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} aria-label="De" />
          <span>até</span>
          <input type="date" value={to} min={from} max={today} onChange={e => e.target.value && setTo(e.target.value)} aria-label="Até" />
          <button onClick={() => step(1)} disabled={to >= today} aria-label="Próximo período" title="Próximo período"><ChevronRight size={15} /></button>
        </div>
        <div className="ua-chips" role="group" aria-label="Agrupar por">
          <button className={data.range.bucket === 'hour' ? 'on' : ''} disabled={!canHour} onClick={() => setBucket('hour')} title={canHour ? '' : `Por hora só até ${data.range.hourlyMax} dias`}>Hora</button>
          <button className={data.range.bucket === 'day' ? 'on' : ''} onClick={() => setBucket('day')}>Dia</button>
        </div>
        <select value={focus} onChange={e => setFocus(e.target.value)} aria-label="Usuário">
          <option value="">Todos os usuários</option>
          {data.users.map(u => <option key={u.username} value={u.username}>{u.name}</option>)}
        </select>
        <button className="icon-btn" onClick={() => load()} title="Atualizar" aria-label="Atualizar" disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /></button>
        <button className="icon-btn" title="Baixar em CSV (planilha)" aria-label="Baixar CSV" onClick={() => { const blob = new Blob([csv(data, userNames)], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `uso-cazia-${data.range.from}_${data.range.to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }}><Download size={15} /></button>
      </div>

      <div className="ua-cards">
        <div><small>Tokens</small><b>{compactFmt.format(t.tokens)}</b><Delta now={t.tokens} before={prev.tokens} /><em>{intFmt.format(t.input)} env. · {intFmt.format(t.output)} rec.</em></div>
        <div><small>Respostas</small><b>{intFmt.format(t.messages)}</b><Delta now={t.messages} before={prev.messages} /><em>{t.messages && days ? `${(t.messages / days).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por dia` : ' '}</em></div>
        <div><small>Custo estimado</small><b>{data.models.some(x => x.priced) ? METRICS.cost.show(t.cost) : '—'}</b>{data.models.some(x => x.priced) ? <Delta now={t.cost} before={prev.cost} /> : null}<em>{data.models.some(x => x.priced) ? 'só modelos com preço' : 'informe os preços na aba Modelos'}</em></div>
        <div><small>Usuários ativos</small><b>{t.users} <span>de {data.users.length}</span></b><em>{data.users.length - t.users > 0 ? `${data.users.length - t.users} sem uso` : 'todos usaram'}</em></div>
        <div><small>Pico</small><b>{peakLabel}</b><em>{data.peak ? `${compactFmt.format(data.peak.tokens)} tokens · ${data.peak.messages} resp.` : 'sem uso'}</em></div>
      </div>

      <section className="ua-panel">
        <header>
          <strong>{m.label} por {hourly ? 'hora' : 'dia'}<small className="muted" title="Horas e dias no fuso do seu navegador"> · fuso {data.range.tz}</small></strong>
          <div className="ua-chips" role="group" aria-label="Métrica">
            {Object.entries(METRICS).map(([k, v]) => <button key={k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{v.label}</button>)}
          </div>
        </header>
        {t.messages ? <StackedChart data={data} metric={metric} colors={colors} hidden={hidden} userNames={userNames} /> : <div className="lib-empty">Nenhuma resposta neste período.</div>}
        <div className="ua-legend">
          {data.users.filter(u => u.messages > 0).map(u => (
            <button key={u.username} className={hidden.has(u.username) ? 'off' : ''} onClick={() => setHidden(prev => { const n = new Set(prev); if (n.has(u.username)) n.delete(u.username); else n.add(u.username); return n; })} title="Mostrar ou esconder no gráfico">
              <i style={{ background: colors[u.username] }} />{u.name}
            </button>
          ))}
        </div>
        {t.estimated > 0 && <small className="muted">{intFmt.format(t.estimated)} respostas sem contagem do provedor foram estimadas (≈ 4 caracteres por token).</small>}
      </section>

      <section className="ua-panel">
        <header><strong>Consumo por usuário</strong><small className="muted">Clique numa linha para ver só aquela pessoa.</small></header>
        <div className="ua-table-wrap">
          <table className="usage-table ua-table">
            <thead><tr><th>Usuário</th><th>Tendência</th><th>Tokens</th><th>Parte do total</th><th>Respostas</th><th>Custo</th><th>Modelo mais usado</th><th>Última atividade</th><th>Limite hoje</th></tr></thead>
            <tbody>{rowsUsers.map(u => {
              const lim = u.limits && u.today ? (u.limits.tokensPerDay > 0 ? { used: u.today.tokens, max: u.limits.tokensPerDay, label: 'tokens' } : u.limits.messagesPerDay > 0 ? { used: u.today.messages, max: u.limits.messagesPerDay, label: 'msgs' } : null) : null;
              const pct = lim ? Math.min(100, Math.round((lim.used / lim.max) * 100)) : 0;
              return (
                <tr key={u.username} className={`ua-row${focus === u.username ? ' sel' : ''}${u.messages ? '' : ' idle'}`} onClick={() => setFocus(f => (f === u.username ? '' : u.username))}>
                  <td><span className="ua-dot" style={{ background: colors[u.username] }} />{u.name}{u.admin ? <small> admin</small> : null}{u.removed ? <small> removido</small> : null}</td>
                  <td><Spark values={u.spark} color={colors[u.username]} /></td>
                  <td>{u.messages ? <>{intFmt.format(u.tokens)}<small className="muted"> ({compactFmt.format(u.input)}↑ {compactFmt.format(u.output)}↓)</small></> : '—'}</td>
                  <td><div className="ua-share"><i style={{ width: `${Math.round(u.share * 100)}%`, background: colors[u.username] }} /></div><small>{u.messages ? `${(u.share * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : ''}</small></td>
                  <td>{u.messages ? intFmt.format(u.messages) : '—'}</td>
                  <td>{u.messages && data.models.some(x => x.priced) ? METRICS.cost.show(u.cost) : '—'}</td>
                  <td className="ua-model">{u.topModel || '—'}</td>
                  <td>{ago(u.lastAt, data.generatedAt)}</td>
                  <td>{lim ? <div className="limit-bar ua-limit" title={`${intFmt.format(lim.used)} de ${intFmt.format(lim.max)} ${lim.label}`}><i className={pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''} style={{ width: `${pct}%` }} /></div> : <small className="muted">{u.admin ? 'sem limite' : '—'}</small>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </section>

      <div className="ua-two">
        <section className="ua-panel">
          <header><strong>Quando usam</strong><small className="muted">respostas por dia da semana e hora</small></header>
          <Heatmap heat={data.heat} />
        </section>
        <section className="ua-panel">
          <header><strong>Modelos mais usados</strong></header>
          {data.models.length ? data.models.slice(0, 8).map(x => (
            <div className="ua-bar" key={x.key} title={`${x.provider} · ${x.model}`}>
              <span>{x.model}<small> {x.provider}</small></span>
              <div><i style={{ width: `${(x.tokens / modelMax) * 100}%` }} /></div>
              <b>{compactFmt.format(x.tokens)}</b>
              <small>{x.users} {x.users === 1 ? 'usuário' : 'usuários'}{x.subscription ? ' · assinatura' : ''}</small>
            </div>
          )) : <div className="lib-empty">Sem uso neste período.</div>}
        </section>
      </div>
    </div>
  );
}
