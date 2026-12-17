import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMath } from '../src/mathText.js';
import { parseChartSpec } from '../src/chartSpec.js';

test('fórmulas: \\( \\) e \\[ \\] viram $ e $$', () => {
  assert.equal(normalizeMath('A fórmula \\(x^2\\) vale.'), 'A fórmula $x^2$ vale.');
  assert.match(normalizeMath('\\[ x = 1 \\]'), /\$\$\n\s*x = 1\n\s*\$\$/);
});

test('dinheiro com R$ não vira fórmula', () => {
  const text = 'Custa R$ 10 e depois R$ 20.';
  assert.doesNotMatch(normalizeMath(text), /(^|[^\\])\$ 10/);
});

test('blocos de código não são alterados', () => {
  const code = '```js\nconst a = "\\\\(x\\\\)";\n```';
  assert.equal(normalizeMath(code), code);
});

test('gráfico: aceita nomes em português e JSON com vírgula sobrando', () => {
  const spec = parseChartSpec('{ "tipo": "barra", "rotulos": ["a","b"], "series": [{"nome": "S", "dados": [1,2],}], }');
  assert.equal(spec.type, 'bar');
  assert.deepEqual(spec.labels, ['a', 'b']);
  assert.deepEqual(spec.series[0].data, [1, 2]);
  assert.equal(spec.series[0].name, 'S');
});

test('gráfico: JSON inválido gera erro claro', () => {
  assert.throws(() => parseChartSpec('isso não é json'));
});

test('gráfico: subtítulo, resumo automático e série tracejada de referência', async () => {
  const { chartSummary } = await import('../src/chartSpec.js');
  const spec = parseChartSpec(JSON.stringify({
    tipo: 'barra', titulo: 'Quadrados', subtitulo: 'n² por n', rotulos: ['1', '2', '3'],
    series: [{ nome: 'n²', dados: [1, 4, 9] }, { nome: 'referência', dados: [2, 3, 4], tracejado: true }], resumo: true
  }));
  assert.equal(spec.subtitle, 'n² por n');
  assert.equal(spec.series[1].dashed, true);
  assert.equal(spec.showValues, null);
  const summary = chartSummary(spec);
  assert.deepEqual(summary.map(s => s.label), ['Menor valor', 'Maior valor', 'Soma']);
  assert.equal(summary[1].value, '9');
  assert.equal(summary[1].hint, 'em 3');
  assert.equal(summary[2].value, '14');
});

test('gráfico: resumo dado pelo modelo e opções desligadas', async () => {
  const { chartSummary } = await import('../src/chartSpec.js');
  const spec = parseChartSpec('{"tipo":"barra","rotulos":["a"],"series":[{"dados":[1]}],"mostrarValores":false,"escala":false,"resumo":[{"rotulo":"Soma","valor":"385"}]}');
  assert.equal(spec.showValues, false);
  assert.equal(spec.colorScale, false);
  assert.deepEqual(chartSummary(spec), [{ label: 'Soma', value: '385' }]);
});
