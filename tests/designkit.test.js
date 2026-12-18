import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChartSpec } from '../src/chartSpec.js';
import { KIT_CSS, KIT_ICON_NAMES, usesKit, withKit } from '../src/designKit.js';
import { cleanRepair, repairMessages } from '../server/lib/blockRepair.js';
import { FORMAT_PROMPT } from '../server/lib/formatPrompt.js';
import { SHORT_FORMAT_PROMPT } from '../server/lib/tokenSaver.js';

globalThis.window ||= { location: { hostname: 'localhost' } };
const { quickFixMermaid } = await import('../src/blockRepair.js');

test('gráficos especiais: sankey, treemap, mapa de calor, funil, cascata, velocímetro e histograma', () => {
  const sankey = parseChartSpec(JSON.stringify({ tipo: 'sankey', titulo: 'Energia', fluxos: [{ de: 'Solar', para: 'Rede', valor: 30 }, ['Rede', 'Casa', 20], { de: 'X', para: 'X', valor: 5 }] }));
  assert.equal(sankey.type, 'sankey');
  assert.deepEqual(sankey.special.flows, [{ from: 'Solar', to: 'Rede', flow: 30 }, { from: 'Rede', to: 'Casa', flow: 20 }]);

  const tree = parseChartSpec('{"tipo":"treemap","itens":[{"nome":"A","valor":5,"grupo":"G1"},{"nome":"B","valor":0}]}');
  assert.equal(tree.special.items.length, 1);
  assert.equal(tree.special.grouped, true);

  const heat = parseChartSpec('{"tipo":"mapa-de-calor","linhas":["Seg","Ter"],"colunas":["8h","9h"],"valores":[[1,2],[3,null]]}');
  assert.equal(heat.special.cells.length, 3);

  const funnel = parseChartSpec('{"tipo":"funil","rotulos":["Visitas","Cadastros","Compras"],"dados":[1000,300,60]}');
  assert.deepEqual(funnel.special.steps.map(s => s.value), [1000, 300, 60]);

  const fall = parseChartSpec('{"tipo":"cascata","rotulos":["Início","Vendas","Custos"],"dados":[100,50,-30],"total":"Final"}');
  assert.deepEqual(fall.special.bars.map(b => [b.kind, b.from, b.to]), [['total', 0, 100], ['up', 100, 150], ['down', 150, 120], ['total', 0, 120]]);

  const gauge = parseChartSpec('{"tipo":"velocimetro","valor":72,"max":100,"unidade":"%"}');
  assert.equal(gauge.special.value, 72);
  assert.equal(gauge.unit, '%');
  assert.throws(() => parseChartSpec('{"tipo":"velocimetro","valor":5,"min":10,"max":1}'), /velocímetro/);

  const hist = parseChartSpec('{"tipo":"histograma","valores":[1,2,2,3,3,3,4,4,5,9],"classes":4}');
  assert.equal(hist.type, 'bar');
  assert.equal(hist.histogram, true);
  assert.equal(hist.series[0].data.reduce((a, b) => a + b, 0), 10);

  assert.throws(() => parseChartSpec('{"tipo":"sankey","fluxos":[]}'), /fluxos/);
  // Os tipos antigos continuam iguais.
  assert.equal(parseChartSpec('{"tipo":"barra","rotulos":["a"],"series":[{"nome":"s","dados":[1]}]}').type, 'bar');
});

test('kit de design: entra só nas páginas que o usam e vai junto no HTML baixado', () => {
  assert.equal(usesKit('<html><body><p>oi</p></body></html>'), false);
  assert.equal(usesKit('<body class="cz"><main class="cz-page">'), true);
  assert.equal(usesKit('<i data-icon="zap"></i>'), true);
  const page = '<!doctype html><html><head><title>t</title><style>h1{color:red}</style></head><body class="cz"></body></html>';
  const out = withKit(page);
  assert.ok(out.indexOf('data-casa-kit') < out.indexOf('h1{color:red}'), 'o CSS da página vem depois e pode sobrescrever');
  assert.equal(withKit(out), out, 'não duplica');
  assert.equal(withKit('<p>sem kit</p>'), '<p>sem kit</p>');
  for (const cls of ['.cz-card', '.cz-kpi-value', '.cz-steps', '.cz-timeline', '.cz-pyramid', '.cz-matrix', '.cz-bars', '@media print']) assert.ok(KIT_CSS.includes(cls), cls);
  for (const name of ['zap', 'users', 'check-circle', 'bar-chart', 'plug-zap']) assert.ok(KIT_ICON_NAMES.includes(name), name);
});

test('conserto de diagrama: aspas nos rótulos com caracteres especiais, sem mexer no resto', () => {
  const fixed = quickFixMermaid('flowchart TD\n  A[Início (fase 1)] --> B{Aprovado?}\n  B --> C[Fim]\n  D[(Banco)]\n  subgraph S\n  E\n  end');
  assert.match(fixed, /A\["Início \(fase 1\)"\]/);
  assert.match(fixed, /B\{"Aprovado\?"\}/);
  assert.match(fixed, /C\[Fim\]/);
  assert.match(fixed, /D\[\(Banco\)\]/);
  assert.match(fixed, /\n {2}end$/);
  assert.equal(quickFixMermaid('sequenceDiagram\nA->>B: oi<br>tchau'), 'sequenceDiagram\nA->>B: oi<br/>tchau');
});

test('conserto pelo modelo: mensagens e limpeza da resposta', () => {
  const msgs = repairMessages('grafico', '{"tipo":"sankey"', 'Unexpected end of JSON');
  assert.equal(msgs.length, 2);
  assert.match(msgs[0].content, /SOMENTE o código corrigido/);
  assert.match(msgs[1].content, /Unexpected end of JSON/);
  assert.throws(() => repairMessages('html', 'x', ''), /não suportado/);
  assert.throws(() => repairMessages('mermaid', '  ', ''), /vazio/);
  assert.equal(cleanRepair('```mermaid\nflowchart TD\nA-->B\n```', 'mermaid'), 'flowchart TD\nA-->B');
  assert.equal(cleanRepair('Aqui está:\n{"tipo":"linha"}\nPronto.', 'grafico'), '{"tipo":"linha"}');
});

test('prompt: catálogo de diagramas, figuras técnicas, gráficos novos e kit de design', () => {
  const p = FORMAT_PROMPT();
  for (const part of ['quadrantChart', 'sequenceDiagram', 'stateDiagram-v2', 'diagramas unifilares', '"sankey"', '"velocimetro"', 'KIT DE DESIGN DA CAZIA', 'cz-kpi-value', 'data-icon', 'plug-zap']) assert.ok(p.includes(part), part);
  assert.ok(!p.includes('${'), 'sem marcadores de template sobrando');
  assert.ok(FORMAT_PROMPT({ agent: true }).includes('Arquivos .html salvos na pasta não levam o kit'));
  assert.ok(!p.includes('Arquivos .html salvos na pasta não levam o kit'));
  assert.ok(SHORT_FORMAT_PROMPT().includes('class="cz"'));
});
