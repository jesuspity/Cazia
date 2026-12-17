// Componentes visuais dos slides (apresentação): números em destaque, barras, passos e roteiro.
// A IA escreve blocos de código com um desses nomes dentro do slide; a Cazia desenha cartões e barras
// nas cores do tema (na tela, no PDF/HTML e no PowerPoint). O texto continua sendo Markdown simples.
//
//   ```kpis            valor | rótulo | detalhe (opcional)     "!" no começo da linha = cartão escuro
//   ```barras          rótulo | valor                          (valores como 93%, 1.250 ou 12,5)
//   ```passos          Título | descrição
//   ```roteiro         01 | Título | descrição
//
// Linhas soltas no slide: "eixo: BLOCO 1 · O QUE MEDIMOS" (faixa acima do título) e "fonte: nome do arquivo" (rodapé).

export const COMPONENTS = ['kpis', 'barras', 'passos', 'roteiro'];

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*([\p{L}]+)[ \t]*$/u;

/** Divide o Markdown do slide em trechos de texto e componentes, na ordem em que aparecem. */
export function splitBlocks(md) {
  const out = [];
  let text = [];
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const flush = () => { const t = text.join('\n'); if (t.trim()) out.push({ type: 'md', text: t }); text = []; };
  for (let i = 0; i < lines.length; i += 1) {
    const m = FENCE_RE.exec(lines[i]);
    if (m && COMPONENTS.includes(m[2].toLowerCase())) {
      const fence = m[1];
      let j = i + 1;
      const body = [];
      while (j < lines.length && !lines[j].trim().startsWith(fence)) { body.push(lines[j]); j += 1; }
      flush();
      out.push({ type: 'comp', lang: m[2].toLowerCase(), body: body.join('\n'), items: parseComponent(m[2].toLowerCase(), body.join('\n')) });
      i = j;
    } else text.push(lines[i]);
  }
  flush();
  return out;
}

/** Tira do slide as linhas "eixo:" e "fonte:" e o número de seção ("# 01 | Título"). */
export function slideMeta(md) {
  let eyebrow = '';
  let source = '';
  let numeral = '';
  const kept = [];
  let fence = null;
  for (const line of String(md || '').replace(/\r\n/g, '\n').split('\n')) {
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (f) fence = fence ? (line.trim().startsWith(fence) ? null : fence) : f[1];
    if (!fence) {
      let m;
      if ((m = line.match(/^\s*(?:eixo|faixa|bloco|eyebrow)\s*:\s*(.+)$/i))) { eyebrow = m[1].trim().replace(/[*`]/g, ''); continue; }
      if ((m = line.match(/^\s*(?:fonte|fontes|source)\s*:\s*(.+)$/i))) { source = m[1].trim().replace(/[*`]/g, ''); continue; }
    }
    kept.push(line);
  }
  let clean = kept.join('\n').replace(/^\n+/, '');
  const h = clean.match(/^(#{1,2})\s+(\d{1,2})\s*(?:[|·:.–—-]|\)\s)\s*(.+)$/m);
  if (h && /^#{1,2}\s/.test(clean.split('\n')[0] || '')) {
    numeral = h[2].padStart(2, '0');
    clean = clean.replace(h[0], `${h[1]} ${h[3]}`);
  }
  return { md: clean, eyebrow, source, numeral };
}

const cells = line => line.split('|').map(s => s.trim());

/** Linhas do componente → itens estruturados. */
export function parseComponent(lang, body) {
  const lines = String(body || '').split('\n').map(l => l.replace(/^\s*[-*+]\s+/, '').trim()).filter(Boolean);
  if (lang === 'kpis') {
    return lines.slice(0, 6).map(l => {
      const hl = l.startsWith('!');
      const [value = '', label = '', detail = ''] = cells(hl ? l.slice(1) : l);
      return { value: value.replace(/\*+/g, ''), label, detail, hl };
    }).filter(k => k.value);
  }
  if (lang === 'barras') {
    const rows = lines.slice(0, 14).map(l => {
      const parts = cells(l);
      const raw = parts[parts.length - 1] || '';
      return { label: parts.slice(0, -1).join(' | '), raw, value: toNumber(raw) };
    }).filter(r => r.label && Number.isFinite(r.value));
    const max = rows.length && rows.every(r => /%/.test(r.raw)) ? 100 : Math.max(...rows.map(r => r.value), 1);
    return rows.map(r => ({ ...r, pct: Math.max(0, Math.min(100, (r.value / max) * 100)) }));
  }
  if (lang === 'passos') {
    return lines.slice(0, 6).map((l, i) => {
      const [title = '', ...rest] = cells(l.replace(/^\d+[.)]\s+/, ''));
      return { n: i + 1, title: title.replace(/\*+/g, ''), text: rest.join(' | ') };
    }).filter(p => p.title);
  }
  if (lang === 'roteiro') {
    return lines.slice(0, 6).map((l, i) => {
      const parts = cells(l);
      const numbered = /^\d{1,2}$/.test(parts[0] || '');
      return { n: numbered ? parts[0].padStart(2, '0') : String(i + 1).padStart(2, '0'), title: (numbered ? parts[1] : parts[0]) || '', text: (numbered ? parts.slice(2) : parts.slice(1)).join(' | ') };
    }).filter(p => p.title);
  }
  return [];
}

export function toNumber(raw) {
  const s = String(raw ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let n = s;
  if (lastComma >= 0 && lastDot >= 0) n = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lastComma >= 0) n = s.replace(',', '.');
  else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) n = s.replace(/\./g, '');
  return Number(n);
}

