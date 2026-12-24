// Documento do Word (.docx) desenhado como no arquivo: cores, quadros, tabelas, figuras, listas e equações.
// Fica numa "shadow root": os estilos do documento não se misturam com os da Cazia.
import React, { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { api, fileUrl } from './api.js';
import { ommlToMathml } from './omml.js';
import MarkdownMessage from './MarkdownMessage.jsx';
import { Lightbox } from './RichBlocks.jsx';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const MARK = /\uE000(\d+)\uE001/;
const FALLBACK = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const CSS = `
:host { display: block; container-type: inline-size; contain: layout paint; }
.docx-wrapper { padding: 18px; background: none; }
.docx-wrapper > section.docx { max-width: 100%; margin-bottom: 18px; box-shadow: 0 1px 10px rgb(0 0 0 / .18); overflow-wrap: break-word; }
section.docx > article { width: 100%; }
.docx table { max-width: 100%; }
.docx .table-box { max-width: 100%; overflow-x: auto; }
.docx table.many { hyphens: manual; }
.docx img { cursor: zoom-in; }
.docx a[href] { color: #1f5fa8; text-decoration: underline; }
.docx math { font-family: "STIX Two Math", "Cambria Math", "Noto Sans Math", math; font-size: 1.08em; }
.docx math[displaystyle] { font-size: 1.22em; margin-block: .16em; }
.docx .eq-wide { overflow-x: auto; overflow-y: hidden; }
@container (max-width: 700px) {
  .docx-wrapper { padding: 8px; }
  .docx-wrapper > section.docx { min-height: 0 !important; margin-bottom: 8px; padding: 22px 16px !important; }
}`;

// Sem lineRule, o espaço entre linhas é proporcional; a biblioteca leria como altura fixa e juntaria os títulos.
const lineRule = xml => xml.replace(/<w:spacing\b(?=[^>]*\sw:line=)(?![^>]*\sw:lineRule=)/g, '<w:spacing w:lineRule="auto"');

/**
 * Prepara o arquivo para a biblioteca, que só entende parte das equações: cada uma vira uma marca no texto.
 * Devolve o arquivo novo, o MathML de cada marca e o tamanho de letra padrão do documento.
 */
async function prepare(buffer, JSZip) {
  const zip = await JSZip.loadAsync(buffer);
  const part = zip.file('word/document.xml');
  if (!part) throw new Error('O arquivo não é um documento do Word.');
  const styles = lineRule(await zip.file('word/styles.xml')?.async('string') || '');
  if (styles) zip.file('word/styles.xml', styles);
  const size = Number(/<w:docDefaults>[\s\S]*?<w:sz w:val="(\d+)"[\s\S]*?<\/w:docDefaults>/.exec(styles)?.[1] || 20) / 2;
  const source = lineRule(await part.async('string'));
  zip.file('word/document.xml', source);
  const done = async equations => ({ file: await zip.generateAsync({ type: 'blob' }), equations, size });
  const xml = new DOMParser().parseFromString(source, 'application/xml');
  const found = Array.from(xml.getElementsByTagNameNS(M, 'oMath'));
  if (!found.length || xml.getElementsByTagName('parsererror').length) return done([]);
  const equations = found.map((eq, i) => {
    let p = eq.parentNode;
    while (p && p.localName !== 'p') p = p.parentNode;
    const display = eq.parentNode.localName === 'oMathPara' || (p && !Array.from(p.getElementsByTagNameNS(W, 't')).some(t => t.textContent.trim()));
    const run = xml.createElementNS(W, 'w:r');
    const text = run.appendChild(xml.createElementNS(W, 'w:t'));
    text.textContent = `\uE000${i}\uE001`;
    return { eq, run, html: ommlToMathml(eq, { display }) };
  });
  for (const { eq, run } of equations) eq.replaceWith(run);
  for (const box of Array.from(xml.getElementsByTagNameNS(M, 'oMathPara'))) box.replaceWith(...Array.from(box.childNodes).filter(n => n.localName === 'r'));
  zip.file('word/document.xml', new XMLSerializer().serializeToString(xml));
  return done(equations.map(e => e.html));
}

function putEquations(root, equations) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const marks = [];
  while (walker.nextNode()) if (MARK.test(walker.currentNode.data)) marks.push(walker.currentNode);
  for (const node of marks) {
    const holder = document.createElement('template');
    holder.innerHTML = equations[Number(MARK.exec(node.data)[1])] || '';
    node.replaceWith(holder.content);
  }
}

