// Infográficos (artefato "infografico"): Markdown simples vira uma página visual com faixa de título,
// números em destaque, etapas numeradas, cartões e destaques, nas cores do tema.
//
//   # Título                         → faixa do topo
//   Subtítulo em um parágrafo.
//   ## 📊 Em números                  → seção; lista "- **42%** descrição" vira blocos de números
//   ## Como funciona                  → lista numerada "1. …" vira etapas
//   ## Qualquer outra seção           → cartão (texto, listas, tabelas)
//   ## Progresso                      → lista "- Nome | 93%" vira barras de progresso
//   > Frase de destaque               → faixa de destaque (fora ou dentro das seções)
//   fonte: Origem dos dados           → rodapé

import { markdownToHtml } from './richtext.js';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = md => markdownToHtml(md).replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1');

const STAT_RE = /^\s*[-*+]\s+\*\*([^*]*\d[^*]*|[^*]{1,12})\*\*\s*[:—–-]?\s*(.*)$/;
const STEP_RE = /^\s*(\d+)[.)]\s+(.*)$/;
const BAR_RE = /^\s*[-*+]\s+(.+?)\s*\|\s*(\d+(?:[.,]\d+)?)\s*%\s*(?:\|\s*(.*))?$/;

function sectionKind(lines) {
  const items = lines.filter(l => l.trim());
  if (!items.length) return 'card';
  const stats = items.filter(l => STAT_RE.test(l));
  if (stats.length >= 2 && stats.length >= items.length - 1) return 'stats';
  const bars = items.filter(l => BAR_RE.test(l));
  if (bars.length >= 2 && bars.length >= items.length - 1) return 'bars';
  const steps = items.filter(l => STEP_RE.test(l));
  if (steps.length >= 3 && steps.length >= items.length - 1) return 'steps';
  if (items.every(l => /^\s*>/.test(l))) return 'quote';
  return 'card';
}

