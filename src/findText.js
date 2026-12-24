// Procura de texto numa parte da página, sem diferenciar maiúsculas nem acentos e atravessando negrito e links.
const SKIP = 'button, svg, style, script, textarea, input, .message-meta, .message-actions, .katex-mathml, [aria-hidden="true"], .find-bar';
const BLOCKS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'TD', 'TH', 'TR', 'TABLE', 'PRE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'ARTICLE', 'SECTION', 'HR', 'BR', 'DT', 'DD', 'FIGURE', 'DETAILS', 'SUMMARY']);

/** Dobra o texto (minúsculas, sem acento) e guarda de que posição veio cada letra. */
export function fold(text) {
  let out = ''; const from = [];
  for (let i = 0; i < text.length; i += 1) {
    const plain = text[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const c of plain) { out += /\s/.test(c) ? ' ' : c; from.push(i); }
  }
  return { out, from };
}
/** Posições [início, fim) de cada ocorrência, sem sobrepor. */
export function findAll(text, query, limit = 2000) {
  const { out, from } = fold(text);
  const needle = fold(query).out;
  const hits = [];
  if (!needle.trim()) return hits;
  for (let i = out.indexOf(needle); i >= 0 && hits.length < limit; i = out.indexOf(needle, i + needle.length)) hits.push([from[i], from[i + needle.length - 1] + 1]);
  return hits;
}
/** Trechos (Range) da página que casam com a busca. */
export function findRanges(root, query) {
  if (!root || !query.trim()) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: node => (node.nodeType === 1 && node.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let text = ''; const parts = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // Entre blocos entra uma quebra que nenhuma busca atravessa.
    if (node.nodeType === 1) { if (BLOCKS.has(node.tagName) && !text.endsWith('\u0000')) text += '\u0000'; continue; }
    if (!node.data) continue;
    parts.push({ node, start: text.length }); text += node.data;
  }
  const locate = (position, end) => {
    let low = 0; let high = parts.length - 1;
    while (low < high) { const mid = Math.ceil((low + high) / 2); if (parts[mid].start < position || (!end && parts[mid].start === position)) low = mid; else high = mid - 1; }
    return [parts[low].node, Math.min(position - parts[low].start, parts[low].node.data.length)];
  };
  return findAll(text, query).map(([start, stop]) => {
    const range = document.createRange();
    range.setStart(...locate(start, false)); range.setEnd(...locate(stop, true));
    return range;
  });
}