/** Larguras fixas viram proporcionais (a página acompanha o painel e o celular) e só ficam links comuns. */
function adapt(root) {
  for (const page of root.querySelectorAll('section.docx')) { page.style.maxWidth = page.style.width; page.style.width = '100%'; }
  for (const table of root.querySelectorAll('table')) {
    const cols = Array.from(table.querySelectorAll(':scope > colgroup > col'));
    const widths = cols.map(c => parseFloat(c.style.width) || 0);
    const total = widths.reduce((a, b) => a + b, 0);
    if (!total || widths.includes(0)) continue;
    for (const cell of table.querySelectorAll(':scope > tr > td, :scope > tbody > tr > td')) cell.style.width = '';
    table.style.width = `${total}pt`;
    if (cols.length > 1 && !table.parentElement.closest('table')) {
      // Tela estreita: a coluna não fica menor que a fórmula ou a palavra dela; se não couber, a tabela rola de lado.
      const box = document.createElement('div');
      box.className = 'table-box';
      table.replaceWith(box);
      box.append(table);
      table.style.tableLayout = 'auto';
      if (cols.length > 3) { table.style.minWidth = `${cols.length * 92}px`; table.classList.add('many'); }
    } else {
      cols.forEach((c, i) => { c.style.width = `${(widths[i] / total) * 100}%`; });
      table.style.tableLayout = 'fixed';
    }
  }
  // Fórmula em célula escura (cabeçalho): clara, como o Word faz com a cor automática.
  for (const cell of root.querySelectorAll('td')) {
    const [r, g, b] = (cell.style.backgroundColor.match(/\d+/g) || []).map(Number);
    if (b !== undefined && r * 0.3 + g * 0.59 + b * 0.11 < 110) for (const eq of cell.querySelectorAll('math')) eq.style.color = '#fff';
  }
  for (const img of root.querySelectorAll('img')) {
    if (img.style.clipPath || img.style.transform) continue;
    for (const el of [img, img.parentElement]) { el.style.maxWidth = '100%'; el.style.height = 'auto'; }
  }
  for (const a of root.querySelectorAll('a')) {
    const target = a.getAttribute('href') || '';
    if (/^(https?|mailto):/i.test(target) && !target.startsWith(window.location.href.split('#')[0])) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } else {
      const hash = target.split('#')[1];
      a.removeAttribute('href');
      if (hash) { a.dataset.to = hash; a.setAttribute('href', `#${hash}`); }
    }
  }
  // A altura da linha segue a letra do parágrafo, não a padrão (texto pequeno em tabela, por exemplo).
  for (const p of root.querySelectorAll('p')) {
    const sizes = new Set(Array.from(p.children, c => c.style.fontSize));
    if (sizes.size === 1 && !sizes.has('')) [p.style.fontSize] = sizes;
  }
  // Calibri e outras fontes do Word não existem no celular: sem uma reserva, o navegador usaria uma com serifa.
  // "Simples" no Word é a altura natural da letra (perto de 1,2); a biblioteca escreve 1.
  const spaced = value => String(Math.round(Number(value) * 120) / 100);
  const withFallback = value => (/serif|Segoe UI/.test(value) ? value : `${value}, ${FALLBACK}`);
  for (const style of root.querySelectorAll('style')) {
    style.textContent = style.textContent.replace(/font-family:\s*([^;}\n]+)/g, (_, v) => `font-family: ${withFallback(v.trim())}`)
      .replace(/line-height:\s*([\d.]+)(?=\s*[;}])/g, (_, v) => `line-height: ${spaced(v)}`);
  }
  for (const el of root.querySelectorAll('[style*="line-height"]')) if (/^[\d.]+$/.test(el.style.lineHeight)) el.style.lineHeight = spaced(el.style.lineHeight);
  for (const el of root.querySelectorAll('[style*="font-family"]')) el.style.fontFamily = withFallback(el.style.fontFamily);
}

