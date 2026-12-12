// Mapas mentais desenhados pelo Casa GPT (artefato "mapa" e blocos ```mermaid do tipo mindmap).
// Cada página tem um nó central, cartões à esquerda e à direita (título, referência e tópicos),
// uma dica de memorização e uma linha de fonte. O resultado é um SVG pronto (visualização, PNG, PDF, PowerPoint).
// Sem dependências do navegador: a medida do texto pode ser trocada pela do canvas para quebrar as linhas com precisão.
//
// Formato (Markdown), páginas separadas por uma linha só com ---:
//   # Art. 37: visão geral                       ← título da página
//   > Administração Pública | Mapa do artigo      ← subtítulo (opcional)
//   centro: ART. 37 / Administração Pública       ← nó central (linhas separadas por /)
//   ## A quem se aplica? | Caput                  ← cartão (título | referência)
//   - Administração direta e indireta.            ← tópicos (use **negrito**; "  - " para subtópicos)
//   dica: LIMPE = Legalidade + Impessoalidade…    ← linha de memorização (opcional)
//   fonte: CF, art. 37                            ← rodapé (opcional)

import { THEMES, themeKey } from './artifactThemes.js';

export const MINDMAP_FONT = "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const PALETTE = ['oceano', 'azul', 'roxo', 'laranja', 'verde', 'vinho', 'grafite'];

const clean = s => String(s ?? '')
  .replace(/<br\s*\/?>/gi, ' / ')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1$2')
  .replace(/__([^_]+)__/g, '**$1**')
  .replace(/\s+/g, ' ')
  .trim();

const emptyPage = () => ({ title: '', subtitle: '', center: [], branches: [], tip: '', source: '' });

