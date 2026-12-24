// Blocos visuais das respostas: gráficos (```grafico), diagramas (```mermaid), figuras (```svg),
// fórmulas em bloco (```math) e imagens com ampliação.
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import katex from 'katex';
import { AlertCircle, BarChart3, Check, Code2, Copy, Download, ExternalLink, Image as ImageIcon, Shapes, Sigma, Workflow, X } from 'lucide-react';
import { chartSummary, parseChartSpec, sampleFunctions, PALETTE } from './chartSpec.js';
import { buildSpecialConfig, registerSpecial } from './chartSpecial.js';
import { cachedFix, quickFixMermaid, repairBlock } from './blockRepair.js';
import { KATEX_OPTIONS } from './mathText.js';
import { fileUrl } from './api.js';
import { canvasMeasure, isMermaidMindmap, renderMindmap } from './mindmap.js';
import { ArtifactThemeContext, mermaidVars } from './artifactThemes.js';

function useTheme() {
  const read = () => document.documentElement.dataset.theme || 'dark';
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function CopyButton({ text, label = 'Copiar' }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="code-copy" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* sem permissão */ }
    }}>
      {done ? <Check size={14} /> : <Copy size={14} />}{done ? 'Copiado' : label}
    </button>
  );
}

/** Moldura comum: título, alternar entre visual e código, baixar e copiar. */
function VisualFrame({ icon, label, code, onDownload, downloadLabel = 'Baixar', status, error, note, className = '', children }) {
  const [showCode, setShowCode] = useState(false);
  const failed = status === 'error';
  return (
    <div className={`code-frame visual-frame ${className}`}>
      <div className="code-toolbar">
        <span className="code-label visual-label">{icon}{label}</span>
        <span className="code-buttons">
          {onDownload && status === 'ok' && !showCode && (
            <button type="button" className="code-copy" onClick={onDownload}><Download size={14} /> {downloadLabel}</button>
          )}
          {!failed && (
            <button type="button" className="code-copy" onClick={() => setShowCode(v => !v)} aria-pressed={showCode}>
              <Code2 size={14} /> {showCode ? 'Visual' : 'Código'}
            </button>
          )}
          <CopyButton text={code} label="Copiar código" />
        </span>
      </div>
      {failed && <div className="visual-error"><AlertCircle size={14} /> {error}</div>}
      {(showCode || failed) && <pre><code>{code}</code></pre>}
      <div className="visual-body" hidden={showCode || failed}>
        {status === 'pending' && <div className="visual-pending"><span className="thinking-pulse" /> {label === 'Gráfico' ? 'Desenhando o gráfico…' : label === 'Diagrama' ? 'Montando o diagrama…' : 'Desenhando…'}</div>}
        {status === 'repairing' && <div className="visual-pending"><span className="thinking-pulse" /> {label === 'Gráfico' ? 'O gráfico veio com um erro; corrigindo…' : 'O diagrama veio com um erro; corrigindo…'}</div>}
        {note && status === 'ok' && <div className="visual-note">{note}</div>}
        {children}
      </div>
    </div>
  );
}

// Código em uso: o original ou o conserto já guardado deste bloco.
function useFixed(kind, code) {
  const initial = () => { const c = cachedFix(kind, code); return c && c !== '!' ? c : ''; };
  const [fixed, setFixed] = useState(initial);
  useEffect(() => { setFixed(initial()); }, [kind, code]); // eslint-disable-line react-hooks/exhaustive-deps
  return [fixed, setFixed];
}
const FIXED_NOTE = 'Corrigido automaticamente pela Cazia (o código original tinha um erro).';

// ---------- Gráficos ----------

function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return { text: get('--text', '#f0f1f3'), muted: get('--muted', '#9a9faa'), border: get('--border-strong', 'rgba(255,255,255,.13)'), panel: get('--panel', '#202329') };
}