/** Equação mais larga que a coluna: diminui até caber; abaixo de 65% rola de lado. */
function fitEquations(root) {
  const all = Array.from(root.querySelectorAll('math'));
  for (const eq of all) eq.style.fontSize = '';
  const sizes = all.map(eq => { const p = eq.closest('p'); return { eq, p, ratio: p ? p.clientWidth / eq.getBoundingClientRect().width : 1 }; });
  for (const { p } of sizes) p?.classList.remove('eq-wide');
  for (const { eq, p, ratio } of sizes) {
    if (!(ratio > 0 && ratio < 1)) continue;
    eq.style.fontSize = `${(Math.max(0.65, ratio * 0.98) * (eq.hasAttribute('displaystyle') ? 1.22 : 1.08)).toFixed(3)}em`;
    if (ratio < 0.66) p.classList.add('eq-wide');
  }
}

async function draw(buffer, root) {
  const [{ renderAsync }, { default: JSZip }] = await Promise.all([import('docx-preview'), import('jszip')]);
  const { file, equations, size } = await prepare(buffer, JSZip);
  const styles = document.createElement('div');
  const body = document.createElement('div');
  // Cabeçalho, rodapé e número de página dependem da quebra de páginas do Word: ficam só no arquivo.
  await renderAsync(file, body, styles, { renderHeaders: false, renderFooters: false, renderAltChunks: false, ignoreHeight: false });
  putEquations(body, equations);
  const own = document.createElement('style');
  own.textContent = CSS;
  const holder = document.createElement('div');
  holder.style.fontSize = `${size}pt`;
  holder.append(styles, body);
  adapt(holder);
  root.replaceChildren(holder, own);
}

export default function WordView({ data, file }) {
  const host = useRef(null);
  const [state, setState] = useState('loading');
  const [plain, setPlain] = useState(null);
  const [zoom, setZoom] = useState(null);
  useEffect(() => {
    let alive = true;
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    const fit = new ResizeObserver(() => { if (alive) fitEquations(root); });
    const onClick = e => {
      const [target] = e.composedPath();
      if (target.tagName === 'IMG') setZoom({ src: target.src, alt: target.alt || '' });
      const link = target.closest?.('a[data-to]');
      if (link) { e.preventDefault(); root.getElementById(link.dataset.to)?.scrollIntoView({ block: 'start' }); }
    };
    root.addEventListener('click', onClick);
    setState('loading'); setPlain(null);
    (async () => {
      try {
        const res = await fetch(fileUrl(data.rawUrl));
        if (!res.ok) throw new Error(`Erro ${res.status}`);
        const buffer = await res.arrayBuffer();
        if (!alive) return;
        await draw(buffer, root);
        if (!alive) return;
        setState('ready');
        fit.observe(host.current);
      } catch (error) {
        if (!alive) return;
        console.warn('Word:', error);
        root.replaceChildren();
        setState('failed');
        const text = await api(`/chats/${file.chatId}/view?src=${file.src}&path=${encodeURIComponent(file.path)}&text=1`).catch(e => ({ text: '', note: e.message }));
        if (alive) setPlain(text);
      }
    })();
    return () => {
      alive = false;
      fit.disconnect();
      root.removeEventListener('click', onClick);
      for (const img of root.querySelectorAll('img')) if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      root.replaceChildren();
    };
  }, [data.rawUrl, data.size, file.chatId, file.src, file.path]);
  return (
    <div className="word-view">
      {(state === 'loading' || (state === 'failed' && !plain)) && <div className="fv-center"><LoaderCircle size={20} className="spin" /> Abrindo o documento…</div>}
      <div ref={host} hidden={state !== 'ready'} />
      {plain && <div className="artifact-doc fv-doc"><div className="fv-note">Não consegui montar as páginas deste arquivo, então aqui aparece só o texto. Baixe o arquivo para ver tudo.</div>{plain.text ? <MarkdownMessage content={plain.text} /> : <div className="fv-note">{plain.note}</div>}</div>}
      {zoom && <Lightbox src={zoom.src} alt={zoom.alt} light onClose={() => setZoom(null)} />}
    </div>
  );
}