/** HTML de um componente (usa só texto escapado; o estilo vem de slideBlocksCss). */
export function componentHtml(block) {
  const { lang, items } = block;
  if (!items?.length) return '';
  if (lang === 'kpis') {
    return `<div class="sb-kpis" data-n="${items.length}">${items.map(k => `<div class="sb-kpi${k.hl ? ' hl' : ''}"><strong>${esc(k.value)}</strong><span>${esc(k.label)}</span>${k.detail ? `<small>${esc(k.detail)}</small>` : ''}</div>`).join('')}</div>`;
  }
  if (lang === 'barras') {
    return `<div class="sb-bars">${items.map(r => `<div class="sb-bar"><span class="sb-bar-label">${esc(r.label)}</span><div class="sb-track"><i style="width:${r.pct.toFixed(1)}%"></i></div><b>${esc(r.raw)}</b></div>`).join('')}</div>`;
  }
  if (lang === 'passos') {
    return `<ol class="sb-steps" data-n="${items.length}">${items.map(p => `<li><em>${p.n}</em><div><strong>${esc(p.title)}</strong>${p.text ? `<span>${esc(p.text)}</span>` : ''}</div></li>`).join('')}</ol>`;
  }
  if (lang === 'roteiro') {
    return `<div class="sb-agenda" data-n="${items.length}">${items.map(p => `<div class="sb-agenda-item"><em>${esc(p.n)}</em><strong>${esc(p.title)}</strong>${p.text ? `<span>${esc(p.text)}</span>` : ''}</div>`).join('')}</div>`;
  }
  return '';
}