const toNumber = v => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/\s/g, '').replace(',', '.')) : NaN);
const toXY = d => (Array.isArray(d) ? { x: toNumber(d[0]), y: toNumber(d[1]) } : d && typeof d === 'object' ? { x: toNumber(d.x ?? d.X), y: toNumber(d.y ?? d.Y) } : null);
const isPair = d => Array.isArray(d) || (d && typeof d === 'object');
const withAlpha = (color, alpha) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}` : color);

// Escreve o nome dos pontos destacados (raízes, vértices, interseções…).
const pointLabels = {
  id: 'casaPointLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const placed = [];
    const overlaps = box => placed.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y);
    chart.data.datasets.forEach((ds, i) => {
      if (!ds.pointNames) return;
      const meta = chart.getDatasetMeta(i);
      if (meta.hidden) return;
      ctx.save();
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = ds.labelColor;
      ctx.textBaseline = 'middle';
      meta.data.forEach((el, j) => {
        const name = ds.pointNames[j];
        if (!name) return;
        const w = ctx.measureText(name).width;
        const h = 14;
        // Tenta acima, abaixo e dos lados, evitando sobrepor outros nomes.
        const options = [[8, -12], [8, 12], [-w - 8, -12], [-w - 8, 12], [8, -26], [8, 26], [-w - 8, -26], [-w - 8, 26]]
          .map(([dx, dy]) => ({ x: el.x + dx, y: el.y + dy - h / 2, w, h }));
        const area = chart.chartArea;
        const inside = box => box.x >= area.left && box.x + box.w <= area.right && box.y >= area.top - 4 && box.y + box.h <= area.bottom + 4;
        const box = options.find(b => inside(b) && !overlaps(b)) || options.find(b => !overlaps(b)) || options[0];
        placed.push(box);
        ctx.fillText(name, box.x, box.y + h / 2);
      });
      ctx.restore();
    });
  }
};

// Valor escrito em cima (ou ao lado) de cada barra.
const valueLabels = {
  id: 'casaValueLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const horizontal = chart.options.indexAxis === 'y';
    chart.data.datasets.forEach((ds, i) => {
      if (!ds.valueLabels) return;
      const meta = chart.getDatasetMeta(i);
      if (meta.hidden) return;
      ctx.save();
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = ds.labelColor;
      meta.data.forEach((el, j) => {
        const v = ds.data[j];
        const value = typeof v === 'number' ? v : v && typeof v === 'object' ? v.y : NaN;
        if (!Number.isFinite(value)) return;
        const label = value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        if (horizontal) {
          ctx.textAlign = value < 0 ? 'right' : 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, el.x + (value < 0 ? -6 : 6), el.y);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = value < 0 ? 'top' : 'bottom';
          ctx.fillText(label, el.x, el.y + (value < 0 ? 5 : -5));
        }
      });
      ctx.restore();
    });
  }
};

/** Mistura duas cores #rrggbb (t = 0 → a, t = 1 → b). */
function mix(a, b, t) {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const ch = (c, k) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
  return `#${[0, 1, 2].map(k => Math.round(ch(a, k) + (ch(b, k) - ch(a, k)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Cor em escala: valores pequenos claros, grandes escuros (pelo valor absoluto). */
function scaleColors(values, base) {
  const abs = values.map(v => Math.abs(toNumber(v)));
  const finite = abs.filter(Number.isFinite);
  const lo = Math.min(...finite), hi = Math.max(...finite);
  const light = mix(base, '#ffffff', 0.62), dark = mix(base, '#0b1530', 0.45);
  return abs.map(v => (Number.isFinite(v) ? (hi > lo ? mix(light, dark, (v - lo) / (hi - lo)) : base) : base));
}

