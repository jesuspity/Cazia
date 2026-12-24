// Esquemas dos documentos (```figura): o modelo descreve o conteúdo e a Cazia desenha.
// Mapa mental, fluxograma, linha do tempo, pirâmide, camadas, ciclo, organograma, espinha de peixe, matriz e barras.
// O desenho usa o Python da Cazia (matplotlib); sem ele, o esquema vira uma lista no documento.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analysisPython } from './sandbox.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'python', 'figuras.py');
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const TYPES = [
  [/^mapa/, 'mapa'], [/^fluxo/, 'fluxograma'], [/^linha/, 'linha'], [/^piramide/, 'piramide'], [/^(camadas|barreiras)/, 'camadas'], [/^(ciclo|pdca)/, 'ciclo'],
  [/^(organograma|arvore)/, 'organograma'], [/^(ishikawa|espinha|causa)/, 'ishikawa'], [/^matriz/, 'matriz'], [/^barras/, 'barras']
];
export const FIGURE_TYPES = 'mapa, fluxograma, linha-do-tempo, piramide, camadas, ciclo, organograma, ishikawa, matriz, barras';
const COLORS = new Set(['azul', 'amarelo', 'verde', 'vermelho', 'cinza', 'roxo']);
const splitList = text => String(text || '').split(/\s*[|;,]\s*/).filter(Boolean);

/** Lê a descrição: linhas "chave: valor" e itens "- rótulo: detalhe {cor}" (recuo = item filho). */
export function parseFigure(text) {
  const spec = { items: [] };
  const stack = [{ depth: -1, items: spec.items }];
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    const item = /^(\s*)(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
    if (!item) {
      const pair = /^\s*([\p{L} -]{2,20}):\s*(.+)$/u.exec(line);
      if (pair) spec[fold(pair[1]).replace(/\s+/g, '_')] = pair[2].trim();
      continue;
    }
    let body = item[2].replace(/\*\*|==|!!/g, '').trim();
    const color = /\s*\{([\p{L}]+)\}\s*$/u.exec(body);
    if (color) body = body.slice(0, color.index);
    const cut = /^(.{1,80}?)\s*(?::\s+|\s[–—]\s)(.+)$/.exec(body);
    const node = { label: cut ? cut[1] : body, detail: cut ? cut[2] : '', color: COLORS.has(fold(color?.[1])) ? fold(color[1]) : '', items: [] };
    const depth = item[1].replace(/\t/g, '  ').length;
    while (stack.length > 1 && stack.at(-1).depth >= depth) stack.pop();
    stack.at(-1).items.push(node);
    stack.push({ depth, items: node.items });
  }
  const type = TYPES.find(([re]) => re.test(fold(spec.tipo)))?.[1];
  if (!type) throw new Error(`tipo “${spec.tipo || ''}” desconhecido (use ${FIGURE_TYPES})`);
  if (!spec.items.length && !(type === 'matriz' && spec.linhas && spec.colunas)) throw new Error('sem itens (use linhas "- rótulo: detalhe")');
  const count = list => list.reduce((n, x) => n + 1 + count(x.items), 0);
  if (count(spec.items) > 60) throw new Error('itens demais numa figura só (até 60)');
  return { type, title: spec.titulo || '', center: spec.centro || spec.efeito || spec.titulo || '', rows: splitList(spec.linhas), cols: splitList(spec.colunas), rowTitle: spec.eixo_y || '', colTitle: spec.eixo_x || '', note: spec.nota || '', items: spec.items };
}

/** Sem o Python: o mesmo conteúdo em lista. */
export function figureFallback(spec) {
  const lines = (items, depth = 0) => items.flatMap(i => [`${'  '.repeat(depth)}- **${i.label}**${i.detail ? `: ${i.detail}` : ''}`, ...lines(i.items, depth + 1)]);
  const grid = spec.type === 'matriz' && !spec.items.length ? [`| | ${spec.cols.join(' | ')} |`, `|${'---|'.repeat(spec.cols.length + 1)}`, ...spec.rows.map(r => `| ${r} |${' |'.repeat(spec.cols.length)}`)] : [];
  return [spec.title ? `**${spec.title}**\n` : '', ...grid, ...lines(spec.items)].filter(Boolean).join('\n');
}

/** Desenha os esquemas e devolve os PNGs, na ordem. */
export async function drawFigures(specs, { signal } = {}) {
  const python = analysisPython();
  if (!python) throw new Error('falta o Python da Cazia no servidor (npm run setup:python)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-fig-'));
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(python, ['-I', SCRIPT, dir], { stdio: ['pipe', 'ignore', 'pipe'], signal, env: { PATH: process.env.PATH, HOME: os.homedir(), MPLBACKEND: 'Agg', MPLCONFIGDIR: path.join(os.tmpdir(), 'cazia-mpl'), LANG: 'C.UTF-8' } });
      let errors = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
      child.stderr.on('data', x => { errors = (errors + x).slice(-2000); });
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('close', code => { clearTimeout(timer); if (code === 0) resolve(); else reject(new Error(errors.trim().split('\n').at(-1) || `o desenho falhou (código ${code})`)); });
      child.stdin.on('error', () => { /* o erro de saída já explica */ });
      child.stdin.end(JSON.stringify(specs));
    });
    return specs.map((_, i) => fs.readFileSync(path.join(dir, `${i}.png`)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
