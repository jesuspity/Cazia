import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMindmap, renderMindmap, wrapText, isMermaidMindmap, mindmapHtml } from '../src/mindmap.js';
import { infographicHtml } from '../src/infographic.js';
import { normalizeType, slugify } from '../src/artifacts.js';
import { slideDensity } from '../src/richtext.js';
import { sanitizeForPdf } from '../server/lib/pdf.js';

const MAPA = `# Art. 37: visão geral
> Administração Pública
centro: ART. 37 / Administração Pública
## A quem se aplica? | Caput
- Administração **direta** e indireta.
## LIMPE | Caput
- Legalidade
  - agir conforme a lei
dica: LIMPE = Legalidade + Impessoalidade
fonte: CF, art. 37
---
# Ingresso
## Concurso | inciso II
- Validade de até **dois anos**.`;

test('mapa mental: páginas, cartões, referências, dica e fonte', () => {
  const { pages } = parseMindmap(MAPA);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0].center, ['ART. 37', 'Administração Pública']);
  assert.equal(pages[0].branches[0].ref, 'Caput');
  assert.equal(pages[0].branches[1].items[1].level, 2);
  assert.equal(pages[0].tip, 'LIMPE = Legalidade + Impessoalidade');
  assert.equal(pages[0].source, 'CF, art. 37');
  assert.deepEqual(pages[1].center, ['Ingresso']);
  const out = renderMindmap(MAPA, { theme: 'azul', eyebrow: 'CF <teste>' });
  assert.equal(out.length, 2);
  assert.match(out[0].svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(out[0].svg, /CF &lt;TESTE&gt;/);  // texto escapado
  assert.doesNotMatch(out[0].svg, /<script/i);
  assert.notEqual(out[0].svg.match(/fill="(#[0-9A-F]{6})" rx="16"|rx="16" fill="(#[0-9A-Fa-f]{6})"/)[0], out[1].svg.match(/fill="(#[0-9A-F]{6})" rx="16"|rx="16" fill="(#[0-9A-Fa-f]{6})"/)[0]); // cores por página
  assert.match(mindmapHtml('x', out), /@page p1/);
});

test('mapa mental a partir de Mermaid mindmap', () => {
  const code = 'mindmap\n  root((Art. 37<br/>Administração))\n    LIMPE\n      Legalidade\n        Detalhe\n    Servidores\n      Concurso';
  assert.ok(isMermaidMindmap(code));
  assert.ok(!isMermaidMindmap('flowchart TD\nA-->B'));
  const { pages } = parseMindmap(code);
  assert.deepEqual(pages[0].center, ['Art. 37', 'Administração']);
  assert.deepEqual(pages[0].branches.map(b => b.title), ['LIMPE', 'Servidores']);
  assert.equal(pages[0].branches[0].items.length, 2);
});

test('quebra de linha respeita a largura e cola a pontuação no negrito', () => {
  const lines = wrapText('um dois três quatro cinco seis sete oito nove dez', 80, 13);
  assert.ok(lines.length > 2);
  const [line] = wrapText('até **dois anos**.', 900, 13);
  assert.equal(line[line.length - 1].text, '.');
  assert.equal(line[line.length - 1].glue, true);
});

test('infográfico: números, etapas, cartões, destaque e fonte', () => {
  const html = infographicHtml(`# Energia em casa
Como economizar.
## Números
- **42%** do consumo é chuveiro
- **R$ 55** por mês
## Plano
1. Leia a conta: veja o kWh
2. Ache os maiores usos
3. Mude dois hábitos
## Dicas
- Use LED
> Comece pelo chuveiro.
fonte: Exemplo <script>`);
  assert.match(html, /ig-stat"><strong>42%<\/strong>/);
  assert.match(html, /class="ig-steps"/);
  assert.match(html, /class="ig-card"/);
  assert.match(html, /Fonte: Exemplo &lt;script&gt;/);
  assert.doesNotMatch(html, /<script/);
});

test('tipos novos, nomes de arquivo e densidade dos slides', () => {
  assert.equal(normalizeType('mapa mental'), 'mapa');
  assert.equal(normalizeType('mindmap'), 'mapa');
  assert.equal(normalizeType('infográfico'), 'infografico');
  assert.ok(!slugify('Direitos do servidor público federal na Lei 8.112 de 1990').endsWith('-'));
  assert.equal(slideDensity('## T\n- a\n- b'), 'sparse');
  assert.equal(slideDensity(`## T\n${'- item longo com bastante texto para ocupar o slide\n'.repeat(12)}`), 'dense');
});

test('PDF: o HTML não leva scripts, eventos nem endereços externos', () => {
  const clean = sanitizeForPdf('<p onclick="x()">a</p><img src="http://192.168.0.1/x.png"><img src="data:image/png;base64,AA"><script>alert(1)</script><link rel=stylesheet href="http://e.com/a.css"><div style="background:url(http://e.com/a)"></div><iframe src="http://x"></iframe><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=http://x">');
  assert.doesNotMatch(clean, /script|onclick|192\.168|e\.com|iframe|refresh/);
  assert.match(clean, /data:image\/png/);
  assert.match(clean, /<meta charset="utf-8">/);
});