// Fundo sólido (para o PNG baixado não sair transparente).
const background = {
  id: 'casaBackground',
  beforeDraw(chart, _args, options) {
    const { ctx, width, height } = chart;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = options.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
};

function buildChartConfig(spec, sampled, colors) {
  const color = (i, own) => own || PALETTE[i % PALETTE.length];
  const pieLike = ['pie', 'doughnut', 'polarArea'].includes(spec.type);
  const numericX = sampled || spec.type === 'scatter' || (spec.series.length && spec.series.every(s => s.data.every(isPair)));
  const datasets = [];

  if (sampled) {
    sampled.curves.forEach((curve, i) => datasets.push({
      type: 'line', label: curve.name, data: curve.data, parsing: false, borderColor: color(i, curve.color), backgroundColor: color(i, curve.color),
      borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 3, tension: 0, spanGaps: false
    }));
  }
  const barChart = spec.type === 'bar' || spec.type === 'hbar';
  const mainSeries = spec.series.filter(s => !s.dashed);
  const categories = Math.max(0, ...spec.series.map(s => s.data.length));
  const showValues = barChart && (spec.showValues ?? (categories <= 24 && mainSeries.length <= 2));
  const colorScale = barChart && !pieLike && (spec.colorScale ?? (mainSeries.length === 1 && !mainSeries[0].color && categories >= 3));
  spec.series.forEach((s, i) => {
    const idx = datasets.length + i;
    const c = color(idx, s.color);
    if (s.dashed && !pieLike && spec.type !== 'radar') {
      // Série de referência: linha tracejada para comparar (ex.: a curva original).
      const ref = s.color || '#e0405a';
      datasets.push({
        type: 'line', label: s.name, borderColor: ref, backgroundColor: ref, borderDash: [6, 4], borderWidth: 2, pointRadius: 0, pointHoverRadius: 3, fill: false, tension: 0.25, order: -1,
        data: numericX ? s.data.map(toXY).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : s.data.map(v => (v === null ? null : toNumber(v)))
      });
      return;
    }
    const type = s.type === 'hbar' ? 'bar' : s.type === 'area' ? 'line' : s.type;
    if (pieLike) {
      datasets.push({ label: s.name, data: s.data.map(toNumber), backgroundColor: s.data.map((_, j) => withAlpha(PALETTE[j % PALETTE.length], spec.type === 'polarArea' ? 0.7 : 0.92)), borderColor: colors.panel, borderWidth: 2 });
      return;
    }
    const data = numericX ? s.data.map(toXY).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : s.data.map(v => (v === null ? null : toNumber(v)));
    const area = spec.type === 'area' || s.type === 'area';
    const isBar = (barChart && (!type || type === 'bar')) || type === 'bar';
    datasets.push({
      ...(type && type !== 'function' ? { type } : {}),
      label: s.name, data, borderColor: isBar && colorScale ? scaleColors(data, c) : c,
      backgroundColor: isBar ? (colorScale ? scaleColors(data, c) : withAlpha(c, 0.88)) : area ? withAlpha(c, 0.22) : c,
      ...(isBar ? { borderRadius: 6, borderSkipped: 'start', maxBarThickness: 64, borderWidth: 0, valueLabels: showValues, labelColor: colors.text } : {}),
      ...(isBar && spec.histogram ? { barPercentage: 1, categoryPercentage: 1, borderRadius: 2, maxBarThickness: undefined, borderWidth: 1, borderColor: colors.panel } : {}),
      fill: area ? 'origin' : false,
      ...(isBar ? {} : { borderWidth: spec.type === 'scatter' ? 0 : 2 }),
      pointRadius: spec.type === 'scatter' ? 4 : data.length > 60 ? 0 : 3,
      tension: 0.25,
      ...(spec.type === 'scatter' ? { showLine: false } : {}),
      ...(sampled ? { type: 'scatter', pointRadius: 4 } : {})
    });
  });
  if (spec.points.length && !pieLike) {
    datasets.push({
      type: 'scatter', label: 'Pontos', data: spec.points.map(p => ({ x: p.x, y: p.y })), parsing: false,
      backgroundColor: colors.text, borderColor: colors.panel, borderWidth: 1.5, pointRadius: 5, pointHoverRadius: 6,
      pointNames: spec.points.map(p => p.name || `(${+p.x.toFixed(3)}; ${+p.y.toFixed(3)})`), labelColor: colors.text
    });
  }

  const baseType = sampled ? 'line' : pieLike || spec.type === 'radar' || spec.type === 'scatter' ? spec.type : spec.type === 'area' ? 'line' : spec.type === 'hbar' ? 'bar' : spec.type;
  const grid = { color: ctx => (ctx.tick?.value === 0 ? colors.muted : colors.border) };
  const axis = (title, range, category = false) => ({
    ...(numericX ? { type: 'linear' } : {}),
    ...(range ? { min: range[0], max: range[1] } : {}),
    title: { display: Boolean(title), text: title, color: colors.muted },
    ticks: { color: colors.muted, maxRotation: 45 },
    grid: category && barChart ? { display: false } : grid,
    border: { display: false },
    ...(!category && showValues ? { grace: '10%' } : {}),
    stacked: spec.stacked || undefined,
    beginAtZero: !sampled && !numericX
  });
  const scales = pieLike ? {} : spec.type === 'radar'
    ? { r: { grid: { color: colors.border }, angleLines: { color: colors.border }, pointLabels: { color: colors.text }, ticks: { color: colors.muted, backdropColor: 'transparent' } } }
    : spec.type === 'hbar'
      ? { x: axis(spec.yLabel, spec.yRange), y: { ...axis(spec.xLabel, null, true), type: 'category' } }
      : { x: axis(spec.xLabel, sampled ? sampled.xRange : spec.xRange, !numericX), y: { ...axis(spec.yLabel, sampled ? sampled.yRange : spec.yRange), type: 'linear' } };

  return {
    type: baseType,
    data: { labels: numericX ? undefined : (spec.labels.length ? spec.labels : (spec.series[0]?.data || []).map((_, i) => String(i + 1))), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      locale: 'pt-BR',
      animation: { duration: 250 },
      indexAxis: spec.type === 'hbar' ? 'y' : 'x',
      interaction: sampled ? { mode: 'nearest', intersect: false } : undefined,
      plugins: {
        title: { display: Boolean(spec.title), text: spec.title, color: colors.text, align: 'start', font: { size: 15, weight: '650' }, padding: { bottom: spec.subtitle ? 2 : 12 } },
        subtitle: { display: Boolean(spec.subtitle), text: spec.subtitle, color: colors.muted, align: 'start', font: { size: 12 }, padding: { bottom: 14 } },
        legend: { display: datasets.length > 1 || pieLike, labels: { color: colors.text, boxWidth: 12, usePointStyle: true } },
        tooltip: { callbacks: sampled ? { label: item => `${item.dataset.label}: (${+item.parsed.x.toFixed(4)}; ${+item.parsed.y.toFixed(4)})` } : {} },
        casaBackground: { color: colors.panel }
      },
      scales
    },
    plugins: [pointLabels, valueLabels, background]
  };
}

export function ChartBlock({ code, closed }) {
  const theme = useTheme();
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const [state, setState] = useState({ status: 'pending' });
  const [fixed, setFixed] = useFixed('grafico', code);
  const active = fixed || code;

  useEffect(() => {
    if (!closed) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const spec = parseChartSpec(active);
        const [{ default: Chart }, sampled] = await Promise.all([
          import('chart.js/auto'),
          spec.type === 'function' || spec.functions.length ? sampleFunctions(spec) : null
        ]);
        if (spec.special) await registerSpecial(Chart, spec.type);
        if (cancelled || !canvasRef.current) return;
        chartRef.current?.destroy();
        chartRef.current = new Chart(canvasRef.current, spec.special ? buildSpecialConfig(spec, themeColors(), background) : buildChartConfig(spec, sampled, themeColors()));
        setState({ status: 'ok', title: spec.title, pie: ['pie', 'doughnut', 'polarArea', 'gauge'].includes(spec.type), tall: ['sankey', 'treemap', 'heatmap'].includes(spec.type), summary: chartSummary(spec) });
      } catch (error) {
        if (cancelled) return;
        const message = `Não foi possível desenhar o gráfico: ${error.message}`;
        if (fixed) { setState({ status: 'error', error: message }); return; }
        setState({ status: 'repairing' });
        const repaired = await repairBlock('grafico', code, error.message, { validate: c => parseChartSpec(c) });
        if (cancelled) return;
        if (repaired) setFixed(repaired); else setState({ status: 'error', error: message });
      }
    })();
    return () => { cancelled = true; };
  }, [active, closed, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => chartRef.current?.destroy(), []);

  const download = () => {
    const url = chartRef.current?.toBase64Image('image/png', 1);
    if (!url) return;
    fetch(url).then(r => r.blob()).then(blob => saveBlob(blob, `${(state.title || 'grafico').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50) || 'grafico'}.png`));
  };

  return (
    <VisualFrame icon={<BarChart3 size={13} />} label="Gráfico" code={active} status={closed ? state.status : 'pending'} error={state.error} note={fixed ? FIXED_NOTE : ''} onDownload={download} downloadLabel="Baixar PNG">
      {state.status === 'ok' && state.summary?.length > 0 && (
        <div className="chart-stats">
          {state.summary.map((item, i) => <div key={i}><span>{item.label}</span><strong>{item.value}</strong>{item.hint && <small>{item.hint}</small>}</div>)}
        </div>
      )}
      <div className={`chart-wrap ${state.pie ? 'pie' : ''} ${state.tall ? 'tall' : ''}`} hidden={state.status !== 'ok'}><canvas ref={canvasRef} role="img" aria-label={state.title || 'Gráfico'} /></div>
    </VisualFrame>
  );
}

