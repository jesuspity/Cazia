// Converte o bloco ```grafico (JSON) das respostas numa configuração do Chart.js.
// Aceita o formato da Cazia (em português ou inglês) e o formato do próprio Chart.js.

const TYPES = {
  linha: 'line', linhas: 'line', line: 'line', lines: 'line',
  barra: 'bar', barras: 'bar', bar: 'bar', bars: 'bar', coluna: 'bar', colunas: 'bar', column: 'bar',
  'barra-horizontal': 'hbar', 'barras-horizontais': 'hbar', horizontal: 'hbar', hbar: 'hbar', horizontalbar: 'hbar',
  area: 'area', 'área': 'area',
  pizza: 'pie', pie: 'pie', setores: 'pie', torta: 'pie',
  rosca: 'doughnut', donut: 'doughnut', doughnut: 'doughnut',
  dispersao: 'scatter', 'dispersão': 'scatter', scatter: 'scatter', pontos: 'scatter',
  radar: 'radar', polar: 'polarArea', polararea: 'polarArea',
  funcao: 'function', 'função': 'function', funcoes: 'function', 'funções': 'function', function: 'function', functions: 'function', plot: 'function',
  sankey: 'sankey', fluxo: 'sankey', fluxos: 'sankey',
  treemap: 'treemap', 'mapa-de-areas': 'treemap', 'mapa-de-áreas': 'treemap', blocos: 'treemap',
  'mapa-de-calor': 'heatmap', calor: 'heatmap', heatmap: 'heatmap', matriz: 'heatmap',
  funil: 'funnel', funnel: 'funnel',
  cascata: 'waterfall', waterfall: 'waterfall', ponte: 'waterfall',
  velocimetro: 'gauge', 'velocímetro': 'gauge', medidor: 'gauge', gauge: 'gauge',
  histograma: 'histogram', histogram: 'histogram'
};

/** Tipos desenhados por extensões do Chart.js ou montados pela Cazia (não usam séries comuns). */
export const SPECIAL_TYPES = new Set(['sankey', 'treemap', 'heatmap', 'funnel', 'waterfall', 'gauge']);

export const PALETTE = ['#3f63b8', '#22a06b', '#e5a00d', '#e5484d', '#0ea5c6', '#d6409f', '#7cb518', '#3b82f6', '#f97316', '#64748b'];

const first = (...values) => values.find(v => v !== undefined && v !== null && v !== '');
const text = value => (value === undefined || value === null ? '' : String(value));
const num = value => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value.replace(',', '.')) : NaN);

function axisLabel(spec, axis) {
  const raw = spec[axis];
  return text(first(
    spec[`eixo${axis.toUpperCase()}`], spec[`eixo_${axis}`], spec[`${axis}Label`], spec[`${axis}_label`], spec[`rotulo${axis.toUpperCase()}`],
    raw && typeof raw === 'object' && !Array.isArray(raw) ? first(raw.rotulo, raw.label, raw.titulo, raw.title) : undefined,
    typeof raw === 'string' ? raw : undefined
  ));
}

function range(spec, axis) {
  const raw = spec[axis];
  const candidate = first(
    axis === 'x' ? first(spec.intervalo, spec.dominio, spec['domínio'], spec.domain, spec.range) : first(spec.intervaloY, spec.intervalo_y, spec.yRange, spec.imagem),
    raw && typeof raw === 'object' && !Array.isArray(raw) ? first(raw.intervalo, raw.range, raw.dominio) : undefined,
    Array.isArray(raw) && raw.length === 2 ? raw : undefined
  );
  const min = num(first(Array.isArray(candidate) ? candidate[0] : undefined, spec[`${axis}min`], spec[`${axis}Min`], raw?.min));
  const max = num(first(Array.isArray(candidate) ? candidate[1] : undefined, spec[`${axis}max`], spec[`${axis}Max`], raw?.max));
  return Number.isFinite(min) && Number.isFinite(max) && max > min ? [min, max] : null;
}

function normalizeSeries(raw) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.entries(raw).map(([nome, dados]) => ({ nome, dados })) : [];
  return list.slice(0, 20).map((s, i) => {
    if (Array.isArray(s)) return { name: `Série ${i + 1}`, data: s };
    return {
      name: text(first(s.nome, s.name, s.label, s.rotulo, s.titulo, `Série ${i + 1}`)),
      data: first(s.dados, s.data, s.valores, s.values, s.pontos, s.points) || [],
      type: TYPES[text(first(s.tipo, s.type)).toLowerCase()] || null,
      color: first(s.cor, s.color),
      dashed: Boolean(first(s.tracejado, s.dashed, s.referencia, s['referência']))
    };
  });
}

