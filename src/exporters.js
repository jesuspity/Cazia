// Arquivos baixados dos artefatos, já formatados com o tema de cores:
// Word (.docx), PowerPoint (.pptx), Excel (.xlsx), PDF (pela impressão do navegador), HTML e imagem (PNG).
// Carregado só quando o usuário pede um download (as bibliotecas são grandes).
import { docCss, slideCss, sheetCss, themeOf } from './artifactThemes.js';
import { markdownToHtml, markdownTokens, slideDensity, slideKind } from './richtext.js';
import { slideBlocksCss, slideInnerHtml, slideMeta, splitBlocks } from './slideBlocks.js';
import { evaluateSheet, excelFormula, formatValue, toNumber, colName } from './sheet.js';
import { canvasMeasure, mindmapHtml, renderMindmap } from './mindmap.js';
import { infoCss, infographicHtml } from './infographic.js';
import { apiBlob } from './api.js';

const escapeHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const saveText = (filename, text, mime) => saveBlob(filename, new Blob([text], { type: `${mime};charset=utf-8` }));

/** Abre a janela de impressão com o HTML (o usuário escolhe "Salvar como PDF"). */
export function printHtml(html) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-modals allow-same-origin');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  frame.srcdoc = html;
  frame.onload = () => {
    setTimeout(() => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { window.alert('O navegador bloqueou a impressão. Baixe em HTML e imprima o arquivo.'); }
      setTimeout(() => frame.remove(), 60000);
    }, 400);
  };
  document.body.appendChild(frame);
}

/** Captura um elemento da página como PNG (alta resolução). */
export async function elementToPng(element, filename, { width = 1600 } = {}) {
  if (!element) throw new Error('Nada para capturar.');
  const { toBlob } = await import('html-to-image');
  const ratio = Math.min(4, Math.max(1, width / Math.max(1, element.offsetWidth)));
  const blob = await toBlob(element, { pixelRatio: ratio, backgroundColor: '#ffffff', cacheBust: false, skipFonts: true, imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' });
  if (!blob) throw new Error('Não consegui gerar a imagem.');
  saveBlob(filename, blob);
}

/** SVG (texto) → PNG (Blob). */
export async function svgToPngBlob(svgText, { width = 1600 } = {}) {
  const blob = new Blob([svgText], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('SVG inválido.')); i.src = url; });
    const scale = Math.max(1, width / (img.width || 800));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((img.width || 800) * scale); canvas.height = Math.round((img.height || 600) * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Não consegui gerar a imagem.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export async function svgToPng(svgText, filename, opts) { saveBlob(filename, await svgToPngBlob(svgText, opts)); }

/**
 * PDF de verdade, gerado no computador da Cazia (Chrome em segundo plano), com o HTML já formatado.
 * Sem Chrome no servidor, abre a janela de impressão do navegador. Devolve true se baixou o arquivo.
 */
export async function downloadPdf(filename, html) {
  try {
    const blob = await apiBlob('/export/pdf', { json: { html, filename } });
    if (blob.type && !blob.type.includes('pdf')) throw new Error('resposta inesperada');
    saveBlob(filename, blob);
    return true;
  } catch {
    printHtml(html);
    return false;
  }
}

// ---------- Mapa mental ----------
export const mindmapPages = (md, theme, eyebrow) => renderMindmap(md, { theme, eyebrow, measure: canvasMeasure });
export const mindmapExportHtml = (title, md, theme, eyebrow) => mindmapHtml(title, mindmapPages(md, theme, eyebrow));

/** Todas as páginas em PNG, num .zip (ou um PNG só, se houver uma página). */
export async function exportMindmapImages(base, pages) {
  if (pages.length === 1) { saveBlob(`${base}.png`, await svgToPngBlob(pages[0].svg, { width: 2800 })); return; }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const [i, p] of pages.entries()) zip.file(`${base}-${String(i + 1).padStart(2, '0')}.png`, await svgToPngBlob(p.svg, { width: 2800 }));
  saveBlob(`${base}-imagens.zip`, await zip.generateAsync({ type: 'blob' }));
}

/** PowerPoint: uma página do mapa por slide (imagem em alta resolução, centralizada). */
export async function exportMindmapPptx(filename, title, pages) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = title;
  const W = 13.333, H = 7.5, pad = 0.15;
  for (const p of pages) {
    const blob = await svgToPngBlob(p.svg, { width: 2800 });
    const data = await new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
    const scale = Math.min((W - 2 * pad) / p.width, (H - 2 * pad) / p.height);
    const w = p.width * scale, h = p.height * scale;
    pptx.addSlide().addImage({ data, x: (W - w) / 2, y: (H - h) / 2, w, h });
  }
  saveBlob(filename, await pptx.write({ outputType: 'blob' }));
}

