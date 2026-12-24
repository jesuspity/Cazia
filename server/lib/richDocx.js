// Word (.docx) com acabamento de apostila, a partir de Markdown: título, capítulos, quadros coloridos,
// lei seca com destaques, tabelas numeradas, figuras com legenda, esquemas e fórmulas editáveis.
// Usado pela ferramenta create_document (que também junta capítulos gravados em arquivos .md).
import { marked } from 'marked';
import katex from 'katex';
import { parseFigure, figureFallback } from './figures.js';

const NAVY = '1F3864', BLUE = '1F4E79', LINK = '2E75B6', INK = '222222', GRAY = '595959', LINE = 'BFC8D6';
const PAGE_WIDTH = 9638; // A4 com margens de 2 cm, em twips
const BODY = 21, SMALL = 18; // meio-pontos: 10,5 e 9

/** Quadros: rótulo, cor do rótulo e da borda, fundo. */
export const BOXES = {
  lei: { label: 'DISPOSITIVO LEGAL', color: NAVY, fill: 'F5F8FC' },
  conceito: { label: 'CONCEITO', color: BLUE, fill: 'EAF1FB' },
  explicacao: { label: 'EXPLICAÇÃO SIMPLES', color: '404040', fill: 'F2F2F2' },
  pegadinha: { label: 'ATENÇÃO – PEGADINHA', color: 'C00000', fill: 'FDECEA' },
  memorizacao: { label: 'MEMORIZAÇÃO RÁPIDA', color: '38761D', fill: 'EAF6E4' },
  cobrado: { label: 'JÁ COBRADO', color: 'C00000', fill: 'FBE3E3' },
  potencial: { label: 'ALTO POTENCIAL DE COBRANÇA', color: '7F6000', fill: 'FFF6DD' },
  jurisprudencia: { label: 'JURISPRUDÊNCIA', color: '783F04', fill: 'FBF0E6' },
  palavras: { label: 'PALAVRAS-CHAVE', color: '5B2C83', fill: 'F3EAFA' },
  atualizacao: { label: 'ATUALIZAÇÃO', color: '0B5394', fill: 'E3EEF9' },
  formulas: { label: 'FÓRMULAS ESSENCIAIS', color: '1565C0', fill: 'E8F1FB' },
  exemplo: { label: 'EXEMPLO', color: '2B6E63', fill: 'E8F4F1' },
  identificar: { label: 'COMO IDENTIFICAR NA PROVA', color: GRAY, fill: 'F2F2F2' },
  nota: { label: 'NOTA', color: BLUE, fill: 'F3F6FA' }
};
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// O rótulo que o modelo escreve (em :::tipo ou em **negrito** no começo do parágrafo) -> quadro.
const KINDS = [
  [/^(dispositivo|lei seca|lei$|texto legal|sumula)/, 'lei'], [/^(conceito|definic)/, 'conceito'], [/^(explicac|em palavras simples)/, 'explicacao'],
  [/^(atencao|pegadinha|cuidado|erro comum|aviso|warning|caution|important)/, 'pegadinha'], [/^(memoriza|macete|mnemonico|tip$)/, 'memorizacao'],
  [/^(ja cobrado|cobrado|fgv confirm|cobranca confirmada)/, 'cobrado'], [/^(alto potencial|potencial|previsao de cobranca)/, 'potencial'],
  [/^(jurisprud|entendimento do st)/, 'jurisprudencia'], [/^palavras?[ -]?chave/, 'palavras'], [/^atualizac/, 'atualizacao'],
  [/^formulas?/, 'formulas'], [/^exemplo/, 'exemplo'], [/^como identificar|^identificar/, 'identificar'], [/^(revisao|resumo final)/, 'revisao'], [/^(nota|note|observac|info)/, 'nota']
];
const LONG_BOX = 1200; // caracteres
export const boxKind = name => KINDS.find(([re]) => re.test(fold(name).trim()))?.[1] || '';