/** Mermaid mindmap → estrutura de página (raiz = centro, 1º nível = cartões, demais = tópicos). */
function fromMermaid(text) {
  const lines = String(text).split('\n').filter(l => l.trim() && !/^\s*%%/.test(l) && !/^\s*::icon\(/.test(l));
  const start = lines.findIndex(l => /^\s*mindmap\b/i.test(l));
  const body = lines.slice(start + 1);
  const nodes = body.map(line => {
    const indent = line.match(/^\s*/)[0].replace(/\t/g, '  ').length;
    let label = line.trim().replace(/:::.*$/, '').trim();
    const shape = label.match(/^[\w-]*\s*(\(\(|\)\)|\{\{|\(|\)|\[)([\s\S]*?)(\)\)|\(\(|\}\}|\)|\(|\])$/);
    if (shape) label = shape[2];
    label = label.replace(/^["'`]+|["'`]+$/g, '');
    return { indent, label };
  });
  const page = emptyPage();
  if (!nodes.length) return page;
  const rootIndent = nodes[0].indent;
  page.center = nodes[0].label.split(/<br\s*\/?>|\\n/i).map(clean).filter(Boolean);
  page.title = page.center.join(' — ');
  const levels = [...new Set(nodes.slice(1).map(n => n.indent))].sort((a, b) => a - b);
  for (const node of nodes.slice(1)) {
    if (node.indent <= rootIndent) continue;
    const depth = levels.indexOf(node.indent);
    const label = clean(node.label.replace(/<br\s*\/?>/gi, ' '));
    if (depth === 0 || !page.branches.length) page.branches.push({ title: label, ref: '', items: [] });
    else page.branches[page.branches.length - 1].items.push({ text: label, level: Math.min(2, depth) });
  }
  return page;
}

/** Lê o texto do mapa (Markdown do Casa GPT ou Mermaid mindmap) e devolve as páginas. */
export function parseMindmap(source) {
  const text = String(source || '').replace(/\r\n/g, '\n');
  if (/^\s*mindmap\b/im.test(text) && !/^\s*##\s/m.test(text)) return { pages: [fromMermaid(text)] };
  const chunks = text.split(/\n[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*\n/);
  const pages = [];
  for (const chunk of chunks) {
    const page = emptyPage();
    let branch = null;
    let loose = [];
    for (const raw of chunk.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      let m;
      if ((m = line.match(/^\s*#\s+(.*)$/))) { page.title = clean(m[1]); continue; }
      if ((m = line.match(/^\s*#{2,6}\s+(.*)$/))) {
        const [title, ...ref] = m[1].split(/\s+\|\s+|\s+—\s+(?=[§IVXLC\d(])/);
        branch = { title: clean(title), ref: clean(ref.join(' | ')), items: [] };
        page.branches.push(branch);
        continue;
      }
      if ((m = line.match(/^\s*(centro|center|n[óo]\s*central|raiz)\s*:\s*(.*)$/i))) { page.center = m[2].split(/\s+\/\s+|<br\s*\/?>|\s*\|\s*/i).map(clean).filter(Boolean); continue; }
      if ((m = line.match(/^\s*(dica|memoriza[çc][ãa]o|resumo|macete|tip)\s*:\s*(.*)$/i))) { page.tip = clean(m[2]); continue; }
      if ((m = line.match(/^\s*(fonte|fontes|refer[êe]ncias?|source)\s*:\s*(.*)$/i))) { page.source = clean(m[2]); continue; }
      if ((m = line.match(/^\s*(subt[íi]tulo|subtitle)\s*:\s*(.*)$/i))) { page.subtitle = clean(m[2]); continue; }
      if ((m = line.match(/^\s*>\s?(.*)$/))) {
        if (!branch) page.subtitle = clean(`${page.subtitle} ${m[1]}`);
        else branch.items.push({ text: clean(m[1]), level: 1 });
        continue;
      }
      if ((m = line.match(/^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/))) {
        const level = m[1].replace(/\t/g, '  ').length >= 2 ? 2 : 1;
        const item = { text: clean(m[2]), level };
        if (branch) branch.items.push(item); else loose.push(item);
        continue;
      }
      if (branch) branch.items.push({ text: clean(line), level: 1 });
      else if (!page.subtitle && page.title) page.subtitle = clean(line);
    }
    // Sem "##": lista com recuo vira cartões (item sem recuo = cartão, com recuo = tópico).
    if (!page.branches.length && loose.length) {
      for (const item of loose) {
        if (item.level === 1 || !page.branches.length) page.branches.push({ title: item.text, ref: '', items: [] });
        else page.branches[page.branches.length - 1].items.push({ text: item.text, level: 1 });
      }
    }
    if (!page.title && !page.branches.length && !page.center.length) continue;
    if (!page.center.length) page.center = splitCenter(page.title);
    pages.push(page);
  }
  return { pages: pages.length ? pages : [emptyPage()] };
}

function splitCenter(title) {
  const t = clean(title);
  if (!t) return ['Mapa mental'];
  const parts = t.split(/\s*[:—–]\s+/);
  return parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : [t];
}

// ---------- Medida e quebra de texto ----------

/** Medida aproximada (servidor e testes). No navegador use canvasMeasure(). */
export function approxMeasure(text, size, bold = false) {
  let w = 0;
  for (const ch of String(text)) {
    if (/[ilI.,:;'|!]/.test(ch)) w += 0.28;
    else if (/[mwMW@%]/.test(ch)) w += 0.86;
    else if (/[A-ZÀ-Ý]/.test(ch)) w += 0.66;
    else if (ch === ' ') w += 0.28;
    else w += 0.53;
  }
  return w * size * (bold ? 1.06 : 1);
}

let canvasCtx = null;
export function canvasMeasure(text, size, bold = false) {
  if (typeof document === 'undefined') return approxMeasure(text, size, bold);
  if (!canvasCtx) canvasCtx = document.createElement('canvas').getContext('2d');
  canvasCtx.font = `${bold ? 700 : 400} ${size}px ${MINDMAP_FONT}`;
  return canvasCtx.measureText(String(text)).width;
}

/** "**negrito** e normal" → palavras com estilo. */
function words(text) {
  const out = [];
  let prevEndsSpace = true;
  String(text).split(/(\*\*[^*]+\*\*)/).forEach(part => {
    if (!part) return;
    const bold = /^\*\*[^*]+\*\*$/.test(part);
    const body = bold ? part.slice(2, -2) : part;
    // "**dois anos**." → o ponto fica grudado na palavra anterior (sem espaço).
    const glueFirst = out.length > 0 && !prevEndsSpace && !/^\s/.test(body);
    body.split(/\s+/).filter(Boolean).forEach((word, i) => out.push({ word, bold, glue: i === 0 && glueFirst }));
    prevEndsSpace = /\s$/.test(body);
  });
  return out;
}

/** Quebra em linhas que cabem em `width`. Cada linha = [{ text, bold }]. */
export function wrapText(text, width, size, measure = approxMeasure, forceBold = false) {
  const lines = [];
  let line = [], lineWidth = 0;
  const space = measure(' ', size);
  for (const { word, bold, glue } of words(text)) {
    const b = forceBold || bold;
    let w = measure(word, size, b);
    const gap = glue ? 0 : space;
    if (line.length && lineWidth + gap + w > width) { lines.push(line); line = []; lineWidth = 0; }
    // Palavra maior que a linha: corta.
    let piece = word;
    while (w > width && piece.length > 4) {
      let cut = piece.length - 1;
      while (cut > 1 && measure(`${piece.slice(0, cut)}-`, size, b) > width) cut -= 1;
      lines.push([{ text: `${piece.slice(0, cut)}-`, bold: b }]);
      piece = piece.slice(cut);
      w = measure(piece, size, b);
    }
    if (line.length) lineWidth += gap;
    line.push({ text: piece, bold: b, glue: Boolean(glue && line.length) });
    lineWidth += w;
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[{ text: '', bold: forceBold }]];
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function textLine(segments, x, y, { size, color, weight = 400, anchor = 'start' }) {
  // Junta palavras vizinhas do mesmo estilo; o espaço vai no fim de cada trecho (xml:space="preserve").
  const runs = [];
  segments.forEach((s, i) => {
    const last = runs[runs.length - 1];
    const text = s.text + (i < segments.length - 1 && !segments[i + 1].glue ? ' ' : '');
    if (last && last.bold === s.bold) last.text += text; else runs.push({ text, bold: s.bold });
  });
  const spans = runs.map(r => `<tspan${r.bold && weight < 700 ? ' font-weight="700"' : ''}>${esc(r.text)}</tspan>`).join('');
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}" xml:space="preserve">${spans}</text>`;
}

/** Cores da página i (as páginas alternam as cores a partir do tema escolhido). */
export function pageTheme(themeName, index, vary = true) {
  const start = Math.max(0, PALETTE.indexOf(themeKey(themeName)));
  const key = vary ? PALETTE[(start + index) % PALETTE.length] : themeKey(themeName);
  return THEMES[key];
}

const mixWhite = (hex, amount) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(c + (255 - c) * amount));
  return `#${ch.map(c => c.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * Desenha uma página. Devolve { svg, width, height }.
 * opts: { theme, index, total, eyebrow, measure, vary }
 */
export function renderMindmapPage(page, opts = {}) {
  const measure = opts.measure || approxMeasure;
  const t = pageTheme(opts.theme, opts.index || 0, opts.vary !== false);
  const W = 1400, M = 44, cardW = 470, gap = 18;
  const leftX = M, rightX = W - M - cardW;
  const trunkL = leftX + cardW + 30, trunkR = rightX - 30;
  const centerW = trunkR - trunkL - 52, centerX = trunkL + 26;
  const bodyX = 30, textW = cardW - bodyX - 24;
  const parts = [];

  // Cabeçalho
  let y = 46;
  const eyebrow = clean(opts.eyebrow || '').toUpperCase();
  if (eyebrow) parts.push(textLine([{ text: eyebrow.slice(0, 120), bold: true }], M, y, { size: 12, color: t.primary, weight: 700 }));
  if ((opts.total || 1) > 1) parts.push(textLine([{ text: `${String((opts.index || 0) + 1).padStart(2, '0')} / ${String(opts.total).padStart(2, '0')}`, bold: true }], W - M, y, { size: 13, color: t.primary, weight: 700, anchor: 'end' }));
  y += 36;
  for (const line of wrapText(page.title || 'Mapa mental', W - 2 * M - 120, 30, measure, true).slice(0, 2)) { parts.push(textLine(line, M, y, { size: 30, color: t.ink, weight: 700 })); y += 36; }
  if (page.subtitle) { for (const line of wrapText(page.subtitle, W - 2 * M, 14, measure).slice(0, 2)) { parts.push(textLine(line, M, y - 8, { size: 14, color: t.muted })); y += 20; } }
  y += 22;
  const top = y;

  // Cartões
  const branches = page.branches.length ? page.branches : [{ title: 'Sem tópicos', ref: '', items: [] }];
  // Leitura em linhas: 1º à esquerda, 2º à direita, 3º à esquerda…
  const left = branches.filter((_, i) => i % 2 === 0), right = branches.filter((_, i) => i % 2 === 1);
  const layout = b => {
    const title = wrapText(b.title, textW + 6, 16, measure, true);
    const items = b.items.map(item => ({ ...item, lines: wrapText(item.text, textW - (item.level > 1 ? 16 : 0), 13.5, measure) }));
    const h = 20 + title.length * 21 + (b.ref ? 16 : 0) + 8 + items.reduce((s, i) => s + i.lines.length * 18.5 + 3, 0) + 16;
    return { b, title, items, h: Math.max(96, h) };
  };
  const L = left.map(layout), R = right.map(layout);
  const rows = Math.max(L.length, R.length);
  const cards = [];
  let rowY = top;
  for (let r = 0; r < rows; r += 1) {
    const h = Math.max(L[r]?.h || 0, R[r]?.h || 0);
    if (L[r]) cards.push({ ...L[r], x: leftX, y: rowY, h, side: 'L' });
    if (R[r]) cards.push({ ...R[r], x: rightX, y: rowY, h, side: 'R' });
    rowY += h + gap;
  }
  const bottom = rowY - gap;
  const cardFill = mixWhite(t.soft, 0.25);

  // Nó central
  const centerLines = (page.center.length ? page.center : ['Mapa']).flatMap((text, i) => wrapText(text, centerW - 32, i === 0 ? 22 : 15, measure, i === 0).map(line => ({ line, first: i === 0 })));
  const centerH = 34 + centerLines.reduce((s, l) => s + (l.first ? 28 : 21), 0);
  const midY = (top + bottom) / 2;
  const centerY = midY - centerH / 2;

  // Ligações
  const lineColor = mixWhite(t.primary, 0.35);
  const mids = side => cards.filter(c => c.side === side).map(c => c.y + Math.min(c.h / 2, 78));
  const connectors = [];
  for (const [side, trunk, edge, nodeEdge] of [['L', trunkL, leftX + cardW, centerX], ['R', trunkR, rightX, centerX + centerW]]) {
    const ys = mids(side);
    if (!ys.length) continue;
    ys.forEach(cy => connectors.push(`M${edge} ${cy.toFixed(1)}H${trunk}`));
    connectors.push(`M${trunk} ${Math.min(...ys, midY).toFixed(1)}V${Math.max(...ys, midY).toFixed(1)}`);
    connectors.push(`M${trunk} ${midY.toFixed(1)}H${nodeEdge}`);
  }
  parts.push(`<path d="${connectors.join('')}" fill="none" stroke="${lineColor}" stroke-width="1.4"/>`);

  for (const c of cards) {
    parts.push(`<rect x="${c.x}" y="${c.y.toFixed(1)}" width="${cardW}" height="${c.h.toFixed(1)}" rx="10" fill="${cardFill}"/>`);
    let cy = c.y + 32;
    parts.push(`<rect x="${c.x + 16}" y="${(cy - 16).toFixed(1)}" width="4" height="${(c.title.length * 21).toFixed(1)}" rx="2" fill="${t.primary}"/>`);
    c.title.forEach(line => { parts.push(textLine(line, c.x + bodyX, cy, { size: 16, color: t.primary, weight: 700 })); cy += 21; });
    if (c.b.ref) { parts.push(textLine([{ text: c.b.ref, bold: false }], c.x + bodyX, cy - 6, { size: 11, color: t.muted })); cy += 16; }
    cy += 6;
    for (const item of c.items) {
      const indent = item.level > 1 ? 16 : 0;
      parts.push(`<circle cx="${c.x + bodyX + indent + 2}" cy="${(cy - 4.5).toFixed(1)}" r="${item.level > 1 ? 1.8 : 2.4}" fill="${item.level > 1 ? t.muted : t.secondary}"/>`);
      item.lines.forEach(line => { parts.push(textLine(line, c.x + bodyX + indent + 12, cy, { size: 13.5, color: t.ink })); cy += 18.5; });
      cy += 3;
    }
  }

  parts.push(`<rect x="${centerX}" y="${centerY.toFixed(1)}" width="${centerW}" height="${centerH.toFixed(1)}" rx="16" fill="${t.primary}"/>`);
  let ly = centerY + 22;
  centerLines.forEach(({ line, first }) => {
    ly += first ? 24 : 19;
    parts.push(textLine(line, centerX + centerW / 2, ly - 4, { size: first ? 22 : 15, color: '#ffffff', weight: first ? 700 : 400, anchor: 'middle' }));
    ly += first ? 4 : 2;
  });

  // Rodapé
  y = bottom + 36;
  if (page.tip) { for (const line of wrapText(page.tip, W - 2 * M, 13.5, measure, true).slice(0, 3)) { parts.push(textLine(line, M, y, { size: 13.5, color: t.primary, weight: 700 })); y += 19; } y += 10; }
  if (page.source) { for (const line of wrapText(page.source, W - 2 * M, 11, measure).slice(0, 2)) { parts.push(textLine(line, M, y, { size: 11, color: t.muted })); y += 15; } }
  const H = Math.ceil(y + 18);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(MINDMAP_FONT)}"><rect width="${W}" height="${H}" fill="#ffffff"/>${parts.join('')}</svg>`;
  return { svg, width: W, height: H };
}

/** Todas as páginas já desenhadas. */
export function renderMindmap(source, opts = {}) {
  const { pages } = parseMindmap(source);
  return pages.map((page, index) => ({ page, ...renderMindmapPage(page, { ...opts, index, total: pages.length }) }));
}

export const isMermaidMindmap = code => /^\s*mindmap\b/i.test(String(code || '').replace(/^(\s*%%.*\n)+/, ''));

/** HTML com todas as páginas (uma por folha no PDF). */
export function mindmapHtml(title, rendered) {
  const pages = rendered.map((r, i) => `<section class="mm-page" style="page:p${i}">${r.svg}</section>`).join('\n');
  const sizes = rendered.map((r, i) => `@page p${i} { size: ${r.width}px ${r.height}px; margin: 0; }`).join('\n');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
${sizes}
html, body { margin: 0; background: #e9ecef; }
.mm-page { display: block; margin: 24px auto; width: min(100%, 1400px); background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.12); break-after: page; }
.mm-page svg { display: block; width: 100%; height: auto; }
@media print { html, body { background: #fff; } .mm-page { margin: 0; width: auto; box-shadow: none; } .mm-page:last-child { break-after: auto; } }
</style></head><body>
${pages}
</body></html>`;
}