// ---------- Diagramas (Mermaid) ----------

let mermaidQueue = Promise.resolve();

/** SVG do Mermaid → XML válido (o HTML dos rótulos traz <br> sem fechar, o que estraga o arquivo .svg). */
export function mermaidSvgFile(svgHtml) {
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${svgHtml}</body>`, 'text/html');
  const svg = doc.querySelector('svg');
  if (!svg) return svgHtml;
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!svg.getAttribute('style')?.includes('background')) svg.setAttribute('style', `${svg.getAttribute('style') || ''};background:#ffffff`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}`;
}

/** Mapa mental (```mermaid mindmap): desenhado pela Cazia em cartões legíveis, com as referências e cores. */
function MindmapBlock({ code, closed }) {
  const pages = useMemo(() => (closed ? renderMindmap(code, { theme: 'oceano', measure: canvasMeasure }) : []), [code, closed]);
  const download = async kind => {
    const x = await import('./exporters.js');
    for (const [i, p] of pages.entries()) {
      const name = `mapa-mental${pages.length > 1 ? `-${i + 1}` : ''}`;
      if (kind === 'svg') saveBlob(new Blob([p.svg], { type: 'image/svg+xml' }), `${name}.svg`);
      else await x.svgToPng(p.svg, `${name}.png`, { width: 2800 });
    }
  };
  return (
    <VisualFrame icon={<Workflow size={13} />} label="Mapa mental" code={code} status={closed ? 'ok' : 'pending'} className="mindmap-block"
      onDownload={() => download('png')} downloadLabel="Baixar PNG">
      {pages.map((p, i) => <div key={i} className="mindmap-page" dangerouslySetInnerHTML={{ __html: p.svg }} />)}
      {closed && <div className="mindmap-more"><button type="button" className="link-button" onClick={() => download('svg')}>Baixar SVG</button></div>}
    </VisualFrame>
  );
}

