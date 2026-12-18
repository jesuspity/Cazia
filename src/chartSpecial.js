// Gráficos especiais do bloco ```grafico: Sankey, treemap, mapa de calor (extensões MIT do Chart.js),
// funil, cascata e velocímetro (montados pela Cazia com barras e rosca do próprio Chart.js).
import { PALETTE } from './chartSpec.js';

const fmt = v => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '');
const withAlpha = (color, alpha) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}` : color);
function mix(a, b, t) {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const ch = (c, k) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
  return `#${[0, 1, 2].map(k => Math.round(ch(a, k) + (ch(b, k) - ch(a, k)) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** Texto escuro ou claro, o que tiver mais contraste com o fundo. */
function inkOn(hex) {
  if (!/^#[0-9a-f]{6}/i.test(hex)) return '#ffffff';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? '#1b2333' : '#ffffff';
}

let registered = null;
/** Registra as extensões uma vez só, quando o primeiro gráfico especial aparece. */
export function registerSpecial(Chart, type) {
  if (!['sankey', 'treemap', 'heatmap'].includes(type)) return Promise.resolve();
  registered ||= Promise.all([import('chartjs-chart-sankey'), import('chartjs-chart-treemap'), import('chartjs-chart-matrix')])
    .then(([sankey, treemap, matrix]) => {
      Chart.register(sankey.SankeyController, sankey.Flow, treemap.TreemapController, treemap.TreemapElement, matrix.MatrixController, matrix.MatrixElement);
    });
  return registered;
}

// Escreve textos sobre as barras/células (ds.texts[j]); pos: 'center' (dentro) ou 'end' (depois da barra).
const texts = {
  id: 'casaTexts',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    chart.data.datasets.forEach((ds, i) => {
      if (!ds.texts) return;
      const meta = chart.getDatasetMeta(i);
      ctx.save();
      ctx.font = '600 12px system-ui, sans-serif';
      meta.data.forEach((el, j) => {
        const label = ds.texts[j];
        if (!label) return;
        const p = el.getProps(['x', 'y', 'base', 'width', 'height'], true);
        let x, y;
        if (chart.config.type === 'matrix') { x = p.x + p.width / 2; y = p.y + p.height / 2; } else if (chart.options.indexAxis === 'y') { x = (p.x + p.base) / 2; y = p.y; } else {
          x = p.x;
          y = ds.textPos === 'end' ? Math.min(p.y, p.base) - 8 : (p.y + p.base) / 2;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ds.textColors?.[j] || ds.textColor || '#fff';
        ctx.fillText(label, x, y);
      });
      ctx.restore();
    });
  }
};

// Ponteiro e valor no centro do velocímetro.
const gaugeCenter = {
  id: 'casaGauge',
  afterDatasetsDraw(chart, _args, opts) {
    if (!opts?.text) return;
    const arc = chart.getDatasetMeta(0).data[0];
    if (!arc) return;
    const { ctx } = chart;
    const { x, y, innerRadius, outerRadius } = arc.getProps(['x', 'y', 'innerRadius', 'outerRadius'], true);
    ctx.save();
    const angle = Math.PI + Math.PI * opts.fraction;
    ctx.strokeStyle = opts.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * (outerRadius + 4), y + Math.sin(angle) * (outerRadius + 4));
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fillStyle = opts.color; ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = opts.color;
    ctx.font = `700 ${Math.max(18, Math.round(innerRadius * 0.34))}px system-ui, sans-serif`;
    ctx.fillText(opts.text, x, y - innerRadius * 0.38);
    if (opts.sub) { ctx.font = '500 12px system-ui, sans-serif'; ctx.fillStyle = opts.muted; ctx.fillText(opts.sub, x, y - innerRadius * 0.38 + 20); }
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillStyle = opts.muted;
    ctx.fillText(opts.minText, x - (innerRadius + outerRadius) / 2, y + 16);
    ctx.fillText(opts.maxText, x + (innerRadius + outerRadius) / 2, y + 16);
    ctx.restore();
  }
};

function titlePlugins(spec, colors) {
  return {
    title: { display: Boolean(spec.title), text: spec.title, color: colors.text, align: 'start', font: { size: 15, weight: '650' }, padding: { bottom: spec.subtitle ? 2 : 12 } },
    subtitle: { display: Boolean(spec.subtitle), text: spec.subtitle, color: colors.muted, align: 'start', font: { size: 12 }, padding: { bottom: 14 } },
    legend: { display: false },
    casaBackground: { color: colors.panel }
  };
}