/** CSS dos componentes, nas cores do tema `t`; `scope` é o seletor de cada slide. */
export function slideBlocksCss(t, scope = '.casa-slide') {
  return `
${scope} .slide-eyebrow { font-size: 1.35cqw; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: ${t.secondary}; margin: 0 0 1cqw; }
${scope}.title-slide .slide-eyebrow, ${scope}.section-slide.has-num .slide-eyebrow { color: ${t.accent}; }
${scope} .slide-numeral { font-size: 15cqw; line-height: .9; font-weight: 800; color: ${t.accent}; letter-spacing: -.04em; margin: 0 0 1.2cqw; }
${scope}.section-slide.has-num { background: ${t.primary}; color: #fff; }
${scope}.section-slide.has-num::before { background: ${t.accent}; }
${scope}.section-slide.has-num h1, ${scope}.section-slide.has-num h2 { color: #fff; font-size: 5cqw; }
${scope}.section-slide.has-num h2::after { background: ${t.accent}; }
${scope}.section-slide.has-num p { color: rgba(255,255,255,.82); }
${scope}.section-slide.has-num .slide-foot { color: rgba(255,255,255,.7); }
${scope} .sb-kpis { display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 1.6cqw; margin: 0 0 2cqw; }
${scope} .sb-kpis[data-n="1"] { --n: 1; } ${scope} .sb-kpis[data-n="2"] { --n: 2; } ${scope} .sb-kpis[data-n="3"] { --n: 3; }
${scope} .sb-kpis[data-n="4"] { --n: 4; } ${scope} .sb-kpis[data-n="5"] { --n: 3; } ${scope} .sb-kpis[data-n="6"] { --n: 3; }
${scope} .sb-kpi { background: #fff; border: 1px solid ${t.soft}; border-top: .5cqw solid ${t.secondary}; border-radius: 1.2cqw; padding: 1.8cqw 2cqw; box-shadow: 0 .2cqw .8cqw rgba(0,0,0,.05); }
${scope} .sb-kpi strong { display: block; font-size: 5cqw; line-height: 1.05; color: ${t.primary}; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
${scope} .sb-kpi span { display: block; margin-top: .8cqw; font-size: 1.8cqw; font-weight: 600; color: ${t.ink}; }
${scope} .sb-kpi small { display: block; margin-top: .5cqw; font-size: 1.5cqw; color: ${t.muted}; line-height: 1.35; }
${scope} .sb-kpi.hl { background: ${t.primary}; border-color: ${t.primary}; border-top-color: ${t.accent}; }
${scope} .sb-kpi.hl strong { color: ${t.accent}; } ${scope} .sb-kpi.hl span { color: #fff; } ${scope} .sb-kpi.hl small { color: rgba(255,255,255,.75); }
${scope} .sb-bars { display: grid; gap: 1.1cqw; margin: 0 0 2cqw; }
${scope} .sb-bar { display: grid; grid-template-columns: 26% 1fr 9%; gap: 1.4cqw; align-items: center; }
${scope} .sb-bar-label { font-size: 1.9cqw; color: ${t.ink}; text-align: right; line-height: 1.2; }
${scope} .sb-track { height: 2.6cqw; background: ${t.soft}; border-radius: 1.3cqw; overflow: hidden; }
${scope} .sb-track i { display: block; height: 100%; border-radius: 1.3cqw; background: linear-gradient(90deg, ${t.primary}, ${t.secondary}); }
${scope} .sb-bar b { font-size: 1.9cqw; color: ${t.primary}; font-variant-numeric: tabular-nums; }
${scope} .sb-steps { list-style: none; margin: 0 0 2cqw; padding: 0; display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 1.6cqw; }
${scope} .sb-steps[data-n="1"] { --n: 1; } ${scope} .sb-steps[data-n="2"] { --n: 2; } ${scope} .sb-steps[data-n="3"] { --n: 3; } ${scope} .sb-steps[data-n="4"] { --n: 4; } ${scope} .sb-steps[data-n="5"] { --n: 3; } ${scope} .sb-steps[data-n="6"] { --n: 3; }
${scope} .sb-steps li { display: flex; gap: 1.2cqw; align-items: flex-start; background: ${t.soft}; border-radius: 1.2cqw; padding: 1.6cqw; margin: 0; font-size: inherit; }
${scope} .sb-steps li em { flex: none; display: grid; place-items: center; width: 3.6cqw; height: 3.6cqw; border-radius: 50%; background: ${t.primary}; color: #fff; font-style: normal; font-weight: 700; font-size: 1.9cqw; }
${scope} .sb-steps li strong { display: block; font-size: 2.1cqw; line-height: 1.2; color: ${t.primary}; }
${scope} .sb-steps li span { display: block; margin-top: .5cqw; font-size: 1.7cqw; line-height: 1.35; color: ${t.ink}; }
${scope} .sb-agenda { display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 1.8cqw; margin: 1cqw 0 2cqw; }
${scope} .sb-agenda[data-n="1"] { --n: 1; } ${scope} .sb-agenda[data-n="2"] { --n: 2; } ${scope} .sb-agenda[data-n="3"] { --n: 3; } ${scope} .sb-agenda[data-n="4"] { --n: 4; } ${scope} .sb-agenda[data-n="5"] { --n: 3; } ${scope} .sb-agenda[data-n="6"] { --n: 3; }
${scope} .sb-agenda-item { background: #fff; border: 1px solid ${t.soft}; border-top: .5cqw solid ${t.accent}; border-radius: 1.2cqw; padding: 2cqw; box-shadow: 0 .2cqw .8cqw rgba(0,0,0,.05); }
${scope} .sb-agenda-item em { display: block; font-style: normal; font-size: 5.2cqw; line-height: 1; font-weight: 800; color: ${t.primary}; margin-bottom: 1cqw; }
${scope} .sb-agenda-item strong { display: block; font-size: 2.3cqw; color: ${t.ink}; }
${scope} .sb-agenda-item span { display: block; margin-top: .6cqw; font-size: 1.7cqw; line-height: 1.4; color: ${t.muted}; }
`;
}

/** Conteúdo interno de um slide em HTML (para PDF/HTML baixado): faixa, título, componentes e texto. */
export function slideInnerHtml(md, renderMarkdown, { index = 0, total = 1, deckTitle = '', kind = 'content' } = {}) {
  const meta = slideMeta(md);
  const blocks = splitBlocks(meta.md);
  const body = blocks.map(b => (b.type === 'comp' ? componentHtml(b) : renderMarkdown(b.text))).join('\n');
  const eyebrow = meta.eyebrow ? `<div class="slide-eyebrow">${esc(meta.eyebrow)}</div>` : '';
  const numeral = meta.numeral && kind === 'section' ? `<div class="slide-numeral">${esc(meta.numeral)}</div>` : '';
  const foot = index > 0 ? `<div class="slide-foot"><span>${esc(meta.source ? `Fonte: ${meta.source}` : deckTitle)}</span><span>${index + 1} / ${total}</span></div>` : '';
  return { html: `${eyebrow}${numeral}${body}${foot}`, meta };
}