export function MermaidBlock({ code, closed }) {
  if (isMermaidMindmap(code)) return <MindmapBlock code={code} closed={closed} />;
  return <MermaidDiagram code={code} closed={closed} />;
}

async function mermaidValid(code) {
  const mermaid = (await import('mermaid')).default;
  return mermaid.parse(code, { suppressErrors: true });
}

function MermaidDiagram({ code, closed }) {
  const [state, setState] = useState({ status: 'pending' });
  const artifactTheme = useContext(ArtifactThemeContext);
  const [fixed, setFixed] = useFixed('mermaid', code);
  const active = fixed || code;

  useEffect(() => {
    if (!closed) return undefined;
    let cancelled = false;
    // O Mermaid não aceita dois desenhos ao mesmo tempo: enfileira.
    mermaidQueue = mermaidQueue.then(async () => {
      const id = `mmd-${Math.random().toString(36).slice(2)}`;
      try {
        const mermaid = (await import('mermaid')).default;
        // Diagramas sempre claros (como uma figura): leitura melhor e o mesmo visual no arquivo baixado.
        mermaid.initialize({
          startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: "Inter, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
          themeVariables: mermaidVars(artifactTheme),
          flowchart: { wrappingWidth: 300, nodeSpacing: 40, rankSpacing: 46, padding: 12, curve: 'basis' },
          sequence: { wrap: true, width: 180 },
          gantt: { useWidth: 1100 }
        });
        const valid = await mermaid.parse(active, { suppressErrors: true });
        if (!valid) throw new Error('o diagrama tem um erro de sintaxe.');
        const { svg } = await mermaid.render(id, active);
        if (!cancelled) setState({ status: 'ok', svg });
      } catch (error) {
        if (cancelled) return;
        const message = `Não foi possível montar o diagrama: ${error.message}`;
        if (fixed) { setState({ status: 'error', error: message }); return; }
        // O conserto roda fora da fila (pode levar alguns segundos) para não travar os outros diagramas.
        setState({ status: 'repairing' });
        let detail = error.message;
        try { (await import('mermaid')).default.parse(code); } catch (e) { detail = e?.message || detail; }
        repairBlock('mermaid', code, detail, { localFix: quickFixMermaid, validate: mermaidValid }).then(repaired => {
          if (cancelled) return;
          if (repaired) setFixed(repaired); else setState({ status: 'error', error: message });
        });
      } finally {
        document.getElementById(`d${id}`)?.remove();
        document.getElementById(id)?.remove();
      }
    });
    return () => { cancelled = true; };
  }, [active, closed, artifactTheme]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <VisualFrame icon={<Workflow size={13} />} label="Diagrama" code={active} status={closed ? state.status : 'pending'} error={state.error} note={fixed ? FIXED_NOTE : ''}
      onDownload={() => saveBlob(new Blob([mermaidSvgFile(state.svg)], { type: 'image/svg+xml' }), 'diagrama.svg')} downloadLabel="Baixar SVG">
      {state.status === 'ok' && <div className="mermaid-view" dangerouslySetInnerHTML={{ __html: state.svg }} />}
    </VisualFrame>
  );
}