/** Separa o Markdown em trechos comuns, quadros (:::tipo … :::), figuras (```figura) e comandos ([[quebra]], [[sumario]]). */
export function splitDocument(markdown) {
  const out = [];
  let text = [];
  const flush = () => { if (text.join('').trim()) out.push({ type: 'md', text: text.join('\n') }); text = []; };
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = /^ {0,3}(`{3,}|~{3,})\s*([\wÀ-ú-]*)/.exec(line);
    if (fence) {
      const body = [];
      let j = i + 1;
      while (j < lines.length && !lines[j].trim().startsWith(fence[1])) { body.push(lines[j]); j += 1; }
      if (fold(fence[2]) === 'figura') { flush(); out.push({ type: 'figure', text: body.join('\n') }); } else text.push(line, ...body, ...(j < lines.length ? [lines[j]] : []));
      i = j;
      continue;
    }
    const open = /^\s*:{3,}\s*([\p{L}-]+)\s*(.*?)\s*$/u.exec(line);
    if (open) {
      const body = [];
      let j = i + 1;
      while (j < lines.length && !/^\s*:{3,}\s*$/.test(lines[j])) { body.push(lines[j]); j += 1; }
      flush();
      out.push({ type: 'box', kind: boxKind(open[1]) || 'nota', title: open[2].replace(/^[-–—:]\s*/, ''), text: body.join('\n') });
      i = j;
      continue;
    }
    const command = /^\s*\[\[\s*(quebra|sumario|sumário)\s*\]\]\s*$/i.exec(line);
    if (command) { flush(); out.push({ type: /quebra/i.test(command[1]) ? 'break' : 'toc' }); continue; }
    text.push(line);
  }
  flush();
  return out;
}

/** Para PDF, planilha e LibreOffice (sem quadros): as marcações viram Markdown comum. */
export function flattenDocument(markdown) {
  return splitDocument(markdown).map(part => {
    if (part.type === 'box') return `**${part.kind === 'revisao' ? 'REVISÃO RÁPIDA' : BOXES[part.kind].label}${part.title ? ` – ${part.title}` : ''}**\n\n${part.text}`;
    if (part.type === 'figure') { try { return figureFallback(parseFigure(part.text)); } catch { return part.text; } }
    return part.type === 'md' ? part.text : '';
  }).join('\n\n').replace(/==([^=\n]+)==/g, '$1').replace(/!!([^!\n]+)!!/g, '**$1**') || ' ';
}

/**
 * Capítulos escritos em arquivos separados nem sempre usam os mesmos níveis ("# CAPÍTULO 2" num, "## CAPÍTULO 3" noutro).
 * Só o primeiro "# " é o título do documento; os outros descem um nível, com as seções deles.
 */
export function alignHeadings(markdown, { title = '' } = {}) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  let fence = '';
  let titled = Boolean(title);
  let shift = 0;
  return lines.map(line => {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) { if (!fence) fence = mark; else if (mark.startsWith(fence)) fence = ''; return line; }
    const heading = !fence && /^(#{1,5}) +(.*)$/.exec(line);
    if (!heading) return line;
    if (heading[1].length === 1) {
      if (!titled && !/^\**\s*(cap[ií]tulo|m[oó]dulo|unidade|parte|\d)/i.test(heading[2])) { titled = true; shift = 0; return line; }
      shift = 1;
    } else if (heading[1].length === 2 && /^\**\s*cap[ií]tulo\b/i.test(heading[2])) shift = 0;
    return shift ? `#${line}` : line;
  }).join('\n');
}