/** Configuração do Chart.js para um tipo especial (spec.special vem de parseChartSpec). */
export function buildSpecialConfig(spec, colors, background) {
  const s = spec.special;
  const unit = spec.unit ? ` ${spec.unit}` : '';
  const plugins = titlePlugins(spec, colors);
  const base = { responsive: true, maintainAspectRatio: false, locale: 'pt-BR', animation: { duration: 250 } };

  if (spec.type === 'sankey') {
    const nodes = [...new Set(s.flows.flatMap(f => [f.from, f.to]))];
    const nodeColor = name => PALETTE[nodes.indexOf(name) % PALETTE.length];
    return {
      type: 'sankey',
      data: { datasets: [{
        data: s.flows, colorFrom: c => nodeColor(c.dataset.data[c.dataIndex]?.from), colorTo: c => nodeColor(c.dataset.data[c.dataIndex]?.to),
        colorMode: 'gradient', alpha: 0.55, size: 'max', color: colors.text, borderWidth: 0, nodeWidth: 12, font: { size: 12, weight: '600' }
      }] },
      options: { ...base, plugins: { ...plugins, tooltip: { callbacks: { label: c => `${c.raw.from} → ${c.raw.to}: ${fmt(c.raw.flow)}${unit}` } } } },
      plugins: [background]
    };
  }

  if (spec.type === 'treemap') {
    const groups = [...new Set(s.items.map(it => it.grupo || it.nome))];
    const colorOf = name => PALETTE[Math.max(0, groups.indexOf(name)) % PALETTE.length];
    return {
      type: 'treemap',
      data: { datasets: [{
        data: s.items, key: 'valor', groups: s.grouped ? ['grupo', 'nome'] : ['nome'], spacing: 1.5, borderWidth: 0, borderRadius: 4,
        backgroundColor: c => {
          if (c.type !== 'data') return 'transparent';
          const g = s.grouped ? (c.raw._data?.children?.[0]?.grupo ?? c.raw._data?.grupo ?? c.raw.g) : c.raw.g;
          return s.grouped && c.raw.l === 0 ? withAlpha(colorOf(g), 0.35) : colorOf(g);
        },
        captions: { display: s.grouped, color: colors.text, font: { size: 12, weight: '700' }, padding: 4 },
        labels: { display: true, overflow: 'fit', color: '#ffffff', font: [{ size: 12, weight: '650' }, { size: 11 }], formatter: c => [c.raw.g, `${fmt(c.raw.v)}${unit}`] }
      }] },
      options: { ...base, plugins: { ...plugins, tooltip: { callbacks: { title: () => '', label: c => `${c.raw.g}: ${fmt(c.raw.v)}${unit}` } } } },
      plugins: [background]
    };
  }

  if (spec.type === 'heatmap') {
    const vs = s.cells.map(c => c.v);
    const lo = Math.min(...vs), hi = Math.max(...vs);
    const shade = v => mix('#eef3fb', PALETTE[0], hi > lo ? (v - lo) / (hi - lo) : 0.6);
    const fills = s.cells.map(c => shade(c.v));
    const many = s.cells.length > 160;
    return {
      type: 'matrix',
      data: { datasets: [{
        data: s.cells, backgroundColor: fills, borderColor: colors.panel, borderWidth: 1,
        width: ({ chart }) => Math.max(4, (chart.chartArea?.width || 0) / s.cols.length - 2),
        height: ({ chart }) => Math.max(4, (chart.chartArea?.height || 0) / s.rows.length - 2),
        texts: many ? null : s.cells.map(c => fmt(c.v)), textColors: fills.map(inkOn)
      }] },
      options: {
        ...base,
        plugins: { ...plugins, tooltip: { callbacks: { title: () => '', label: c => `${c.raw.y} · ${c.raw.x}: ${fmt(c.raw.v)}${unit}` } } },
        scales: {
          x: { type: 'category', labels: s.cols, offset: true, grid: { display: false }, border: { display: false }, ticks: { color: colors.muted }, title: { display: Boolean(spec.xLabel), text: spec.xLabel, color: colors.muted } },
          y: { type: 'category', labels: s.rows, offset: true, reverse: true, grid: { display: false }, border: { display: false }, ticks: { color: colors.muted }, title: { display: Boolean(spec.yLabel), text: spec.yLabel, color: colors.muted } }
        }
      },
      plugins: [texts, background]
    };
  }

  if (spec.type === 'funnel') {
    const top = s.steps[0]?.value || 1;
    const color = PALETTE[0];
    const fills = s.steps.map((_, i) => mix(color, '#ffffff', (i / Math.max(1, s.steps.length)) * 0.55));
    return {
      type: 'bar',
      data: { labels: s.steps.map(x => x.label), datasets: [{
        data: s.steps.map(x => [-x.value / 2, x.value / 2]), backgroundColor: fills, borderRadius: 4, borderSkipped: false, barPercentage: 0.92, categoryPercentage: 1,
        texts: s.steps.map((x, i) => `${fmt(x.value)}${unit}${i ? ` · ${Math.round((x.value / top) * 100)}%` : ''}`), textColors: fills.map(inkOn)
      }] },
      options: {
        ...base, indexAxis: 'y',
        plugins: { ...plugins, tooltip: { callbacks: { label: c => `${fmt(s.steps[c.dataIndex].value)}${unit}` } } },
        scales: { x: { display: false, min: -top / 2, max: top / 2 }, y: { grid: { display: false }, border: { display: false }, ticks: { color: colors.text, font: { weight: '600' } } } }
      },
      plugins: [texts, background]
    };
  }

  if (spec.type === 'waterfall') {
    const kindColor = { total: PALETTE[0], up: '#22a06b', down: '#e5484d' };
    return {
      type: 'bar',
      data: { labels: s.bars.map(b => b.label), datasets: [{
        data: s.bars.map(b => [b.from, b.to]), backgroundColor: s.bars.map(b => kindColor[b.kind]), borderRadius: 4, borderSkipped: false, maxBarThickness: 64,
        texts: s.bars.map(b => `${b.kind === 'up' ? '+' : ''}${fmt(b.value)}`), textPos: 'end', textColor: colors.text
      }] },
      options: {
        ...base,
        plugins: { ...plugins, tooltip: { callbacks: { label: c => { const b = s.bars[c.dataIndex]; return b.kind === 'total' ? `Total: ${fmt(b.value)}${unit}` : `Variação: ${b.value > 0 ? '+' : ''}${fmt(b.value)}${unit} (acumulado ${fmt(b.to)})`; } } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: colors.muted, maxRotation: 45 }, title: { display: Boolean(spec.xLabel), text: spec.xLabel, color: colors.muted } },
          y: { grace: '12%', grid: { color: colors.border }, border: { display: false }, ticks: { color: colors.muted }, title: { display: Boolean(spec.yLabel), text: spec.yLabel, color: colors.muted } }
        }
      },
      plugins: [texts, background]
    };
  }

  // Velocímetro: meia rosca com as faixas (ou o valor contra o resto) e o ponteiro.
  const { value, min, max } = s;
  const clamp = Math.min(max, Math.max(min, value));
  const fraction = (clamp - min) / (max - min);
  let data, fills;
  if (s.bands.length) {
    const ends = s.bands.map(b => Math.min(max, b.ate)).filter(v => v > min).sort((a, b) => a - b);
    if (ends[ends.length - 1] < max) ends.push(max);
    let prev = min;
    data = ends.map(e => { const d = e - prev; prev = e; return d; });
    const bandColor = i => s.bands[i]?.cor || ['#22a06b', '#e5a00d', '#e5484d', PALETTE[0]][i % 4];
    fills = data.map((_, i) => bandColor(i));
  } else {
    data = [clamp - min, max - clamp];
    fills = [PALETTE[0], withAlpha(colors.muted, 0.25)];
  }
  return {
    type: 'doughnut',
    data: { labels: data.map((_, i) => s.bands[i]?.nome || ''), datasets: [{ data, backgroundColor: fills, borderWidth: 0, circumference: 180, rotation: -90, cutout: '70%' }] },
    options: {
      ...base, aspectRatio: 1.8,
      layout: { padding: { bottom: 18 } },
      plugins: { ...plugins, tooltip: { enabled: false }, casaGauge: { text: `${fmt(value)}${unit}`, sub: s.label, fraction, color: colors.text, muted: colors.muted, minText: fmt(min), maxText: fmt(max) } }
    },
    plugins: [gaugeCenter, background]
  };
}