// ---------- Figuras SVG ----------

/** O SVG vira imagem (<img>): scripts e endereços externos nunca rodam. */
export function SvgBlock({ code, closed }) {
  const figure = useMemo(() => {
    const match = code.match(/<svg[\s\S]*<\/svg>/i);
    if (!match) return null;
    let svg = match[0];
    if (!/^<svg[^>]*\sxmlns=/i.test(svg)) svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    const width = Number((svg.match(/^<svg[^>]*\swidth="([\d.]+)(px)?"/i) || [])[1]);
    return { svg, width: Number.isFinite(width) && width > 0 ? width : null, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` };
  }, [code]);
  const status = !closed ? 'pending' : figure ? 'ok' : 'error';
  const [zoom, setZoom] = useState(false);
  return (
    <VisualFrame icon={<Shapes size={13} />} label="Figura" code={code} status={status} error="A figura SVG está incompleta."
      onDownload={() => saveBlob(new Blob([figure.svg], { type: 'image/svg+xml' }), 'figura.svg')} downloadLabel="Baixar SVG">
      {status === 'ok' && (
        <div className="svg-figure">
          <img src={figure.url} alt="Figura" style={figure.width ? { maxWidth: `min(100%, ${Math.max(figure.width, 320)}px)` } : undefined} onClick={() => setZoom(true)} />
        </div>
      )}
      {zoom && <Lightbox src={figure.url} alt="Figura" light onClose={() => setZoom(false)} />}
    </VisualFrame>
  );
}

// ---------- Fórmula em bloco ----------

export function MathBlock({ code }) {
  const html = useMemo(() => katex.renderToString(code.trim(), { ...KATEX_OPTIONS, displayMode: true }), [code]);
  return (
    <div className="math-block">
      <div className="math-block-body" dangerouslySetInnerHTML={{ __html: html }} />
      <span className="math-block-tools"><Sigma size={12} /><CopyButton text={code.trim()} label="Copiar LaTeX" /></span>
    </div>
  );
}

// ---------- Imagens ----------

export function resolveImageSrc(src, chatId) {
  const value = String(src || '').trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(value)) return value;
  const generated = /^__imagens__\/([\w.-]+)$/.exec(value);
  if (generated && chatId) return fileUrl(`/chats/${chatId}/files/${generated[1]}`);
  if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) return null;
  if (!chatId) return null;
  // Caminho relativo: arquivo da pasta de trabalho da conversa (modo Agente).
  let path = value.replace(/^\.?\//, '').split('#')[0];
  try { path = decodeURIComponent(path); } catch { /* mantém como está */ }
  return fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(path)}`);
}

export function Lightbox({ src, alt, original, light, onClose }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="lightbox" role="dialog" aria-label={alt || 'Imagem'} onClick={onClose}>
      <div className="lightbox-bar" onClick={e => e.stopPropagation()}>
        <span>{alt}</span>
        {original && <a href={original} target="_blank" rel="noreferrer noopener"><ExternalLink size={15} /> Abrir original</a>}
        <button type="button" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
      </div>
      <img src={src} alt={alt} className={light ? 'on-white' : ''} onClick={e => e.stopPropagation()} />
    </div>,
    document.body
  );
}

export function ImageView({ src, alt = '', title, chatId }) {
  const resolved = resolveImageSrc(src, chatId);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [allowed, setAllowed] = useState(false);
  useEffect(() => setFailed(false), [resolved]);
  const external = /^https?:\/\//i.test(String(src || '')) ? src : null;
  // Imagem externa com endereço "carregado" (parâmetros, caminho longo, sem extensão de imagem) só abre com um clique:
  // um texto malicioso lido na web poderia pedir ao modelo uma imagem cujo endereço leva dados da conversa.
  const suspicious = external && !allowed && (/[?#]/.test(external) || external.length > 160 || !/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(external));
  if (suspicious && resolved) {
    let host = '';
    try { host = new URL(external).hostname; } catch { /* ignore */ }
    return (
      <span className="image-fallback">
        <ImageIcon size={14} /> {alt || 'Imagem externa'} ({host}) · <button type="button" className="link-button" onClick={() => setAllowed(true)}>mostrar</button>
      </span>
    );
  }
  if (!resolved || failed) {
    return (
      <span className="image-fallback">
        <ImageIcon size={14} /> {alt || 'Imagem'}: não foi possível carregar
        {external && <> · <a href={external} target="_blank" rel="noreferrer noopener">abrir link</a></>}
      </span>
    );
  }
  return (
    <span className="md-image">
      <img src={resolved} alt={alt} title={title || alt} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onError={() => setFailed(true)} onClick={() => setOpen(true)} />
      {alt && <span className="md-image-caption">{alt}</span>}
      {open && <Lightbox src={resolved} alt={alt} original={external} onClose={() => setOpen(false)} />}
    </span>
  );
}