// ---------- Infográfico ----------
export function infoHtml(title, md, theme) {
  const t = themeOf(theme);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>body{margin:0;background:#eef0f3;padding:28px}.casa-info{padding:26px;border-radius:8px;box-shadow:0 4px 24px rgba(0,0,0,.08)}
${infoCss(t)}
@page{size:A4;margin:10mm}@media print{body{background:#fff;padding:0}.casa-info{box-shadow:none;padding:0;max-width:none}section,.ig-stat,.ig-steps li{break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body><div class="casa-info">${infographicHtml(md)}</div></body></html>`;
}

// ---------- Documento ----------
export function docHtml(title, md, theme) {
  const t = themeOf(theme);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>body{margin:0;background:#f4f5f7}.casa-doc{max-width:820px;margin:32px auto;padding:56px 64px;box-shadow:0 4px 24px rgba(0,0,0,.08);border-radius:6px}
${docCss(t)}
@page{size:A4;margin:20mm 18mm 22mm;@bottom-left{content:'${String(title).replace(/['"\\<>\n]/g, ' ').slice(0, 90)}';font:9pt Inter,'Segoe UI',Arial,sans-serif;color:${t.muted}}@bottom-right{content:'Página ' counter(page) ' de ' counter(pages);font:9pt Inter,'Segoe UI',Arial,sans-serif;color:${t.muted}}}@page:first{@bottom-left{content:none}}@media print{body{background:#fff}.casa-doc{box-shadow:none;margin:0;padding:0;max-width:none}h1,h2,h3{break-after:avoid}tr,img,pre,blockquote{break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body><article class="casa-doc">${markdownToHtml(md)}</article></body></html>`;
}

export async function exportDocx(filename, title, md, theme) {
  const t = themeOf(theme);
  const hex = c => c.replace('#', '');
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, ExternalHyperlink, LevelFormat, AlignmentType } = d;

  const inline = (tokens, style = {}) => {
    const runs = [];
    for (const tok of tokens || []) {
      if (tok.type === 'strong') runs.push(...inline(tok.tokens, { ...style, bold: true }));
      else if (tok.type === 'em') runs.push(...inline(tok.tokens, { ...style, italics: true }));
      else if (tok.type === 'del') runs.push(...inline(tok.tokens, { ...style, strike: true }));
      else if (tok.type === 'codespan') runs.push(new TextRun({ ...style, text: tok.text, font: 'Consolas', color: hex(t.primary), shading: { type: ShadingType.CLEAR, fill: hex(t.soft), color: 'auto' } }));
      else if (tok.type === 'br') runs.push(new TextRun({ ...style, break: 1 }));
      else if (tok.type === 'link' && /^(https?:|mailto:)/i.test(tok.href)) runs.push(new ExternalHyperlink({ link: tok.href, children: inline(tok.tokens, { ...style, color: hex(t.secondary), underline: {} }) }));
      else if (tok.type === 'image') runs.push(new TextRun({ ...style, text: `[${tok.text || 'imagem'}]`, italics: true }));
      else if (tok.tokens) runs.push(...inline(tok.tokens, style));
      else runs.push(new TextRun({ ...style, text: decode(tok.text ?? tok.raw ?? '') }));
    }
    return runs;
  };
  const decode = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  let listInstance = 0;
  const blocks = (tokens, ctx = {}) => {
    const out = [];
    for (const tok of tokens) {
      if (tok.type === 'heading') {
        const level = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6][tok.depth - 1];
        out.push(new Paragraph({ heading: level, children: inline(tok.tokens) }));
      } else if (tok.type === 'paragraph' || tok.type === 'text') {
        out.push(new Paragraph({ children: inline(tok.tokens || [{ type: 'text', text: tok.text }]), ...(ctx.quote ? { style: 'Quote' } : {}) }));
      } else if (tok.type === 'list') {
        const instance = (listInstance += 1);
        for (const item of tok.items) {
          const [first, ...rest] = item.tokens;
          const firstTokens = first?.tokens || (first ? [{ type: 'text', text: first.text || '' }] : []);
          const prefix = item.task ? [new TextRun({ text: item.checked ? '☑ ' : '☐ ' })] : [];
          out.push(new Paragraph({ numbering: { reference: tok.ordered ? 'casa-numbers' : 'casa-bullets', level: Math.min(ctx.level || 0, 4), ...(tok.ordered ? { instance } : {}) }, children: [...prefix, ...inline(firstTokens)] }));
          out.push(...blocks(rest, { ...ctx, level: (ctx.level || 0) + 1 }));
        }
      } else if (tok.type === 'blockquote') {
        out.push(...blocks(tok.tokens, { ...ctx, quote: true }));
      } else if (tok.type === 'code') {
        for (const line of String(tok.text).split('\n')) out.push(new Paragraph({ style: 'CodeBlock', children: [new TextRun({ text: line || ' ', font: 'Consolas', size: 19 })] }));
      } else if (tok.type === 'hr') {
        out.push(new Paragraph({ border: { bottom: { color: hex(t.secondary), space: 1, style: BorderStyle.SINGLE, size: 12 } }, children: [] }));
      } else if (tok.type === 'table') {
        const border = { style: BorderStyle.SINGLE, size: 4, color: 'D0D5DD' };
        const borders = { top: border, bottom: border, left: border, right: border };
        const headerRow = new TableRow({ tableHeader: true, children: tok.header.map(cell => new TableCell({ borders, shading: { type: ShadingType.CLEAR, fill: hex(t.primary), color: 'auto' }, children: [new Paragraph({ children: inline(cell.tokens, { bold: true, color: 'FFFFFF' }) })] })) });
        const rows = tok.rows.map((row, r) => new TableRow({ children: row.map(cell => new TableCell({ borders, ...(r % 2 ? { shading: { type: ShadingType.CLEAR, fill: hex(t.soft), color: 'auto' } } : {}), children: [new Paragraph({ children: inline(cell.tokens) })] })) }));
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...rows] }));
        out.push(new Paragraph({ children: [] }));
      } else if (tok.type === 'html') {
        out.push(new Paragraph({ children: [new TextRun({ text: tok.text })] }));
      }
    }
    return out;
  };

  const bulletLevels = [0, 1, 2, 3, 4].map(level => ({ level, format: LevelFormat.BULLET, text: ['●', '○', '■', '●', '○'][level], alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 + level * 360, hanging: 260 } }, run: { color: hex(t.secondary) } } }));
  const numberLevels = [0, 1, 2, 3, 4].map(level => ({ level, format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN, LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER][level], text: `%${level + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 + level * 360, hanging: 300 } }, run: { color: hex(t.secondary), bold: true } } }));

  const doc = new Document({
    creator: 'Cazia', title,
    numbering: { config: [{ reference: 'casa-bullets', levels: bulletLevels }, { reference: 'casa-numbers', levels: numberLevels }] },
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22, color: hex(t.ink) }, paragraph: { spacing: { after: 120, line: 300 } } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 40, bold: true, color: hex(t.primary) }, paragraph: { spacing: { before: 240, after: 160 }, border: { bottom: { color: hex(t.secondary), space: 4, style: BorderStyle.SINGLE, size: 18 } } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 30, bold: true, color: hex(t.primary) }, paragraph: { spacing: { before: 300, after: 120 }, border: { left: { color: hex(t.secondary), space: 8, style: BorderStyle.SINGLE, size: 30 } } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 25, bold: true, color: hex(t.secondary) }, paragraph: { spacing: { before: 240, after: 80 } } },
        { id: 'Heading4', name: 'Heading 4', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 23, bold: true, color: hex(t.secondary) } },
        { id: 'Quote', name: 'Quote', basedOn: 'Normal', next: 'Normal', run: { italics: true, color: hex(t.ink) }, paragraph: { indent: { left: 360 }, shading: { type: ShadingType.CLEAR, fill: hex(t.soft), color: 'auto' }, border: { left: { color: hex(t.accent), space: 8, style: BorderStyle.SINGLE, size: 24 } } } },
        { id: 'CodeBlock', name: 'Code Block', basedOn: 'Normal', run: { font: 'Consolas', color: 'E6E6E6' }, paragraph: { spacing: { after: 0, line: 260 }, shading: { type: ShadingType.CLEAR, fill: '1F2430', color: 'auto' } } }
      ]
    },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: blocks(markdownTokens(md)) }]
  });
  saveBlob(filename, await Packer.toBlob(doc));
}

// ---------- Apresentação ----------
export function slidesHtml(title, slides, theme, { print = false } = {}) {
  const t = themeOf(theme);
  const items = slides.map((md, i) => {
    const kind = slideKind(md, i);
    const { html, meta } = slideInnerHtml(md, markdownToHtml, { index: i, total: slides.length, deckTitle: title, kind });
    const cls = kind === 'title' ? 'title-slide' : kind === 'section' ? `section-slide${meta.numeral ? ' has-num' : ''}` : slideDensity(md);
    return `<section class="casa-slide ${cls}">${html}</section>`;
  }).join('\n');
  const nav = print ? '' : `<script>
const s=[...document.querySelectorAll('.casa-slide')];let i=0;const show=n=>{i=Math.max(0,Math.min(s.length-1,n));s.forEach((e,k)=>e.style.display=k===i?'flex':'none');};
document.addEventListener('keydown',e=>{if(['ArrowRight','PageDown',' '].includes(e.key))show(i+1);if(['ArrowLeft','PageUp'].includes(e.key))show(i-1);if(e.key==='f')document.documentElement.requestFullscreen?.();});
document.addEventListener('click',e=>show(e.clientX>innerWidth/2?i+1:i-1));show(0);
</script>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>html,body{margin:0;height:100%;background:${print ? '#fff' : '#1b1d22'}}body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${print ? 0 : 16}px}
.casa-slide{width:min(100vw,177.7vh)!important;${print ? 'width:100%!important;' : ''}}
${slideCss(t)}${slideBlocksCss(t)}
@page{size:13.333in 7.5in;margin:0}@media print{body{display:block}.casa-slide{display:flex!important;width:13.333in!important;height:7.5in;break-after:page;page-break-after:always}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body>${items}${nav}</body></html>`;
}

export async function exportPptx(filename, title, slides, theme) {
  const t = themeOf(theme);
  const c = v => v.replace('#', '');
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13,33 × 7,5 pol.
  pptx.title = title;
  pptx.company = 'Cazia';
  const W = 13.333; const H = 7.5;
  const plain = tokens => (tokens || []).map(tok => (tok.tokens ? plain(tok.tokens) : String(tok.text ?? tok.raw ?? ''))).join('').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const runs = (tokens, base = {}) => {
    const out = [];
    for (const tok of tokens || []) {
      if (tok.type === 'strong') out.push(...runs(tok.tokens, { ...base, bold: true, color: c(t.primary) }));
      else if (tok.type === 'em') out.push(...runs(tok.tokens, { ...base, italic: true }));
      else if (tok.type === 'codespan') out.push({ text: tok.text, options: { ...base, fontFace: 'Consolas', color: c(t.primary) } });
      else if (tok.type === 'link') out.push({ text: plain(tok.tokens), options: { ...base, hyperlink: /^https?:/i.test(tok.href) ? { url: tok.href } : undefined, color: c(t.secondary) } });
      else if (tok.tokens) out.push(...runs(tok.tokens, base));
      else out.push({ text: plain([tok]), options: base });
    }
    return out;
  };

  slides.forEach((md, index) => {
    const slide = pptx.addSlide();
    const kind = slideKind(md, index);
    const meta = slideMeta(md);
    const blocks = splitBlocks(meta.md);
    const tokens = markdownTokens(blocks.filter(b => b.type === 'md').map(b => b.text).join('\n\n')).filter(tk => tk.type !== 'space');
    if (kind === 'title') {
      slide.background = { color: c(t.primary) };
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: H, fill: { color: c(t.accent) }, line: { color: c(t.accent) } });
      const [head, ...rest] = tokens;
      slide.addText(plain(head?.tokens), { x: 0.9, y: 2.2, w: W - 1.8, h: 1.6, fontSize: 44, bold: true, color: 'FFFFFF', fontFace: 'Calibri', valign: 'bottom', fit: 'shrink' });
      if (rest.length) slide.addText(rest.map(tk => plain(tk.tokens)).join('\n'), { x: 0.9, y: 3.95, w: W - 1.8, h: 1.4, fontSize: 22, color: 'E8ECF2', fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
      slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 3.85, w: 2.2, h: 0.06, fill: { color: c(t.accent) }, line: { color: c(t.accent) } });
      return;
    }
    const dark = kind === 'section' && Boolean(meta.numeral);
    slide.background = { color: dark ? c(t.primary) : kind === 'section' ? c(t.soft) : 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.18, h: H, fill: { color: dark ? c(t.accent) : c(t.primary) }, line: { color: dark ? c(t.accent) : c(t.primary) } });
    slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: H - 0.45, w: W - 1.8, h: 0.04, fill: { color: dark ? c(t.accent) : c(t.secondary) }, line: { color: dark ? c(t.accent) : c(t.secondary) } });
    slide.addText(`${index + 1} / ${slides.length}`, { x: W - 2.1, y: H - 0.4, w: 1.2, h: 0.3, fontSize: 10, color: dark ? 'D0D5DD' : c(t.muted), align: 'right' });
    slide.addText(meta.source ? `Fonte: ${meta.source}` : title, { x: 0.9, y: H - 0.4, w: W - 3.4, h: 0.3, fontSize: 10, color: dark ? 'D0D5DD' : c(t.muted), fit: 'shrink' });
    if (meta.eyebrow) slide.addText(meta.eyebrow.toUpperCase(), { x: 0.9, y: dark ? 1.5 : 0.28, w: W - 1.8, h: 0.3, fontSize: 11, bold: true, charSpacing: 2, color: dark ? c(t.accent) : c(t.secondary), fontFace: 'Calibri' });
    let headingIndex = tokens.findIndex(tk => tk.type === 'heading');
    if (headingIndex > 0) headingIndex = -1;
    const heading = headingIndex === 0 ? tokens[0] : null;
    const body = heading ? tokens.slice(1) : tokens;
    if (kind === 'section') {
      if (dark) slide.addText(meta.numeral, { x: 0.9, y: 1.7, w: 5, h: 1.7, fontSize: 96, bold: true, color: c(t.accent), fontFace: 'Calibri', valign: 'middle' });
      slide.addText(plain(heading?.tokens), { x: 0.9, y: dark ? 3.5 : 2.6, w: W - 1.8, h: 1.3, fontSize: dark ? 38 : 40, bold: true, color: dark ? 'FFFFFF' : c(t.primary), fontFace: 'Calibri', fit: 'shrink', valign: 'top' });
      const sub = body.find(tk => tk.type === 'paragraph');
      if (sub) slide.addText(plain(sub.tokens), { x: 0.9, y: 4.85, w: W - 1.8, h: 0.8, fontSize: 18, color: dark ? 'E8ECF2' : c(t.muted), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
      return;
    }
    if (heading) slide.addText(plain(heading.tokens), { x: 0.9, y: meta.eyebrow ? 0.6 : 0.45, w: W - 1.8, h: meta.eyebrow ? 0.9 : 0.95, fontSize: 30, bold: true, color: c(t.primary), fontFace: 'Calibri', valign: 'middle', fit: 'shrink' });
    let y = heading ? (meta.eyebrow ? 1.7 : 1.55) : 0.6;
    const drawComponent = block => {
      const items = block.items;
      const area = W - 1.8;
      if (block.lang === 'kpis') {
        const cols = Math.min(items.length, items.length > 4 ? 3 : items.length);
        const gap = 0.25;
        const cw = (area - gap * (cols - 1)) / cols;
        const ch = 1.75;
        items.forEach((k, n) => {
          const row = Math.floor(n / cols); const col = n % cols;
          const x = 0.9 + col * (cw + gap); const yy = y + row * (ch + gap);
          slide.addShape(pptx.ShapeType.roundRect, { x, y: yy, w: cw, h: ch, rectRadius: 0.12, fill: { color: k.hl ? c(t.primary) : 'FFFFFF' }, line: { color: k.hl ? c(t.primary) : c(t.soft), width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: x + 0.12, y: yy, w: cw - 0.24, h: 0.06, fill: { color: k.hl ? c(t.accent) : c(t.secondary) }, line: { color: k.hl ? c(t.accent) : c(t.secondary) } });
          slide.addText(k.value, { x: x + 0.2, y: yy + 0.15, w: cw - 0.4, h: 0.8, fontSize: 32, bold: true, color: k.hl ? c(t.accent) : c(t.primary), fontFace: 'Calibri', valign: 'middle', fit: 'shrink' });
          slide.addText(k.label, { x: x + 0.2, y: yy + 0.95, w: cw - 0.4, h: 0.35, fontSize: 13, bold: true, color: k.hl ? 'FFFFFF' : c(t.ink), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
          if (k.detail) slide.addText(k.detail, { x: x + 0.2, y: yy + 1.28, w: cw - 0.4, h: 0.4, fontSize: 10.5, color: k.hl ? 'D0D5DD' : c(t.muted), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
        });
        y += Math.ceil(items.length / cols) * (ch + gap);
      } else if (block.lang === 'barras') {
        const rowH = Math.min(0.5, (H - 0.9 - y) / Math.max(1, items.length));
        const labelW = 3.2; const valueW = 1.1; const trackW = area - labelW - valueW - 0.2;
        items.forEach((r, n) => {
          const yy = y + n * rowH;
          slide.addText(r.label, { x: 0.9, y: yy, w: labelW, h: rowH - 0.08, fontSize: 13, color: c(t.ink), align: 'right', fontFace: 'Calibri', valign: 'middle', fit: 'shrink' });
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.9 + labelW + 0.1, y: yy + 0.05, w: trackW, h: rowH - 0.18, rectRadius: 0.08, fill: { color: c(t.soft) }, line: { color: c(t.soft) } });
          if (r.pct > 0) slide.addShape(pptx.ShapeType.roundRect, { x: 0.9 + labelW + 0.1, y: yy + 0.05, w: Math.max(0.15, trackW * r.pct / 100), h: rowH - 0.18, rectRadius: 0.08, fill: { color: c(t.primary) }, line: { color: c(t.primary) } });
          slide.addText(r.raw, { x: 0.9 + labelW + trackW + 0.15, y: yy, w: valueW, h: rowH - 0.08, fontSize: 13, bold: true, color: c(t.primary), fontFace: 'Calibri', valign: 'middle' });
        });
        y += items.length * rowH + 0.2;
      } else if (block.lang === 'passos' || block.lang === 'roteiro') {
        const agenda = block.lang === 'roteiro';
        const cols = Math.min(items.length, items.length > 4 ? 3 : items.length);
        const gap = 0.25;
        const cw = (area - gap * (cols - 1)) / cols;
        const ch = agenda ? 2.2 : 1.5;
        items.forEach((p, n) => {
          const row = Math.floor(n / cols); const col = n % cols;
          const x = 0.9 + col * (cw + gap); const yy = y + row * (ch + gap);
          slide.addShape(pptx.ShapeType.roundRect, { x, y: yy, w: cw, h: ch, rectRadius: 0.12, fill: { color: agenda ? 'FFFFFF' : c(t.soft) }, line: { color: c(t.soft), width: 1 } });
          if (agenda) {
            slide.addShape(pptx.ShapeType.rect, { x: x + 0.12, y: yy, w: cw - 0.24, h: 0.06, fill: { color: c(t.accent) }, line: { color: c(t.accent) } });
            slide.addText(String(p.n), { x: x + 0.2, y: yy + 0.15, w: cw - 0.4, h: 0.75, fontSize: 36, bold: true, color: c(t.primary), fontFace: 'Calibri', valign: 'middle' });
            slide.addText(p.title, { x: x + 0.2, y: yy + 0.9, w: cw - 0.4, h: 0.45, fontSize: 16, bold: true, color: c(t.ink), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
            if (p.text) slide.addText(p.text, { x: x + 0.2, y: yy + 1.35, w: cw - 0.4, h: 0.8, fontSize: 11.5, color: c(t.muted), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
          } else {
            slide.addShape(pptx.ShapeType.ellipse, { x: x + 0.15, y: yy + 0.18, w: 0.5, h: 0.5, fill: { color: c(t.primary) }, line: { color: c(t.primary) } });
            slide.addText(String(p.n), { x: x + 0.15, y: yy + 0.18, w: 0.5, h: 0.5, fontSize: 14, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', fontFace: 'Calibri' });
            slide.addText(p.title, { x: x + 0.75, y: yy + 0.12, w: cw - 0.9, h: 0.5, fontSize: 14.5, bold: true, color: c(t.primary), fontFace: 'Calibri', valign: 'middle', fit: 'shrink' });
            if (p.text) slide.addText(p.text, { x: x + 0.75, y: yy + 0.62, w: cw - 0.9, h: ch - 0.72, fontSize: 11.5, color: c(t.ink), fontFace: 'Calibri', valign: 'top', fit: 'shrink' });
          }
        });
        y += Math.ceil(items.length / cols) * (ch + gap);
      }
    };

    const textItems = [];
    const flush = () => {
      if (!textItems.length) return;
      const lines = textItems.filter(item => item.options?.breakLine).length || 1;
      const h = Math.max(0.7, Math.min(H - 0.7 - y, 0.62 * lines + 0.5));
      slide.addText(textItems.splice(0), { x: 0.9, y, w: W - 1.8, h, fontSize: 24, lineSpacingMultiple: 1.1, color: c(t.ink), fontFace: 'Calibri', valign: 'top', paraSpaceAfter: 6, fit: 'shrink' });
      y += h + 0.15;
    };
    const addList = (list, level) => {
      list.items.forEach((item, n) => {
        const [first, ...rest] = item.tokens;
        textItems.push(...runs(first?.tokens || [{ type: 'text', text: first?.text || '' }]).map((r, k, arr) => ({ text: r.text, options: { ...r.options, ...(k === 0 ? { bullet: list.ordered ? { type: 'number', startAt: Number(list.start) || 1 } : { code: '25CF', color: c(t.secondary) }, indentLevel: level } : {}), ...(k === arr.length - 1 ? { breakLine: true } : {}) } })));
        rest.filter(tk => tk.type === 'list').forEach(sub => addList(sub, level + 1));
        void n;
      });
    };
    const processToken = tok => {
      if (tok.type === 'paragraph' || tok.type === 'text') {
        const r = runs(tok.tokens);
        if (r.length) r[r.length - 1].options = { ...r[r.length - 1].options, breakLine: true };
        textItems.push(...r);
      } else if (tok.type === 'heading') {
        textItems.push({ text: plain(tok.tokens), options: { bold: true, color: c(t.secondary), fontSize: 22, breakLine: true } });
      } else if (tok.type === 'list') addList(tok, 0);
      else if (tok.type === 'blockquote') textItems.push({ text: plain(tok.tokens), options: { italic: true, color: c(t.primary), breakLine: true } });
      else if (tok.type === 'code') {
        flush();
        const h = Math.min(H - 0.7 - y, 0.3 * tok.text.split('\n').length + 0.3);
        slide.addText(tok.text, { x: 0.9, y, w: W - 1.8, h, fontFace: 'Consolas', fontSize: 14, color: 'E6E6E6', fill: { color: '1F2430' }, valign: 'top', fit: 'shrink' });
        y += h + 0.15;
      } else if (tok.type === 'table') {
        flush();
        const header = tok.header.map(cell => ({ text: plain(cell.tokens), options: { bold: true, color: 'FFFFFF', fill: { color: c(t.primary) } } }));
        const rows = tok.rows.map((row, r) => row.map(cell => ({ text: plain(cell.tokens), options: r % 2 ? { fill: { color: c(t.soft) } } : {} })));
        const h = Math.min(H - 0.7 - y, 0.42 * (rows.length + 1));
        slide.addTable([header, ...rows], { x: 0.9, y, w: W - 1.8, h, fontSize: 14, fontFace: 'Calibri', color: c(t.ink), border: { type: 'solid', pt: 0.5, color: 'D0D5DD' }, autoPage: false });
        y += h + 0.2;
      }
    };
    // Texto e componentes na ordem em que aparecem no slide.
    let skipHeading = Boolean(heading);
    for (const block of blocks) {
      if (block.type === 'comp') { flush(); drawComponent(block); continue; }
      const toks = markdownTokens(block.text).filter(tk => tk.type !== 'space');
      if (skipHeading && toks[0]?.type === 'heading') toks.shift();
      skipHeading = false;
      toks.forEach(processToken);
    }
    flush();
  });
  const blob = await pptx.write({ outputType: 'blob' });
  saveBlob(filename, blob);
}

// ---------- Planilha ----------
export function sheetHtml(title, rows, theme) {
  const t = themeOf(theme);
  const values = evaluateSheet(rows);
  const body = rows.map((row, r) => `<tr class="${r === 0 ? 'header' : ''}">${row.map((raw, col) => {
    const v = values[r][col];
    const isNum = typeof v === 'number';
    return `<td class="${isNum ? 'num' : ''}${String(raw).startsWith('=') ? ' formula' : ''}">${escapeHtml(formatValue(v))}</td>`;
  }).join('')}</tr>`).join('\n');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{margin:24px;font-family:'Segoe UI',Arial,sans-serif}h1{color:${t.primary};font-size:20px}
${sheetCss(t)}.casa-sheet tr.header td{background:${t.primary};color:#fff;font-weight:600}
@page{size:A4 landscape;margin:12mm}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body><h1>${escapeHtml(title)}</h1><div class="casa-sheet"><table>${body}</table></div></body></html>`;
}

export async function exportXlsx(filename, title, rows, theme) {
  const t = themeOf(theme);
  const argb = v => `FF${v.replace('#', '').toUpperCase()}`;
  const mod = await import('exceljs');
  const ExcelJS = mod.default || mod;
  const values = evaluateSheet(rows);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cazia';
  const ws = wb.addWorksheet(String(title || 'Planilha').replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Planilha', { views: [{ state: 'frozen', ySplit: 1 }] });
  const border = { style: 'thin', color: { argb: 'FFD0D5DD' } };
  rows.forEach((row, r) => row.forEach((raw, col) => {
    const cell = ws.getCell(r + 1, col + 1);
    const value = values[r][col];
    if (String(raw).startsWith('=')) cell.value = { formula: excelFormula(raw), result: typeof value === 'number' ? value : undefined };
    else { const n = toNumber(raw); cell.value = n !== null && raw !== '' ? n : raw; if (n !== null && /%$/.test(String(raw).trim())) cell.numFmt = '0.00%'; }
    cell.border = { top: border, left: border, bottom: border, right: border };
    if (r === 0) {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(t.primary) } };
      cell.alignment = { vertical: 'middle' };
    } else if (r % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(t.soft) } };
    if (r > 0 && String(raw).startsWith('=')) cell.font = { bold: true, color: { argb: argb(t.primary) } };
  }));
  ws.getRow(1).height = 22;
  const width = Math.max(0, ...rows.map(r => r.length));
  for (let col = 0; col < width; col += 1) {
    const longest = Math.max(...rows.map((row, r) => formatValue(values[r][col]).length || 0), 6);
    ws.getColumn(col + 1).width = Math.min(60, longest + 3);
  }
  ws.autoFilter = { from: 'A1', to: `${colName(Math.max(0, width - 1))}1` };
  const buffer = await wb.xlsx.writeBuffer();
  saveBlob(filename, new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

export { saveText };