/** Markdown do infográfico → HTML (sem CSS). */
export function infographicHtml(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let title = '', subtitle = [], source = '';
  const intro = [];
  const sections = [];
  let current = null;
  for (const line of lines) {
    let m;
    if ((m = line.match(/^\s*#\s+(.*)$/)) && !title) { title = m[1].trim(); continue; }
    if ((m = line.match(/^\s*(fonte|fontes|source)\s*:\s*(.*)$/i))) { source = m[2].trim(); continue; }
    if ((m = line.match(/^\s*#{2}\s+(.*)$/))) { current = { heading: m[1].trim(), lines: [] }; sections.push(current); continue; }
    if (current) current.lines.push(line);
    else if (/^\s*>/.test(line)) intro.push(line);
    else if (line.trim() && !/^\s*-{3,}\s*$/.test(line)) subtitle.push(line.trim());
  }
  const out = [];
  out.push(`<header class="ig-hero"><h1>${inline(title || 'Infográfico')}</h1>${subtitle.length ? `<p>${inline(subtitle.join(' '))}</p>` : ''}</header>`);
  if (intro.length) out.push(`<div class="ig-quote">${markdownToHtml(intro.map(l => l.replace(/^\s*>\s?/, '')).join('\n'))}</div>`);
  out.push('<div class="ig-grid">');
  for (const section of sections) {
    const kind = sectionKind(section.lines);
    const heading = section.heading ? `<h2>${inline(section.heading)}</h2>` : '';
    if (kind === 'stats') {
      const tiles = section.lines.map(l => STAT_RE.exec(l)).filter(Boolean)
        .map(([, value, label]) => `<div class="ig-stat"><strong>${esc(value)}</strong><span>${inline(label)}</span></div>`).join('');
      const rest = section.lines.filter(l => l.trim() && !STAT_RE.test(l)).join('\n');
      out.push(`<section class="ig-wide ig-stats-block">${heading}<div class="ig-stats">${tiles}</div>${rest ? `<div class="ig-note">${markdownToHtml(rest)}</div>` : ''}</section>`);
    } else if (kind === 'bars') {
      const rows = section.lines.map(l => BAR_RE.exec(l)).filter(Boolean).map(([, label, pct, note]) => {
        const n = Math.max(0, Math.min(100, Number(pct.replace(',', '.'))));
        return `<div class="ig-bar"><span class="ig-bar-label">${inline(label)}</span><div class="ig-track"><i style="width:${n}%"></i></div><b>${esc(pct)}%</b>${note ? `<small>${inline(note)}</small>` : ''}</div>`;
      }).join('');
      out.push(`<section class="ig-card ig-bars-block">${heading}${rows}</section>`);
    } else if (kind === 'steps') {
      const steps = section.lines.map(l => STEP_RE.exec(l)).filter(Boolean)
        .map(([, n, text]) => { const [head, ...body] = text.split(/\s*[:—–]\s+/); return `<li><b>${esc(n)}</b><div><strong>${inline(head)}</strong>${body.length ? `<span>${inline(body.join(': '))}</span>` : ''}</div></li>`; }).join('');
      out.push(`<section class="ig-wide">${heading}<ol class="ig-steps">${steps}</ol></section>`);
    } else if (kind === 'quote') {
      out.push(`<section class="ig-wide ig-quote">${heading}${markdownToHtml(section.lines.map(l => l.replace(/^\s*>\s?/, '')).join('\n'))}</section>`);
    } else {
      const body = section.lines.join('\n');
      const wide = /^\s*\|/m.test(body) || body.length > 900;
      out.push(`<section class="ig-card${wide ? ' ig-wide' : ''}">${heading}${markdownToHtml(body)}</section>`);
    }
  }
  out.push('</div>');
  if (source) out.push(`<footer class="ig-source">Fonte: ${inline(source)}</footer>`);
  return out.join('\n');
}

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

/** CSS do infográfico com as cores do tema `t`. */
export function infoCss(t, scope = '.casa-info') {
  return `
${scope} { font-family: ${FONT}; color: ${t.ink}; background: #fff; font-size: 15px; line-height: 1.5; max-width: 1100px; margin: 0 auto; }
${scope} .ig-hero { background: linear-gradient(135deg, ${t.primary}, ${t.secondary}); color: #fff; padding: 34px 38px 30px; border-radius: 16px; }
${scope} .ig-hero h1 { margin: 0; font-size: 34px; line-height: 1.15; color: #fff; border: 0; padding: 0; }
${scope} .ig-hero p { margin: 10px 0 0; font-size: 16.5px; opacity: .92; max-width: 860px; }
${scope} .ig-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 18px; }
${scope} .ig-wide { grid-column: 1 / -1; }
${scope} h2 { margin: 0 0 10px; font-size: 18px; color: ${t.primary}; border: 0; padding: 0; }
${scope} .ig-card { background: ${t.soft}; border-radius: 14px; padding: 18px 20px; border-top: 4px solid ${t.secondary}; }
${scope} .ig-card p { margin: .4em 0; }
${scope} .ig-card ul, ${scope} .ig-card ol { margin: .3em 0; padding-left: 1.25em; }
${scope} .ig-card li { margin: .25em 0; }
${scope} .ig-card li::marker { color: ${t.secondary}; }
${scope} strong { color: ${t.primary}; }
${scope} .ig-stats-block, ${scope} .ig-wide:not(.ig-card):not(.ig-quote) { padding: 4px 2px; }
${scope} .ig-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; }
${scope} .ig-stat { background: #fff; border: 2px solid ${t.soft}; border-radius: 14px; padding: 16px 18px; box-shadow: 0 1px 0 ${t.soft}; }
${scope} .ig-stat strong { display: block; font-size: 34px; line-height: 1.1; color: ${t.primary}; font-weight: 800; }
${scope} .ig-stat span { display: block; margin-top: 6px; color: ${t.muted}; font-size: 14px; }
${scope} .ig-note { color: ${t.muted}; font-size: 13.5px; margin-top: 8px; }
${scope} .ig-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 22px; counter-reset: s; }
${scope} .ig-steps li { position: relative; background: ${t.soft}; border-radius: 14px; padding: 16px 16px 16px 16px; display: flex; gap: 12px; align-items: flex-start; }
${scope} .ig-steps li b { flex: none; width: 34px; height: 34px; border-radius: 50%; background: ${t.primary}; color: #fff; display: grid; place-items: center; font-size: 16px; }
${scope} .ig-steps li div strong { display: block; color: ${t.primary}; }
${scope} .ig-steps li div span { display: block; color: ${t.ink}; font-size: 14px; margin-top: 3px; }
${scope} .ig-bar { display: grid; grid-template-columns: minmax(0, 36%) 1fr auto; gap: 10px; align-items: center; margin: 9px 0; }
${scope} .ig-bar-label { font-size: 14px; }
${scope} .ig-track { height: 14px; background: #fff; border-radius: 8px; overflow: hidden; border: 1px solid ${t.soft}; }
${scope} .ig-track i { display: block; height: 100%; border-radius: 8px; background: linear-gradient(90deg, ${t.primary}, ${t.secondary}); }
${scope} .ig-bar b { color: ${t.primary}; font-variant-numeric: tabular-nums; font-size: 14px; }
${scope} .ig-bar small { grid-column: 2 / -1; color: ${t.muted}; font-size: 12.5px; margin-top: -4px; }
${scope} .ig-steps li:not(:last-child)::after { content: '›'; position: absolute; right: -11px; top: 50%; transform: translateY(-50%); width: 20px; height: 20px; border-radius: 50%; background: ${t.accent}; color: #fff; display: grid; place-items: center; font-size: 15px; line-height: 1; z-index: 1; }
${scope} .ig-quote { background: ${t.primary}; color: #fff; border-radius: 14px; padding: 18px 24px; font-size: 17px; font-weight: 600; margin-top: 16px; }
${scope} .ig-grid .ig-quote { margin-top: 0; }
${scope} .ig-quote h2, ${scope} .ig-quote strong { color: #fff; }
${scope} .ig-quote p { margin: .2em 0; }
${scope} table { border-collapse: collapse; width: 100%; font-size: 14px; background: #fff; border-radius: 10px; overflow: hidden; }
${scope} th { background: ${t.primary}; color: #fff; text-align: left; padding: 8px 10px; }
${scope} td { padding: 8px 10px; border-top: 1px solid ${t.soft}; }
${scope} tr:nth-child(even) td { background: ${t.soft}; }
${scope} .ig-source { margin-top: 16px; color: ${t.muted}; font-size: 12.5px; }
${scope} a { color: ${t.secondary}; }
@media (max-width: 720px) { ${scope} .ig-grid { grid-template-columns: 1fr; } ${scope} .ig-hero h1 { font-size: 27px; } }
`;
}