function normalizePoints(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 50).map(p => {
    if (Array.isArray(p)) return { x: num(p[0]), y: num(p[1]), name: text(p[2]) };
    return { x: num(first(p.x, p.X)), y: num(first(p.y, p.Y)), name: text(first(p.nome, p.name, p.label, p.rotulo)) };
  }).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
}

/** Lê o JSON (tolerando vírgulas sobrando e comentários) e devolve a especificação normalizada. */
export function parseChartSpec(code) {
  let source = code.trim();
  let spec;
  try {
    spec = JSON.parse(source);
  } catch {
    source = source.replace(/\/\/[^\n"]*$/gm, '').replace(/,\s*([}\]])/g, '$1');
    spec = JSON.parse(source);
  }
  if (Array.isArray(spec)) spec = { series: [{ dados: spec }] };
  if (!spec || typeof spec !== 'object') throw new Error('O bloco do gráfico precisa ser um objeto JSON.');

  // Formato do Chart.js: { type, data: { labels, datasets }, options }.
  if (spec.data && !Array.isArray(spec.data) && Array.isArray(spec.data.datasets)) {
    const o = spec.options || {};
    const type = TYPES[text(spec.type).toLowerCase()] || 'line';
    return finish({
      type: o.indexAxis === 'y' && type === 'bar' ? 'hbar' : type,
      title: text(first(o.plugins?.title?.text, spec.titulo, spec.title)),
      xLabel: text(o.scales?.x?.title?.text),
      yLabel: text(o.scales?.y?.title?.text),
      labels: spec.data.labels || [],
      series: spec.data.datasets.slice(0, 20).map((d, i) => ({ name: text(first(d.label, `Série ${i + 1}`)), data: d.data || [], type: TYPES[text(d.type).toLowerCase()] || null, color: Array.isArray(d.backgroundColor) ? null : first(d.borderColor, d.backgroundColor) })),
      functions: [], points: [], xRange: null, yRange: null, stacked: Boolean(o.scales?.x?.stacked || o.scales?.y?.stacked), subtitle: text(o.plugins?.subtitle?.text), showValues: null, colorScale: null, summary: null
    });
  }

  const functions = [].concat(first(spec.funcoes, spec['funções'], spec.functions, spec.funcao, spec['função'], spec.function, spec.expressoes, spec.expressions) || [])
    .slice(0, 10)
    .map((f, i) => (typeof f === 'string' ? { expr: f, name: f } : { expr: text(first(f.expr, f.expressao, f['expressão'], f.expression, f.f, f.fn, f.formula, f['fórmula'])), name: text(first(f.nome, f.name, f.label, f.rotulo, f.expr, f.expressao, `f${i + 1}`)), color: first(f.cor, f.color) }))
    .filter(f => f.expr);
  const rawType = text(first(spec.tipo, spec.type)).toLowerCase();
  const type = TYPES[rawType] || (functions.length ? 'function' : 'line');
  if (SPECIAL_TYPES.has(type) || type === 'histogram') return parseSpecial(spec, type);
  let series = normalizeSeries(first(spec.series, spec.datasets, spec['séries'], spec.conjuntos));
  if (!series.length) {
    const data = first(spec.dados, spec.data, spec.valores, spec.values);
    if (Array.isArray(data)) series = [{ name: text(first(spec.nome, spec.titulo, spec.title, 'Valores')), data }];
    else if (data && typeof data === 'object') {
      series = [{ name: text(first(spec.nome, 'Valores')), data: Object.values(data) }];
      spec.rotulos ||= Object.keys(data);
    }
  }
  return finish({
    type,
    title: text(first(spec.titulo, spec['título'], spec.title)),
    xLabel: axisLabel(spec, 'x'),
    yLabel: axisLabel(spec, 'y'),
    labels: first(spec.rotulos, spec['rótulos'], spec.labels, spec.categorias, spec.categories, spec.legendas) || [],
    series,
    functions,
    points: normalizePoints(first(spec.pontos, spec.points, spec.destaques, spec.marcadores)),
    xRange: range(spec, 'x'),
    yRange: range(spec, 'y'),
    stacked: Boolean(first(spec.empilhado, spec.stacked)),
    subtitle: text(first(spec.subtitulo, spec['subtítulo'], spec.subtitle, spec.descricao)),
    showValues: flag(first(spec.valores_nas_barras, spec.mostrarValores, spec.mostrar_valores, spec.rotulosDeValor, spec.valueLabels, spec.showValues)),
    colorScale: flag(first(spec.escala, spec.escalaDeCor, spec.gradiente, spec.colorScale)),
    summary: first(spec.resumo, spec.destaques_numericos, spec.estatisticas, spec['estatísticas'], spec.summary, spec.stats)
  });
}

/** Sankey, treemap, mapa de calor, funil, cascata, velocímetro e histograma. */
function parseSpecial(spec, type) {
  const base = {
    type,
    title: text(first(spec.titulo, spec['título'], spec.title)),
    subtitle: text(first(spec.subtitulo, spec['subtítulo'], spec.subtitle, spec.descricao)),
    xLabel: axisLabel(spec, 'x'), yLabel: axisLabel(spec, 'y'),
    unit: text(first(spec.unidade, spec.unit, spec.sufixo, spec.suffix)),
    labels: [], series: [], functions: [], points: [], xRange: null, yRange: null, stacked: false, showValues: null, colorScale: null,
    summary: first(spec.resumo, spec.destaques_numericos, spec.summary)
  };
  const labels = (first(spec.rotulos, spec['rótulos'], spec.labels, spec.categorias, spec.categories, spec.etapas) || []).map(text);
  const rawData = first(spec.dados, spec.data, spec.valores, spec.values);
  const values = (Array.isArray(rawData) ? rawData : first(spec.series, spec.datasets)?.[0]?.dados || first(spec.series, spec.datasets)?.[0]?.data || []).map(v => (v === null ? null : num(v)));
  const fail = message => { throw new Error(message); };

  if (type === 'sankey') {
    const flows = (first(spec.fluxos, spec.links, spec.ligacoes, spec['ligações'], spec.flows) || []).slice(0, 300).map(f => (Array.isArray(f)
      ? { from: text(f[0]), to: text(f[1]), flow: num(f[2]) }
      : { from: text(first(f.de, f.from, f.origem, f.source)), to: text(first(f.para, f.to, f.destino, f.target)), flow: num(first(f.valor, f.value, f.flow, f.quantidade)) }))
      .filter(f => f.from && f.to && f.from !== f.to && Number.isFinite(f.flow) && f.flow > 0);
    if (!flows.length) fail('O Sankey precisa de "fluxos": [{"de":"A","para":"B","valor":10}].');
    return { ...base, special: { flows } };
  }
  if (type === 'treemap') {
    let items = (first(spec.itens, spec.items, spec.blocos) || []).map(it => (Array.isArray(it)
      ? { nome: text(it[0]), valor: num(it[1]), grupo: text(it[2]) }
      : { nome: text(first(it.nome, it.name, it.rotulo, it.label)), valor: num(first(it.valor, it.value, it.v)), grupo: text(first(it.grupo, it.group, it.categoria)) }));
    if (!items.length && labels.length) items = labels.map((nome, i) => ({ nome, valor: values[i], grupo: '' }));
    items = items.filter(it => it.nome && Number.isFinite(it.valor) && it.valor > 0).slice(0, 200);
    if (!items.length) fail('O treemap precisa de "itens": [{"nome":"A","valor":10,"grupo":"opcional"}].');
    return { ...base, special: { items, grouped: items.some(it => it.grupo) } };
  }
  if (type === 'heatmap') {
    const rows = (first(spec.linhas, spec.rows, spec.y) || []).map(text);
    const cols = (first(spec.colunas, spec.columns, spec.cols, spec.x) || []).map(text);
    const matrix = (first(spec.valores, spec.values, spec.matriz, spec.dados, spec.data) || []).slice(0, 60).map(r => (Array.isArray(r) ? r.slice(0, 60).map(num) : []));
    if (!rows.length || !cols.length || !matrix.length) fail('O mapa de calor precisa de "linhas", "colunas" e "valores" (uma lista por linha).');
    const cells = [];
    rows.forEach((y, i) => cols.forEach((x, j) => { const v = matrix[i]?.[j]; if (Number.isFinite(v)) cells.push({ x, y, v }); }));
    if (!cells.length) fail('O mapa de calor não tem valores numéricos.');
    return { ...base, special: { rows, cols, cells } };
  }
  if (type === 'gauge') {
    const value = num(first(spec.valor, spec.value, spec.atual, values[0]));
    const min = num(first(spec.min, spec.minimo, spec['mínimo'], 0));
    const max = num(first(spec.max, spec.maximo, spec['máximo'], spec.meta, 100));
    if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) fail('O velocímetro precisa de "valor", "min" e "max" numéricos.');
    const bands = (first(spec.faixas, spec.bands, spec.zonas) || []).map(b => ({ ate: num(first(b.ate, b['até'], b.to, b.max)), cor: text(first(b.cor, b.color)), nome: text(first(b.nome, b.label)) })).filter(b => Number.isFinite(b.ate));
    return { ...base, special: { value, min, max, bands, label: text(first(spec.rotulo, spec['rótulo'], spec.legenda, spec.label)) } };
  }
  if (type === 'histogram') {
    const raw = values.filter(Number.isFinite);
    if (raw.length < 2) fail('O histograma precisa da lista de "valores" medidos (pelo menos 2).');
    const lo = Math.min(...raw), hi = Math.max(...raw);
    const bins = Math.max(2, Math.min(40, Math.round(num(first(spec.classes, spec.faixas, spec.bins)) || Math.ceil(Math.log2(raw.length) + 1))));
    const width = (hi - lo) / bins || 1;
    const counts = Array(bins).fill(0);
    for (const v of raw) counts[Math.min(bins - 1, Math.floor((v - lo) / width))] += 1;
    const f = v => (+v.toFixed(2)).toLocaleString('pt-BR');
    return finish({ ...base, type: 'bar', histogram: true, colorScale: false, yLabel: base.yLabel || 'Frequência',
      labels: counts.map((_, i) => `${f(lo + i * width)}–${f(lo + (i + 1) * width)}`), series: [{ name: 'Frequência', data: counts }] });
  }
  // Funil e cascata: rótulos + valores.
  if (!labels.length || !values.length) fail(`O ${type === 'funnel' ? 'funil' : 'gráfico em cascata'} precisa de "rotulos" e "dados".`);
  if (type === 'funnel') {
    const steps = labels.map((l, i) => ({ label: l, value: values[i] })).filter(s => Number.isFinite(s.value)).slice(0, 12);
    return { ...base, special: { steps } };
  }
  const startIsTotal = first(spec.inicio, spec['início'], spec.start) !== false;
  const finalTotal = first(spec.total, spec.final, spec.totalFinal);
  const bars = [];
  let cum = 0;
  labels.slice(0, 40).forEach((label, i) => {
    const v = values[i];
    if (i === 0 && startIsTotal && Number.isFinite(v)) { cum = v; bars.push({ label, from: 0, to: v, kind: 'total', value: v }); return; }
    if (!Number.isFinite(v)) { bars.push({ label, from: 0, to: cum, kind: 'total', value: cum }); return; }
    bars.push({ label, from: cum, to: cum + v, kind: v >= 0 ? 'up' : 'down', value: v });
    cum += v;
  });
  if (finalTotal !== undefined && finalTotal !== false) bars.push({ label: typeof finalTotal === 'string' ? finalTotal : 'Total', from: 0, to: cum, kind: 'total', value: cum });
  return { ...base, special: { bars } };
}

/** true/false explícitos; qualquer outro valor = automático (null). */
function flag(v) {
  if (v === true || v === 'sim' || v === 'true') return true;
  if (v === false || v === 'nao' || v === 'não' || v === 'false') return false;
  return null;
}

const fmt = v => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—');

/** Números de resumo acima do gráfico: lista dada pelo modelo ou, com "resumo": true, menor, maior e soma. */
export function chartSummary(spec) {
  const raw = spec.summary;
  if (Array.isArray(raw)) {
    return raw.slice(0, 6).map(item => (item && typeof item === 'object'
      ? { label: text(first(item.rotulo, item['rótulo'], item.label, item.nome, item.titulo)), value: text(first(item.valor, item.value)) }
      : null)).filter(item => item && item.label && item.value);
  }
  if (raw && typeof raw === 'object') return Object.entries(raw).slice(0, 6).map(([label, value]) => ({ label, value: text(value) }));
  if (raw !== true) return [];
  const s = spec.series.find(x => !x.dashed);
  if (!s) return [];
  const values = s.data.map(v => (typeof v === 'number' ? v : Array.isArray(v) ? Number(v[1]) : Number(v))).filter(Number.isFinite);
  if (values.length < 2) return [];
  const labelAt = v => spec.labels[s.data.findIndex(d => Number(Array.isArray(d) ? d[1] : d) === v)];
  const min = Math.min(...values), max = Math.max(...values);
  const at = v => (labelAt(v) ? `em ${labelAt(v)}` : '');
  return [
    { label: 'Menor valor', value: fmt(min), hint: at(min) },
    { label: 'Maior valor', value: fmt(max), hint: at(max) },
    { label: 'Soma', value: fmt(values.reduce((a, b) => a + b, 0)) }
  ];
}

function finish(spec) {
  spec.labels = (Array.isArray(spec.labels) ? spec.labels : []).slice(0, 2000).map(text);
  spec.series = spec.series.map(s => ({ ...s, data: (Array.isArray(s.data) ? s.data : []).slice(0, 5000) })).filter(s => s.data.length);
  if (!spec.series.length && !spec.functions.length && !spec.points.length) throw new Error('O gráfico não tem dados nem funções.');
  return spec;
}

// ---------- Funções matemáticas (mathjs restrito) ----------

let mathPromise = null;
function loadMath() {
  mathPromise ||= import('mathjs').then(({ create, all }) => {
    const math = create(all);
    const compile = math.compile;
    const off = () => { throw new Error('Função desativada nos gráficos.'); };
    // Recomendação de segurança do mathjs para expressões que não são de confiança.
    math.import({ import: off, createUnit: off, reviver: off, evaluate: off, parse: off, simplify: off, derivative: off, resolve: off }, { override: true });
    return { compile };
  });
  return mathPromise;
}

/** "y = 2x² − 3" → "2x^2 - 3", sen → sin, ln → log (natural), π → pi… */
export function normalizeExpression(expr) {
  return String(expr)
    .replace(/^\s*(?:[a-zA-Z]\w*\s*\(\s*x\s*\)|y)\s*=\s*/, '')
    .replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/π/g, 'pi').replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([\w.]+)/g, 'sqrt($1)')
    .replace(/\*\*/g, '^')
    .replace(/(?<![A-Za-z_])sen\s*\(/g, 'sin(').replace(/(?<![A-Za-z_])tg\s*\(/g, 'tan(').replace(/(?<![A-Za-z_])cotg\s*\(/g, 'cot(').replace(/(?<![A-Za-z_])cossec\s*\(/g, 'csc(')
    .replace(/(?<![A-Za-z_])arcsen\s*\(/g, 'asin(').replace(/(?<![A-Za-z_])arctg\s*\(/g, 'atan(')
    .replace(/(?<![A-Za-z_])ln\s*\(/g, 'log(')
    .replace(/\bMath\./g, '');
}

/** Arredonda a faixa para números "redondos" (ex.: −2 a 12 em vez de −1,96 a 12,003). */
function niceRange(lo, hi) {
  const raw = (hi - lo) / 8;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(v => v >= raw) || power * 10;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[idx];
}

/** Amostra as funções no intervalo, quebrando a linha em assíntotas e fora do domínio. */
export async function sampleFunctions(spec) {
  const { compile } = await loadMath();
  const [a, b] = spec.xRange || (spec.points.length
    ? [Math.min(-10, ...spec.points.map(p => p.x - 2)), Math.max(10, ...spec.points.map(p => p.x + 2))]
    : [-10, 10]);
  const steps = 600;
  const curves = [];
  for (const f of spec.functions) {
    let compiled;
    try {
      compiled = compile(normalizeExpression(f.expr));
    } catch (error) {
      throw new Error(`Não entendi a função "${f.expr}": ${error.message}`);
    }
    const data = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = a + ((b - a) * i) / steps;
      let y;
      try { y = compiled.evaluate({ x }); } catch { y = NaN; }
      if (typeof y === 'boolean') y = Number(y);
      data.push({ x, y: typeof y === 'number' && Number.isFinite(y) ? y : null });
    }
    curves.push({ name: f.name, color: f.color, data });
  }
  // Faixa do eixo y: dada pelo usuário ou entre os percentis 2% e 98% (ignora picos de assíntotas).
  let yRange = spec.yRange;
  if (!yRange) {
    const ys = curves.flatMap(c => c.data.map(p => p.y)).concat(spec.points.map(p => p.y)).filter(v => v !== null).sort((m, n) => m - n);
    if (ys.length) {
      let lo = percentile(ys, 0.02);
      let hi = percentile(ys, 0.98);
      for (const p of spec.points) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
      if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * 0.06;
      yRange = niceRange(lo - pad, hi + pad);
    } else {
      yRange = [-10, 10];
    }
  }
  const span = yRange[1] - yRange[0];
  for (const curve of curves) {
    for (let i = 1; i < curve.data.length; i += 1) {
      const prev = curve.data[i - 1].y;
      const cur = curve.data[i].y;
      // Salto muito grande com troca de sinal: assíntota vertical (ex.: tan, 1/x).
      if (prev !== null && cur !== null && Math.abs(cur - prev) > span * 1.5 && Math.sign(cur) !== Math.sign(prev)) curve.data[i - 1] = { x: curve.data[i - 1].x, y: null };
    }
    for (const p of curve.data) if (p.y !== null && (p.y < yRange[0] - span * 4 || p.y > yRange[1] + span * 4)) p.y = null;
  }
  return { curves, xRange: [a, b], yRange };
}