// ---------- Fórmulas: LaTeX -> MathML (KaTeX) -> Word ----------
function parseXml(xml) {
  const root = { name: '', children: [] };
  const stack = [root];
  for (const [, close, name, attrs, self, text] of xml.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (text !== undefined) stack.at(-1).children.push(text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x27;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'));
    else if (close) { if (stack.length > 1) stack.pop(); } else {
      const node = { name, attrs, children: [] };
      stack.at(-1).children.push(node);
      if (!self) stack.push(node);
    }
  }
  return root;
}
const find = (node, name) => { for (const c of node.children || []) { if (typeof c === 'string') continue; if (c.name === name) return c; const hit = find(c, name); if (hit) return hit; } return null; };
const textOf = node => (typeof node === 'string' ? node : (node.children || []).map(textOf).join(''));

export function mathToDocx(latex, d) {
  const { MathRun, MathFraction, MathSuperScript, MathSubScript, MathSubSuperScript, MathRadical, MathLimitUpper, MathLimitLower } = d;
  const mathml = katex.renderToString(latex, { output: 'mathml', throwOnError: true, strict: false });
  const row = find(parseXml(mathml), 'mrow') || { children: [] };
  const kids = node => node.children.filter(c => typeof c !== 'string');
  const all = nodes => nodes.flatMap(walk);
  const one = node => { const out = node ? walk(node) : []; return out.length ? out : [new MathRun(' ')]; };
  // Texto dentro da fórmula (\text{…}): letra em pé, com o espaço normal das palavras.
  const Tag = class extends d.XmlComponent { constructor(name, ...inner) { super(name); this.root.push(...inner); } };
  const words = t => { const run = new MathRun(t); run.root.unshift(new Tag('m:rPr', new Tag('m:nor'))); return run; };
  function walk(node) {
    const [a, b, c] = kids(node);
    switch (node.name) {
      case 'mtext': { const t = textOf(node); return t ? [words(t)] : []; }
      case 'mi': case 'mn': case 'mo': { const t = textOf(node).replace(/[\u2061-\u2064]/g, ''); return t ? [new MathRun(t)] : []; }
      case 'mspace': return [new MathRun(' ')];
      case 'mfrac': return [new MathFraction({ numerator: one(a), denominator: one(b) })];
      case 'msup': return [new MathSuperScript({ children: one(a), superScript: one(b) })];
      case 'msub': return [new MathSubScript({ children: one(a), subScript: one(b) })];
      case 'msubsup': return [new MathSubSuperScript({ children: one(a), subScript: one(b), superScript: one(c) })];
      case 'msqrt': return [new MathRadical({ children: all(kids(node)) })];
      case 'mroot': return [new MathRadical({ children: one(a), degree: one(b) })];
      case 'mover': {
        // Vetor, barra, chapéu e ponto: acento junto da letra, como no editor de equações.
        const accent = { '→': '\u20d7', '⃗': '\u20d7', '‾': '\u0305', 'ˉ': '\u0305', '¯': '\u0305', '^': '\u0302', 'ˆ': '\u0302', '˙': '\u0307', '~': '\u0303', '˜': '\u0303', 'ˊ': '\u0301', '´': '\u0301', 'ˋ': '\u0300', '`': '\u0300', '¨': '\u0308', '¸': '\u0327' }[textOf(b || '').trim()];
        if (accent && textOf(a).length <= 2) { const t = `${textOf(a)}${accent}`.normalize('NFC'); return [a.name === 'mtext' ? words(t) : new MathRun(t)]; }
        return [new MathLimitUpper({ children: one(a), limit: one(b) })];
      }
      case 'munder': return [new MathLimitLower({ children: one(a), limit: one(b) })];
      case 'munderover': return [new MathLimitUpper({ children: [new MathLimitLower({ children: one(a), limit: one(b) })], limit: one(c) })];
      case 'mtable': return kids(node).flatMap((tr, i) => [...(i ? [new MathRun(' ; ')] : []), ...kids(tr).flatMap((td, k) => [...(k ? [new MathRun('  ')] : []), ...all(kids(td))])]);
      case 'annotation': return [];
      default: return all(kids(node));
    }
  }
  return all(kids(row));
}

// ---------- Imagens ----------
/** Largura e altura de PNG, JPEG ou GIF. */
export function imageSize(buffer) {
  if (buffer.length > 24 && buffer.readUInt32BE(0) === 0x89504e47) return { type: 'png', width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  if (buffer.length > 10 && buffer.toString('latin1', 0, 3) === 'GIF') return { type: 'gif', width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  if (buffer.length > 4 && buffer.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < buffer.length;) {
      if (buffer[i] !== 0xff) { i += 1; continue; }
      const marker = buffer[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: 'jpg', height: buffer.readUInt16BE(i + 5), width: buffer.readUInt16BE(i + 7) };
      i += marker === 0xff ? 1 : 2 + buffer.readUInt16BE(i + 2);
    }
  }
  return null;
}

/**
 * Monta o .docx. Devolve { buffer, report }.
 * readImage(caminho) devolve o conteúdo de uma imagem da pasta (ou lança erro); drawFigures(lista) desenha os esquemas.
 */
export async function buildDocx(markdown, { title = '', header = '', readImage, drawFigures } = {}) {
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, AlignmentType, HeadingLevel, ImageRun, ExternalHyperlink, LevelFormat, Header, Footer, PageNumber, TableOfContents, VerticalAlign, TableLayoutType, Math: MathBlock } = d;
  const source = alignHeadings(markdown, { title });
  const parts = splitDocument(title ? `# ${title}\n\n${source}` : source);
  // Capítulo em página nova só em documento longo: um relatório de duas páginas não pode virar seis.
  const sections = (source.match(/^## /gm) || []).length;
  const paged = /^## +\**\s*cap[ií]tulo\b/im.test(source) || (sections > 1 && source.length / sections > 6000);
  const report = { words: 0, chapters: [], tables: 0, figures: 0, boxes: {}, formulas: 0, warnings: [] };
  const warn = text => { if (report.warnings.length < 40 && !report.warnings.includes(text)) report.warnings.push(text); };

  // Os esquemas são desenhados todos de uma vez (abrir o Python uma vez só).
  const figures = parts.filter(p => p.type === 'figure');
  for (const f of figures) { try { f.spec = parseFigure(f.text); } catch (error) { warn(`Figura não reconhecida: ${error.message}`); } }
  const drawable = figures.filter(f => f.spec);
  if (drawable.length && drawFigures) {
    try { (await drawFigures(drawable.map(f => f.spec))).forEach((buffer, i) => { drawable[i].image = buffer; }); } catch (error) { warn(`Os esquemas saíram como lista: ${error.message}`); }
  }

  let listInstance = 0;
  let captioned = 0;
  let docTitle = '';
  const decode = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const count = s => { report.words += (String(s).match(/[\p{L}\p{N}]+/gu) || []).length; };
  const shade = fill => ({ type: ShadingType.CLEAR, fill, color: 'auto' });

  /** Texto com ==destaque==, !!alerta!! e $fórmula$. */
  const rich = (raw, style) => {
    const out = [];
    for (const piece of String(raw).split(/(==[^=\n](?:.*?[^=\n])?==|!![^!\n]+!!|\$[^$\n]+\$)/g)) {
      if (!piece) continue;
      if (/^==.+==$/s.test(piece)) out.push(...rich(piece.slice(2, -2), { ...style, highlight: 'yellow' }));
      else if (/^!!.+!!$/s.test(piece)) out.push(...rich(piece.slice(2, -2), { ...style, bold: true, color: 'C00000' }));
      else if (/^\$\S(?:.*\S)?\$$/s.test(piece) && !/^\$[\d.,\s]+\$$/.test(piece)) out.push(...formula(piece.slice(1, -1), style));
      else { count(piece); out.push(new TextRun({ ...style, text: piece })); }
    }
    return out;
  };
  const formula = (latex, style = {}) => {
    try { const children = mathToDocx(latex, d); report.formulas += 1; return [new MathBlock({ children })]; } catch (error) {
      warn(`Fórmula escrita como texto (${error.message.split('\n')[0].slice(0, 90)}): ${latex.slice(0, 60)}`);
      return [new TextRun({ ...style, text: latex, italics: true })];
    }
  };
  // O marked separa o texto em volta de **negrito**; as marcas ==…== e $…$ são guardadas antes para não serem cortadas.
  const kept = [];
  const guard = text => String(text)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, x) => `\n\n\uE000${kept.push({ block: x.trim() }) - 1}\uE001\n\n`)
    .replace(/(^|[^\\$\w])\$(?=\S)([^$\n]*?[^\s$\\])\$(?![\d\w])/g, (all, before, x) => (/^[\d.,\s]+$/.test(x) ? all : `${before}\uE000${kept.push({ inline: x }) - 1}\uE001`));
  const plain = (raw, style) => {
    const out = [];
    for (const piece of decode(raw).split(/(\uE000\d+\uE001)/g)) {
      const mark = /^\uE000(\d+)\uE001$/.exec(piece);
      if (mark) { const item = kept[Number(mark[1])]; out.push(...formula(item.inline ?? item.block, style)); } else if (piece) out.push(...rich(piece, style));
    }
    return out;
  };
  const inline = (tokens, style = {}) => (tokens || []).flatMap(tok => {
    if (tok.type === 'strong') return inline(tok.tokens, { ...style, bold: true });
    if (tok.type === 'em') return inline(tok.tokens, { ...style, italics: true });
    if (tok.type === 'del') return inline(tok.tokens, { ...style, strike: true });
    if (tok.type === 'codespan') { count(tok.text); return [new TextRun({ ...style, text: decode(tok.text), font: 'Consolas' })]; }
    if (tok.type === 'br') return [new TextRun({ ...style, break: 1 })];
    if (tok.type === 'html') return /^<br\s*\/?>/i.test(tok.raw) ? [new TextRun({ ...style, break: 1 })] : [];
    if (tok.type === 'link') return /^(https?:|mailto:)/i.test(tok.href) ? [new ExternalHyperlink({ link: tok.href, children: inline(tok.tokens, { ...style, color: LINK, underline: {} }) })] : inline(tok.tokens, style);
    if (tok.type === 'image') return [];
    if (tok.tokens) return inline(tok.tokens, style);
    return plain(tok.text ?? tok.raw ?? '', style);
  });
  /** ==destaque **com negrito** dentro== : as marcas ficam em pedaços diferentes; acende o realce entre elas. */
  const highlighted = (tokens, style = {}) => {
    const out = [];
    let on = false;
    for (const tok of tokens || []) {
      const raw = tok.type === 'text' && !tok.tokens ? String(tok.text) : '';
      const marks = raw.match(/==/g)?.length || 0;
      if (marks % 2 === 0) { out.push(...inline([tok], on ? { ...style, highlight: 'yellow' } : style)); continue; }
      raw.split('==').forEach((piece, i) => { if (i) on = !on; if (piece) out.push(...plain(piece, on ? { ...style, highlight: 'yellow' } : style)); });
    }
    return out;
  };

  const caption = (label, number, text, after = 160) => new Paragraph({ alignment: label === 'Figura' ? AlignmentType.CENTER : AlignmentType.LEFT, keepNext: label === 'Tabela', spacing: { before: label === 'Tabela' ? 160 : 60, after }, children: [new TextRun({ text: `${label} ${number}`, bold: true, size: SMALL, color: BLUE }), ...(text ? [new TextRun({ text: ` – ${text}`, size: SMALL, italics: label === 'Figura', color: label === 'Figura' ? GRAY : BLUE, bold: label === 'Tabela' })] : [])] });
  const cleanCaption = text => String(text || '').replace(/^(figura|tabela|quadro)\s*[\d.]*\s*[-–—:.]?\s*/i, '').replace(/\*\*/g, '').trim();

  const picture = (buffer, text, width) => {
    const info = imageSize(buffer);
    if (!info) { warn(`Imagem em formato não aceito (use PNG ou JPEG): ${text}`); return []; }
    const max = (width || PAGE_WIDTH) / 15; // twips -> pixels (96 por polegada)
    const scale = Math.min(max / info.width, 700 / info.height, info.width < max * 0.6 ? 1 : Infinity);
    report.figures += 1;
    return [
      new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 140, after: 40 }, children: [new ImageRun({ type: info.type, data: buffer, transformation: { width: Math.round(info.width * scale), height: Math.round(info.height * scale) }, altText: { name: `Figura ${report.figures}`, title: text || `Figura ${report.figures}`, description: text || `Figura ${report.figures}` } })] }),
      caption('Figura', report.figures, text)
    ];
  };

  const cellText = (cell, style, align) => new Paragraph({ alignment: align, spacing: { after: 0, line: 252 }, children: highlighted(cell.tokens, { size: SMALL, ...style }) });
  const weight = cell => { const t = String(cell?.text || ''); return Math.min(60, Math.max(8, t.length, ...t.split(/\s+/).map(w => w.length * 1.6))); };
  const table = (tok, { title: name = '', width = PAGE_WIDTH } = {}) => {
    report.tables += 1;
    const cols = tok.header.length;
    if (cols > 7) warn(`Tabela ${report.tables} tem ${cols} colunas; numa folha em pé fica apertada (até 6).`);
    // Largura de cada coluna conforme o texto dela, sem deixar nenhuma estreita demais.
    const weights = tok.header.map((h, c) => { const all = [h, ...tok.rows.map(r => r[c])].map(weight); return Math.max(weight(h), all.reduce((a, b) => a + b, 0) / all.length); });
    // Nenhuma coluna fica mais estreita que a maior palavra dela (uns 105 twips por letra em corpo 9).
    const longest = tok.header.map((h, c) => Math.max(...String(h.text).split(/\s+/).map(w => w.length * 1.12), ...tok.rows.flatMap(r => String(r[c]?.text || '').replace(/[*=!`]/g, '').split(/[\s/–-]+/).map(w => w.length))));
    const mins = longest.map(n => Math.min(width / cols * 1.1, 230 + n * 105));
    const total = weights.reduce((a, b) => a + b, 0);
    let widths = weights.map((w, c) => Math.max(mins[c], width * w / total));
    const over = widths.reduce((a, b) => a + b, 0) / width;
    widths = widths.map(w => Math.floor(w / over));
    const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
    const borders = { top: border, bottom: border, left: border, right: border };
    const margins = { top: 50, bottom: 50, left: 90, right: 90 };
    const cell = (content, c, extra) => new TableCell({ borders, margins, verticalAlign: VerticalAlign.CENTER, width: { size: widths[c], type: WidthType.DXA }, children: [content], ...extra });
    const head = new TableRow({ tableHeader: true, cantSplit: true, children: tok.header.map((h, c) => cell(cellText(h, { bold: true, color: 'FFFFFF' }, AlignmentType.CENTER), c, { shading: shade(BLUE) })) });
    const rows = tok.rows.map((row, r) => new TableRow({ cantSplit: true, children: row.map((x, c) => cell(cellText(x, c === 0 ? { bold: true } : {}), c, { shading: shade(c === 0 ? 'EAF0F8' : r % 2 ? 'F5F8FC' : 'FFFFFF') })) }));
    const named = cleanCaption(name);
    return [...(named ? [caption('Tabela', (captioned += 1), named, 60)] : [new Paragraph({ keepNext: true, spacing: { after: 40, line: 120 }, children: [] })]), new Table({ width: { size: width, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows: [head, ...rows] }), new Paragraph({ spacing: { after: 120, line: 200 }, children: [] })];
  };

  const box = (kind, name, tokens) => {
    const style = BOXES[kind] || BOXES.nota;
    report.boxes[style.label] = (report.boxes[style.label] || 0) + 1;
    const own = /^(aten|pegad|já cob|ja cob|alto|como id|atualiza|memoriza|fórm|form|palav)/i.test(name) ? name.toUpperCase() : '';
    const label = [new TextRun({ text: own || style.label, bold: true, size: SMALL, color: style.color }), ...(name && !own ? [new TextRun({ text: `   ${name}`, size: SMALL, color: GRAY })] : [])];
    if (name) count(name);
    const thin = { style: BorderStyle.SINGLE, size: 4, color: kind === 'lei' ? 'D3DCE8' : style.color };
    const inner = blocks(tokens, { box: kind, width: PAGE_WIDTH - 340 });
    if (inner.at(-1) instanceof Table) inner.push(new Paragraph({ spacing: { after: 0 }, children: [] }));
    // Quadro curto fica inteiro na mesma página. O longo (texto de lei) ganha uma linha por parágrafo: começa onde
    // está e segue na página seguinte, sem pular a página e deixar um vazio.
    const long = tokens.reduce((n, t) => n + (t.raw || '').length, 0) > LONG_BOX;
    const [first, ...others] = inner;
    const parts = long && first ? [[first], ...others.map(child => (child instanceof Table ? [child, new Paragraph({ spacing: { after: 0, line: 120 }, children: [] })] : [child]))] : [inner];
    const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
    return [new Table({
      width: { size: PAGE_WIDTH, type: WidthType.DXA }, columnWidths: [PAGE_WIDTH], layout: TableLayoutType.FIXED, borders: { insideHorizontal: none },
      rows: parts.map((children, i) => new TableRow({ cantSplit: !long, children: [new TableCell({
        width: { size: PAGE_WIDTH, type: WidthType.DXA }, shading: shade(style.fill), margins: { top: i ? 0 : 70, bottom: i === parts.length - 1 ? 50 : 0, left: 170, right: 170 },
        borders: { top: i ? none : thin, right: thin, bottom: i === parts.length - 1 ? thin : none, left: { style: BorderStyle.SINGLE, size: 24, color: style.color } },
        children: i ? children : [new Paragraph({ keepNext: true, spacing: { after: 50 }, children: label }), ...children]
      })] }))
    }), new Paragraph({ spacing: { after: 100, line: 200 }, children: [] })];
  };
  const bar = name => new Paragraph({ keepNext: true, shading: shade(NAVY), border: { top: { style: BorderStyle.SINGLE, size: 24, space: 1, color: NAVY }, bottom: { style: BorderStyle.SINGLE, size: 24, space: 1, color: NAVY } }, spacing: { before: 240, after: 120 }, children: [new TextRun({ text: ` REVISÃO RÁPIDA${name ? ` – ${name}` : ''}`, bold: true, color: 'FFFFFF', size: BODY })] });

  const LABEL = /^\s*(?:⚠️?\s*)?\*\*\s*([^*\n]{4,90}?)\s*\*\*\s*/;
  /** Parágrafo que começa com um rótulo conhecido em negrito ("**ATENÇÃO – PEGADINHA FGV** …") vira quadro. */
  const labelled = tok => {
    if (!['paragraph', 'blockquote'].includes(tok.type)) return null;
    const source = tok.type === 'blockquote' ? tok.text : tok.raw;
    const alert = /^\s*\[!(\w+)\]\s*/.exec(source);
    if (alert) return { kind: boxKind(alert[1]) || 'nota', name: '', text: source.slice(alert[0].length) };
    const m = LABEL.exec(source);
    const kind = m && boxKind(m[1]);
    if (!kind) return null;
    const name = m[1].replace(/[.:]\s*$/, '').replace(/^(dispositivo legal|conceito|explicação simples|jurisprudência|exemplo|nota|revisão rápida)\s*[-–—:]?\s*/i, '');
    return { kind, name, text: source.slice(m[0].length) };
  };

  function blocks(tokens, ctx = {}) {
    const out = [];
    const align = AlignmentType.JUSTIFIED;
    const list = tokens.filter(t => t.type !== 'space');
    for (let i = 0; i < list.length; i += 1) {
      const tok = list[i];
      const next = list[i + 1];
      if (!ctx.box) {
        const found = labelled(tok);
        if (found && !(found.kind === 'lei' && !found.text.trim())) {
          const body = marked.lexer(found.text);
          if (found.kind === 'revisao') out.push(bar(found.name), ...blocks(body)); else if (found.text.trim()) out.push(...box(found.kind, found.name, body)); else out.push(new Paragraph({ keepNext: true, spacing: { before: 120, after: 60 }, children: [new TextRun({ text: found.name, bold: true, color: BOXES[found.kind].color, size: BODY })] }));
          continue;
        }
      }
      if (tok.type === 'heading') {
        const text = decode(tok.text.replace(/\*\*|==|!!/g, ''));
        count(text);
        if (tok.depth === 1 && !docTitle) docTitle = text;
        if (tok.depth === 1) { out.push(new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: inline(tok.tokens) })); continue; }
        if (tok.depth === 2) report.chapters.push({ title: text, words: report.words });
        out.push(new Paragraph({ heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_4][tok.depth - 2], pageBreakBefore: paged && tok.depth === 2 && report.chapters.length > 1, children: inline(tok.tokens) }));
      } else if (tok.type === 'paragraph' || tok.type === 'text') {
        const raw = String(tok.raw || tok.text || '');
        const solo = /^\uE000(\d+)\uE001$/.exec(raw.trim());
        if (solo && kept[Number(solo[1])].block !== undefined) { out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 100 }, children: formula(kept[Number(solo[1])].block) })); continue; }
        // Legenda da tabela: o parágrafo logo antes dela ("Tabela: Prazos da lei").
        if (next?.type === 'table' && /^\s*(\*\*)?(tabela|quadro)\b/i.test(raw) && raw.length < 220) { out.push(...table(next, { title: decode(tok.text), width: ctx.width })); i += 1; continue; }
        const images = (tok.tokens || []).filter(t => t.type === 'image');
        for (const img of images) {
          try { out.push(...picture(readImage(decodeURI(img.href)), cleanCaption(decode(img.text)), ctx.width)); } catch (error) { warn(`Imagem não encontrada: ${img.href} (${error.message})`); }
        }
        if (images.length && !raw.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim()) continue;
        if (/^\s*[*_]?fontes?:/i.test(raw)) { out.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 60 }, children: inline(tok.tokens || [{ type: 'text', text: tok.text }], { italics: true, size: 16, color: GRAY }) })); continue; }
        // Lei seca: incisos e alíneas recuados, como no texto oficial.
        // No texto de lei cada linha é um dispositivo: incisos e alíneas ficam recuados.
        const levelOf = text => (ctx.box !== 'lei' ? 0 : /^\s*[a-z]\)/.test(text) ? 2 : /^\s*[IVXLC]+(-[A-Z])?\s*[-–—]/.test(text) ? 1 : 0);
        for (const line of ctx.box === 'lei' ? splitLines(tok) : [tok.tokens || [{ type: 'text', text: tok.text }]]) {
          const level = levelOf(line.map(t => t.text ?? t.raw ?? '').join(''));
          out.push(new Paragraph({ alignment: align, ...(level ? { indent: { left: level * 340 } } : {}), spacing: { after: ctx.box ? 50 : 110 }, children: highlighted(line, {}) }));
        }
      } else if (tok.type === 'list') {
        const instance = (listInstance += 1);
        for (const item of tok.items) {
          const at = item.tokens.findIndex(t => ['text', 'paragraph'].includes(t.type));
          const first = at >= 0 ? item.tokens[at] : null;
          out.push(new Paragraph({ alignment: align, spacing: { after: 50 }, numbering: { reference: tok.ordered ? 'numeros' : 'marcas', level: Math.min(ctx.level || 0, 3), ...(tok.ordered ? { instance } : {}) }, children: [...(item.task ? [new TextRun({ text: item.checked ? '☑ ' : '☐ ' })] : []), ...highlighted(first?.tokens || [{ type: 'text', text: first?.text || '' }])] }));
          out.push(...blocks(item.tokens.filter((t, k) => k !== at && t.type !== 'checkbox'), { ...ctx, box: ctx.box || 'lista', level: (ctx.level || 0) + 1, width: (ctx.width || PAGE_WIDTH) - 360 }));
        }
      } else if (tok.type === 'table') out.push(...table(tok, { width: ctx.width }));
      else if (tok.type === 'blockquote') out.push(...(ctx.box ? blocks(tok.tokens, ctx) : box('nota', '', tok.tokens)));
      else if (tok.type === 'code') { count(tok.text); for (const line of String(tok.text).split('\n')) out.push(new Paragraph({ spacing: { after: 0, line: 240 }, shading: shade('F2F4F7'), children: [new TextRun({ text: line || ' ', font: 'Consolas', size: SMALL })] })); out.push(new Paragraph({ spacing: { after: 80 }, children: [] })); } else if (tok.type === 'hr') out.push(new Paragraph({ spacing: { after: 120 }, border: { bottom: { color: LINE, space: 1, style: BorderStyle.SINGLE, size: 6 } }, children: [] }));
    }
    return out;
  }
  /** Quebras de linha dentro de um artigo de lei: um parágrafo por linha. */
  function splitLines(tok) {
    const groups = [[]];
    for (const t of tok.tokens || [{ type: 'text', text: tok.text }]) {
      if (t.type === 'br') { groups.push([]); continue; }
      if (t.type === 'text' && !t.tokens && String(t.text).includes('\n')) String(t.text).split('\n').forEach((line, i) => { if (i) groups.push([]); if (line) groups.at(-1).push({ type: 'text', text: line }); });
      else groups.at(-1).push(t);
    }
    return groups.filter(g => g.length);
  }

  const children = [];
  for (const part of parts) {
    if (part.type === 'break') children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    else if (part.type === 'toc') children.push(new TableOfContents('Sumário', { hyperlink: true, headingStyleRange: '1-2' }));
    else if (part.type === 'figure') {
      if (part.image) children.push(...picture(part.image, part.spec.title));
      else if (part.spec) { const list = figureFallback(part.spec); children.push(...blocks(marked.lexer(guard(list)))); }
    } else if (part.type === 'box') {
      const tokens = marked.lexer(guard(part.text));
      if (part.kind === 'revisao') children.push(bar(part.title), ...blocks(tokens)); else children.push(...box(part.kind, part.title, tokens));
    } else {
      for (const m of part.text.matchAll(/\[\[[^\]\n]{1,40}\]\]/g)) warn(`Marca sem efeito no texto: ${m[0]}`);
      children.push(...blocks(marked.lexer(guard(part.text))));
    }
  }
  report.chapters = report.chapters.map((c, i, all) => ({ title: c.title, words: (all[i + 1]?.words ?? report.words) - c.words }));
  report.pages = Math.max(1, Math.round(report.words / 430 + report.figures * 0.3 + report.tables * 0.08));

  const heading = (id, name, size, color, before, after, extra = {}) => ({ id, name, basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size, bold: true, color }, paragraph: { keepNext: true, alignment: AlignmentType.LEFT, spacing: { before, after }, ...extra } });
  const rule = color => ({ border: { bottom: { color, space: 3, style: BorderStyle.SINGLE, size: 8 } } });
  const levels = (format, text) => [0, 1, 2, 3].map(level => ({ level, format: format[level % format.length], text: text(level), alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 + level * 340, hanging: 240 } }, run: { color: LINK } } }));
  const label = header || docTitle;
  const doc = new Document({
    creator: 'Cazia', title: docTitle || 'Documento', features: { updateFields: parts.some(p => p.type === 'toc') },
    numbering: { config: [
      { reference: 'marcas', levels: levels([LevelFormat.BULLET], level => ['•', '–', '▪', '•'][level]) },
      { reference: 'numeros', levels: levels([LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN], level => `%${level + 1}.`) }
    ] },
    styles: {
      default: { document: { run: { font: 'Calibri', size: BODY, color: INK, language: { value: 'pt-BR' } }, paragraph: { spacing: { after: 110, line: 264 } } } },
      paragraphStyles: [
        { ...heading('Title', 'Title', docTitle.length > 62 ? 30 : 34, NAVY, 0, 240, rule(LINK)), paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 240 }, ...rule(LINK) } },
        heading('Heading1', 'heading 1', 30, NAVY, 120, 180, rule(BLUE)), heading('Heading2', 'heading 2', 25, BLUE, 280, 110),
        heading('Heading3', 'heading 3', 22, LINK, 200, 80), heading('Heading4', 'heading 4', BODY, LINK, 160, 60)
      ]
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 560, footer: 560 } } },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, ...(label ? { border: { bottom: { color: LINE, space: 2, style: BorderStyle.SINGLE, size: 4 } } } : {}), children: [new TextRun({ text: label, size: 16, color: GRAY })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ size: 16, color: GRAY, children: ['Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES] })] })] }) },
      children: children.length ? children : [new Paragraph({ children: [] })]
    }]
  });
  return { buffer: await Packer.toBuffer(doc), report };
}

/** Texto do relatório que volta para o modelo conferir o documento sem precisar abri-lo. */
export function reportText(report) {
  const boxes = Object.entries(report.boxes).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(', ');
  return [
    `Conferência: ${report.words.toLocaleString('pt-BR')} palavras (cerca de ${report.pages} páginas), ${report.tables} tabelas, ${report.figures} figuras${report.formulas ? `, ${report.formulas} fórmulas` : ''}${boxes ? `; quadros: ${boxes}` : ''}.`,
    report.chapters.length ? `Capítulos:\n${report.chapters.map(c => `- ${c.title}: ${c.words.toLocaleString('pt-BR')} palavras`).join('\n')}` : '',
    report.warnings.length ? `Corrija antes de entregar:\n${report.warnings.map(w => `- ${w}`).join('\n')}` : 'Nenhum problema encontrado na montagem.'
  ].filter(Boolean).join('\n');
}
